// Ecranul „Obiective”: pentru ce strângi bani, pe cont.
import { goalMonthlyNeeded } from '../calc.js';
import { lei, shortDate, esc } from '../format.js';
import { progress } from '../charts.js';
import { card, stat, emptyList, linkBtn } from './common.js';

function goalItem(g, today) {
  const need = goalMonthlyNeeded(g, today);
  const done = g.target > 0 && g.saved >= g.target;
  const noTarget = !(g.target > 0);
  const status = done ? 'Atins! 🎉'
    : noTarget ? 'Recomandat: 3–6 luni de cheltuieli'
      : need == null ? `mai ai ${lei(g.target - (g.saved || 0))} · fără termen`
        : `${lei(need)}/lună până pe ${shortDate(g.deadline)}`;
  return `<li class="goal">
    <div class="goal-h" data-act="edit-goal" data-arg="${g.id}">
      <span class="row-title">${esc(g.icon || '🎯')} ${esc(g.name)}</span>
      <span class="row-sub">${noTarget ? 'setează o țintă' : `${lei(g.saved || 0)} din ${lei(g.target)}`}</span>
    </div>
    ${noTarget ? '' : progress((g.saved || 0) / g.target, { tone: done ? 'good' : '' })}
    <div class="goal-f"><span class="row-sub">${status}</span>
      ${noTarget ? `<button type="button" class="btn small" data-act="edit-goal" data-arg="${g.id}">Setează</button>`
        : done ? '' : `<button type="button" class="btn small primary" data-act="goal-deposit" data-arg="${g.id}">+ Pune bani</button>`}</div>
  </li>`;
}

function goalsCard(title, goals, today, emptyText, action = true) {
  return card(title, goals.length ? `<ul class="goals">${goals.map((g) => goalItem(g, today)).join('')}</ul>` : emptyList(emptyText),
    action ? { action: linkBtn('+ Obiectiv', 'new-goal') } : {});
}

export function render({ s, profile, today }) {
  const of = (p) => s.goals.filter((g) => (g.profile || 'personal') === p);
  const shown = profile === 'all' ? s.goals : of(profile);
  const active = shown.filter((g) => g.target > 0);
  const saved = active.reduce((x, g) => x + Math.min(g.saved || 0, g.target), 0);
  const target = active.reduce((x, g) => x + g.target, 0);
  const monthly = active.reduce((x, g) => x + (goalMonthlyNeeded(g, today) || 0), 0);

  const summary = active.length ? card('', `<div class="stats3">${stat('Strâns', lei(saved))}${stat('Ținta totală', lei(target))}${stat('Pe lună', lei(monthly))}</div>
    ${progress(target ? saved / target : 0)}
    <p class="hint">„Pe lună” e cât ar trebui să pui deoparte ca să atingi toate obiectivele cu termen la timp.</p>`) : '';

  const body = profile === 'all'
    ? goalsCard('👤 Personal', of('personal'), today, 'Niciun obiectiv personal.')
      + goalsCard(`🏢 ${esc(s.settings.firmName || 'Firmă')}`, of('firma'), today, 'Niciun obiectiv pentru firmă.', false)
    : goalsCard('Obiective', shown, today, profile === 'firma'
      ? 'Niciun obiectiv pentru firmă. De exemplu: rezervă pentru impozite, laptop nou, mașină pe firmă.'
      : 'Niciun obiectiv încă. De exemplu: fond de urgență, vacanță, mașină.');

  // La firmă, bugetele stau tot aici (meniul de jos are deja 5 butoane).
  const firmBudgets = profile === 'firma'
    ? `<button type="button" class="btn wide" data-act="go" data-arg="economii">💰 Bugete lunare pentru firmă</button>` : '';

  return `${summary}${body}
  <button type="button" class="btn primary wide" data-act="new-goal">+ Adaugă obiectiv</button>
  ${firmBudgets}`;
}
