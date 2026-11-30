import React, { useEffect, useRef } from 'react';
import { quiet, markAppUp, noteBoot, checkLastBoot } from './src/errorLog';
import { syncProblems } from './src/problemSync';
import { shareProblemsOn } from './src/problemSyncCore';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import LineIcon from './src/LineIcon';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer, DefaultTheme, DarkTheme, createNavigationContainerRef, StackActions } from '@react-navigation/native';
import { markLeaving } from './src/stepBackCore';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Text, Pressable, Platform, AppState } from 'react-native';
import { alertTr } from './src/alertTr';

import { StoreProvider, useStore, todayKey } from './src/store';
import ErrorBoundary from './src/ErrorBoundary';
import { forgetAppLock } from './src/lockCleanup';
import UpdatePrompt from './src/UpdatePrompt';
import UpdateProgressBar from './src/UpdateProgressBar';
import BackupProgress from './src/BackupProgress';
import AlarmSelfCheck from './src/AlarmSelfCheck';
import { WhatsNewPrompt } from './src/WhatsNew';
import BackgroundSetupPrompt from './src/BackgroundSetupPrompt';
import { announceSteps } from './src/stepAlerts';
import { runHealthCheckin } from './src/healthCheckin';
import { syncUpdateTask } from './src/updateAlerts';     // registers the app-update alert task at import time
import BackupPrompt from './src/BackupPrompt';
import AutoBackup from './src/AutoBackup';
import IncomingPdf from './src/IncomingPdf';
import MonthEnd from './src/MonthEnd';
import { setCurrency } from './src/currency';
import { setHiddenTools } from './src/homeLayouts';
import { noteToolOpened } from './src/mostUsedStore';
import DailySummary from './src/DailySummary';
import WelcomeScreen from './src/WelcomeScreen';
import { ThemeProvider, useTheme, SPLASH } from './src/theme';
import { initNotifications, cancelRemovedToolAlerts, addResponseListener, setQuietHours } from './src/notify';
import { quietOf } from './src/quietCore';
import * as Notifications from 'expo-notifications';
import { refreshWidgets, refreshWidgetsAfterUpdate } from './src/widgets';
import { syncExpenseReview } from './src/expenseReview';
import { routeForNotification } from './src/notifyRoute';
import './src/habitGeofence'; // registers the habit place-alert task at import time
import HabitPlaces from './src/HabitPlaces';
import { syncDeliveryReminders, DELIVERY_KIND } from './src/deliveryNotify';
import { takeDeliveryAnswers, recordDeliveryAnswer, answerFromAction } from './src/deliveryAnswers';
import { applyAnswers } from './src/deliveryCore';
import PhotoEditorHost from './src/PhotoEditorHost';
import { syncShopReminders } from './src/shopNotify';
import { syncNoteReminders } from './src/noteNotify';
import { syncEventReminders } from './src/calendarNotify';
import { eventRemindSignature } from './src/calendarExtras';
import { syncWarrantyReminders } from './src/warrantyReminders';
import { cleanupOldCardParts, stripCardLinks } from './src/cardsCleanup';
import { syncLinkedEntries } from './src/links';
import { syncEmergencyNotice } from './src/emergencyNotice';
import { reminderSignature } from './src/notesCore';
import { loadStoreFlavor } from './src/storeFlavor';
import { smsReaderAvailableNow, captureNow, SMS_POLL_MS } from './src/smsCapture';
import { syncSipReminders } from './src/sipNotify';
import InsuranceReminders from './src/InsuranceReminders';
import { registerStepSnapshots, collectSteps, bankSteps } from './src/stepCounter';
import { stepsOn, shouldAskSteps } from './src/settingsSimpleCore';
import { isTracking, startTracking, requestTrackingPermissions, trackerAvailable, isExactAlarmAllowed, requestExactAlarmPermission, shouldWarnExactAlarmOnce, consumeInitialAlarmAction, drainAlarmActions } from './src/tracker';

import Onboarding from './src/screens/Onboarding';
import { loadAccess, refreshAccess } from './src/accessStore';
import { getBlocked, isBlocked } from './src/accessCore';
import VerifyGate, { VerifyScreen } from './src/VerifyGate';
import { lazyRequireSignUp } from './src/SignUpGate';
import { isVerified } from './src/userSheetCore';
import Dashboard from './src/screens/Dashboard';
import { syncAlarms, snoozeAlarm } from './src/alarmNotify';
import { afterRing, alarmIdOf } from './src/alarmCore';
import { syncMedicineReminders } from './src/medicineNotify';
import { doseOfAlarm, isMedAlarm, markDose, normalize as normaliseMeds } from './src/medicineCore';
import { syncOccasionReminders } from './src/occasionNotify';
import { syncDocumentReminders } from './src/documentNotify';
import { syncVehicleReminders } from './src/vehicleNotify';
import { syncMorningBrief } from './src/morningBrief';
import { syncWeeklyDigest } from './src/weeklyDigest';
import { setLanguage, tr } from './src/i18n';
import { setAlarmOptions, setAlarmSound, clearUpdateProgress, setUiLanguage } from './src/tracker';
import { ringOptionsOf } from './src/alarmCore';
import { syncWaterReminders, answerWaterButton, nudgeAfterWalk } from './src/waterNotify';
import { takeQueue as takeWaterDrinks } from './src/waterQueue';
import { todaysMaxTemp } from './src/waterWeather';
import { syncWalkReminders, applySittingAlert, stepsContext as walkStepsContext } from './src/walkNotify';
import { isWalkAlarm } from './src/walkCore';
import { isTimerAlarm, timerIdOfAlarm, timerEndOfAlarm } from './src/timerCore';
import { removeTimerById, resyncTimers } from './src/timerStore';
import { moveTimerData } from './src/timerData';
import { activeTier, addDrink, withDefaults as waterDefaults, isWaterAlarm, waterAmount, mergeQueued, dayBonus } from './src/water';
import { refreshSaved } from './src/goldRates';
import { recordRates } from './src/goldHistory';
import { checkGoldAlerts, syncGoldTask } from './src/goldAlerts';
import { DAILY_MS } from './src/goldCore';
import { syncGoals } from './src/dailyGoals';
import { syncLoanReminders } from './src/loanNotify';
import { syncCardDueReminders, cardDueSignature } from './src/cardDueNotify';
import { asSheet, sheetOptions } from './src/SheetFrame';
import { transitionMs } from './src/smoothMode';
import { noteNavigationStart, noteNavigationDone, setRouteSource } from './src/frameMonitor';
import { makeStartupQueue, bookOnStartAndFront } from './src/startupQueue';
import { runExpenseChores } from './src/expenseChores';
import { whenIdle } from './src/AutoBackup';
import { EXTRA_SCREENS } from './src/extraScreens';

// One stable wrapper per tool, so opening it never remounts the screen.
const SHEETS = {};
const sheetFor = (name, get) => (SHEETS[name] = SHEETS[name] || asSheet(get));

// The tools' screens are loaded the first time they are opened (and a few of the usual ones a little after start, below),
// not all at launch: the start only needs Home. Static require() calls, so Metro still bundles each one.

const SCREEN_LOADERS = {
  Deliveries: () => require('./src/screens/Deliveries').default,
  Habits: () => require('./src/screens/Habits').default,
  Expenses: () => require('./src/screens/Expenses').default,
  AddTransaction: () => require('./src/screens/AddTransaction').default,
  Search: () => require('./src/screens/Search').default,
  Medicines: () => require('./src/screens/Medicines').default,
  Occasions: () => require('./src/screens/Occasions').default,
  Documents: () => require('./src/screens/Documents').default,
  Alarms: () => require('./src/screens/Alarms').default,
  Steps: () => require('./src/screens/Steps').default,
  Water: () => require('./src/screens/Water').default,
  Settings: () => require('./src/screens/Settings').default,
  ScreenTime: () => require('./src/screens/ScreenTime').default,
  Loans: () => require('./src/screens/Loans').default,
};
// The start-up chores below run one at a time, each in a quiet moment (nothing animating or being touched), so a dozen
// reminder bookings never land on the JS thread together (src/startupQueue.js).
const startup = makeStartupQueue({ idle: (fn) => whenIdle(fn, 400) });
// Usual tools loaded one by one a little after the first screen, so the first tap on them does not wait for the code to load.
const WARM = ['Expenses', 'Settings', 'AddTransaction', 'Steps', 'Water', 'Medicines', 'Alarms'];

const Stack = createNativeStackNavigator();

// What needs the account shows "Sign up to use this" until the person has verified (the rest of the app works without one).
const accessScreen = lazyRequireSignUp(() => require('./src/screens/AccessAdmin').default, 'Tool access');

// Lets the custom back button below call navigate()/goBack() the same way
// every screen already does with its own navigation prop.
const navRef = createNavigationContainerRef();
let lastOpenedRoute = null;      // the route the Most used counter last saw (src/mostUsedStore.js)
const openSettings = () => { if (navRef.isReady()) navRef.navigate('Settings'); };

// Must run at module scope, before anything renders, or the OS auto-hides
// the splash the instant the JS bundle starts - which is exactly the old bug.
SplashScreen.preventAutoHideAsync().catch(quiet('App'));
// The start trace (checkLastBoot) runs when the app's screen first renders (App below), not here: a background task
// (location, steps, alerts) also runs this file with no screen, and used to overwrite the trace, so the next real start
// reported a start that never froze.
let bootChecked = false;
// Cross-fade the splash out instead of cutting to whatever is underneath.
try { if (SplashScreen.setOptions) SplashScreen.setOptions({ duration: 300, fade: true }); } catch { /* older native module */ }

let splashHidden = false;
/** Hides the splash once, on the frame after real content has painted (so no empty grey window shows in between). */
function hideSplashOnce() {
  if (splashHidden) return;
  splashHidden = true;
  requestAnimationFrame(() => { SplashScreen.hideAsync().catch(quiet('App')); });
}

/** A line chevron only (no word), the same drawn symbol as the rest of the app's icons. */
function BackButton({ canGoBack, tintColor }) {
  const t = useTheme();
  if (!canGoBack) return null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => navRef.isReady() && navRef.goBack()} hitSlop={14} style={{ paddingRight: 8, paddingVertical: 4 }}>
      <LineIcon name="back" size={26} color={tintColor || t.accent} stroke={2} />
    </Pressable>
  );
}

/**
 * ⌂ in every tool's header: straight back to Home, whatever tab or page is open, so switching to another tool
 * is one tap instead of pressing Back through the tool's tabs.
 */
function HomeButton({ tintColor }) {
  const t = useTheme();
  const goHome = () => {
    if (!navRef.isReady()) return;
    markLeaving();                                   // the tools' Back steps let this through
    if (navRef.canGoBack()) navRef.dispatch(StackActions.popToTop());
    else navRef.navigate('Dashboard');
  };
  return (
    <Pressable onPress={goHome} hitSlop={10} accessibilityRole="button" accessibilityLabel="Home" style={{ paddingLeft: 8 }}>
      <Text style={{ color: tintColor || t.accent, fontSize: t.fs(22) }}>⌂</Text>
    </Pressable>
  );
}

/**
 * The navigator and everything mounted beside it. Memoised: Root re-renders on every change of the saved data (it reads all
 * of it), but this only when the theme, the language, the name or the alarm flag change, so a keystroke, a step or a drink
 * logged no longer rebuilds every route's options. Each screen reads the store itself.
 */
const Shell = React.memo(function Shell({ t, named, lang, alarmsOn, pending }) {   // eslint-disable-line no-unused-vars
  const navTheme = {
    ...(t.dark ? DarkTheme : DefaultTheme),
    colors: {
      ...(t.dark ? DarkTheme : DefaultTheme).colors,
      background: t.bg,
      card: t.surface,
      text: t.text,
      primary: t.accent,
      border: t.border,
    },
  };

  const screenOptions = {
    headerStyle: { backgroundColor: t.bg },
    headerShadowVisible: false,          // no divider line eating vertical space
    headerTintColor: t.accent,            // iOS nav-bar tint: back chevron and bar buttons, not the title
    headerTitleStyle: { fontWeight: '700', fontSize: t.fs(17), color: t.text },
    headerTitleAlign: 'left',             // the new look: a left-aligned bold title
    headerLeft: (props) => <BackButton {...props} />,
    headerBackVisible: false,             // replaced entirely by BackButton above
    headerRight: (props) => <HomeButton {...props} />,
    contentStyle: { backgroundColor: t.bg },
    // Screens left underneath the one in front stop redrawing until you come back to them: a change made in one
    // tool no longer re-renders every tool still open behind it (the home screen above all), which made the app lag.
    freezeOnBlur: true,
    // Screens fade up into place instead of a hard right-edge slide: smoother,
    // and the content underneath dims out rather than being shoved aside.
    animation: 'fade_from_bottom',
    animationDuration: transitionMs('screen'),     // 360 ms, or 240 ms in smooth mode (the native fade_from_bottom / slide_from_bottom ease)
    gestureEnabled: true,
  };


  return (
    <>
      {/* The sign-up form over the app only when the person asked to link their account (the key backups are locked with); otherwise the 'Verify' screen. */}
      <VerifyGate onRestore={(how) => { if (navRef.isReady()) navRef.navigate('Settings', { topic: 'backup', autoRestore: how, at: Date.now() }); }} />
      <PhotoEditorHost />
      <NavigationContainer
        ref={navRef}
        theme={navTheme}
        // Widget taps open a tool: personaltracker://expenses, /steps; the Expenses widget's "+ Add" opens /add-expense
        // over the home screen, so Back lands in the app.
        linking={{ prefixes: ['personaltracker://'], config: { initialRouteName: 'Dashboard', screens: { Expenses: 'expenses', Steps: 'steps', AddTransaction: 'add-expense', Water: 'water', Deliveries: 'deliveries', Occasions: 'occasions', Alarms: 'alarms', Medicines: 'medicines', Habits: 'habits', ScreenTime: 'screen-time', Documents: 'documents', Loans: 'loans', Dashboard: '' } } }}
        // A tool the admin switched off cannot be opened by any route (a widget, a link, a notification, an old tile).
        onStateChange={() => {
          const r = navRef.getCurrentRoute?.();
          if (r) noteNavigationDone(r.name);       // smoothness test only (returns at once otherwise)
          if (r && r.name !== lastOpenedRoute) { lastOpenedRoute = r.name; noteToolOpened(r.name); }   // the Most used row on Home counts a tool each time it opens
          if (r && isBlocked(r.name, getBlocked()) && navRef.canGoBack()) { navRef.goBack(); alertTr(tr('Not available'), tr('The app admin has switched this tool off for your account.')); }
        }}
        onReady={() => {
          setRouteSource(() => (navRef.isReady() ? navRef.getCurrentRoute?.()?.name : null));
          try { navRef.addListener('__unsafe_action__', noteNavigationStart); } catch (e) { quiet('App')(e); }    // smoothness test: navigation start
          hideSplashOnce();
          noteBoot('shown');
          const id = pending.current;
          pending.current = null;
          if (id === '__expenses__') navRef.navigate('Expenses', { tab: 'all' });
        }}
      >
        <StatusBar style={t.dark ? 'light' : 'dark'} />
        {/* Looks for an over-the-air update and offers a restart when one has downloaded. */}
        <UpdatePrompt />
        {/* While a new app version downloads: percentage, size and the time left, across the top. */}
        <UpdateProgressBar />
        <BackupProgress />
        {/* Once a day: are the phone settings that let alarms ring on time still on? */}
        <AlarmSelfCheck alarmsOn={alarmsOn} onOpenAlarms={() => navRef.isReady() && navRef.navigate('Alarms')} />
        {/* After an update: what is new, once. */}
        <WhatsNewPrompt />
        {/* Xiaomi, Vivo, Oppo and similar phones: asks once to let the app keep running in the background. */}
        <BackgroundSetupPrompt />
        {/* Once a week, offers to take you to Settings to back up. */}
        <BackupPrompt onOpenSettings={openSettings} />
        <AutoBackup />
        <IncomingPdf />
        <MonthEnd />
        <InsuranceReminders />
        {/* Keeps the optional evening summary notification booked. */}
        <DailySummary />
        {/* Keeps the phone watching the places chosen in the Habit Tracker. */}
        <HabitPlaces />
        <Stack.Navigator screenOptions={screenOptions} initialRouteName={named ? 'Dashboard' : 'Onboarding'}>
          <Stack.Screen name="Verify" component={VerifyScreen} options={{ headerShown: false, animation: 'slide_from_bottom' }} />
          <Stack.Screen name="LoanEmi" component={sheetFor('LoanEmi', () => require('./src/screens/LoanEmi').default)} options={sheetOptions('LoanEmi', tr('Loan EMI'))} />
          <Stack.Screen name="MutualFundCalc" component={sheetFor('MutualFundCalc', () => require('./src/screens/MutualFundCalc').default)} options={sheetOptions('MutualFundCalc', tr('Mutual fund calculator'))} />
          <Stack.Screen name="SetupCheck" getComponent={() => require('./src/screens/SetupCheck').default} options={{ title: tr('Setup check') }} />
          <Stack.Screen name="SetupGuide" component={sheetFor('SetupGuide', () => require('./src/screens/SetupGuide').default)} options={sheetOptions('SetupGuide', tr('Finish setting up'))} />
          <Stack.Screen name="Diagnostics" component={sheetFor('Diagnostics', () => require('./src/screens/Diagnostics').default)} options={sheetOptions('Diagnostics', tr('Diagnostics'))} />
          <Stack.Screen name="WeeklyReview" component={sheetFor('WeeklyReview', () => require('./src/screens/WeeklyReview').default)} options={sheetOptions('WeeklyReview', tr('Weekly review'))} />
          <Stack.Screen name="Access" getComponent={accessScreen} options={{ title: tr('Tool access') }} />
          <Stack.Screen name="ReportProblem" getComponent={() => require('./src/screens/ReportProblem').default} options={{ title: tr('Report a problem') }} />
          <Stack.Screen name="Onboarding" component={Onboarding} options={{ headerShown: false, animation: 'fade' }} />
          <Stack.Screen name="Dashboard" component={Dashboard} options={{ headerShown: false, animation: 'fade' }} />
          <Stack.Screen name="Expenses" component={sheetFor('Expenses', SCREEN_LOADERS.Expenses)} options={sheetOptions('Expenses', '')} />
          <Stack.Screen name="AddTransaction" getComponent={SCREEN_LOADERS.AddTransaction} options={{ presentation: 'fullScreenModal', title: 'Add transaction', animation: 'slide_from_bottom', headerRight: () => null }} />
          <Stack.Screen name="Steps" component={sheetFor('Steps', SCREEN_LOADERS.Steps)} options={sheetOptions('Steps', tr('Steps'))} />
          <Stack.Screen name="Water" component={sheetFor('Water', SCREEN_LOADERS.Water)} options={sheetOptions('Water', tr('Water'))} />
          <Stack.Screen name="ScreenTime" component={sheetFor('ScreenTime', SCREEN_LOADERS.ScreenTime)} options={sheetOptions('ScreenTime', tr('Screen Time'))} />
          <Stack.Screen name="Brief" component={sheetFor('Brief', () => require('./src/screens/Brief').default)} options={sheetOptions('Brief', tr('Morning brief'))} />
          <Stack.Screen name="Reader" component={sheetFor('Reader', () => require('./src/screens/Reader').default)} options={sheetOptions('Reader', tr('Reader'))} />
          <Stack.Screen name="Loans" component={sheetFor('Loans', SCREEN_LOADERS.Loans)} options={sheetOptions('Loans', tr('Loans'))} />
          <Stack.Screen name="Interest" component={sheetFor('Interest', () => require('./src/screens/Interest').default)} options={sheetOptions('Interest', tr('Interest Calculator'))} />
          <Stack.Screen name="Habits" component={sheetFor('Habits', SCREEN_LOADERS.Habits)} options={sheetOptions('Habits', tr('Habit Tracker'))} />
          <Stack.Screen name="Scanner" component={sheetFor('Scanner', () => require('./src/screens/Scanner').default)} options={sheetOptions('Scanner', tr('Scanner'))} />
          <Stack.Screen name="Permissions" getComponent={() => require('./src/screens/Permissions').default} options={{ title: tr('Permissions') }} />
          <Stack.Screen name="Deliveries" component={sheetFor('Deliveries', SCREEN_LOADERS.Deliveries)} options={sheetOptions('Deliveries', tr('Milk & Water'))} />
          <Stack.Screen name="Insurance" component={sheetFor('Insurance', () => require('./src/screens/Insurance').default)} options={sheetOptions('Insurance', tr('Insurance'))} />
          <Stack.Screen name="Investment" component={sheetFor('Investment', () => require('./src/screens/Investment').default)} options={sheetOptions('Investment', tr('Investments'))} />
          <Stack.Screen name="Epfo" component={sheetFor('Epfo', () => require('./src/screens/Epfo').default)} options={sheetOptions('Epfo', tr('EPFO passbook'))} />
          <Stack.Screen name="Settings" component={sheetFor('Settings', SCREEN_LOADERS.Settings)} options={sheetOptions('Settings', tr('Settings'))} />
          <Stack.Screen name="Calculator" component={sheetFor('Calculator', () => require('./src/screens/Calculator').default)} options={sheetOptions('Calculator', tr('Calculator'))} />
          <Stack.Screen name="Passwords" component={sheetFor('Passwords', () => require('./src/screens/Passwords').default)} options={sheetOptions('Passwords', tr('Password Manager'))} />
          <Stack.Screen name="Notes" component={sheetFor('Notes', () => require('./src/screens/Notes').default)} options={sheetOptions('Notes', tr('Note Pad'))} />
          <Stack.Screen name="NoteEdit" getComponent={() => require('./src/screens/NoteEdit').default} options={{ title: tr('Note'), presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="HealthRecords" component={sheetFor('HealthRecords', () => require('./src/screens/HealthRecords').default)} options={sheetOptions('HealthRecords', tr('Health Records'))} />
          <Stack.Screen name="HealthMeasures" component={sheetFor('HealthMeasures', () => require('./src/screens/HealthMeasures').default)} options={sheetOptions('HealthMeasures', tr('Health Measures'))} />
          <Stack.Screen name="Search" getComponent={SCREEN_LOADERS.Search} options={{ title: tr('Search') }} />
          <Stack.Screen name="HealthDashboard" component={sheetFor('HealthDashboard', () => require('./src/screens/HealthDashboard').default)} options={sheetOptions('HealthDashboard', tr('Health Dashboard'))} />
          <Stack.Screen name="Medicines" component={sheetFor('Medicines', SCREEN_LOADERS.Medicines)} options={sheetOptions('Medicines', tr('Medicines'))} />
          <Stack.Screen name="Occasions" component={sheetFor('Occasions', SCREEN_LOADERS.Occasions)} options={sheetOptions('Occasions', tr('Birthdays & Anniversaries'))} />
          <Stack.Screen name="Documents" component={sheetFor('Documents', SCREEN_LOADERS.Documents)} options={sheetOptions('Documents', tr('Documents'))} />
          <Stack.Screen name="ShopBalance" component={sheetFor('ShopBalance', () => require('./src/screens/ShopBalance').default)} options={sheetOptions('ShopBalance', tr('Balance sheet'))} />
          <Stack.Screen name="Shopkeeper" component={sheetFor('Shopkeeper', () => require('./src/screens/Shopkeeper').default)} options={sheetOptions('Shopkeeper', tr('Shopkeeper'))} />
          <Stack.Screen name="Vehicles" component={sheetFor('Vehicles', () => require('./src/screens/Vehicles').default)} options={sheetOptions('Vehicles', tr('Vehicles'))} />
          <Stack.Screen name="Alarms" component={sheetFor('Alarms', SCREEN_LOADERS.Alarms)} options={sheetOptions('Alarms', tr('Alarm Clock'))} />
          {EXTRA_SCREENS.map((x) => <Stack.Screen key={x.name} name={x.name} component={sheetFor(x.name, x.load)} options={sheetOptions(x.name, tr(x.title))} />)}
          <Stack.Screen name="Today" component={sheetFor('Today', () => require('./src/screens/Today').default)} options={sheetOptions('Today', tr('Today'))} />
        </Stack.Navigator>
      </NavigationContainer>
    </>
  );
});

function Root() {
  const { data, ready, update } = useStore();
  useEffect(() => { if (ready) { markAppUp(); noteBoot('ready'); } }, [ready]);      // from now on a stray error in a timer or listener is logged and the app carries on
  setCurrency(data.settings?.currency);           // the money symbol everywhere the main screens show amounts (Settings > Currency)
  setLanguage(data.settings?.language || 'en');   // before anything below draws a word (src/i18n.js)
  setHiddenTools(data.settings?.hiddenTools);     // the tools taken off home (Settings > Show on home); search still finds them
  const t = useTheme();
  const lang = data.settings?.language || 'en';
  useEffect(() => { if (ready) setUiLanguage(lang).catch(quiet('App')); }, [ready, lang]);   // the full-screen alarm's words follow the app's language

  // Channels depend on the chosen ringtones, so wait until the store is loaded.
  // Which tools the admin switched off for this person: the saved answer first (works offline), then the sheet's, again each time the app opens.
  const accessEmail = isVerified(data) ? data.profile?.email : null;   // nothing is asked of the server until the email is verified
  useEffect(() => {
    if (!ready) return undefined;
    loadAccess().then(() => refreshAccess(accessEmail)).catch(quiet('App'));
    loadStoreFlavor().catch(quiet('App'));      // a copy from Google Play never offers its own APK updates
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') refreshAccess(accessEmail).catch(quiet('App')); });
    return () => sub.remove();
  }, [ready, accessEmail]);
  useEffect(() => { if (ready) initNotifications(data.settings).catch(quiet('App')); }, [ready, data.settings?.ringtones]);

  // Once a day, "Recent problems" goes to the app owner's sheet so a person's problem can be fixed (switch: Settings > Recent problems).
  const shareProblems = shareProblemsOn(data.settings);
  useEffect(() => {
    if (!ready || !accessEmail || !shareProblems) return undefined;
    const send = () => { syncProblems(accessEmail, true); };      // never throws, never logs
    const first = setTimeout(send, 15000);                        // after the start's own work
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') send(); });
    return () => { clearTimeout(first); sub.remove(); };
  }, [ready, accessEmail, shareProblems]);
  // Hydration, Tasks, the Working Dashboard and Messages were removed; clear any of
  // their alerts (and Messages' background check) an older version already handed to the OS, or they would
  // keep ringing. Their saved data stays in storage and backups untouched.
  useEffect(() => { if (!ready) return undefined; startup.schedule('removedAlerts', () => cancelRemovedToolAlerts((data.tasks || []).map((x) => x.id)).catch(quiet('App')), 5500); return () => startup.cancel('removedAlerts'); }, [ready]);   // eslint-disable-line react-hooks/exhaustive-deps


  // A notification tap that launched the app is kept here until the navigator exists (read in onReady).
  const pendingRoute = useRef(null);

  // The full-screen alarm's buttons (Done / Snooze 15m / Open app) open the app with what was pressed.
  // Read at launch and whenever the app comes back to the front.
  useEffect(() => {
    if (!ready) return undefined;
    // Snooze is booked by the phone itself; a Done pressed with the app closed is applied now (a one-time alarm switches off).
    const applyPending = () => drainAlarmActions().then(async (list) => {
      // A medicine alarm answered "Done" with the app closed: that dose is marked taken (its reminders are re-booked by the effect below).
      // A water alarm answered: +250 / +500 / +750 ml adds that much, Done adds one glass (the "my glass" size), Skip adds nothing.
      const waterDone = (list || []).filter((x) => /^(DONE|ADD\d+)$/.test(x.action || '') && isWaterAlarm(x.taskId));
      if (waterDone.length) {
        update((db) => {
          let w = waterDefaults(db.water);
          for (const x of waterDone) w = addDrink(w, waterAmount(x.action, w.glassMl), new Date(x.at || Date.now()));
          return { ...db, water: w };
        });
      }
      // A timer's ring answered Done with the app closed: that timer is finished and goes from the list (a Snooze was booked by the phone; resyncTimers keeps the timer running until it rings).
      for (const x of (list || []).filter((y) => y.action === 'DONE' && isTimerAlarm(y.taskId))) { const id = timerIdOfAlarm(x.taskId); if (id) removeTimerById(id, timerEndOfAlarm(x.taskId)).catch(quiet('App')); }
      const medDone = (list || []).filter((x) => x.action === 'DONE' && isMedAlarm(x.taskId) && !isWaterAlarm(x.taskId) && !isTimerAlarm(x.taskId));
      if (medDone.length) {
        update((db) => {
          let meds = normaliseMeds(db.medicines);
          for (const x of medDone) { const d = doseOfAlarm(meds, x.taskId, new Date(x.at || Date.now())); if (d) meds = markDose(meds, d.day, d.id, d.time, 'taken', new Date(x.at || Date.now())); }
          return { ...db, medicines: meds };
        });
      }
      // "I walked" on a walking alarm within the last half hour: offer a glass of water (src/waterNotify.js).
      if ((list || []).some((x) => x.action === 'DONE' && isWalkAlarm(x.taskId) && Date.now() - new Date(x.at || Date.now()).getTime() < 30 * 60000)) {
        nudgeAfterWalk(walkLive.current?.water, walkLive.current?.settings?.ringtones?.attendance || 'default').catch(quiet('App'));
      }
      // Done, and Repeat (REPEAT<code>) / To notification answers on an alarm-clock alarm, applied in the order they were given.
      const done = (list || []).filter((x) => (x.action === 'DONE' || x.action === 'NOTIFY' || /^REPEAT/.test(x.action || '')) && alarmIdOf(x.taskId) && !isMedAlarm(x.taskId));
      if (!done.length) return;
      update((db) => {
        let state = db.alarms;
        for (const x of done) state = afterRing(state, x.taskId, x.action, new Date()).state;
        return state === db.alarms ? db : { ...db, alarms: state };
      });
    }).catch(quiet('App'));
    const take = () => applyPending().then(() => resyncTimers().catch(quiet('App'))).then(() => consumeInitialAlarmAction()).then((a) => {
      // A timer's ring: Done finishes the timer, Snooze was booked by the phone (5 minutes), Open app shows the Timer tool.
      if (a && isTimerAlarm(a.taskId)) {
        if (a.action === 'DONE') { const id = timerIdOfAlarm(a.taskId); if (id) removeTimerById(id).catch(quiet('App')); }
        if (!a.action) { if (navRef.isReady()) navRef.navigate('Timer', { at: Date.now() }); else setTimeout(() => navRef.isReady() && navRef.navigate('Timer', { at: Date.now() }), 1500); }
        return;
      }
      // A walking reminder's ring: I walked / Snooze / Skip today's reminder were handled by the phone; Open app shows the reminders.
      if (a && isWalkAlarm(a.taskId)) {
        if (!a.action) { if (navRef.isReady()) navRef.navigate('WalkReminders'); else setTimeout(() => navRef.isReady() && navRef.navigate('WalkReminders'), 1500); }
        return;
      }
      if (a && isWaterAlarm(a.taskId)) {
        // A water alarm: Done adds a glass; Snooze was booked by the phone (10 minutes); Open shows the Water tool.
        if (/^(DONE|ADD\d+)$/.test(a.action || '')) update((db) => { const w = waterDefaults(db.water); return { ...db, water: addDrink(w, waterAmount(a.action, w.glassMl), new Date()) }; });
        if (!a.action) { if (navRef.isReady()) navRef.navigate('Water'); else setTimeout(() => navRef.isReady() && navRef.navigate('Water'), 1500); }
        return;
      }
      if (a && isMedAlarm(a.taskId)) {
        // A medicine alarm: Done marks the dose taken; Snooze was booked by the phone (10 minutes); Open shows the medicines.
        if (a.action === 'DONE') {
          update((db) => {
            let meds = normaliseMeds(db.medicines);
            const d = doseOfAlarm(meds, a.taskId, new Date());
            if (d) meds = markDose(meds, d.day, d.id, d.time, 'taken', new Date());
            return { ...db, medicines: meds };
          });
        }
        if (!a.action) { if (navRef.isReady()) navRef.navigate('Medicines'); else setTimeout(() => navRef.isReady() && navRef.navigate('Medicines'), 1500); }
        return;
      }
      const clockId = a && alarmIdOf(a.taskId);
      if (clockId) {
        // The alarm clock: Snooze rings again in 15 minutes, Done switches a one-time alarm off, Open shows the alarms.
        const now = new Date();
        update((db) => {
          const r = afterRing(db.alarms, a.taskId, a.action, now);
          if (r.snoozeAt) {
            const al = (db.alarms?.items || []).find((x) => x.id === clockId);
            snoozeAlarm(clockId, `⏰ ${al?.label || 'Alarm'}`, r.snoozeAt, al, alarmRing || 'default').catch(quiet('App'));
          }
          return r.state === db.alarms ? db : { ...db, alarms: r.state };
        });
        if (!a.action) { if (navRef.isReady()) navRef.navigate('Alarms'); else setTimeout(() => navRef.isReady() && navRef.navigate('Alarms'), 1500); }
        return;
      }
    }).catch(quiet('App'));
    take();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') take(); });
    return () => sub.remove();
  }, [ready]);

  // Update alerts with the app closed: a background check (about every 2 hours) for a new version of the app, switched in Settings.
  useEffect(() => { if (!ready) return undefined; return startup.schedule('updateTask', () => syncUpdateTask(data.settings?.updateAlerts !== false), 7000); }, [ready, data.settings?.updateAlerts]);   // eslint-disable-line react-hooks/exhaustive-deps

  // Step and water goals on Auto follow the profile: age, sex, height, weight, activity, climate, pregnancy.
  const goalInputs = JSON.stringify([data.profile?.dob, data.profile?.gender, data.steps?.heightCm, data.steps?.weightKg, data.healthMeasures?.me, data.water?.autoGoal, data.steps?.autoGoal]);
  const goalsDone = useRef(false);
  useEffect(() => {
    if (!ready) return undefined;
    // The first time a moment after start (it re-renders the whole app when it changes something), then soon after an edit.
    const first = !goalsDone.current; goalsDone.current = true;
    startup.schedule('goals', () => update((db) => {
      const patch = syncGoals(db);
      return Object.keys(patch).length ? { ...db, ...patch } : db;
    }), first ? 1800 : 150);
    return () => startup.cancel('goals');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run only when a goal input changes.
  }, [ready, goalInputs]);

  // Drinks added outside the app (the widget's buttons, a reminder's buttons, the alarm screen read in the background) wait in a
  // queue (src/waterQueue.js): added to the log at start, on return to the app and as soon as a button is pressed with it open.
  const takeWaterQueue = () => takeWaterDrinks().then((q) => { if (q.length) update((db) => ({ ...db, water: mergeQueued(db.water, q) })); }).catch(quiet('App'));
  useEffect(() => {
    if (!ready) return undefined;
    return bookOnStartAndFront(startup, AppState, 'waterQueue', takeWaterQueue, 600);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps -- update is stable
  // At midnight the widgets are drawn again, so the Water widget does not show yesterday's total into the new day.
  useEffect(() => {
    if (!ready) return undefined;
    let timer = null;
    const arm = () => { const n = new Date(); const next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 30); timer = setTimeout(() => { refreshWidgets().catch(quiet('App')); arm(); }, next - n); };
    arm();
    return () => clearTimeout(timer);
  }, [ready]);
  // Water goal on Auto: a busy or hot day adds to that day's goal (water.dayBonus), from today's steps and the day's top
  // temperature (src/waterWeather.js, once a day, from the phone's last known place; nothing when location is off).
  const bonusSteps = [0, 6000, 10000][activeTier(data.steps?.daily?.[todayKey()] || 0)];
  useEffect(() => {
    if (!ready || data.water?.autoGoal === false || data.water?.adaptive === false) return undefined;
    const run = () => todaysMaxTemp().then((temp) => update((db) => {
      const k = todayKey();
      const b = dayBonus({ steps: bonusSteps, maxTempC: temp });
      const cur = db.water || {};
      if ((cur.bonusByDay?.[k] || 0) === b.ml && (cur.bonusWhy?.day === k) === true) return db;
      const keep = Object.fromEntries(Object.entries(cur.bonusByDay || {}).filter(([d]) => d >= todayKey(new Date(Date.now() - 60 * 86400000))));
      return { ...db, water: { ...cur, bonusByDay: { ...keep, [k]: b.ml }, bonusWhy: { day: k, why: b.why } } };
    })).catch(quiet('App'));
    return bookOnStartAndFront(startup, AppState, 'waterBonus', run, 6500);
  }, [ready, bonusSteps, data.water?.autoGoal, data.water?.adaptive]); // eslint-disable-line react-hooks/exhaustive-deps

  // Timers: finished ones go into the focus history and old phone-only quick timers into the app's data (src/timerData.js).
  useEffect(() => {
    if (!ready) return undefined;
    return bookOnStartAndFront(startup, AppState, 'timerData', () => moveTimerData(update), 3000);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps -- update is stable

  // Water reminders: re-booked when a drink is logged (today's stop at the goal), when the settings change, and on return to the app.
  const waterData = data.water;
  const waterRing = data.settings?.ringtones?.attendance;
  const waterTier = activeTier(data.steps?.daily?.[todayKey()] || 0);     // changes only when today's walking crosses 6,000 or 10,000
  const waterSteps = [0, 6000, 10000][waterTier];
  useEffect(() => {
    if (!ready) return undefined;
    const book = () => syncWaterReminders(waterData, waterRing || 'default', new Date(), waterSteps).catch(quiet('App'));
    return bookOnStartAndFront(startup, AppState, 'water', book, 2000);
  }, [ready, waterData, waterRing, waterTier]);   // eslint-disable-line react-hooks/exhaustive-deps

  // Medicines, birthdays, document expiry and vehicle service reminders: booked ahead (so they ring with
  // the app closed), re-booked when their data changes and on return to the app, so the window keeps moving.
  const toolRing = data.settings?.ringtones?.task;
  const cardSig = cardDueSignature(data.expenses);       // changes only when a card's days or what it owes change, so Daily Expenses entries do not re-book every tool
  const cardLive = useRef(data);
  cardLive.current = data;
  const toolData = [data.medicines, data.occasions, data.documents, data.vehicles, data.alarms, data.investments, data.loans, data.shop, cardSig];
  const alarmRing = data.settings?.ringtones?.attendance;
  const nagDrop = useRef(true);        // true on start and on coming back to the front: the next alarm booking drops a pending wake-up check
  // Quiet hours are kept where the notification code (and its background tasks) can read them.
  const quietCfg = quietOf(data.settings);
  useEffect(() => { if (ready) setQuietHours(quietCfg).catch(quiet('App')); }, [ready, quietCfg.enabled, quietCfg.from, quietCfg.to]);
  useEffect(() => {
    if (!ready) return undefined;
    const [meds, occ, docs, veh, alarms, invState, loanState, shopState] = toolData;
    const ring = toolRing || 'default';
    const book = async () => {
      const dropNags = nagDrop.current; nagDrop.current = false;       // opening the app cancels a pending wake-up check / extra ring, once
      // One after the other (not nine native bookings at once), the alarm clock first.
      const steps = [
        () => syncAlarms(alarms, alarmRing || 'default', new Date(), { dropNags }),
        () => syncMedicineReminders(meds, ring),
        () => syncOccasionReminders(occ || { items: [] }, ring),
        () => syncDocumentReminders(docs, ring),
        () => syncVehicleReminders(veh, ring),
        () => syncSipReminders(invState, ring),
        () => syncLoanReminders(loanState, ring),
        () => syncCardDueReminders(cardLive.current.expenses, ring),     // credit card bills: 3, 2, 1 days before and on the due day
        () => syncShopReminders(shopState, ring),     // customers' due dates and low stock
      ];
      for (const run of steps) { try { await run(); } catch (e) { quiet('App')(e); } }
    };
    return bookOnStartAndFront(startup, AppState, 'tools', book, 2500, { before: () => { nagDrop.current = true; } });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run only when one of the tools' data changes.
  }, [ready, toolRing, alarmRing, ...toolData]);

  // Walking reminders: booked 48 hours ahead (alarm-mode ones with a step check only 3 hours ahead, see src/walkNotify.js), so they are booked
  // again at start, on return to the app, when they change and when the day changes; the sitting alert's settings go to the phone with them.
  const walkLive = useRef(data);
  walkLive.current = data;
  const walkDay = todayKey();
  useEffect(() => {
    if (!ready) return undefined;
    const book = async () => {
      const d = walkLive.current;
      try { await syncWalkReminders(d.walk, d.settings?.ringtones?.task || 'default', new Date(), walkStepsContext(d)); } catch (e) { quiet('App')(e); }
      try { await applySittingAlert(d.walk, d.settings); } catch (e) { quiet('App')(e); }
    };
    return bookOnStartAndFront(startup, AppState, 'walk', book, 3200);
  }, [ready, data.walk, toolRing, walkDay, quietCfg.enabled, quietCfg.from, quietCfg.to]);   // eslint-disable-line react-hooks/exhaustive-deps

  // Note Pad "Remind me": re-booked only when a note's reminder is added, moved, cleared, trashed or deleted (src/noteNotify.js).
  const noteRemindSig = reminderSignature(data.notes?.items);
  useEffect(() => {
    if (!ready) return undefined;
    const book = () => syncNoteReminders(data.notes, toolRing || 'default').catch(quiet('App'));
    return bookOnStartAndFront(startup, AppState, 'notes', book, 3000);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run only when a reminder changes.
  }, [ready, toolRing, noteRemindSig]);

  // Calendar events' reminders (the next 48 hours): re-booked when an event or its reminder changes, at start, when the app
  // returns to the front and when the day changes, so a repeat's later days are booked as they come (src/calendarNotify.js).
  const eventRemindSig = eventRemindSignature(data.calendar?.items);
  const eventDay = todayKey();
  useEffect(() => {
    if (!ready) return undefined;
    const book = () => syncEventReminders(data.calendar, toolRing || 'default').catch(quiet('App'));
    return bookOnStartAndFront(startup, AppState, 'events', book, 3400);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run only when a reminder changes or the day does.
  }, [ready, toolRing, eventRemindSig, eventDay]);

  // Warranty reminders (re-booked when a warranty is added or changed, and when the app returns to the front) and the
  // Emergency card's lock-screen notice (re-posted when the card changes, and at start).
  useEffect(() => {
    if (!ready) return undefined;
    const book = () => syncWarrantyReminders(data.warranties, toolRing || 'default').catch(quiet('App'));
    return bookOnStartAndFront(startup, AppState, 'warranty', book, 3500);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run only when the warranties change.
  }, [ready, toolRing, data.warranties]);
  // The Cards tool only keeps card numbers now: its old reminders and its shared "public part" are removed once (idempotent).
  useEffect(() => {
    if (!ready) return undefined;
    return bookOnStartAndFront(startup, AppState, 'cardsCleanup', () => { update((db) => stripCardLinks(db)); return cleanupOldCardParts().catch(quiet('App')); }, 5000);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps -- update is stable
  // Milk & Water: what was delivered so far is owed in Daily Expenses (src/links.js); it grows day by day, so it is worked out again
  // at start and on return to the app (nothing is written when it is already right).
  // The same for the PF entries of the last 12 months.
  const datedLinks = (data.deliveries?.items?.length || 0) > 0 || (data.epfo?.transactions?.length || 0) > 0;
  useEffect(() => {
    if (!ready || !datedLinks) return undefined;
    return bookOnStartAndFront(startup, AppState, 'deliveryDues', () => update((db) => syncLinkedEntries(db)), 5500);
  }, [ready, datedLinks]); // eslint-disable-line react-hooks/exhaustive-deps -- update is stable
  // Gold & Silver rates: once a day when the app opens or comes back to the front, and only for someone who has holdings (one small request set,
  // no personal data, no background polling; src/goldRates.js). The tool itself refreshes when it opens.
  // Round 2: each fetched rate goes into the daily history (charts, change since yesterday), and target price alerts are
  // checked here and every few hours in the background while there are any (src/goldAlerts.js).
  const goldHeld = (data.gold?.items?.length || 0) > 0;
  const goldAlertList = data.gold?.alerts || [];
  const goldLive = useRef(data);
  goldLive.current = data;
  useEffect(() => {
    if (!ready || (!goldHeld && !goldAlertList.length)) return undefined;
    const run = () => refreshSaved({ maxAgeMs: DAILY_MS }).then((res) => recordRates(res.rates)).then(() => checkGoldAlerts(goldLive.current)).catch(quiet('App'));
    return bookOnStartAndFront(startup, AppState, 'goldRates', run, 6000);
  }, [ready, goldHeld, goldAlertList.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ready) syncGoldTask(goldAlertList).catch(quiet('App')); }, [ready, goldAlertList.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ready) return undefined;
    const post = () => Promise.resolve(syncEmergencyNotice(data.emergency, { force: true })).catch(quiet('App'));
    return bookOnStartAndFront(startup, AppState, 'emergency', post, 4000);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run only when the card changes.
  }, [ready, data.emergency]);

  // Daily Expenses upkeep (src/expenseChores.js): last month's budgets carried into a new month, repeating expenses entered on their
  // day, the daily limit and budget notices checked, the evening-before reminders booked and the month's report given on the 1st.
  // At start, on return to the app and a moment after any money entry changes, whichever tool made it.
  const expenseData = useRef(data);
  expenseData.current = data;
  useEffect(() => {
    if (!ready) return undefined;
    const run = () => runExpenseChores(() => expenseData.current, update).catch(quiet('App'));
    return bookOnStartAndFront(startup, AppState, 'expenseChores', run, 3800);
  }, [ready, data.expenses?.txns, data.expenses?.recurring, data.expenses?.budgets, data.expenses?.categoryBudgets, data.expenses?.dailyLimit, data.expenses?.weeklyBudget]); // eslint-disable-line react-hooks/exhaustive-deps -- update is stable

  // The morning brief: written from the latest data, so re-booked (a moment later) whenever anything in it changes.
  const briefCfg = data.settings?.morningBrief;
  const briefData = useRef(data);
  briefData.current = data;
  useEffect(() => {
    if (!ready) return undefined;
    const book = () => syncMorningBrief(briefData.current, toolRing || 'default').catch(quiet('App'));
    startup.schedule('brief', book, 4000);
    const sub = AppState.addEventListener('change', (st) => { if (st !== 'active') book(); });   // leaving the app: book with the day's latest, at once (not queued)
    return () => { startup.cancel('brief'); sub.remove(); };
  }, [ready, briefCfg, toolRing, data.expenses?.txns, data.medicines, data.occasions, data.documents, data.investments?.sips, data.steps?.daily]);

  // The Sunday-evening digest of the week ahead: re-booked when its setting or the medicines change.
  const digestCfg = data.settings?.weeklyDigest;
  useEffect(() => {
    if (!ready) return undefined;
    const book = () => syncWeeklyDigest(briefData.current, toolRing || 'default').catch(quiet('App'));
    startup.schedule('digest', book, 5000);
    // The digest now looks back over the week, so it is booked again when the app is left (with the week's latest steps,
    // spending and to-dos) as well as when it opens.
    const sub = AppState.addEventListener('change', () => { book(); });
    return () => { startup.cancel('digest'); sub.remove(); };
  }, [ready, digestCfg, toolRing, data.medicines, data.steps?.daily, data.expenses?.txns]);

  // The ringing options and the Alarms-screen ring sound are handed to the phone from here (the app is always up), so a change
  // made on the Alarms screen, a restored backup or a fresh start all reach the alarm that rings the next morning.
  const ringOpts = ringOptionsOf(data.alarms);
  const ringOptsKey = JSON.stringify(ringOpts);
  const clockSound = data.settings?.ringtones?.attendance === 'silent' ? 'default' : data.settings?.ringtones?.attendance || 'default';
  useEffect(() => { if (ready) setAlarmOptions(ringOpts).catch(quiet('App')); }, [ready, ringOptsKey]);     // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ready) setAlarmSound(clockSound).catch(quiet('App')); }, [ready, clockSound]);
  // An "Update downloaded" notice left over from before the app was replaced by the update itself.
  useEffect(() => startup.schedule('clearUpdateProgress', () => clearUpdateProgress().catch(quiet('App')), 4000), []);

  // Milk, water can...: the morning reminders are re-booked when the deliveries change, and the answers pressed on the
  // notifications (even with the app closed) are taken into the data whenever the app opens or comes to the front.
  const deliveryData = data.deliveries;
  const deliveryLatest = useRef({ data: deliveryData, ring: 'default' });
  deliveryLatest.current = { data: deliveryData, ring: data.settings?.ringtones?.attendance || 'default' };
  const takeDeliveryNow = () => takeDeliveryAnswers().then((list) => {
    if (list.length) update((db) => ({ ...db, deliveries: applyAnswers(db.deliveries, list) }));
  }).catch(quiet('App'));
  useEffect(() => {
    if (!ready) return undefined;
    const book = () => syncDeliveryReminders(deliveryLatest.current.data, deliveryLatest.current.ring).catch(quiet('App'));
    startup.schedule('deliveryTake', takeDeliveryNow, 1200);
    const off = bookOnStartAndFront(startup, AppState, 'delivery', book, 2000);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') startup.schedule('deliveryTake', takeDeliveryNow, 300); });
    return () => { startup.cancel('deliveryTake'); off(); sub.remove(); };
  }, [ready, deliveryData]);   // eslint-disable-line react-hooks/exhaustive-deps

  // The daily "review today's expenses" alert: re-booked a moment after transactions change (so
  // today's says what was spent so far), when its setting changes, and on return to the app.
  const txnsForReview = data.expenses?.txns;
  const reviewCfg = data.settings?.expenseReview;
  const reviewRing = data.settings?.ringtones?.attendance;
  useEffect(() => {
    if (!ready) return undefined;
    const book = () => syncExpenseReview(txnsForReview || [], reviewCfg, reviewRing || 'default').catch(quiet('App'));
    return bookOnStartAndFront(startup, AppState, 'review', book, 3000);
  }, [ready, txnsForReview, reviewCfg, reviewRing]);

  useEffect(() => {
    const onResponse = (res) => {
      const payload = res?.notification?.request?.content?.data || {};
      if (payload.kind === 'water-reminder' && /^ADD\d+$/.test(res.actionIdentifier || '')) {
        // "+250 / +500 ml" pressed with the app open: queued (the same tap is counted once) and added to the log at once.
        answerWaterButton(res.actionIdentifier, res.notification?.request?.identifier, new Date()).then(takeWaterQueue).catch(quiet('App'));
        return;
      }
      if (payload.kind === DELIVERY_KIND) {
        // A Milk & Water button (✓ received / the other amount / Skip) is answered here; the body opens Deliveries on that day (below).
        const qty = answerFromAction(res.actionIdentifier, payload);
        if (qty != null) {
          if (res.notification.request.identifier) Notifications.dismissNotificationAsync(res.notification.request.identifier).catch(quiet('App'));
          recordDeliveryAnswer({ itemId: payload.itemId, key: payload.key, qty }).then(takeDeliveryNow).catch(quiet('App'));
          return;
        }
      }
      // Every tool's reminder opens its screen, on the item it is about ({ openId, at }: src/notifyRoute.js).
      const route = routeForNotification(payload);
      if (route) {
        const go = () => navRef.isReady() && navRef.navigate(route.screen, route.params);
        if (navRef.isReady()) go(); else setTimeout(go, 1500);   // a tap that launched the app: wait for the navigator
        return;
      }
    };
    // The tap that launched the app: only a plain open, only if fresh (the
    // OS can hand back an old one), and never a Done / Snooze - those were
    // already applied by the background handler when they were tapped.
    Notifications.getLastNotificationResponseAsync().then((res) => {
      const fresh = res && Date.now() - Number(res.notification?.date || 0) < 2 * 60 * 1000;
      const dp = res?.notification?.request?.content?.data || {};
      const deliveryAnswer = fresh && dp.kind === DELIVERY_KIND && answerFromAction(res.actionIdentifier, dp) != null;   // a Milk & Water button opens the app on purpose, so it is answered here
      if (fresh && res.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) onResponse(res);
      else if (deliveryAnswer) onResponse(res);
      Notifications.clearLastNotificationResponseAsync().catch(quiet('App'));
    }).catch(quiet('App'));
    const sub = addResponseListener(onResponse);
    return () => sub.remove();
  }, []);

  // Home-screen widgets: redraw when what they show changes (debounced).
  useEffect(() => {
    if (!ready) return undefined;
    startup.schedule('widgets', () => refreshWidgets().catch(quiet('App')), 1500);      // debounced, and in its turn: drawing the widgets is JS work
    return () => startup.cancel('widgets');
  }, [ready, data.expenses?.txns, data.expenses?.budgets, data.steps?.daily, data.steps?.goal, data.water, data.occasions, data.alarms, data.medicines, data.habits, data.screenTime, data.documents, data.loans]);

  // An update that changed how widgets are drawn (the Glass look came by the quick update): redraw them all once now.
  useEffect(() => { if (!ready) return undefined; startup.schedule('widgetsAfterUpdate', () => refreshWidgetsAfterUpdate().catch(quiet('App')), 6000); return () => startup.cancel('widgetsAfterUpdate'); }, [ready]);

  // Steps keep accruing with the app closed, so the snapshot task is armed at
  // launch rather than waiting for the Steps screen to be opened.
  useEffect(() => { if (!ready) return undefined; startup.schedule('stepSnapshots', () => registerStepSnapshots().catch(quiet('App')), 2200); return () => startup.cancel('stepSnapshots'); }, [ready]);

  const checkinData = useRef(data);   // the latest data for the health check-in's timer
  checkinData.current = data;
  // Bank counted steps into the store at launch, on return to the front and
  // every minute - not only while the Steps screen is open, which left Home
  // and the widget on "0 steps today" until that screen was visited.
  useEffect(() => {
    if (!ready) return undefined;
    const sync = () => {
      collectSteps().then((q) => { if (q.length) update((db) => bankSteps(db, q)); }).catch(quiet('App'));
      // The 2-hourly health check-in is looked at every minute too (a water-only one needs no new steps); a slot is announced once.
      runHealthCheckin({ live: checkinData.current }).catch(quiet('App'));
    };
    // Only while the app is in front: nothing ticks in the background (the snapshot task banks the steps then), and coming back banks at once.
    let i = null;
    const stop = () => { if (i) { clearInterval(i); i = null; } };
    const go = () => { if (!i) i = setInterval(sync, 60000); };
    startup.schedule('stepBank', sync, 1000);
    if (AppState.currentState === 'active') go();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') { startup.schedule('stepBank', sync, 200); go(); } else stop();
    });
    return () => { startup.cancel('stepBank'); stop(); sub.remove(); };
  }, [ready, update]);

  // Step milestones: a notification at every 1,000 steps today and when the goal is reached (the background check does the same with the app closed).
  const stepsToday = data.steps?.daily?.[todayKey()] || 0;
  const stepGoalNow = Number(data.steps?.goal) || 0;
  useEffect(() => {
    if (!ready || data.settings?.stepAlerts === false || !stepsToday) return;
    announceSteps({ total: stepsToday, goal: stepGoalNow, ringtone: data.settings?.ringtones?.attendance || 'default' }).catch(quiet('App'));
  }, [ready, stepsToday, stepGoalNow, data.settings?.stepAlerts]);   // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * If the service was running before, make sure it is running now. Android
   * kills services on some OEM builds; re-asserting on every launch is the
   * cheapest way to recover without pestering the user.
   */
  useEffect(() => {
    if (!ready || !trackerAvailable()) return undefined;
    return startup.schedule('tracker', async () => {
      const running = await isTracking();
      // Count my steps is on by default: the first start asks for the step permissions once (never again after a "no"), then runs.
      if (shouldAskSteps({ countSteps: stepsOn(data.settings), asked: data.settings?.stepsAsked === true, running })) {
        update({ settings: { stepsAsked: true } });
        const got = await requestTrackingPermissions({ steps: true }).catch(() => null);
        if (got?.notifications) await startTracking();
        return;
      }
      if (running || stepsOn(data.settings) || (data.settings?.smsCapture === true && (await smsReaderAvailableNow()))) {
        await startTracking();
      }
    }, 2600);
  }, [ready]);

  // Bank-SMS capture (the downloaded app only, and only once the person switched it on): the new bank messages are read when the app
  // opens and each time it comes back to the front, and added as entries to check.
  const smsCaptureOn = data.settings?.smsCapture === true;
  useEffect(() => {
    if (!ready || !smsCaptureOn) return undefined;
    let alive = true;
    const run = async () => {
      if (!alive || !(await smsReaderAvailableNow())) return;
      await captureNow(update, 24 * 60 * 60).catch(quiet('App'));
    };
    const timer = setTimeout(run, 5000);
    // Straight away: while the app is open a new bank message is picked up within a few seconds (what the service saw, no inbox scan).
    const quick = async () => { if (alive && AppState.currentState === 'active' && (await smsReaderAvailableNow())) await captureNow(update, 0).catch(quiet('App')); };
    const poll = setInterval(quick, SMS_POLL_MS);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') run(); });
    return () => { alive = false; clearTimeout(timer); clearInterval(poll); sub.remove(); };
  }, [ready, smsCaptureOn]); // eslint-disable-line react-hooks/exhaustive-deps

  // The usual tools' code is loaded one at a time in quiet moments after start, so opening one does not wait on it.
  useEffect(() => {
    if (!ready) return undefined;
    const stops = WARM.map((name, i) => startup.schedule(`warm:${name}`, () => { try { SCREEN_LOADERS[name](); } catch (e) { quiet('App')(e); } }, 8000 + i * 700));
    return () => stops.forEach((f) => f());
  }, [ready]);

  // Hide the native splash only once real, themed content is ready to paint
  // in its place - not the instant the JS bundle starts running.
  // The navigator's onReady (first screen painted) normally hides it; the timer is a fallback.
  useEffect(() => {
    if (!ready) return undefined;
    const i = setTimeout(hideSplashOnce, 700);
    return () => clearTimeout(i);
  }, [ready]);

  // The removed app lock's PIN is deleted from the phone's secure storage (src/lockCleanup.js).
  useEffect(() => { if (ready) forgetAppLock().catch(quiet('App')); }, [ready]);

  // The native window behind the app is the theme's background, so nothing grey can ever show through
  // (during the splash hand-off, a screen transition or the keyboard opening).
  useEffect(() => { SystemUI.setBackgroundColorAsync(t.bg).catch(quiet('App')); }, [t.bg]);

  /**
   * The exact-alarm permission is what decides whether a scheduled alert
   * (a task reminder, a medicine or water reminder) fires on time once
   * the app is closed. Without it Android quietly downgrades every schedule
   * to "inexact" and Doze is free to delay or drop it, so this is checked
   * once per launch, on whichever screen you land on.
   */
  useEffect(() => {
    if (!ready || Platform.OS !== 'android' || !data.profile?.displayName) return;
    (async () => {
      if ((await isExactAlarmAllowed()) === false && shouldWarnExactAlarmOnce()) {
        alertTr(
          'Reminders may arrive late',
          'Android is currently blocking exact alarms for this app, so alerts can be delayed or silently skipped after the first one. Turning this on once fixes it for every reminder in the app - it does not depend on keeping the app open.',
          [{ text: 'Not now' }, { text: 'Fix it', onPress: () => requestExactAlarmPermission() }],
        );
      }
    })();
  }, [ready, data.profile?.displayName]);

  // Only while the data is being read: no fixed wait, the app opens as soon as it is ready.
  if (!ready) {
    return <WelcomeScreen onShown={hideSplashOnce} />;
  }

  const alarmsOn = (data.alarms?.items || []).some((a) => a.enabled);
  return (
    <Shell t={t} named={data.profile?.displayName} lang={data.settings?.language || 'en'} alarmsOn={alarmsOn} pending={pendingRoute} />
  );
}

export default function App() {
  if (!bootChecked) { bootChecked = true; checkLastBoot(); }     // a start that froze before the first screen is noted in Recent problems
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: SPLASH.bg }}>
      <SafeAreaProvider>
        {/* Outside the providers, so a crash inside one is still caught. */}
        <ErrorBoundary>
          <StoreProvider>
            <ThemeProvider>
              <Root />
            </ThemeProvider>
          </StoreProvider>
        </ErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
