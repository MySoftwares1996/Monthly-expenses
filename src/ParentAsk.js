/**
 * Asked when a new main category or sub-category is created: which category a main category belongs to, and which main category and category a
 * sub-category belongs to (src/categoryTree.js keeps the answer). Starts from what is already chosen on the entry. "Skip" saves it with no parent.
 */
import React, { useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { Sheet } from './ui';
import { IosButton } from './iosKit';
import { Chip, ChipRow } from './kit/Chip';
import { useTheme } from './theme';
import { tr, trf } from './i18n';
import { withIcon } from './categoryIcons';
import { mainParent } from './categoryTree';

/** kind: 'main' | 'sub'; categories / mains: the names to choose from; initial: { category, main }; onSave({ category, main }); onSkip(). */
export default function ParentAsk({ visible, kind, name, categories, mains, ex, initial, onSave, onSkip, onClose }) {
  const t = useTheme();
  const k = t.iosTok;
  const [category, setCategory] = useState('');
  const [main, setMain] = useState('');
  useEffect(() => { if (visible) { setCategory((initial && initial.category) || ''); setMain((initial && initial.main) || ''); } }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const needMain = kind === 'sub' && (mains || []).length > 0;
  const ready = !!category && (!needMain || !!main);
  // Main categories saved under the chosen category come first.
  const mainList = [...(mains || [])].sort((a, b) => (mainParent(ex, b) === category ? 1 : 0) - (mainParent(ex, a) === category ? 1 : 0));
  return (
    <Sheet visible={visible} onClose={onClose} title={kind === 'sub' ? 'Where does this sub-category belong?' : 'Where does this main category belong?'}>
      <View>
        <Text style={{ color: k.label, fontSize: t.fs(15), fontWeight: '700', marginBottom: 8 }}>{name}</Text>
        <Text style={{ color: k.secondary, fontSize: t.fs(12.5), marginBottom: 6 }}>{tr('Category')}</Text>
        <ChipRow wrap style={{ marginBottom: 10 }}>{(categories || []).map((c) => <Chip key={c} label={withIcon(c)} selected={category === c} onPress={() => setCategory(c)} />)}</ChipRow>
        {kind === 'sub' && (mains || []).length > 0 && (
          <>
            <Text style={{ color: k.secondary, fontSize: t.fs(12.5), marginBottom: 6 }}>{tr('Main category')}</Text>
            <ChipRow wrap style={{ marginBottom: 10 }}>{mainList.map((m) => <Chip key={m} label={withIcon(m)} selected={main === m} onPress={() => setMain(m)} />)}</ChipRow>
          </>
        )}
        {!(categories || []).length && <Text style={{ color: k.secondary, fontSize: t.fs(12.5), marginBottom: 10 }}>{tr('You have no categories yet. Add one first, or skip.')}</Text>}
        <IosButton title="Save" disabled={!ready} onPress={() => onSave({ category, main })} />
        <ChipRow style={{ justifyContent: 'center', marginTop: 10 }}><Chip label={trf('Skip: no {what}', { what: tr(kind === 'sub' ? 'parent' : 'category') })} onPress={onSkip} /></ChipRow>
      </View>
    </Sheet>
  );
}
