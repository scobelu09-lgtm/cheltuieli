// Starea inițială: categorii predefinite și setări.
import { DEFAULT_TAX } from './calc.js';

// group: need (nevoie) | want (dorință) | save (economie) – pentru regula 50/30/20
const C = (id, name, icon, profile, kind = 'expense', group = 'want', extra = {}) => ({ id, name, icon, profile, kind, group, ...extra });

export function defaultCategories() {
  return [
    // Personal – cheltuieli
    C('mancare', 'Mâncare', '🛒', 'personal', 'expense', 'need'),
    C('chirie', 'Locuință', '🏠', 'personal', 'expense', 'need'),
    C('utilitati', 'Utilități', '💡', 'personal', 'expense', 'need'),
    C('transport', 'Transport', '⛽', 'personal', 'expense', 'need'),
    C('sanatate', 'Sănătate', '💊', 'personal', 'expense', 'need'),
    C('educatie', 'Educație', '📚', 'personal', 'expense', 'need'),
    C('restaurante', 'Restaurante', '🍽️', 'personal'),
    C('distractie', 'Distracție', '🎉', 'personal'),
    C('haine', 'Haine', '👕', 'personal'),
    C('cumparaturi', 'Cumpărături', '🛍️', 'personal'),
    C('calatorii', 'Călătorii', '✈️', 'personal'),
    C('abonamente', 'Abonamente', '📺', 'personal'),
    C('credite', 'Rate credite', '🏦', 'personal', 'expense', 'need'),
    C('cadouri', 'Cadouri', '🎁', 'personal'),
    C('economii', 'Economii', '💰', 'personal', 'expense', 'save'),
    C('altele', 'Altele', '📦', 'personal'),
    // Personal – venituri
    C('salariu', 'Salariu', '💼', 'personal', 'income'),
    C('dividende', 'Dividende', '💵', 'personal', 'income'),
    C('venit-altele', 'Alte venituri', '➕', 'personal', 'income'),
    // Firmă – cheltuieli
    C('salarii-firma', 'Salarii', '👥', 'firma', 'expense', 'need'),
    C('contabilitate', 'Contabilitate', '🧾', 'firma', 'expense', 'need'),
    C('chirie-birou', 'Chirie birou', '🏢', 'firma', 'expense', 'need'),
    C('software', 'Software', '💻', 'firma'),
    C('echipamente', 'Echipamente', '🖥️', 'firma'),
    C('marketing', 'Marketing', '📣', 'firma'),
    C('transport-firma', 'Transport', '🚗', 'firma'),
    C('banca', 'Bancă', '🏦', 'firma', 'expense', 'need'),
    C('credite-firma', 'Rate credite', '💳', 'firma', 'expense', 'need'),
    C('taxe-firma', 'Taxe și impozite', '🏛️', 'firma', 'expense', 'need', { isTax: true }),
    C('altele-firma', 'Altele', '📦', 'firma'),
    // Firmă – venituri
    C('incasari', 'Încasări clienți', '🧾', 'firma', 'income'),
    C('venit-firma-altele', 'Alte venituri', '➕', 'firma', 'income'),
  ];
}

export function defaultState() {
  return {
    version: 1,
    settings: {
      salary: 0, // salariu obișnuit, folosit doar ca estimare când n-ai introdus luna
      salaryByMonth: {}, // { 'YYYY-MM': suma încasată în luna respectivă }
      salaryDay: 14,
      profile: 'personal', // contul ales: personal | firma | all (Total)
      firmName: '',
      revenueNone: {}, // luni în care firma n-a încasat nimic
      tax: { ...DEFAULT_TAX },
    },
    categories: defaultCategories(),
    transactions: [],
    subscriptions: [],
    loans: [],
    withdrawals: [], // retrageri din firmă (dividende)
    planned: [],
    budgets: { personal: {}, firma: {} },
    goals: [{ id: 'fond-urgenta', profile: 'personal', name: 'Fond de urgență', icon: '🛟', target: 0, saved: 0, deadline: '' }],
    habits: [],
    dismissed: [],
  };
}
