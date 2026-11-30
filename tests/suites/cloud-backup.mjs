import { randomBytes as nodeRandom, createCipheriv, createDecipheriv } from 'node:crypto';
import { gzip, ungzip } from 'pako';
import fs from 'node:fs';
import { sealBackup, openBackup, readCloudHeader, sealParts, openParts } from '../../src/cloudCrypto.js';
import { splitBlobs, planParts, assemble, joinBlobs, PART_CHARS } from '../../src/blobSplit.js';
import { packScans, unpackScans, packVault, unpackVault } from '../../src/appExtras.js';
import { buildFullBackup, unpackBackup, applyBackup } from '../../src/backup.js';
import { sizeText, whenText } from '../../src/cloudBackupCore.js';
import { openOnePart } from '../../src/cloudCrypto.js';
import { normaliseAuto, activePlaces, backupDue, DEFAULT_AUTO, worthBackup } from '../../src/autoBackupCore.js';

export async function run({ ck, section }) {
  section('Sealed backups: locked on the phone (the same sealing opens older cloud backups)');
  const aes = {
    async seal(key, plain, aad) { const iv = nodeRandom(12); const c = createCipheriv('aes-256-gcm', Buffer.from(key), iv); c.setAAD(Buffer.from(aad)); const ct = Buffer.concat([c.update(Buffer.from(plain)), c.final()]); return new Uint8Array(Buffer.concat([iv, ct, c.getAuthTag()])); },
    async open(key, combined, aad) { const b = Buffer.from(combined); const d = createDecipheriv('aes-256-gcm', Buffer.from(key), b.subarray(0, 12)); d.setAAD(Buffer.from(aad)); d.setAuthTag(b.subarray(b.length - 16)); return new Uint8Array(Buffer.concat([d.update(b.subarray(12, b.length - 16)), d.final()])); },
  };
  const deps = { aes, randomBytes: (n) => new Uint8Array(nodeRandom(n)), gzip: (b) => gzip(b), gunzip: (b) => ungzip(b), iterations: 10000 };
  const backup = { app: 'My_Personal_Tracker', exportedAt: '2026-10-08T10:00:00Z', data: { profile: { displayName: 'Ravi', email: 'r@x.com' }, expenses: { txns: Array.from({ length: 300 }, (_, i) => ({ id: `t${i}`, amount: i * 10, note: 'groceries ₹' })) }, notes: { items: [{ title: 'Secret plan 😀', body: 'bank pin 4321' }] } } };
  const sealed = await sealBackup(backup, 'correct horse battery', deps);
  ck('the file says what it is, with no readable data', readCloudHeader(sealed).iterations === 10000 && JSON.parse(sealed).cipher === 'AES-256-GCM' && JSON.parse(sealed).compression === 'gzip');
  ck('nothing of the user shows in the sealed text', !/Ravi|r@x\.com|groceries|Secret plan|4321|expenses|profile/.test(sealed));
  ck('the right passphrase gives the backup back exactly', JSON.stringify(await openBackup(sealed, 'correct horse battery', deps)) === JSON.stringify(backup));
  let wrong = '';
  try { await openBackup(sealed, 'a different passphrase', deps); } catch (e) { wrong = e.message; }
  ck('a wrong passphrase opens nothing', /Wrong passphrase/.test(wrong));
  const tampered = JSON.stringify({ ...JSON.parse(sealed), data: JSON.parse(sealed).data.slice(0, -8) + 'AAAAAAAA' });
  let bad = '';
  try { await openBackup(tampered, 'correct horse battery', deps); } catch (e) { bad = e.message; }
  ck('a changed file is refused', /Wrong passphrase|damaged/.test(bad));
  let short = '';
  try { await sealBackup(backup, 'short', deps); } catch (e) { short = e.message; }
  ck('a short passphrase is refused', /at least 8/.test(short));
  ck('two backups of the same data differ (fresh salt)', (await sealBackup(backup, 'correct horse battery', deps)) !== sealed);
  ck('compression makes a big repetitive backup small', sealed.length < JSON.stringify(backup).length);
  let notOurs = '';
  try { readCloudHeader('{"app":"x"}'); } catch (e) { notOurs = e.message; }
  ck('a stranger\'s file is refused', /not a Personal Tracker cloud backup/.test(notOurs));
  const big = { data: { notes: { items: Array.from({ length: 4000 }, (_, i) => ({ id: i, body: `note ${i} ₹ 😀 ` + 'x'.repeat(200) })) } } };
  const bigSealed = await sealBackup(big, 'correct horse battery', deps);
  ck('a multi-megabyte backup seals and opens exactly', JSON.stringify(await openBackup(bigSealed, 'correct horse battery', deps)) === JSON.stringify(big));

  section('Older cloud backups: list rules');
  ck('a time label', /^Today \d\d:\d\d$/.test(whenText(new Date().toISOString())) && whenText('nope') === '');
  section('No cloud place any more: backups go only to the phone folder and the person\'s Drive');
  const cfg = normaliseAuto({ autoV2: true });
  ck('the settings carry no cloud entry and no cloud-start answer', !('cloud' in DEFAULT_AUTO) && !('cloudStart' in DEFAULT_AUTO) && !('cloud' in cfg) && !('cloudStart' in cfg) && !('cloud' in cfg.last));
  ck('old saved settings with a cloud entry lose it', !('cloud' in normaliseAuto({ enabled: true, cloud: { on: true, keep: 10 }, cloudStart: { how: 'fresh' }, last: { cloud: { ok: true } } })) && !('cloud' in normaliseAuto({ last: { cloud: { ok: true } } }).last));
  ck('only the phone folder and Drive are places, and only when switched on and set up', activePlaces(cfg).length === 0 && activePlaces(normaliseAuto({ enabled: true, drive: { on: true } })).length === 0 && activePlaces(normaliseAuto({ enabled: true, drive: { on: true, folderUri: 'content://com.google.android.apps.docs.storage/tree/abc' } })).join() === 'drive' && activePlaces(normaliseAuto({ enabled: true, phone: { on: true, folderUri: 'content://x' }, drive: { on: true, folderUri: 'content://com.google.android.apps.docs.storage/tree/abc' } })).join() === 'phone,drive');
  const now = Date.now();
  ck('with no place chosen nothing is due', !backupDue(cfg, now));
  const fresh = { data: { profile: { displayName: 'Ravi' }, settings: {}, todos: { items: [] } } };
  ck('no empty backup: a fresh install is not worth an automatic copy, any record or sealed password is', !worthBackup(fresh) && worthBackup({ data: { notes: { items: [{ id: 'n' }] } } }) && worthBackup({ data: {}, vaultSealed: 'x' }));

  section('Old cloud backups: the owner\'s script (read-only now)');
  const gs = fs.readFileSync(new URL('../../apps-script/UserSheet.gs', import.meta.url), 'utf8');
  ck('old backups are in the one given Drive folder', /var ROOT_FOLDER_ID = '1eJLOLg2hQJ_yMenc5viDoKfqCoJ2YpBt';/.test(gs) && /DriveApp\.getFolderById\(ROOT_FOLDER_ID\)/.test(gs) && !/getFoldersByName\(ROOT_FOLDER\)/.test(gs));
  ck('the script never makes a folder or a file any more', !/createFolder|createFile|folderName_/.test(gs) && !/req\.action === 'backupPut'|function backupPut_/.test(gs));
  ck('a user\'s folder is found from that account\'s own record, never from a name the caller sends', /function userFolder_\(email\)/.test(gs) && /var cur = keysRead_\(keys, email\);[\s\S]*?var id = String\(cur\.v\[3\] \|\| ''\);/.test(gs) && !/getFoldersByName\(id\)/.test(gs) && !/req\.(folder|installId|userName)/.test(gs.split('function backupList_')[1].split('function sheet_')[0]));
  ck('a recorded folder must be inside the root folder, so a record can never point at another place', /function inRoot_\(folder, root\)/.test(gs) && /inRoot_\(f, root\)/.test(gs));
  ck('listing or restoring only looks a folder up', /userFolder_\(email\)/.test(gs) && !/userFolder_\(email, true\)/.test(gs));
    ck('every old-backup call needs the secret', ['backupList_', 'backupGet_'].every((f) => new RegExp(`function ${f}\\(req(, lock)?\\) \\{\\s+var email = authed_\\(req\\);\\s+if \\(!email\\) return \\{ error: 'Unauthorised' \\}`).test(gs)));
  ck('the secret is given only after the email code check', /var keys = newSecret_\(email, aware(, reviewer \? reviewSecret_\(\) : '')?\);\s+return aware \? \{ ok: true, secret: keys\.secret, msgKey: keys\.msgKey/.test(gs) && gs.indexOf('var keys = newSecret_(email, aware') > gs.indexOf("return { error: 'Wrong code' }"));

  section('Older cloud backups: restore stays, upload and the offer are gone');
  const ab = fs.readFileSync(new URL('../../src/autoBackup.js', import.meta.url), 'utf8');
  const abCore = fs.readFileSync(new URL('../../src/autoBackupCore.js', import.meta.url), 'utf8');
  const cbSrc = fs.readFileSync(new URL('../../src/cloudBackup.js', import.meta.url), 'utf8');
  const st = fs.readFileSync(new URL('../../src/screens/Settings.js', import.meta.url), 'utf8');
  ck('the app no longer uploads a backup to the cloud', !/uploadCloud|backupToCloudNow|snapshotCloud|cloudUploadHeld|worthCloudBackup|'cloud'/.test(ab) && !/CLOUD_DAYS|CLOUD_KEEP_OPTIONS|cloudStart|cloudUploadHeld/.test(abCore) && !/backupPut|uploadCloud|verifyUpload|setSaved|planParts/.test(cbSrc));
  ck('the cloud settings group and the restore offer are deleted', !fs.existsSync(new URL('../../src/CloudBackupSettings.js', import.meta.url)) && !fs.existsSync(new URL('../../src/CloudRestoreOffer.js', import.meta.url)) && !/CloudBackupSettings|Back up to the cloud/.test(st));
  ck('listing, downloading and opening cloud backups that already exist is kept', /export async function listCloud/.test(cbSrc) && /export async function downloadCloud/.test(cbSrc) && /action: 'backupList'/.test(cbSrc) && /action: 'backupGet'/.test(cbSrc));
  ck('Settings has no "Older cloud backups" any more (Google Drive is the only restore); the cloud library still reads old backups', !/label="Older cloud backups"/.test(st) && !/openCloudRestore/.test(st) && /downloadCloud/.test(fs.readFileSync(new URL('../../src/cloudBackup.js', import.meta.url), 'utf8')));
  ck('the account key that locks the phone files, and Delete my account, are kept', /export const getPassphrase/.test(cbSrc) && /export async function saveMsgKey/.test(cbSrc) && /export const hasPassphrase/.test(cbSrc) && /export async function deleteAccount/.test(cbSrc));
  ck('a backup is still refused without the key, so no readable copy is ever written', /if \(!pass\) throw new Error\(NEED_PASSPHRASE\)/.test(cbSrc));

  section('Cloud backup: slow server');
  const us = fs.readFileSync(new URL('../../src/userSheet.js', import.meta.url), 'utf8');
  ck('reads wait up to 70 s and retry once after a timeout; opening a part waits up to 3 minutes', /backupList' \? 70000/.test(us) && /action === 'backupGet' \? 180000/.test(us) && /r\.slow && \(body\.action === 'backupList' \|\| body\.action === 'backupGet'\)/.test(us));
  ck('a timeout is told apart from no internet', /slow, error: slow/.test(us) && /slow to answer/.test(us));
  const gs2 = fs.readFileSync(new URL('../../apps-script/UserSheet.gs', import.meta.url), 'utf8');
  ck('the script has a one-time authorise-and-check function', /function setupDrive\(\)/.test(gs2) && /DriveApp\.getFolderById\(ROOT_FOLDER_ID\)/.test(gs2.split('function setupDrive')[1]));

  section('Older cloud backups: big backups in parts still open');
  const png = (n) => 'iVBORw0KGgo' + 'A'.repeat(n);          // stands for a photo's base64
  const full = { app: 'My_Personal_Tracker', data: { profile: { displayName: 'Ravi' }, healthRecords: { patients: [{ id: 'p1', files: [{ name: 'xray.jpg', base64: png(70000) }, { name: 'scan.pdf', base64: png(120000) }] }] }, expenses: { txns: [{ id: 't1', att: [{ base64: png(65000) }] }] }, scans: { files: [{ name: 'big.pdf', base64: png(12000000) }] } } };
  const sp = splitBlobs(full);
  ck('every embedded file is pulled out of the records', sp.blobs.length === 4 && sp.blobs.every((b) => b.data.length >= 60000) && JSON.stringify(sp.core).length < 2000 && /\$blob/.test(JSON.stringify(sp.core)));
  const parts = planParts(sp.blobs);
  ck('a 12 MB scan is cut into pieces and no part is over the limit', parts.length >= 3 && parts.every((p) => p.reduce((n, x) => n + x.data.length, 0) <= PART_CHARS));
  ck('the pieces put every file back exactly', JSON.stringify(joinBlobs(sp.core, assemble(parts))) === JSON.stringify(full));
  let miss = '';
  try { assemble(parts.slice(0, -1)); } catch (e) { miss = e.message; }
  ck('a missing part is noticed, never silently dropped', /missing/.test(miss));
  const texts = await sealParts([{ kind: 'core', data: sp.core }, ...parts.map((p) => ({ kind: 'blobs', pieces: p }))], 'correct horse battery', deps, 'set12345678');
  ck('every part is sealed and shows nothing readable', texts.length === parts.length + 1 && texts.every((t) => !/xray\.jpg|iVBORw0KGgoAAAAAAAA|healthRecords|displayName/.test(t)));
  const opened = await openParts(texts, 'correct horse battery', deps);
  ck('opened with the passphrase the whole backup comes back byte for byte', JSON.stringify(joinBlobs(opened[0].data, assemble(opened.slice(1).map((p) => p.pieces)))) === JSON.stringify(full));
  ck('parts in any order open the same', JSON.stringify((await openParts([...texts].reverse(), 'correct horse battery', deps)).length) === JSON.stringify(texts.length));
  let wrongSet = '';
  try { await openParts(texts, 'another passphrase', deps); } catch (e) { wrongSet = e.message; }
  ck('a wrong passphrase opens nothing', /Wrong passphrase/.test(wrongSet));
  let dropped = '';
  try { await openParts(texts.slice(0, -1), 'correct horse battery', deps); } catch (e) { dropped = e.message; }
  ck('a dropped part is refused', /incomplete/.test(dropped));
  const swapped = [...texts]; const t0 = JSON.parse(swapped[1]); const t1 = JSON.parse(swapped[2]); swapped[1] = JSON.stringify({ ...t0, data: t1.data }); swapped[2] = JSON.stringify({ ...t1, data: t0.data });
  let sw = '';
  try { await openParts(swapped, 'correct horse battery', deps); } catch (e) { sw = e.message; }
  ck('swapped parts are refused (each part\'s place is authenticated)', /Wrong passphrase|damaged/.test(sw));
  
  section('Every backup is the whole app: scans and passwords');
  const store = new Map([['a.pdf', 'JVBERi0xLjQ='], ['b.PDF', 'JVBERi0yLjA='], ['notes.txt', 'xx']]);
  const fakeFs = {
    readDirectoryAsync: async () => [...store.keys()],
    readAsStringAsync: async (u) => store.get(u.split('/').pop()),
    makeDirectoryAsync: async () => {},
    writeAsStringAsync: async (u, b) => { store.set(u.split('/').pop(), b); },
  };
  const packed = await packScans(fakeFs, 'file:///scans/');
  ck('only the scanner PDFs are packed, with their content', packed.files.length === 2 && packed.files.every((f) => /pdf$/i.test(f.name)) && packed.files[0].base64.length > 4);
  ck('no scans means nothing is added', (await packScans({ readDirectoryAsync: async () => [] }, 'x/')) === null && (await packScans({ readDirectoryAsync: async () => { throw new Error('no dir'); } }, 'x/')) === null);
  const restoreStore = new Map([['a.pdf', 'MINE']]);
  const fs2 = { ...fakeFs, readDirectoryAsync: async () => [...restoreStore.keys()], writeAsStringAsync: async (u, b) => { restoreStore.set(u.split('/').pop(), b); } };
  const un = await unpackScans(packed, fs2, 'file:///scans/');
  ck('a restore adds missing scans and keeps one already here', un.written === 1 && un.kept === 1 && restoreStore.get('a.pdf') === 'MINE' && restoreStore.has('b.PDF'));
  ck('a hostile file name cannot leave the folder', (await unpackScans({ files: [{ name: '../../evil.pdf', base64: 'AAAA' }] }, fs2, 'file:///scans/')).written === 1 && [...restoreStore.keys()].every((k) => !k.includes('/')));
  const logins = [{ id: 'a', portal: 'Gmail', username: 'me@x.com', password: 'Zq7!kLm2' }];
  const sealer = async (e, p) => sealBackup({ logins: e }, p, deps);
  const vault = await packVault('correct horse battery', logins, sealer);
  ck('the saved passwords are sealed, never in the clear', typeof vault === 'string' && !/Gmail|me@x\.com|Zq7/.test(vault));
  ck('no passphrase yet means the passwords are left out, not written in the clear', (await packVault('', logins, sealer)) === null && (await packVault('short', logins, sealer)) === null && (await packVault('correct horse battery', [], sealer)) === null);
  const saved = [];
  const added = await unpackVault(vault, 'correct horse battery', { open: async (t, p) => (await openBackup(t, p, deps)).logins, existing: async () => [], save: async (e) => { saved.push(e); } });
  ck('a restore brings the passwords back', added === 1 && saved[0].portal === 'Gmail' && saved[0].password === 'Zq7!kLm2');
  let badPass = '';
  try { await unpackVault(vault, 'wrong passphrase!!', { open: async (t, p) => (await openBackup(t, p, deps)).logins, existing: async () => [], save: async () => {} }); } catch (e) { badPass = e.message; }
  ck('a wrong passphrase restores nothing', /Wrong passphrase/.test(badPass));
  const built = await buildFullBackup({ schema: 2, profile: { displayName: 'Ravi' } }, async () => 'AAAA', undefined, { scans: async () => packed, vault: async () => vault });
  ck('a full backup carries the scans in its data and the sealed passwords beside it', built.data.scans.files.length === 2 && built.vaultSealed === vault && !JSON.stringify(built).includes('Zq7'));
  const noExtras = await buildFullBackup({ schema: 2, profile: { displayName: 'Ravi' } }, async () => 'AAAA');
  ck('without extras nothing changes', !noExtras.data.scans && !noExtras.vaultSealed);
  const failing = await buildFullBackup({ schema: 2, profile: { displayName: 'Ravi' } }, async () => 'AAAA', undefined, { scans: async () => { throw new Error('disk'); }, vault: async () => { throw new Error('keystore'); } });
  ck('a failing extra never loses the records', failing.data.profile.displayName === 'Ravi');
  const unpackedB = await unpackBackup(built, undefined, { restoreScans: async (s) => ({ written: s.files.length }) });
  ck('unpacking takes the scans out of the records and writes them; the sealed passwords stay on the side', !unpackedB.data.scans && unpackedB.scansResult.written === 2 && unpackedB.vaultSealed === vault);
  ck('applying that backup never turns scans or passwords into records', !('scans' in applyBackup({ profile: {} }, unpackedB, 'merge')) && !('vaultSealed' in applyBackup({ profile: {} }, unpackedB, 'replace')));

  section('Older cloud backups: the script keeps every part together');
  const gs3 = fs.readFileSync(new URL('../../apps-script/UserSheet.gs', import.meta.url), 'utf8');
  ck('parts are named by set, part and total, and only complete sets are listed or restored', /var PART_RE = \/\^backup-/.test(gs3) && /filter\(complete_\)/.test(gs3) && /complete_\(sets\[i\]\)/.test(gs3));
  ck('nothing is trimmed or written any more: no pruning, no cooldown, no part limits', !/KEEP_BACKUPS|keptSets_|BACKUP_COOLDOWN|MAX_PARTS|MAX_BACKUP_CHARS|OPEN_SET_TTL|setTrashed\(true\)/.test(gs3.replace(/function deleteAccount[\s\S]*?\n\}\n/, '')));
  ck('older single-file backups still work', /\(\?:-p\(\\d\+\)of\(\\d\+\)\)\?/.test(gs3) && /m\[2\] === undefined \? 0/.test(gs3));

  section('Trust: opening one part, reports, owner summary');
  const coreObj = { kind: 'core', data: { profile: { displayName: 'Ravi' }, n: [1, 2, 3] } };
  const sealed1 = await sealParts([coreObj], 'correct horse battery', deps, 'set12345678');
  const onePart = await openOnePart(sealed1[0], 'correct horse battery', deps);
  ck('one part can be opened alone, for the check after an upload', JSON.stringify(onePart) === JSON.stringify(coreObj));
  let wrongOne = '';
  try { await openOnePart(sealed1[0], 'nope nope nope', deps); } catch (e) { wrongOne = e.message; }
  ck('and a wrong passphrase still opens nothing', /Wrong passphrase/.test(wrongOne));
  const gs4 = fs.readFileSync(new URL('../../apps-script/UserSheet.gs', import.meta.url), 'utf8');
  ck('reports need the account secret, are limited, and are written to a sheet nobody reads back', /function report_\(req\)\s*\{\s+var email = authed_\(req\);\s+if \(!email\) return \{ error: 'Unauthorised' \}/.test(gs4) && /slice\(0, 8000\)/.test(gs4) && /getSheetByName\('Reports'\)/.test(gs4) && !/Reports'\)\.getRange\(.*getValues/.test(gs4));
  ck('the owner\'s summary shows counts, dates and sizes only, never opening a backup', /function adminSummary\(\)/.test(gs4) && !/getDataAsString/.test(gs4.split('function adminSummary')[1]));
  const rp = fs.readFileSync(new URL('../../src/screens/ReportProblem.js', import.meta.url), 'utf8');
  ck('a report goes straight to the owner when signed in, and falls back to the share sheet so it is never lost', /sendReport\(data\.profile\?\.email, kind, message\)/.test(rp) && /Share\.share\(\{ message \}\)/.test(rp));

  section('Cloud backup: the key is made once, not three times a run');
  const aMemo1 = await sealParts([{ kind: 'core', data: { x: 1 } }], 'memo passphrase 1', deps, 'setaaaaaaaa');
  const tMemo0 = Date.now();
  const aMemo2 = await sealParts([{ kind: 'core', data: { x: 2 } }], 'memo passphrase 1', deps, 'setbbbbbbbb');
  const dtMemo = Date.now() - tMemo0;
  const sMemo1 = JSON.parse(aMemo1[0]).kdf.salt; const sMemo2 = JSON.parse(aMemo2[0]).kdf.salt;
  ck('the second backup in a while reuses the salt and the made key (no second key-making)', sMemo1 === sMemo2 && dtMemo < 100, `${dtMemo} ms`);
  ck('every part still opens, and has its own place in the set', (await openParts(aMemo2, 'memo passphrase 1', deps))[0].data.x === 2 && JSON.parse(aMemo1[0]).set !== JSON.parse(aMemo2[0]).set);
  const aMemo3 = await sealParts([{ kind: 'core', data: { x: 3 } }], 'another passphrase 22', deps, 'setcccccccc');
  ck('another passphrase gets its own salt and key', JSON.parse(aMemo3[0]).kdf.salt !== sMemo1 && (await openParts(aMemo3, 'another passphrase 22', deps))[0].data.x === 3);
  let badMemo = '';
  try { await openParts(aMemo2, 'another passphrase 22', deps); } catch (e) { badMemo = e.message; }
  ck('the wrong passphrase still fails after keys were remembered', /Wrong passphrase/.test(badMemo));
}
