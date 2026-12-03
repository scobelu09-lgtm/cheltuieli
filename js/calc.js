// Calcule pure (fără DOM) – folosite de interfață și de teste.

// ---------- Date ----------
const pad = (n) => String(n).padStart(2, '0');

export function toISO(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayISO() {
  return toISO(new Date());
}

export function parseISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function daysInMonth(year, month0) {
  return new Date(year, month0 + 1, 0).getDate();
}

/** Adaugă luni păstrând ziua, limitată la ultima zi a lunii (31 ian + 1 lună = 28/29 feb). */
export function addMonths(iso, n, preferredDay) {
  const d = parseISO(iso);
  const day = preferredDay ?? d.getDate();
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const dim = daysInMonth(target.getFullYear(), target.getMonth());
  target.setDate(Math.min(day, dim));
  return toISO(target);
}

export function addDays(iso, n) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

export function daysBetween(fromISO, toISOStr) {
  return Math.round((parseISO(toISOStr) - parseISO(fromISO)) / 86400000);
}

export function monthKey(iso) {
  return iso.slice(0, 7);
}

export function shiftMonthKey(key, n) {
  return monthKey(addMonths(`${key}-01`, n));
}

/** Data cu ziua `day` în luna lui `iso` (limitată la sfârșitul lunii). */
export function dateInMonth(iso, day) {
  const d = parseISO(iso);
  const dim = daysInMonth(d.getFullYear(), d.getMonth());
  return toISO(new Date(d.getFullYear(), d.getMonth(), Math.min(day, dim)));
}

// ---------- Filtre ----------
export function byProfile(items, profile) {
  if (!profile || profile === 'all') return items;
  return items.filter((x) => x.profile === profile);
}

/** Text fără diacritice și cu litere mici, ca „benzina” să găsească „Benzină”. */
export function fold(text) {
  return String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/**
 * Caută în tranzacții după notă sau numele categoriei (min. 2 litere).
 * Întoarce lista (cele mai noi primele), totalurile și totalul pe fiecare lună.
 */
export function searchTx(transactions, categories, query, profile) {
  const q = fold(query);
  if (q.length < 2) return null;
  const catName = new Map(categories.map((c) => [c.id, fold(c.name)]));
  const items = byProfile(transactions, profile)
    .filter((t) => fold(t.note).includes(q) || (catName.get(t.category) || '').includes(q))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  let expense = 0;
  let income = 0;
  const months = new Map();
  for (const t of items) {
    const k = t.date.slice(0, 7);
    const m = months.get(k) || { key: k, count: 0, expense: 0, income: 0 };
    m.count++;
    if (t.type === 'income') { m.income += t.amount; income += t.amount; } else { m.expense += t.amount; expense += t.amount; }
    months.set(k, m);
  }
  return {
    items,
    expense: round2(expense),
    income: round2(income),
    months: [...months.values()].map((m) => ({ ...m, expense: round2(m.expense), income: round2(m.income) })),
  };
}

export function round2(x) {
  return Math.round(x * 100) / 100;
}

// ---------- Totaluri ----------
export function monthTotals(transactions, key, profile) {
  let income = 0;
  let expense = 0;
  for (const t of byProfile(transactions, profile)) {
    if (monthKey(t.date) !== key) continue;
    if (t.type === 'income') income += t.amount;
    else expense += t.amount;
  }
  const balance = income - expense;
  const savingsRate = income > 0 ? balance / income : null;
  return { income: round2(income), expense: round2(expense), balance: round2(balance), savingsRate };
}

export function byCategory(transactions, key, profile, type = 'expense') {
  const map = new Map();
  for (const t of byProfile(transactions, profile)) {
    if (t.type !== type || monthKey(t.date) !== key) continue;
    map.set(t.category, (map.get(t.category) || 0) + t.amount);
  }
  return [...map.entries()]
    .map(([category, total]) => ({ category, total: round2(total) }))
    .sort((a, b) => b.total - a.total);
}

export function lastMonths(transactions, endKey, profile, count = 12) {
  const out = [];
  for (let i = count - 1; i >= 0; i--) {
    const key = shiftMonthKey(endKey, -i);
    const { income, expense } = monthTotals(transactions, key, profile);
    out.push({ month: key, income, expense });
  }
  return out;
}

// ---------- Rezumatul lunii ----------
const SAVINGS_CAT = 'economii';

/** Venit, cheltuit (fără banii puși deoparte), pus deoparte și rămas, pentru o lună. */
function monthMoney(transactions, key, profile) {
  let income = 0;
  let expense = 0;
  let saved = 0;
  for (const t of byProfile(transactions, profile)) {
    if (monthKey(t.date) !== key) continue;
    if (t.type === 'income') income += t.amount;
    else if (t.category === SAVINGS_CAT) saved += t.amount;
    else expense += t.amount;
  }
  return { income: round2(income), expense: round2(expense), saved: round2(saved), left: round2(income - expense - saved) };
}

/**
 * Tot ce trebuie pentru pagina „Rezumatul lunii”, pe cont (personal | firma | all).
 * Banii puși deoparte (categoria „Economii”) nu intră la cheltuieli: apar separat.
 */
export function monthSummary(state, key, profile) {
  const prevKey = shiftMonthKey(key, -1);
  const cur = monthMoney(state.transactions, key, profile);
  const prev = monthMoney(state.transactions, prevKey, profile);
  const inMonth = byProfile(state.transactions, profile).filter((t) => monthKey(t.date) === key);
  const spending = inMonth.filter((t) => t.type === 'expense' && t.category !== SAVINGS_CAT);

  // Pe categorii: luna asta, luna trecută și bugetul.
  const budgets = profile === 'all'
    ? { ...(state.budgets?.personal || {}), ...(state.budgets?.firma || {}) }
    : (state.budgets?.[profile] || {});
  const curCats = new Map(byCategory(state.transactions, key, profile).map((x) => [x.category, x.total]));
  const prevCats = new Map(byCategory(state.transactions, prevKey, profile).map((x) => [x.category, x.total]));
  curCats.delete(SAVINGS_CAT);
  prevCats.delete(SAVINGS_CAT);
  const cats = [...new Set([...curCats.keys(), ...prevCats.keys()])]
    .map((category) => {
      const spent = curCats.get(category) || 0;
      const before = prevCats.get(category) || 0;
      return { category, spent, prev: before, diff: round2(spent - before), budget: budgets[category] > 0 ? budgets[category] : null };
    })
    .sort((a, b) => b.spent - a.spent || b.prev - a.prev);

  // Pe săptămâni: 1–7, 8–14, 15–21, 22–28, 29–sfârșit.
  const [y, m] = key.split('-').map(Number);
  const dim = daysInMonth(y, m - 1);
  const weeks = [];
  for (let from = 1; from <= dim; from += 7) weeks.push({ from, to: Math.min(from + 6, dim), total: 0 });
  for (const t of spending) weeks[Math.min(weeks.length - 1, Math.floor((Number(t.date.slice(8, 10)) - 1) / 7))].total += t.amount;
  for (const w of weeks) w.total = round2(w.total);

  const top = spending.slice().sort((a, b) => b.amount - a.amount || (a.date < b.date ? -1 : 1)).slice(0, 5);

  // Obiective: progresul și cât ai pus luna asta (doar la personal se înregistrează ca plată).
  const goals = byProfile((state.goals || []).map((g) => ({ ...g, profile: g.profile || 'personal' })), profile)
    .filter((g) => g.target > 0)
    .map((g) => ({
      id: g.id, name: g.name, target: g.target, saved: g.saved || 0, profile: g.profile,
      thisMonth: round2(inMonth.filter((t) => t.goalId === g.id).reduce((s, t) => s + t.amount, 0)),
    }));

  const split = profile === 'all'
    ? { personal: monthMoney(state.transactions, key, 'personal'), firma: monthMoney(state.transactions, key, 'firma') }
    : null;

  return {
    key, prevKey, ...cur, prev,
    leftPct: cur.income > 0 ? cur.left / cur.income : null,
    prevLeftPct: prev.income > 0 ? prev.left / prev.income : null,
    cats, weeks, top, goals, split,
  };
}

// ---------- Abonamente ----------
export function subMonthlyCost(sub) {
  return sub.cycle === 'yearly' ? sub.amount / 12 : sub.amount;
}

export function subscriptionsSummary(subs, profile) {
  const active = byProfile(subs, profile).filter((s) => s.active !== false);
  const monthly = active.reduce((s, x) => s + subMonthlyCost(x), 0);
  return { count: active.length, monthly: round2(monthly), yearly: round2(monthly * 12) };
}

export function advanceRenewal(sub, iso) {
  return sub.cycle === 'yearly' ? addMonths(iso, 12, sub.day) : addMonths(iso, 1, sub.day);
}

/** Toate datele de reînnoire dintre from și to (inclusiv). */
export function subOccurrences(sub, fromISO, toISOStr) {
  const out = [];
  let d = sub.nextRenewal;
  let guard = 0;
  while (d < fromISO && guard++ < 1000) d = advanceRenewal(sub, d);
  while (d <= toISOStr && guard++ < 1000) {
    out.push(d);
    d = advanceRenewal(sub, d);
  }
  return out;
}

/**
 * Abonamentele cu reînnoire trecută (<= azi) devin cheltuieli înregistrate automat.
 * Întoarce { transactions: noile tranzacții, subscriptions: abonamentele actualizate }.
 */
export function chargeDueSubscriptions(subs, today, makeId) {
  const created = [];
  const updated = subs.map((s) => {
    if (s.active === false || !s.nextRenewal) return s;
    let next = s.nextRenewal;
    let guard = 0;
    while (next <= today && guard++ < 120) {
      created.push({
        id: makeId(),
        profile: s.profile,
        type: 'expense',
        amount: s.amount,
        category: s.category,
        date: next,
        note: s.name,
        subId: s.id,
      });
      next = advanceRenewal(s, next);
    }
    return next === s.nextRenewal ? s : { ...s, nextRenewal: next };
  });
  return { transactions: created, subscriptions: updated };
}

// ---------- Credite ----------
// Un credit: { id, profile, name, kind: 'home'|'personal', payment, nextDue, day, remaining, total?, category }

/** Datele ratelor dintre from și to (inclusiv), fără să depășească numărul de rate rămase. */
export function loanOccurrences(loan, fromISO, toISOStr) {
  const out = [];
  let d = loan.nextDue;
  for (let i = 0; i < (loan.remaining || 0) && d <= toISOStr; i++) {
    if (d >= fromISO) out.push(d);
    d = addMonths(d, 1, loan.day);
  }
  return out;
}

export function loanInfo(loan) {
  const remaining = loan.remaining || 0;
  const left = round2(loan.payment * remaining);
  const endDate = remaining > 0 ? addMonths(loan.nextDue, remaining - 1, loan.day) : null;
  const paidPct = loan.total > 0 ? Math.min(1, Math.max(0, (loan.total - remaining) / loan.total)) : null;
  return { remaining, left, endDate, paidPct, done: remaining <= 0 };
}

export function loansSummary(loans, profile) {
  const active = byProfile(loans || [], profile).filter((l) => (l.remaining || 0) > 0);
  return {
    count: active.length,
    monthly: round2(active.reduce((s, l) => s + l.payment, 0)),
    left: round2(active.reduce((s, l) => s + l.payment * l.remaining, 0)),
  };
}

/**
 * Ai corectat suma unei plăți venite dintr-un abonament sau dintr-o rată de credit?
 * Dacă abonamentul/creditul (încă activ) are altă sumă, întoarce ce se poate actualiza; altfel null.
 */
export function linkedPriceChange(state, tx, newAmount) {
  if (!tx || tx.type === 'income' || !(newAmount > 0)) return null;
  if (tx.subId) {
    const sub = (state.subscriptions || []).find((x) => x.id === tx.subId);
    if (!sub || sub.active === false || round2(sub.amount) === round2(newAmount)) return null;
    return { kind: 'sub', id: sub.id, name: sub.name, old: sub.amount, amount: round2(newAmount), next: sub.nextRenewal, yearly: sub.cycle === 'yearly' };
  }
  if (tx.loanId) {
    const loan = (state.loans || []).find((x) => x.id === tx.loanId);
    if (!loan || !(loan.remaining > 0) || round2(loan.payment) === round2(newAmount)) return null;
    return { kind: 'loan', id: loan.id, name: loan.name, old: loan.payment, amount: round2(newAmount), next: loan.nextDue, yearly: false };
  }
  return null;
}

/**
 * Marchează o plată planificată ca plătită cu suma și data reale.
 * Întoarce cheltuiala de înregistrat; plata anuală trece pe anul următor, cea unică se închide.
 */
export function payPlanned(p, { amount, date }, makeId) {
  const tx = {
    id: makeId(), profile: p.profile, type: 'expense', amount: round2(amount), category: p.category,
    date, note: p.name, planId: p.id,
  };
  if (p.yearly) p.date = addMonths(p.date, 12);
  else p.done = true;
  return tx;
}

/** Ratele scadente (<= azi) devin cheltuieli; scade numărul de rate rămase. */
export function chargeDueLoans(loans, today, makeId) {
  const created = [];
  const updated = (loans || []).map((l) => {
    let { nextDue, remaining } = l;
    let guard = 0;
    while (remaining > 0 && nextDue <= today && guard++ < 600) {
      created.push({
        id: makeId(), profile: l.profile, type: 'expense', amount: l.payment, category: l.category,
        date: nextDue, note: l.name, loanId: l.id,
      });
      remaining -= 1;
      nextDue = addMonths(nextDue, 1, l.day);
    }
    return remaining === l.remaining ? l : { ...l, nextDue, remaining };
  });
  return { transactions: created, loans: updated };
}

// ---------- Bugete ----------
export function budgetStatus(transactions, budgets, key, profile) {
  const spent = new Map(byCategory(transactions, key, profile).map((x) => [x.category, x.total]));
  return Object.entries(budgets || {})
    .filter(([, limit]) => limit > 0)
    .map(([category, limit]) => {
      const s = spent.get(category) || 0;
      return { category, limit, spent: s, pct: s / limit };
    })
    .sort((a, b) => b.pct - a.pct);
}

// ---------- 50/30/20 ----------
export function rule503020(transactions, categories, key, profile = 'personal') {
  const groupOf = new Map(categories.map((c) => [c.id, c.group]));
  const { income } = monthTotals(transactions, key, profile);
  let needs = 0;
  let wants = 0;
  let saved = 0;
  for (const t of byProfile(transactions, profile)) {
    if (t.type !== 'expense' || monthKey(t.date) !== key) continue;
    const g = groupOf.get(t.category) || 'want';
    if (g === 'need') needs += t.amount;
    else if (g === 'save') saved += t.amount;
    else wants += t.amount;
  }
  // Ce n-ai cheltuit din venit e tot economie.
  const leftover = Math.max(0, income - needs - wants - saved);
  const savings = saved + leftover;
  const pct = (x) => (income > 0 ? x / income : 0);
  return {
    income,
    needs: round2(needs),
    wants: round2(wants),
    savings: round2(savings),
    pctNeeds: pct(needs),
    pctWants: pct(wants),
    pctSavings: pct(savings),
    targets: { needs: income * 0.5, wants: income * 0.3, savings: income * 0.2 },
  };
}

// ---------- Obiective ----------
export function monthsUntil(fromISO, deadlineISO) {
  const a = parseISO(fromISO);
  const b = parseISO(deadlineISO);
  let m = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  if (b.getDate() < a.getDate()) m -= 1;
  return m;
}

export function goalMonthlyNeeded(goal, today) {
  const remaining = Math.max(0, goal.target - (goal.saved || 0));
  if (remaining === 0) return 0;
  if (!goal.deadline) return null;
  const months = Math.max(1, monthsUntil(today, goal.deadline));
  return Math.ceil(remaining / months);
}

// ---------- Taxe SRL ----------
export const DEFAULT_TAX = {
  microRate: 1, // % din venituri
  microThresholdEur: 100000,
  dividendRate: 16, // %
  cassRate: 10, // %
  minWage: 4050, // lei, salariul minim brut
  eurRate: 5.1,
};

export function quarterOf(iso) {
  return Math.floor((parseISO(iso).getMonth()) / 3) + 1;
}

/** Termenul de plată pentru impozitul micro: 25 a lunii de după trimestru; T4 → 25 martie anul următor. */
export function microDueDate(year, quarter) {
  if (quarter === 4) return `${year + 1}-03-25`;
  return `${year}-${pad(quarter * 3 + 1)}-25`;
}

/** CASS pe dividende: sumă fixă pe praguri de 6 / 12 / 24 salarii minime. */
export function cassOnDividends(gross, tax = DEFAULT_TAX) {
  const sm = tax.minWage;
  const r = tax.cassRate / 100;
  if (gross < 6 * sm) return 0;
  if (gross < 12 * sm) return round2(6 * sm * r);
  if (gross < 24 * sm) return round2(12 * sm * r);
  return round2(24 * sm * r);
}

export function firmYear(transactions, categories, year, tax = DEFAULT_TAX) {
  const taxCats = new Set(categories.filter((c) => c.isTax).map((c) => c.id));
  const quarters = [1, 2, 3, 4].map((q) => ({ q, revenue: 0, expense: 0 }));
  for (const t of transactions) {
    if (t.profile !== 'firma' || !t.date.startsWith(String(year))) continue;
    const q = quarters[quarterOf(t.date) - 1];
    if (t.type === 'income') q.revenue += t.amount;
    else if (!taxCats.has(t.category)) q.expense += t.amount;
  }
  const rate = tax.microRate / 100;
  for (const q of quarters) {
    q.revenue = round2(q.revenue);
    q.expense = round2(q.expense);
    q.microTax = round2(q.revenue * rate);
    q.due = microDueDate(year, q.q);
  }
  const revenue = round2(quarters.reduce((s, q) => s + q.revenue, 0));
  const expense = round2(quarters.reduce((s, q) => s + q.expense, 0));
  const microTax = round2(quarters.reduce((s, q) => s + q.microTax, 0));
  const profit = round2(revenue - expense - microTax);
  const dividendGross = Math.max(0, profit);
  const dividendTax = round2(dividendGross * (tax.dividendRate / 100));
  const cass = cassOnDividends(dividendGross, tax);
  const netToYou = round2(dividendGross - dividendTax - cass);
  const revenueEur = revenue / (tax.eurRate || 1);
  return {
    year,
    quarters,
    revenue,
    expense,
    microTax,
    profit,
    dividendGross,
    dividendTax,
    cass,
    netToYou,
    revenueEur: round2(revenueEur),
    thresholdPct: revenueEur / tax.microThresholdEur,
  };
}

// ---------- Retrageri din firmă (dividende) ----------
// O retragere: { id, date, gross, tax, net }. Banii neți ajung la Personal ca venit „Dividende”.

/** Impozitul pe dividende se plătește până pe 25 a lunii următoare plății. */
export function dividendTaxDue(dateISO) {
  return dateInMonth(addMonths(`${dateISO.slice(0, 7)}-01`, 1), 25);
}

export function withdrawalsInYear(withdrawals, year) {
  return (withdrawals || []).filter((w) => w.date.startsWith(String(year)));
}

/**
 * Calculul pentru o retragere. `amount` e brut (din firmă) sau net (în mână), după `mode`.
 * `grossSoFar` = dividendele brute deja retrase în anul respectiv (pentru pragurile CASS).
 */
export function dividendCalc(amount, { mode = 'gross', grossSoFar = 0, tax = DEFAULT_TAX } = {}) {
  const rate = tax.dividendRate / 100;
  const gross = round2(mode === 'net' ? amount / (1 - rate) : amount);
  const divTax = round2(gross * rate);
  const net = round2(gross - divTax);
  const cassBefore = cassOnDividends(grossSoFar, tax);
  const cassAfter = cassOnDividends(grossSoFar + gross, tax);
  const extraCass = round2(cassAfter - cassBefore);
  // Pragul CASS următor: cât mai poți retrage fără să sari în pragul următor
  const sm = tax.minWage;
  const nextThreshold = [6, 12, 24].map((k) => k * sm).find((t) => t > grossSoFar + gross);
  return {
    gross, tax: divTax, net, cassYear: cassAfter, extraCass, inHand: round2(net - extraCass),
    toNextCassThreshold: nextThreshold ? round2(nextThreshold - grossSoFar - gross) : null,
  };
}

/** Cât mai poți retrage în anul `year`: profitul estimat până acum minus ce ai retras deja. */
export function availableToWithdraw(transactions, categories, withdrawals, year, tax = DEFAULT_TAX) {
  const fy = firmYear(transactions, categories, year, tax);
  const taken = withdrawalsInYear(withdrawals, year).reduce((s, w) => s + w.gross, 0);
  return { profit: fy.profit, taken: round2(taken), available: round2(Math.max(0, fy.profit - taken)) };
}

// ---------- Parsare / formatare ----------
/** Acceptă „12,50”, „1.200,5”, „1200.5”, „1 200”. */
export function parseAmount(text) {
  if (typeof text === 'number') return text;
  let s = String(text || '').trim().replace(/\s|lei|ron/gi, '');
  if (!s) return NaN;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > -1 && lastDot > -1) {
    // Separatorul care apare ultimul e cel zecimal.
    if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (lastComma > -1) {
    s = s.replace(',', '.');
  } else if (lastDot > -1 && /^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  }
  const n = Number(s);
  return Number.isFinite(n) ? round2(n) : NaN;
}
