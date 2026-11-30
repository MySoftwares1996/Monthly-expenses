import fs from 'node:fs';
import { stripCardLinks, OLD_PUBLIC_KEY, cleanupOldCardParts } from '../../src/cardsCleanup.js';
import { RELEASES } from '../../src/releaseNotes.js';
import { NEW_ROWS } from '../../src/i18nNew.js';
import { __reset as resetSecureStore, setItemAsync, getItemAsync } from '../stubs/expo-secure-store.mjs';

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const walk = (dir, out = []) => { for (const f of fs.readdirSync(new URL(`../../${dir}`, import.meta.url), { withFileTypes: true })) { const p = `${dir}/${f.name}`; if (f.isDirectory()) walk(p, out); else if (/\.js$/.test(f.name)) out.push(p); } return out; };

export async function run({ ck, section }) {
  section('Cards: only storage, no connection to any other tool');
  const files = [...walk('src'), 'App.js'];
  const CARD_MODULES = /from '(?:\.\.?\/)+(?:src\/)?(cardDue|cardUtilisation|cardBest|cardAutopay|cardFee|cardRewards|cardEmi|cardDisputes|cardRequests|cardStatementCheck|cardLost|cardExtras|cardReminders|CardRemindSection|CardDueUI|useCardDues|ExpensesAccountCards|Card[A-Za-z]+Sheet)'/;
  ck('no card feature module is left, and nothing imports one', !files.some((f) => CARD_MODULES.test(read(f))) && !fs.existsSync(new URL('../../src/cardReminders.js', import.meta.url)) && !fs.existsSync(new URL('../../src/cardDue.js', import.meta.url)));
  const importers = files.filter((f) => /from '(?:\.\.?\/)+(?:src\/)?(?:cards|cardsCore)'/.test(read(f)) && !/^src\/(cards|cardsCore|screens\/Cards|cardsCleanup)\.js$/.test(f));
  ck('only the Cards screen, the encrypted export file, the card face and the Wallet stack read the cards modules', importers.every((f) => ['src/vaultCrypto.js', 'src/cardParts.js', 'src/cardsFile.js', 'src/CardsWallet.js', 'src/cardsWalletCore.js'].includes(f)) , importers.join());
  ck('nothing outside Cards loads the cards (no public part, no search, no net worth, no expenses)', !files.some((f) => !/^src\/(cards|cardsCleanup)\.js$/.test(f) && /loadPublicCards|MPT_CARDS_PUBLIC/.test(read(f))));
  ck('Daily Expenses, Net worth, Search and Add transaction have no card concepts of the Cards tool', ['src/screens/Expenses.js', 'src/screens/AddTransaction.js', 'src/screens/NetWorth.js', 'src/screens/Search.js', 'src/searchAll.js', 'src/links.js', 'src/ExpensesHome.js', 'src/RemindersPage.js'].every((f) => !/cardId|cardLabel|cardAccounts|cardDues|loadCards|navigate\('Cards'|CARD_KIND|syncCard/.test(read(f))));
  ck('a tap on an old card notification goes nowhere special (no route to Cards)', !/'card-reminder'/.test(read('src/notifyRoute.js')));

  section('Cards: the clean-up of what older versions shared');
  const db = {
    settings: { cardHideInNotes: true, other: 1 },
    expenses: {
      cardAccounts: { c1: 'acct_card_c1' },
      accounts: [{ id: 'bank', name: 'HDFC', kind: 'bank' }, { id: 'acct_card_c1', name: 'HDFC ••4821', kind: 'credit card', card: 'c1', auto: true }, { id: 'acct_card_c2', name: 'HDFC ••9911 (add-on)', kind: 'credit card', card: 'c2', aliasOf: 'acct_card_c1' }],
      txns: [
        { id: 'a', type: 'spend', amount: 5, account: 'acct_card_c1', cardId: 'c1', cardLabel: 'HDFC ••4821' },
        { id: 'b', type: 'spend', amount: 6, account: 'acct_card_c2' },
        { id: 'p', type: 'transfer', amount: 100, account: 'bank', toAccount: 'acct_card_c1', source: 'card', note: 'Card payment from Cards' },
        { id: 'k', type: 'spend', amount: 7, account: 'bank' },
      ],
    },
  };
  const out = stripCardLinks(db);
  const ex = out.expenses;
  ck('no card id, label, link map or card setting is left', !('cardAccounts' in ex) && ex.txns.every((x) => !('cardId' in x) && !('cardLabel' in x)) && !('cardHideInNotes' in out.settings) && out.settings.other === 1);
  ck('card payments made by the old tool stay as ordinary transfers (no marker); nothing is deleted', ex.txns.length === 4 && ex.txns.find((x) => x.id === 'p').type === 'transfer' && !('source' in ex.txns.find((x) => x.id === 'p')) && ex.txns.find((x) => x.id === 'p').amount === 100);
  ck('a card account stays as an ordinary account with its name and history', ex.accounts.some((a) => a.id === 'acct_card_c1' && a.name === 'HDFC ••4821' && !('card' in a)) && ex.txns.find((x) => x.id === 'a').account === 'acct_card_c1');
  ck('an add-on stand-in account is removed and its entries move to the main account', !ex.accounts.some((a) => a.id === 'acct_card_c2') && ex.txns.find((x) => x.id === 'b').account === 'acct_card_c1');
  ck('running it again changes nothing', stripCardLinks(out) === out && stripCardLinks({ expenses: { accounts: [], txns: [] } }).expenses.txns.length === 0);

  resetSecureStore();
  await setItemAsync(OLD_PUBLIC_KEY, '[{"id":"c1","bank":"HDFC","last4":"4821"}]');
  await cleanupOldCardParts();
  ck('the old shared copy of the cards (MPT_CARDS_PUBLIC) is deleted from the encrypted store', (await getItemAsync(OLD_PUBLIC_KEY)) === null);
  ck('the app runs the clean-up once at start', /cleanupOldCardParts/.test(read('App.js')) && /stripCardLinks/.test(read('App.js')));

  section('Cards: the release note says what was removed');
  const rel = RELEASES.find((r) => r.id === '2027-05-02-cards-storage-only');
  const rows = new Map(NEW_ROWS.map((r) => [r[0], r]));
  ck('a release note names the removed features, with Telugu and Hindi', !!rel && /reminders/.test(rel.items[0]) && [rel.title, ...rel.items].every((k) => rows.get(k)?.[1] && rows.get(k)?.[2]));
}
