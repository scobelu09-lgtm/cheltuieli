// Formatare pentru afișare (fără DOM).
const nf0 = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function lei(n, { sign = false } = {}) {
  if (n == null || Number.isNaN(n)) return '–';
  const abs = Math.abs(n);
  const body = Number.isInteger(Math.round(abs * 100) / 100) ? nf0.format(abs) : nf2.format(abs);
  const s = n < 0 ? '−' : sign && n > 0 ? '+' : '';
  return `${s}${body} lei`;
}

export function pct(x, digits = 0) {
  if (x == null || Number.isNaN(x)) return '–';
  return `${(x * 100).toFixed(digits)}%`;
}

const MONTHS = ['ian.', 'feb.', 'mar.', 'apr.', 'mai', 'iun.', 'iul.', 'aug.', 'sept.', 'oct.', 'nov.', 'dec.'];
const MONTHS_LONG = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];

export function shortDate(iso) {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

export function longDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS_LONG[m - 1]} ${y}`;
}

export function monthLabel(key, { short = false, year = true } = {}) {
  const [y, m] = key.split('-').map(Number);
  const name = short ? MONTHS[m - 1] : MONTHS_LONG[m - 1];
  return year ? `${name} ${y}` : name;
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
