import { addDays, availableToWithdraw, byProfile, dateInMonth, monthKey, monthTotals, firmYear, quarterOf, DEFAULT_TAX, monthSummary, shiftMonthKey } from '../calc.js';
import { freeUntilSalary, upcoming, overduePlanned, recommendations, detectHabits, salaryConfigured, salaryPrompt, salaryFor, revenuePrompt } from '../advice.js';
import { lei, shortDate, esc, monthLabel } from '../format.js';
import { card, cat, eventRow, txRow, stat, emptyList, linkBtn } from './common.js';

const TONE_IC = { warn: '⚠️', info: '💡', good: '🌱' };

function salaryAsk(s, today) {
  const askKey = salaryPrompt(s, today);
  if (!askKey) return '';
  const payDay = `${Number(dateInMonth(`${askKey}-01`, s.settings.salaryDay || 1).slice(8))} ${monthLabel(askKey, { year: false })}`;
  const est = salaryFor(s.settings, askKey);
  const q = askKey === monthKey(today)
    ? `Ce salariu încasezi luna aceasta, pe ${payDay}?`
    : `E ultima zi a lunii. Ce salariu încasezi pe ${payDay}?`;
  return `<section class="card salary-ask"><form data-form="salary-plan" data-month="${askKey}">
    <p class="salary-q">💼 ${q}</p>
    <div class="salary-row">
      <input name="amount" inputmode="decimal" autocomplete="off" placeholder="${est.amount > 0 ? `ex. ${est.amount}` : 'suma netă'}" aria-label="Salariul net (lei)">
      <button class="btn primary">Salvează</button>
    </div>
    <p class="hint">Din el calculez cât îți rămâne până la salariul următor.</p>
  </form></section>`;
}

function revenueAsk(s, today) {
  const key = revenuePrompt(s, today);
  if (!key) return '';
  return `<section class="card salary-ask"><form data-form="revenue-month" data-month="${key}">
    <p class="salary-q">🧾 Cât a încasat firma în total în ${monthLabel(key, { year: false })}?</p>
    <div class="salary-row">
      <input name="amount" inputmode="decimal" autocomplete="off" placeholder="suma totală" aria-label="Încasări (lei)">
      <button class="btn primary">Salvează</button>
    </div>
    <button type="button" class="btn ghost small" data-act="revenue-none" data-arg="${key}">N-am încasat nimic</button>
    <p class="hint">Din încasări calculez impozitul micro, profitul și cât poți retrage.</p>
  </form></section>`;
}

function personalHero(s, today) {
  const fs = freeUntilSalary(s, today);
  const neg = fs.free < 0;
  return `<section class="hero ${neg ? 'neg' : ''}">
    <span class="hero-l">Liber până pe ${shortDate(fs.next)}${salaryConfigured(s.settings) ? '' : ' (sfârșit de lună)'}</span>
    <span class="hero-v">${lei(fs.free)}</span>
    <span class="hero-sub">${neg ? 'Plățile care urmează depășesc ce ai' : `≈ ${lei(fs.perDay)} pe zi · ${fs.daysLeft} ${fs.daysLeft === 1 ? 'zi' : 'zile'}`}</span>
    <div class="hero-break">
      <span>Venit ${lei(fs.income + fs.expectedIncome)}${fs.salaryPending ? '*' : ''}</span>
      <span>Cheltuit ${lei(fs.spent)}</span>
      <span>De plătit ${lei(fs.obligations)}</span>
    </div>
    ${fs.salaryPending ? '<span class="hero-note">* include salariul așteptat, încă neînregistrat</span>' : ''}
  </section>`;
}

function firmHero(s, today) {
  const tax = { ...DEFAULT_TAX, ...s.settings.tax };
  const year = Number(today.slice(0, 4));
  const m = monthTotals(s.transactions, monthKey(today), 'firma');
  const prevKey = monthKey(addDays(`${monthKey(today)}-01`, -1));
  const prev = monthTotals(s.transactions, prevKey, 'firma');
  const av = availableToWithdraw(s.transactions, s.categories, s.withdrawals, year, tax);
  const q = firmYear(s.transactions, s.categories, year, tax).quarters[quarterOf(today) - 1];
  return `<section class="hero firm-hero">
    <span class="hero-l">Poți retrage în ${year} (estimat)</span>
    <span class="hero-v">${lei(av.available)}</span>
    <span class="hero-sub">Profit până acum ${lei(av.profit)} · retras ${lei(av.taken)}</span>
    <div class="hero-break">
      <span>${monthLabel(prevKey, { year: false })}: încasat ${lei(prev.income)}</span>
      <span>Luna aceasta: cheltuit ${lei(m.expense)}</span>
      <span>Impozit micro T${q.q}: ${lei(q.microTax)}</span>
    </div>
    <button type="button" class="btn hero-btn" data-act="go" data-arg="retrageri">💸 Retrage bani</button>
  </section>`;
}

function totalCards(s, today) {
  const fs = freeUntilSalary(s, today);
  const av = availableToWithdraw(s.transactions, s.categories, s.withdrawals, Number(today.slice(0, 4)), { ...DEFAULT_TAX, ...s.settings.tax });
  return `<div class="acc-cards">
    <button type="button" class="acc-card acc-personal" data-act="profile" data-arg="personal">
      <span class="acc-card-l">👤 Personal</span><span class="acc-card-v">${lei(fs.free)}</span><span class="acc-card-s">liber până pe ${shortDate(fs.next)}</span></button>
    <button type="button" class="acc-card acc-firma" data-act="profile" data-arg="firma">
      <span class="acc-card-l">🏢 ${esc(s.settings.firmName || 'Firmă')}</span><span class="acc-card-v">${lei(av.available)}</span><span class="acc-card-s">de retras în ${today.slice(0, 4)}</span></button>
  </div>`;
}

/** În primele 7 zile ale lunii: rezumatul lunii trecute e gata. „Am înțeles” îl ascunde. */
function summaryCard(s, today, profile) {
  if (Number(today.slice(8, 10)) > 7) return '';
  const key = shiftMonthKey(monthKey(today), -1);
  const id = `summary-${key}`;
  if ((s.dismissed || []).includes(id)) return '';
  const sum = monthSummary(s, key, profile);
  if (!sum.income && !sum.expense && !sum.saved) return '';
  const month = monthLabel(key, { year: false });
  return `<section class="card">
    <div class="summary-card"><span class="sc-ic">📊</span>
      <div class="sc-body"><p class="sc-title">Rezumatul lunii ${month} e gata</p>
        <p class="sc-sub">Venit ${lei(sum.income)} · Cheltuit ${lei(sum.expense)} · Rămas ${lei(sum.left)}</p></div></div>
    <div class="rec-acts"><button type="button" class="btn small primary" data-act="open-summary" data-arg="${key}">Vezi rezumatul</button>
      <button type="button" class="btn small ghost" data-act="dismiss" data-arg="${id}">Am înțeles</button></div>
  </section>`;
}

export function render({ s, profile, today, ui }) {
  const parts = [];
  if (profile === 'personal') parts.push(salaryAsk(s, today), personalHero(s, today));
  if (profile === 'firma') parts.push(revenueAsk(s, today), firmHero(s, today));
  if (profile === 'all') parts.push(salaryAsk(s, today), revenueAsk(s, today), totalCards(s, today));

  parts.push(summaryCard(s, today, profile));

  // 2. Recomandări
  const recs = recommendations(s, today, profile, { habits: false, limit: 2 });
  if (recs.length) {
    parts.push(`<section class="recs">${recs.map((r) => `<article class="rec ${r.tone}">
      <span class="rec-ic">${TONE_IC[r.tone]}</span>
      <div class="rec-body"><p>${esc(r.text)}</p>
        <div class="rec-acts">${(r.actions || []).map((a) => `<button type="button" class="btn small primary" data-act="${a.act}" data-arg="${esc(a.arg || '')}">${esc(a.label)}</button>`).join('')}
          <button type="button" class="btn small ghost" data-act="dismiss" data-arg="${esc(r.id)}">Am înțeles</button></div>
      </div>
    </article>`).join('')}</section>`);
  }

  // 3. Plăți planificate trecute, de confirmat
  const overdue = overduePlanned(s, today, profile);
  if (overdue.length) {
    parts.push(card('De confirmat', `<ul class="list">${overdue.map((p) => `<li class="row">
      <span class="row-ic">📌</span>
      <span class="row-main"><span class="row-title">${esc(p.name)}</span><span class="row-sub">${p.date === today ? 'e azi' : `era pe ${shortDate(p.date)}`} · ${lei(p.amount)}</span></span>
      <span class="row-btns"><button type="button" class="btn small primary" data-act="planned-paid" data-arg="${p.id}">Plătit</button>
      <button type="button" class="btn small ghost" data-act="planned-skip" data-arg="${p.id}">Nu</button></span>
    </li>`).join('')}</ul>`));
  }

  // 4. Ce urmează
  // Plățile planificate de azi stau deja în „De confirmat”, nu le arăta de două ori.
  const ev = upcoming(s, today, addDays(today, 30), profile).filter((e) => !(e.kind === 'planned' && e.date <= today));
  // O singură întrebare despre obiceiuri odată, ca să nu te bombardeze.
  const habit = detectHabits(s, today).find((h) => profile === 'all' || h.profile === profile);
  const habitHtml = habit ? `<div class="habit-ask">
      <p>🔎 Am observat că plătești lunar <b>${esc(habit.name || cat(s, habit.category).name)}</b> (cam ${lei(habit.amount)}, pe la data de ${habit.day}). Îl adaug aici?</p>
      <div class="rec-acts"><button type="button" class="btn small primary" data-act="habit-yes" data-arg="${esc(habit.key)}">Da, adaugă</button>
      <button type="button" class="btn small ghost" data-act="habit-no" data-arg="${esc(habit.key)}">Nu</button></div>
    </div>` : '';
  const shown = ui.allUpcoming ? ev : ev.slice(0, 5);
  const more = ev.length > 5
    ? `<button type="button" class="btn ghost wide" data-act="toggle-upcoming">${ui.allUpcoming ? 'Arată mai puțin' : `Vezi toate (${ev.length})`}</button>` : '';
  parts.push(card('Ce urmează',
    habitHtml + (ev.length ? `<ul class="list">${shown.map((e) => eventRow(e, { showProfile: profile === 'all', today })).join('')}</ul>${more}`
      : emptyList('Nimic programat. Adaugă abonamentele și plățile pe care le știi dinainte.')),
    { id: 'upcoming', action: linkBtn('+ Planifică', 'open-add', 'planned') }));

  // 5. Luna aceasta + ultimele tranzacții
  const recent = byProfile(s.transactions, profile)
    .slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, 5);
  parts.push(card('Ultimele tranzacții', `
    ${recent.length ? `<ul class="list">${recent.map((t) => txRow(s, t, { showProfile: profile === 'all' })).join('')}</ul>` : emptyList('Nicio tranzacție încă. Apasă + ca să adaugi.')}`,
  { action: linkBtn('Vezi toate', 'go', 'statistici') }));

  return parts.join('');
}
