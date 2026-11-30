/**
 * Daily Expenses > Accounts (iOS look): one compact row per account - a bank-coloured circle with the first letter, the name with what
 * was spent from it this month, the balance (and when it was last updated), and a small refresh (or a ＋ for cash).
 * The figures come from accountCardFigures in src/expensesHomeCore.js.
 */
import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { useTheme } from './theme';
import { tr, trf } from './i18n';
import { inr } from './store';
import { useExpensesLook } from './expensesLook';
import { initialOf } from './expensesHomeCore';
import { StaggerItem } from './kit';
import { useIntroOnce, CountText } from './HomeMotion';

const shortDay = (d) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

export function AccountCard({ name, kindLabel, spent, balance, updated, tint, isCash, canRefresh, onPress, onRefresh, onAdd, index = 0, card = null }) {
  const t = useTheme();
  const L = useExpensesLook();
  const intro = useIntroOnce('expenses-accounts');          // the figures count up once per start
  const panel = L.bank[tint % L.bank.length];
  // One compact row (simpler, the owner's "my style" go-ahead): a coloured initial, the name with this month's spend, the balance.
  return (
    <StaggerItem index={index}>
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: L.card, borderRadius: L.radius ? L.radius - 6 : 18, borderWidth: L.border ? 1 : 0, borderColor: L.border, marginBottom: 8, paddingLeft: 12, minHeight: 64, shadowColor: L.shadow, shadowOpacity: L.shadowOpacity != null ? L.shadowOpacity / 1.4 : 0.05, shadowRadius: 6, shadowOffset: { width: 0, height: 1 }, elevation: L.elevation ?? 1 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${name}. ${kindLabel}. ${tr('Spent this month')} ${inr(spent)}. ${tr('Balance')} ${inr(balance)}`} onPress={onPress}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: 10 }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: panel, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
          <Text style={{ color: L.ink, fontSize: t.fs(17), fontWeight: '800' }}>{initialOf(name)}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ color: L.ink, fontSize: t.fs(15.5), fontWeight: '700' }}>{name}</Text>
          <CountText play={intro} text={`${tr('Spent')} ${inr(spent)} · ${kindLabel}`} numberOfLines={1} style={{ color: L.secondary, fontSize: t.fs(12.5), marginTop: 1 }} />
          {!!card && card.setup && <Text numberOfLines={1} style={{ color: L.secondary, fontSize: t.fs(12.5), marginTop: 1 }}>{`${tr('Limit')} ${inr(card.limit)} · ${tr('Available')} ${inr(card.available)}`}</Text>}
          {!!card && !!card.due && (
            <Text numberOfLines={1} style={{ color: card.owed > 0 && card.daysToDue <= 3 ? L.danger : L.secondary, fontSize: t.fs(12.5), marginTop: 1, fontWeight: card.owed > 0 && card.daysToDue <= 3 ? '700' : '400' }}>
              {`${card.bill ? `${tr('Bill')} ${inr(card.bill.amount)} · ` : card.statement ? `${tr('Statement')} ${shortDay(card.statement)} · ` : ''}${tr('Due')} ${shortDay(card.due)} · ${card.daysToDue === 0 ? tr('Due today') : trf('in {n} days', { n: card.daysToDue })}`}
            </Text>
          )}
          {!!card && !card.due && !!card.bill && !!card.statement && (
            <Text numberOfLines={1} style={{ color: L.secondary, fontSize: t.fs(12.5), marginTop: 1 }}>{`${tr('Bill paid')} · ${tr('Next statement')} ${shortDay(card.statement)}`}</Text>
          )}
        </View>
        <View style={{ alignItems: 'flex-end', marginLeft: 8, marginRight: canRefresh || isCash ? 4 : 14 }}>
          <CountText play={intro} text={card && card.setup ? inr(card.owed) : inr(balance)} numberOfLines={1} style={{ color: (card && card.setup ? card.owed > 0 : balance < 0) ? L.danger : L.ink, fontSize: t.fs(16), fontWeight: '800' }} />
          {card && card.setup ? <Text numberOfLines={1} style={{ color: L.secondary, fontSize: t.fs(11) }}>{tr('To pay')}</Text> : !!updated && <Text numberOfLines={1} style={{ color: L.secondary, fontSize: t.fs(11) }}>{updated}</Text>}
        </View>
      </Pressable>
      {(canRefresh || isCash) && (
        <Pressable accessibilityRole="button" accessibilityLabel={isCash ? `${tr('Add')} ${name}` : `${tr('Update balance')}: ${name}`} onPress={isCash ? onAdd : onRefresh} hitSlop={6}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: 6 }}>
          <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: L.chip, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: L.primary, fontSize: t.fs(16), fontWeight: '800' }}>{isCash ? '＋' : '⟳'}</Text>
          </View>
        </Pressable>
      )}
    </View>
    </StaggerItem>
  );
}

/** The dashed "＋ Add account" card under a group. */
export function AddAccountCard({ label, onPress }) {
  const t = useTheme();
  const L = useExpensesLook();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={{ minHeight: 46, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: L.secondary, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
      <Text style={{ color: L.primary, fontSize: t.fs(15), fontWeight: '800' }}>{`＋ ${label}`}</Text>
    </Pressable>
  );
}

export default AccountCard;
