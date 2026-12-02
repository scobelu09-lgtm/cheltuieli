// Ecranul „Retrageri”: cât poți scoate din firmă ca dividende și cât îți rămâne în mână.
import {
  availableToWithdraw, cassOnDividends, dividendCalc, dividendTaxDue, parseAmount, todayISO,
  withdrawalsInYear, DEFAULT_TAX,
} from '../calc.js';
import { lei, shortDate } from '../format.js';
import { card, seg, emptyList } from './common.js';

const line = (l, v, cls = '') => `<div class="line ${cls}"><span>${l}</span><span>${v}</span></div>`;

function context(s, today) {
  const tax = { ...DEFAULT_TAX, ...s.settings.tax };
  const year = Number(today.slice(0, 4));
  const list = withdrawalsInYear(s.withdrawals, year).sort((a, b) => (a.date < b.date ? 1 : -1));
  const soFar = list.reduce((x, w) => x + w.gross, 0);
  const av = availableToWithdraw(s.transactions, s.categories, s.withdrawals, year, tax);
  return { tax, year, list, soFar, av };
}

function calcHtml(s, amountText, mode, today) {
  const { tax, year, soFar, av } = context(s, today);
  const amount = parseAmount(amountText);
  if (!(amount > 0)) return '<p class="hint">Scrie o sumă ca să vezi calculul.</p>';
  const c = dividendCalc(amount, { mode, grossSoFar: soFar, tax });
  return `
    ${line('Brut, din contul firmei', lei(c.gross))}
    ${line(`Impozit pe dividende (${tax.dividendRate}%)`, `−${lei(c.tax)}`)}
    <p class="hint tight">Îl reține și îl plătește firma. Termen: ${shortDate(dividendTaxDue(today))}</p>
    ${line('Intră în contul tău personal', lei(c.net), 'total')}
    ${c.extraCass > 0 ? `${line(`CASS în plus pe ${year}`, `−${lei(c.extraCass)}`, 'bad')}
      <p class="hint tight">Cu retragerea asta treci într-un prag CASS mai mare. Îl plătești tu, până pe 25 mai ${year + 1}.</p>
      ${line('Îți rămân efectiv', lei(c.inHand), 'total')}` : ''}
    ${c.toNextCassThreshold != null ? `<p class="hint">Mai poți retrage <b>${lei(c.toNextCassThreshold)}</b> brut în ${year} fără să treci în pragul CASS următor.</p>` : ''}
    ${c.gross > av.available ? `<p class="warn-box">⚠️ Suma depășește profitul estimat încă neretras (${lei(av.available)}). Verifică întâi cu contabilul.</p>` : ''}`;
}

/** Recalculează doar rezultatul, ca să nu pierzi tastatura cât scrii. */
export function updateCalc(s, ui) {
  const form = document.querySelector('form[data-form="withdraw"]');
  const out = document.getElementById('wcalc');
  if (!form || !out) return;
  ui.wMode = form.elements.mode.value;
  form.querySelector('.field.amount span').textContent = ui.wMode === 'net' ? 'Cât vrei să primești (lei)' : 'Cât scoți din firmă, brut (lei)';
  out.innerHTML = calcHtml(s, form.elements.wamount.value, ui.wMode, todayISO());
}

export function render({ s, today, ui }) {
  const { tax, year, list, soFar, av } = context(s, today);
  const mode = ui.wMode || 'net';
  const totalTax = list.reduce((x, w) => x + w.tax, 0);
  const totalNet = list.reduce((x, w) => x + w.net, 0);
  const cassYear = cassOnDividends(soFar, tax);

  return `
  <section class="hero firm-hero">
    <span class="hero-l">Poți retrage în ${year} (estimat)</span>
    <span class="hero-v">${lei(av.available)}</span>
    <span class="hero-sub">Profit până acum ${lei(av.profit)} · retras deja ${lei(av.taken)}</span>
  </section>

  ${card('Calculează o retragere', `<form data-form="withdraw" autocomplete="off">
    ${seg('mode', [['net', 'Vreau în mână'], ['gross', 'Scot din firmă']], mode)}
    <label class="field amount"><span>${mode === 'net' ? 'Cât vrei să primești (lei)' : 'Cât scoți din firmă, brut (lei)'}</span>
      <input name="wamount" inputmode="decimal" placeholder="0" value="${ui.wAmount || ''}"></label>
    <div id="wcalc">${calcHtml(s, ui.wAmount, mode, today)}</div>
    <label class="field"><span>Data retragerii</span><input type="date" name="date" value="${today}"></label>
    <button class="btn primary wide">Înregistrează retragerea</button>
    <p class="hint">La înregistrare, suma netă apare automat ca venit („Dividende”) în contul Personal, iar impozitul apare la „Ce urmează” pentru firmă.</p>
  </form>`)}

  ${card(`Retras în ${year}`, list.length ? `
    <ul class="list">${list.map((w) => `<li class="row" data-act="del-withdrawal" data-arg="${w.id}">
      <span class="row-ic">💸</span>
      <span class="row-main"><span class="row-title">${lei(w.gross)} brut</span><span class="row-sub">${shortDate(w.date)} · impozit ${lei(w.tax)} · apasă ca să ștergi</span></span>
      <span class="row-amt pos">${lei(w.net)}</span></li>`).join('')}</ul>
    ${line('Total brut', lei(soFar), 'total')}
    ${line('Impozit pe dividende', lei(totalTax))}
    ${line('Primit net', lei(totalNet))}
    ${line(`CASS estimat pe ${year}`, lei(cassYear))}
    <p class="hint">CASS-ul pe dividende se plătește o dată pe an, prin Declarația unică, până pe 25 mai ${year + 1}.</p>`
    : emptyList('Nicio retragere anul acesta.'))}

  <p class="hint center">Estimări orientative. Dividendele se pot da doar din profit, iar suma exactă o confirmă contabilul (rezerva legală, cheltuieli nedeductibile, situații interimare).</p>`;
}
