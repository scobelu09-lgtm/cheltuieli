import { byCategory, byProfile, lastMonths, monthKey, monthTotals, shiftMonthKey, searchTx } from '../calc.js';
import { lei, monthLabel, pct, esc } from '../format.js';
import { donut, monthBars } from '../charts.js';
import { card, cat, stat, txRow, emptyList, linkBtn } from './common.js';

const MAX_ROWS = 50;

/** Rezultatele căutării: totaluri, tabel pe luni și plățile găsite. Gol dacă nu cauți nimic. */
export function searchResults(s, profile, query) {
  const r = searchTx(s.transactions, s.categories, query, profile);
  if (!r) return '';
  const title = `Rezultate pentru „${esc(query.trim())}”`;
  const close = { action: linkBtn('Închide', 'clear-search') };
  if (!r.items.length) return card(title, emptyList('Nimic găsit. Caută după ce ai scris la notă (ex. Kaufland) sau după categorie (ex. Mâncare).'), close);

  const totals = `<div class="stats3">${stat('Cheltuit', lei(r.expense))}${r.income > 0 ? stat('Încasat', lei(r.income), 'pos') : ''}${stat('De câte ori', String(r.items.length))}</div>`;
  const table = r.months.length > 1 ? `<table class="tbl"><thead><tr><th>Luna</th><th>De câte ori</th><th class="num">Sumă</th></tr></thead><tbody>
    ${r.months.map((m) => `<tr><td>${monthLabel(m.key, { short: true, year: true })}</td><td>${m.count}</td>
      <td class="num">${m.expense ? lei(m.expense) : ''}${m.expense && m.income ? '<br>' : ''}${m.income ? `<span class="pos">+${lei(m.income)}</span>` : ''}</td></tr>`).join('')}
  </tbody></table>` : '';
  const shown = r.items.slice(0, MAX_ROWS);
  const more = r.items.length > MAX_ROWS ? `<p class="hint">Arăt cele mai noi ${MAX_ROWS} din ${r.items.length}.</p>` : '';
  return card(title, totals + table, close)
    + card('Plățile găsite', `<ul class="list">${shown.map((t) => txRow(s, t, { showProfile: profile === 'all' })).join('')}</ul>${more}`);
}

export function render({ s, profile, today, ui }) {
  const key = ui.statsMonth || monthKey(today);
  const cur = monthKey(today);
  const mt = monthTotals(s.transactions, key, profile);
  const cats = byCategory(s.transactions, key, profile).map((x) => {
    const c = cat(s, x.category);
    return { label: c.name, icon: c.icon, value: x.total };
  });
  const tx = byProfile(s.transactions, profile)
    .filter((t) => monthKey(t.date) === key)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const results = searchResults(s, profile, ui.query || '');

  return `
  <label class="search"><span class="search-ic" aria-hidden="true">🔍</span>
    <input type="search" name="q" value="${esc(ui.query || '')}" placeholder="Caută: Kaufland, benzină, Netflix…" autocomplete="off" enterkeyhint="search" aria-label="Caută în cheltuieli și venituri"></label>
  <div id="search-results">${results}</div>
  <div id="stats-month"${results ? ' hidden' : ''}>
  <div class="month-nav">
    <button type="button" class="icon-btn" data-act="stats-month" data-arg="${shiftMonthKey(key, -1)}" aria-label="Luna anterioară">‹</button>
    <h2>${monthLabel(key)}</h2>
    <button type="button" class="icon-btn" data-act="stats-month" data-arg="${shiftMonthKey(key, 1)}" aria-label="Luna următoare" ${key >= cur ? 'disabled' : ''}>›</button>
  </div>
  <button type="button" class="btn wide" data-act="open-summary" data-arg="${key}">📊 Rezumatul lunii ${monthLabel(key, { year: false })}</button>
  ${card('', `<div class="stats3">${stat('Venituri', lei(mt.income))}${stat('Cheltuieli', lei(mt.expense))}${stat('Economisit', mt.savingsRate == null ? '–' : pct(mt.savingsRate), mt.balance < 0 ? 'neg' : '')}</div>`)}
  ${card('Pe ce s-au dus banii', donut(cats))}
  ${card('Ultimele 12 luni', `${monthBars(lastMonths(s.transactions, cur, profile), { selected: key })}<p class="hint">Atinge o lună ca s-o deschizi.</p>`)}
  ${card(`Tranzacții · ${tx.length}`, tx.length ? `<ul class="list">${tx.map((t) => txRow(s, t, { showProfile: profile === 'all' })).join('')}</ul>` : emptyList('Nicio tranzacție în luna aceasta.'))}
  </div>`;
}
