import fs from 'node:fs';
import { createHash, randomBytes as nodeRandom, createCipheriv, createDecipheriv } from 'node:crypto';
import { gzip, ungzip } from 'pako';
import { toBase64, fromBase64 } from '../../src/vaultCrypto.js';
import { fileKey, sealBackupFile, openBackupFiles, openOnePart } from '../../src/cloudCrypto.js';
import {
  FILES_FOLDER, README_NAME, blobName, blobHashOf, isBlobName, isIndexName, indexName, isOurName, isHash, YOUNG_MS, MAX_FILE_BYTES,
  refToken, parseToken, tokensToRefs, refsToTokens, collectRefs, hashesOf, wantsShrink, keepShrunk, isShrinkType, chooseGzip, diffNeeded, planGc, cleanIndex,
  headRefersToFiles, sealBlob, openBlob, BlobError, MISSING_URI, dropMissing,
} from '../../src/backupFilesCore.js';
import { makeStager, syncFiles, collectGarbage, hashesFromBackupText, openFilesSource, restoreResolver } from '../../src/backupFilesSync.js';
import { buildFullBackup, unpackBackup } from '../../src/backup.js';
import { packScans } from '../../src/appExtras.js';
import { normaliseAuto, DEFAULT_AUTO, isBackupLikeName, namesToRemove } from '../../src/autoBackupCore.js';
import { startBackup, pushFiles, getBackupState, dismissBackup, startRestore } from '../../src/backupStatus.js';
import { restoreCheck, attachmentCount } from '../../src/restoreCheck.js';
import { copyOneToDrive } from '../../src/driveCopy.js';
import { RELEASES } from '../../src/releaseNotes.js';
import { NEW_ROWS } from '../../src/i18nNew.js';

const read = (f) => (/AutoBackupSettings\.js$/.test(f) && !fs.existsSync(f) ? '' : fs.readFileSync(f, 'utf8'));
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const aes = {
  async seal(key, plain, aad) { const iv = nodeRandom(12); const c = createCipheriv('aes-256-gcm', Buffer.from(key), iv); c.setAAD(Buffer.from(aad)); const ct = Buffer.concat([c.update(Buffer.from(plain)), c.final()]); return new Uint8Array(Buffer.concat([iv, ct, c.getAuthTag()])); },
  async open(key, combined, aad) { const b = Buffer.from(combined); const d = createDecipheriv('aes-256-gcm', Buffer.from(key), b.subarray(0, 12)); d.setAAD(Buffer.from(aad)); d.setAuthTag(b.subarray(b.length - 16)); return new Uint8Array(Buffer.concat([d.update(b.subarray(12, b.length - 16)), d.final()])); },
};
const deps = { aes, randomBytes: (n) => new Uint8Array(nodeRandom(n)), gzip: (b) => gzip(b), gunzip: (b) => ungzip(b), sha256Hex: async (b) => sha(b), key: (p, salt, it) => fileKey(p, salt, it), iterations: 10000 };
const PASS = 'correct horse battery';
const PASSES = [PASS];

/** One folder in memory: the same calls as the phone and Drive stores in src/backupFiles.js. */
function fakeStore({ failList = false } = {}) {
  const files = new Map();     // uri -> { name, bytes, at }
  let n = 0;
  const log = { put: [], remove: [], get: [] };
  return {
    files, log,
    list: async () => { if (failList) throw new Error('the provider will not list'); return [...files.entries()].map(([uri, f]) => ({ name: f.name, uri, at: f.at })); },
    size: async (uri) => files.get(uri)?.bytes.length ?? null,
    get: async (uri) => { log.get.push(uri); if (!files.has(uri)) throw new Error('gone'); return files.get(uri).bytes; },
    put: async (name, bytes) => { const uri = `mem://f/${++n}`; files.set(uri, { name, bytes: Uint8Array.from(bytes), at: undefined }); log.put.push(name); return { uri }; },
    remove: async (uri) => { log.remove.push(files.get(uri)?.name); files.delete(uri); },
    names: () => [...files.values()].map((f) => f.name).sort(),
    uriOf: (name) => [...files.entries()].find(([, f]) => f.name === name)?.[0],
    putRaw: (name, bytes, at) => { const uri = `mem://f/${++n}`; files.set(uri, { name, bytes, at }); return uri; },
  };
}

// The phone: some attachments, two of them the same bytes.
const A = new Uint8Array(5000).map((_, i) => (i * 7) % 251);                    // a "photo"
const B = new TextEncoder().encode('%PDF-1.4 ' + 'a plain text pdf body '.repeat(400));   // compresses well
const C = new Uint8Array(3000).map((_, i) => (i * 13 + 5) % 256);
const LOCAL = { 'file:///docs/health-records/a1.jpg': A, 'file:///docs/health-records/a2.jpg': A, 'file:///docs/health-records/b.pdf': B, 'file:///docs/health-records/c.bin': C, 'file:///docs/scans/Scan-1.pdf': B };
const mtime = 1700000000000;
const phone = () => makeStager({
  info: async (uri) => (LOCAL[uri] ? { size: LOCAL[uri].length, mtime } : null),
  readBytes: async (uri) => LOCAL[uri],
  sha256Hex: async (b) => sha(b),
});
const db = {
  schema: 2, profile: { displayName: 'Ravi' },
  expenses: { txns: [
    { id: 't1', amount: 10, attachments: [{ id: 'x1', uri: 'file:///docs/health-records/a1.jpg', name: 'receipt.jpg', kind: 'image' }, { id: 'x2', uri: 'file:///docs/health-records/b.pdf', name: 'bill.pdf', kind: 'pdf' }] },
    { id: 't2', amount: 20, attachments: [{ id: 'x3', uri: 'file:///docs/health-records/a2.jpg', name: 'same-photo-again.jpg', kind: 'image' }, { id: 'x4', uri: 'file:///docs/health-records/gone.jpg', name: 'gone.jpg', kind: 'image' }] },
  ] },
  notes: { items: [{ id: 'n1', title: 'n', attachments: [{ id: 'x5', uri: 'file:///docs/health-records/c.bin', name: 'data.bin', kind: 'file' }] }] },
  documents: { items: [{ id: 'd1', type: 'Passport', scan: { uri: 'file:///docs/health-records/b.pdf', name: 'passport.pdf', kind: 'pdf' } }] },
};
const scansExtras = (st) => ({ scans: (opts) => packScans({ readDirectoryAsync: async () => ['Scan-1.pdf'], readAsStringAsync: async () => toBase64(B) }, 'file:///docs/scans/', opts?.stage || null) });

export async function run({ ck, section }) {
  /* ---------------------------------------------------------------- names and plain rules */
  section('Backup files folder: the app\'s own names');
  const h1 = sha(A);
  ck('the folder is named by the app, not the user', FILES_FOLDER === 'MyPersonalTracker-Files' && README_NAME === 'DO-NOT-EDIT-README.txt');
  ck('a blob is <hash>.mptf; only a 64-character lower-case hash is one', blobName(h1) === `${h1}.mptf` && blobHashOf(`${h1}.mptf`) === h1 && !isBlobName('photo.mptf') && !isBlobName(`${h1.toUpperCase()}.mptf`) && !isBlobName(`${h1}.jpg`) && isHash(h1) && !isHash('abc'));
  ck('a provider that adds a type ending still matches; other names do not', blobHashOf(`${h1}.mptf.bin`) === h1 && blobHashOf(`${h1}.mptf.txt`) === h1 && !isBlobName(`${h1}.mptf (1)`) && !isBlobName(`x${h1}.mptf`));
  ck('the index and the README are the app\'s too; nothing else is', isIndexName(indexName(1700000000000)) && isOurName(README_NAME) && isOurName(blobName(h1)) && !isOurName('holiday.jpg') && !isOurName('my notes.txt') && !isOurName('index.json'));
  ck('index names sort by time', indexName(5) < indexName(50) && indexName(1700000000000).length === indexName(1700000000001).length);
  ck('only backup files are read to find what is in use (not the later volumes, not other files)', isBackupLikeName('personal-tracker-auto-2027-02-06-101500.json') && isBackupLikeName('personal-tracker-backup-2027-02-06.json') && !isBackupLikeName('personal-tracker-auto-2027-02-06-101500-part2.json') && !isBackupLikeName('holiday.json') && !isBackupLikeName(`${h1}.mptf`));
  ck('"Copies to keep" still removes only the backup names (never the files folder\'s)', namesToRemove([blobName(h1), README_NAME, 'personal-tracker-auto-2027-02-01-010101.json', 'personal-tracker-auto-2027-02-02-010101.json'], 1).join() === 'personal-tracker-auto-2027-02-01-010101.json');

  /* ---------------------------------------------------------------- the backup lists files by fingerprint */
  section('Backup files folder: a backup lists attachments by hash and carries no bytes');
  const st = phone();
  const built = await buildFullBackup(db, undefined, undefined, scansExtras(), { stage: st });
  const text = JSON.stringify(built);
  ck('no attachment bytes are inside the backup', !/"base64"/.test(text) && !/@@file:/.test(text) && text.length < 6000, String(text.length));
  const txn1 = built.data.expenses.txns[0].attachments[0];
  ck('each attachment keeps its name, kind and extension and gains hash and size', txn1.fileHash === sha(A) && txn1.fileSize === A.length && txn1.name === 'receipt.jpg' && txn1.ext === 'jpg' && txn1.kind === 'image' && !('base64' in txn1));
  ck('the same bytes attached twice give the same hash (stored once)', built.data.expenses.txns[1].attachments[0].fileHash === txn1.fileHash && st.items().filter((i) => i.hash === sha(A)).length === 1);
  ck('notes, documents, PDFs and the Scanner\'s PDFs are listed too', built.data.notes.items[0].attachments[0].fileHash === sha(C) && built.data.documents.items[0].scan.fileHash === sha(B) && built.data.scans.files[0].fileHash === sha(B) && built.data.scans.files[0].name === 'Scan-1.pdf');
  ck('a file missing on the phone is dropped, as before', built.data.expenses.txns[1].attachments.length === 1);
  ck('the backup carries the list of files it needs', built.files.v === 1 && built.files.folder === FILES_FOLDER && built.files.list.length === 3 && built.files.list.every((f) => isHash(f.hash) && f.size > 0) && st.items().length === 3);
  ck('hashesOf reads the list and the records', hashesOf(built).size === 3 && hashesOf({ data: built.data }).size === 3 && hashesOf({ files: { list: [{ hash: h1 }] }, data: {} }).has(h1));
  const inline = await buildFullBackup(db, async (uri) => `B64:${uri}`, undefined, null);
  ck('without a stager (Export) the file is still complete in itself', inline.data.expenses.txns[0].attachments[0].base64 === 'B64:file:///docs/health-records/a1.jpg' && !inline.files);
  ck('refs and placeholders convert back and forth', JSON.stringify(refsToTokens(tokensToRefs({ a: [{ base64: refToken(h1, 9), name: 'x' }] }))) === JSON.stringify({ a: [{ name: 'x', base64: refToken(h1, 9) }] }) && parseToken(refToken(h1, 9)).size === 9 && parseToken('@@file:nothash:1') === null && parseToken('plain') === null);
  ck('collectRefs counts uses', collectRefs(built.data).get(sha(B)).count === 3 && collectRefs(built.data).get(sha(A)).count === 2);
  // The size limit.
  const small = makeStager({ info: async () => ({ size: 5000, mtime: 1 }), readBytes: async () => A, sha256Hex: async (b) => sha(b), maxBytes: 4000 });
  ck('a file over the limit gets no copy: it is listed, its reference stays', (await small.stage('file:///big.jpg')) === null && small.tooBig.length === 1 && small.items().length === 0);
  ck('the limit is 100 MB (one file is held whole in memory), far inside the 1 GiB a backup file may hold', MAX_FILE_BYTES === 100 * 1024 * 1024);
  // Reading is skipped for a file that did not change.
  let reads = 0;
  const cached = makeStager({ info: async () => ({ size: A.length, mtime }), readBytes: async () => { reads++; return A; }, sha256Hex: async (b) => sha(b), cache: { [`file:///x.jpg|${A.length}|${mtime}`]: sha(A) } });
  await cached.stage('file:///x.jpg');
  ck('a file unchanged since the last run is not read again', reads === 0 && cached.cache()[`file:///x.jpg|${A.length}|${mtime}`] === sha(A));

  /* ---------------------------------------------------------------- plan / diff */
  section('Backup files folder: what is needed against what is there');
  const needed = [{ hash: 'a'.repeat(64), size: 1 }, { hash: 'b'.repeat(64), size: 1 }, { hash: 'c'.repeat(64), size: 1 }];
  const present = new Map([['a'.repeat(64), { size: 100 }], ['b'.repeat(64), { size: 50 }]]);
  const d = diffNeeded(needed, present, { blobs: { ['a'.repeat(64)]: { bytes: 100 }, ['b'.repeat(64)]: { bytes: 99 } } });
  ck('present = have, absent = missing, a file whose size is not what the app wrote = damaged', d.have.length === 1 && d.missing.length === 1 && d.missing[0].hash === 'c'.repeat(64) && d.damaged.length === 1 && d.damaged[0].hash === 'b'.repeat(64));
  ck('an unknown size is trusted (no guess)', diffNeeded(needed.slice(0, 1), new Map([['a'.repeat(64), {}]]), { blobs: { ['a'.repeat(64)]: { bytes: 100 } } }).have.length === 1);
  ck('the index is made safe', cleanIndex({ blobs: { x: { bytes: 1 }, [h1]: { bytes: '5', at: 7 } }, seen: { [h1]: 'z' } }).blobs[h1].bytes === 5 && Object.keys(cleanIndex({ blobs: { x: { bytes: 1 } } }).blobs).length === 0 && Object.keys(cleanIndex('junk').seen).length === 0);

  /* ---------------------------------------------------------------- the locked file */
  section('Backup files folder: each file is locked, checked and tied to its name');
  const salt = nodeRandom(16);
  const sealedA = await sealBlob({ bytes: A, hash: sha(A), ext: 'jpg', salt, passphrase: PASS }, deps);
  const openedA = await openBlob(sealedA, sha(A), PASSES, deps);
  ck('it opens to the exact bytes with the right key', Buffer.compare(Buffer.from(openedA.bytes), Buffer.from(A)) === 0 && !openedA.shrunk);
  ck('nothing readable is in the locked file', !Buffer.from(sealedA).includes(Buffer.from('PDF')) && sealedA.length < A.length + 200);
  const sealedB = await sealBlob({ bytes: B, hash: sha(B), ext: 'pdf', salt, passphrase: PASS }, deps);
  ck('gzip only when it helps: a text PDF shrinks, a photo is not compressed', sealedB.length < B.length / 2 && sealedA[8] === 0 && (sealedB[8] & 1) === 1);
  ck('chooseGzip skips pictures by type and incompressible data by sample', !(await chooseGzip(B, 'jpg', deps.gzip)) && (await chooseGzip(B, 'pdf', deps.gzip)) && !(await chooseGzip(A.map((x, i) => (x * 31 + i * 17 + (i >> 3)) & 255), 'bin', (b) => b)));
  const wrongKey = await openBlob(sealedA, sha(A), ['another passphrase'], deps).then(() => 'opened', (e) => e);
  ck('a wrong key opens nothing (reported as damaged or locked)', wrongKey instanceof BlobError && wrongKey.reason === 'damaged');
  const flipped = Uint8Array.from(sealedA); flipped[flipped.length - 20] ^= 1;
  ck('a changed byte is caught', (await openBlob(flipped, sha(A), PASSES, deps).then(() => 'opened', (e) => e)) instanceof BlobError);
  ck('a file renamed to another hash is refused (it cannot be swapped)', (await openBlob(sealedA, sha(B), PASSES, deps).then(() => 'opened', (e) => e)) instanceof BlobError);
  ck('a cut-short or foreign file is refused', (await openBlob(sealedA.subarray(0, 40), sha(A), PASSES, deps).then(() => 'opened', (e) => e)) instanceof BlobError && (await openBlob(new TextEncoder().encode('hello hello hello hello hello hello hello hello hello hello hello hello hello'), sha(A), PASSES, deps).then(() => 'opened', (e) => e)) instanceof BlobError);
  const shrunkBytes = A.subarray(0, 2000);
  const sealedS = await sealBlob({ bytes: shrunkBytes, hash: sha(A), ext: 'jpg', shrunk: true, salt, passphrase: PASS }, deps);
  const openedS = await openBlob(sealedS, sha(A), PASSES, deps);
  ck('a smaller picture is kept under the original\'s name and checked against its own fingerprint', openedS.shrunk && openedS.bytes.length === 2000);
  let changed = ''; try { await sealBlob({ bytes: B, hash: sha(A), ext: 'pdf', salt, passphrase: PASS }, deps); } catch (e) { changed = e.message; }
  ck('bytes that are not the fingerprinted file are never stored under its name', /changed while/.test(changed));

  /* ---------------------------------------------------------------- first run, second run, dedupe */
  section('Backup files folder: the first backup makes the folder contents; later ones add only what is new');
  const store = fakeStore();
  const loadFile = async (it) => ({ bytes: LOCAL[it.uri], shrunk: false });
  const items = st.items();
  const progress = [];
  const r1 = await syncFiles({ store, items, passphrases: PASSES, deps, loadFile, onProgress: (d2, t) => progress.push(`${d2}/${t}`), now: 1700000000000 });
  ck('every distinct file is sent once (the same photo twice is one)', r1.uploaded === 3 && store.names().filter(isBlobName).length === 3 && store.log.put.filter(isBlobName).length === 3);
  ck('a README and a locked index are made too, with the app\'s own names', store.names().includes(README_NAME) && store.names().filter(isIndexName).length === 1);
  ck('the README says only the app manages the folder, in plain words', /Only the app manages this folder/.test(new TextDecoder().decode(store.files.get(store.uriOf(README_NAME)).bytes)) && /do not rename, move or delete/i.test(new TextDecoder().decode(store.files.get(store.uriOf(README_NAME)).bytes)));
  ck('the index is locked (no hash or name is readable in it)', !new TextDecoder().decode(store.files.get(store.uriOf(store.names().find(isIndexName))).bytes).includes(sha(A)));
  ck('progress counts attachments n of N', progress[progress.length - 1] === '3/3' && progress[0] === '0/3');
  const putsAfter1 = store.log.put.length;
  const r2 = await syncFiles({ store, items, passphrases: PASSES, deps, loadFile, now: 1700000100000 });
  ck('the second backup uploads nothing', r2.uploaded === 0 && r2.reused === 3 && store.log.put.length === putsAfter1);
  const LATER = { ...LOCAL, 'file:///docs/health-records/new.jpg': new Uint8Array(900).fill(9) };
  const more = [...items, { hash: sha(LATER['file:///docs/health-records/new.jpg']), size: 900, uri: 'file:///docs/health-records/new.jpg', ext: 'jpg' }];
  const r3 = await syncFiles({ store, items: more, passphrases: PASSES, deps, loadFile: async (it) => ({ bytes: LATER[it.uri], shrunk: false }), now: 1700000200000 });
  ck('a new attachment is the only thing sent', r3.uploaded === 1 && store.log.put.filter(isBlobName).length === 4);
  ck('the index is replaced, never piled up', store.names().filter(isIndexName).length === 1);
  ck('the files stay when the sealing happens at another time (same key, no new folder salt)', r3.state.salt === r1.state.salt);

  section('Backup files folder: a missing or damaged file is sent again (self-heal)');
  store.remove(store.uriOf(blobName(sha(B))));
  const r4 = await syncFiles({ store, items, passphrases: PASSES, deps, loadFile, now: 1700000300000 });
  ck('a file removed from the folder is sent again', r4.uploaded === 1 && store.names().includes(blobName(sha(B))));
  const cutUri = store.uriOf(blobName(sha(C)));
  store.files.get(cutUri).bytes = store.files.get(cutUri).bytes.subarray(0, 50);
  const r5 = await syncFiles({ store, items, passphrases: PASSES, deps, loadFile, now: 1700000400000, verify: true });
  ck('a file cut short is found by its size (when sizes are checked) and replaced', r5.repaired === 1 && r5.uploaded === 1 && (await openBlob(store.files.get(store.uriOf(blobName(sha(C)))).bytes, sha(C), PASSES, deps)).bytes.length === C.length);
  ck('and a damaged file is replaced under the same name, never left beside a copy', store.names().filter((n) => n === blobName(sha(C))).length === 1);
  const gone = await syncFiles({ store: fakeStore(), items, passphrases: PASSES, deps, loadFile: async (it) => (it.ext === 'bin' ? null : { bytes: LOCAL[it.uri], shrunk: false }), now: 1 });
  ck('a file that left the phone meanwhile is reported, the others still go', gone.gone.length === 1 && gone.uploaded === 2);
  const cold = fakeStore({ failList: true });
  const r6 = await syncFiles({ store: cold, items, record: {}, passphrases: PASSES, deps, loadFile, now: 5 });
  ck('a folder that will not list is treated as empty and filled; the phone remembers where it put things', r6.uploaded === 3 && !r6.listed && Object.keys(r6.uris).length === 3);
  const r7 = await syncFiles({ store: cold, items, record: { uris: r6.uris, state: r6.state, readme: true }, passphrases: PASSES, deps, loadFile, now: 6 });
  ck('and next time it sends only what it did not send before', r7.uploaded === 0);
  ck('unknown files in the folder are left exactly as they are', await (async () => {
    const s = fakeStore();
    const mine = s.putRaw('holiday.jpg', new Uint8Array([1, 2, 3]), 1);
    s.putRaw('notes.txt', new Uint8Array([4]), 1);
    await syncFiles({ store: s, items, passphrases: PASSES, deps, loadFile, now: 1700000000000 });
    return s.files.get(mine).bytes.length === 3 && s.names().includes('notes.txt') && !s.log.remove.length;
  })());

  /* ---------------------------------------------------------------- garbage collection */
  section('Backup files folder: only the app deletes, and only what no kept backup uses');
  const NOW = 1700000000000 + 10 * 24 * 3600 * 1000;
  const mk = (hashes, at = 1700000000000) => { const s = fakeStore(); const present2 = new Map(); for (const h of hashes) { const uri = s.putRaw(blobName(h), new Uint8Array([1]), at); present2.set(h, { name: blobName(h), uri, at }); } return { s, present2 }; };
  const HA = 'a'.repeat(64), HB = 'b'.repeat(64), HC = 'c'.repeat(64);
  {
    const { s, present2 } = mk([HA, HB, HC]);
    const state = cleanIndex({ blobs: {} });
    const out = await collectGarbage({ store: s, present: present2, listed: [], keptBackups: [{ name: 'personal-tracker-auto-1.json', read: async () => new Set([HA]) }, { name: 'personal-tracker-auto-2.json', read: async () => new Set([HB]) }], inFlight: new Set(), state, passphrases: PASSES, deps, now: NOW });
    ck('only blobs no remaining backup refers to are removed', out.removed === 1 && s.log.remove.length === 1 && !present2.has(HC) && present2.has(HA) && present2.has(HB));
  }
  {
    const { s, present2 } = mk([HA, HB]);
    const out = await collectGarbage({ store: s, present: present2, listed: [], keptBackups: [{ name: 'a.json', read: async () => new Set([HA]) }, { name: 'b.json', read: async () => { throw new Error('cannot read'); } }], inFlight: new Set(), state: cleanIndex(null), passphrases: PASSES, deps, now: NOW });
    ck('if any kept backup cannot be read, nothing is deleted', out.removed === 0 && /could not be read/.test(out.skipped) && !s.log.remove.length);
  }
  {
    const { s, present2 } = mk([HA]);
    const out = await collectGarbage({ store: s, present: present2, listed: [], keptBackups: [], inFlight: new Set(), state: cleanIndex(null), passphrases: PASSES, deps, now: NOW });
    ck('with no backup to compare with, nothing is deleted', out.removed === 0 && !!out.skipped);
  }
  {
    const { s, present2 } = mk([HA]);
    const out = await collectGarbage({ store: s, present: present2, listed: null, keptBackups: [{ name: 'a.json', read: async () => new Set() }], inFlight: new Set(), state: cleanIndex(null), passphrases: PASSES, deps, now: NOW });
    ck('a folder listing that failed is never a reason to delete', out.removed === 0 && !s.log.remove.length);
  }
  {
    const { s, present2 } = mk([HA, HB], NOW - 3600 * 1000);
    const out = await collectGarbage({ store: s, present: present2, listed: [], keptBackups: [{ name: 'a.json', read: async () => new Set() }], inFlight: new Set(), state: cleanIndex(null), passphrases: PASSES, deps, now: NOW });
    ck('a file younger than a day is kept (a backup may be writing it)', out.removed === 0 && present2.size === 2 && YOUNG_MS === 24 * 3600 * 1000);
  }
  {
    const { s, present2 } = mk([HA, HB], 0);
    for (const v of present2.values()) delete v.at;
    const state = cleanIndex(null);
    const first = await collectGarbage({ store: s, present: present2, listed: [], keptBackups: [{ name: 'a.json', read: async () => new Set() }], inFlight: new Set(), state, passphrases: PASSES, deps, now: NOW });
    const notedAt = state.seen[HA];
    const soon = await collectGarbage({ store: s, present: present2, listed: [], keptBackups: [{ name: 'a.json', read: async () => new Set() }], inFlight: new Set(), state, passphrases: PASSES, deps, now: NOW + 3600 * 1000 });
    const second = await collectGarbage({ store: s, present: present2, listed: [], keptBackups: [{ name: 'a.json', read: async () => new Set() }], inFlight: new Set(), state, passphrases: PASSES, deps, now: NOW + 2 * 24 * 3600 * 1000 });
    ck('a file of unknown age is noted first and removed only on a run more than a day later', first.removed === 0 && notedAt === NOW && soon.removed === 0 && second.removed === 2);
  }
  {
    const { s, present2 } = mk([HA]);
    const out = await collectGarbage({ store: s, present: present2, listed: [], keptBackups: [{ name: 'a.json', read: async () => new Set() }], inFlight: new Set([HA]), state: cleanIndex(null), passphrases: PASSES, deps, now: NOW });
    ck('what the backup just made refers to is never removed', out.removed === 0 && present2.has(HA));
  }
  {
    const s = fakeStore();
    const keep = s.putRaw('family-photos.zip', new Uint8Array([1]), 1);
    const readme = s.putRaw(README_NAME, new Uint8Array([1]), 1);
    const odd = s.putRaw(`${HA}.jpg`, new Uint8Array([1]), 1);
    const old = s.putRaw(blobName(HC), new Uint8Array([1]), 1);
    const listed = await s.list();
    const present2 = new Map(listed.filter((f) => isBlobName(f.name)).map((f) => [blobHashOf(f.name), f]));
    await collectGarbage({ store: s, present: present2, listed, keptBackups: [{ name: 'a.json', read: async () => new Set() }], inFlight: new Set(), state: cleanIndex(null), passphrases: PASSES, deps, now: NOW });
    ck('files the app did not make are never deleted (other names, the README, look-alike names)', s.files.has(keep) && s.files.has(readme) && s.files.has(odd) && !s.files.has(old));
  }
  ck('planGc is pure: the same input gives the same plan', JSON.stringify(planGc({ present: new Map([[HA, { name: blobName(HA), uri: 'u', at: 1 }]]), kept: [{ name: 'a', hashes: new Set() }], state: cleanIndex(null), now: NOW })) === JSON.stringify(planGc({ present: new Map([[HA, { name: blobName(HA), uri: 'u', at: 1 }]]), kept: [{ name: 'a', hashes: new Set() }], state: cleanIndex(null), now: NOW })));

  section('Backup files folder: which hashes a kept backup file refers to');
  const bdeps = { aes, randomBytes: deps.randomBytes, gzip: deps.gzip, gunzip: deps.gunzip, iterations: 10000 };
  const chunksOf = async (backup, opts) => { const out = []; await sealBackupFile(backup, PASS, bdeps, (c) => { out.push(c); }, undefined, opts); return out.join(''); };
  const newFile = await chunksOf(built, { filesRef: true });
  ck('a backup that refers to the files folder says so in its head, in plain sight', headRefersToFiles(newFile.slice(0, 600)) === true && /"files":1/.test(newFile.slice(0, 300)));
  const oldFile = await chunksOf(inline);
  ck('one made before this has no such marker and refers to none', headRefersToFiles(oldFile.slice(0, 600)) === false && !/"files":1/.test(oldFile.slice(0, 300)));
  ck('a file that is not a backup is unknown (nothing is then deleted)', headRefersToFiles('{"hello":1}') === null && headRefersToFiles('') === null);
  ck('the file still opens as a backup (older readers ignore the marker)', JSON.stringify((await openBackupFiles([newFile], PASS, bdeps)).data) === JSON.stringify(built.data));
  const got = await hashesFromBackupText(newFile, PASSES, bdeps);
  ck('its hashes are read from the first part only', got.size === 3 && got.has(sha(A)) && got.has(sha(B)) && got.has(sha(C)));
  ck('an old file gives an empty list without being opened', (await hashesFromBackupText(oldFile, PASSES, bdeps)).size === 0);
  ck('a wrong key reads nothing (so nothing is deleted)', await hashesFromBackupText(newFile, ['wrong wrong wrong'], bdeps).then(() => false, () => true));

  /* ---------------------------------------------------------------- restore */
  section('Backup files folder: restore checks every file and restores the rest');
  const written = [];
  const writer = async (b64, ext) => { written.push({ bytes: fromBase64(b64), ext }); return `file:///new/${written.length}.${ext}`; };
  const roundTrip = JSON.parse(JSON.stringify(built));
  const source = await openFilesSource({ store, passphrases: PASSES, deps });
  const total = [...collectRefs(roundTrip.data).values()].reduce((s, e) => s + e.count, 0);
  const ticks = [];
  const resolver = restoreResolver(source, { total, onFile: (a, b) => ticks.push(`${a}/${b}`), base64Of: async (b) => toBase64(b) });
  const back = await unpackBackup(roundTrip, writer, { restoreScans: async (s, resolve) => { const r = await resolve(s.files[0].base64 ? parseToken(s.files[0].base64).hash : ''); return { written: r ? 1 : 0 }; } }, async () => true, resolver);
  const att = back.data.expenses.txns[0].attachments;
  ck('every file comes back with its exact bytes, name and kind', att.length === 2 && att[0].uri.startsWith('file:///new/') && att[0].name === 'receipt.jpg' && att[1].kind === 'pdf' && written.some((w) => Buffer.compare(Buffer.from(w.bytes), Buffer.from(A)) === 0) && written.some((w) => Buffer.compare(Buffer.from(w.bytes), Buffer.from(B)) === 0) && written.some((w) => Buffer.compare(Buffer.from(w.bytes), Buffer.from(C)) === 0));
  ck('notes, documents and the Scanner\'s PDFs come back too', back.data.notes.items[0].attachments[0].uri.startsWith('file:///new/') && back.data.documents.items[0].scan.uri.startsWith('file:///new/') && back.scansResult.written === 1);
  ck('nothing is left over from the references', !/fileHash|@@file|@@missing/.test(JSON.stringify(back.data)));
  ck('progress counts the attachments, n of N', ticks.length === total && ticks[ticks.length - 1] === `${total}/${total}` && resolver.summary().restored === total && resolver.summary().missing === 0 && resolver.summary().damaged === 0);

  // A missing and a damaged file.
  const broken = fakeStore();
  for (const [uri, f] of store.files) broken.putRaw(f.name, Uint8Array.from(f.bytes), f.at);
  broken.remove(broken.uriOf(blobName(sha(C))));                                       // deleted by someone
  const dmg = broken.uriOf(blobName(sha(B))); broken.files.get(dmg).bytes[broken.files.get(dmg).bytes.length - 30] ^= 255;       // changed by someone
  const src2 = await openFilesSource({ store: broken, passphrases: PASSES, deps });
  const resolver2 = restoreResolver(src2, { total, base64Of: async (b) => toBase64(b) });
  const written2 = [];
  const scanExtras = { restoreScans: async (s, resolve) => ({ written: (await resolve(parseToken(s.files[0].base64).hash)) ? 1 : 0 }) };
  const back2 = await unpackBackup(JSON.parse(JSON.stringify(built)), async (b64, ext) => { written2.push(b64); return `file:///new2/${written2.length}.${ext}`; }, scanExtras, async () => true, resolver2);
  const sum = resolver2.summary();
  ck('the files that can be restored are; the missing and damaged ones are counted with their reasons', sum.restored === 2 && sum.missing === 1 && sum.damaged === 3 && sum.total === 6, JSON.stringify(sum));
  ck('the damaged and missing ones are left out of the records (no broken link is kept)', back2.data.notes.items[0].attachments.length === 0 && back2.data.documents.items[0].scan === null && back2.data.expenses.txns[0].attachments.length === 1 && back2.data.expenses.txns[0].attachments[0].name === 'receipt.jpg');
  ck('the restore check then says plainly that some files are missing', (() => { const c = restoreCheck(built.data, back2.data); return !c.complete && c.files.inFile === 4 && c.files.missing === 2; })());
  ck('the Test-a-backup count sees files kept in the folder', attachmentCount(built.data).referenced === 4 && JSON.stringify(attachmentCount({ expenses: { txns: [{ attachments: [{ base64: 'x' }, { base64: 'y' }] }] } })) === '{"embedded":2,"linked":0}');

  // Without attachments.
  const resolver3 = restoreResolver(null, { total, base64Of: async (b) => toBase64(b) });
  const back3 = await unpackBackup(JSON.parse(JSON.stringify(built)), async () => { throw new Error('nothing should be written'); }, scanExtras, async () => true, resolver3);
  ck('"restore without attachments" restores every record and none of the files', back3.data.expenses.txns.length === 2 && back3.data.expenses.txns[0].attachments.length === 0 && back3.data.notes.items[0].attachments.length === 0);
  ck('and counts them as left out by choice, not as lost', resolver3.skipped() === total && resolver3.summary().missing === 0);
  const back4 = await unpackBackup(JSON.parse(JSON.stringify(built)), async () => { throw new Error('nothing should be written'); }, null, async () => true, null);
  ck('a backup that names files restores even if no folder is given (nothing is fetched)', back4.data.expenses.txns.length === 2 && back4.data.expenses.txns[0].attachments.length === 0);

  // A file that arrives under another file's name.
  const swapped = fakeStore();
  for (const [uri, f] of store.files) swapped.putRaw(f.name, Uint8Array.from(f.bytes), f.at);
  const aUri = swapped.uriOf(blobName(sha(A))), cUri = swapped.uriOf(blobName(sha(C)));
  swapped.files.get(aUri).bytes = Uint8Array.from(store.files.get(store.uriOf(blobName(sha(C)))).bytes);
  const src3 = await openFilesSource({ store: swapped, passphrases: PASSES, deps });
  ck('a file copied over another is caught, not restored as the wrong photo', (await src3.read(sha(A)).then(() => 'ok', (e) => e.reason)) === 'damaged' && (await src3.read(sha(C)).then(() => 'ok', () => 'bad')) === 'ok');

  section('Backup files folder: backups made before still restore, embedded photos and all');
  const legacy = JSON.parse(JSON.stringify(await buildFullBackup(db, async (uri) => (LOCAL[uri] ? toBase64(LOCAL[uri]) : null), undefined, null)));
  const legacyWritten = [];
  const legacyBack = await unpackBackup(legacy, async (b64, ext) => { legacyWritten.push(fromBase64(b64)); return `file:///legacy/${legacyWritten.length}.${ext}`; }, null, async () => true);
  ck('an old backup with the photos inside restores exactly as before', legacyBack.data.expenses.txns[0].attachments.length === 2 && legacyBack.data.expenses.txns[0].attachments[0].uri.startsWith('file:///legacy/') && legacyWritten.some((b) => Buffer.compare(Buffer.from(b), Buffer.from(A)) === 0) && legacyBack.data.documents.items[0].scan.uri.startsWith('file:///legacy/'));
  ck('and it needs no folder, no hash and no question', !collectRefs(legacy.data).size && !legacy.files);
  const oldSealed = await chunksOf(legacy);
  ck('a sealed old file opens and restores through the same path', (await openBackupFiles([oldSealed], PASS, bdeps)).data.expenses.txns[0].attachments[0].base64.length > 100);

  /* ---------------------------------------------------------------- smaller photos */
  section('Backup files folder: smaller photos in the backup (the originals are never touched)');
  ck('the setting is on by default and kept when the stored choice has none', DEFAULT_AUTO.smallerPhotos === true && normaliseAuto(null).smallerPhotos === true && normaliseAuto({ autoV2: true }).smallerPhotos === true && normaliseAuto({ smallerPhotos: false }).smallerPhotos === false);
  ck('a camera photo longer than 1600 px is re-saved smaller; a smaller one, a PNG or a PDF is not', wantsShrink({ on: true, ext: 'jpg', width: 4000, height: 3000 }) && wantsShrink({ on: true, ext: 'HEIC', width: 1200, height: 4000 }) && !wantsShrink({ on: true, ext: 'jpg', width: 1600, height: 1200 }) && !wantsShrink({ on: true, ext: 'png', width: 4000, height: 3000 }) && !wantsShrink({ on: true, ext: 'pdf', width: 4000, height: 3000 }) && !isShrinkType('pdf') && isShrinkType('jpeg'));
  ck('with the setting off nothing is re-saved', !wantsShrink({ on: false, ext: 'jpg', width: 4000, height: 3000 }));
  ck('the smaller picture is used only when it really is smaller', keepShrunk(1000, 600) && !keepShrunk(1000, 990) && !keepShrunk(1000, 0));
  const loaderSrc = read('src/backupFiles.js');
  ck('it uses the existing JPEG helper at long side 1600 and quality 0.8, inside the backup only', /toJpegPart\(item\.uri, \{ quality: SHRINK_QUALITY, maxSide: SHRINK_SIDE \}\)/.test(loaderSrc) && read('src/backupFilesCore.js').includes('SHRINK_SIDE = 1600') && read('src/backupFilesCore.js').includes('SHRINK_QUALITY = 0.8') && !/deleteAsync\(item\.uri|writeAsStringAsync\(item\.uri/.test(loaderSrc));
  ck('the backup run passes the setting on', /smallerPhotos: cfg0\.smallerPhotos/.test(read('src/autoBackup.js')));

  /* ---------------------------------------------------------------- the progress popup */
  section('Backup files folder: the popup shows photos and PDFs n of N');
  dismissBackup();
  startBackup('Backing up to this phone', true, ['phone'], 1);
  pushFiles(3, 12);
  ck('the count is kept', getBackupState().files.done === 3 && getBackupState().files.total === 12 && getBackupState().kind === 'backup');
  pushFiles(99, 12);
  ck('it never passes the total', getBackupState().files.done === 12);
  dismissBackup();
  startRestore('Restoring from your backup', 5);
  ck('a restore uses the same popup', getBackupState().kind === 'restore' && getBackupState().manual === true && getBackupState().phase === 'running' && getBackupState().files.total === 0);
  dismissBackup();
  ck('closing clears the counts', getBackupState().files.total === 0 && getBackupState().kind === 'backup');
  const ui = read('src/BackupProgress.js');
  ck('the sheet has a Photos and PDFs line and restore wording', /Photos and PDFs: \{done\} of \{total\}/.test(ui) && /Restoring…/.test(ui) && /Restore finished/.test(ui));

  /* ---------------------------------------------------------------- wiring */
  section('Backup files folder: wiring (phone folder and Google Drive both)');
  const ab = read('src/autoBackup.js');
  ck('the files go to each place BEFORE the backup file is sealed, so a backup never names a file that is not there', ab.indexOf('await syncPlace(') > 0 && ab.indexOf('await syncPlace(') < ab.indexOf('sealing = sealing || sealForPlaces'));
  ck('a place whose files could not be saved fails with the reason and writes no backup file', /The photos and PDFs could not be saved in the backup files folder/.test(ab) && /okPlaces\.includes\('phone'\)/.test(ab));
  ck('the clean-up comes after "Copies to keep" ran (the phone file was written and old copies removed), for both places', /await tidyPhone\(cfg0, synced\.phone, mine\)/.test(ab) && /await cleanPlace\(\{ sync: synced\.drive/.test(ab) && ab.indexOf('s.sink.done') < 0 && ab.indexOf('if (file) await file.done();') < ab.indexOf('async function tidyPhone'));
  ck('the Drive clean-up only runs when the Drive folder could be listed', /backups: r\.listed \? r\.files : null/.test(ab) && /let listed = true;/.test(ab));
  ck('the backup file says it refers to files', /filesRef: !!full\.files/.test(ab));
  const io = read('src/driveIo.js');
  ck('Drive\'s fallbacks in create are all still there', /\[name, 'application\/json'\], \[`\$\{name\}\.json`, 'application\/octet-stream'\]/.test(io) && /new Directory\(dirUri\)\.createFile\(n, mime\)/.test(io) && /SAF\.createFileAsync\(dirUri, n, mime\)/.test(io) && /application\/octet-stream/.test(io));
  ck('the files folder uses exact names and its own type, never the .json trick', /copyOneToDrive\(driveIo, \{ uri: tmp, name \}, dirUri, \{ exact: \{ mime: mimeFor\(name\) \} \}\)/.test(read('src/backupFiles.js')) && /exact \? String\(file\.name\)/.test(read('src/driveCopy.js')));
  // A fake Drive: exact names are kept and the old json names are not used.
  const driveMade = [];
  const fakeIo = { size: async () => 10, create: async (dir, name, exact) => { driveMade.push({ name, exact }); return `d://${name}`; }, openRead: () => ({ read: async () => new Uint8Array(10), close: async () => {} }), openWrite: () => ({ write: async () => {}, close: async () => {} }), appendSlice: async () => {}, remove: async () => {} };
  await copyOneToDrive(fakeIo, { uri: 'file:///c/x', name: `${h1}.mptf` }, 'dir', { exact: { mime: 'application/octet-stream' } });
  await copyOneToDrive(fakeIo, { uri: 'file:///c/y', name: 'personal-tracker-auto-2027-02-06-101500.json' }, 'dir');
  ck('copying a file keeps the exact name for the files folder, and the old naming for backups', driveMade[0].name === `${h1}.mptf` && driveMade[0].exact.mime === 'application/octet-stream' && driveMade[1].name === 'personal-tracker-auto-2027-02-06-101500' && !driveMade[1].exact);
  ck('the folder is made and found by the app itself; the person only picks the location', /ensureSubfolder\(parentUri, FILES_FOLDER/.test(read('src/backupFiles.js')) && /SAF\.makeDirectoryAsync\(dirUri, name\)/.test(io));
  const st2 = read('src/screens/Settings.js');
  ck('a restore looks in the folders chosen for backups, then asks once with the choice to restore without attachments', /openRestoreFiles\(backup, \{ folders: savedFolders\(await loadAutoCfg\(\)\)/.test(st2) && /Restore without them/.test(st2) && /Pick the folder/.test(st2) && /onDismiss: \(\) => resolve\('cancel'\)/.test(st2));
  ck('the result says plainly how many could not be restored and why', /could not be restored: \{n\} \(\{missing\} not found, \{damaged\} damaged or changed\)\. The files folder was changed or deleted\./.test(st2));
  const nf = ['src/backupFilesCore.js', 'src/backupFilesSync.js', 'src/backupFiles.js'].map(read).join('\n');
  ck('no bare catch in the new code (failures go through quiet(...))', !/catch \{\s*(return|[a-z]+ =|\})/.test(nf) && !/\.catch\(\(\) => \{\}\)/.test(nf));
  ck('blobs are handled one at a time (no Promise.all over files)', !/Promise\.all/.test(nf));

  /* ---------------------------------------------------------------- words */
  section('Backup files folder: Telugu and Hindi, and the release note');
  const rows = new Map(NEW_ROWS.map((r) => [r[0], r]));
  const words = [
    'Restoring…', 'Restore finished', 'Restore did not finish', 'Photos and PDFs: {done} of {total}', 'Each photo and PDF is checked as it comes back.', 'Saving photos and PDFs', 'Restoring photos and PDFs', 'Restoring from your backup',
    'The photos and PDFs are not in that folder', 'Where are the photos and PDFs?', 'Restore without them', 'Pick the folder',
    'Photos and PDFs that could not be restored: {n} ({missing} not found, {damaged} damaged or changed). The files folder was changed or deleted.',
    'Restored without photos and PDFs, as you chose: {n} left out', 'Smaller photos in backup',
    'Large camera photos are saved smaller inside the backup. The photos on your phone are never changed.',
    "Photos and PDFs are kept once each, locked, in a folder this app makes inside your backup folder: MyPersonalTracker-Files. Only this app manages this folder. Please don't rename or delete files inside it, or some photos and PDFs may not restore.",
    'That folder has no MyPersonalTracker-Files folder for this backup. Pick the folder that holds your backup files, or restore without the photos and PDFs.',
    'This backup keeps its photos and PDFs in a folder called MyPersonalTracker-Files, next to the backup files, and the app could not find it. Pick the folder that holds your backup files, or restore without the photos and PDFs.',
    'Some files were no longer on the phone', 'Files over 100 MB were left out',
  ];
  ck('every new line has a Telugu and a Hindi row', words.every((w) => rows.get(w)?.[1] && rows.get(w)?.[2]), words.filter((w) => !(rows.get(w)?.[1] && rows.get(w)?.[2])).join(' | '));
  ck('the place-holders survive in both languages', words.filter((w) => /\{\w+\}/.test(w)).every((w) => { const p = (x) => [...x.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(); return p(rows.get(w)[1]) === p(w) && p(rows.get(w)[2]) === p(w); }));
  const rel = RELEASES.find((r) => r.id === '2027-02-06-backup-files-folder');
  ck('a release note sits first, with a new id, three lines, Telugu and Hindi, no version bump', !!rel && RELEASES.indexOf(rel) >= 0 && rel.items.length === 3 && new Set(RELEASES.map((r) => r.id)).size === RELEASES.length && [rel.title, ...rel.items].every((x) => rows.get(x)?.[1] && rows.get(x)?.[2]) && JSON.parse(read('app.json')).expo.version === '1.2.4' && JSON.parse(read('package.json')).version === '1.0.0');
  ck('the note says the same honest thing as the screen', /Only this app manages that folder\. Please don't rename or delete files inside it, or some photos and PDFs may not restore\./.test(rel.items[1]));
  ck('no English line is listed twice in the new rows', new Set(NEW_ROWS.map((r) => r[0])).size === NEW_ROWS.length);
}
