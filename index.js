import { registerRootComponent } from 'expo';
import { registerWidgetTaskHandler, registerWidgetConfigurationScreen } from 'react-native-android-widget';
import App from './App';
import { widgetTaskHandler } from './src/widgets';
import { WidgetConfigScreen } from './src/WidgetConfigScreen';
import { installErrorLog, quiet } from './src/errorLog';
import { settleWidgetStyles } from './src/widgetStyleStore';

// Uncaught errors and unhandled promise rejections are kept for Settings > Recent problems.
installErrorLog();
// Widget looks are decided first thing, before the app saves anything: a new install gets Glass, an existing one keeps
// the look it had (src/widgetStyles.js settleStyles).
settleWidgetStyles().catch(quiet('index'));
registerRootComponent(App);
// Home-screen widgets are drawn by this handler, also with the app closed.
registerWidgetTaskHandler(widgetTaskHandler);
// Long-press a widget > its settings: pick one of the looks (needs the installed app, not an update alone).
registerWidgetConfigurationScreen(WidgetConfigScreen);
