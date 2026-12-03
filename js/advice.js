// „Ce urmează”, obiceiuri și recomandări – reguli simple, funcții pure.
import {
  addDays, addMonths, byProfile, budgetStatus, daysBetween, dateInMonth, firmYear,
  goalMonthlyNeeded, monthKey, monthsUntil, parseISO, round2, subOccurrences, shiftMonthKey,
  loanOccurrences, loanInfo, loansSummary, cassOnDividends, dividendTaxDue, withdrawalsInYear,
  availableToWithdraw,
  DEFAULT_TAX,
} from './calc.js';
import { lei, shortDate, pct } from './format.js';

const firstOfMonth = (iso) => `${iso.slice(0, 7)}-01`;
const incl = (profile, p) => profile === 'all' || profile === p;

// ---------- Salariu (variabil, introdus lunar) ----------
const salaryPlan = (settings) => settings.salaryByMonth || {};

export function salaryConfigured(settings) {
  return settings.salaryDay >= 1 && (settings.salary > 0 || Object.values(salaryPlan(settings)).some((v) => v > 0));
}

/**
 * Salariul care se încasează în luna `key` (YYYY-MM).
 * Dacă nu l-ai introdus încă, se folosește ultimul introdus (sau salariul obișnuit), marcat ca estimat.
 */
export function salaryFor(settings, key) {
  const plan = salaryPlan(settings);
  if (plan[key] > 0) return { amount: plan[key], estimated: false };
  const prev = Object.keys(plan).filter((k) => k < key && plan[k] > 0).sort().pop();
  return { amount: prev ? plan[prev] : settings.salary || 0, estimated: true };
}

/**
 * Pentru ce lună să te întrebe aplicația de salariu (sau null):
 * - în ultima zi a lunii: salariul de luna viitoare, dacă nu l-ai introdus;
 * - dacă ai ratat ultima zi: salariul lunii curente, cât timp nu e introdus și nici încasat.
 */
export function salaryPrompt(state, today) {
  const plan = salaryPlan(state.settings);
  const cur = monthKey(today);
  const next = shiftMonthKey(cur, 1);
  const d = parseISO(today);
  const lastDay = d.getDate() === new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  if (lastDay && !(plan[next] > 0)) return next;
  const received = state.transactions.some((t) => t.profile === 'personal' && t.type === 'income' && t.category === 'salariu' && monthKey(t.date) === cur);
  if (!(plan[cur] > 0) && !received) return cur;
  return null;
}

/** Ultima zi de salariu (<= azi) și următoarea (> azi). Fără salariu setat: luna calendaristică. */
export function payPeriod(settings, today) {
  if (!salaryConfigured(settings)) {
    const start = firstOfMonth(today);
    return { start, next: addMonths(start, 1) };
  }
  const day = settings.salaryDay;
  const thisMonth = dateInMonth(today, day);
  if (thisMonth <= today) {
    return { start: thisMonth, next: dateInMonth(addMonths(firstOfMonth(today), 1), day) };
  }
  return { start: dateInMonth(addMonths(firstOfMonth(today), -1), day), next: thisMonth };
}

/**
 * Luna pentru care să întrebe cât a încasat firma (sau null): luna trecută,
 * începând cu prima zi a lunii curente, cât timp n-ai introdus nicio încasare pe ea.
 */
export function revenuePrompt(state, today) {
  const prev = shiftMonthKey(monthKey(today), -1);
  if ((state.settings.revenueNone || {})[prev]) return null;
  const has = state.transactions.some((t) => t.profile === 'firma' && t.type === 'income' && monthKey(t.date) === prev);
  return has ? null : prev;
}

// ---------- Obiceiuri ----------
export function habitKey(t) {
  const note = String(t.note || '').toLowerCase().replace(/\d+/g, '').replace(/\s+/g, ' ').trim();
  return `${t.profile}|${t.category}|${note}`;
}

const median = (arr) => {
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * O cheltuială e „obicei” dacă apare exact o dată pe lună, 3 luni la rând
 * (terminând luna aceasta sau luna trecută), cu sume asemănătoare (±25%).
 */
export function detectHabits(state, today) {
  const known = new Set((state.habits || []).map((h) => h.key));
  const groups = new Map();
  for (const t of state.transactions) {
    if (t.type !== 'expense' || t.subId || t.planId) continue;
    const k = habitKey(t);
    if (known.has(k)) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(t);
  }
  const cur = monthKey(today);
  const out = [];
  for (const [key, txs] of groups) {
    const perMonth = new Map();
    for (const t of txs) {
      const m = monthKey(t.date);
      if (!perMonth.has(m)) perMonth.set(m, []);
      perMonth.get(m).push(t);
    }
    for (const end of [cur, shiftMonthKey(cur, -1)]) {
      const months = [shiftMonthKey(end, -2), shiftMonthKey(end, -1), end];
      if (!months.every((m) => perMonth.get(m)?.length === 1)) continue;
      const picked = months.map((m) => perMonth.get(m)[0]);
      const amounts = picked.map((t) => t.amount);
      const med = median(amounts);
      if (!amounts.every((a) => Math.abs(a - med) <= med * 0.25)) continue;
      const last = picked[2];
      out.push({
        key,
        profile: last.profile,
        category: last.category,
        name: last.note || '',
        amount: Math.round(med),
        day: Math.round(median(picked.map((t) => parseISO(t.date).getDate()))),
      });
      break;
    }
  }
  return out;
}

// ---------- Ce urmează ----------
/**
 * Evenimentele dintre from și to (inclusiv), sortate după dată.
 * kind: salary | sub | loan | planned | habit | tax. sign: +1 venit, −1 plată.
 */
export function upcoming(state, from, to, profile) {
  const ev = [];
  const { settings } = state;

  for (const s of byProfile(state.subscriptions, profile)) {
    if (s.active === false) continue;
    for (const d of subOccurrences(s, from, to)) {
      ev.push({ date: d, kind: 'sub', title: s.name, amount: s.amount, sign: -1, profile: s.profile, ref: s.id, yearly: s.cycle === 'yearly' });
    }
  }

  for (const l of byProfile(state.loans || [], profile)) {
    for (const d of loanOccurrences(l, from, to)) {
      ev.push({ date: d, kind: 'loan', title: `Rată ${l.name}`, amount: l.payment, sign: -1, profile: l.profile, ref: l.id });
    }
  }

  for (const p of byProfile(state.planned || [], profile)) {
    if (p.done) continue;
    if (p.date >= from && p.date <= to) {
      ev.push({ date: p.date, kind: 'planned', title: p.name, amount: p.amount, sign: -1, profile: p.profile, ref: p.id });
    }
  }

  for (const h of byProfile(state.habits || [], profile)) {
    if (h.status !== 'confirmed') continue;
    let m = firstOfMonth(from);
    while (m <= to) {
      const d = dateInMonth(m, h.day);
      const paid = state.transactions.some((t) => t.type === 'expense' && monthKey(t.date) === monthKey(m) && habitKey(t) === h.key);
      if (d >= from && d <= to && !paid) {
        ev.push({ date: d, kind: 'habit', title: h.name || h.categoryName || 'Plată lunară', amount: h.amount, sign: -1, profile: h.profile, ref: h.id });
      }
      m = addMonths(m, 1);
    }
  }

  if (incl(profile, 'personal') && salaryConfigured(settings)) {
    let m = firstOfMonth(from);
    while (m <= to) {
      const d = dateInMonth(m, settings.salaryDay);
      const sal = salaryFor(settings, monthKey(d));
      if (d >= from && d <= to && sal.amount > 0) ev.push({ date: d, kind: 'salary', title: sal.estimated ? 'Salariu (estimat)' : 'Salariu', amount: sal.amount, sign: 1, profile: 'personal', estimated: sal.estimated });
      m = addMonths(m, 1);
    }
  }

  if (incl(profile, 'firma')) {
    const tax = { ...DEFAULT_TAX, ...settings.tax };
    const y0 = parseISO(from).getFullYear();
    for (const y of [y0 - 1, y0, y0 + 1]) {
      const fy = firmYear(state.transactions, state.categories, y, tax);
      for (const q of fy.quarters) {
        if (q.microTax > 0 && q.due >= from && q.due <= to) {
          ev.push({ date: q.due, kind: 'tax', title: `Impozit micro T${q.q} ${y}`, amount: q.microTax, sign: -1, profile: 'firma', q: q.q, year: y });
        }
      }
    }
    for (const w of state.withdrawals || []) {
      const due = dividendTaxDue(w.date);
      if (w.tax > 0 && due >= from && due <= to) {
        ev.push({ date: due, kind: 'tax', title: 'Impozit pe dividende', amount: w.tax, sign: -1, profile: 'firma', ref: w.id });
      }
    }
  }

  if (incl(profile, 'personal')) {
    const tax = { ...DEFAULT_TAX, ...settings.tax };
    const years = new Set((state.withdrawals || []).map((w) => Number(w.date.slice(0, 4))));
    for (const y of years) {
      const due = `${y + 1}-05-25`;
      const gross = withdrawalsInYear(state.withdrawals, y).reduce((s, w) => s + w.gross, 0);
      const cass = cassOnDividends(gross, tax);
      if (cass > 0 && due >= from && due <= to) {
        ev.push({ date: due, kind: 'tax', title: `CASS pe dividende ${y}`, amount: cass, sign: -1, profile: 'personal', personalTax: true });
      }
    }
  }

  return ev.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.sign - b.sign));
}

export function overduePlanned(state, today, profile) {
  return byProfile(state.planned || [], profile).filter((p) => !p.done && p.date <= today);
}

/** Cât îți rămâne liber (personal) până la următorul salariu. */
export function freeUntilSalary(state, today) {
  const { settings } = state;
  const { start, next } = payPeriod(settings, today);
  let income = 0;
  let spent = 0;
  let salaryIn = false;
  for (const t of state.transactions) {
    if (t.profile !== 'personal' || t.date < start || t.date > today) continue;
    if (t.type === 'income') {
      income += t.amount;
      if (t.category === 'salariu') salaryIn = true;
    } else spent += t.amount;
  }
  const expectedIncome = salaryConfigured(settings) && !salaryIn ? salaryFor(settings, monthKey(start)).amount : 0;
  const salaryPending = expectedIncome > 0;
  const list = upcoming(state, today, addDays(next, -1), 'personal').filter((e) => e.sign < 0);
  const obligations = list.reduce((s, e) => s + e.amount, 0);
  const free = round2(income + expectedIncome - spent - obligations);
  const daysLeft = Math.max(1, daysBetween(today, next));
  return {
    start, next, income: round2(income), expectedIncome, spent: round2(spent),
    obligations: round2(obligations), list, free, daysLeft,
    perDay: free > 0 ? Math.floor(free / daysLeft) : 0, salaryPending,
  };
}

// ---------- Recomandări ----------
const catName = (state, id) => state.categories.find((c) => c.id === id)?.name || id;

/**
 * E timpul pentru backup? Da, dacă ultimul are cel puțin 30 de zile,
 * sau dacă n-ai făcut niciunul și prima înregistrare are cel puțin 7 zile.
 */
export function backupReminder(state, today) {
  if (state.lastBackup) {
    const days = daysBetween(state.lastBackup, today);
    return days >= 30 ? { never: false, days } : null;
  }
  let first = null;
  for (const t of state.transactions) if (!first || t.date < first) first = t.date;
  return first && daysBetween(first, today) >= 7 ? { never: true, days: null } : null;
}

export function recommendations(state, today, profile, { limit = 3, habits = true } = {}) {
  const recs = [];
  const add = (priority, r) => recs.push({ priority, ...r });
  const dismissed = new Set(state.dismissed || []);
  const personal = incl(profile, 'personal');
  const firm = incl(profile, 'firma');

  if (!state.transactions.length && !state.subscriptions.length) {
    add(90, {
      id: 'start', tone: 'info',
      text: 'Începe cu abonamentele și plățile pe care le știi dinainte. Apoi adaugă cheltuielile pe măsură ce le faci.',
      actions: [{ label: 'Adaugă abonament', act: 'open-add', arg: 'sub' }],
    });
  }

  // Backup: datele stau doar pe telefon. Apare în toate conturile; „Am înțeles” îl ascunde până luna viitoare.
  const backup = backupReminder(state, today);
  if (backup) {
    add(12, {
      id: `backup-${state.lastBackup || 'niciodata'}-${monthKey(today)}`, tone: 'warn',
      text: backup.never
        ? 'N-ai făcut încă niciun backup. Datele stau doar pe telefon: dacă îl pierzi sau ștergi aplicația, se pierd. Salvează un backup în iCloud Drive.'
        : `Ultimul backup e de acum ${backup.days} zile. Fă unul nou, ca să nu pierzi ce ai adăugat de atunci.`,
      actions: [{ label: 'Fă backup acum', act: 'export-backup' }],
    });
  }

  let fs = null;
  if (personal) {
    fs = freeUntilSalary(state, today);
    if (fs.salaryPending && fs.expectedIncome > 0 && today >= fs.start && state.transactions.length) {
      add(15, {
        id: `salary-${fs.start}`, tone: 'info',
        text: `Ai încasat salariul de ${lei(salaryFor(state.settings, monthKey(fs.start)).amount)}? Adaugă-l ca să știu exact cât îți rămâne.`,
        actions: [{ label: 'Adaugă salariul', act: 'add-salary' }],
      });
    }
    if (fs.free < 0) {
      add(10, {
        id: `minus-${fs.next}`, tone: 'warn',
        text: `După plățile care urmează până pe ${shortDate(fs.next)} ești pe minus cu ${lei(-fs.free)}. Amână o cheltuială sau folosește din economii.`,
        actions: [{ label: 'Vezi ce urmează', act: 'scroll', arg: 'upcoming' }],
      });
    }

    // Credite: grad de îndatorare (BNR: rate sub 40% din venitul net)
    const rates = loansSummary(state.loans, 'personal').monthly;
    const salary = salaryFor(state.settings, monthKey(today)).amount;
    if (rates > 0 && salary > 0 && rates / salary > 0.4) {
      add(22, {
        id: `datorii-${monthKey(today)}`, tone: 'warn',
        text: `Ratele la credite (${lei(rates)}) sunt ${pct(rates / salary)} din salariu. Peste 40% e mult: evită credite noi și pune deoparte un fond de urgență.`,
      });
    }
  }

  // Credite care se termină curând: banii eliberați pot merge la un obiectiv
  for (const l of byProfile(state.loans || [], profile)) {
    const info = loanInfo(l);
    if (info.done || info.remaining > 3) continue;
    const goal = (state.goals || []).find((g) => (g.profile || 'personal') === l.profile && g.target > (g.saved || 0));
    const freedFrom = addMonths(info.endDate, 1, l.day);
    add(50, {
      id: `loan-end-${l.id}`, tone: 'good',
      text: `Mai ai ${info.remaining === 1 ? 'o singură rată' : `${info.remaining} rate`} la «${l.name}». Din ${shortDate(freedFrom)} ai ${lei(l.payment)} în plus pe lună${goal ? `: pune-i la «${goal.name}» și ajungi mult mai repede la țintă` : ''}.`,
    });
  }

  // Bugete
  const key = monthKey(today);
  const d = parseISO(today);
  const daysLeftMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate();
  for (const p of ['personal', 'firma']) {
    if (!incl(profile, p)) continue;
    for (const b of budgetStatus(state.transactions, state.budgets?.[p], key, p)) {
      if (b.pct >= 1) {
        add(20, {
          id: `bud-over-${p}-${b.category}-${key}`, tone: 'warn',
          text: `Ai depășit bugetul la ${catName(state, b.category)}: ${lei(b.spent)} din ${lei(b.limit)}.`,
        });
      } else if (b.pct >= 0.9) {
        add(55, {
          id: `bud-90-${p}-${b.category}-${key}`, tone: 'warn',
          text: `Ai folosit ${pct(b.pct)} din bugetul pentru ${catName(state, b.category)} și mai sunt ${daysLeftMonth} zile din lună.`,
        });
      }
    }
  }

  // Plăți mari care vin (în 1–12 luni): pune deoparte lunar
  const ahead = upcoming(state, addDays(today, 30), addDays(today, 365), profile)
    .filter((e) => e.sign < 0 && (e.kind === 'planned' || (e.kind === 'sub' && e.yearly)) && e.amount >= 300);
  if (ahead.length) {
    const e = ahead[0];
    const months = Math.max(1, monthsUntil(today, e.date));
    add(30, {
      id: `ahead-${e.kind}-${e.ref}-${e.date}`, tone: 'info',
      text: `Pe ${shortDate(e.date)} vine ${e.title} (${lei(e.amount)}). Pune deoparte ${lei(Math.ceil(e.amount / months))}/lună de acum.`,
    });
  }

  // Abonamente anuale care se reînnoiesc curând
  for (const e of upcoming(state, addDays(today, 1), addDays(today, 14), profile)) {
    if (e.kind === 'sub' && e.yearly) {
      add(45, {
        id: `yearly-${e.ref}-${e.date}`, tone: 'info',
        text: `«${e.title}» se reînnoiește pe ${shortDate(e.date)} (${lei(e.amount)}/an). Îl mai folosești?`,
        actions: [{ label: 'Vezi abonamente', act: 'go', arg: 'abonamente' }],
      });
    }
  }

  // Firmă: impozit micro și plafon
  if (firm) {
    for (const e of upcoming(state, today, addDays(today, 45), 'firma')) {
      if (e.kind !== 'tax') continue;
      add(daysBetween(today, e.date) <= 10 ? 12 : 35, {
        id: `tax-${e.title}`, tone: 'info',
        text: `Firma: pune deoparte ${lei(e.amount)} pentru impozitul micro pe T${e.q} ${e.year}, de plătit până pe ${shortDate(e.date)}.`,
      });
    }
    const av = availableToWithdraw(state.transactions, state.categories, state.withdrawals, d.getFullYear(), { ...DEFAULT_TAX, ...state.settings.tax });
    if (av.available >= 1000 && profile === 'firma') {
      add(45, {
        id: `retrage-${monthKey(today)}`, tone: 'good',
        text: `Firma are un profit estimat de ${lei(av.available)} încă neretras în ${d.getFullYear()}. Poți retrage o parte ca dividende (se poate și trimestrial). Vezi cât îți rămâne în mână.`,
        actions: [{ label: 'Calculează retragerea', act: 'go', arg: 'retrageri' }],
      });
    }
    const fy = firmYear(state.transactions, state.categories, d.getFullYear(), { ...DEFAULT_TAX, ...state.settings.tax });
    if (fy.thresholdPct >= 0.8) {
      add(25, {
        id: `prag-${fy.year}-${fy.thresholdPct >= 1 ? 'peste' : '80'}`, tone: 'warn',
        text: fy.thresholdPct >= 1
          ? `Firma a depășit plafonul de microîntreprindere (${pct(fy.thresholdPct)}). Vorbește cu contabilul despre trecerea la impozit pe profit.`
          : `Firma a atins ${pct(fy.thresholdPct)} din plafonul de microîntreprindere pe ${fy.year}. Discută cu contabilul din timp.`,
      });
    }
  }

  // Obiective
  if (personal && fs && fs.free > 0) {
    // Obiectivele la care ai pus deja bani de la ultimul salariu nu mai apar.
    const fedThisPeriod = new Set(state.transactions.filter((t) => t.goalId && t.date >= fs.start).map((t) => t.goalId));
    const goals = (state.goals || []).filter((g) => (g.profile || 'personal') === 'personal' && (g.saved || 0) < g.target && !fedThisPeriod.has(g.id))
      .sort((a, b) => (a.deadline || '9999') < (b.deadline || '9999') ? -1 : 1);
    if (goals.length) {
      const g = goals[0];
      const need = goalMonthlyNeeded(g, today);
      const put = need ? Math.min(need, Math.floor(fs.free)) : Math.floor(fs.free / 2);
      const text = need == null || fs.free >= need
        ? (need == null
          ? `După plățile care urmează îți rămân ${lei(fs.free)}. Pune deoparte o parte acum, de exemplu ${lei(put)} la «${g.name}».`
          : `După plățile care urmează îți rămân ${lei(fs.free)}. Dacă pui ${lei(put)} la «${g.name}», ești pe drumul bun pentru termen.`)
        : `Îți rămân ${lei(fs.free)}, dar pentru «${g.name}» ar trebui ${lei(need)}/lună. Pune cât poți (${lei(put)}) sau mută termenul.`;
      add(40, {
        id: `goal-${g.id}-${fs.start}`, tone: 'good', text,
        actions: [{ label: `Pune ${lei(put)}`, act: 'goal-deposit', arg: `${g.id}:${put}` }],
      });
    } else if (!(state.goals || []).some((g) => (g.profile || 'personal') === 'personal' && g.target > 0) && state.transactions.length) {
      add(70, {
        id: `nogoal-${fs.start}`, tone: 'good',
        text: `Îți rămân ${lei(fs.free)} până la salariu. Stabilește o țintă pentru fondul de urgență (de obicei 3–6 luni de cheltuieli).`,
        actions: [{ label: 'Setează ținta', act: 'go', arg: 'obiective' }],
      });
    }
  }

  // Obiceiuri noi
  for (const h of habits ? detectHabits(state, today) : []) {
    if (!incl(profile, h.profile)) continue;
    const label = h.name || catName(state, h.category);
    add(60, {
      id: `habit-${h.key}`, tone: 'info',
      text: `Pare că plătești lunar «${label}» (cam ${lei(h.amount)}, pe la data de ${h.day}). Îl adaug la „Ce urmează”?`,
      actions: [
        { label: 'Da, adaugă', act: 'habit-yes', arg: h.key },
        { label: 'Nu', act: 'habit-no', arg: h.key },
      ],
      habit: h,
    });
  }

  return recs
    .filter((r) => !dismissed.has(r.id))
    .sort((a, b) => a.priority - b.priority)
    .slice(0, limit);
}
