import { createHash, randomBytes as nodeRandom, createCipheriv, createDecipheriv } from 'node:crypto';
import { gzip, ungzip } from 'pako';
import { fileKey } from '../../src/cloudCrypto.js';
import { blobName, MAX_FILE_BYTES, NOTE_TOO_BIG, NOTE_CHANGED, NOTE_CLEANUP, diffNeeded, planGc, cleanIndex, openBlob, backupNameTime, OLD_UNREADABLE_MS } from '../../src/backupFilesCore.js';
import { makeStager, syncFiles, collectGarbage } from '../../src/backupFilesSync.js';
import { NEW_ROWS } from '../../src/i18nNew.js';

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const aes = {
  async seal(key, plain, aad) { const iv = nodeRandom(12); const c = createCipheriv('aes-256-gcm', Buffer.from(key), iv); c.setAAD(Buffer.from(aad)); const ct = Buffer.concat([c.update(Buffer.from(plain)), c.final()]); return new Uint8Array(Buffer.concat([iv, ct, c.getAuthTag()])); },
  async open(key, combined, aad) { const b = Buffer.from(combined); const d = createDecipheriv('aes-256-gcm', Buffer.from(key), b.subarray(0, 12)); d.setAAD(Buffer.from(aad)); d.setAuthTag(b.subarray(b.length - 16)); return new Uint8Array(Buffer.concat([d.update(b.subarray(12, b.length - 16)), d.final()])); },
};
const deps = { aes, randomBytes: (n) => new Uint8Array(nodeRandom(n)), gzip: (b) => gzip(b), gunzip: (b) => ungzip(b), sha256Hex: async (b) => sha(b), key: (p, salt, it) => fileKey(p, salt, it), iterations: 10000 };
const PASSES = ['correct horse battery'];
const DAY = 24 * 3600 * 1000;

function fakeStore({ sizeOf } = {}) {
  const files = new Map();
  let n = 0;
  const log = { put: [], remove: [], size: 0 };
  return {
    files, log,
    list: async () => [...files.entries()].map(([uri, f]) => ({ name: f.name, uri, at: f.at })),
    size: async (uri) => { log.size++; return sizeOf ? sizeOf(uri, files.get(uri)) : files.get(uri)?.bytes.length ?? null; },
    get: async (uri) => files.get(uri).bytes,
    put: async (name, bytes) => { const uri = `mem://f/${++n}`; files.set(uri, { name, bytes: Uint8Array.from(bytes), at: undefined }); log.put.push(name); return { uri }; },
    remove: async (uri) => { log.remove.push(files.get(uri)?.name); files.delete(uri); },
    putRaw: (name, bytes, at) => { const uri = `mem://f/${++n}`; files.set(uri, { name, bytes, at }); return uri; },
    uriOf: (name) => [...files.entries()].find(([, f]) => f.name === name)?.[0],
  };
}
const mkItem = (bytes, ext = 'bin') => ({ hash: sha(bytes), size: bytes.length, uri: `file:///x/${sha(bytes).slice(0, 6)}.${ext}`, ext });

export async function run({ ck, section }) {
  /* H1 */
  section('Backup fixes: attachments over 100 MB are left out');
  ck('the limit is 100 MB', MAX_FILE_BYTES === 100 * 1024 * 1024);
  const A = new Uint8Array(3000).map((_, i) => (i * 7) % 251);
  const stg = makeStager({ info: async (u) => ({ size: u.includes('huge') ? 300 * 1024 * 1024 : A.length, mtime: 1 }), readBytes: async (u) => { if (u.includes('huge')) throw new Error('must never be read'); return A; }, sha256Hex: async (b) => sha(b) });
  const big = await stg.stage('file:///huge.mp4').catch((e) => e);
  ck('a 300 MB file is not read at all: no copy, listed in tooBig, reference stays', big === null && stg.tooBig.length === 1 && stg.items().length === 0);
  ck('a normal file is still staged', (await stg.stage('file:///ok.jpg'))?.hash === sha(A) && stg.items().length === 1);
  ck('the run note says it in plain words', NOTE_TOO_BIG === 'Files over 100 MB were left out' && !/1 GB/.test(NOTE_TOO_BIG));

  /* M1 */
  section('Backup fixes: a size of 0 or none is unknown, not damage');
  const H = 'a'.repeat(64);
  const st = { blobs: { [H]: { bytes: 500 } } };
  const d = (size) => diffNeeded([{ hash: H }], new Map([[H, { size }]]), st);
  ck('0 and null and missing are trusted', d(0).have.length === 1 && d(null).have.length === 1 && d(undefined).have.length === 1 && d(0).damaged.length === 0);
  ck('a real different size is still damaged', d(40).damaged.length === 1 && d(500).have.length === 1);

  const items = [mkItem(A, 'bin')];
  const loadFile = async () => ({ bytes: A, shrunk: false });
  const s1 = fakeStore();
  await syncFiles({ store: s1, items, passphrases: PASSES, deps, loadFile, now: 1 });
  const flaky = fakeStore({ sizeOf: () => 0 });
  for (const [u, f] of s1.files) flaky.files.set(u, f);
  const rz = await syncFiles({ store: flaky, items, record: {}, passphrases: PASSES, deps, loadFile, now: 2, verify: true });
  ck('weekly verify with Drive saying 0 does not rewrite the file', rz.repaired === 0 && rz.uploaded === 0 && !flaky.log.put.some((n) => n === blobName(items[0].hash)));

  // damaged: the old blob goes only after the new one is written
  const s2 = fakeStore();
  await syncFiles({ store: s2, items, passphrases: PASSES, deps, loadFile, now: 1 });
  const bu = s2.uriOf(blobName(items[0].hash));
  s2.files.get(bu).bytes = s2.files.get(bu).bytes.subarray(0, 40);
  const order = [];
  const put0 = s2.put, rem0 = s2.remove;
  s2.put = async (...a) => { order.push('put'); return put0(...a); };
  s2.remove = async (...a) => { order.push('remove'); return rem0(...a); };
  const rr = await syncFiles({ store: s2, items, passphrases: PASSES, deps, loadFile, now: 3, verify: true });
  ck('a really damaged blob is replaced, new one first, old one removed after', rr.repaired === 1 && order.indexOf('put') >= 0 && order.indexOf('put') < order.indexOf('remove') && (await openBlob(s2.files.get(rr.present.get(items[0].hash).uri).bytes, items[0].hash, PASSES, deps)).bytes.length === A.length);
  const s3 = fakeStore();
  await syncFiles({ store: s3, items, passphrases: PASSES, deps, loadFile, now: 1 });
  const bu3 = s3.uriOf(blobName(items[0].hash));
  s3.files.get(bu3).bytes = s3.files.get(bu3).bytes.subarray(0, 40);
  const p3 = s3.put;
  s3.put = async (name, b) => { if (/\.mptf$/.test(name)) throw new Error('drive full'); return p3(name, b); };
  const failed = await syncFiles({ store: s3, items, passphrases: PASSES, deps, loadFile, now: 3, verify: true }).catch((e) => e);
  ck('when the new put fails the old blob is not deleted', failed instanceof Error && s3.files.has(bu3));

  /* M2 + L1 */
  section('Backup fixes: a file that changes before upload is skipped, the rest go on');
  const Bb = new Uint8Array(2000).map((_, i) => (i * 3 + 1) % 255);
  const two = [mkItem(A, 'bin'), mkItem(Bb, 'bin')];
  const s4 = fakeStore();
  const r = await syncFiles({ store: s4, items: two, passphrases: PASSES, deps, loadFile: async (it) => ({ bytes: it.hash === two[0].hash ? new Uint8Array(A.length).fill(1) : Bb, shrunk: false }), now: 1 });
  ck('the changed file is in gone and changed, the other is uploaded, nothing throws', r.changed.length === 1 && r.gone.includes(two[0].hash) && r.uploaded === 1 && s4.files.size >= 2 && !s4.log.put.includes(blobName(two[0].hash)));
  ck('the note for it exists', NOTE_CHANGED === 'Some files changed while the backup was made');
  const stg2 = makeStager({ info: async () => ({ size: 3000, mtime: 7 }), readBytes: async () => A, sha256Hex: async (b) => sha(b) });
  await stg2.stage('file:///k.jpg');
  ck('(L1) the staged item carries its cache key (uri|size|mtime)', stg2.items()[0].key === 'file:///k.jpg|3000|7' && Object.keys(stg2.cache())[0] === stg2.items()[0].key);
  const fs = await import('node:fs');
  const bf = fs.readFileSync('src/backupFiles.js', 'utf8');
  ck('(L1) syncPlace drops the remembered hashes of changed files', /r\.changed\?\.length/.test(bf) && /delete st\.hashes\[k\]/.test(bf));

  /* L2 */
  section('Backup fixes: an unreadable old backup no longer blocks the clean-up for ever');
  const HA = 'a'.repeat(64), HB = 'b'.repeat(64), HC = 'c'.repeat(64);
  const NOW = Date.UTC(2027, 5, 1);
  const mk = (hashes) => { const s = fakeStore(); const present = new Map(); for (const h of hashes) { const uri = s.putRaw(blobName(h), new Uint8Array([1]), NOW - 20 * DAY); present.set(h, { name: blobName(h), uri, at: NOW - 20 * DAY }); } return { s, present }; };
  const oldName = 'personal-tracker-auto-2027-01-01-100000.json', youngName = 'personal-tracker-auto-2027-05-20-100000.json';
  const wrong = async () => { throw new Error('Wrong passphrase, or the backup is damaged'); };
  const run2 = async (kept, hashes = [HA, HB, HC]) => { const { s, present } = mk(hashes); const out = await collectGarbage({ store: s, present, listed: [], keptBackups: kept, inFlight: new Set(), state: cleanIndex(null), passphrases: PASSES, deps, now: NOW }); return { out, s, present }; };
  ck('backupNameTime reads the date in the name', backupNameTime(oldName) === new Date(2027, 0, 1, 10, 0, 0).getTime() && backupNameTime('personal-tracker-backup-x.json') === 0);
  let x = await run2([{ name: youngName, read: async () => new Set([HA]) }, { name: oldName, read: wrong }]);
  ck('wrong-key backup older than 60 days: the readable ones decide; what they use is kept, the rest goes', x.out.removed === 2 && x.present.has(HA) && !x.present.has(HB));
  x = await run2([{ name: youngName, read: async () => new Set([HA]) }, { name: youngName.replace('05-20', '05-25'), read: wrong }]);
  ck('wrong-key backup younger than 60 days: nothing is deleted, the reason is given', x.out.removed === 0 && /could not be read/.test(x.out.skipped));
  x = await run2([{ name: youngName, read: async () => new Set([HA]) }, { name: oldName, read: async () => { throw new Error('read failed: EIO'); } }]);
  ck('an old backup that failed to read for another reason (not the key) still blocks', x.out.removed === 0 && !!x.out.skipped);
  x = await run2([{ name: 'personal-tracker-backup-old.json', read: wrong }, { name: youngName, read: async () => new Set([HA]) }]);
  ck('an unreadable backup whose age is not known still blocks', x.out.removed === 0);
  x = await run2([{ name: oldName, read: wrong }]);
  ck('with no readable kept backup at all nothing is deleted', x.out.removed === 0 && !!x.out.skipped);
  const pg = planGc({ present: new Map([[HA, { name: blobName(HA), uri: 'u', at: 1 }]]), kept: [{ name: 'a', hashes: new Set([HA]) }, { name: 'o', hashes: null, ignorable: true, at: NOW - OLD_UNREADABLE_MS - 1 }], state: cleanIndex(null), now: NOW });
  ck('a blob a readable backup refers to is never removed', pg.remove.length === 0 && !pg.skipped);
  const sw = (await import('node:fs')).readFileSync('src/autoBackup.js', 'utf8');
  ck('the status text shows "Clean-up skipped"', NOTE_CLEANUP === 'Clean-up skipped' && /tidied\.phone = !!/.test(sw) && /tidied\.drive = !!/.test(sw) && /tidied\[place\] \? NOTE_CLEANUP/.test(sw));

  /* L3 */
  section('Backup fixes: the check of sizes goes a slice at a time');
  const many = [];
  for (let i = 0; i < 25; i++) many.push(mkItem(new Uint8Array(300).map((_, j) => (i * 11 + j) % 256), 'bin'));
  const bytesOf = new Map(many.map((it, i) => [it.uri, new Uint8Array(300).map((_, j) => (i * 11 + j) % 256)]));
  const load2 = async (it) => ({ bytes: bytesOf.get(it.uri), shrunk: false });
  const s5 = fakeStore({ sizeOf: () => 0 });
  await syncFiles({ store: s5, items: many, passphrases: PASSES, deps, loadFile: load2, now: 1 });
  s5.log.size = 0;
  const v1 = await syncFiles({ store: s5, items: many, record: {}, passphrases: PASSES, deps, loadFile: load2, now: 2, verify: true, verifyMax: 10 });
  const first = s5.log.size;
  const v2 = await syncFiles({ store: s5, items: many, record: { verifyAfter: v1.verifyNext }, passphrases: PASSES, deps, loadFile: load2, now: 3, verify: true, verifyMax: 10 });
  const v3 = await syncFiles({ store: s5, items: many, record: { verifyAfter: v2.verifyNext }, passphrases: PASSES, deps, loadFile: load2, now: 4, verify: true, verifyMax: 10 });
  ck('a run asks the folder about at most verifyMax files', first === 10);
  ck('the next runs carry on where the last stopped and the cycle wraps', !!v1.verifyNext && !!v2.verifyNext && v1.verifyNext !== v2.verifyNext && v3.verifyNext !== v2.verifyNext && s5.log.size === 30 && v3.verifyNext === [...many].map((i) => i.hash).sort()[4]);
  ck('syncPlace verifies a slice on every run, and remembers where it stopped', /verify: true, verifyMax/.test(bf) && /verifyAfter/.test(bf) && !/VERIFY_EVERY_MS/.test(bf));

  /* words */
  section('Backup fixes: Telugu and Hindi');
  const rows = new Map(NEW_ROWS.map((r2) => [r2[0], r2]));
  ck('every new line has a Telugu and a Hindi row', [NOTE_TOO_BIG, NOTE_CHANGED, NOTE_CLEANUP].every((w) => rows.get(w)?.[1] && rows.get(w)?.[2]));
  ck('no English line is listed twice', new Set(NEW_ROWS.map((r2) => r2[0])).size === NEW_ROWS.length);
}
