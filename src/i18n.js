/**
 * The app in Telugu or Hindi. The app's own words - screen titles, home tiles, tabs, buttons, headings, settings
 * rows and the reminders it sends - are looked up here by their English text; anything not listed stays in
 * English, and what you type (names, notes, categories) is always shown as you typed it.
 *
 * The shared components in ui.js (Btn, H2, Group, Item, Sheet, tabs...) translate their text, so most screens
 * need no change. `setLanguage` is called by App.js from Settings > Appearance > Language.
 */

import { EXTRA_ROWS, PATTERNS } from './i18nExtra';
import { NEW_ROWS } from './i18nNew';
import { KIT_ROWS } from './i18nKit';
import { GROUP_WORK_ROWS } from './i18nGroupWork';
import { MONEY_ROWS } from './i18nGroupMoney';
import { GROUP_HEALTH_ROWS } from './i18nGroupHealth';
import { GROUP_TOOLS_ROWS } from './i18nGroupTools';
import { GROUP_CARDS_ROWS } from './i18nGroupCards';
import { GROUP_EXPENSES_ROWS } from './i18nGroupExpenses';

export const LANGUAGES = [
  { key: 'en', label: 'English' },
  { key: 'te', label: 'తెలుగు (Telugu)' },
  { key: 'hi', label: 'हिन्दी (Hindi)' },
];

// [English, Telugu, Hindi]
const ROWS = [
  // Home and groups
  ['Work', 'పని', 'काम'],
  ['Money', 'డబ్బు', 'पैसा'],
  ['Health', 'ఆరోగ్యం', 'स्वास्थ्य'],
  ['Tools', 'సాధనాలు', 'टूल्स'],
  ['Search everything', 'అన్నీ వెతకండి', 'सब कुछ खोजें'],
  // Tools (titles and tiles)
  ['To-Do & Reminders', 'చేయాల్సినవి & రిమైండర్లు', 'टू-डू और रिमाइंडर'],
  ['To-do', 'చేయాల్సినది', 'टू-डू'],
  ['Note Pad', 'నోట్ ప్యాడ్', 'नोट पैड'],
  ['Note', 'నోట్', 'नोट'],
  ['Scanner', 'స్కానర్', 'स्कैनर'],
  ['Attendance', 'హాజరు', 'हाज़िरी'],
  ['Daily Expenses', 'రోజువారీ ఖర్చులు', 'रोज़ के खर्च'],
  ['Add transaction', 'లావాదేవీ చేర్చండి', 'लेन-देन जोड़ें'],
  ['Investments', 'పెట్టుబడులు', 'निवेश'],
  ['EPFO Passbook', 'EPFO పాస్‌బుక్', 'EPFO पासबुक'],
  ['EPFO passbook', 'EPFO పాస్‌బుక్', 'EPFO पासबुक'],
  ['Insurance', 'బీమా', 'बीमा'],
  ['Health Dashboard', 'ఆరోగ్య డాష్‌బోర్డ్', 'स्वास्थ्य डैशबोर्ड'],
  ['Steps', 'అడుగులు', 'कदम'],
  ['Water', 'నీరు', 'पानी'],
  ['Health Records', 'ఆరోగ్య రికార్డులు', 'स्वास्थ्य रिकॉर्ड'],
  ['Health Measures', 'ఆరోగ్య కొలతలు', 'स्वास्थ्य माप'],
  ['Habit Tracker', 'అలవాట్ల ట్రాకర్', 'आदत ट्रैकर'],
  ['Medicines', 'మందులు', 'दवाइयाँ'],
  ['Birthdays & Anniversaries', 'పుట్టినరోజులు & వార్షికోత్సవాలు', 'जन्मदिन और सालगिरह'],
  ['Documents', 'పత్రాలు', 'दस्तावेज़'],
  ['Vehicles', 'వాహనాలు', 'वाहन'],
  ['Bills', 'బిల్లులు', 'बिल'],
  ['Due dates, reminders, subscriptions', 'గడువు తేదీలు, రిమైండర్లు, సభ్యత్వాలు', 'देय तिथियाँ, रिमाइंडर, सब्सक्रिप्शन'],
  ['Permissions', 'అనుమతులు', 'अनुमतियाँ'],
  ['Calculator', 'కాలిక్యులేటర్', 'कैलकुलेटर'],
  ['Alarm Clock', 'అలారం గడియారం', 'अलार्म घड़ी'],
  ['Wake-up alarms, repeat days, snooze', 'మేల్కొలుపు అలారాలు, పునరావృతం, స్నూజ్', 'जगाने वाले अलार्म, दोहराव, स्नूज़'],
  ['＋ Add alarm', '＋ అలారం చేర్చండి', '＋ अलार्म जोड़ें'],
  ['Password Manager', 'పాస్‌వర్డ్ మేనేజర్', 'पासवर्ड मैनेजर'],
  ['Settings', 'సెట్టింగ్‌లు', 'सेटिंग्स'],
  ['Search', 'వెతకండి', 'खोजें'],
  // Tile hints
  ['Tasks with reminders', 'రిమైండర్లతో పనులు', 'रिमाइंडर के साथ काम'],
  ['Notes, key points, learning', 'నోట్స్, ముఖ్యాంశాలు, నేర్చుకున్నవి', 'नोट्स, मुख्य बातें, सीख'],
  ['Pictures to PDF', 'ఫోటోలు నుండి PDF', 'फ़ोटो से PDF'],
  ['Office hours', 'ఆఫీసు గంటలు', 'ऑफ़िस के घंटे'],
  ['Money in / out', 'వచ్చిన / పోయిన డబ్బు', 'आया / गया पैसा'],
  ['Portfolio log', 'పోర్ట్‌ఫోలియో లాగ్', 'पोर्टफ़ोलियो लॉग'],
  ['PF ledger', 'PF లెడ్జర్', 'PF लेजर'],
  ['Policies, renewals, best cover', 'పాలసీలు, రెన్యూవల్స్, మంచి కవర్', 'पॉलिसी, नवीनीकरण, सही कवर'],
  ['Weekly trends, weight, BP, sleep', 'వారపు ధోరణులు, బరువు, BP, నిద్ర', 'साप्ताहिक रुझान, वज़न, BP, नींद'],
  ['Daily activity', 'రోజువారీ కదలిక', 'रोज़ की गतिविधि'],
  ['Hydration & reminders', 'నీరు తాగడం & రిమైండర్లు', 'पानी पीना और रिमाइंडर'],
  ['Patient-wise records', 'వ్యక్తి వారీగా రికార్డులు', 'व्यक्ति-वार रिकॉर्ड'],
  ['Vitals vs age-based ranges', 'వయసు ప్రకారం కొలతలు', 'उम्र के हिसाब से जाँच'],
  ['Quit or build habits, place alerts', 'అలవాట్లు మానండి లేదా పెంచుకోండి', 'आदतें छोड़ें या बनाएँ'],
  ['Dose reminders, stock, refills', 'మోతాదు రిమైండర్లు, స్టాక్', 'खुराक रिमाइंडर, स्टॉक'],
  ['Reminders and one-tap wishes', 'రిమైండర్లు, ఒక్క ట్యాప్‌తో శుభాకాంక్షలు', 'रिमाइंडर और एक टैप में बधाई'],
  ['Passport, licence, PUC expiry', 'పాస్‌పోర్ట్, లైసెన్స్, PUC గడువు', 'पासपोर्ट, लाइसेंस, PUC की समाप्ति'],
  ['Fuel, mileage, service due', 'ఇంధనం, మైలేజ్, సర్వీస్', 'ईंधन, माइलेज, सर्विस'],
  ['With history', 'చరిత్రతో', 'इतिहास के साथ'],
  ['Portal logins, locked', 'లాగిన్లు, లాక్ చేయబడ్డాయి', 'लॉगिन, लॉक किए हुए'],
  ['Themes & backup', 'థీమ్‌లు & బ్యాకప్', 'थीम और बैकअप'],
  // Tabs
  ['Today', 'ఈరోజు', 'आज'],
  ['Analytics', 'విశ్లేషణ', 'विश्लेषण'],
  ['Setup', 'సెటప్', 'सेटअप'],
  ['Overview', 'సారాంశం', 'सारांश'],
  ['Transactions', 'లావాదేవీలు', 'लेन-देन'],
  ['Insights', 'విశ్లేషణలు', 'जानकारी'],
  ['Filters', 'ఫిల్టర్లు', 'फ़िल्टर'],
  ['Dashboard', 'డాష్‌బోర్డ్', 'डैशबोर्ड'],
  ['History', 'చరిత్ర', 'इतिहास'],
  ['Plans', 'ప్లాన్లు', 'योजनाएँ'],
  ['Gains', 'లాభాలు', 'मुनाफ़ा'],
  ['Ledger', 'లెడ్జర్', 'लेजर'],
  ['Readings', 'రీడింగ్‌లు', 'रीडिंग'],
  ['Guide', 'గైడ్', 'गाइड'],
  ['Lab reports', 'ల్యాబ్ రిపోర్టులు', 'लैब रिपोर्ट'],
  ['Goal & alerts', 'లక్ష్యం & హెచ్చరికలు', 'लक्ष्य और अलर्ट'],
  // Buttons and common words
  ['Save', 'సేవ్', 'सेव करें'],
  ['✓ Save', '✓ సేవ్', '✓ सेव करें'],
  ['Cancel', 'రద్దు', 'रद्द करें'],
  ['Delete', 'తొలగించు', 'हटाएँ'],
  ['🗑️ Delete', '🗑️ తొలగించు', '🗑️ हटाएँ'],
  ['Edit', 'మార్చు', 'बदलें'],
  ['Done', 'పూర్తి', 'हो गया'],
  ['Add', 'చేర్చు', 'जोड़ें'],
  ['Share', 'షేర్', 'शेयर करें'],
  ['Remove', 'తీసివేయి', 'हटाएँ'],
  ['Copy', 'కాపీ', 'कॉपी करें'],
  ['Close', 'మూసివేయి', 'बंद करें'],
  ['Open', 'తెరువు', 'खोलें'],
  ['Next', 'తర్వాత', 'आगे'],
  ['Back', 'వెనుకకు', 'पीछे'],
  ['Yes', 'అవును', 'हाँ'],
  ['No', 'కాదు', 'नहीं'],
  ['OK', 'సరే', 'ठीक है'],
  ['Data', 'డేటా', 'डेटा'],
  ['Goal', 'లక్ష్యం', 'लक्ष्य'],
  ['Name', 'పేరు', 'नाम'],
  ['Note', 'నోట్', 'नोट'],
  ['Amount', 'మొత్తం', 'राशि'],
  ['Date', 'తేదీ', 'तारीख़'],
  ['Category', 'వర్గం', 'श्रेणी'],
  ['Tags', 'ట్యాగ్‌లు', 'टैग'],
  ['Total', 'మొత్తం', 'कुल'],
  ['Average', 'సగటు', 'औसत'],
  ['Best', 'ఉత్తమం', 'सबसे अच्छा'],
  ['Export month as CSV', 'నెలను CSV గా', 'महीना CSV में'],
  ['Import CSV', 'CSV దిగుమతి', 'CSV इम्पोर्ट'],
  // Settings
  ['Security', 'భద్రత', 'सुरक्षा'],
  ['Appearance', 'రూపం', 'रूप'],
  ['Look & language', 'రూపం & భాష', 'रूप और भाषा'],
  ['Notifications & reminders', 'నోటిఫికేషన్లు & రిమైండర్లు', 'सूचनाएँ और रिमाइंडर'],
  ['Backup & restore', 'బ్యాకప్ & రీస్టోర్', 'बैकअप और रीस्टोर'],
  ['Help & about', 'సహాయం & వివరాలు', 'सहायता और जानकारी'],
  ['You', 'మీరు', 'आप'],
  ['Alerts & phone', 'హెచ్చరికలు & ఫోన్', 'अलर्ट और फ़ोन'],
  ['Work', 'పని', 'काम'],
  ['Your data', 'మీ డేటా', 'आपका डेटा'],
  ['App', 'యాప్', 'ऐप'],
  ['Automatic backup', 'ఆటోమేటిక్ బ్యాకప్', 'अपने आप बैकअप'],
  ['Language', 'భాష', 'भाषा'],
  ['Theme', 'థీమ్', 'थीम'],
  ['Text size', 'అక్షరాల పరిమాణం', 'अक्षर का आकार'],
  ['App lock', 'యాప్ లాక్', 'ऐप लॉक'],
  ['Change PIN', 'PIN మార్చండి', 'PIN बदलें'],
  ['Notifications', 'నోటిఫికేషన్లు', 'सूचनाएँ'],
  ['Morning brief', 'ఉదయపు సారాంశం', 'सुबह का सार'],
  ['Brief at', 'సమయం', 'समय'],
  ['Evening summary (9 pm)', 'సాయంత్రం సారాంశం (రాత్రి 9)', 'शाम का सार (रात 9 बजे)'],
  ['Restore from Google Drive', 'Google Drive నుండి పునరుద్ధరించండి', 'Google Drive से वापस लाएँ'],
  ['Restore from a backup file', 'బ్యాకప్ ఫైల్ నుండి పునరుద్ధరించండి', 'बैकअप फ़ाइल से वापस लाएँ'],
  ['Backups on Google Drive', 'Google Drive లో బ్యాకప్‌లు', 'Google Drive पर बैकअप'],
  ['Date of birth', 'పుట్టిన తేదీ', 'जन्म तिथि'],
  ['Gender', 'లింగం', 'लिंग'],
  ['Blood group', 'రక్త వర్గం', 'ब्लड ग्रुप'],
  ['Mobile', 'మొబైల్', 'मोबाइल'],
  ['Email', 'ఈమెయిల్', 'ईमेल'],
  ['Emergency contact', 'అత్యవసర సంప్రదింపు', 'आपातकालीन संपर्क'],
  ['Height', 'ఎత్తు', 'लंबाई'],
  ['Weight', 'బరువు', 'वज़न'],
  ['Version', 'వెర్షన్', 'वर्ज़न'],
  ['Share this app', 'ఈ యాప్‌ను షేర్ చేయండి', 'यह ऐप शेयर करें'],
  ['Home-screen widgets', 'హోమ్ స్క్రీన్ విడ్జెట్‌లు', 'होम-स्क्रीन विजेट'],
  ['Google Drive', 'Google Drive', 'Google Drive'],
  ['Back up automatically', 'ఆటోమేటిక్‌గా బ్యాకప్', 'अपने आप बैकअप लें'],
  // Attendance leave
  ['Holidays', 'సెలవు దినాలు', 'छुट्टी के दिन'],
  ['Shift', 'షిఫ్ట్', 'शिफ़्ट'],
  ['Working days', 'పని దినాలు', 'कार्य दिवस'],
  ['Present', 'హాజరు', 'उपस्थित'],
  ['On leave', 'సెలవులో', 'छुट्टी पर'],
  ['Avg per day', 'రోజుకు సగటు', 'प्रति दिन औसत'],
  ['Recent logs', 'ఇటీవలి లాగ్‌లు', 'हाल के लॉग'],
  // Health dashboard
  ['Open Health Measures', 'ఆరోగ్య కొలతలు తెరవండి', 'स्वास्थ्य माप खोलें'],
  ['Average a day', 'రోజుకు సగటు', 'प्रति दिन औसत'],
  ['Days at goal', 'లక్ష్యం చేరిన రోజులు', 'लक्ष्य वाले दिन'],
  // Notifications
  ['Good morning ☀️', 'శుభోదయం ☀️', 'सुप्रभात ☀️'],
  ['Nothing due today. Have a good day!', 'ఈరోజు ఏమీ లేవు. మంచి రోజు గడపండి!', 'आज कुछ बाकी नहीं। दिन शुभ हो!'],
];

const DICT = { te: new Map(), hi: new Map() };
for (const [en, te, hi] of ROWS) { DICT.te.set(en, te); DICT.hi.set(en, hi); }
// The newer screens and the reminders with names in them (i18nExtra.js). A row listed above wins over one listed there.
for (const [en, te, hi] of EXTRA_ROWS) { if (!DICT.te.has(en)) { DICT.te.set(en, te); DICT.hi.set(en, hi); } }
for (const [en, te, hi] of NEW_ROWS) { if (!DICT.te.has(en)) { DICT.te.set(en, te); DICT.hi.set(en, hi); } }
for (const [en, te, hi] of KIT_ROWS) { if (!DICT.te.has(en)) { DICT.te.set(en, te); DICT.hi.set(en, hi); } }
for (const rows of [GROUP_WORK_ROWS, MONEY_ROWS, GROUP_HEALTH_ROWS, GROUP_TOOLS_ROWS, GROUP_EXPENSES_ROWS, GROUP_CARDS_ROWS]) for (const [en, te, hi] of rows) { if (!DICT.te.has(en)) { DICT.te.set(en, te); DICT.hi.set(en, hi); } }

let current = 'en';

/** Sets the language the app's words are shown in ('en', 'te' or 'hi'). */
export function setLanguage(lang) { current = DICT[lang] ? lang : 'en'; }
export const language = () => current;

/** The app's English text in `lang` (or the current language); text it does not know comes back unchanged. */
export function translate(s, lang = current) {
  if (lang === 'en' || typeof s !== 'string' || !s) return s;
  const map = DICT[lang];
  if (!map) return s;
  const hit = map.get(s);
  if (hit) return hit;
  // "Good morning, Ravi ☀️" and similar: a known start followed by a name.
  for (const [re, te, hi] of PATTERNS) { const m = re.exec(s); if (m) return (lang === 'te' ? te : hi)(m); }
  if (s.startsWith('Good morning, ')) return `${(lang === 'te' ? 'శుభోదయం' : 'सुप्रभात')}, ${s.slice(14)}`;
  return s;
}
export const tr = (s) => translate(s);

/**
 * A sentence with names or numbers in it: the English template (with {name} places) is translated as a whole, so
 * Telugu and Hindi can put the words in their own order, then each {name} is filled from `values`. A place with no
 * value is left as it is. trf('Delete "{name}"?', { name: 'Rent' })
 */
export function trf(template, values = {}, lang = current) {
  const text = translate(template, lang);
  return typeof text === 'string' ? text.replace(/\{(\w+)\}/g, (all, k) => (values[k] === undefined || values[k] === null ? all : String(values[k]))) : text;
}

/** Children of a Text-like component: plain strings are translated, anything else is left alone. */
export const trChildren = (children) => (typeof children === 'string' ? translate(children) : children);

