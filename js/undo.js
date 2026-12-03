// „Anulează” după ștergere: păstrăm o copie a datelor de dinainte, cât timp e afișat mesajul.

/** Ține o singură copie de rezervă; o folosești o dată (take) sau o arunci (clear). */
export function createUndo(clone = (x) => structuredClone(x)) {
  let snap = null;
  return {
    save(state) { snap = clone(state); },
    take() { const x = snap; snap = null; return x; },
    clear() { snap = null; },
    get pending() { return snap !== null; },
  };
}
