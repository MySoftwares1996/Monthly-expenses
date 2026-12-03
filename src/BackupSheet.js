/**
 * Settings > Data > Backup & restore: the automatic backup (on or off, the folder, how many to keep, how often, at what time, when the next
 * one is, the latest file), Back up now, Save a copy, Share backup and Restore from file. Each backup is the whole app (src/backupSchedule.js).
 */
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { Sheet } from './ui';
import { IosGroup, IosRow } from './iosKit';
import { Chip, ChipRow } from './kit/Chip';
import { useTheme } from './theme';
import { alertTr } from './alertTr';
import { tr, trf } from './i18n';
import { loadPlan, savePlan, pickFolder, backUpNow, saveCopyToFolder, shareBackup } from './autoBackup';
import { KEEP_CHOICES, EVERY_CHOICES, TIME_CHOICES, planWords, countsOf, isDriveFolder, NEED_FIRST_FILE, DRIVE_NOT_USABLE } from './backupSchedule';

const clockLabel = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); const d = new Date(2000, 0, 1, h, m); return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\bam\b/i, 'am').replace(/\bpm\b/i, 'pm'); };

function Label({ children }) {
  const t = useTheme();
  return <Text style={{ color: t.iosTok.secondary, fontSize: t.fs(12.5), marginTop: 6, marginBottom: 2 }}>{tr(children)}</Text>;
}

export default function BackupSheet({ visible, onClose, data, onRestore }) {
  const t = useTheme();
  const k = t.iosTok;
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  // A Google Drive folder that failed (Android gives no access to one) is cleared, with a word about what to do instead.
  const refresh = useCallback(() => loadPlan().then(async (p) => {
    if (isDriveFolder(p.folderUri) && p.last && !p.last.ok) { setNote(DRIVE_NOT_USABLE); setPlan(await savePlan({ folderUri: '', folderName: '' })); } else setPlan(p);
  }), []);
  useEffect(() => { if (visible) refresh(); }, [visible, refresh]);
  if (!plan) return <Sheet visible={visible} onClose={onClose} title="Backup & restore" full><View /></Sheet>;
  const w = planWords(plan, new Date());
  const counts = countsOf({ expenses: data.expenses, loans: data.loans, deliveries: data.deliveries });
  const set = async (patch) => setPlan(await savePlan(patch));
  const chooseFolder = async () => { try { const f = await pickFolder(); if (f) await set(f); } catch (e) { alertTr('Choose a folder on this phone', e.message); } };
  const run = async () => {
    if (busy) return;
    setBusy(true);
    const r = await backUpNow(data);
    setBusy(false);
    await refresh();
    if (r.ok) alertTr('Backed up', trf('{n} entries, {a} accounts and everything else were saved and checked: {name}', { n: r.counts.txns, a: r.counts.accounts, name: r.name }));
    else alertTr('Backup failed', r.error);
  };
  const copy = async () => { try { const r = await saveCopyToFolder(data); if (r) alertTr('Saved', trf('{name} is in {folder}.', { name: r.name, folder: r.folder })); } catch (e) { alertTr('Cannot save', e.message); } };
  const share = async () => { try { await shareBackup(data); } catch (e) { alertTr('Cannot share', e.message); } };
  return (
    <Sheet visible={visible} onClose={onClose} title="Backup & restore" full>
      <View>
        <IosGroup title="Status">
          <IosRow compact icon="🔄" title="Automatic backup" subtitle="A new backup file in the folder you choose" switchValue={plan.enabled} onSwitch={(v) => set({ enabled: v })} />
          {!!note && !plan.folderUri && <IosRow compact icon="⚠️" title="Choose a folder on this phone" subtitle={note} subtitleColor={k.red} />}
          {isDriveFolder(plan.folderUri) && (
            <IosRow compact icon="☁️" title="Google Drive folder" subtitle="Backups are saved in your Drive. If Drive will not take a new file, the app updates one file in this folder instead." />
          )}
          {!!plan.folderUri && (!!w.status && (w.status.includes(NEED_FIRST_FILE.slice(0, 40)) || /did not let the app create/i.test(w.status))) && (
            <IosRow compact icon="💾" title="Save the first file to Drive" subtitle="Tap, choose Drive, pick this folder and Save. Then tap Back up now." onPress={share} />
          )}
          <IosRow compact icon="📁" title="Folder" value={plan.folderName || tr('Not chosen')} right={<Chip tone="blue" label={plan.folderUri ? 'Change' : 'Choose'} onPress={chooseFolder} />} />
        </IosGroup>
        <Label>Keep last</Label>
        <ChipRow wrap style={{ marginBottom: 4 }}>{KEEP_CHOICES.map((n) => <Chip key={n} label={`${n} ${tr('backups')}`} selected={plan.keep === n} onPress={() => set({ keep: n })} />)}</ChipRow>
        <Label>Back up</Label>
        <ChipRow wrap style={{ marginBottom: 4 }}>{EVERY_CHOICES.map((f) => <Chip key={f.days} label={f.label} selected={plan.everyDays === f.days} onPress={() => set({ everyDays: f.days })} />)}</ChipRow>
        <Label>At</Label>
        <ChipRow wrap style={{ marginBottom: 8 }}>{TIME_CHOICES.map((h) => <Chip key={h} label={clockLabel(h)} selected={plan.at === h} onPress={() => set({ at: h })} />)}</ChipRow>
        <IosGroup>
          <IosRow compact icon="⏭️" title="Next backup" value={w.next} />
          <IosRow compact icon="📄" title="Latest file" value={w.latest} />
          <IosRow compact icon="🕒" title="Last backup" value={w.last} />
          {!!w.status && <IosRow compact icon="⚠️" title="Last try failed" subtitle={w.status} subtitleColor={k.red} />}
        </IosGroup>
        <Text style={{ color: k.secondary, fontSize: t.fs(12), lineHeight: t.fs(16), marginHorizontal: 4, marginBottom: 10 }}>
          {trf('Every backup holds the whole app: all {n} entries, {a} accounts, loans, Milk & Water, budgets, categories, settings and receipt photos. It is read back and checked before older ones are removed. Only the newest {keep} are kept.', { n: counts.txns, a: counts.accounts, keep: plan.keep })}
        </Text>
        <IosGroup title="Back up">
          <IosRow compact icon="💾" title="Back up now" value={busy ? tr('Working…') : `${counts.txns} ${tr('entries')}`} onPress={run} />
          <IosRow compact icon="📥" title="Save a copy…" onPress={copy} />
          <IosRow compact icon="📤" title="Share backup…" onPress={share} />
        </IosGroup>
        <IosGroup title="Restore">
          <IosRow compact icon="♻️" title="Restore from file…" onPress={onRestore} />
        </IosGroup>
        <Text style={{ color: k.secondary, fontSize: t.fs(12), lineHeight: t.fs(16), marginHorizontal: 4 }}>{tr('Tip: choose a folder that Google Drive syncs, so your data is safe if you change or lose your phone.')}</Text>
      </View>
    </Sheet>
  );
}
