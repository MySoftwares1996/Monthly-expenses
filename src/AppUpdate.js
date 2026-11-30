/** Settings > App updates (Expenses > Settings): which version is running, and a chip that checks for an update now. */
import React, { useState } from 'react';
import { View, Text } from 'react-native';
import * as Updates from 'expo-updates';
import Constants from 'expo-constants';
import { useTheme } from './theme';
import { IosGroup } from './iosKit';
import { Chip, ChipRow } from './kit/Chip';
import { tr } from './i18n';
import { quiet } from './errorLog';
import { UPDATE_CHIP, updateStatusText, runningText } from './appUpdateCore';

export default function AppUpdate() {
  const t = useTheme();
  const k = t.iosTok;
  const [state, setState] = useState(Updates.isEnabled ? 'idle' : 'off');
  const [detail, setDetail] = useState('');

  const check = async () => {
    if (state === 'checking' || state === 'downloading') return;
    if (state === 'ready') { Updates.reloadAsync().catch(quiet('AppUpdate')); return; }
    if (!Updates.isEnabled) { setState('off'); return; }
    try {
      setState('checking');
      const r = await Updates.checkForUpdateAsync();
      if (!r.isAvailable) { setState('current'); return; }
      setState('downloading');
      await Updates.fetchUpdateAsync();
      setState('ready');
    } catch (e) {
      quiet('AppUpdate')(e);
      setDetail(String((e && e.message) || '').slice(0, 80));
      setState('error');
    }
  };

  const line = runningText({ isEnabled: Updates.isEnabled, isEmbeddedLaunch: Updates.isEmbeddedLaunch, updateId: Updates.updateId, createdAt: Updates.createdAt, version: Constants.expoConfig?.version, otaVersion: Constants.expoConfig?.extra?.otaVersion });
  return (
    <IosGroup title="App updates">
      <View style={{ paddingHorizontal: 16, paddingVertical: 10, gap: 8 }}>
        <Text style={{ color: k.label, fontSize: t.fs(14), fontWeight: '600' }}>{line}</Text>
        <ChipRow wrap>
          <Chip tone={state === 'ready' ? undefined : 'blue'} selected={state === 'ready'} label={UPDATE_CHIP[state]} onPress={check} />
        </ChipRow>
        <Text accessibilityLiveRegion="polite" style={{ color: k.secondary, fontSize: t.fs(12.5) }}>{tr(updateStatusText(state, detail))}</Text>
      </View>
    </IosGroup>
  );
}
