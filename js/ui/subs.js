// Ecranul „Plăți”: abonamente și credite.
import { byProfile, subscriptionsSummary, subMonthlyCost, loanInfo, loansSummary, monthKey } from '../calc.js';
import { salaryFor } from '../advice.js';
import { lei, pct, shortDate, monthLabel, esc } from '../format.js';
import { progress } from '../charts.js';
import { card, stat, badge, emptyList } from './common.js';

export function render({ s, profile, today, ui }) {
  const tab = ui.payTab || 'subs';
  const activeSubs = byProfile(s.subscriptions, profile).filter((x) => x.active !== false).length;
  const activeLoans = byProfile(s.loans, profile).filter((l) => l.remaining > 0).length;
  const tabs = `<div class="seg big-seg">
    <label><input type="radio" name="paytab" ${tab === 'subs' ? 'checked' : ''} data-act="pay-tab" data-arg="subs"><span>🔁 Abonamente${activeSubs ? ` · ${activeSubs}` : ''}</span></label>
    <label><input type="radio" name="paytab" ${tab === 'loans' ? 'checked' : ''} data-act="pay-tab" data-arg="loans"><span>🏦 Credite${activeLoans ? ` · ${activeLoans}` : ''}</span></label>
  </div>`;
  return tabs + (tab === 'loans' ? loans(s, today, profile) : subs(s, profile));
}

function subs(s, profile) {
  const sum = subscriptionsSummary(s.subscriptions, profile);
  const list = byProfile(s.subscriptions, profile).slice()
    .sort((a, b) => (a.active === false) - (b.active === false) || subMonthlyCost(b) - subMonthlyCost(a));
  const active = list.filter((x) => x.active !== false);

  const rows = list.map((x) => {
    const yearly = x.cycle === 'yearly';
    return `<li class="row ${x.active === false ? 'off' : ''}" data-act="edit-sub" data-arg="${x.id}">
      <span class="row-ic">${yearly ? '📅' : '🔁'}</span>
      <span class="row-main"><span class="row-title">${esc(x.name)} ${profile === 'all' ? badge(x.profile) : ''}</span>
        <span class="row-sub">${x.active === false ? 'oprit' : `următoarea: ${shortDate(x.nextRenewal)}`} · ${yearly ? `${lei(x.amount / 12)}/lună` : `${lei(x.amount * 12)}/an`}</span></span>
      <span class="row-amt">${lei(x.amount)}<small>/${yearly ? 'an' : 'lună'}</small></span>
    </li>`;
  }).join('');

  const top = active[0];
  return `
  ${card('', `<div class="stats3">${stat('Pe lună', lei(sum.monthly))}${stat('Pe an', lei(sum.yearly))}${stat('Active', sum.count)}</div>
    ${top ? `<p class="small muted audit">Cel mai scump: «${esc(top.name)}», ${lei(subMonthlyCost(top) * 12)}/an. Oprește ce n-ai folosit luna trecută: 50 lei/lună înseamnă 600 lei pe an.</p>` : ''}`)}
  ${card('Abonamente', list.length ? `<ul class="list">${rows}</ul>` : emptyList('Niciun abonament. Adaugă Netflix, Spotify, sală, telefon, RCA…'))}
  <button type="button" class="btn primary wide" data-act="open-add" data-arg="sub">+ Adaugă abonament</button>
  ${active.length ? card('Alerte în Calendar', `<p class="small">iPhone nu lasă o aplicație web să trimită notificări fără server. Pune plățile în <b>Calendar</b>: primești alarmă cu 3 zile înainte, plus un memento în ultima zi a lunii pentru salariu.</p>
    <button type="button" class="btn wide" data-act="export-ics">📆 Adaugă în Calendar</button>`) : ''}`;
}

function loans(s, today, profile) {
  const sumP = loansSummary(s.loans, 'personal');
  const sumAll = loansSummary(s.loans, profile);
  const salary = salaryFor(s.settings, monthKey(today)).amount;
  const ratio = salary > 0 ? sumP.monthly / salary : null;

  const list = byProfile(s.loans, profile).slice().sort((a, b) => (a.remaining <= 0) - (b.remaining <= 0) || (a.nextDue < b.nextDue ? -1 : 1));
  const rows = list.map((l) => {
    const i = loanInfo(l);
    return `<li class="loan" data-act="edit-loan" data-arg="${l.id}">
      <div class="loan-h"><span class="row-ic">${l.kind === 'home' ? '🏠' : '🚗'}</span>
        <span class="row-main"><span class="row-title">${esc(l.name)} ${profile === 'all' ? badge(l.profile) : ''}</span>
          <span class="row-sub">${i.done ? 'Achitat 🎉' : `următoarea rată: ${shortDate(l.nextDue)}`}</span></span>
        <span class="row-amt">${lei(l.payment)}<small>/lună</small></span></div>
      ${i.paidPct != null ? progress(i.paidPct, { tone: i.done ? 'good' : '' }) : ''}
      ${i.done ? '' : `<div class="loan-f"><span>Mai ai <b>${i.remaining}</b> ${i.remaining === 1 ? 'rată' : 'rate'} · ${lei(i.left)}</span>
        <span>termini în <b>${monthLabel(i.endDate.slice(0, 7))}</b></span></div>`}
    </li>`;
  }).join('');

  return `
  ${card('', `<div class="stats3">${stat('Rate pe lună', lei(sumAll.monthly))}${stat('Mai ai de plătit', lei(sumAll.left))}${stat('Active', sumAll.count)}</div>
    ${profile !== 'firma' && ratio != null && sumP.monthly > 0 ? `<div class="threshold"><div class="rule-h"><span>Din salariu se duc pe rate</span>
      <span class="${ratio > 0.4 ? 'bad' : ratio > 0.3 ? 'warn' : 'ok'}">${pct(ratio)}</span></div>
      ${progress(ratio / 0.6, { tone: ratio > 0.4 ? 'bad' : ratio > 0.3 ? 'warn' : '' })}
      <span class="row-sub">Recomandat: sub 40% (limita BNR). Calculat din salariul lunii acesteia.</span></div>` : ''}`)}
  ${card('Credite', list.length ? `<ul class="loans">${rows}</ul>` : emptyList('Niciun credit adăugat. Ai nevoie doar de rata lunară, data următoarei rate și câte rate mai ai.'))}
  <button type="button" class="btn primary wide" data-act="open-add" data-arg="loan">+ Adaugă credit</button>
  <p class="hint center">Ratele trec automat la cheltuieli în ziua scadenței și apar în „Ce urmează”.</p>`;
}
