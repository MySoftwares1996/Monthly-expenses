/**
 * Settings > Data > Backup & restore: the whole app saved to your own Google Drive. Connect once; then a backup is made by itself on the schedule you
 * choose (every day at a time you pick, the newest few kept), "Back up now" does it at once, and "Restore from Google Drive" brings one back. The backup
 * lives in a hidden folder only this app can see, is checked to be whole before older ones go, and holds everything: entries, accounts, loans,
 * Milk & Water, budgets, categories, settings and receipt photos. The rules are src/backupSchedule.js; the Drive calls src/googleBackup.js.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { Sheet } from './ui';
import { IosGroup, IosRow, IosButton } from './iosKit';
import { Chip, ChipRow } from './kit/Chip';
import { useTheme } from './theme';
import { alertTr } from './alertTr';
import { tr, trf } from './i18n';
import { loadPlan, savePlan, backUpNow } from './autoBackup';
import { googleAvailable, connectGoogle, disconnectGoogle, listGoogleBackups, downloadGoogleBackup } from './googleBackup';
import { recentBackups, backupWhen, sizeText, googleWords } from './googleBackupCore';
import { KEEP_CHOICES, EVERY_CHOICES, TIME_CHOICES, planWords, countsOf, needsGoogleSetup, SETUP_STEPS, SETUP_PACKAGE, SETUP_SHA1 } from './backupSchedule';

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
      <Text style={{ color: k.secondary, fontSize: t.fs(12.5), lineHeight: t.fs(17), marginBottom: 8 }}>{tr('Google lets an app into Drive only after the app is registered. This takes about ten minutes and is done once.')}</Text>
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

export default function BackupSheet({ visible, onClose, data, onRestoreText }) {
  const t = useTheme();
  const k = t.iosTok;
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState('');
  const [setup, setSetup] = useState('');                 // the reason Google refused, when it looks like the app is not registered
  const [driveList, setDriveList] = useState(null);       // the backups in Google Drive, when the list is open
  const refresh = useCallback(() => loadPlan().then(setPlan), []);
  useEffect(() => { if (visible) refresh(); }, [visible, refresh]);
  if (!plan) return <Sheet visible={visible} onClose={onClose} title="Backup & restore" full><View /></Sheet>;
  const w = planWords(plan, new Date());
  const counts = countsOf({ expenses: data.expenses, loans: data.loans, deliveries: data.deliveries });
  const set = async (patch) => setPlan(await savePlan(patch));
  const available = googleAvailable();

  const connect = async () => {
    if (busy) return;
    setBusy('connect'); setSetup('');
    try {
      await connectGoogle();
      await set({ driveOn: true });
      setBusy('first');
      const r = await backUpNow(data, { interactive: true });
      await refresh();
      if (r.ok) alertTr('Connected', trf('Google Drive is connected and your first backup is saved: {n} entries, {a} accounts and everything else, checked.', { n: r.counts.txns, a: r.counts.accounts }));
      else alertTr('Connected, but the first backup failed', r.error);
    } catch (e) {
      const msg = googleWords(e);
      if (needsGoogleSetup(msg) || needsGoogleSetup(e && e.message)) setSetup(msg); else alertTr('Google Drive', msg);
    } finally { setBusy(''); }
  };
  const disconnect = () => alertTr('Disconnect Google Drive?', 'Automatic backups stop. The backups already in Drive stay there, and connecting again finds them.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Disconnect', style: 'destructive', onPress: async () => { await disconnectGoogle().catch(() => {}); await set({ driveOn: false }); } },
  ]);
  const run = async () => {
    if (busy) return;
    setBusy('now');
    const r = await backUpNow(data, { interactive: true });
    setBusy('');
    await refresh();
    if (r.ok) alertTr('Backed up', trf('{n} entries, {a} accounts and everything else were saved to Google Drive and checked.', { n: r.counts.txns, a: r.counts.accounts }));
    else { if (needsGoogleSetup(r.error)) setSetup(r.error); alertTr('Backup failed', r.error); }
  };
  const openList = async () => {
    try { setDriveList(recentBackups(await listGoogleBackups(true), 5)); } catch (e) { alertTr('Google Drive', googleWords(e)); }
  };
  const restore = async (f) => {
    try { const text = await downloadGoogleBackup({ id: f.id, size: f.size }, true); setDriveList(null); onClose(); setTimeout(() => onRestoreText && onRestoreText(text), 300); } catch (e) { alertTr('Google Drive', googleWords(e)); }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Backup & restore" full>
      <View>
        {!plan.driveOn ? (
          <View>
            <View style={{ alignItems: 'center', paddingVertical: 18 }}>
              <Text style={{ fontSize: t.fs(44) }}>☁️</Text>
              <Text style={{ color: k.label, fontSize: t.fs(18), fontWeight: '800', marginTop: 6 }}>{tr('Back up to Google Drive')}</Text>
              <Text style={{ color: k.secondary, fontSize: t.fs(13), textAlign: 'center', lineHeight: t.fs(18), marginTop: 6, paddingHorizontal: 10 }}>
                {trf('Your whole app, all {n} entries, {a} accounts, loans, Milk & Water, budgets, categories, settings and receipt photos, saved to your own Google Drive. Only this app can see the backup.', { n: counts.txns, a: counts.accounts })}
              </Text>
            </View>
            {!available && <Text style={{ color: k.red, fontSize: t.fs(12.5), textAlign: 'center', marginBottom: 10 }}>{tr('This app version cannot use Google Drive yet.')}</Text>}
            {!!setup && <SetupCard detail={setup} />}
            <IosButton title={busy === 'connect' ? 'Connecting…' : busy === 'first' ? 'Saving the first backup…' : 'Connect Google Drive'} disabled={!available || !!busy} onPress={connect} />
            <Text style={{ color: k.secondary, fontSize: t.fs(12), textAlign: 'center', marginTop: 10 }}>{tr('Google asks you once to allow it. After that, backups happen by themselves.')}</Text>
            <IosGroup title="Already have backups in Drive?">
              <IosRow compact icon="☁️" tint="blue" title="Restore from Google Drive…" onPress={openList} disabled={!available} />
            </IosGroup>
          </View>
        ) : (
          <View>
            <IosGroup title="Google Drive">
              <IosRow compact icon="✅" tint="green" title="Connected" subtitle={trf('Everything is saved: {n} entries, {a} accounts, and the rest', { n: counts.txns, a: counts.accounts })} />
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
              <IosRow compact icon="📄" tint="blue" title="Latest in Drive" value={w.latest || tr('None yet')} />
              <IosRow compact icon="🕒" tint="blue" title="Last backup" value={w.last} />
              {!!w.status && <IosRow compact icon="⚠️" tint="red" title="Last try failed" subtitle={w.status} subtitleColor={k.red} />}
            </IosGroup>
            {!!setup && <SetupCard detail={setup} />}
            <IosGroup>
              <IosRow compact icon="💾" tint="blue" title={busy === 'now' ? 'Backing up…' : 'Back up now'} value={busy ? undefined : `${counts.txns} ${tr('entries')}`} onPress={run} />
              <IosRow compact icon="♻️" tint="blue" title="Restore from Google Drive…" onPress={openList} />
            </IosGroup>
            <Text style={{ color: k.secondary, fontSize: t.fs(12), lineHeight: t.fs(16), marginHorizontal: 4, marginBottom: 10 }}>
              {tr('Each backup is read back and checked to be whole before older ones are removed. Only the newest few are kept.')}
            </Text>
            <IosGroup>
              <IosRow compact icon="🔌" tint="red" title="Disconnect Google Drive" destructive onPress={disconnect} />
            </IosGroup>
          </View>
        )}
      </View>
      <Sheet visible={!!driveList} onClose={() => setDriveList(null)} title="Backups in Google Drive">
        <View>
          {driveList && !driveList.length && <Text style={{ color: k.secondary, textAlign: 'center', marginVertical: 20 }}>{tr('No backups in Google Drive yet.')}</Text>}
          {driveList && driveList.length > 0 && (
            <IosGroup>
              {driveList.map((f) => <IosRow key={f.id} compact icon="💾" tint="blue" title={backupWhen(f.at)} value={sizeText(f.size)} onPress={() => restore(f)} />)}
            </IosGroup>
          )}
        </View>
      </Sheet>
    </Sheet>
  );
}
