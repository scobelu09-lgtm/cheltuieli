// Ecranul „Taxe” al firmei: impozit micro, plafon, impozit pe dividende.
import { addDays, dividendTaxDue, firmYear, quarterOf, withdrawalsInYear, DEFAULT_TAX } from '../calc.js';
import { upcoming } from '../advice.js';
import { lei, pct, shortDate } from '../format.js';
import { progress } from '../charts.js';
import { card, eventRow, emptyList } from './common.js';

export function render({ s, today, ui }) {
  const tax = { ...DEFAULT_TAX, ...s.settings.tax };
  const year = ui.firmYear || Number(today.slice(0, 4));
  const fy = firmYear(s.transactions, s.categories, year, tax);
  const curQ = year === Number(today.slice(0, 4)) ? quarterOf(today) : 0;
  const ev = upcoming(s, today, addDays(today, 90), 'firma').filter((e) => e.kind === 'tax');
  const divs = withdrawalsInYear(s.withdrawals, year);
  const line = (l, v, cls = '') => `<div class="line ${cls}"><span>${l}</span><span>${v}</span></div>`;

  return `
  <button type="button" class="btn wide" data-act="open-summary" data-arg="">📊 Rezumatul lunii trecute</button>
  ${card('De plătit în următoarele 3 luni', ev.length ? `<ul class="list">${ev.map((e) => eventRow(e, { today })).join('')}</ul>` : emptyList('Nicio taxă de plătit în perioada asta.'))}

  <div class="month-nav">
    <button type="button" class="icon-btn" data-act="firm-year" data-arg="${year - 1}" aria-label="Anul anterior">‹</button>
    <h2>Anul ${year}</h2>
    <button type="button" class="icon-btn" data-act="firm-year" data-arg="${year + 1}" aria-label="Anul următor" ${year >= Number(today.slice(0, 4)) ? 'disabled' : ''}>›</button>
  </div>

  ${card('Profit estimat', `
    ${line('Încasări', lei(fy.revenue))}
    ${line('Cheltuieli', `−${lei(fy.expense)}`)}
    ${line(`Impozit micro (${tax.microRate}% din încasări)`, `−${lei(fy.microTax)}`)}
    ${line('Profit estimat', lei(fy.profit), 'total')}`)}

  ${card('Impozit micro pe trimestre', `<table class="tbl"><thead><tr><th>Trim.</th><th>Încasări</th><th>Impozit</th><th>Scadent</th></tr></thead><tbody>
    ${fy.quarters.map((q) => `<tr class="${q.q === curQ ? 'cur' : ''}"><td>T${q.q}</td><td>${lei(q.revenue)}</td><td>${lei(q.microTax)}</td><td>${shortDate(q.due)}${q.q === 4 ? ` ${year + 1}` : ''}</td></tr>`).join('')}
  </tbody></table>`)}

  ${card('Plafon microîntreprindere', `<div class="threshold"><div class="rule-h"><span>${tax.microThresholdEur.toLocaleString('ro-RO')} € pe an</span>
      <span class="${fy.thresholdPct >= 0.8 ? 'warn' : ''}">${pct(fy.thresholdPct)}</span></div>
      ${progress(fy.thresholdPct, { tone: fy.thresholdPct >= 1 ? 'bad' : fy.thresholdPct >= 0.8 ? 'warn' : '' })}
      <span class="row-sub">≈ ${Math.round(fy.revenueEur).toLocaleString('ro-RO')} € încasați, la ${tax.eurRate} lei/€. Peste plafon, firma trece la impozit pe profit (16%).</span></div>`)}

  ${card('Impozit pe dividende', divs.length
    ? `<table class="tbl"><thead><tr><th>Retras</th><th>Brut</th><th>Impozit</th><th>Scadent</th></tr></thead><tbody>
      ${divs.map((w) => `<tr><td>${shortDate(w.date)}</td><td>${lei(w.gross)}</td><td>${lei(w.tax)}</td><td>${shortDate(dividendTaxDue(w.date))}</td></tr>`).join('')}
    </tbody></table>`
    : `${emptyList('Nicio retragere în anul acesta.')}<button type="button" class="btn wide" data-act="go" data-arg="retrageri">💸 Calculează o retragere</button>`)}

  <p class="hint center">Estimări orientative, de verificat cu contabilul. Cotele se schimbă din Setări.</p>
  `;
}
