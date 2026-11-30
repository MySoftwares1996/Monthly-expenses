import { randomBytes as nodeRandom, createCipheriv, createDecipheriv } from 'node:crypto';
import { gzip, ungzip } from 'pako';
import fs from 'node:fs';
import { sealBackup, sealBackupFile, openBackupFile, openBackupFiles, isBackupFile, VOLUME_BYTES } from '../../src/cloudCrypto.js';
import { namesToRemove, volumeName, autoBackupName } from '../../src/autoBackupCore.js';
import { GZIP_LEVEL } from '../../src/sliceWork.js';

/** Backup volumes: one file up to 1 GiB, more files past that; opening them again; keeping them together. */
export async function run({ ck, section }) {
  const aes = {
    async seal(key, plain, aad) { const iv = nodeRandom(12); const c = createCipheriv('aes-256-gcm', Buffer.from(key), iv); c.setAAD(Buffer.from(aad)); const ct = Buffer.concat([c.update(Buffer.from(plain)), c.final()]); return new Uint8Array(Buffer.concat([iv, ct, c.getAuthTag()])); },
    async open(key, combined, aad) { const b = Buffer.from(combined); const d = createDecipheriv('aes-256-gcm', Buffer.from(key), b.subarray(0, 12)); d.setAAD(Buffer.from(aad)); d.setAuthTag(b.subarray(b.length - 16)); return new Uint8Array(Buffer.concat([d.update(b.subarray(12, b.length - 16)), d.final()])); },
  };
  const deps = { aes, randomBytes: (n) => new Uint8Array(nodeRandom(n)), gzip: (b) => gzip(b), gunzip: (b) => ungzip(b), iterations: 10000 };
  const PASS = 'correct horse battery';
  const rnd = (n) => nodeRandom(n).toString('base64');       // incompressible, like a JPEG as base64
  const items = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => ({ id: `d${i}`, scan: rnd(2200000) }));
  const backup = { app: 'My_Personal_Tracker', data: { profile: { name: 'Ravi Kumar', email: 'ravi@secret.example' }, notes: { items: [{ id: 'n1', body: 'Secret plan 4321' }] }, documents: { items } } };
  /** Seals with a volume size; returns each volume's text (the caller's job: one file per volume). */
  const sealTo = async (volumeBytes) => {
    const vols = [];
    await sealBackupFile(backup, PASS, deps, (chunk, v) => { vols[v - 1] = (vols[v - 1] || '') + chunk; }, undefined, { volumeBytes });
    return vols;
  };

  section('Backup volumes: one file when it fits');
  ck('the volume size is 1 GiB', VOLUME_BYTES === 1024 * 1024 * 1024);
  const one = await sealTo(VOLUME_BYTES);
  ck('a backup under the limit is exactly one file, as before (no volume fields)', one.length === 1 && isBackupFile(JSON.parse(one[0])) && JSON.parse(one[0]).version === 2 && JSON.parse(one[0]).volumes === undefined && JSON.parse(one[0]).volume === undefined);
  const back1 = await openBackupFile(one[0], PASS, deps);
  ck('it opens whole', back1.data.documents.items[5].scan === items[5].scan && back1.data.profile.name === 'Ravi Kumar');
  const plainWrite = []; await sealBackupFile(backup, PASS, deps, (c) => { plainWrite.push(c); });
  ck('the default (no options) is also one file', JSON.parse(plainWrite.join('')).parts.length === JSON.parse(one[0]).parts.length);

  section('Backup volumes: more files past the limit');
  const limit = Math.ceil(one[0].length / 3.2);
  const vols = await sealTo(limit);
  const heads = vols.map((v) => JSON.parse(v));
  ck('a smaller limit makes several files', vols.length >= 3, `got ${vols.length}`);
  ck('every file is valid JSON of the same kind and set, and no file is over the limit', heads.every((h) => isBackupFile(h) && h.version === 2 && h.set === heads[0].set && h.count === heads[0].count) && vols.every((v) => v.length <= limit));
  ck('each says its number and how many there are', heads.every((h, i) => (h.volume || 1) === i + 1 && h.volumes === vols.length));
  const idx = heads.flatMap((h) => h.parts.map((p) => p.part));
  ck('parts are whole, in order, and none is split or repeated', idx.every((p, i) => p === i) && idx.length === heads[0].count);
  ck('the first file has no volume number in its head; later ones have', !vols[0].slice(0, 300).includes('"volume"') && vols.slice(1).every((v, i) => v.slice(0, 300).includes(`"volume":${i + 2},`)));
  const whole = await openBackupFiles(vols, PASS, deps);
  ck('all the files together give the backup back exactly', JSON.stringify(whole) === JSON.stringify(backup));
  ck('the files in any order give the same', JSON.stringify(await openBackupFiles([...vols].reverse(), PASS, deps)) === JSON.stringify(backup));
  ck('parsed files work too', JSON.stringify(await openBackupFiles(heads, PASS, deps)) === JSON.stringify(backup));
  const tiny = await sealTo(10);
  ck('a limit smaller than one part puts one part in each file', tiny.length === heads[0].count && JSON.stringify(await openBackupFiles(tiny, PASS, deps)) === JSON.stringify(backup));

  section('Backup volumes: what goes wrong is said plainly');
  const fails = async (list, pass = PASS) => { try { await openBackupFiles(list, pass, deps); return null; } catch (e) { return e; } };
  const lone = await fails([vols[0]]);
  ck('only the first file: it says how many files there are and which are missing', /has \d+ files/.test(lone.message) && lone.volumes === vols.length && lone.missingVolumes.join() === vols.slice(1).map((_, i) => i + 2).join());
  const noMid = await fails([vols[0], ...vols.slice(2)]);
  ck('a missing middle file is named', noMid.missingVolumes.join() === '2');
  ck('a later file alone names the first', (await fails([vols[1]])).missingVolumes[0] === 1);
  ck('openBackupFile (one text) says the same', (await (async () => { try { await openBackupFile(vols[0], PASS, deps); } catch (e) { return e.missingVolumes?.length; } })()) === vols.length - 1);
  const dup = await fails([vols[0], vols[0], ...vols.slice(1)]);
  ck('the same file twice is refused', /twice/.test(dup.message) && dup.duplicateVolume === 1);
  const other = await sealTo(limit);
  const mixed = await fails([vols[0], other[1], ...vols.slice(2)]);
  ck('files of two different backups are refused', /different backups/.test(mixed.message));
  ck('a wrong passphrase is named', /Wrong passphrase/.test((await fails(vols, 'a different passphrase')).message));
  const cut = JSON.parse(vols[1]); cut.parts = cut.parts.slice(1);
  ck('a file with a part removed is incomplete', /incomplete/.test((await fails([vols[0], JSON.stringify(cut), ...vols.slice(2)])).message));
  const swapped = JSON.parse(vols[1]); swapped.parts[0] = { ...swapped.parts[0], part: swapped.parts[0].part + 1 };
  ck('a part moved to another place fails the check', /damaged|incomplete/.test((await fails([vols[0], JSON.stringify(swapped), ...vols.slice(2)])).message));
  ck('a stranger\'s file is refused', /not a Personal Tracker/.test((await fails(['{"hello":1}'])).message) && /not a Personal Tracker/.test((await fails(['nope'])).message));
  const oldSingle = await sealBackup({ app: 'My_Personal_Tracker', data: { profile: { name: 'Old' } } }, PASS, deps);
  ck('a file from the one-piece format is not a volume file', /not a Personal Tracker/.test((await fails([oldSingle])).message));

  section('Backup volumes: older single files open exactly as before');
  // A file as the previous version wrote it: the head, parts, and `]}`, no volume fields.
  const legacy = one[0];
  ck('a single file written without volume fields opens through every route', JSON.stringify(await openBackupFile(legacy, PASS, deps)) === JSON.stringify(backup) && JSON.stringify(await openBackupFiles([legacy], PASS, deps)) === JSON.stringify(backup) && JSON.stringify(await openBackupFiles(legacy, PASS, deps)) === JSON.stringify(backup));
  ck('its text ends `]}` exactly as before', legacy.endsWith(']}') && !legacy.includes('"volumes"'));

  section('Backup volumes: nothing readable, no user data in names or headers');
  // Everything except the sealed `data` text (random base64 could spell any short word by chance); the data is sealed by AES-GCM.
  const all = JSON.stringify(heads.map((h) => ({ ...h, parts: h.parts.map((p) => ({ ...p, data: '' })) })));
  ck('no name, email or note text in any file', !/Ravi|secret\.example|Secret plan|4321|profile|notes|documents|expenses/.test(all) && !vols.join('').includes('secret.example') && !vols.join('').includes('Secret plan'));
  const allowed = new Set(['app', 'kind', 'version', 'set', 'count', 'volume', 'volumes', 'note', 'parts']);
  ck('the file header holds only the known fields', heads.every((h) => Object.keys(h).every((k) => allowed.has(k))));
  ck('the set id is random hex, not derived from the data', /^[0-9a-f]{16}$/.test(heads[0].set) && heads[0].set !== JSON.parse(other[0]).set);
  const partKeys = new Set(heads.flatMap((h) => h.parts.flatMap((p) => Object.keys(p))));
  ck('each part carries only the sealing fields', [...partKeys].every((k) => ['app', 'kind', 'version', 'set', 'part', 'parts', 'note', 'kdf', 'cipher', 'compression', 'data'].includes(k)));
  const nm = autoBackupName(new Date(2026, 9, 25, 10, 15, 0));
  ck('volume names are the first name plus -part2, -part3 only', nm === 'personal-tracker-auto-2026-10-25-101500.json' && volumeName(nm, 1) === nm && volumeName(nm, 2) === 'personal-tracker-auto-2026-10-25-101500-part2.json' && volumeName(volumeName(nm, 3), 2) === 'personal-tracker-auto-2026-10-25-101500-part2.json' && volumeName(volumeName(nm, 3), 1) === nm);
  const sealedOnly = !/[^\x20-\x7e]/.test(vols[0]);
  ck('parts are plain ASCII (so a character is a byte and the size limit is exact)', sealedOnly && Buffer.byteLength(vols[0]) === vols[0].length);

  section('Backup volumes: keeping copies together');
  const set = (stamp, n) => Array.from({ length: n }, (_, i) => `personal-tracker-auto-${stamp}${i ? `-part${i + 1}` : ''}.json`);
  const d1 = set('2026-10-20-100000', 3), d2 = set('2026-10-21-100000', 2), d3 = set('2026-10-22-100000', 1), d4 = set('2026-10-23-100000', 2);
  const rm = namesToRemove([...d1, ...d2, ...d3, ...d4, 'holiday.jpg'], 2);
  ck('keep 2 copies: the two oldest copies go with all their files, together', JSON.stringify([...rm].sort()) === JSON.stringify([...d1, ...d2].sort()));
  ck('the kept copy\'s part files are never removed', d4.every((n) => !rm.includes(n)) && d3.every((n) => !rm.includes(n)));
  ck('a lone part2 of a copy is never left behind', !namesToRemove([...d1, ...d2], 1).some((n) => d2.includes(n)) && namesToRemove([...d1, ...d2], 1).filter((n) => d1.includes(n)).length === 3);
  ck('only the newest copy of a day is kept, all its files', JSON.stringify(namesToRemove([...set('2026-10-25-080000', 2), ...set('2026-10-25-101500', 3)], 7).sort()) === JSON.stringify(set('2026-10-25-080000', 2).sort()));
  ck('a copy missing its first file is no copy: removed, and never taken as the newest', JSON.stringify(namesToRemove([...d1, d2[1]], 7).sort()) === JSON.stringify([d2[1]]) && JSON.stringify(namesToRemove([...d3, d4[1]], 7)) === JSON.stringify([d4[1]]));
  ck('a copy with a gap is removed whole', JSON.stringify(namesToRemove([...d3, d4[0], 'personal-tracker-auto-2026-10-23-100000-part3.json'], 7).sort()) === JSON.stringify([d4[0], 'personal-tracker-auto-2026-10-23-100000-part3.json'].sort()));
  ck('other files and old day-only names are untouched / grouped as before', namesToRemove(['a.json', 'personal-tracker-auto-2026-10-20.json', 'personal-tracker-auto-2026-10-21.json'], 1).join() === 'personal-tracker-auto-2026-10-20.json' && namesToRemove(['x'], 1).length === 0);

  section('Backup volumes: the phone writer, compression, texts');
  const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
  const ab = src('src/autoBackup.js');
  ck('a failed run removes every volume written so far', /fail: async \(\) => \{ for \(const f of made\.values\(\)\) await driveIo\.remove\(f\.uri/.test(ab) && /if \(file\) await file\.fail\(\);/.test(ab) && /if \(file && sinkError\) \{ await file\.fail\(\);/.test(ab));
  ck('each volume has its own file, named from the first; old copies go only after the new set is whole', /volumeName\(name, v\)/.test(ab) && /if \(!mine\.has\(old\) && byName\.has\(old\)\)/.test(ab) && ab.indexOf('await file.done();') > ab.indexOf('await sealWhole('));
  ck('the phone folder and the Drive copy get 1 GiB volumes; Export one file', /VOLUME_BYTES/.test(ab) && /volumeBytes: VOLUME_BYTES/.test(ab) && /volumeBytes: Infinity/.test(src('src/backup.js')));
  ck('restore: several files can be picked and merged, and a missing one is named (library level)', /multiple: true/.test(src('src/backup.js')) && /openBackupFiles\(texts, passphrase/.test(src('src/cloudBackup.js')));
  ck('every blob is gzipped before it is sealed (level 6, stated)', GZIP_LEVEL === 6 && /deps\.gzip\(plain\)/.test(src('src/cloudCrypto.js')) && /level: GZIP_LEVEL/.test(src('src/sliceWork.js')) && /gzip: \(bytes\) => gzipInSlices\(bytes\)/.test(src('src/cloudBackup.js')));
  const rows = src('src/i18nNew.js');
  const need = ['One file, up to 1 GB each; bigger backups use more files.', 'Each backup is one file, up to 1 GB each; bigger backups use more files (-part2, -part3). Keep the files of one backup together.', 'Pick all the files of this backup', 'This backup has {n} files. Also pick {files}'];
  ck('the new texts have Telugu and Hindi, different from English, once each', need.every((t) => { const m = rows.split(`['${t}',`).length - 1; const row = rows.match(new RegExp(`\\['${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}', '([^']+)', '([^']+)'\\]`)); return m === 1 && row && row[1] !== t && row[2] !== t && row[1] !== row[2]; }));
  ck('the Drive-only screen has no folder backup text', !fs.existsSync(new URL('../../src/BackupQuickButtons.js', import.meta.url)) && !fs.existsSync(new URL('../../src/AutoBackupSettings.js', import.meta.url)));
}
