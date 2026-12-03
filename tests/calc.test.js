import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addMonths, monthTotals, byCategory, subMonthlyCost, subscriptionsSummary, subOccurrences,
  chargeDueSubscriptions, budgetStatus, rule503020, goalMonthlyNeeded, cassOnDividends,
  firmYear, microDueDate, parseAmount, DEFAULT_TAX, loanOccurrences, loanInfo, loansSummary, chargeDueLoans,
  dividendCalc, dividendTaxDue, availableToWithdraw, payPlanned, searchTx, fold, monthSummary, linkedPriceChange,
} from '../js/calc.js';
import { backupReminder, overduePlanned, payPeriod, freeUntilSalary, detectHabits, upcoming, recommendations, salaryFor, salaryPrompt, revenuePrompt } from '../js/advice.js';
import { defaultCategories } from '../js/defaults.js';

const cats = defaultCategories();
const tx = (date, amount, category, extra = {}) => ({ id: Math.random().toString(36), profile: 'personal', type: 'expense', date, amount, category, note: '', ...extra });
const baseState = (over = {}) => ({
  settings: { salary: 6000, salaryDay: 10, tax: {} },
  categories: cats, transactions: [], subscriptions: [], planned: [], budgets: {}, goals: [], habits: [], dismissed: [],
  ...over,
});

test('addMonths păstrează ziua și limitează la sfârșitul lunii', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonths('2026-02-28', 1, 31), '2026-03-31');
  assert.equal(addMonths('2026-12-15', 1), '2027-01-15');
});

test('parseAmount acceptă formate românești', () => {
  assert.equal(parseAmount('12,50'), 12.5);
  assert.equal(parseAmount('1.200,5'), 1200.5);
  assert.equal(parseAmount('1.200'), 1200);
  assert.equal(parseAmount('1200.75'), 1200.75);
  assert.equal(parseAmount('1 200 lei'), 1200);
  assert.ok(Number.isNaN(parseAmount('abc')));
});

test('totaluri pe lună și pe profil', () => {
  const t = [
    tx('2026-11-03', 100, 'mancare'),
    tx('2026-11-05', 6000, 'salariu', { type: 'income' }),
    tx('2026-11-07', 500, 'software', { profile: 'firma' }),
    tx('2026-10-30', 999, 'mancare'),
  ];
  assert.deepEqual(monthTotals(t, '2026-11', 'personal'), { income: 6000, expense: 100, balance: 5900, savingsRate: 5900 / 6000 });
  assert.equal(monthTotals(t, '2026-11', 'all').expense, 600);
  assert.equal(monthTotals(t, '2026-11', 'firma').expense, 500);
  assert.deepEqual(byCategory(t, '2026-11', 'all').map((x) => x.category), ['software', 'mancare']);
});

test('abonamente: cost lunar real și totaluri', () => {
  assert.equal(subMonthlyCost({ amount: 1200, cycle: 'yearly' }), 100);
  assert.equal(subMonthlyCost({ amount: 50, cycle: 'monthly' }), 50);
  const subs = [
    { profile: 'personal', amount: 50, cycle: 'monthly' },
    { profile: 'personal', amount: 600, cycle: 'yearly' },
    { profile: 'personal', amount: 99, cycle: 'monthly', active: false },
  ];
  assert.deepEqual(subscriptionsSummary(subs, 'personal'), { count: 2, monthly: 100, yearly: 1200 });
});

test('abonamente: reînnoiri în interval și înregistrare automată', () => {
  const s = { id: 's1', profile: 'personal', name: 'Netflix', amount: 60, cycle: 'monthly', nextRenewal: '2026-10-31', day: 31, category: 'abonamente' };
  assert.deepEqual(subOccurrences(s, '2026-11-01', '2027-01-31'), ['2026-11-30', '2026-12-31', '2027-01-31']);
  let n = 0;
  const r = chargeDueSubscriptions([s], '2026-12-02', () => `t${n++}`);
  assert.deepEqual(r.transactions.map((t) => t.date), ['2026-10-31', '2026-11-30']);
  assert.equal(r.subscriptions[0].nextRenewal, '2026-12-31');
  assert.equal(r.transactions[0].subId, 's1');
});

test('bugete: procent consumat', () => {
  const t = [tx('2026-12-01', 270, 'distractie'), tx('2026-12-01', 100, 'mancare')];
  const st = budgetStatus(t, { distractie: 300, mancare: 1000 }, '2026-12', 'personal');
  assert.equal(st[0].category, 'distractie');
  assert.equal(st[0].pct, 0.9);
});

test('regula 50/30/20', () => {
  const t = [
    tx('2026-12-01', 10000, 'salariu', { type: 'income' }),
    tx('2026-12-02', 4000, 'chirie'), // nevoie
    tx('2026-12-03', 2000, 'distractie'), // dorință
    tx('2026-12-04', 1000, 'economii'), // economie
  ];
  const r = rule503020(t, cats, '2026-12');
  assert.equal(r.pctNeeds, 0.4);
  assert.equal(r.pctWants, 0.2);
  assert.equal(r.savings, 4000); // 1000 puși deoparte + 3000 necheltuiți
});

test('obiective: suma lunară necesară', () => {
  assert.equal(goalMonthlyNeeded({ target: 12000, saved: 0, deadline: '2027-12-02' }, '2026-12-02'), 1000);
  assert.equal(goalMonthlyNeeded({ target: 1000, saved: 1000, deadline: '2027-01-01' }, '2026-12-02'), 0);
  assert.equal(goalMonthlyNeeded({ target: 1000, saved: 0 }, '2026-12-02'), null);
  assert.equal(goalMonthlyNeeded({ target: 1000, saved: 0, deadline: '2026-12-20' }, '2026-12-02'), 1000);
});

test('taxe SRL: micro 1%, dividende 16%, CASS pe praguri', () => {
  assert.equal(microDueDate(2026, 1), '2026-04-25');
  assert.equal(microDueDate(2026, 4), '2027-03-25');
  const sm = DEFAULT_TAX.minWage; // 4050
  assert.equal(cassOnDividends(6 * sm - 1), 0);
  assert.equal(cassOnDividends(6 * sm), 6 * sm * 0.1);
  assert.equal(cassOnDividends(20 * sm), 12 * sm * 0.1);
  assert.equal(cassOnDividends(100 * sm), 24 * sm * 0.1);

  const f = (date, amount, type, category) => ({ profile: 'firma', date, amount, type, category });
  const t = [
    f('2026-02-10', 100000, 'income', 'incasari'),
    f('2026-05-10', 100000, 'income', 'incasari'),
    f('2026-05-11', 40000, 'expense', 'software'),
    f('2026-04-25', 1000, 'expense', 'taxe-firma'), // impozitul plătit nu se scade de două ori
  ];
  const y = firmYear(t, cats, 2026);
  assert.equal(y.revenue, 200000);
  assert.equal(y.microTax, 2000);
  assert.equal(y.quarters[0].microTax, 1000);
  assert.equal(y.profit, 158000);
  assert.equal(y.dividendTax, 25280);
  assert.equal(y.cass, 24 * sm * 0.1); // 158000 = 39 salarii minime, peste plafonul de 24
  assert.equal(y.netToYou, 158000 - 25280 - 9720);
});

test('perioada de salariu', () => {
  const s = { salary: 6000, salaryDay: 10 };
  assert.deepEqual(payPeriod(s, '2026-12-02'), { start: '2026-11-10', next: '2026-12-10' });
  assert.deepEqual(payPeriod(s, '2026-12-10'), { start: '2026-12-10', next: '2027-01-10' });
  assert.deepEqual(payPeriod({ salary: 0 }, '2026-12-02'), { start: '2026-12-01', next: '2027-01-01' });
});

test('liber până la salariu scade plățile care urmează', () => {
  const st = baseState({
    transactions: [
      tx('2026-11-10', 6000, 'salariu', { type: 'income' }),
      tx('2026-11-15', 2000, 'chirie'),
    ],
    subscriptions: [{ id: 's', profile: 'personal', name: 'Spotify', amount: 30, cycle: 'monthly', nextRenewal: '2026-12-05', day: 5, category: 'abonamente' }],
    planned: [{ id: 'p', profile: 'personal', name: 'Cadouri', amount: 500, date: '2026-12-08' }],
  });
  const fs = freeUntilSalary(st, '2026-12-02');
  assert.equal(fs.next, '2026-12-10');
  assert.equal(fs.obligations, 530);
  assert.equal(fs.free, 6000 - 2000 - 530);
  assert.equal(fs.salaryPending, false);
  assert.equal(fs.daysLeft, 8);
});

test('salariul neînregistrat e luat în calcul ca așteptat', () => {
  const st = baseState({ transactions: [tx('2026-11-20', 100, 'mancare')] });
  const fs = freeUntilSalary(st, '2026-12-02');
  assert.equal(fs.salaryPending, true);
  assert.equal(fs.free, 5900);
});

test('obiceiuri: o plată pe lună, 3 luni la rând, sume asemănătoare', () => {
  const t = [
    tx('2026-09-14', 200, 'utilitati', { note: 'Enel' }),
    tx('2026-10-15', 220, 'utilitati', { note: 'enel' }),
    tx('2026-11-13', 190, 'utilitati', { note: 'Enel ' }),
    // Mâncarea apare de mai multe ori pe lună: nu e obicei de tip factură
    tx('2026-09-01', 100, 'mancare'), tx('2026-09-10', 100, 'mancare'),
    tx('2026-10-01', 100, 'mancare'), tx('2026-10-10', 100, 'mancare'),
    tx('2026-11-01', 100, 'mancare'), tx('2026-11-10', 100, 'mancare'),
    // Sume foarte diferite: nu
    tx('2026-09-02', 50, 'haine', { note: 'x' }), tx('2026-10-02', 500, 'haine', { note: 'x' }), tx('2026-11-02', 60, 'haine', { note: 'x' }),
  ];
  const h = detectHabits(baseState({ transactions: t }), '2026-12-02');
  assert.equal(h.length, 1);
  assert.equal(h[0].category, 'utilitati');
  assert.equal(h[0].amount, 200);
  assert.equal(h[0].day, 14);

  // După confirmare apare în „Ce urmează” și dispare după ce o plătești
  const st = baseState({ transactions: t, habits: [{ ...h[0], id: 'h1', status: 'confirmed' }] });
  const ev = upcoming(st, '2026-12-02', '2026-12-31', 'personal').filter((e) => e.kind === 'habit');
  assert.deepEqual(ev.map((e) => e.date), ['2026-12-14']);
  st.transactions.push(tx('2026-12-12', 205, 'utilitati', { note: 'Enel' }));
  assert.equal(upcoming(st, '2026-12-02', '2026-12-31', 'personal').filter((e) => e.kind === 'habit').length, 0);
  assert.equal(detectHabits(st, '2026-12-02').length, 0);
});

test('recomandări: minus, plată mare, impozit micro', () => {
  const st = baseState({
    transactions: [
      tx('2026-11-10', 6000, 'salariu', { type: 'income' }),
      tx('2026-11-11', 5800, 'chirie'),
      { profile: 'firma', type: 'income', date: '2026-10-05', amount: 50000, category: 'incasari' },
    ],
    planned: [
      { id: 'p1', profile: 'personal', name: 'Cadouri', amount: 500, date: '2026-12-08' },
      { id: 'p2', profile: 'personal', name: 'RCA', amount: 1200, date: '2027-03-15' },
    ],
  });
  const r = recommendations(st, '2026-12-02', 'all', { limit: 10 });
  const text = r.map((x) => x.text).join('\n');
  assert.match(text, /minus cu 300 lei/);
  assert.match(text, /RCA \(1\.200 lei\)\. Pune deoparte 400 lei\/lună/);
  // T4 2026 (50.000 lei încasări) → 500 lei până pe 25 martie: e la mai mult de 45 de zile, deci nu apare încă
  assert.doesNotMatch(text, /impozit micro/);
  const r2 = recommendations(st, '2027-03-01', 'firma', { limit: 10 });
  assert.match(r2.map((x) => x.text).join('\n'), /500 lei pentru impozitul micro pe T4 2026/);
  assert.equal(r[0].tone, 'warn');
});

test('salariu variabil: suma pe lună, cu estimare din ultima lună introdusă', () => {
  const st = { salary: 5000, salaryDay: 10, salaryByMonth: { '2026-11': 6200, '2026-12': 7100 } };
  assert.deepEqual(salaryFor(st, '2026-12'), { amount: 7100, estimated: false });
  assert.deepEqual(salaryFor(st, '2027-02'), { amount: 7100, estimated: true });
  assert.deepEqual(salaryFor(st, '2026-10'), { amount: 5000, estimated: true });
  assert.deepEqual(salaryFor({ salaryDay: 10 }, '2026-10'), { amount: 0, estimated: true });

  // „Ce urmează” și „liber până la salariu” folosesc suma lunii respective
  const s = baseState({ settings: { salary: 0, salaryDay: 10, salaryByMonth: { '2026-12': 7100 }, tax: {} } });
  const sal = upcoming(s, '2026-12-02', '2027-01-31', 'personal').filter((e) => e.kind === 'salary');
  assert.deepEqual(sal.map((e) => [e.date, e.amount, e.title]), [['2026-12-10', 7100, 'Salariu'], ['2027-01-10', 7100, 'Salariu (estimat)']]);
  const s2 = baseState({ settings: { salary: 0, salaryDay: 10, salaryByMonth: { '2026-11': 6200 }, tax: {} }, transactions: [tx('2026-11-20', 200, 'mancare')] });
  assert.equal(freeUntilSalary(s2, '2026-12-02').free, 6000);
});

test('salariu variabil: întrebarea din ultima zi a lunii', () => {
  const s = baseState({ settings: { salary: 0, salaryDay: 10, salaryByMonth: { '2026-12': 7000 }, tax: {} } });
  assert.equal(salaryPrompt(s, '2026-12-15'), null); // luna curentă e introdusă, nu e ultima zi
  assert.equal(salaryPrompt(s, '2026-12-31'), '2027-01'); // ultima zi → luna viitoare
  s.settings.salaryByMonth['2027-01'] = 6500;
  assert.equal(salaryPrompt(s, '2026-12-31'), null);
  // A ratat ultima zi: întreabă de luna curentă până o introduce sau încasează salariul
  assert.equal(salaryPrompt(s, '2027-02-03'), '2027-02');
  s.transactions.push(tx('2027-02-10', 6900, 'salariu', { type: 'income' }));
  assert.equal(salaryPrompt(s, '2027-02-11'), null);
  assert.equal(salaryPrompt(s, '2027-02-28'), '2027-03');
});

test('credite: rate rămase, data finală, înregistrare automată', () => {
  const l = { id: 'c1', profile: 'personal', name: 'Ipotecar', payment: 2100, nextDue: '2026-12-20', day: 20, remaining: 3, total: 360, category: 'credite' };
  assert.deepEqual(loanOccurrences(l, '2026-12-01', '2027-12-31'), ['2026-12-20', '2027-01-20', '2027-02-20']);
  const info = loanInfo(l);
  assert.equal(info.left, 6300);
  assert.equal(info.endDate, '2027-02-20');
  assert.equal(info.paidPct, 357 / 360);
  assert.deepEqual(loansSummary([l, { ...l, id: 'c2', profile: 'firma', payment: 500 }], 'personal'), { count: 1, monthly: 2100, left: 6300 });

  let n = 0;
  const r = chargeDueLoans([l], '2027-01-25', () => `t${n++}`);
  assert.deepEqual(r.transactions.map((t) => t.date), ['2026-12-20', '2027-01-20']);
  assert.equal(r.loans[0].remaining, 1);
  assert.equal(r.loans[0].nextDue, '2027-02-20');
  const r2 = chargeDueLoans(r.loans, '2027-06-01', () => `t${n++}`);
  assert.equal(r2.transactions.length, 1); // după ultima rată nu mai înregistrează nimic
  assert.equal(r2.loans[0].remaining, 0);
});

test('credite: în „Ce urmează” și în recomandări', () => {
  const st = baseState({
    settings: { salary: 0, salaryDay: 14, salaryByMonth: { '2026-12': 5000 }, tax: {} },
    transactions: [tx('2026-11-14', 5000, 'salariu', { type: 'income' })],
    loans: [
      { id: 'c1', profile: 'personal', name: 'Ipotecar', payment: 1800, nextDue: '2026-12-05', day: 5, remaining: 200, category: 'credite' },
      { id: 'c2', profile: 'personal', name: 'Auto', payment: 600, nextDue: '2026-12-10', day: 10, remaining: 2, category: 'credite' },
    ],
    goals: [{ id: 'g', name: 'Vacanță', target: 5000, saved: 0 }],
  });
  const ev = upcoming(st, '2026-12-02', '2026-12-31', 'personal').filter((e) => e.kind === 'loan');
  assert.deepEqual(ev.map((e) => e.title), ['Rată Ipotecar', 'Rată Auto']);
  assert.equal(freeUntilSalary(st, '2026-12-02').obligations, 2400);
  const text = recommendations(st, '2026-12-02', 'personal', { limit: 10 }).map((r) => r.text).join('\n');
  assert.match(text, /48% din salariu/);
  assert.match(text, /Mai ai 2 rate la «Auto»\. Din 10 feb\. ai 600 lei în plus pe lună: pune-i la «Vacanță»/);
});

test('încasările firmei: întrebarea din prima zi a lunii', () => {
  const s = baseState();
  assert.equal(revenuePrompt(s, '2026-12-01'), '2026-11');
  assert.equal(revenuePrompt(s, '2026-12-15'), '2026-11'); // până o introduci
  s.transactions.push({ profile: 'firma', type: 'income', date: '2026-11-30', amount: 20000, category: 'incasari' });
  assert.equal(revenuePrompt(s, '2026-12-01'), null);
  assert.equal(revenuePrompt(s, '2027-01-01'), '2026-12');
  s.settings.revenueNone = { '2026-12': true }; // „N-am încasat nimic”
  assert.equal(revenuePrompt(s, '2027-01-01'), null);
});

test('retrageri: dividende, impozit, CASS și cât mai poți retrage', () => {
  const sm = DEFAULT_TAX.minWage; // 4050 → praguri CASS: 24.300 / 48.600 / 97.200
  const a = dividendCalc(10000);
  assert.deepEqual([a.gross, a.tax, a.net, a.extraCass, a.inHand], [10000, 1600, 8400, 0, 8400]);
  assert.equal(a.toNextCassThreshold, 6 * sm - 10000);
  // Vreau 8.400 în mână → brut 10.000
  assert.equal(dividendCalc(8400, { mode: 'net' }).gross, 10000);
  // Trecerea peste pragul de 6 salarii minime adaugă CASS 10% × 6 SM
  const b = dividendCalc(10000, { grossSoFar: 20000 });
  assert.equal(b.extraCass, 6 * sm * 0.1);
  assert.equal(b.inHand, 8400 - 2430);
  assert.equal(dividendTaxDue('2026-12-10'), '2027-01-25');

  const t = [{ profile: 'firma', type: 'income', date: '2026-03-01', amount: 50000, category: 'incasari' }];
  const av = availableToWithdraw(t, cats, [{ date: '2026-06-01', gross: 20000 }, { date: '2025-06-01', gross: 9999 }], 2026);
  assert.deepEqual(av, { profit: 49500, taken: 20000, available: 29500 });

  // Impozitul pe dividende apare la firmă, CASS-ul la personal (25 mai anul următor)
  const st = baseState({ withdrawals: [{ id: 'w', date: '2026-12-10', gross: 30000, tax: 4800, net: 25200 }] });
  const firmEv = upcoming(st, '2026-12-01', '2027-01-31', 'firma').filter((e) => e.kind === 'tax');
  assert.deepEqual(firmEv.map((e) => [e.date, e.amount]), [['2027-01-25', 4800]]);
  const persEv = upcoming(st, '2027-05-01', '2027-05-31', 'personal').filter((e) => e.kind === 'tax');
  assert.deepEqual(persEv.map((e) => [e.date, e.amount]), [['2027-05-25', 2430]]);
});

test('plată planificată: plătită cu altă sumă, anuală vs. unică, apare de azi la confirmare', () => {
  let n = 0;
  const id = () => 'id' + (++n);
  const once = { id: 'p1', profile: 'personal', name: 'Revizie', amount: 800, category: 'transport', date: '2026-12-10', yearly: false, done: false };
  const tx = payPlanned(once, { amount: 650.5, date: '2026-12-09' }, id);
  assert.deepEqual(tx, { id: 'id1', profile: 'personal', type: 'expense', amount: 650.5, category: 'transport', date: '2026-12-09', note: 'Revizie', planId: 'p1' });
  assert.equal(once.done, true);

  const rca = { id: 'p2', profile: 'personal', name: 'RCA', amount: 1200, category: 'transport', date: '2026-12-03', yearly: true, done: false };
  payPlanned(rca, { amount: 1100, date: '2026-12-03' }, id);
  assert.equal(rca.date, '2027-12-03');
  assert.equal(rca.done, false);
  assert.equal(rca.amount, 1200); // planul pe anul viitor rămâne cel inițial

  const state = { planned: [
    { id: 'a', profile: 'personal', date: '2026-12-03', done: false },
    { id: 'b', profile: 'personal', date: '2026-12-02', done: false },
    { id: 'c', profile: 'personal', date: '2026-12-04', done: false },
    { id: 'd', profile: 'personal', date: '2026-12-01', done: true },
  ] };
  assert.deepEqual(overduePlanned(state, '2026-12-03', 'personal').map((p) => p.id), ['a', 'b']);
});

test('căutare: fără diacritice, după notă sau categorie, pe cont, cu totaluri pe luni', () => {
  assert.equal(fold('  Benzină Ștefănești '), 'benzina stefanesti');
  const tx = [
    { id: 1, profile: 'personal', type: 'expense', amount: 120.5, category: 'mancare', date: '2026-11-03', note: 'Kaufland' },
    { id: 2, profile: 'personal', type: 'expense', amount: 80, category: 'mancare', date: '2026-12-01', note: 'kaufland' },
    { id: 3, profile: 'personal', type: 'expense', amount: 250, category: 'transport', date: '2026-12-02', note: 'Benzină' },
    { id: 4, profile: 'firma', type: 'expense', amount: 60, category: 'mancare', date: '2026-12-02', note: 'Kaufland birou' },
    { id: 5, profile: 'personal', type: 'income', amount: 50, category: 'venit-altele', date: '2026-12-02', note: 'Kaufland retur' },
  ];
  assert.equal(searchTx(tx, cats, 'k', 'personal'), null); // prea scurt
  const r = searchTx(tx, cats, 'KAUF', 'personal');
  assert.deepEqual(r.items.map((t) => t.id), [5, 2, 1]);
  assert.equal(r.expense, 200.5);
  assert.equal(r.income, 50);
  assert.deepEqual(r.months, [
    { key: '2026-12', count: 2, expense: 80, income: 50 },
    { key: '2026-11', count: 1, expense: 120.5, income: 0 },
  ]);
  assert.deepEqual(searchTx(tx, cats, 'benzina', 'all').items.map((t) => t.id), [3]);
  assert.equal(searchTx(tx, cats, 'kaufland', 'all').items.length, 4);
  // după numele categoriei („Mâncare”), fără diacritice
  assert.deepEqual(searchTx(tx, cats, 'mancare', 'personal').items.map((t) => t.id), [2, 1]);
});

test('backup: memento după 30 de zile sau la o săptămână de la prima înregistrare', () => {
  const tx = [{ id: 1, profile: 'personal', type: 'expense', amount: 10, category: 'mancare', date: '2026-11-28', note: '' }];
  assert.equal(backupReminder({ transactions: [] }, '2026-12-03'), null);
  assert.equal(backupReminder({ transactions: tx }, '2026-12-03'), null); // abia 5 zile
  assert.deepEqual(backupReminder({ transactions: tx }, '2026-12-05'), { never: true, days: null });
  assert.equal(backupReminder({ transactions: tx, lastBackup: '2026-11-10' }, '2026-12-05'), null);
  assert.deepEqual(backupReminder({ transactions: tx, lastBackup: '2026-11-01' }, '2026-12-05'), { never: false, days: 34 });
  const st = baseState({ transactions: tx, lastBackup: '2026-11-01' });
  const rec = recommendations(st, '2026-12-05', 'firma', { limit: 5 }).find((x) => x.id.startsWith('backup-'));
  assert.ok(rec, 'apare și în contul firmei');
  assert.equal(rec.actions[0].act, 'export-backup');
  const hidden = recommendations({ ...st, dismissed: [rec.id] }, '2026-12-20', 'firma', { limit: 5 });
  assert.ok(!hidden.some((x) => x.id.startsWith('backup-')), '„Am înțeles” îl ascunde în luna asta');
  assert.ok(recommendations({ ...st, dismissed: [rec.id] }, '2027-01-02', 'firma', { limit: 5 }).some((x) => x.id.startsWith('backup-')), 'revine luna viitoare');
});

test('rezumatul lunii: economiile separat, categorii vs. luna trecută și buget, săptămâni, top, obiective, total pe conturi', () => {
  let n = 0;
  const T = (date, amount, category, extra = {}) => ({ id: 't' + (++n), profile: 'personal', type: 'expense', amount, category, date, note: '', ...extra });
  const st = baseState({
    budgets: { personal: { mancare: 1000 }, firma: {} },
    goals: [{ id: 'g1', name: 'Vacanță', target: 3000, saved: 900, profile: 'personal' }, { id: 'g2', name: 'Laptop', target: 0, saved: 0 }],
    transactions: [
      T('2026-11-14', 8000, 'salariu', { type: 'income' }),
      T('2026-11-01', 2000, 'chirie'),
      T('2026-11-05', 700, 'mancare'),
      T('2026-11-20', 450, 'mancare'),
      T('2026-11-30', 100, 'transport'),
      T('2026-11-15', 500, 'economii', { goalId: 'g1' }),
      T('2026-10-03', 900, 'mancare'),
      T('2026-10-10', 300, 'distractie'),
      T('2026-10-14', 7500, 'salariu', { type: 'income' }),
      T('2026-11-10', 5000, 'incasari', { type: 'income', profile: 'firma' }),
      T('2026-11-12', 400, 'software', { profile: 'firma' }),
    ],
  });
  const p = monthSummary(st, '2026-11', 'personal');
  assert.deepEqual([p.income, p.expense, p.saved, p.left], [8000, 3250, 500, 4250]);
  assert.equal(p.leftPct, 4250 / 8000);
  assert.deepEqual(p.prev, { income: 7500, expense: 1200, saved: 0, left: 6300 });
  assert.deepEqual(p.cats.map((c) => [c.category, c.spent, c.prev, c.diff, c.budget]), [
    ['chirie', 2000, 0, 2000, null],
    ['mancare', 1150, 900, 250, 1000],
    ['transport', 100, 0, 100, null],
    ['distractie', 0, 300, -300, null],
  ]);
  assert.deepEqual(p.weeks.map((w) => [w.from, w.to, w.total]), [[1, 7, 2700], [8, 14, 0], [15, 21, 450], [22, 28, 0], [29, 30, 100]]);
  assert.deepEqual(p.top.map((t) => t.amount), [2000, 700, 450, 100]);
  assert.deepEqual(p.goals, [{ id: 'g1', name: 'Vacanță', target: 3000, saved: 900, profile: 'personal', thisMonth: 500 }]);
  assert.equal(p.split, null);

  const all = monthSummary(st, '2026-11', 'all');
  assert.equal(all.income, 13000);
  assert.deepEqual(all.split.firma, { income: 5000, expense: 400, saved: 0, left: 4600 });
  assert.equal(all.split.personal.left, 4250);
  assert.equal(monthSummary(st, '2027-02', 'personal').weeks.length, 4); // februarie are 28 de zile
});

test('abonament scumpit / rată schimbată: propune noua sumă doar când are sens', () => {
  const st = {
    subscriptions: [
      { id: 'n', name: 'Netflix', amount: 55, cycle: 'monthly', nextRenewal: '2027-01-05', active: true },
      { id: 'o', name: 'Vechi', amount: 20, cycle: 'monthly', nextRenewal: '2027-01-05', active: false },
      { id: 'y', name: 'iCloud', amount: 120, cycle: 'yearly', nextRenewal: '2027-12-01', active: true },
    ],
    loans: [{ id: 'l', name: 'Ipotecar', payment: 2100, nextDue: '2027-01-15', remaining: 200 }, { id: 'd', name: 'Gata', payment: 500, nextDue: '2027-01-15', remaining: 0 }],
  };
  const tx = (extra) => ({ id: 't', type: 'expense', amount: 55, ...extra });
  assert.deepEqual(linkedPriceChange(st, tx({ subId: 'n' }), 62.5), { kind: 'sub', id: 'n', name: 'Netflix', old: 55, amount: 62.5, next: '2027-01-05', yearly: false });
  assert.equal(linkedPriceChange(st, tx({ subId: 'n' }), 55), null, 'aceeași sumă');
  assert.equal(linkedPriceChange(st, tx({ subId: 'o' }), 25), null, 'abonament oprit');
  assert.equal(linkedPriceChange(st, tx({ subId: 'y' }), 130).yearly, true);
  assert.equal(linkedPriceChange(st, tx({ loanId: 'l' }), 2180).kind, 'loan');
  assert.equal(linkedPriceChange(st, tx({ loanId: 'd' }), 450), null, 'credit terminat');
  assert.equal(linkedPriceChange(st, tx({}), 70), null, 'cheltuială obișnuită');
  assert.equal(linkedPriceChange(st, tx({ subId: 'n', type: 'income' }), 70), null);
});
