import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pdfFromJpegs } from '../js/pdf.js';
import { report } from '../js/ui/summary.js';
import { defaultCategories } from '../js/defaults.js';

test('PDF: antet, câte o pagină pe imagine și tabelul xref corect', () => {
  const fakeJpeg = (n) => new Uint8Array([0xff, 0xd8, ...Array(n).fill(7), 0xff, 0xd9]);
  const bytes = pdfFromJpegs([{ bytes: fakeJpeg(50), width: 10, height: 14 }, { bytes: fakeJpeg(80), width: 10, height: 14 }], { title: 'Rezumatul lunii noiembrie – Firmă (test)' });
  const text = Buffer.from(bytes).toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4\n'));
  assert.ok(text.trimEnd().endsWith('%%EOF'));
  assert.match(text, /\/Count 2/);
  assert.equal((text.match(/\/Type \/Page /g) || []).length, 2);
  assert.match(text, /\/Title \(Rezumatul lunii noiembrie  Firma test\)/);
  // Fiecare intrare din xref trebuie să arate exact spre începutul obiectului ei.
  const xrefAt = Number(text.match(/startxref\n(\d+)/)[1]);
  assert.ok(text.startsWith('xref', xrefAt));
  const entries = text.slice(xrefAt).split('\n').slice(3).filter((l) => / n $/.test(l));
  assert.equal(entries.length, 3 + 2 * 3);
  entries.forEach((l, i) => assert.ok(text.startsWith(`${i + 1} 0 obj`, Number(l.slice(0, 10))), `obiectul ${i + 1}`));
  // Imaginea e inclusă întreagă, cu lungimea declarată corect.
  assert.match(text, /\/Width 10 \/Height 14 .*\/Filter \/DCTDecode \/Length 54 /); // 50 + 4 octeți de marcaj JPEG
});

test('raportul lunii: pie cu economiile, tabele și secțiunile în ordine', () => {
  const T = (date, amount, category, extra = {}) => ({ id: date + category, profile: 'personal', type: 'expense', amount, category, date, note: '', ...extra });
  const s = {
    settings: { salary: 0, salaryByMonth: {}, salaryDay: 14, tax: {}, firmName: 'Test SRL' },
    categories: defaultCategories(), subscriptions: [], loans: [], withdrawals: [], habits: [], dismissed: [],
    planned: [{ id: 'p', profile: 'personal', name: 'RCA', amount: 1200, category: 'transport', date: '2026-12-18', done: false }],
    budgets: { personal: { mancare: 500 }, firma: {} },
    goals: [{ id: 'g', name: 'Vacanță', target: 2000, saved: 400, profile: 'personal' }],
    transactions: [
      T('2026-11-14', 5000, 'salariu', { type: 'income' }), T('2026-11-02', 1500, 'chirie'),
      T('2026-11-09', 600, 'mancare'), T('2026-11-15', 400, 'economii', { goalId: 'g' }),
    ],
  };
  const r = report(s, 'personal', '2026-11', '2026-12-03');
  assert.equal(r.account, 'Personal');
  assert.deepEqual(r.stats.map((x) => x.value), ['5.000 lei', '2.100 lei', '2.500 lei']);
  assert.deepEqual(r.sections.map((x) => x.kind + ':' + x.title), [
    'pie:Unde s-au dus banii', 'table:Pe categorii', 'weeks:Pe săptămâni', 'table:Cele mai mari 5 cheltuieli',
    'goals:Obiective', 'table:Ce mai urmează în decembrie',
  ]);
  const pieSec = r.sections[0];
  assert.deepEqual(pieSec.slices.map((x) => [x.label, x.value]), [['Locuință', 1500], ['Mâncare', 600], ['Pus deoparte', 400]]);
  assert.equal(Math.round(pieSec.slices.reduce((a, x) => a + x.pct, 0) * 100), 100);
  const cats = r.sections[1];
  assert.deepEqual(cats.head, ['Categorie', 'Buget', 'Cheltuit', 'vs. oct']);
  assert.equal(cats.rows[1].cells[2].tone, 'neg'); // mâncare peste buget
  const next = r.sections[5];
  assert.equal(next.rows[0].cells[1].text, 'RCA');
  assert.ok(next.notes.some((n) => n.text.includes('Mâncare')));
});
