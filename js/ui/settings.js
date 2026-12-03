import { esc, monthLabel } from '../format.js';
import { monthKey, shiftMonthKey } from '../calc.js';
import { card } from './common.js';

const GROUPS = [['need', 'Nevoie'], ['want', 'Dorință'], ['save', 'Economie']];
const SECTIONS = [
  ['personal', 'expense', 'Personal · cheltuieli'], ['personal', 'income', 'Personal · venituri'],
  ['firma', 'expense', 'Firmă · cheltuieli'], ['firma', 'income', 'Firmă · venituri'],
];

export function render({ s, ui, today, profile }) {
  const showPersonal = profile !== 'firma';
  const showFirm = profile !== 'personal';
  const t = s.settings.tax;
  const plan = s.settings.salaryByMonth || {};
  const cur = monthKey(today);
  const next = shiftMonthKey(cur, 1);
  const numField = (name, label, value, step = 'any') => `<label class="field inline"><span>${label}</span>
    <input name="${name}" type="number" inputmode="decimal" step="${step}" value="${value ?? ''}"></label>`;

  const catSection = ([p, k, title]) => {
    const list = s.categories.filter((c) => c.profile === p && c.kind === k);
    return `<details class="cat-sec"><summary>${title} <small>(${list.length})</small></summary>
      <ul class="list plain">${list.map((c) => `<li class="cat-row">
        <input class="cat-name" data-cat="${c.id}" data-field="name" value="${esc(c.name)}" aria-label="Nume categorie">
        ${k === 'expense' && p === 'personal' ? `<select data-cat="${c.id}" data-field="group" aria-label="Tip">${GROUPS.map(([v, l]) => `<option value="${v}" ${c.group === v ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}
        <button type="button" class="icon-btn" data-act="del-cat" data-arg="${c.id}" aria-label="Șterge">✕</button>
      </li>`).join('')}</ul>
      <button type="button" class="link" data-act="add-cat" data-arg="${p}:${k}">+ Categorie nouă</button>
    </details>`;
  };

  return `
  ${showPersonal ? card('👤 Salariu', `<form data-form="settings-salary">
    ${numField('salaryDay', 'Ziua în care îl încasezi', s.settings.salaryDay, 1)}
    ${[cur, next].map((k) => numField(`m-${k}`, `Salariul din ${monthLabel(k, { year: false })} (lei)`, plan[k] || '')).join('')}
    ${numField('salary', 'Salariu obișnuit (estimare)', s.settings.salary || '')}
    <p class="hint">Salariul e variabil: în ultima zi a fiecărei luni te întreb cât încasezi luna următoare. Până îl introduci, folosesc ultima sumă introdusă sau salariul obișnuit.</p>
    <div class="btn-row"><button class="btn primary">Salvează</button>
    <button type="button" class="btn" data-act="export-ics">📆 Memento în Calendar</button></div>
    <p class="hint">Memento-ul apare în ultima zi a fiecărei luni, la ora 19. Fișierul conține și abonamentele și plățile planificate.</p></form>`) : ''}

  ${showFirm ? card('🏢 Firma', `<form data-form="settings-firm">
    <label class="field"><span>Numele firmei</span><input name="firmName" value="${esc(s.settings.firmName || '')}" placeholder="ex. Exemplu SRL" autocomplete="off"></label>
    <p class="hint">Apare în butonul de cont, sus.</p>
    <button class="btn primary">Salvează</button></form>`) : ''}

  ${showFirm ? card('🏛️ Taxe firmă (SRL)', `<form data-form="settings-tax">
    ${numField('microRate', 'Impozit micro (%)', t.microRate)}
    ${numField('microThresholdEur', 'Plafon micro (€)', t.microThresholdEur, 1)}
    ${numField('eurRate', 'Curs EUR (lei)', t.eurRate)}
    ${numField('dividendRate', 'Impozit dividende (%)', t.dividendRate)}
    ${numField('cassRate', 'CASS (%)', t.cassRate)}
    ${numField('minWage', 'Salariu minim brut (lei)', t.minWage, 1)}
    <p class="hint">Valori implicite pentru 2026. Verifică-le cu contabilul când se schimbă legislația.</p>
    <button class="btn primary">Salvează</button></form>`) : ''}

  <h2 class="section-h">Generale</h2>
  ${card('Categorii', `${SECTIONS.map(catSection).join('')}
    <p class="hint">„Nevoie / Dorință / Economie” se folosește la regula 50/30/20.</p>`)}

  ${card('Backup', `<p class="small">Datele stau <b>doar pe telefonul tău</b>. Dacă ștergi aplicația de pe ecranul principal, se pierd. Fă un backup din când în când și salvează-l în Fișiere sau iCloud Drive.</p>
    <div class="btn-row">
      <button type="button" class="btn primary" data-act="export-backup">⬇️ Exportă backup</button>
      <label class="btn">⬆️ Importă<input type="file" accept="application/json,.json" data-change="import-backup" hidden></label>
    </div>
    ${s.lastBackup ? `<p class="hint">Ultimul backup: ${esc(s.lastBackup)}</p>` : ''}
    <p class="hint">Stocare protejată: ${ui.persisted ? 'da ✅' : 'nu încă (deschide aplicația de pe ecranul principal)'}</p>`)}

  ${card('Instalare pe iPhone', `<ol class="small steps">
    <li>Deschide link-ul aplicației în <b>Safari</b>.</li>
    <li>Apasă butonul <b>Partajează</b> (pătratul cu săgeată).</li>
    <li>Alege <b>„Adaugă pe ecranul principal”</b>.</li>
    <li>Deschide aplicația de pe ecran. Merge și fără internet.</li></ol>`)}

  ${card('Zona periculoasă', `<button type="button" class="btn danger" data-act="wipe">Șterge toate datele</button>`)}
  <p class="version">Cheltuieli · v1.11</p>
  `;
}
