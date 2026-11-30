import fs from 'node:fs';
import { scheduleNotificationAsync, __live } from 'expo-notifications';
import { cancelRemovedToolAlerts } from '../../src/notify.js';
import { SECTIONS } from '../../src/dashboardLayout.js';
import { searchAll } from '../../src/searchAll.js';
import { routeForNotification } from '../../src/notifyRoute.js';
import { DEFAULT_DB, withoutRemoved, REMOVED_SECTIONS } from '../../src/storeCore.js';
import { applyBackup, BACKUP_SECTIONS } from '../../src/backup.js';
import { RELEASES } from '../../src/releaseNotes.js';
import { WIDGET_NAMES } from '../../src/widgetData.js';
import { FILTER_SOURCES } from '../../src/calendarCore.js';
import { homeBlocks, TAB_LAYOUT } from '../../src/bentoCore.js';

const at = (p) => new URL(`../../${p}`, import.meta.url);
const src = (p) => fs.readFileSync(at(p), 'utf8');
const walkJs = (d) => fs.readdirSync(at(d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkJs(`${d}/${e.name}`) : /\.js$/.test(e.name) ? [`${d}/${e.name}`] : []));

/** The Bills and Subscriptions tools were removed: nothing of them is left (the Cards tool keeps its own due dates). */
export async function run({ ck, section }) {
  section('Bills and Subscriptions removed: no code, route, tile, widget or reminder left');
  ck('the two screens and their cores, reminders and forecast card are gone', ['screens/Bills', 'screens/Subscriptions', 'billCore', 'billView', 'billNotify', 'subscriptionCore', 'subscriptionNotify', 'subscriptionDetect', 'ForecastCard'].every((n) => !fs.existsSync(at(`src/${n}.js`))));
  const files = [...walkJs('src'), 'App.js'].filter((f) => !/src\/(releaseNotes|i18n\w*)\.js$/.test(f));
  const left = files.filter((f) => /billCore|billView|billNotify|subscriptionCore|subscriptionNotify|subscriptionDetect|screens\/(Bills|Subscriptions)\b|ForecastCard|syncBillReminders|syncSubscriptionsFromData|syncLoanBills|syncPolicyBills|markCardBillPaid|cardBillPayment|billsWidgetData/.test(src(f)));
  ck('nothing in src or App.js imports or names the removed code', left.length === 0 || (console.log('   still there:', left), false));
  const app = src('App.js');
  ck('App.js has no Bills route, loader, warm-up, deep link or reminder booking', !/name="Bills"|SCREEN_LOADERS\.Bills|Bills: 'bills'|'Bills'\]/.test(app) && !/data\.bills|data\.subscriptions/.test(app));
  ck('no Bills or Subscriptions tile on Home, no icon, no glass icon, no search group, no calendar source', !SECTIONS.some((s) => s.items.some((i) => i.key === 'Bills' || i.key === 'Subscriptions'))
    && !/Bills|Subscriptions/.test(src('src/toolIcons.js') + src('src/glassIconsCore.js') + src('src/bentoCore.js') + src('src/bentoHome.js') + src('src/iosHome.js'))
    && !searchAll({ db: { bills: { items: [{ id: 'b', name: 'Airtel broadband' }] } } }, 'airtel').length && !FILTER_SOURCES.includes('Bills'));
  ck('the bento home has no Bills tile', !JSON.stringify(TAB_LAYOUT).includes('Bills') && !JSON.stringify(homeBlocks(['x'])).includes('Bills'));
  ck('no Bills widget in the widget list, the widget code or app.json', !WIDGET_NAMES.includes('BillsWidget') && !/BillsWidget|BillsView/.test(src('src/widgets.js') + src('src/WidgetConfigScreen.js') + src('src/screens/Settings.js')) && !/BillsWidget/.test(src('app.json')));
  ck('Today, the Calendar, the weekly digest, Net worth and the money summary no longer read bills', !/bills|billStatus/.test(src('src/todayCore.js') + src('src/calendarCore.js') + src('src/weeklyDigestCore.js') + src('src/moneySummary.js'))
    && !/db\.bills/.test(src('src/netWorthCore.js') + src('src/screens/Dashboard.js')));
  ck('links.js makes no bills any more (cards, loans, policies) and has no card links at all', !/makeBill|bill_card_|bill_policy_|\.bills/.test(src('src/links.js')) && !/syncCardLinks|withCardPayment|accountForCard/.test(src('src/links.js')));
  ck('no bill-due or subscription notification route', routeForNotification({ kind: 'bill-due', billId: 'b' }) === null && routeForNotification({ kind: 'sub-renew' }) === null);

  section('Bills and Subscriptions removed: old alerts, old data');
  const before = __live().length;
  await scheduleNotificationAsync({ content: { title: 'Rent due', data: { kind: 'bill-due', billId: 'b1' } }, trigger: null });
  await scheduleNotificationAsync({ content: { title: 'Netflix renews', data: { kind: 'sub-renew', key: 'netflix' } }, trigger: null });
  await scheduleNotificationAsync({ content: { title: 'Pill', data: { kind: 'medicine-reminder' } }, trigger: null });
  await cancelRemovedToolAlerts([]);
  ck('on start the booked bill and subscription alerts are taken away; other alerts stay', !__live().some((n) => ['bill-due', 'sub-renew'].includes(n.content?.data?.kind)) && __live().some((n) => n.content?.data?.kind === 'medicine-reminder') && __live().length === before + 1);
  ck('bills and subscriptions are no longer store sections or part of a backup', !('bills' in DEFAULT_DB) && !('subscriptions' in DEFAULT_DB) && REMOVED_SECTIONS.includes('bills') && REMOVED_SECTIONS.includes('subscriptions') && !BACKUP_SECTIONS.includes('bills') && !BACKUP_SECTIONS.includes('subscriptions'));
  const oldBackup = { data: { settings: { ...DEFAULT_DB.settings, vaultGraceMin: 7 }, notes: DEFAULT_DB.notes, bills: { items: [{ id: 'b1', name: 'Rent', day: 5 }], ignoredSubs: ['x'] }, subscriptions: { cancelled: ['y'], confirmed: [], dismissed: [], remind: {} } } };
  const restored = applyBackup(DEFAULT_DB, oldBackup, 'replace'); const merged = applyBackup(DEFAULT_DB, oldBackup);
  ck('an older backup with bills and subscriptions still restores: those are dropped, the rest kept', [restored, merged].every((d) => !('bills' in d) && !('subscriptions' in d)) && restored.settings.vaultGraceMin === 7
    && !('bills' in withoutRemoved({ bills: {}, a: 1 })) && withoutRemoved({ bills: {}, subscriptions: {}, a: 1 }).a === 1);

  section('Bills and Subscriptions removed: the release note');
  const note = RELEASES.find((r) => r.id === '2027-03-29-bills-subscriptions-removed') || RELEASES[0];
  const { translate } = await import('../../src/i18n.js');
  ck('a release note says so, with Telugu and Hindi for the title and the line, and no version bump', note.id === '2027-03-29-bills-subscriptions-removed' && note.items.length === 1
    && [note.title, ...note.items].every((k) => translate(k, 'te') !== k && translate(k, 'hi') !== k) && /Cards keep/.test(note.items[0]));
}
