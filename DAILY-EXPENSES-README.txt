DAILY EXPENSES - complete code from My Personal Tracker (same paths as the original app, so every import matches 100%)

Contents
- src/screens/Expenses.js, AddTransaction.js and every file they import (components, logic, store, theme, i18n, kit) - the full import closure, so nothing is missing.
- App.js, index.js, app.json, app.config.js, package.json, package-lock.json, babel/eas config: the app shell, for reference (it still lists the other tools; trim it for your app).
- modules/native-tools (Kotlin: bank-message reader, alarms, etc.), plugins/, assets/ (fonts, sounds), scripts/, vendor/.
- tests/: runner, loader, stubs and every test suite about expenses, messages, cards, budgets, backup, store and translations.

Start your own app
1. npm install
2. Keep the folder layout as it is. Remove tools you do not want from App.js (SCREEN_LOADERS, Stack.Screen, WARM).
3. Change name/slug/package in app.json and app.config.js so it is a different app from the original.
4. npm run check ; npm test
