/**
 * Settings > Data > Backup & restore. The whole app is backed up into a folder you pick with Android's own folder picker, and there are two places you can
 * choose, on their own or together: a folder on THIS PHONE and a folder in your own GOOGLE DRIVE. Each has its own status; the schedule (how often, what
 * time, how many to keep) is shared; "Back up now" saves to every place that is on. Every backup is the whole app, read back and checked before older ones go
 * (src/backupSchedule.js, src/autoBackup.js). Writing into a Google Drive folder uses Android's document calls (src/treeFiles.js), the way a plain Android
 * app does it: no Google sign-in and no Google setup.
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
import { nativeTree } from './treeFiles';
import { KEEP_CHOICES, EVERY_CHOICES, TIME_CHOICES, planWords, countsOf, placesOf, isDriveFolder, NEEDS_NEW_BUILD, cleanKeep } from './backupSchedule';
import { Field } from './ui';

const clockLabel = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); const d = new Date(2000, 0, 1, h, m); return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\bam\b/i, 'am').replace(/\bpm\b/i, 'pm'); };

function Label({ children }) {
  const t = useTheme();
  return <Text style={{ color: t.iosTok.secondary, fontSize: t.fs(12.5), marginTop: 6, marginBottom: 2 }}>{tr(children)}</Text>;
}

export default function BackupSheet({ visible, onClose, data, onRestore }) {
  const t = useTheme();
  const k = t.iosTok;
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState('');
  const [keepText, setKeepText] = useState(null);      // what is being typed in the "keep" box, until it is left
  const refresh = useCallback(() => loadPlan().then(setPlan), []);
  useEffect(() => { if (visible) refresh(); }, [visible, refresh]);
  if (!plan) return <Sheet visible={visible} onClose={onClose} title="Backup & restore" full><View /></Sheet>;
  const pl = placesOf(plan);
  const w = planWords(plan, new Date());
  const counts = countsOf({ expenses: data.expenses, loans: data.loans, deliveries: data.deliveries });
  const set = async (patch) => setPlan(await savePlan(patch));
  const canDrive = nativeTree();

  // One picker for both places: the system folder picker offers the phone's folders and Google Drive's. `slot`: 'phone' | 'drive'.
  const choose = async (slot) => {
    try {
      const f = await pickFolder();
      if (!f) return;
      if (slot === 'drive') await set({ driveFolderUri: f.folderUri, driveFolderName: f.folderName, driveOn: true });
      else await set({ folderUri: f.folderUri, folderName: f.folderName, phoneOn: true });
    } catch (e) { alertTr(slot === 'drive' ? 'Choose a Google Drive folder' : 'Choose a folder on this phone', e.message); }
  };
  const run = async () => {
    if (busy) return;
    setBusy('now');
    const r = await backUpNow(data, { interactive: true });
    setBusy('');
    await refresh();
    const where = [r.places.includes('phone') ? tr('this phone') : '', r.places.includes('drive') ? 'Google Drive' : ''].filter(Boolean).join(` ${tr('and')} `);
    if (r.ok) alertTr('Backed up', `${trf('{n} entries, {a} accounts and everything else were saved and checked', { n: r.counts.txns, a: r.counts.accounts })}: ${where}.${r.error ? `\n\n${r.error}` : ''}`);
    else alertTr('Backup failed', r.error);
  };
  const copy = async () => { try { const r = await saveCopyToFolder(data); if (r) alertTr('Saved', trf('{name} is in {folder}.', { name: r.name, folder: r.folder })); } catch (e) { alertTr('Cannot save', e.message); } };
  const share = async () => { try { await shareBackup(data); } catch (e) { alertTr('Cannot share', e.message); } };

  return (
    <Sheet visible={visible} onClose={onClose} title="Backup & restore" full>
      <View>
        <Label>Back up to</Label>
        <ChipRow wrap style={{ marginBottom: 4 }}>
          <Chip label="📱 This phone" selected={pl.phone} onPress={() => (plan.folderUri ? set({ phoneOn: !plan.phoneOn }) : choose('phone'))} />
          <Chip label="☁️ Google Drive" selected={pl.drive} onPress={() => (plan.driveFolderUri ? set({ driveOn: !plan.driveOn }) : choose('drive'))} />
        </ChipRow>
        <Text style={{ color: k.secondary, fontSize: t.fs(12), marginBottom: 8 }}>{tr('Pick one, or both. Every backup holds the whole app and is checked before older ones go.')}</Text>

        <IosGroup title="This phone">
          <IosRow compact icon="📁" tint="blue" title="Folder" value={plan.folderName || tr('Not chosen')} right={<Chip tone="blue" label={plan.folderUri ? 'Change' : 'Choose'} onPress={() => choose('phone')} />} />
          {!!plan.folderUri && !plan.phoneOn && <IosRow compact icon="⏸️" tint="blue" title="Backup to this phone is off" subtitle="Tap This phone above to switch it on" />}
          {!!w.status && <IosRow compact icon="⚠️" tint="red" title="Last try failed" subtitle={w.status} subtitleColor={k.red} />}
          {!!plan.folderUri && <IosRow compact icon="📄" tint="blue" title="Latest file" value={w.latest || tr('None yet')} />}
        </IosGroup>

        <IosGroup title="Google Drive">
          <IosRow compact icon="📁" tint="blue" title="Drive folder" value={plan.driveFolderName || tr('Not chosen')} right={<Chip tone="blue" label={plan.driveFolderUri ? 'Change' : 'Choose'} onPress={() => choose('drive')} />} />
          {!canDrive && <IosRow compact icon="⚠️" tint="red" title="Needs the newest app build" subtitle={NEEDS_NEW_BUILD} subtitleColor={k.red} />}
          {!!plan.driveFolderUri && !plan.driveOn && <IosRow compact icon="⏸️" tint="blue" title="Backup to Google Drive is off" subtitle="Tap Google Drive above to switch it on" />}
          {!!w.driveStatus && <IosRow compact icon="⚠️" tint="red" title="Last try failed" subtitle={w.driveStatus} subtitleColor={k.red} />}
          {!!plan.driveFolderUri && <IosRow compact icon="📄" tint="blue" title="Latest in Drive" value={w.latestDrive} />}
        </IosGroup>
        <Text style={{ color: k.secondary, fontSize: t.fs(12), lineHeight: t.fs(16), marginHorizontal: 4, marginBottom: 10 }}>{tr('In the folder picker, open the menu and pick Drive to choose a folder in your Google Drive. The Google Drive app on the phone does the upload.')}</Text>

        {(pl.phone || pl.drive) && (
          <>
            <IosGroup title="Schedule">
              <IosRow compact icon="🔄" tint="blue" title="Automatic backup" subtitle={plan.enabled ? `${tr('Every')} ${plan.everyDays === 1 ? tr('day') : `${plan.everyDays} ${tr('days')}`} ${tr('at')} ${clockLabel(plan.at)}` : tr('Off')} switchValue={plan.enabled} onSwitch={(v) => set({ enabled: v })} />
            </IosGroup>
            {plan.enabled && (
              <>
                <Label>Back up</Label>
                <ChipRow wrap style={{ marginBottom: 4 }}>{EVERY_CHOICES.map((f) => <Chip key={f.days} label={f.label} selected={plan.everyDays === f.days} onPress={() => set({ everyDays: f.days })} />)}</ChipRow>
                <Label>At</Label>
                <ChipRow wrap style={{ marginBottom: 4 }}>{TIME_CHOICES.map((h) => <Chip key={h} label={clockLabel(h)} selected={plan.at === h} onPress={() => set({ at: h })} />)}</ChipRow>
                <Label>Keep the newest backups</Label>
                <ChipRow wrap style={{ marginBottom: 4 }}>{KEEP_CHOICES.map((n) => <Chip key={n} label={`${n}`} selected={plan.keep === n} onPress={() => set({ keep: n })} />)}</ChipRow>
                <Field label={tr('Or type a number (1 to 100)')} keyboardType="number-pad" value={keepText !== null ? keepText : String(plan.keep)} onChangeText={(v) => { const d = v.replace(/[^0-9]/g, '').slice(0, 3); setKeepText(d); const n = cleanKeep(d); if (n) set({ keep: n }); }} onEndEditing={() => setKeepText(null)} placeholder="10" />
                <Text style={{ color: k.secondary, fontSize: t.fs(12), marginBottom: 8 }}>{trf('Every backup is its own file. Only the newest {n} stay; older ones are removed after a new one is saved and checked.', { n: plan.keep })}</Text>
              </>
            )}
            <IosGroup>
              <IosRow compact icon="⏭️" tint="blue" title="Next backup" value={w.next} />
              <IosRow compact icon="🕒" tint="blue" title="Last backup" value={w.last} />
            </IosGroup>
          </>
        )}

        <IosGroup title="Back up">
          <IosRow compact icon="💾" tint="blue" title={busy === 'now' ? 'Backing up…' : 'Back up now'} value={busy ? undefined : `${counts.txns} ${tr('entries')}`} onPress={run} />
          <IosRow compact icon="📥" tint="blue" title="Save a copy…" subtitle="One file into any folder, on the phone or in Drive" onPress={copy} />
          <IosRow compact icon="📤" tint="blue" title="Share backup…" subtitle="Send the file anywhere, for example Save to Drive" onPress={share} />
        </IosGroup>
        <IosGroup title="Restore">
          <IosRow compact icon="♻️" tint="blue" title="Restore from file…" subtitle="Pick a backup file from the phone or from Google Drive" onPress={onRestore} />
        </IosGroup>
      </View>
    </Sheet>
  );
}
