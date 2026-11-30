/**
 * Daily Expenses > Insights sub-tabs (iOS look): the tab bar, the category cards, the merchants list and the trends bars.
 * The figures come from src/expensesHomeCore.js (merchantsRanking, monthSeries, barHeights); this file only draws them.
 */
import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { useTheme } from './theme';
import { tr, trf } from './i18n';
import { inr, monthLabel } from './store';
import { iconFor } from './categoryIcons';
import { useExpensesLook, LookCard, DarkButton } from './expensesLook';
import { INSIGHT_TABS, barHeights } from './expensesHomeCore';
import { StaggerItem } from './kit';
import { GrowBar, GrowColumn } from './ExpensesMotion';

/** Categories | Merchants | Trends | Budgets, as a row of small chips (the chosen one filled). */
export function InsightTabBar({ value, onChange }) {
  const t = useTheme();
  const L = useExpensesLook();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', flexWrap: 'nowrap', gap: 6, marginBottom: 12 }}>
      {INSIGHT_TABS.map(([key, label]) => {
        const on = value === key;
        return (
          <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={tr(label)} onPress={() => onChange(key)} hitSlop={{ top: 6, bottom: 6 }}
            style={{ flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: 6, paddingVertical: 6, borderRadius: 99, backgroundColor: on ? L.primary : L.track }}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: on ? L.onPrimary : L.secondary, fontSize: t.fs(12.5), fontWeight: on ? '800' : '600' }}>{tr(label)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** One card per category: icon, name, spent, share, and "Categorise ›" (no category yet) or "Set budget ›" (no budget yet). */
export function CategoryCards({ rows = [], total = 0, budgets = {}, onPick, onBudget, onCategorise, selected = [], onToggle }) {
  const t = useTheme();
  const L = useExpensesLook();
  if (!rows.length) return null;
  return (
    <View>
      {rows.map((r, rowIndex) => {
        const pct = total > 0 ? Math.round((Number(r.value) / total) * 100) : 0;
        const none = r.label === 'Uncategorised';
        const cap = Number(budgets[r.label] || 0);
        const action = none ? tr('Categorise') : !cap ? tr('Set budget') : '';
        const on = selected.includes(r.label);
        return (
          <StaggerItem key={r.label} index={rowIndex}>
          <LookCard style={{ paddingVertical: 6, paddingHorizontal: 10, marginBottom: 6, ...(on ? { borderWidth: 2, borderColor: L.primary, backgroundColor: L.chip } : null) }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}>
              {!!onToggle && (
                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${tr('Select')} ${r.label}`} onPress={() => onToggle(r.label)} hitSlop={12}
                  style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: on ? L.primary : L.secondary, backgroundColor: on ? L.primary : 'transparent', alignItems: 'center', justifyContent: 'center', marginRight: 9, flexShrink: 0 }}>
                  {on && <Text style={{ color: L.onPrimary, fontSize: t.fs(12), fontWeight: '800' }}>✓</Text>}
                </Pressable>
              )}
              <Pressable accessibilityRole="button" accessibilityLabel={`${r.label}, ${inr(r.value)}, ${pct}%`} onPress={() => onPick && onPick(r.label)}
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 44 }}>
                <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: L.chip, alignItems: 'center', justifyContent: 'center', marginRight: 8, flexShrink: 0 }}>
                  <Text style={{ fontSize: t.fs(15) }}>{none ? '❔' : iconFor(r.label)}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                    <Text numberOfLines={1} style={{ color: L.ink, fontSize: t.fs(14), fontWeight: '700', flexShrink: 1 }}>{r.label}</Text>
                    <Text style={{ color: L.secondary, fontSize: t.fs(11), marginLeft: 6, flexShrink: 0 }}>{`${pct}%`}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 }}>
                    <View style={{ flex: 1 }}>
                      <GrowBar index={rowIndex} height={5} track={L.track} color={cap && Number(r.value) > cap ? L.danger || L.blue : L.blue} share={Math.max(2, Math.min(100, cap ? Math.round((Number(r.value) / cap) * 100) : pct)) / 100} />
                    </View>
                    {!!cap && <Text numberOfLines={1} style={{ color: L.secondary, fontSize: t.fs(10.5), marginLeft: 6 }}>{trf('budget {amt}', { amt: inr(cap) })}</Text>}
                  </View>
                </View>
                <Text numberOfLines={1} style={{ color: L.ink, fontSize: t.fs(14), fontWeight: '800', flexShrink: 0, marginLeft: 8 }}>{inr(r.value)}</Text>
              </Pressable>
            </View>
            {!!action && (
              <Pressable accessibilityRole="button" accessibilityLabel={`${action}: ${r.label}`} onPress={() => (none ? onCategorise : onBudget)?.(r.label)} hitSlop={{ top: 6, bottom: 6, left: 10 }}
                style={{ alignSelf: 'flex-end', marginTop: -4, paddingBottom: 2 }}>
                <Text style={{ color: L.blue, fontSize: t.fs(12), fontWeight: '700' }}>{`${action} ›`}</Text>
              </Pressable>
            )}
          </LookCard>
          </StaggerItem>
        );
      })}
    </View>
  );
}

/** Merchants ranked by what was spent in the month. */
export function MerchantsList({ rows = [], onPick }) {
  const t = useTheme();
  const L = useExpensesLook();
  if (!rows.length) return <Text style={{ color: L.secondary, fontSize: t.fs(14), textAlign: 'center', marginVertical: 24 }}>{tr('No spending this month yet.')}</Text>;
  const maxTotal = Math.max(1, ...rows.map((m) => Number(m.total) || 0));
  return (
    <LookCard>
      {rows.map((m, i) => (
        <Pressable key={m.name} accessibilityRole="button" accessibilityLabel={`${m.name}, ${inr(m.total)}, ${m.count}`} onPress={() => onPick && onPick(m.name)} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, borderTopWidth: i ? 1 : 0, borderTopColor: L.hair }}>
          <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: L.chip, alignItems: 'center', justifyContent: 'center', marginRight: 9 }}>
            <Text style={{ color: L.ink, fontWeight: '800', fontSize: t.fs(13) }}>{(m.name.trim()[0] || '?').toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
              <Text numberOfLines={1} style={{ color: L.ink, fontSize: t.fs(14), fontWeight: '700', flexShrink: 1 }}>{m.name}</Text>
              <Text style={{ color: L.secondary, fontSize: t.fs(11), marginLeft: 6, flexShrink: 0 }}>{m.count === 1 ? tr('1 payment') : trf('{n} payments', { n: m.count })}</Text>
            </View>
            <View style={{ marginTop: 3 }}>
              <GrowBar index={i} height={5} track={L.track} color={L.blue} share={Math.max(2, Math.round((Number(m.total) / maxTotal) * 100)) / 100} />
            </View>
          </View>
          <Text style={{ color: L.ink, fontSize: t.fs(14), fontWeight: '800', marginLeft: 8 }}>{inr(m.total)}</Text>
          {!!onPick && <Text style={{ color: L.secondary, fontSize: t.fs(20), marginLeft: 6 }}>›</Text>}
        </Pressable>
      ))}
    </LookCard>
  );
}

/** Tall spending bars for the last months with the income as a marker under each, month tiles, and the "Review {month}" button. */
export function TrendsView({ series = [], selected, onSelect, onReview }) {
  const t = useTheme();
  const L = useExpensesLook();
  const spendH = barHeights(series, 'spend');
  const incomeH = barHeights(series, 'income');
  const cur = series.find((x) => x.mk === selected) || series[series.length - 1];
  const H = 120;
  return (
    <View>
      <LookCard style={{ paddingVertical: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: H + 8 }}>
          {series.map((x, i) => (
            <Pressable key={x.mk} accessibilityRole="button" accessibilityLabel={`${monthLabel(x.mk)}, ${tr('Spent')} ${inr(x.spend)}, ${tr('Income')} ${inr(x.income)}`} onPress={() => onSelect && onSelect(x.mk)}
              style={{ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'flex-end' }}>
              {incomeH[i] > 0 && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: L.moneyIn, marginBottom: 4 + Math.round(incomeH[i] * 10) }} />}
              <GrowColumn index={i} height={Math.max(4, Math.round(spendH[i] * H))} color={x.mk === cur?.mk ? L.blue : L.track} />
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: 'row' }}>
          {series.map((x) => <Text key={x.mk} numberOfLines={1} style={{ flex: 1, textAlign: 'center', color: L.secondary, fontSize: t.fs(11), marginTop: 6 }}>{monthLabel(x.mk).slice(0, 3)}</Text>)}
        </View>
      </LookCard>
      {!!cur && (
        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
          <LookCard style={{ flex: 1, marginBottom: 0, paddingVertical: 12 }}>
            <Text style={{ color: L.secondary, fontSize: t.fs(12) }}>{tr('Spent')}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: L.ink, fontSize: t.fs(18), fontWeight: '800' }}>{inr(cur.spend)}</Text>
          </LookCard>
          <LookCard style={{ flex: 1, marginBottom: 0, paddingVertical: 12 }}>
            <Text style={{ color: L.secondary, fontSize: t.fs(12) }}>{tr('Income')}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: L.moneyIn, fontSize: t.fs(18), fontWeight: '800' }}>{inr(cur.income)}</Text>
          </LookCard>
        </View>
      )}
      {!!cur && <DarkButton label={trf('Review {month}', { month: monthLabel(cur.mk) })} onPress={() => onReview && onReview(cur.mk)} />}
    </View>
  );
}
