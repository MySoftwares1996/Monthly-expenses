/**
 * Settings > Data > Backup & restore. You choose where the whole app is backed up: THIS PHONE (a folder on the phone), your own GOOGLE DRIVE, or both.
 * Each place has its own status; the schedule (how often, at what time, how many to keep) is shared; "Back up now" saves to every place that is on.
 * Every backup is the whole app, read back and checked before older ones go (src/backupSchedule.js, src/autoBackup.js). Google Drive uses Google's own
 * sign-in (src/googleBackup.js); it needs the app registered with Google once, and the screen shows the steps when Google does not let the app in.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { Sheet } from './ui';
import { IosGroup, IosRow, IosButton } from './iosKit';
import { Chip, ChipRow } from './kit/Chip';
import { useTheme } from './theme';
import { alertTr } from './alertTr';
import { tr, trf } from './i18n';
import { loadPlan, savePlan, pickFolder, backUpNow, saveCopyToFolder, shareBackup } from './autoBackup';
import { googleAvailable, connectGoogle, disconnectGoogle, listGoogleBackups, downloadGoogleBackup } from './googleBackup';
import { recentBackups, backupWhen, sizeText, googleWords } from './googleBackupCore';
import { KEEP_CHOICES, EVERY_CHOICES, TIME_CHOICES, planWords, countsOf, placesOf, needsGoogleSetup, SETUP_STEPS, SETUP_PACKAGE, SETUP_SHA1, isDriveFolder, DRIVE_NOT_USABLE } from './backupSchedule';

const clockLabel = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); const d = new Date(2000, 0, 1, h, m); return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\bam\b/i, 'am').replace(/\bpm\b/i, 'pm'); };

function Label({ children }) {
  const t = useTheme();
  return <Text style={{ color: t.iosTok.secondary, fontSize: t.fs(12.5), marginTop: 6, marginBottom: 2 }}>{tr(children)}</Text>;
}

/** Shown when Google did not let the app in: what has to be set up on Google's side, once. */
function SetupCard({ detail }) {
  const t = useTheme();
  const k = t.iosTok;
  return (
    <View style={{ backgroundColor: k.group, borderRadius: k.radius, borderWidth: k.dark ? 0 : 1, borderColor: k.sep, padding: 14, marginBottom: 12 }}>
      <Text accessibilityRole="header" style={{ color: k.label, fontSize: t.fs(15), fontWeight: '800', marginBottom: 4 }}>{tr('One-time setup on Google\'s side')}</Text>
      <Text style={{ color: k.secondary, fontSize: t.fs(12.5), lineHeight: t.fs(17), marginBottom: 8 }}>{tr('Google lets an app into your Drive only after the app is registered with it. This takes about ten minutes and is done once. This phone folder backup works without it.')}</Text>
      {SETUP_STEPS.map((step, i) => (
        <View key={step} style={{ flexDirection: 'row', marginBottom: 6 }}>
          <Text style={{ color: k.blue, fontWeight: '800', width: 20 }}>{i + 1}</Text>
          <Text selectable style={{ flex: 1, color: k.label, fontSize: t.fs(13), lineHeight: t.fs(18) }}>{step}</Text>
        </View>
      ))}
      <Text selectable style={{ color: k.secondary, fontSize: t.fs(11.5), marginTop: 4 }}>{`${tr('Package name')}: ${SETUP_PACKAGE}`}</Text>
      <Text selectable style={{ color: k.secondary, fontSize: t.fs(11.5), marginTop: 2 }}>{`SHA-1: ${SETUP_SHA1}`}</Text>
      {!!detail && <Text style={{ color: k.red, fontSize: t.fs(11.5), marginTop: 6 }}>{detail}</Text>}
    </View>
  );
}

export default function BackupSheet({ visible, onClose, data, onRestore, onRestoreText }) {
  const t = useTheme();
  const k = t.iosTok;
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState('');
  const [setup, setSetup] = useState('');                 // why Google did not let the app in, when it looks like a registration matter
  const [note, setNote] = useState('');
  const [driveList, setDriveList] = useState(null);       // the backups in Google Drive, when the list is open
  const refresh = useCallback(() => loadPlan().then(async (p) => {
    // A Google Drive folder Android gave no access to is cleared (the phone folder is for folders on the phone).
    if (isDriveFolder(p.folderUri) && p.last && !p.last.ok) { setNote(DRIVE_NOT_USABLE); setPlan(await savePlan({ folderUri: '', folderName: '' })); } else setPlan(p);
  }), []);
  useEffect(() => { if (visible) refresh(); }, [visible, refresh]);
  if (!plan) return <Sheet visible={visible} onClose={onClose} title="Backup & restore" full><View /></Sheet>;
  const pl = placesOf(plan);
  const w = planWords(plan, new Date());
  const counts = countsOf({ expenses: data.expenses, loans: data.loans, deliveries: data.deliveries });
  const set = async (patch) => setPlan(await savePlan(patch));
  const available = googleAvailable();

  const chooseFolder = async () => { try { const f = await pickFolder(); if (f) { setNote(''); await set({ ...f, phoneOn: true }); } } catch (e) { alertTr('Choose a folder on this phone', e.message); } };
  const connect = async () => {
    if (busy) return;
    setBusy('connect'); setSetup('');
    try { await connectGoogle(); await set({ driveOn: true }); } catch (e) {
      const msg = googleWords(e);
      if (needsGoogleSetup(msg) || needsGoogleSetup(e && e.message)) setSetup(msg); else alertTr('Google Drive', msg);
    } finally { setBusy(''); }
  };
  const disconnect = () => alertTr('Disconnect Google Drive?', 'Backups to Drive stop. The backups already in Drive stay there, and connecting again finds them.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Disconnect', style: 'destructive', onPress: async () => { await disconnectGoogle().catch(() => {}); await set({ driveOn: false }); } },
  ]);
  const run = async () => {
    if (busy) return;
    setBusy('now');
    const r = await backUpNow(data, { interactive: true });
    setBusy('');
    await refresh();
    const where = [r.places.includes('phone') ? tr('this phone') : '', r.places.includes('drive') ? 'Google Drive' : ''].filter(Boolean).join(` ${tr('and')} `);
    if (r.ok) alertTr('Backed up', `${trf('{n} entries, {a} accounts and everything else were saved and checked', { n: r.counts.txns, a: r.counts.accounts })}: ${where}.${r.error ? `\n\n${r.error}` : ''}`);
    else { if (needsGoogleSetup(r.errors && r.errors.drive)) setSetup(r.errors.drive); alertTr('Backup failed', r.error); }
  };
  const openList = async () => {
    try { setDriveList(recentBackups(await listGoogleBackups(true), 5)); } catch (e) { alertTr('Google Drive', googleWords(e)); }
  };
  const restoreDrive = async (f) => {
    try { const text = await downloadGoogleBackup({ id: f.id, size: f.size }, true); setDriveList(null); onClose(); setTimeout(() => onRestoreText && onRestoreText(text), 300); } catch (e) { alertTr('Google Drive', googleWords(e)); }
  };
  const copy = async () => { try { const r = await saveCopyToFolder(data); if (r) alertTr('Saved', trf('{name} is in {folder}.', { name: r.name, folder: r.folder })); } catch (e) { alertTr('Cannot save', e.message); } };
  const share = async () => { try { await shareBackup(data); } catch (e) { alertTr('Cannot share', e.message); } };

  return (
    <Sheet visible={visible} onClose={onClose} title="Backup & restore" full>
      <View>
        <Label>Back up to</Label>
        <ChipRow wrap style={{ marginBottom: 4 }}>
          <Chip label="📱 This phone" selected={pl.phone || (plan.phoneOn && !plan.folderUri && !plan.driveOn)} onPress={() => (plan.folderUri ? set({ phoneOn: !plan.phoneOn }) : chooseFolder())} />
          <Chip label="☁️ Google Drive" selected={pl.drive} onPress={() => (plan.driveOn ? set({ driveOn: false }) : connect())} />
        </ChipRow>
        <Text style={{ color: k.secondary, fontSize: t.fs(12), marginBottom: 8 }}>{tr('Pick one, or both. Every backup holds the whole app and is checked before older ones go.')}</Text>

        <IosGroup title="This phone">
          <IosRow compact icon="📁" tint="blue" title="Folder" value={plan.folderName || tr('Not chosen')} right={<Chip tone="blue" label={plan.folderUri ? 'Change' : 'Choose'} onPress={chooseFolder} />} />
          {!!note && !plan.folderUri && <IosRow compact icon="⚠️" tint="red" title="Pick a folder on this phone" subtitle={note} subtitleColor={k.red} />}
          {plan.folderUri && !plan.phoneOn && <IosRow compact icon="⏸️" tint="blue" title="Backup to this phone is off" subtitle="Tap This phone above to switch it on" />}
          {!!w.status && <IosRow compact icon="⚠️" tint="red" title="Last try failed" subtitle={w.status} subtitleColor={k.red} />}
          {plan.folderUri && <IosRow compact icon="📄" tint="blue" title="Latest file" value={w.latest || tr('None yet')} />}
        </IosGroup>

        <IosGroup title="Google Drive">
          {plan.driveOn ? (
            <>
              <IosRow compact icon="✅" tint="green" title="Connected" subtitle="A hidden folder in your own Drive; only this app sees it" />
              <IosRow compact icon="📄" tint="blue" title="Latest in Drive" value={w.latestDrive} />
              {!!w.driveStatus && <IosRow compact icon="⚠️" tint="red" title="Last try failed" subtitle={w.driveStatus} subtitleColor={k.red} />}
              <IosRow compact icon="♻️" tint="blue" title="Restore from Google Drive…" onPress={openList} />
              <IosRow compact icon="🔌" tint="red" title="Disconnect Google Drive" destructive onPress={disconnect} />
            </>
          ) : (
            <>
              <IosRow compact icon="☁️" tint="blue" title="Not connected" subtitle={available ? 'Connect once; Google asks you to allow it' : 'This app version cannot use Google Drive yet'} />
              <View style={{ padding: 10 }}><IosButton title={busy === 'connect' ? 'Connecting…' : 'Connect Google Drive'} disabled={!available || !!busy} onPress={connect} /></View>
            </>
          )}
        </IosGroup>
        {!!setup && <SetupCard detail={setup} />}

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
                <Label>Keep the newest</Label>
                <ChipRow wrap style={{ marginBottom: 8 }}>{KEEP_CHOICES.map((n) => <Chip key={n} label={`${n} ${tr('backups')}`} selected={plan.keep === n} onPress={() => set({ keep: n })} />)}</ChipRow>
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
          <IosRow compact icon="📥" tint="blue" title="Save a copy…" subtitle="One file into any folder on this phone" onPress={copy} />
          <IosRow compact icon="📤" tint="blue" title="Share backup…" subtitle="Send the file anywhere, for example Save to Drive" onPress={share} />
        </IosGroup>
        <IosGroup title="Restore">
          <IosRow compact icon="♻️" tint="blue" title="Restore from file…" onPress={onRestore} />
        </IosGroup>
      </View>
      <Sheet visible={!!driveList} onClose={() => setDriveList(null)} title="Backups in Google Drive">
        <View>
          {driveList && !driveList.length && <Text style={{ color: k.secondary, textAlign: 'center', marginVertical: 20 }}>{tr('No backups in Google Drive yet.')}</Text>}
          {driveList && driveList.length > 0 && (
            <IosGroup>
              {driveList.map((f) => <IosRow key={f.id} compact icon="💾" tint="blue" title={backupWhen(f.at)} value={sizeText(f.size)} onPress={() => restoreDrive(f)} />)}
            </IosGroup>
          )}
        </View>
      </Sheet>
    </Sheet>
  );
}
