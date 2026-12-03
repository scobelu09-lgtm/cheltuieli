// Formulare afișate în „sheet” (panou de jos) și salvarea lor.
import { parseAmount, todayISO, parseISO, round2, dividendCalc, withdrawalsInYear, DEFAULT_TAX, payPlanned, addMonths, linkedPriceChange } from '../calc.js';
import { esc, lei, longDate } from '../format.js';
import { seg, categoryChips, cat } from './common.js';

const PROFILES = [['personal', 'Personal'], ['firma', 'Firmă']];

// Contul în care ești: adaugi direct în el. Doar din „Total” te întreabă unde.
let account = 'personal';
export function setAccount(a) { account = a; }
const profileField = (value) => (account === 'all'
  ? `<span class="field-l">În ce cont?</span>${seg('profile', PROFILES, value)}`
  : `<input type="hidden" name="profile" value="${value || account}">`);

const amountField = (value, label = 'Sumă (lei)') => `
  <label class="field amount"><span>${label}</span>
    <input name="amount" inputmode="decimal" autocomplete="off" placeholder="0" value="${value ?? ''}" required></label>`;

const textField = (name, label, value = '', extra = '') => `
  <label class="field"><span>${label}</span><input name="${name}" value="${esc(value)}" autocomplete="off" ${extra}></label>`;

const dateField = (name, label, value) => `
  <label class="field"><span>${label}</span><input type="date" name="${name}" value="${value || ''}" required></label>`;

const footer = (canDelete, deleteAct, id, saveLabel = 'Salvează') => `
  <div class="sheet-actions">
    <button type="button" class="btn" data-act="close-sheet">Anulează</button>
    <button class="btn primary">${saveLabel}</button>
  </div>
  ${canDelete ? `<button type="button" class="btn-delete" data-act="${deleteAct}" data-arg="${id}">🗑 Șterge</button>` : ''}`;

// ---------- „+”: cheltuială direct, restul din butoane mari ----------
const ADD_KINDS = [
  ['expense', '💸', 'Cheltuială'], ['income', '💵', 'Venit'], ['planned', '📌', 'Plată planificată'],
  ['sub', '🔁', 'Abonament'], ['loan', '🏦', 'Credit'],
];
const ADD_TITLE = { expense: 'Cheltuială nouă', income: 'Venit nou', planned: 'Plată planificată', sub: 'Abonament nou', loan: 'Credit nou' };

export function addSheet(s, kind, profile) {
  const p = profile === 'all' ? 'personal' : profile;
  const body = kind === 'planned' ? plannedForm(s, null, p)
    : kind === 'sub' ? subForm(s, null, p)
      : kind === 'loan' ? loanForm(s, null, p)
        : txForm(s, null, kind, p);
  const others = ADD_KINDS.filter(([k]) => k !== kind);
  return `<h3 class="sheet-title">${ADD_TITLE[kind]}</h3>${body}
    <div class="add-other"><span class="add-other-l">Vrei să adaugi altceva?</span>
      <div class="add-grid">${others.map(([k, ic, l]) => `<button type="button" data-act="add-kind" data-arg="${k}"><span>${ic}</span>${l}</button>`).join('')}</div>
    </div>`;
}

// ---------- Tranzacție ----------
export function txForm(s, t, type = 'expense', profile = 'personal') {
  const v = t || { type, profile, date: todayISO(), category: '' };
  const auto = t?.subId ? 'abonament' : t?.loanId ? 'credit' : t?.planId ? 'plată planificată' : '';
  const inc = v.type === 'income';
  return `<form data-form="tx" data-id="${t?.id || ''}">
    ${t ? `<h3 class="sheet-title">${inc ? 'Venit' : 'Cheltuială'}</h3>` : ''}
    ${t ? seg('type', [['expense', 'Cheltuială'], ['income', 'Venit']], v.type) : `<input type="hidden" name="type" value="${v.type}">`}
    ${amountField(t?.amount)}
    ${textField('note', inc ? 'De la cine? (opțional)' : 'La ce? (opțional)', v.note, `placeholder="${inc ? 'ex. salariu, client X' : 'ex. Kaufland, Enel, benzină'}" list="notes-list" enterkeyhint="done"`)}
    ${notesDatalist(s)}
    ${categoryChips(s, v.category)}
    ${profileField(v.profile)}
    ${dateField('date', 'Data', v.date)}
    ${auto ? `<p class="hint">Înregistrată automat din ${auto}.</p>` : ''}
    ${footer(!!t, 'del-tx', t?.id, t ? 'Salvează' : 'Adaugă')}
  </form>`;
}

/** Notele folosite înainte, pentru completare automată (cele mai recente primele). */
function notesDatalist(s) {
  const seen = new Set();
  const out = [];
  for (let i = s.transactions.length - 1; i >= 0 && out.length < 60; i--) {
    const n = (s.transactions[i].note || '').trim();
    const k = n.toLowerCase();
    if (n && !seen.has(k)) { seen.add(k); out.push(n); }
  }
  return `<datalist id="notes-list">${out.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>`;
}

// ---------- Credit ----------
export function loanForm(s, l, profile = 'personal') {
  const v = l || { profile, kind: 'personal', nextDue: '', remaining: '', total: '' };
  return `<form data-form="loan" data-id="${l?.id || ''}">
    ${l ? '<h3 class="sheet-title">Credit</h3>' : ''}
    ${textField('name', 'Nume', v.name, 'required placeholder="ex. Ipotecar BT, Auto BCR"')}
    ${seg('kind', [['home', '🏠 Imobiliar'], ['personal', '🚗 Personal / auto']], v.kind)}
    ${amountField(v.payment, 'Rata lunară (lei)')}
    ${dateField('nextDue', 'Următoarea rată', v.nextDue)}
    <label class="field"><span>Câte rate mai ai</span><input name="remaining" type="number" min="0" inputmode="numeric" value="${v.remaining ?? ''}" required placeholder="ex. 240"></label>
    <label class="field"><span>Câte rate are creditul în total (opțional)</span><input name="total" type="number" min="0" inputmode="numeric" value="${v.total || ''}" placeholder="ex. 360, pentru bara de progres"></label>
    ${profileField(v.profile)}
    <p class="hint">În ziua ratei, aplicația o trece automat la cheltuieli și scade o rată.</p>
    ${footer(!!l, 'del-loan', l?.id, l ? 'Salvează' : 'Adaugă')}
  </form>`;
}

// ---------- Abonament ----------
export function subForm(s, sub, profile = 'personal') {
  const v = sub || { profile, cycle: 'monthly', nextRenewal: todayISO(), category: profile === 'firma' ? 'software' : 'abonamente', active: true };
  return `<form data-form="sub" data-id="${sub?.id || ''}">
    ${sub ? '<h3 class="sheet-title">Abonament</h3>' : ''}
    ${textField('name', 'Nume', v.name, 'required placeholder="ex. Netflix, sală, RCA"')}
    ${amountField(v.amount)}
    ${seg('cycle', [['monthly', 'Lunar'], ['yearly', 'Anual']], v.cycle)}
    ${dateField('nextRenewal', 'Următoarea plată', v.nextRenewal)}
    ${profileField(v.profile)}
    <input type="hidden" name="type" value="expense">
    ${categoryChips(s, v.category)}
    <label class="check"><input type="checkbox" name="active" ${v.active !== false ? 'checked' : ''}> Activ (îl plătesc în continuare)</label>
    <p class="hint">La data plății, aplicația îl trece automat la cheltuieli.</p>
    ${footer(!!sub, 'del-sub', sub?.id, sub ? 'Salvează' : 'Adaugă')}
  </form>`;
}

// ---------- Plată planificată ----------
export function plannedForm(s, p, profile = 'personal') {
  const v = p || { profile, date: '', category: profile === 'firma' ? 'altele-firma' : 'altele' };
  return `<form data-form="planned" data-id="${p?.id || ''}">
    ${p ? '<h3 class="sheet-title">Plată planificată</h3>' : ''}
    ${textField('name', 'Ce urmează să plătești', v.name, 'required placeholder="ex. Revizie mașină, impozit casă"')}
    ${amountField(v.amount)}
    ${dateField('date', 'Când', v.date)}
    ${profileField(v.profile)}
    <input type="hidden" name="type" value="expense">
    ${categoryChips(s, v.category)}
    <label class="check"><input type="checkbox" name="yearly" ${v.yearly ? 'checked' : ''}> Se repetă în fiecare an</label>
    ${p && !p.done ? `<button type="button" class="btn wide" data-act="planned-paid" data-arg="${p.id}">✅ Am plătit-o</button>` : ''}
    ${footer(!!p, 'del-planned', p?.id, p ? 'Salvează' : 'Adaugă')}
  </form>`;
}

/** După ce corectezi suma unei plăți de abonament sau de rată: s-a schimbat și prețul? */
export function priceChangeSheet(c) {
  const per = c.yearly ? '/an' : '/lună';
  const isSub = c.kind === 'sub';
  return `<h3 class="sheet-title">${isSub ? 'S-a scumpit' : 'S-a schimbat rata la'} «${esc(c.name)}»?</h3>
    <p class="price-change">${isSub ? 'Abonamentul e trecut' : 'Creditul e trecut'} cu <b>${lei(c.old)}${per}</b>, iar plata asta a fost <b>${lei(c.amount)}</b>.</p>
    <p class="hint">Dacă da, de la următoarea plată (${longDate(c.next)}) se trece automat cu ${lei(c.amount)}. Plățile de dinainte rămân cum sunt.</p>
    <button type="button" class="btn primary wide" data-act="linked-amount" data-arg="${c.kind}:${esc(c.id)}:${c.amount}">Da, de acum ${lei(c.amount)}${per}</button>
    <button type="button" class="btn wide sum-close" data-act="close-sheet">Nu, doar plata asta a fost altfel</button>`;
}

/** „Plătit”: suma și data se pot schimba (de ex. a ieșit mai puțin decât ai planificat). */
export function payPlannedForm(p, today) {
  const date = p.date <= today ? p.date : today;
  return `<form data-form="payPlanned" data-id="${p.id}">
    <h3 class="sheet-title">Plătit: ${esc(p.name)}</h3>
    ${amountField(p.amount, 'Cât ai plătit (lei)')}
    <p class="hint">Planificat: ${lei(p.amount)}. Dacă a ieșit altă sumă, schimb-o aici.</p>
    ${dateField('date', 'Când ai plătit', date)}
    ${p.yearly ? `<p class="hint">Se repetă anual: următoarea apare pe ${longDate(addMonths(p.date, 12))}.</p>` : ''}
    <div class="sheet-actions"><button type="button" class="btn" data-act="close-sheet">Anulează</button><button class="btn primary">Am plătit</button></div>
  </form>`;
}

// ---------- Obicei lunar ----------
export function habitForm(s, h) {
  return `<form data-form="habit" data-id="${h.id}">
    <h3 class="sheet-title">Plată lunară: ${esc(h.name || cat(s, h.category).name)}</h3>
    ${textField('name', 'Nume', h.name)}
    ${amountField(h.amount, 'Sumă aproximativă (lei)')}
    <label class="field"><span>Ziua din lună</span><input name="day" type="number" min="1" max="31" inputmode="numeric" value="${h.day}"></label>
    <p class="hint">Dispare din „Ce urmează” în luna în care înregistrezi plata.</p>
    <div class="sheet-actions">
      <button type="button" class="btn" data-act="close-sheet">Anulează</button>
      <button class="btn primary">Salvează</button>
    </div>
    <button type="button" class="btn-delete" data-act="del-habit" data-arg="${h.id}">Nu mai urmări</button>
  </form>`;
}

// ---------- Obiective ----------
export function goalForm(g) {
  const v = g || { name: '', target: '', saved: 0, deadline: '', profile: account === 'all' ? 'personal' : account };
  return `<form data-form="goal" data-id="${g?.id || ''}">
    <h3 class="sheet-title">${g ? 'Obiectiv' : 'Obiectiv nou'}</h3>
    ${textField('name', 'Nume', v.name, 'required placeholder="ex. Vacanță, mașină"')}
    ${amountField(v.target || '', 'Ținta (lei)')}
    <label class="field"><span>Strâns până acum (lei)</span><input name="saved" inputmode="decimal" value="${v.saved || ''}" placeholder="0"></label>
    <label class="field"><span>Termen (opțional)</span><input type="date" name="deadline" value="${v.deadline || ''}"></label>
    ${profileField(v.profile)}
    ${footer(!!g, 'del-goal', g?.id)}
  </form>`;
}

export function depositForm(g, amount) {
  return `<form data-form="deposit" data-id="${g.id}">
    <h3 class="sheet-title">Pune deoparte pentru «${esc(g.name)}»</h3>
    ${amountField(amount || '')}
    ${(g.profile || 'personal') === 'personal' ? '<p class="hint">Se înregistrează ca „Economii”, ca să știi exact cât îți rămâne liber.</p>' : '<p class="hint">Banii rămân în contul firmei, doar îi marchezi pentru obiectiv.</p>'}
    <div class="sheet-actions"><button type="button" class="btn" data-act="close-sheet">Anulează</button><button class="btn primary">Pune deoparte</button></div>
  </form>`;
}

// ---------- Bugete ----------
export function budgetsForm(s, profile) {
  const p = profile === 'all' ? 'personal' : profile;
  const b = s.budgets[p] || {};
  const cats = s.categories.filter((c) => c.profile === p && c.kind === 'expense');
  return `<form data-form="budgets" data-profile="${p}">
    <h3 class="sheet-title">Buget lunar – ${p === 'firma' ? 'Firmă' : 'Personal'}</h3>
    <p class="hint">Lasă gol unde nu vrei limită.</p>
    ${cats.map((c) => `<label class="field inline"><span>${c.icon} ${esc(c.name)}</span>
      <input name="b-${c.id}" inputmode="decimal" placeholder="—" value="${b[c.id] || ''}"></label>`).join('')}
    <div class="sheet-actions"><button type="button" class="btn" data-act="close-sheet">Anulează</button><button class="btn primary">Salvează</button></div>
  </form>`;
}

// ---------- Salvare ----------
const num = (v) => parseAmount(v);
const req = (fd, k) => String(fd.get(k) || '').trim();

function readCommon(form, fd, app) {
  const amount = num(fd.get('amount'));
  if (!(amount > 0)) { app.toast('Scrie o sumă mai mare ca 0'); form.amount?.focus(); return null; }
  const category = fd.get('category');
  if (!category) { app.toast('Alege o categorie'); return null; }
  return { amount, category, profile: fd.get('profile') || 'personal' };
}

export const handlers = {
  tx(form, fd, app) {
    const c = readCommon(form, fd, app);
    if (!c) return;
    const id = form.dataset.id;
    const data = { ...c, type: fd.get('type'), date: req(fd, 'date') || todayISO(), note: req(fd, 'note') };
    // Ai schimbat suma unei plăți de abonament/rată? Întrebăm dacă s-a schimbat și prețul.
    const orig = id ? app.state.transactions.find((t) => t.id === id) : null;
    const change = orig && orig.amount !== data.amount ? linkedPriceChange(app.state, { ...orig, ...data }, data.amount) : null;
    app.update((s) => {
      if (id) {
        const i = s.transactions.findIndex((t) => t.id === id);
        s.transactions[i] = { ...s.transactions[i], ...data };
      } else s.transactions.push({ id: app.uid(), ...data });
    });
    app.closeSheet();
    app.toast(id ? 'Salvat' : data.type === 'income' ? 'Venit adăugat' : 'Cheltuială adăugată');
    if (change) app.openSheet(priceChangeSheet(change), { focus: false });
  },

  sub(form, fd, app) {
    const c = readCommon(form, fd, app);
    if (!c) return;
    const name = req(fd, 'name');
    if (!name) return app.toast('Scrie numele abonamentului');
    const id = form.dataset.id;
    const nextRenewal = req(fd, 'nextRenewal') || todayISO();
    const data = { ...c, name, cycle: fd.get('cycle'), nextRenewal, day: parseISO(nextRenewal).getDate(), active: fd.get('active') === 'on' };
    app.update((s) => {
      if (id) {
        const i = s.subscriptions.findIndex((x) => x.id === id);
        s.subscriptions[i] = { ...s.subscriptions[i], ...data };
      } else s.subscriptions.push({ id: app.uid(), ...data });
    }, { chargeSubs: true });
    app.closeSheet();
    app.toast('Abonament salvat');
  },

  loan(form, fd, app) {
    const payment = num(fd.get('amount'));
    const name = req(fd, 'name');
    const nextDue = req(fd, 'nextDue');
    const remaining = Math.max(0, Math.round(Number(fd.get('remaining')) || 0));
    const total = Math.max(0, Math.round(Number(fd.get('total')) || 0));
    if (!name) return app.toast('Scrie numele creditului');
    if (!(payment > 0)) return app.toast('Scrie rata lunară');
    if (!nextDue) return app.toast('Alege data următoarei rate');
    if (!remaining) return app.toast('Scrie câte rate mai ai');
    const profile = fd.get('profile') || 'personal';
    const id = form.dataset.id;
    const data = {
      name, kind: fd.get('kind') || 'personal', payment, nextDue, day: parseISO(nextDue).getDate(), remaining,
      total: total >= remaining ? total : 0, profile, category: profile === 'firma' ? 'credite-firma' : 'credite',
    };
    app.update((s) => {
      if (id) Object.assign(s.loans.find((x) => x.id === id), data);
      else s.loans.push({ id: app.uid(), ...data });
    }, { chargeSubs: true });
    app.closeSheet();
    app.toast(id ? 'Salvat' : 'Credit adăugat');
  },

  withdraw(form, fd, app) {
    const amount = num(fd.get('wamount'));
    if (!(amount > 0)) return app.toast('Scrie suma pe care vrei s-o retragi');
    const date = req(fd, 'date') || todayISO();
    const s = app.state;
    const tax = { ...DEFAULT_TAX, ...s.settings.tax };
    const soFar = withdrawalsInYear(s.withdrawals, date.slice(0, 4)).reduce((x, w) => x + w.gross, 0);
    const c = dividendCalc(amount, { mode: fd.get('mode') || 'gross', grossSoFar: soFar, tax });
    if (!confirm(`Înregistrez retragerea? Brut ${c.gross} lei, impozit ${c.tax} lei, primești ${c.net} lei în contul personal.`)) return;
    const id = app.uid();
    app.update((st) => {
      st.withdrawals.push({ id, date, gross: c.gross, tax: c.tax, net: c.net });
      st.transactions.push({ id: app.uid(), profile: 'personal', type: 'income', amount: c.net, category: 'dividende', date, note: 'Dividende din firmă', withdrawalId: id });
    });
    app.ui.wAmount = '';
    app.toast('Retragere înregistrată');
  },

  planned(form, fd, app) {
    const c = readCommon(form, fd, app);
    if (!c) return;
    const name = req(fd, 'name');
    const date = req(fd, 'date');
    if (!name || !date) return app.toast('Completează numele și data');
    const id = form.dataset.id;
    const data = { ...c, name, date, yearly: fd.get('yearly') === 'on' };
    app.update((s) => {
      if (id) {
        const i = s.planned.findIndex((x) => x.id === id);
        s.planned[i] = { ...s.planned[i], ...data };
      } else s.planned.push({ id: app.uid(), ...data, done: false });
    });
    app.closeSheet();
    app.toast('Plată planificată salvată');
  },

  payPlanned(form, fd, app) {
    const amount = num(fd.get('amount'));
    if (!(amount > 0)) { app.toast('Scrie cât ai plătit'); form.amount?.focus(); return; }
    const date = req(fd, 'date') || todayISO();
    app.update((s) => {
      const p = s.planned.find((x) => x.id === form.dataset.id);
      if (p) s.transactions.push(payPlanned(p, { amount, date }, app.uid));
    });
    app.closeSheet();
    app.toast('Trecut la cheltuieli');
  },

  habit(form, fd, app) {
    const amount = num(fd.get('amount'));
    const day = Math.min(31, Math.max(1, Number(fd.get('day')) || 1));
    app.update((s) => {
      const h = s.habits.find((x) => x.id === form.dataset.id);
      Object.assign(h, { name: req(fd, 'name'), amount: amount > 0 ? amount : h.amount, day });
    });
    app.closeSheet();
  },

  goal(form, fd, app) {
    const name = req(fd, 'name');
    const target = num(fd.get('amount'));
    if (!name || !(target > 0)) return app.toast('Completează numele și ținta');
    const saved = num(fd.get('saved')) || 0;
    const id = form.dataset.id;
    const data = { name, target, saved, deadline: req(fd, 'deadline'), profile: fd.get('profile') || 'personal' };
    app.update((s) => {
      if (id) Object.assign(s.goals.find((g) => g.id === id), data);
      else s.goals.push({ id: app.uid(), ...data });
    });
    app.closeSheet();
  },

  deposit(form, fd, app) {
    const amount = num(fd.get('amount'));
    if (!(amount > 0)) return app.toast('Scrie o sumă');
    app.update((s) => {
      const g = s.goals.find((x) => x.id === form.dataset.id);
      g.saved = round2((g.saved || 0) + amount);
      // La personal, banii puși deoparte nu mai sunt „liberi”; la firmă rămân în contul firmei.
      if ((g.profile || 'personal') === 'personal') s.transactions.push({ id: app.uid(), profile: 'personal', type: 'expense', amount, category: 'economii', date: todayISO(), note: g.name, goalId: g.id });
    });
    app.closeSheet();
    app.toast('Pus deoparte 👏');
  },

  budgets(form, fd, app) {
    const p = form.dataset.profile;
    const out = {};
    for (const [k, v] of fd.entries()) {
      if (!k.startsWith('b-')) continue;
      const n = num(v);
      if (n > 0) out[k.slice(2)] = n;
    }
    app.update((s) => { s.budgets[p] = out; });
    app.closeSheet();
    app.toast('Bugete salvate');
  },
};
