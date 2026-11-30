import { parseFinancialSms, cleanMerchant, handleMerchant } from '../../src/sms.js';
import { repairBankPayees } from '../../src/smsPairing.js';
import { RELEASES } from '../../src/releaseNotes.js';
export async function run({ ck, section }) {
  section('A card message names the shop, not the bank');
  const MSG = 'INR 523.00 spent on YES BANK Card X6909 @UPI_BLINKIT 08-11-2026 06:16:26 pm. Avl Lmt INR 77,350.17. SMS BLKCC 6909 to 9840909000 if not you';
  const r = parseFinancialSms(MSG, 'AX-YESBNK-S', new Date(2026, 10, 8, 18, 19));
  ck('the Yes Bank card message: Blinkit, 523, a spend, card 6909, 8 Nov 2026 6:16 pm', !!r && r.party === 'Blinkit' && r.amount === 523 && r.type === 'spend' && r.accountLast4 === '6909' && r.mode === 'Credit Card'
    && new Date(r.at).getFullYear() === 2026 && new Date(r.at).getMonth() === 10 && new Date(r.at).getDate() === 8);
  ck('handles are cleaned: UPI_/PAYTM_/PYU* prefixes go, underscores become spaces, names are title-cased',
    cleanMerchant('UPI_BLINKIT') === 'Blinkit' && cleanMerchant('PAYTM_ZOMATO') === 'Zomato' && cleanMerchant('PYU*SWIGGY') === 'Swiggy' && cleanMerchant('UPI_BIG_BASKET') === 'Big Basket'
    && cleanMerchant('AMAZON') === 'Amazon' && cleanMerchant('UPI_') === '' && cleanMerchant('12345') === '');
  ck('a bare @handle is read, a VPA like name@bank is not taken for one', handleMerchant('spent on X @UPI_BLINKIT 08-11') === 'Blinkit' && handleMerchant('paid to swiggy@ybl on 01-01') === '');
  const cases = [
    ['Rs.250.00 spent on HDFC Bank Card x8691 @PAYTM_ZOMATO on 05-11-26 09:10:11', 'VM-HDFCBK', 'Zomato'],
    ['Rs 1,200.00 spent on ICICI Bank Card XX4567 on 04-Nov-26 at AMAZON PAY. Avl Lmt Rs 90,000', 'AX-ICICIB', 'AMAZON PAY'],
    ['Spent Rs.499 On SWIGGY With Axis Bank Card XX9356 on 06-11-26', 'AX-AXISBK', 'SWIGGY'],
    ['Rs.963.00 spent on your SBI Credit Card ending 1880 at BLINKIT on 07-11-26', 'VK-SBICRD', 'BLINKIT'],
    ['Rs 75.00 debited from A/c XX4455 on 03-11-26 to VPA tea@ybl UPI Ref 1234', 'JD-KOTAKB', 'tea@ybl'],
    ['Rs.320.00 spent on Kotak Credit Card XX7788 @UPI_BIGBASKET on 02-11-26', 'AD-KOTAKB', 'Bigbasket'],
  ];
  for (const [body, sender, want] of cases) {
    const p = parseFinancialSms(body, sender, new Date(2026, 10, 8));
    ck(`merchant of "${body.slice(0, 48)}…" is ${want}`, !!p && p.party.toLowerCase() === want.toLowerCase() && !/bank|card/i.test(p.party.replace(/amazon pay/i, '')));
  }
  const noShop = parseFinancialSms('Rs.100.00 debited from A/c XX4455 on 03-11-26. Avl Bal Rs 500', 'AX-YESBNK-S', new Date(2026, 10, 8));
  ck('with no merchant at all the sender stays the last fallback', !!noShop && noShop.party === 'AX-YESBNK-S');

  section('Old entries get the shop back');
  const bad = { id: 'a', type: 'spend', source: 'sms', party: 'Yes Bank · Card', amount: 523, raw: MSG, category: null };
  const sender = { id: 'b', type: 'spend', source: 'sms', party: 'AX-YESBNK-S', amount: 523, raw: MSG };
  const typed = { id: 'c', type: 'spend', source: 'sms', party: 'My shop', amount: 523, raw: MSG };
  const edited = { id: 'd', type: 'spend', source: 'sms', party: 'Yes Bank · Card', amount: 523, raw: MSG, edited: true };
  const manual = { id: 'e', type: 'spend', source: 'manual', party: 'Yes Bank · Card', amount: 1, raw: MSG };
  const fixed = repairBankPayees([bad, sender, typed, edited, manual], [{ match: 'blinkit', category: 'Groceries', main: 'Needs' }]);
  ck('the placeholder payees become Blinkit; a typed payee, an edited entry and a manual entry are left alone', fixed[0].party === 'Blinkit' && fixed[1].party === 'Blinkit' && fixed[2] === typed && fixed[3] === edited && fixed[4] === manual);
  const again = repairBankPayees(fixed);
  ck('running it again changes nothing (same array)', again === fixed);
  const none = [typed, manual];
  ck('nothing to fix returns the same array', repairBankPayees(none) === none);
  const fs = await import('node:fs');
  const chores = fs.readFileSync(new URL('../../src/expenseChores.js', import.meta.url), 'utf8');
  ck('the chores run the repair with the merchant rules', /repairBankPayees\(ex\.txns, ex\.categoryRules\)/.test(chores));
  const { translate } = await import('../../src/i18n.js');
  const note = RELEASES.find((x) => x.id === '2027-04-27-card-merchant');
  ck('a release note says so, translated', !!note && [note.title, ...note.items].every((k) => translate(k, 'te') !== k && translate(k, 'hi') !== k));
}
