import { readFileSync, readdirSync, statSync } from 'fs';
import { __alerts } from 'react-native';
import { setLanguage, translate } from '../../src/i18n.js';
import { alertTr } from '../../src/alertTr.js';

const src = (f) => readFileSync(f, 'utf8');
const walk = (d) => readdirSync(d).flatMap((f) => { const p = `${d}/${f}`; return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : []; });
const body = (code, start) => { const i = code.indexOf(start); return i < 0 ? '' : code.slice(i, code.indexOf('\n}\n', i)); };

export async function run({ ck, section }) {
  section('Telugu / Hindi sweep: alerts, P, Chips and the money, work and health screens');

  const ui = src('src/ui.js');
  ck('P translates plain-text children, like Small and H2', /trChildren\(children\)/.test(body(ui, 'export function P(')));
  const chips = body(ui, 'export function Chips(');
  ck('Chips shows each option in the app language but hands back the option itself', /\{tr\(String\(o\)\)\}/.test(chips) && /onPress=\{\(\) => toggle\(o\)\}/.test(chips) && /key=\{String\(o\)\}/.test(chips));
  ck('the Chips label is shown through Small, which translates it', /<Small style=\{\{ marginBottom: 6 \}\}>\{label\}<\/Small>/.test(chips));
  ck('the calculator Chips translate the text their callers give them', /\{trChildren\(text\(it\)\)\}/.test(body(src('src/InteractiveUI.js'), 'export function Chips(')));
  ck('a pill, a time tile and a picker placeholder are translated too', /\{tr\(label\)\}<\/Text>\s+<\/Wrap>/.test(ui) && /\{tr\(caption\)\}/.test(ui) && /tr\(allowAny \? anyLabel : placeholder\)/.test(ui));
  ck('unknown text (a name, an amount) comes back unchanged, so user data in chips is safe', translate('Ravi 2,500', 'te') === 'Ravi 2,500' && translate('Petrol', 'te') !== 'Petrol');

  __alerts.length = 0;
  setLanguage('te');
  alertTr('Delete this fill-up?', 'It was also saved to Daily Expenses.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete both', style: 'destructive' }, { text: 'Ravi' }]);
  alertTr('Could not save', new Error('x'));
  alertTr('Saved');
  setLanguage('hi');
  alertTr('Delete this fill-up?', 'Nothing logged that day.');
  setLanguage('en');
  alertTr('Delete this fill-up?', 'It was also saved to Daily Expenses.', [{ text: 'Cancel' }]);
  const [te, err, bare, hi, en] = __alerts;
  ck('alertTr translates the title, the message and each button', te.title === translate('Delete this fill-up?', 'te') && te.title !== 'Delete this fill-up?' && te.message === translate('It was also saved to Daily Expenses.', 'te') && te.buttons[0] === translate('Cancel', 'te') && te.buttons[1] === translate('Delete both', 'te'));
  ck('a button with a name on it, a non-text message and a missing message are passed through as they are', te.buttons[2] === 'Ravi' && err.message instanceof Error && bare.message === undefined && bare.buttons.length === 0);
  ck('alertTr follows the chosen language and leaves English alone', hi.title === translate('Delete this fill-up?', 'hi') && hi.message === translate('Nothing logged that day.', 'hi') && en.title === 'Delete this fill-up?' && en.buttons[0] === 'Cancel');

  const rawAlert = ['App.js', ...walk('src')].filter((f) => !f.endsWith('alertTr.js') && /\bAlert\.alert\(/.test(src(f)));
  ck('every dialog in the app goes through alertTr (Alert.alert is called only inside it)', rawAlert.length === 0, rawAlert.join(', '));
  const screens = ['Expenses', 'Investment', 'HealthRecords', 'Vehicles', 'Water', 'Steps'].map((n) => `src/screens/${n}.js`);
  ck('Expenses, Investment, Health Records, Vehicles, Water and Steps use alertTr and tr, and never Alert directly', screens.every((f) => !/\bAlert\b/.test(src(f)) && /\btr\(/.test(src(f))) && screens.filter((f) => f !== 'src/screens/Water.js').every((f) => /import \{ alertTr \} from '\.\.\/alertTr';/.test(src(f))));
  // A heading is translated where it is drawn: {tr('…')}, or the page header of the 1.0.0 look, which runs its title through tr().
  const heading = (f, w, alt = w) => src(f).includes(`{tr('${w}')}`) || (new RegExp(`<PageHeader[^>]*title="${alt}"`).test(src(f)) && /\{tr\(title\)\}/.test(src('src/ui.js')));
  ck('their headings and hints are translated', heading(screens[0], 'Daily Expenses') && /\{tr\('Current value'\)\}/.test(src(screens[1])) && /\{tr\('Family health'\)\}/.test(src(screens[2])) && /\{tr\('Fuel log'\)\}/.test(src(screens[3])) && /\{tr\('Add water'\)\}/.test(src(screens[4])) && heading(screens[5], 'Activity'));
  ck('counts in their messages are whole sentences with the number as a {place}, one for 1 and one for more', /trf\(n === 1 \? 'Delete \{n\} transaction\?' : 'Delete \{n\} transactions\?', \{ n \}\)/.test(src(screens[0])));
  ck('the new words have Telugu and Hindi', ['Delete this fill-up?', 'Prices refreshed', 'Family health', "Today's drinks", 'Today by hour'].every((w) => translate(w, 'te') !== w && translate(w, 'hi') !== w));
}
