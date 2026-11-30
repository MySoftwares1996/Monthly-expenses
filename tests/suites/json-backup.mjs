import { parseBackupText, backupSummary, restoreBackup, restoreImpact, backupFileName, LOCKED_BACKUP, JSON_BACKUP_SECTIONS } from '../../src/jsonBackupCore.js';
import { buildBackup } from '../../src/backup.js';
import { DEFAULT_DB } from '../../src/storeCore.js';

const clone = (x) => JSON.parse(JSON.stringify(x));

export async function run({ ck, section }) {
  const base = clone(DEFAULT_DB);
  const rich = clone(DEFAULT_DB);
  rich.expenses.accounts = [...rich.expenses.accounts, { id: 'a1', name: 'RBL Bank ••9743', kind: 'credit card', opening: -8601.84 }, { id: 'a2', name: 'Axis Bank AC', kind: 'bank', opening: 123.68 }];
  rich.expenses.txns = [{ id: 't1', type: 'spend', amount: 100, at: '2026-11-02T10:00:00.000Z', party: 'Shop', account: 'a1' }, { id: 't2', type: 'spend', amount: 50, at: '2026-11-03T10:00:00.000Z', party: 'Tea', account: 'cash' }];
  rich.expenses.budgets = { '2026-11': 40000 };
  const file = JSON.stringify(buildBackup(rich, JSON_BACKUP_SECTIONS));

  section('JSON backup: reading a file');
  const ok = parseBackupText(file);
  ck('a backup file is read', !!ok.backup && !ok.error && backupSummary(ok.backup).entries === 2 && backupSummary(ok.backup).accounts === 3);
  ck('a file with a byte-order mark is read', !!parseBackupText('﻿' + file).backup);
  ck('a locked backup says so', parseBackupText('{"kind":"cloud-backup","v":1}').error === LOCKED_BACKUP && parseBackupText('{"kind": "cloud-backup-file"}').error === LOCKED_BACKUP);
  ck('anything else is refused in words, never a crash', /not a Monthly Expenses/.test(parseBackupText('{"hello":1}').error) && /could not be read/.test(parseBackupText('not json').error) && /no Daily Expenses/.test(parseBackupText('{"data":{"steps":{}}}').error) && /could not be read/.test(parseBackupText(undefined).error));
  ck('the file name is the local date', backupFileName(new Date(2026, 10, 3)) === 'monthly-expenses-backup-2026-11-03.json');

  section('JSON backup: restoring');
  const merged = restoreBackup(clone(base), ok.backup, 'merge');
  ck('into an empty app: the entries, the accounts with their types and balances, the budget', merged.expenses.txns.length === 2 && merged.expenses.accounts.find((a) => a.id === 'a1').kind === 'credit card' && merged.expenses.accounts.find((a) => a.id === 'a1').opening === -8601.84 && merged.expenses.budgets['2026-11'] === 40000);
  const mine = clone(base); mine.expenses.txns = [{ id: 't9', type: 'spend', amount: 5, at: '2026-11-04T10:00:00.000Z', party: 'Mine', account: 'cash' }, { id: 't1', type: 'spend', amount: 100, at: '2026-11-02T10:00:00.000Z', party: 'Shop', account: 'a1' }];
  const m2 = restoreBackup(mine, ok.backup, 'merge');
  ck('merge keeps what is here and adds only what is missing (no doubles)', m2.expenses.txns.length === 3 && m2.expenses.txns.some((x) => x.id === 't9') && m2.expenses.txns.filter((x) => x.id === 't1').length === 1);
  const r = restoreBackup(mine, ok.backup, 'replace');
  ck('replace makes the app match the backup', r.expenses.txns.length === 2 && !r.expenses.txns.some((x) => x.id === 't9'));
  const wide = clone(rich); wide.steps = { stepGoal: 1 }; wide.notes = { items: [{ id: 'n', text: 'x' }] };
  const w = restoreBackup(clone(base), { app: 'Monthly_Expenses', data: buildBackup(wide).data }, 'replace');
  ck('a bigger backup from the older app: only expenses and settings are taken', JSON.stringify(w.notes) === JSON.stringify(base.notes) && JSON.stringify(w.steps) === JSON.stringify(base.steps) && w.expenses.txns.length === 2);

  section('JSON backup: what restoring would do');
  const imp = restoreImpact(mine, ok.backup);
  ck('Replace would delete the entries here that the backup lacks; Add would bring the ones it has', imp.mine === 2 && imp.inBackup === 2 && imp.lost === 1 && imp.added === 1);
  ck('an empty app loses nothing', restoreImpact(clone(base), ok.backup).lost === 0 && restoreImpact(clone(base), ok.backup).added === 2);
}
