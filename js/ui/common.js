// Componente HTML comune.
import { lei, shortDate, esc } from '../format.js';


export function cat(s, id) {
  return s.categories.find((c) => c.id === id) || { id, name: id || 'Fără categorie', icon: '❔', group: 'want' };
}

export function badge(profile) {
  return profile === 'firma' ? '<span class="badge firm">Firmă</span>' : '<span class="badge pers">Personal</span>';
}

export function txRow(s, t, { showProfile = false } = {}) {
  const c = cat(s, t.category);
  const title = t.note || c.name;
  const sub = [shortDate(t.date), t.note ? c.name : '', t.subId ? 'abonament' : ''].filter(Boolean).join(' · ');
  return `<li class="row" data-act="edit-tx" data-arg="${t.id}">
    <span class="row-ic">${c.icon}</span>
    <span class="row-main"><span class="row-title">${esc(title)} ${showProfile ? badge(t.profile) : ''}</span>
      <span class="row-sub">${esc(sub)}</span></span>
    <span class="row-amt ${t.type === 'income' ? 'pos' : ''}">${lei(t.type === 'income' ? t.amount : -t.amount)}</span>
  </li>`;
}

const KIND_ICON = { salary: '💼', sub: '🔁', loan: '🏦', planned: '📌', habit: '🗓️', tax: '🏛️' };
const KIND_LABEL = { salary: 'venit', sub: 'abonament', loan: 'credit', planned: 'planificat', habit: 'lunar', tax: 'taxă firmă' };
const KIND_ACT = { sub: 'edit-sub', loan: 'edit-loan', planned: 'edit-planned', habit: 'edit-habit', salary: 'go', tax: 'go' };

export function eventRow(e, { showProfile = false, today } = {}) {
  const arg = e.kind === 'salary' ? 'setari' : e.kind === 'tax' ? (e.personalTax ? 'retrageri' : 'taxe') : e.ref;
  const when = today && e.date === today ? 'azi' : shortDate(e.date);
  return `<li class="row" data-act="${KIND_ACT[e.kind]}" data-arg="${esc(arg)}">
    <span class="row-ic">${KIND_ICON[e.kind]}</span>
    <span class="row-main"><span class="row-title">${esc(e.title)} ${showProfile ? badge(e.profile) : ''}</span>
      <span class="row-sub">${when} · ${KIND_LABEL[e.kind]}${e.yearly ? ' anual' : ''}</span></span>
    <span class="row-amt ${e.sign > 0 ? 'pos' : ''}">${lei(e.sign * e.amount, { sign: e.sign > 0 })}</span>
    ${e.kind === 'planned' ? `<button type="button" class="btn small primary" data-act="planned-paid" data-arg="${esc(e.ref)}">Plătit</button>` : ''}
  </li>`;
}

export function card(title, body, { id = '', action = '' } = {}) {
  return `<section class="card"${id ? ` id="${id}"` : ''}>
    ${title ? `<header class="card-h"><h2>${title}</h2>${action}</header>` : ''}
    ${body}
  </section>`;
}

export function stat(label, value, cls = '') {
  return `<div class="stat ${cls}"><span class="stat-l">${label}</span><span class="stat-v">${value}</span></div>`;
}

export function emptyList(text) {
  return `<p class="empty">${text}</p>`;
}

export function linkBtn(label, act, arg = '') {
  return `<button type="button" class="link" data-act="${act}" data-arg="${esc(arg)}">${label}</button>`;
}

/** Butoane de tip „segmented control” bazate pe radio. */
export function seg(name, options, value) {
  return `<div class="seg">${options.map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" ${v === value ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
}

/** Categorii ca butoane; JS-ul din app.js ascunde ce nu se potrivește cu profilul/tipul ales. */
export function categoryChips(s, selected) {
  // Categoriile folosite des apar primele.
  const uses = new Map();
  for (const t of s.transactions.slice(-400)) uses.set(t.category, (uses.get(t.category) || 0) + 1);
  const sorted = s.categories.map((c, i) => [c, i]).sort((a, b) => (uses.get(b[0].id) || 0) - (uses.get(a[0].id) || 0) || a[1] - b[1]).map(([c]) => c);
  return `<div class="chips">${sorted.map((c) => `<label class="chip" data-p="${c.profile}" data-k="${c.kind}">
    <input type="radio" name="category" value="${c.id}" ${c.id === selected ? 'checked' : ''}><span>${c.icon} ${esc(c.name)}</span></label>`).join('')}</div>`;
}
