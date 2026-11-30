/** The file side of the JSON backup (src/jsonBackupCore.js has the rules): write and share a backup file, pick one, bring its receipt photos back. */
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { pickDocument } from './pickDocument';
import { buildFullBackup, unpackBackup } from './backup';
import { JSON_BACKUP_SECTIONS, backupFileName } from './jsonBackupCore';

/** Writes the backup (entries, accounts, budgets, receipt photos, settings) to a file and opens the share sheet. Returns the file's uri. */
export async function saveJsonBackup(db) {
  const payload = await buildFullBackup(db, undefined, JSON_BACKUP_SECTIONS);
  const uri = (FileSystem.documentDirectory || FileSystem.cacheDirectory) + backupFileName();
  await FileSystem.writeAsStringAsync(uri, JSON.stringify(payload), { encoding: 'utf8' });
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Save Monthly Expenses backup' });
  return uri;
}

/** The picked file's text, or null when the picker was cancelled. */
export async function pickJsonBackupText() {
  const res = await pickDocument({ type: ['application/json', '*/*'], copyToCacheDirectory: true });
  if (res.canceled) return null;
  return FileSystem.readAsStringAsync(res.assets[0].uri, { encoding: 'utf8' });
}

/** The backup with its receipt photos written back to this phone (their references point at the new files). */
export const withPhotosRestored = (backup) => unpackBackup(backup);
