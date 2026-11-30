import fs from 'node:fs';
import { uriHost, uriKind, legacyFirst, isAccessProblem, plainMessage, makeRunLog, copyOneToDrive, SINGLE_WRITE_MAX } from '../../src/driveCopy.js';
import { driveIo, listFolder, ensureSubfolder, usableFolderUri, utf8Prefix } from '../../src/driveIo.js';
import { collectGarbage } from '../../src/backupFilesSync.js';
import { blobName, cleanIndex } from '../../src/backupFilesCore.js';

/**
 * The backup folders on a phone and in Google Drive: which file module can touch which address (read from the module's own Kotlin source
 * in node_modules/expo-file-system), the order in which ways are tried, the whole-but-private error text, one log line per failure per run,
 * and the Drive copy that reports 0 bytes. Registered by the lead (not in tests/run.mjs yet): node tests/one.mjs suites/backup-saf-fixes.mjs
 */
const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const PHONE = 'content://com.android.externalstorage.documents/tree/primary%3APersonal%20Tracker%20app';
const PHONE_DOC = `${PHONE}/document/primary%3APersonal%20Tracker%20app%2FMyPersonalTracker-Files`;
const DRIVE = 'content://com.google.android.apps.docs.storage/tree/acc%3D1%3Bdoc%3Dencoded%3DAbCd';
const DOWNLOADS = 'content://com.android.providers.downloads.documents/tree/downloads';

const bytes = (n, seed = 1) => Array.from({ length: n }, (_, i) => (i * 7 + seed) & 255);

/** A fake Drive for copyOneToDrive: `opt` makes it misbehave (size reported 0 or late, nothing really written...). */
function fake(files, opt = {}) {
  const dst = new Map();
  const log = { opens: 0, appends: 0, removed: [], maxSlice: 0, writes: 0, probes: 0 };
  let n = 0;
  let asked = 0;
  const io = {
    size: async (uri) => {
      if (files[uri]) return files[uri].length;
      if (!dst.has(uri)) return null;
      asked++;
      if (opt.lateSizeAfter && asked <= opt.lateSizeAfter) return 0;
      if (opt.alwaysZero) return 0;
      return dst.get(uri).length;
    },
    create: async (dir) => { const uri = `${dir}/doc${++n}`; dst.set(uri, []); return uri; },
    openRead: (uri) => { let pos = 0; return { read: async (len) => { log.maxSlice = Math.max(log.maxSlice, len); const b = files[uri].slice(pos, pos + len); pos += b.length; return Uint8Array.from(b); }, close: () => {} }; },
    openWrite: (uri) => { log.opens++; return { write: async (b) => { log.writes++; if (!opt.dropWrites) dst.get(uri).push(...b); }, close: () => {} }; },
    appendSlice: async (s, d, position, length) => { log.appends++; if (opt.appendWorks) dst.get(d).push(...files[s].slice(position, position + length)); },
    remove: async (uri) => { log.removed.push(uri); dst.delete(uri); },
  };
  if (opt.probe) io.probe = async (uri) => { log.probes++; return opt.probe(uri, dst); };
  return { io, dst, log };
}

export async function run({ ck, section }) {
  section('Backup folders: which address the old file module can touch (proved from its Kotlin source)');
  ck('the phone\'s own storage is "saf", Drive and Downloads are "content", file and rubbish are not', uriKind(PHONE) === 'saf' && uriKind(PHONE_DOC) === 'saf' && uriKind(DRIVE) === 'content' && uriKind(DOWNLOADS) === 'content' && uriKind('file:///data/x') === 'file' && uriKind('/data/x') === 'file' && uriKind('http://x') === 'other' && uriKind('') === 'other');
  ck('the old module goes first for file and phone storage only; Drive and every other provider go the newer way', legacyFirst(PHONE) && legacyFirst('file:///a') && !legacyFirst(DRIVE) && !legacyFirst(DOWNLOADS));
  ck('only the provider is kept of an address', uriHost(PHONE_DOC) === 'com.android.externalstorage.documents' && uriHost(DRIVE) === 'com.google.android.apps.docs.storage' && uriHost('file:///data/user/0/x') === 'file' && uriHost('') === '');
  ck('refusals about permission or the kind of address are told apart from other failures', isAccessProblem(new Error(`Location '${PHONE}' isn't writable.`)) && isAccessProblem(new Error('Unsupported scheme for location')) && isAccessProblem(new Error('The URI is not a Storage Access Framework URI')) && !isAccessProblem(new Error('disk full')));
  const kt = fs.readFileSync(new URL('../../node_modules/expo-file-system/android/src/main/java/expo/modules/filesystem/legacy/FileSystemLegacyModule.kt', import.meta.url), 'utf8');
  ck('the installed module really has that rule (so this suite notices a library change)', /scheme == "content" && host\?\.startsWith\("com\.android\.externalstorage"\)/.test(kt) && /uri\.isSAFUri -> context\.contentResolver\.openInputStream/.test(kt));

  section('Backup folders: an error is written whole, with no folder or file names');
  const raw = new Error(`Call to function 'ExponentFileSystem.createSAFFileAsync' has been rejected. Caused by: java.io.IOException: Location '${PHONE}' isn't writable.`);
  const raw2 = new Error(`Call to function ExponentFileSystem.readSAFDirectoryAsync has been rejected. Caused by: java.io.IOException: Location '${PHONE_DOC}' isn't readable.`);
  const text = plainMessage(raw2);
  ck('the module\'s long opening is shortened and the reason is whole', /^ExponentFileSystem\.readSAFDirectoryAsync \(IOException\): Location 'content:\/\/com\.android\.externalstorage\.documents\/…' isn't readable\.$/.test(text), text);
  ck('no folder name of the person is left', !/Personal|Tracker|primary|%3A/.test(`${text}${plainMessage(raw)}${plainMessage(new Error(`x file:///data/user/0/com.me/cache/Holiday Photos/a.jpg y`))}`));
  ck('a long message is kept up to the limit, with a mark when cut', plainMessage('a'.repeat(900), 100).length === 100 && plainMessage('a'.repeat(900), 100).endsWith('…') && plainMessage(new Error('short')) === 'short');

  section('Backup folders: one problem-log line per failure per run');
  const lines = [];
  const rl = makeRunLog((source, err) => lines.push(`${source}|${err.message}`));
  const a = rl.report('backupFiles', 'files folder', raw2);
  const b = rl.report('driveIo', 'list the chosen folder', raw2);
  const c = rl.report('autoBackup', 'open the phone folder', new Error(raw2.message));
  const d = rl.report('autoBackup', 'other', raw);
  ck('the same refusal from three places is written once; a different one is written too', a === true && b === false && c === false && d === true && lines.length === 2 && /^backupFiles\|files folder: /.test(lines[0]));
  rl.begin();
  ck('a new run writes it again', rl.report('backupFiles', 'files folder', raw2) === true && lines.length === 3);
  const throwing = makeRunLog(() => { throw new Error('log broken'); });
  ck('a log that fails changes nothing', throwing.report('x', 'y', new Error('boom')) === true);
  const ab = src('src/autoBackup.js');
  const bf = src('src/backupFiles.js');
  const sy = src('src/backupFilesSync.js');
  const io = src('src/driveIo.js');
  ck('the run starts a new log, and every place reports through it', /runLog\.begin\(\);/.test(ab) && /runLog\.report\('autoBackup'/.test(ab) && !/quiet\('autoBackup'\)\(e\)/.test(ab.split('// ---------- the run')[0].split('async function phoneFile')[1] || '') && /runLog\.report\('backupFiles'/.test(bf) && /runLog\.report\('backupFiles'/.test(sy) && /runLog\.report\('driveIo'/.test(io));
  ck('a restore starts a new log too', /export async function openRestoreFiles[\s\S]*?runLog\.begin\(\);/.test(bf));
  ck('the error a place shows is the whole text with addresses cut to their provider', /const errText = \(e\) => plainMessage\(e, 460\);/.test(ab) && /error: errText\(e\)/.test(ab));

  section('Backup folders: the way in is chosen by the address (nothing is sent to a module that rejects it)');
  const listErr = async (u) => { try { await listFolder(u); return ''; } catch (e) { return e.message; } };
  const phoneList = await listErr(PHONE);
  const driveList = await listErr(DRIVE);
  ck('the phone\'s folder is listed the old way first, then the newer way', phoneList.indexOf('list old') >= 0 && phoneList.indexOf('list old') < phoneList.indexOf('list new'), phoneList);
  ck('a Drive folder is never sent to the old module (it would only say "not a Storage Access Framework URI")', /list new/.test(driveList) && !/list old/.test(driveList), driveList);
  const folderErr = async (u) => { try { await ensureSubfolder(u, 'MyPersonalTracker-Files', async () => []); return ''; } catch (e) { return e.message; } };
  const phoneMk = await folderErr(PHONE);
  const driveMk = await folderErr(DRIVE);
  ck('making the sub-folder: the phone old then new; Drive the newer Directory.createDirectory only', phoneMk.indexOf('folder old') >= 0 && phoneMk.indexOf('folder old') < phoneMk.indexOf('folder new') && /folder new/.test(driveMk) && !/folder old/.test(driveMk), `${phoneMk} || ${driveMk}`);
  const mkErr = async (u, exact) => { try { await driveIo.create(u, 'x.mptf', exact); return ''; } catch (e) { return e.message; } };
  const phoneCreate = await mkErr(PHONE, { mime: 'application/octet-stream' });
  const driveCreate = await mkErr(DRIVE, { mime: 'application/octet-stream' });
  ck('creating a file: the phone old then new; Drive new only', /old binary/.test(phoneCreate) && /new binary/.test(phoneCreate) && phoneCreate.indexOf('old') < phoneCreate.indexOf('new') && /new binary/.test(driveCreate) && !/old/.test(driveCreate), `${phoneCreate} || ${driveCreate}`);
  ck('a joined tree address is still not a usable folder; a document address of the folder and the folder itself are', !usableFolderUri(`${PHONE}%2FMyPersonalTracker-Files/`, PHONE) && usableFolderUri(PHONE_DOC, PHONE) && usableFolderUri(PHONE, PHONE) && usableFolderUri(`${DRIVE}/document/acc%3D1%3Bdoc%3Dencoded%3DZz/`, DRIVE));
  ck('reading, writing and deleting go through driveIo (kind-aware), never the old module on a content address from the backup code', !/FileSystem\.readAsStringAsync\(\s*(uri|b\.uri)/.test(bf) && /driveIo\.readAll\(uri\)/.test(bf) && /driveIo\.readText\(uri, 700\)/.test(bf) && /driveIo\.readText\(b\.uri\)/.test(bf) && !/SAF\.(readDirectoryAsync|createFileAsync|writeAsStringAsync|deleteAsync)/.test(bf + ab));
  ck('the old module\'s Drive-useless calls are gone from the Drive fallback: slices are added through the newer handle', /FileMode\.Append/.test(io) && !/SAF\.writeAsStringAsync/.test(io));
  ck('the phone folder is listed, created in, written and cleaned through the kind-aware helpers', /listFolder\(dir\)/.test(ab) && /driveIo\.create\(dir, /.test(ab) && /driveIo\.appendText\(f\.uri, chunk, f\.first\)/.test(ab) && /driveIo\.remove\(f\.uri\)/.test(ab));
  ck('file addresses are never given to the newer way before the old one for reading text, and a file address error stays its own', /if \(uriKind\(uri\) === 'file'\) throw e;/.test(io));
  ck('a text read cut in the middle of a character is cut back to a whole one', (() => { const s = new TextEncoder().encode('aé€'); return utf8Prefix(s).length === s.length && utf8Prefix(s.subarray(0, s.length - 1)).length === 3 && utf8Prefix(s.subarray(0, 2)).length === 1 && utf8Prefix(new Uint8Array(0)).length === 0; })());

  section('Backup folders: the Drive copy reports 0 bytes');
  const SRC = 'file:///c/a.json';
  {
    const f = fake({ [SRC]: bytes(10000) }, { lateSizeAfter: 2 });
    const r = await copyOneToDrive(f.io, { uri: SRC, name: 'a.json' }, 'D', { wait: async () => {} });
    ck('a size that is late (0 for a moment) is asked again and then checked', r.checked === true && f.dst.get(r.uri).length === 10000);
  }
  {
    const f = fake({ [SRC]: bytes(10000) }, { alwaysZero: true, probe: (uri, dst) => Math.min(1, dst.get(uri).length) });
    const r = await copyOneToDrive(f.io, { uri: SRC, name: 'a.json' }, 'D', { wait: async () => {} });
    ck('a size that stays 0 but whose first byte reads back is kept as "not checked", not a failure', r.checked === false && f.log.probes === 1 && f.dst.get(r.uri).length === 10000 && f.log.appends === 0);
  }
  {
    const f = fake({ [SRC]: bytes(10000) }, { alwaysZero: true });
    const r = await copyOneToDrive(f.io, { uri: SRC, name: 'a.json' }, 'D', { wait: async () => {} });
    ck('without a probe a staying 0 is still "not known" (as before)', r.checked === false);
  }
  {
    const f = fake({ [SRC]: bytes(10000) }, { dropWrites: true, alwaysZero: true, appendWorks: true, probe: (uri, dst) => dst.get(uri).length });
    const r = await copyOneToDrive(f.io, { uri: SRC, name: 'a.json' }, 'D', { wait: async () => {} });
    ck('a one-pass write that left nothing (probe reads 0) is removed and the file is copied again in slices', f.log.opens === 1 && f.log.appends >= 1 && f.log.removed.length >= 1 && f.dst.get(r.uri).length === 10000);
  }
  {
    const f = fake({ [SRC]: bytes(10000) }, { dropWrites: true, alwaysZero: true, probe: (uri, dst) => dst.get(uri).length });
    let err = null;
    try { await copyOneToDrive(f.io, { uri: SRC, name: 'a.json' }, 'D', { wait: async () => {} }); } catch (e) { err = e; }
    ck('when both ways leave it empty the error says so (a reason told once), the second way was tried, and nothing is left in Drive', !!err && /did not accept the file/.test(err.message) && /the copy in Drive has 0 bytes, the file has 10000/.test(err.message) && f.log.appends >= 1 && f.dst.size === 0);
  }
  {
    const f = fake({ [SRC]: bytes(10000) });
    await copyOneToDrive(f.io, { uri: SRC, name: 'a.json' }, 'D');
    ck('a file up to 16 MB is written in ONE call', SINGLE_WRITE_MAX === 16 * 1024 * 1024 && f.log.maxSlice === 10000 && f.log.writes === 1);
    const g = fake({ [SRC]: bytes(10000) });
    await copyOneToDrive(g.io, { uri: SRC, name: 'a.json' }, 'D', { slice: 3000 });
    ck('an explicit slice size still slices', g.log.writes === 4);
  }
  ck('the real Drive probe reads one byte back', /probe: async \(uri\) =>/.test(io) && /readBytes\(1\)/.test(io));

  section('Backup folders: cleaning up stays careful');
  {
    const HA = 'a'.repeat(64);
    const removed = [];
    const store = { list: async () => [], remove: async (u) => { removed.push(u); }, put: async () => ({ uri: 'x' }), get: async () => new Uint8Array(0) };
    const present = new Map([[HA, { name: blobName(HA), uri: 'u1', at: 1 }]]);
    const out = await collectGarbage({ store, present, listed: [], keptBackups: [{ name: 'personal-tracker-auto-1.json', read: async () => { throw new Error('Unsupported scheme for location'); } }], inFlight: new Set(), state: cleanIndex(null), passphrases: ['p'], deps: {}, now: 1700000000000 + 10 * 24 * 3600 * 1000 });
    ck('a backup that cannot be read (any reason, including a refused address) means nothing is deleted', out.removed === 0 && removed.length === 0 && /could not be read/.test(out.skipped));
  }
  ck('the clean-up reads backups through the address-aware reader, and any failure is told as the skipped reason', /driveIo\.readText\(b\.uri\)/.test(bf) && /skipped: plainMessage\(e, 300\)/.test(bf));
}
