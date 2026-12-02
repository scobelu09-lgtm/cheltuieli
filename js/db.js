// Stocare locală în IndexedDB (cu localStorage ca rezervă). Toată starea e un singur document.
import { defaultState, defaultCategories } from './defaults.js';
import { DEFAULT_TAX } from './calc.js';

const DB_NAME = 'cheltuieli';
const STORE = 'kv';
const KEY = 'state';
const LS_KEY = 'cheltuieli-state';

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const r = db.transaction(STORE).objectStore(STORE).get(KEY);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function idbSet(value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** Completează câmpurile lipsă (pentru backup-uri vechi sau incomplete). */
export function normalize(raw) {
  const base = defaultState();
  const s = { ...base, ...(raw || {}) };
  s.settings = { ...base.settings, ...(raw?.settings || {}) };
  s.settings.tax = { ...DEFAULT_TAX, ...(raw?.settings?.tax || {}) };
  s.budgets = { personal: {}, firma: {}, ...(raw?.budgets || {}) };
  for (const k of ['transactions', 'subscriptions', 'loans', 'withdrawals', 'planned', 'goals', 'habits', 'dismissed']) {
    if (!Array.isArray(s[k])) s[k] = raw ? [] : base[k];
  }
  if (!Array.isArray(s.categories) || !s.categories.length) s.categories = defaultCategories();
  else {
    // Categoriile noi din versiunile următoare se adaugă și la datele existente.
    const have = new Set(s.categories.map((c) => c.id));
    for (const c of defaultCategories()) if (!have.has(c.id)) s.categories.push(c);
  }
  return s;
}

export async function loadState() {
  try {
    const v = await idbGet();
    if (v) return normalize(v);
  } catch (e) {
    console.warn('IndexedDB indisponibil, folosesc localStorage', e);
  }
  try {
    const v = localStorage.getItem(LS_KEY);
    if (v) return normalize(JSON.parse(v));
  } catch { /* fără stocare */ }
  return defaultState();
}

let timer = null;
let pending = null;
export function saveState(state) {
  pending = state;
  clearTimeout(timer);
  timer = setTimeout(flush, 150);
}

export async function flush() {
  if (!pending) return;
  const s = pending;
  pending = null;
  try {
    await idbSet(s);
  } catch (e) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(s)); } catch { console.error('Nu pot salva datele', e); }
  }
}

export async function requestPersistence() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      return await navigator.storage.persist();
    }
    return true;
  } catch {
    return false;
  }
}

export function uid() {
  return (crypto.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
}

// Salvează înainte ca iOS să suspende aplicația.
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
addEventListener('pagehide', flush);
