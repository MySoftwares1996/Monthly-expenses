import { backupHealth, backupReminder, backupAge, BACKUP_GAP_MS } from '../../src/backupReminder.js';

const now = new Date('2026-10-10T10:00:00Z').getTime();
const ago = (d) => new Date(now - d * 86400000).toISOString();

export async function run({ ck, section }) {
  section('Backup reminder: once a week, never on the first open');
  ck('a phone never asked starts counting, it does not ask', backupReminder(null, null, now) === 'start');
  ck('a backup 3 days ago: wait', backupReminder(ago(3), null, now) === 'wait');
  ck('a backup 8 days ago: ask', backupReminder(ago(8), null, now) === 'ask');
  ck('exactly a week: ask', backupReminder(new Date(now - BACKUP_GAP_MS).toISOString(), null, now) === 'ask');
  ck('asked yesterday, "Later": wait', backupReminder(ago(30), ago(1), now) === 'wait');
  ck('asked 8 days ago, no backup since: ask again', backupReminder(null, ago(8), now) === 'ask');
  ck('a recent backup outranks an old question', backupReminder(ago(1), ago(20), now) === 'wait');
  ck('a damaged date is treated as never', backupReminder('nonsense', null, now) === 'start');
  section('Backup reminder: wording');
  ck('never', backupAge(null, now) === 'never');
  ck('today', backupAge(ago(0), now) === 'today');
  ck('yesterday', backupAge(ago(1), now) === 'yesterday');
  ck('days ago', backupAge(ago(9), now) === '9 days ago');

  section('Home screen backup line');
  const t0 = Date.parse('2026-06-20T10:00:00Z'); const dayAgo = (n) => new Date(t0 - n * 86400000).toISOString();
  ck('nothing to show on a fresh install or a recent backup', backupHealth(null, null, false, t0) === null && backupHealth(dayAgo(3), null, true, t0) === null);
  ck('an automatic backup counts', backupHealth(dayAgo(30), dayAgo(1), true, t0) === null);
  ck('a week old is a warning, three weeks is bad, never is bad', backupHealth(dayAgo(8), null, true, t0).level === 'warn' && backupHealth(dayAgo(25), null, true, t0).level === 'bad' && backupHealth(null, null, true, t0).level === 'bad');
  ck('the text says how long', /8 days/.test(backupHealth(dayAgo(8), null, true, t0).text));
}
