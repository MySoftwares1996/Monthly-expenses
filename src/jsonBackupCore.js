/**
 * The plain JSON backup of Daily Expenses (Settings > Data > Save backup file / Restore from backup file). Pure, so it is tested;
 * src/jsonBackup.js does the file work. A backup holds the `expenses` section (entries, accounts with their types, opening
 * balances and card details, budgets, categories, rules) and `settings`, as { app, schema, exportedAt, data }, the shape of the
 * app's other backups, so a file from the older app opens here too (only its expenses and settings are read). A backup locked
 * with an account key (Google Drive backups) cannot be opened here: the message says so.
 */
import { normaliseBackupFile, isSealedBackup, applyBackup } from './backup';

export const JSON_BACKUP_SECTIONS = ['settings', 'expenses'];

export const LOCKED_BACKUP = 'This backup is locked with an account key, so it cannot be opened here. Export it again from the older app as a plain file, or import its CSV and use Accounts > Set up accounts.';

/** A backup file's name: monthly-expenses-backup-2026-11-30.json (the local date). */
export function backupFileName(d = new Date()) {
  const p2 = (n) => String(n).padStart(2, '0');
  return `monthly-expenses-backup-${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}.json`;
}

/** The file's text as a backup holding expenses: { backup } or { error } with words for the person. Never throws. */
export function parseBackupText(text) {
  try {
    const raw = String(text ?? '');
    if (isSealedBackup(raw)) return { error: LOCKED_BACKUP };
    const backup = normaliseBackupFile(JSON.parse(raw.replace(/^﻿/, '')));
    const ex = backup.data && backup.data.expenses;
    if (!ex || typeof ex !== 'object' || Array.isArray(ex)) return { error: 'This backup has no Daily Expenses data in it.' };
    return { backup };
  } catch (e) {
    return { error: /Not a Monthly Expenses/.test(String(e && e.message)) ? 'This is not a Monthly Expenses backup file.' : 'This file could not be read as a backup.' };
  }
}

/** What a backup holds, for the question before restoring: { entries, accounts, exportedAt }. */
export function backupSummary(backup) {
  const ex = (backup && backup.data && backup.data.expenses) || {};
  return { entries: Array.isArray(ex.txns) ? ex.txns.length : 0, accounts: Array.isArray(ex.accounts) ? ex.accounts.length : 0, exportedAt: backup && backup.exportedAt || '' };
}

/** The backup cut down to what this app keeps (expenses and settings only), then applied: 'merge' adds what is missing, 'replace' overwrites. */
export function restoreBackup(db, backup, mode = 'merge') {
  const data = {};
  for (const k of JSON_BACKUP_SECTIONS) if (backup.data && backup.data[k] !== undefined) data[k] = backup.data[k];
  return applyBackup(db, { ...backup, data }, mode);
}
