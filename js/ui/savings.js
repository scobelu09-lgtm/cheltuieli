// Ecranul „Bugete”: limite lunare pe categorii și regula 50/30/20 (personal).
import { budgetStatus, monthKey, rule503020, shiftMonthKey } from '../calc.js';
import { lei, pct, esc, monthLabel } from '../format.js';
import { progress } from '../charts.js';
import { card, cat, emptyList, linkBtn } from './common.js';

export function render({ s, profile, today }) {
  const acc = profile === 'firma' ? 'firma' : 'personal';
  const key = monthKey(today);
  // Înainte de salariu luna curentă n-are venit: arată luna trecută.
  let ruleKey = key;
  let r = rule503020(s.transactions, s.categories, key, 'personal');
  if (r.income === 0) {
    const prev = rule503020(s.transactions, s.categories, shiftMonthKey(key, -1), 'personal');
    if (prev.income > 0) { r = prev; ruleKey = shiftMonthKey(key, -1); }
  }

  const ruleRow = (label, value, p, target, note, invert = false) => {
    const over = invert ? p < target : p > target;
    return `<div class="rule">
      <div class="rule-h"><span>${label}</span><span class="${over ? 'bad' : 'ok'}">${pct(p)} <small>/ ${pct(target)}</small></span></div>
      ${progress(target ? p / (target * 2) : 0, { tone: over ? 'bad' : '' })}
      <span class="row-sub">${lei(value)} · ${note}</span>
    </div>`;
  };
  const rule = r.income > 0
    ? `${ruleRow('Nevoi', r.needs, r.pctNeeds, 0.5, 'chirie, mâncare, utilități, transport')}
       ${ruleRow('Dorințe', r.wants, r.pctWants, 0.3, 'restaurante, distracție, haine, abonamente')}
       ${ruleRow('Economii', r.savings, r.pctSavings, 0.2, 'puse deoparte + necheltuite', true)}
       <p class="hint">Linia din mijlocul barei e ținta. ${r.pctSavings >= 0.2 ? 'Ești pe drumul bun 👏' : `Ca să ajungi la 20%, ar trebui să economisești ${lei(r.targets.savings)} pe lună.`}</p>`
    : emptyList('Adaugă salariul ca venit ca să vezi împărțirea 50/30/20.');

  const bp = acc;
  const budgets = budgetStatus(s.transactions, s.budgets[bp], key, bp);
  const budgetHtml = budgets.length
    ? `<ul class="list plain">${budgets.map((b) => {
      const c = cat(s, b.category);
      return `<li class="budget"><div class="rule-h"><span>${c.icon} ${esc(c.name)}</span>
        <span class="${b.pct >= 1 ? 'bad' : b.pct >= 0.9 ? 'warn' : ''}">${lei(b.spent)} <small>/ ${lei(b.limit)}</small></span></div>
        ${progress(b.pct, { tone: b.pct >= 1 ? 'bad' : b.pct >= 0.9 ? 'warn' : '' })}</li>`;
    }).join('')}</ul>`
    : emptyList('Niciun buget setat. Pune o limită lunară pe categoriile unde scapi banii.');

  return `
  ${card('Bugete lunare', budgetHtml, { action: linkBtn('Setează', 'budgets', bp) })}
  ${acc === 'personal' ? card(`Regula 50/30/20 · ${ruleKey === key ? 'luna aceasta' : monthLabel(ruleKey, { year: false })}`, rule) : ''}
  `;
}
