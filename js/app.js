// Aplicația: stare, rutare, acțiuni.
import { loadState, saveState, flush, requestPersistence, uid, normalize } from './db.js';
import { defaultState } from './defaults.js';
import { addMonths, chargeDueSubscriptions, chargeDueLoans, todayISO, monthKey, parseAmount } from './calc.js';
import { detectHabits, payPeriod, salaryFor } from './advice.js';
import * as withdrawals from './ui/withdrawals.js';
import * as goals from './ui/goals.js';
import { lei, monthLabel, longDate, esc as escHtml } from './format.js';
import { summaryPdf } from './pdf.js';
import { createUndo } from './undo.js';
import * as home from './ui/home.js';
import * as stats from './ui/stats.js';
import * as subs from './ui/subs.js';
import * as savings from './ui/savings.js';
import * as firm from './ui/firm.js';
import * as settings from './ui/settings.js';
import * as forms from './ui/forms.js';
import * as summary from './ui/summary.js';

const ROUTES = {
  acasa: { title: 'Acasă', icon: '🏠', screen: home },
  statistici: { title: 'Statistici', icon: '📊', screen: stats },
  abonamente: { title: 'Plăți', icon: '💳', screen: subs },
  obiective: { title: 'Obiective', icon: '🎯', screen: goals },
  economii: { title: 'Bugete', icon: '💰', screen: savings },
  retrageri: { title: 'Retrageri', icon: '💸', screen: withdrawals },
  taxe: { title: 'Taxe', icon: '🏛️', screen: firm },
  setari: { title: 'Setări', icon: '⚙️', screen: settings },
  rezumat: { title: 'Rezumatul lunii', icon: '📊', screen: summary },
};

// Fiecare cont are meniul lui de jos.
const ACCOUNTS = {
  personal: { icon: '👤', label: () => 'Personal', sub: 'Salariu, cheltuieli, credite, economii', tabs: ['acasa', 'statistici', 'abonamente', 'obiective', 'economii'] },
  firma: { icon: '🏢', label: (st) => st.settings.firmName || 'Firmă', sub: 'Încasări, taxe, retrageri, obiective', tabs: ['acasa', 'abonamente', 'retrageri', 'taxe', 'obiective'] },
  all: { icon: '📊', label: () => 'Total', sub: 'Personal și firmă împreună, separat pe cont', tabs: ['acasa', 'statistici', 'abonamente', 'obiective'] },
};
const tabTitle = (r) => ROUTES[r].title;

let s = defaultState();
const undo = createUndo();
const ui = { route: 'acasa', statsMonth: null, firmYear: null, addKind: 'expense', addProfile: null, persisted: false, today: todayISO() };

const $ = (sel) => document.querySelector(sel);
const main = () => $('#main');

// ---------- Stare ----------
/** Abonamentele și ratele scadente trec automat la cheltuieli. */
function chargeSubs() {
  const today = todayISO();
  const r = chargeDueSubscriptions(s.subscriptions, today, uid);
  const l = chargeDueLoans(s.loans, today, uid);
  if (r.transactions.length) s.subscriptions = r.subscriptions;
  if (l.transactions.length) s.loans = l.loans;
  const created = [...r.transactions, ...l.transactions];
  s.transactions.push(...created);
  return created;
}

const chargedMsg = (n) => `Am trecut automat la cheltuieli ${n} ${n === 1 ? 'plată' : 'plăți'} (abonamente/rate)`;

function update(fn, { chargeSubs: charge = false } = {}) {
  // Orice altă modificare face ca „Anulează” să nu mai aibă sens (ar șterge-o și pe ea).
  if (undo.pending) { undo.clear(); hideToast(); }
  fn(s);
  if (charge) {
    const created = chargeSubs();
    if (created.length) toast(chargedMsg(created.length));
  }
  saveState(s);
  render();
}

const app = { update, uid, toast, openSheet, closeSheet, ui, get state() { return s; } };

// ---------- Randare ----------
function currentProfile() {
  return ACCOUNTS[s.settings.profile] ? s.settings.profile : 'personal';
}

function render() {
  ui.today = todayISO();
  const r = ROUTES[ui.route];
  const profile = currentProfile();
  const acc = ACCOUNTS[profile];
  forms.setAccount(profile);
  document.body.dataset.account = profile;
  $('#acc-ic').textContent = acc.icon;
  $('#acc-name').textContent = acc.label(s);
  $('#title').textContent = tabTitle(ui.route, profile);
  $('#tabbar').innerHTML = acc.tabs.map((t) => `<a href="#/${t}" class="${t === ui.route ? 'on' : ''}"><span class="ti">${ROUTES[t].icon}</span><span>${tabTitle(t, profile)}</span></a>`).join('');
  $('#settings-btn').classList.toggle('on', ui.route === 'setari');
  const y = window.scrollY;
  main().innerHTML = r.screen.render({ s, profile, today: ui.today, ui });
  window.scrollTo(0, y);
}

function route() {
  let name = (location.hash.replace(/^#\/?/, '') || 'acasa').split('?')[0];
  if (name === 'firma') name = 'taxe';
  const changed = name !== ui.route;
  ui.route = ROUTES[name] ? name : 'acasa';
  render();
  if (changed) window.scrollTo(0, 0);
}

// ---------- Sheet & toast ----------
function openSheet(html, { focus = true } = {}) {
  const sheet = $('#sheet');
  $('#sheet-body').innerHTML = html;
  sheet.hidden = false;
  $('.sheet-panel').scrollTop = 0;
  document.body.classList.add('noscroll');
  sheet.querySelectorAll('form').forEach(syncForm);
  if (focus) {
    const amt = sheet.querySelector('input[name="amount"]');
    if (amt && !amt.value) amt.focus();
  }
}

function closeSheet() {
  $('#sheet').hidden = true;
  $('#sheet-body').innerHTML = '';
  $('.sheet-panel').style.transform = '';
  document.body.classList.remove('noscroll');
}

// Tragere în jos ca să închizi (ca în aplicațiile de iPhone): din bara de sus sau când lista e derulată sus.
(() => {
  const panel = $('.sheet-panel');
  let startY = null;
  let dy = 0;
  panel.addEventListener('touchstart', (e) => {
    const onTop = e.target.closest('.sheet-top');
    if (!onTop && panel.scrollTop > 0) { startY = null; return; }
    if (!onTop && e.target.closest('input, select, textarea')) { startY = null; return; }
    startY = e.touches[0].clientY;
    dy = 0;
    panel.style.transition = 'none';
  }, { passive: true });
  panel.addEventListener('touchmove', (e) => {
    if (startY == null) return;
    dy = e.touches[0].clientY - startY;
    if (dy > 0) {
      panel.style.transform = `translateY(${dy}px)`;
      e.preventDefault();
    }
  }, { passive: false });
  panel.addEventListener('touchend', () => {
    if (startY == null) return;
    panel.style.transition = '';
    if (dy > 110) closeSheet();
    else panel.style.transform = '';
    startY = null;
  });
})();

let toastTimer;
function toast(text, { undoable = false } = {}) {
  const el = $('#toast');
  el.innerHTML = `<span>${escHtml(text)}</span>${undoable ? '<button type="button" class="toast-undo" data-act="undo">Anulează</button>' : ''}`;
  el.classList.toggle('has-undo', undoable);
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, undoable ? 6000 : 2600);
}

function hideToast() {
  clearTimeout(toastTimer);
  $('#toast').hidden = true;
  undo.clear(); // după ce dispare mesajul, ștergerea rămâne definitivă
}

/** Șterge fără întrebare, dar cu „Anulează” câteva secunde. */
function removeWithUndo(message, fn) {
  const before = structuredClone(s);
  update(fn);
  undo.save(before);
  closeSheet();
  toast(message, { undoable: true });
}

/** Arată doar categoriile potrivite cu profilul și tipul alese în formular. */
function syncForm(form) {
  const chips = form.querySelectorAll('.chip');
  if (!chips.length) return;
  const profile = form.elements.profile?.value || 'personal';
  const kind = form.elements.type?.value || 'expense';
  let checkedVisible = false;
  chips.forEach((c) => {
    const show = c.dataset.p === profile && c.dataset.k === kind;
    c.hidden = !show;
    const input = c.querySelector('input');
    if (!show && input.checked) input.checked = false;
    if (show && input.checked) checkedVisible = true;
  });
  if (!checkedVisible && form.dataset.id) {
    // la editare, dacă s-a schimbat tipul, alege prima categorie potrivită
    const first = [...chips].find((c) => !c.hidden);
    if (first) first.querySelector('input').checked = true;
  }
}

// ---------- Fișiere ----------
async function shareOrDownload(content, filename, type, { preferShare = true } = {}) {
  const blob = new Blob([content], { type });
  const file = new File([blob], filename, { type });
  if (preferShare && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return true;
    } catch (e) {
      if (e.name === 'AbortError') return false;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return true;
}

function icsText() {
  const esc = (t) => String(t).replace(/\\/g, '\\\\').replace(/[,;]/g, (m) => `\\${m}`).replace(/\n/g, '\\n');
  const d = (iso) => iso.replace(/-/g, '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const ev = [];
  const alarm = (summary, trigger) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(summary)}`, `TRIGGER:${trigger}`, 'END:VALARM'];
  const push = (id, date, summary, rrule, triggers = ['-P3D', 'PT9H']) => {
    ev.push('BEGIN:VEVENT', `UID:${id}@cheltuieli`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d(date)}`,
      `SUMMARY:${esc(summary)}`, ...(rrule ? [`RRULE:${rrule}`] : []), 'TRANSP:TRANSPARENT',
      ...triggers.flatMap((t) => alarm(summary, t)), 'END:VEVENT');
  };
  // Memento lunar, în ultima zi a lunii, ora 19: introdu salariul de luna viitoare.
  const now = new Date();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  push('salariu-lunar', `${lastDay.getFullYear()}-${String(lastDay.getMonth() + 1).padStart(2, '0')}-${lastDay.getDate()}`,
    '💼 Introdu în Cheltuieli salariul de luna viitoare', 'FREQ=MONTHLY;BYMONTHDAY=-1', ['PT19H']);
  for (const x of s.subscriptions) {
    if (x.active === false) continue;
    const monthlyRule = x.day > 28 ? 'FREQ=MONTHLY;BYMONTHDAY=-1' : 'FREQ=MONTHLY';
    push(x.id, x.nextRenewal, `💳 ${x.name} – ${lei(x.amount)}`, x.cycle === 'yearly' ? 'FREQ=YEARLY' : monthlyRule);
  }
  for (const p of s.planned) {
    if (p.done || p.date < ui.today) continue;
    push(p.id, p.date, `📌 ${p.name} – ${lei(p.amount)}`, p.yearly ? 'FREQ=YEARLY' : '');
  }
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cheltuieli//RO', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Plăți', ...ev, 'END:VCALENDAR'].join('\r\n');
}

// ---------- Acțiuni ----------
const findBy = (arr, id) => arr.find((x) => x.id === id);

const actions = {
  go: (arg) => { location.hash = `#/${arg}`; },
  'account-menu': () => {
    const cur = currentProfile();
    openSheet(`<h3 class="sheet-title">Alege contul</h3><div class="acc-list">${Object.entries(ACCOUNTS).map(([k, a]) => `
      <button type="button" class="acc-row acc-${k} ${k === cur ? 'on' : ''}" data-act="profile" data-arg="${k}">
        <span class="acc-row-ic">${a.icon}</span><span class="acc-row-main"><b>${a.label(s)}</b><small>${a.sub}</small></span>
        <span class="acc-check">${k === cur ? '✓' : ''}</span></button>`).join('')}</div>`, { focus: false });
  },
  profile: (arg) => {
    closeSheet();
    update((st) => { st.settings.profile = arg; });
    if (!ACCOUNTS[arg].tabs.includes(ui.route) && ui.route !== 'setari') location.hash = '#/acasa';
    window.scrollTo(0, 0);
    toast(`Contul ${ACCOUNTS[arg].label(s)}`);
  },
  scroll: (arg) => document.getElementById(arg)?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
  'close-sheet': closeSheet,

  'open-add': (arg) => {
    ui.addKind = arg || 'expense';
    ui.addProfile = currentProfile();
    openSheet(forms.addSheet(s, ui.addKind, ui.addProfile));
  },
  'open-add-firm': (arg) => {
    ui.addKind = arg || 'expense';
    ui.addProfile = 'firma';
    openSheet(forms.addSheet(s, ui.addKind, 'firma'));
  },
  'add-kind': (arg) => {
    ui.addKind = arg;
    const form = $('#sheet form');
    const p = form?.elements.profile?.value || ui.addProfile;
    openSheet(forms.addSheet(s, arg, p));
  },

  'edit-tx': (id) => openSheet(forms.txForm(s, findBy(s.transactions, id)), { focus: false }),
  'del-tx': (id) => {
    removeWithUndo('Tranzacție ștearsă', (st) => {
      const t = findBy(st.transactions, id);
      if (t?.goalId) {
        const g = findBy(st.goals, t.goalId);
        if (g) g.saved = Math.max(0, (g.saved || 0) - t.amount);
      }
      st.transactions = st.transactions.filter((x) => x.id !== id);
    });
  },

  // Abonament scumpit / rată schimbată: noua sumă se folosește de la următoarea plată.
  'linked-amount': (arg) => {
    const [kind, id, amount] = String(arg).split(':');
    const value = Number(amount);
    if (!(value > 0)) return;
    update((st) => {
      const item = kind === 'sub' ? findBy(st.subscriptions, id) : findBy(st.loans, id);
      if (!item) return;
      if (kind === 'sub') item.amount = value;
      else item.payment = value;
    });
    closeSheet();
    toast(kind === 'sub' ? 'Abonament actualizat' : 'Rata actualizată');
  },
  'pay-tab': (tab) => { ui.payTab = tab; render(); },
  'budget-profile': (p) => { ui.budgetProfile = p; render(); },
  'toggle-upcoming': () => { ui.allUpcoming = !ui.allUpcoming; render(); },
  'edit-loan': (id) => openSheet(forms.loanForm(s, findBy(s.loans, id)), { focus: false }),
  'del-loan': (id) => {
    removeWithUndo('Credit șters (ratele plătite rămân)', (st) => { st.loans = st.loans.filter((x) => x.id !== id); });
  },
  'edit-sub': (id) => openSheet(forms.subForm(s, findBy(s.subscriptions, id)), { focus: false }),
  'del-sub': (id) => {
    removeWithUndo('Abonament șters (plățile făcute rămân)', (st) => { st.subscriptions = st.subscriptions.filter((x) => x.id !== id); });
  },

  'edit-planned': (id) => openSheet(forms.plannedForm(s, findBy(s.planned, id)), { focus: false }),
  'del-planned': (id) => {
    removeWithUndo('Plată planificată ștearsă', (st) => { st.planned = st.planned.filter((x) => x.id !== id); });
  },
  // „Plătit” deschide o fereastră în care poți corecta suma și data.
  'planned-paid': (id) => {
    const p = findBy(s.planned, id);
    if (p) openSheet(forms.payPlannedForm(p, ui.today), { focus: false });
  },
  'planned-skip': (id) => removeWithUndo('Scoasă din „De confirmat”', (st) => {
    const p = findBy(st.planned, id);
    if (p.yearly) p.date = addMonths(p.date, 12);
    else st.planned = st.planned.filter((x) => x.id !== id);
  }),

  'habit-yes': (key) => {
    const h = detectHabits(s, ui.today).find((x) => x.key === key);
    if (!h) return;
    update((st) => { st.habits.push({ id: uid(), ...h, status: 'confirmed' }); });
    toast('Adăugat la „Ce urmează”');
  },
  'habit-no': (key) => update((st) => { st.habits.push({ id: uid(), key, status: 'dismissed' }); }),
  'edit-habit': (id) => openSheet(forms.habitForm(s, findBy(s.habits, id)), { focus: false }),
  'del-habit': (id) => removeWithUndo('Plata lunară scoasă din „Ce urmează”', (st) => { findBy(st.habits, id).status = 'dismissed'; }),

  'revenue-none': (key) => update((st) => { st.settings.revenueNone = { ...(st.settings.revenueNone || {}), [key]: true }; }),
  'withdraw-mode': (m) => { ui.wMode = m; render(); },
  'del-withdrawal': (id) => {
    removeWithUndo('Retragere ștearsă (și venitul de la Personal)', (st) => {
      st.withdrawals = st.withdrawals.filter((w) => w.id !== id);
      st.transactions = st.transactions.filter((t) => t.withdrawalId !== id);
    });
  },
  'add-salary': () => update((st) => {
    const { start } = payPeriod(st.settings, ui.today);
    st.transactions.push({ id: uid(), profile: 'personal', type: 'income', amount: salaryFor(st.settings, monthKey(start)).amount, category: 'salariu', date: start <= ui.today ? start : ui.today, note: '' });
    toast('Salariu adăugat');
  }),

  dismiss: (id) => update((st) => { st.dismissed = [...st.dismissed, id].slice(-300); }),
  undo: () => {
    const before = undo.take();
    if (!before) return;
    s = before;
    hideToast();
    saveState(s);
    render();
    toast('Refăcut ↩︎');
  },

  'new-goal': () => openSheet(forms.goalForm(null)),
  'edit-goal': (id) => openSheet(forms.goalForm(findBy(s.goals, id)), { focus: false }),
  'del-goal': (id) => {
    removeWithUndo('Obiectiv șters', (st) => { st.goals = st.goals.filter((x) => x.id !== id); });
  },
  'goal-deposit': (arg) => {
    const [id, amount] = String(arg).split(':');
    const g = findBy(s.goals, id);
    if (g) openSheet(forms.depositForm(g, amount));
  },
  budgets: (p) => openSheet(forms.budgetsForm(s, p), { focus: false }),

  'stats-month': (key) => {
    if (key > monthKey(ui.today)) return;
    ui.statsMonth = key;
    if (ui.route !== 'statistici') location.hash = '#/statistici';
    else render();
  },
  'clear-search': () => { ui.query = ''; render(); },
  'open-summary': (key) => {
    ui.summaryMonth = key || summary.defaultMonth(ui.today);
    if (ui.route !== 'rezumat') location.hash = '#/rezumat';
    else render();
  },
  // PDF: întâi îl pregătim, apoi butonul „Salvează sau trimite” deschide meniul de partajare
  // (iPhone-ul cere ca partajarea să pornească direct dintr-o apăsare).
  'summary-pdf': async (key, btn) => {
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Pregătesc PDF-ul…'; }
    const profile = currentProfile();
    try {
      const r = summary.report(s, profile, key || summary.defaultMonth(ui.today), ui.today);
      const blob = await summaryPdf(r, { generated: `Generat pe ${longDate(ui.today)}` });
      ui.pdf = { blob, name: `rezumat-${r.key}-${profile === 'all' ? 'total' : profile}.pdf` };
      openSheet(`<h3 class="sheet-title">📄 PDF-ul e gata</h3>
        <p class="hint">Rezumatul lunii ${escHtml(r.month)} · ${escHtml(r.account)} (${Math.max(1, Math.round(blob.size / 1024))} KB).
          Alege „Salvează în Fișiere” ca să-l păstrezi, sau trimite-l pe e-mail ori WhatsApp.</p>
        <button type="button" class="btn primary wide" data-act="share-pdf">📤 Salvează sau trimite</button>
        <button type="button" class="btn wide sum-close" data-act="close-sheet">Închide</button>`, { focus: false });
    } catch (e) {
      console.error(e);
      toast('Nu am putut face PDF-ul. Încearcă din nou.');
    } finally {
      if (btn?.isConnected) { btn.disabled = false; btn.textContent = '📄 Descarcă PDF'; }
    }
  },
  'share-pdf': () => {
    if (ui.pdf) shareOrDownload(ui.pdf.blob, ui.pdf.name, 'application/pdf');
  },
  'summary-month': (key) => {
    if (key > monthKey(ui.today)) return;
    ui.summaryMonth = key;
    render();
    window.scrollTo(0, 0);
  },
  'firm-year': (y) => { ui.firmYear = Number(y); render(); },

  'add-cat': (arg) => {
    const [profile, kind] = arg.split(':');
    const name = prompt('Numele categoriei noi:');
    if (!name?.trim()) return;
    update((st) => { st.categories.push({ id: uid(), name: name.trim(), icon: '🏷️', profile, kind, group: 'want' }); });
  },
  'del-cat': (id) => {
    const used = s.transactions.some((t) => t.category === id) || s.subscriptions.some((x) => x.category === id) || s.planned.some((x) => x.category === id);
    if (used) return toast('Categoria e folosită. Poți doar s-o redenumești.');
    removeWithUndo('Categorie ștearsă', (st) => { st.categories = st.categories.filter((c) => c.id !== id); });
  },

  'export-backup': async () => {
    await flush();
    const name = `cheltuieli-backup-${ui.today}.json`;
    const ok = await shareOrDownload(JSON.stringify(s, null, 1), name, 'application/json');
    if (ok) update((st) => { st.lastBackup = ui.today; });
  },
  'export-ics': () => shareOrDownload(icsText(), 'plati.ics', 'text/calendar', { preferShare: false }),
  wipe: () => {
    if (!confirm('Ștergi TOATE datele de pe acest telefon? Nu se poate anula.')) return;
    if (!confirm('Sigur? Fă întâi un backup dacă vrei să le păstrezi.')) return;
    s = defaultState();
    saveState(s);
    render();
    toast('Datele au fost șterse');
  },
};

const changeActions = {
  'import-backup': async (input) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data || !Array.isArray(data.transactions)) throw new Error('format');
      if (!confirm(`Înlocuiești datele actuale cu backup-ul (${data.transactions.length} tranzacții)?`)) return;
      s = normalize(data);
      update(() => {}, { chargeSubs: true });
      toast('Backup importat');
    } catch {
      toast('Fișierul nu e un backup valid');
    }
  },
};

const settingsForms = {
  'settings-salary': (form, fd) => update((st) => {
    st.settings.salary = Math.max(0, parseAmount(fd.get('salary')) || 0);
    st.settings.salaryDay = Math.min(31, Math.max(1, Number(fd.get('salaryDay')) || 1));
    st.settings.salaryByMonth ||= {};
    for (const [k, v] of fd.entries()) {
      if (!k.startsWith('m-')) continue;
      const n = parseAmount(v);
      if (n > 0) st.settings.salaryByMonth[k.slice(2)] = n;
      else delete st.settings.salaryByMonth[k.slice(2)];
    }
    toast('Salvat');
  }),
  'revenue-month': (form, fd) => {
    const n = parseAmount(fd.get('amount'));
    if (!(n > 0)) { toast('Scrie suma încasată, în lei'); form.elements.amount.focus(); return; }
    const key = form.dataset.month;
    const [y, m] = key.split('-').map(Number);
    const last = new Date(y, m, 0).getDate();
    update((st) => {
      st.transactions.push({ id: uid(), profile: 'firma', type: 'income', amount: n, category: 'incasari', date: `${key}-${String(last).padStart(2, '0')}`, note: `Încasări ${monthLabel(key, { year: false })}`, monthTotal: key });
    });
    toast(`Încasări ${monthLabel(key, { year: false })}: ${lei(n)}`);
  },
  'settings-firm': (form, fd) => update((st) => {
    st.settings.firmName = String(fd.get('firmName') || '').trim();
    toast('Salvat');
  }),
  'salary-plan': (form, fd) => {
    const n = parseAmount(fd.get('amount'));
    if (!(n > 0)) { toast('Scrie salariul net, în lei'); form.elements.amount.focus(); return; }
    update((st) => {
      st.settings.salaryByMonth ||= {};
      st.settings.salaryByMonth[form.dataset.month] = n;
    });
    toast(`Salariul de ${monthLabel(form.dataset.month, { year: false })} salvat: ${lei(n)}`);
  },
  'settings-tax': (form, fd) => update((st) => {
    for (const k of ['microRate', 'microThresholdEur', 'eurRate', 'dividendRate', 'cassRate', 'minWage']) {
      const v = Number(fd.get(k));
      if (Number.isFinite(v) && v >= 0) st.settings.tax[k] = v;
    }
    toast('Salvat');
  }),
};

// ---------- Evenimente ----------
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.act];
  if (fn) {
    e.preventDefault();
    fn(el.dataset.arg, el);
  }
});

document.addEventListener('submit', (e) => {
  const form = e.target;
  const name = form.dataset.form;
  const fn = forms.handlers[name] || settingsForms[name];
  if (!fn) return;
  e.preventDefault();
  fn(form, new FormData(form), app);
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.change && changeActions[t.dataset.change]) return changeActions[t.dataset.change](t);
  if (t.dataset.cat) {
    const v = t.value.trim();
    if (!v) return;
    update((st) => { const c = st.categories.find((x) => x.id === t.dataset.cat); if (c) c[t.dataset.field] = v; });
    return;
  }
  const form = t.closest('form');
  if (form && (t.name === 'profile' || t.name === 'type')) syncForm(form);
});

document.addEventListener('input', (e) => {
  const t = e.target;
  const form = t.closest('form[data-form="tx"]');
  if (!form || t.name !== 'note' || form.dataset.catTouched) return;
  const note = t.value.trim().toLowerCase();
  if (note.length < 2) return;
  const type = form.elements.type.value;
  const prev = [...s.transactions].reverse().find((x) => x.type === type && (x.note || '').trim().toLowerCase() === note);
  if (!prev) return;
  const profileInput = [...form.querySelectorAll('input[name="profile"]')].find((i) => i.value === prev.profile);
  if (profileInput && !profileInput.checked) { profileInput.checked = true; syncForm(form); }
  const chip = form.querySelector(`input[name="category"][value="${CSS.escape(prev.category)}"]`);
  if (chip) chip.checked = true;
});
document.addEventListener('change', (e) => {
  if (e.target.name === 'category') { const f = e.target.closest('form'); if (f) f.dataset.catTouched = '1'; }
}, true);

document.addEventListener('input', (e) => {
  if ((e.target.name === 'wamount' || e.target.name === 'mode') && e.target.closest('form[data-form="withdraw"]')) {
    if (e.target.name === 'wamount') ui.wAmount = e.target.value;
    withdrawals.updateCalc(s, ui);
  }
  // Căutarea din Statistici: actualizează doar rezultatele, ca tastatura să rămână deschisă.
  if (e.target.name === 'q' && e.target.closest('.search')) {
    ui.query = e.target.value;
    const html = stats.searchResults(s, currentProfile(), ui.query);
    $('#search-results').innerHTML = html;
    $('#stats-month').hidden = !!html;
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.name === 'q' && e.target.closest('.search')) e.target.blur();
});

addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (undo.pending) hideToast();
  const created = chargeSubs();
  if (created.length) saveState(s);
  if (created.length || ui.today !== todayISO()) render();
});

// ---------- Pornire ----------
async function start() {
  s = await loadState();
  const created = chargeSubs();
  if (created.length) saveState(s);
  route();
  if (created.length) toast(chargedMsg(created.length));
  ui.persisted = await requestPersistence();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch((err) => console.warn('SW', err));
  }
}

start();
