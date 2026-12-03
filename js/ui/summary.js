// „Rezumatul lunii”: cifrele unei luni, cu cascadă, tabele și ce urmează.
import { monthSummary, monthKey, shiftMonthKey, availableToWithdraw, DEFAULT_TAX, round2 } from '../calc.js';
import { upcoming, salaryFor } from '../advice.js';
import { lei, pct, shortDate, monthLabel, esc } from '../format.js';
import { waterfall, weekBars, progress } from '../charts.js';
import { card, cat, stat, emptyList, badge } from './common.js';

const MAX_STEPS = 4; // categorii afișate separat în cascadă; restul intră la „Altele”

/** Luna arătată implicit: luna trecută (rezumatul se face după ce se termină luna). */
export function defaultMonth(today) {
  return shiftMonthKey(monthKey(today), -1);
}

function diffCell(d) {
  if (!d) return '<td class="num muted">0</td>';
  return `<td class="num ${d > 0 ? 'neg' : 'pos'}">${d > 0 ? '+' : '−'}${lei(Math.abs(d)).replace(' lei', '')}</td>`;
}

function header(sum, { label, isFirm, current }) {
  const inc = isFirm ? 'Încasări' : 'Venit';
  const leftL = isFirm ? 'Profit' : 'Rămas';
  const kept = isFirm
    ? `profitul e <b class="pos">${lei(sum.left)}</b> (${pct(sum.leftPct)})`
    : `ți-au rămas <b class="pos">${lei(sum.left)}</b> (${pct(sum.leftPct)})`;
  const lead = sum.income > 0
    ? `Din ${lei(sum.income)}${isFirm ? ' încasări' : ''} ${sum.left >= 0 ? kept : `ai cheltuit cu <b class="neg">${lei(-sum.left)}</b> mai mult decât ai încasat`}.`
    : `Nicio încasare înregistrată în ${monthLabel(sum.key, { year: false })}.`;
  const vsPrev = sum.leftPct != null && sum.prevLeftPct != null
    ? ` În ${monthLabel(sum.prevKey, { year: false })} ${isFirm ? 'fusese' : 'îți rămăsese'} ${pct(sum.prevLeftPct)}.` : '';
  return card('', `<p class="sum-acc">Rezumatul lunii · ${esc(label)}</p>
    <p class="sum-lead">${lead}${vsPrev}</p>
    <div class="stats3">${stat(inc, lei(sum.income))}${stat('Cheltuit', lei(sum.expense))}${stat(leftL, lei(sum.left), sum.left < 0 ? 'neg' : '')}</div>
    ${sum.saved > 0 ? `<p class="hint">Pe lângă asta, ai pus deoparte ${lei(sum.saved)} pentru obiective.</p>` : ''}
    ${current ? '<p class="hint">Luna e în curs: cifrele sunt până azi.</p>' : ''}`);
}

function cascade(s, sum, isFirm) {
  if (!(sum.income > 0) || !(sum.expense > 0 || sum.saved > 0)) return '';
  const spent = sum.cats.filter((c) => c.spent > 0);
  // Cel mult 7 bare, ca etichetele să încapă pe telefon.
  const max = sum.saved > 0 ? MAX_STEPS - 1 : MAX_STEPS;
  const shown = spent.length > max + 1 ? spent.slice(0, max) : spent;
  const rest = round2(spent.slice(shown.length).reduce((x, c) => x + c.spent, 0));
  const steps = [
    { label: isFirm ? 'Încasări' : 'Venit', amount: sum.income, kind: 'income' },
    ...shown.map((c) => ({ label: cat(s, c.category).name, amount: c.spent, kind: 'out' })),
    ...(rest > 0 ? [{ label: 'Altele', amount: rest, kind: 'out' }] : []),
    ...(sum.saved > 0 ? [{ label: 'Deoparte', amount: sum.saved, kind: 'save' }] : []),
    { label: sum.left < 0 ? 'Minus' : isFirm ? 'Profit' : 'Rămas', amount: sum.left, kind: 'left' },
  ];
  return card('Unde s-au dus banii, pas cu pas', waterfall(steps));
}

function categoriesTable(s, sum) {
  if (!sum.cats.length) return card('Pe categorii', emptyList('Nicio cheltuială în luna aceasta.'));
  const hasBudget = sum.cats.some((c) => c.budget);
  const prevL = monthLabel(sum.prevKey, { short: true, year: false }).replace('.', '');
  const rows = sum.cats.map((c) => {
    const k = cat(s, c.category);
    const over = c.budget && c.spent > c.budget;
    return `<tr><td>${esc(k.icon)} ${esc(k.name)}</td>
      ${hasBudget ? `<td class="num muted">${c.budget ? lei(c.budget).replace(' lei', '') : '–'}</td>` : ''}
      <td class="num${over ? ' neg' : ''}">${lei(c.spent).replace(' lei', '')}</td>${diffCell(c.diff)}</tr>`;
  }).join('');
  const totalDiff = round2(sum.expense - sum.prev.expense);
  return card('Pe categorii', `<table class="tbl sum-tbl">
    <thead><tr><th>Categorie</th>${hasBudget ? '<th class="num">Buget</th>' : ''}<th class="num">Cheltuit</th><th class="num">vs. ${prevL}</th></tr></thead>
    <tbody>${rows}<tr class="cur"><td>Total</td>${hasBudget ? '<td></td>' : ''}<td class="num">${lei(sum.expense).replace(' lei', '')}</td>${diffCell(totalDiff)}</tr></tbody>
  </table><p class="hint">Sume în lei. Roșu: mai mult decât în ${monthLabel(sum.prevKey, { year: false })} sau peste buget.</p>`);
}

function topTable(s, sum, showProfile) {
  if (!sum.top.length) return '';
  return card('Cele mai mari 5 cheltuieli', `<table class="tbl sum-tbl"><tbody>
    ${sum.top.map((t) => `<tr data-act="edit-tx" data-arg="${t.id}"><td class="muted">${shortDate(t.date)}</td>
      <td>${esc(t.note || cat(s, t.category).name)}${showProfile ? ` ${badge(t.profile)}` : ''}</td>
      <td class="num">${lei(t.amount)}</td></tr>`).join('')}
  </tbody></table>`);
}

function splitTable(s, sum) {
  if (!sum.split) return '';
  const { personal: p, firma: f } = sum.split;
  const row = (l, a, b, cls = '') => `<tr class="${cls}"><td>${l}</td><td class="num">${a}</td><td class="num">${b}</td></tr>`;
  return card('Personal și firmă, alături', `<table class="tbl sum-tbl">
    <thead><tr><th></th><th class="num">👤 Personal</th><th class="num">🏢 ${esc(s.settings.firmName || 'Firmă')}</th></tr></thead><tbody>
    ${row('Încasări', lei(p.income), lei(f.income))}
    ${row('Cheltuieli', lei(p.expense), lei(f.expense))}
    ${p.saved || f.saved ? row('Pus deoparte', lei(p.saved), lei(f.saved)) : ''}
    ${row('Rămas / profit', lei(p.left), lei(f.left), 'cur')}
  </tbody></table>`);
}

function firmCard(s, sum, firmIncome) {
  const tax = { ...DEFAULT_TAX, ...s.settings.tax };
  const year = Number(sum.key.slice(0, 4));
  const av = availableToWithdraw(s.transactions, s.categories, s.withdrawals, year, tax);
  const micro = round2(firmIncome * tax.microRate / 100);
  return card('Firma, pe scurt', `<table class="tbl sum-tbl"><tbody>
    <tr><td>Impozit micro pe luna asta (${tax.microRate}%)</td><td class="num">${lei(micro)}</td></tr>
    <tr><td>Poți retrage din firmă în ${year}</td><td class="num">${lei(av.available)}</td></tr>
  </tbody></table><p class="hint">Estimare: verifică cifrele cu contabilul.</p>`);
}

function goalsCard(sum) {
  if (!sum.goals.length) return '';
  return card('Obiective', `<ul class="sum-goals">${sum.goals.map((g) => `<li>
    <div class="line"><span>${esc(g.name)}</span><span>${g.thisMonth > 0 ? `<b class="pos">+${lei(g.thisMonth)}</b> · ` : ''}${pct(Math.min(1, g.saved / g.target))}</span></div>
    ${progress(g.saved / g.target, { tone: g.saved >= g.target ? 'good' : '' })}
    <p class="hint">${lei(g.saved)} din ${lei(g.target)}</p></li>`).join('')}</ul>`, { action: '' });
}

function nextMonth(s, sum, profile, today) {
  const nextKey = shiftMonthKey(sum.key, 1);
  const nowKey = monthKey(today);
  if (nextKey < nowKey) return '';
  const start = nextKey === nowKey ? today : `${nextKey}-01`;
  const [y, m] = nextKey.split('-').map(Number);
  const end = `${nextKey}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
  const ev = upcoming(s, start, end, profile).filter((e) => e.sign < 0);
  const due = round2(ev.reduce((x, e) => x + e.amount, 0));
  const title = nextKey === nowKey ? `Ce mai urmează în ${monthLabel(nextKey, { year: false })}` : `Ce vine în ${monthLabel(nextKey, { year: false })}`;

  const notes = [];
  if (profile !== 'firma') {
    const sal = salaryFor(s.settings, nextKey);
    const personalDue = ev.filter((e) => e.profile === 'personal').reduce((x, e) => x + e.amount, 0);
    if (sal.amount > 0) notes.push(['💼', `Din salariul de ${lei(sal.amount)}${sal.estimated ? ' (estimat)' : ''} îți rămân cam ${lei(sal.amount - personalDue)} după plățile știute.`]);
  }
  for (const c of sum.cats.filter((x) => x.budget && x.spent > x.budget).slice(0, 2)) {
    notes.push(['⚠️', `La ${cat(s, c.category).name} ai depășit bugetul cu ${lei(c.spent - c.budget)}. Fii atent la ea luna asta.`]);
  }
  const g = sum.goals.find((x) => x.saved < x.target);
  if (g && !sum.goals.some((x) => x.thisMonth > 0)) notes.push(['🎯', `N-ai pus nimic deoparte pentru „${g.name}” în ${monthLabel(sum.key, { year: false })}. Începe cu o sumă mică.`]);

  const list = ev.length ? `<table class="tbl sum-tbl"><tbody>
      ${ev.slice(0, 8).map((e) => `<tr><td class="muted">${shortDate(e.date)}</td><td>${esc(e.title)}</td><td class="num">${lei(e.amount)}</td></tr>`).join('')}
      ${ev.length > 8 ? `<tr><td></td><td class="muted">și încă ${ev.length - 8}</td><td></td></tr>` : ''}
      <tr class="cur"><td></td><td>Total de plătit</td><td class="num">${lei(due)}</td></tr></tbody></table>`
    : emptyList('Nicio plată știută. Adaugă abonamentele și plățile planificate ca să le vezi aici.');
  const notesHtml = notes.length ? `<ul class="sum-notes">${notes.map(([ic, t]) => `<li><span>${ic}</span><span>${esc(t)}</span></li>`).join('')}</ul>` : '';
  return card(title, list + notesHtml);
}

export function render({ s, profile, today, ui }) {
  const key = ui.summaryMonth || defaultMonth(today);
  const cur = monthKey(today);
  const sum = monthSummary(s, key, profile);
  const isFirm = profile === 'firma';
  const label = profile === 'all' ? 'Total' : isFirm ? (s.settings.firmName || 'Firmă') : 'Personal';
  const firmIncome = profile === 'personal' ? 0 : (sum.split ? sum.split.firma.income : sum.income);

  return `
  <div class="month-nav">
    <button type="button" class="icon-btn" data-act="summary-month" data-arg="${shiftMonthKey(key, -1)}" aria-label="Luna anterioară">‹</button>
    <h2>${monthLabel(key)}</h2>
    <button type="button" class="icon-btn" data-act="summary-month" data-arg="${shiftMonthKey(key, 1)}" aria-label="Luna următoare" ${key >= cur ? 'disabled' : ''}>›</button>
  </div>
  ${header(sum, { label, isFirm, current: key === cur })}
  ${cascade(s, sum, isFirm)}
  ${splitTable(s, sum)}
  ${categoriesTable(s, sum)}
  ${sum.expense > 0 ? card('Pe săptămâni', weekBars(sum.weeks)) : ''}
  ${topTable(s, sum, profile === 'all')}
  ${profile !== 'personal' ? firmCard(s, sum, firmIncome) : ''}
  ${goalsCard(sum)}
  ${nextMonth(s, sum, profile, today)}`;
}
