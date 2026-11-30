import { restoreCheck, attachmentCount } from '../../src/restoreCheck.js';

export async function run({ ck, section }) {
  section('Restore check: everything in the file arrived');
  const file = {
    expenses: { txns: [{ id: 1, attachments: [{ base64: 'AA', ext: 'jpg' }] }, { id: 2 }], loans: [] },
    notes: { items: [{ id: 'n' }] },
    documents: { items: [{ id: 'd', scan: { base64: 'BB', ext: 'pdf' } }] },
  };
  const now = {
    expenses: { txns: [{ id: 1, attachments: [{ uri: 'file:///a.jpg' }] }, { id: 2 }, { id: 3 }] },
    notes: { items: [{ id: 'n' }] },
    todos: { items: [{ id: 't1' }, { id: 't2' }] },
    documents: { items: [{ id: 'd', scan: { uri: 'file:///d.pdf' } }] },
  };
  let c = restoreCheck(file, now);
  ck('only tools with something in the file are listed', c.rows.map((r) => r.label).join() === 'Expenses,Notes,Documents', c.rows.map((r) => r.label).join());
  ck('more on the phone than in the file (a merge) is fine', c.rows.find((r) => r.label === 'Expenses').ok);
  ck('files: 2 embedded, 2 on the phone', c.files.inFile === 2 && c.files.now === 2 && c.files.ok);
  ck('complete', c.complete && !c.missing.length);

  section('Restore check: something missing');
  c = restoreCheck(file, { ...now, todos: { items: [{ id: 't1' }] }, documents: { items: [{ id: 'd', scan: null }] } });
  ck('a scan that was not written back is caught', !c.files.ok && c.files.now === 1);
  ck('not complete', !c.complete);

  section('Restore check: attachments');
  ck('counts embedded vs linked', JSON.stringify(attachmentCount(file)) === '{"embedded":2,"linked":0}');
  ck('health record files are counted', attachmentCount({ healthRecords: { patients: [{ doctors: [{ reports: [{ attachments: [{ uri: 'x' }] }] }] }] } }).linked === 1);
}
export { run as runExtra } from './storage-fixes.mjs';
