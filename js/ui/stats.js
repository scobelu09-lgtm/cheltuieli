import { byCategory, byProfile, lastMonths, monthKey, monthTotals, shiftMonthKey } from '../calc.js';
import { lei, monthLabel, pct } from '../format.js';
import { donut, monthBars } from '../charts.js';
import { card, cat, stat, txRow, emptyList } from './common.js';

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

  return `
  <div class="month-nav">
    <button type="button" class="icon-btn" data-act="stats-month" data-arg="${shiftMonthKey(key, -1)}" aria-label="Luna anterioară">‹</button>
    <h2>${monthLabel(key)}</h2>
    <button type="button" class="icon-btn" data-act="stats-month" data-arg="${shiftMonthKey(key, 1)}" aria-label="Luna următoare" ${key >= cur ? 'disabled' : ''}>›</button>
  </div>
  ${card('', `<div class="stats3">${stat('Venituri', lei(mt.income))}${stat('Cheltuieli', lei(mt.expense))}${stat('Economisit', mt.savingsRate == null ? '–' : pct(mt.savingsRate), mt.balance < 0 ? 'neg' : '')}</div>`)}
  ${card('Pe ce s-au dus banii', donut(cats))}
  ${card('Ultimele 12 luni', `${monthBars(lastMonths(s.transactions, cur, profile), { selected: key })}<p class="hint">Atinge o lună ca s-o deschizi.</p>`)}
  ${card(`Tranzacții · ${tx.length}`, tx.length ? `<ul class="list">${tx.map((t) => txRow(s, t, { showProfile: profile === 'all' })).join('')}</ul>` : emptyList('Nicio tranzacție în luna aceasta.'))}
  `;
}
