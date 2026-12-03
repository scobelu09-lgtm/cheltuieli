// „Rezumatul lunii”: cifrele unei luni, cu pie pe categorii, tabele și ce urmează.
// Pagina și PDF-ul se desenează din același model (report), ca să arate la fel.
import { monthSummary, monthKey, shiftMonthKey, availableToWithdraw, DEFAULT_TAX, round2 } from '../calc.js';
import { upcoming, salaryFor } from '../advice.js';
import { lei, pct, shortDate, monthLabel, esc } from '../format.js';
import { pie, pieSlices, weekBars, progress } from '../charts.js';
import { card, cat, emptyList, badge } from './common.js';

/** Luna arătată implicit: luna trecută (rezumatul se face după ce se termină luna). */
export function defaultMonth(today) {
  return shiftMonthKey(monthKey(today), -1);
}

const num = (n) => lei(n).replace(' lei', '');
const diff = (d) => (!d ? { text: '0', tone: 'muted' } : { text: `${d > 0 ? '+' : '−'}${num(Math.abs(d))}`, tone: d > 0 ? 'neg' : 'pos' });

function accountLabel(s, profile) {
  return profile === 'all' ? 'Total' : profile === 'firma' ? (s.settings.firmName || 'Firmă') : 'Personal';
}

// ---------- Modelul raportului ----------
function leadOf(sum, isFirm) {
  if (!(sum.income > 0)) return [{ text: `Nicio încasare înregistrată în ${monthLabel(sum.key, { year: false })}.` }];
  const out = [{ text: `Din ${lei(sum.income)}${isFirm ? ' încasări' : ''} ` }];
  if (sum.left >= 0) {
    out.push({ text: isFirm ? 'profitul e ' : 'ți-au rămas ' }, { text: lei(sum.left), tone: 'pos', bold: true }, { text: ` (${pct(sum.leftPct)}).` });
  } else {
    out.push({ text: 'ai cheltuit cu ' }, { text: lei(-sum.left), tone: 'neg', bold: true }, { text: ' mai mult decât ai încasat.' });
  }
  if (sum.leftPct != null && sum.prevLeftPct != null) {
    out.push({ text: ` În ${monthLabel(sum.prevKey, { year: false })} ${isFirm ? 'fusese' : 'îți rămăsese'} ${pct(sum.prevLeftPct)}.` });
  }
  return out;
}

function pieSection(s, sum) {
  if (!(sum.expense > 0 || sum.saved > 0)) return null;
  const items = sum.cats.filter((c) => c.spent > 0).map((c) => {
    const k = cat(s, c.category);
    return { label: k.name, icon: k.icon, value: c.spent };
  });
  return {
    kind: 'pie', title: 'Unde s-au dus banii', slices: pieSlices(items, sum.saved),
    hint: sum.saved > 0 ? `${lei(sum.expense)} cheltuiți și ${lei(sum.saved)} puși deoparte.` : `${lei(sum.expense)} cheltuiți în total.`,
  };
}

function splitSection(s, sum) {
  if (!sum.split) return null;
  const { personal: p, firma: f } = sum.split;
  const row = (l, a, b, strong = false) => ({ cells: [{ text: l }, { text: lei(a) }, { text: lei(b) }], strong });
  return {
    kind: 'table', title: 'Personal și firmă, alături', align: ['l', 'r', 'r'], widths: [0.4, 0.3, 0.3],
    head: ['', '👤 Personal', `🏢 ${s.settings.firmName || 'Firmă'}`],
    rows: [
      row('Încasări', p.income, f.income),
      row('Cheltuieli', p.expense, f.expense),
      ...(p.saved || f.saved ? [row('Pus deoparte', p.saved, f.saved)] : []),
      row('Rămas / profit', p.left, f.left, true),
    ],
  };
}

function categoriesSection(s, sum) {
  if (!sum.cats.length) return { kind: 'empty', title: 'Pe categorii', text: 'Nicio cheltuială în luna aceasta.' };
  const hasBudget = sum.cats.some((c) => c.budget);
  const prevL = monthLabel(sum.prevKey, { short: true, year: false }).replace('.', '');
  const rows = sum.cats.map((c) => {
    const k = cat(s, c.category);
    const over = c.budget && c.spent > c.budget;
    return {
      cells: [
        { text: `${k.icon} ${k.name}` },
        ...(hasBudget ? [{ text: c.budget ? num(c.budget) : '–', tone: 'muted' }] : []),
        { text: num(c.spent), tone: over ? 'neg' : '' },
        diff(c.diff),
      ],
    };
  });
  rows.push({ strong: true, cells: [{ text: 'Total' }, ...(hasBudget ? [{ text: '' }] : []), { text: num(sum.expense) }, diff(round2(sum.expense - sum.prev.expense))] });
  return {
    kind: 'table', title: 'Pe categorii',
    head: ['Categorie', ...(hasBudget ? ['Buget'] : []), 'Cheltuit', `vs. ${prevL}`],
    align: ['l', ...(hasBudget ? ['r'] : []), 'r', 'r'],
    widths: hasBudget ? [0.43, 0.19, 0.19, 0.19] : [0.5, 0.25, 0.25],
    rows,
    hint: `Sume în lei. Roșu: mai mult decât în ${monthLabel(sum.prevKey, { year: false })} sau peste buget.`,
  };
}

function topSection(s, sum, profile) {
  if (!sum.top.length) return null;
  return {
    kind: 'table', title: 'Cele mai mari 5 cheltuieli', align: ['l', 'l', 'r'], widths: [0.2, 0.5, 0.3],
    rows: sum.top.map((t) => ({
      act: 'edit-tx', arg: t.id, profile: profile === 'all' ? t.profile : null,
      cells: [{ text: shortDate(t.date), tone: 'muted' }, { text: t.note || cat(s, t.category).name }, { text: lei(t.amount) }],
    })),
  };
}

function firmSection(s, sum, profile) {
  if (profile === 'personal') return null;
  const tax = { ...DEFAULT_TAX, ...s.settings.tax };
  const year = Number(sum.key.slice(0, 4));
  const firmIncome = sum.split ? sum.split.firma.income : sum.income;
  const av = availableToWithdraw(s.transactions, s.categories, s.withdrawals, year, tax);
  return {
    kind: 'table', title: 'Firma, pe scurt', align: ['l', 'r'], widths: [0.68, 0.32],
    rows: [
      { cells: [{ text: `Impozit micro pe luna asta (${tax.microRate}%)` }, { text: lei(round2(firmIncome * tax.microRate / 100)) }] },
      { cells: [{ text: `Poți retrage din firmă în ${year}` }, { text: lei(av.available) }] },
    ],
    hint: 'Estimare: verifică cifrele cu contabilul.',
  };
}

function goalsSection(sum) {
  if (!sum.goals.length) return null;
  return {
    kind: 'goals', title: 'Obiective',
    goals: sum.goals.map((g) => ({ name: g.name, thisMonth: g.thisMonth, ratio: Math.min(1, g.saved / g.target), saved: g.saved, target: g.target, done: g.saved >= g.target })),
  };
}

function nextSection(s, sum, profile, today) {
  const nextKey = shiftMonthKey(sum.key, 1);
  const nowKey = monthKey(today);
  if (nextKey < nowKey) return null;
  const start = nextKey === nowKey ? today : `${nextKey}-01`;
  const [y, m] = nextKey.split('-').map(Number);
  const end = `${nextKey}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
  const ev = upcoming(s, start, end, profile).filter((e) => e.sign < 0);
  const due = round2(ev.reduce((x, e) => x + e.amount, 0));

  const notes = [];
  if (profile !== 'firma') {
    const sal = salaryFor(s.settings, nextKey);
    const personalDue = ev.filter((e) => e.profile === 'personal').reduce((x, e) => x + e.amount, 0);
    if (sal.amount > 0) notes.push({ icon: '💼', text: `Din salariul de ${lei(sal.amount)}${sal.estimated ? ' (estimat)' : ''} îți rămân cam ${lei(sal.amount - personalDue)} după plățile știute.` });
  }
  for (const c of sum.cats.filter((x) => x.budget && x.spent > x.budget).slice(0, 2)) {
    notes.push({ icon: '⚠️', text: `La ${cat(s, c.category).name} ai depășit bugetul cu ${lei(c.spent - c.budget)}. Fii atent la ea luna asta.` });
  }
  const g = sum.goals.find((x) => x.saved < x.target);
  if (g && !sum.goals.some((x) => x.thisMonth > 0)) notes.push({ icon: '🎯', text: `N-ai pus nimic deoparte pentru „${g.name}” în ${monthLabel(sum.key, { year: false })}. Începe cu o sumă mică.` });

  const rows = ev.slice(0, 8).map((e) => ({ cells: [{ text: shortDate(e.date), tone: 'muted' }, { text: e.title }, { text: lei(e.amount) }] }));
  if (ev.length > 8) rows.push({ cells: [{ text: '' }, { text: `și încă ${ev.length - 8}`, tone: 'muted' }, { text: '' }] });
  if (ev.length) rows.push({ strong: true, cells: [{ text: '' }, { text: 'Total de plătit' }, { text: lei(due) }] });
  return {
    kind: 'table', title: nextKey === nowKey ? `Ce mai urmează în ${monthLabel(nextKey, { year: false })}` : `Ce vine în ${monthLabel(nextKey, { year: false })}`,
    align: ['l', 'l', 'r'], widths: [0.2, 0.5, 0.3], rows,
    empty: ev.length ? '' : 'Nicio plată știută. Adaugă abonamentele și plățile planificate ca să le vezi aici.',
    notes,
  };
}

/** Tot rezumatul, ca date simple: din el se desenează și pagina, și PDF-ul. */
export function report(s, profile, key, today) {
  const sum = monthSummary(s, key, profile);
  const isFirm = profile === 'firma';
  const notes = [];
  if (sum.saved > 0) notes.push(`Pe lângă asta, ai pus deoparte ${lei(sum.saved)} pentru obiective.`);
  if (key === monthKey(today)) notes.push('Luna e în curs: cifrele sunt până azi.');
  return {
    key,
    month: monthLabel(key),
    account: accountLabel(s, profile),
    lead: leadOf(sum, isFirm),
    stats: [
      { label: isFirm ? 'Încasări' : 'Venit', value: lei(sum.income) },
      { label: 'Cheltuit', value: lei(sum.expense) },
      { label: isFirm ? 'Profit' : 'Rămas', value: lei(sum.left), tone: sum.left < 0 ? 'neg' : '' },
    ],
    notes,
    sections: [
      pieSection(s, sum),
      splitSection(s, sum),
      categoriesSection(s, sum),
      sum.expense > 0 ? { kind: 'weeks', title: 'Pe săptămâni', weeks: sum.weeks } : null,
      topSection(s, sum, profile),
      firmSection(s, sum, profile),
      goalsSection(sum),
      nextSection(s, sum, profile, today),
    ].filter(Boolean),
  };
}

// ---------- Pagina ----------
const toneCls = (t) => (t ? ` ${t}` : '');

function tableHtml(sec) {
  const th = sec.head ? `<thead><tr>${sec.head.map((h, i) => `<th class="${sec.align[i] === 'r' ? 'num' : ''}">${esc(h)}</th>`).join('')}</tr></thead>` : '';
  const rows = sec.rows.map((r) => `<tr class="${r.strong ? 'cur' : ''}"${r.act ? ` data-act="${r.act}" data-arg="${esc(r.arg)}"` : ''}>
    ${r.cells.map((c, i) => `<td class="${sec.align[i] === 'r' ? 'num' : ''}${toneCls(c.tone)}">${esc(c.text)}${i === 1 && r.profile ? ` ${badge(r.profile)}` : ''}</td>`).join('')}</tr>`).join('');
  const table = sec.rows.length ? `<table class="tbl sum-tbl">${th}<tbody>${rows}</tbody></table>` : '';
  return table + (sec.empty ? emptyList(esc(sec.empty)) : '')
    + (sec.hint ? `<p class="hint">${esc(sec.hint)}</p>` : '')
    + (sec.notes?.length ? `<ul class="sum-notes">${sec.notes.map((n) => `<li><span>${n.icon}</span><span>${esc(n.text)}</span></li>`).join('')}</ul>` : '');
}

function sectionHtml(sec) {
  if (sec.kind === 'pie') return card(sec.title, `${pie(sec.slices)}<p class="hint">${esc(sec.hint)}</p>`);
  if (sec.kind === 'weeks') return card(sec.title, weekBars(sec.weeks));
  if (sec.kind === 'empty') return card(sec.title, emptyList(esc(sec.text)));
  if (sec.kind === 'goals') {
    return card(sec.title, `<ul class="sum-goals">${sec.goals.map((g) => `<li>
      <div class="line"><span>${esc(g.name)}</span><span>${g.thisMonth > 0 ? `<b class="pos">+${lei(g.thisMonth)}</b> · ` : ''}${pct(g.ratio)}</span></div>
      ${progress(g.ratio, { tone: g.done ? 'good' : '' })}
      <p class="hint">${lei(g.saved)} din ${lei(g.target)}</p></li>`).join('')}</ul>`);
  }
  return card(sec.title, tableHtml(sec));
}

export function render({ s, profile, today, ui }) {
  const key = ui.summaryMonth || defaultMonth(today);
  const cur = monthKey(today);
  const r = report(s, profile, key, today);
  const lead = r.lead.map((p) => (p.bold ? `<b class="${p.tone || ''}">${esc(p.text)}</b>` : esc(p.text))).join('');

  return `
  <div class="month-nav">
    <button type="button" class="icon-btn" data-act="summary-month" data-arg="${shiftMonthKey(key, -1)}" aria-label="Luna anterioară">‹</button>
    <h2>${r.month}</h2>
    <button type="button" class="icon-btn" data-act="summary-month" data-arg="${shiftMonthKey(key, 1)}" aria-label="Luna următoare" ${key >= cur ? 'disabled' : ''}>›</button>
  </div>
  ${card('', `<p class="sum-acc">Rezumatul lunii · ${esc(r.account)}</p>
    <p class="sum-lead">${lead}</p>
    <div class="stats3">${r.stats.map((x) => `<div class="stat${toneCls(x.tone)}"><span class="stat-l">${esc(x.label)}</span><span class="stat-v">${esc(x.value)}</span></div>`).join('')}</div>
    ${r.notes.map((n) => `<p class="hint">${esc(n)}</p>`).join('')}
    <button type="button" class="btn wide sum-pdf" data-act="summary-pdf" data-arg="${key}">📄 Descarcă PDF</button>`)}
  ${r.sections.map(sectionHtml).join('')}`;
}
