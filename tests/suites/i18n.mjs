import { translate, setLanguage, tr, trChildren, LANGUAGES } from '../../src/i18n.js';
import { SECTIONS } from '../../src/dashboardLayout.js';

export async function run({ ck, section }) {
  section('Language: Telugu and Hindi');
  ck('three languages', LANGUAGES.map((l) => l.key).join() === 'en,te,hi');
  ck('English is unchanged', translate('Settings', 'en') === 'Settings');
  ck('Telugu', translate('Settings', 'te') === 'సెట్టింగ్‌లు');
  ck('Hindi', translate('Daily Expenses', 'hi') === 'रोज़ के खर्च');
  ck('what you typed stays as typed', translate('Swiggy dinner', 'te') === 'Swiggy dinner');
  ck('non-strings pass through', translate(null, 'te') === null && translate(5, 'hi') === 5);
  ck('every home tile, hint and group has Telugu and Hindi', SECTIONS.every((s) => translate(s.title, 'te') !== s.title && translate(s.title, 'hi') !== s.title
    && s.items.every((i) => translate(i.label, 'te') !== i.label && translate(i.hint, 'te') !== i.hint && translate(i.label, 'hi') !== i.label && translate(i.hint, 'hi') !== i.hint)),
    SECTIONS.flatMap((s) => s.items).filter((i) => translate(i.label, 'te') === i.label || translate(i.hint, 'te') === i.hint || translate(i.hint, 'hi') === i.hint).map((i) => i.key).join());
  setLanguage('te');
  ck('current language is used by tr', tr('Save') === 'సేవ్' && trChildren('Cancel') === 'రద్దు');
  ck('element children are left alone', typeof trChildren({ a: 1 }) === 'object');
  setLanguage('xx');
  ck('an unknown language falls back to English', tr('Save') === 'Save');
  setLanguage('en');
}
