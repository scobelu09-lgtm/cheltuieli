// Grafice SVG simple, fără biblioteci. Culorile vin din variabilele CSS (--s1…--s6, --s-other).
import { lei, monthLabel, esc } from './format.js';

const MAX_SLICES = 5;

/** Donut pentru împărțirea pe categorii. items: [{label, value, icon}] sortate descrescător. */
export function donut(items, { centerLabel = 'Total' } = {}) {
  const total = items.reduce((s, x) => s + x.value, 0);
  if (total <= 0) return '<p class="empty">Nicio cheltuială în luna aceasta.</p>';
  let slices = items.slice(0, MAX_SLICES).map((x, i) => ({ ...x, color: `var(--s${i + 1})` }));
  const rest = items.slice(MAX_SLICES).reduce((s, x) => s + x.value, 0);
  if (rest > 0) slices.push({ label: 'Restul', icon: '…', value: rest, color: 'var(--s-other)' });

  const r = 60;
  const c = 2 * Math.PI * r;
  const gap = slices.length > 1 ? 2 : 0; // spațiu de 2px între segmente
  let offset = 0;
  const arcs = slices.map((s) => {
    const len = (s.value / total) * c;
    const dash = Math.max(0.5, len - gap);
    const el = `<circle r="${r}" cx="80" cy="80" fill="none" stroke="${s.color}" stroke-width="22"
      stroke-dasharray="${dash} ${c - dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 80 80)">
      <title>${esc(s.label)}: ${lei(s.value)}</title></circle>`;
    offset += len;
    return el;
  }).join('');

  const legend = slices.map((s) => `
    <li><span class="dot" style="background:${s.color}"></span>
      <span class="lg-label">${esc(s.icon || '')} ${esc(s.label)}</span>
      <span class="lg-val">${lei(s.value)}</span>
      <span class="lg-pct">${Math.round((s.value / total) * 100)}%</span></li>`).join('');

  return `<div class="donut">
    <svg viewBox="0 0 160 160" role="img" aria-label="Cheltuieli pe categorii">
      ${arcs}
      <text x="80" y="74" text-anchor="middle" class="donut-cap">${esc(centerLabel)}</text>
      <text x="80" y="94" text-anchor="middle" class="donut-num">${lei(total)}</text>
    </svg>
    <ul class="legend">${legend}</ul>
  </div>`;
}

/** Bare grupate: venituri vs. cheltuieli pe luni. data: [{month, income, expense}] */
export function monthBars(data, { selected } = {}) {
  const W = 340;
  const H = 170;
  const top = 10;
  const bottom = 22;
  const plotH = H - top - bottom;
  const max = Math.max(1, ...data.map((d) => Math.max(d.income, d.expense)));
  const step = W / data.length;
  const bw = Math.min(10, (step - 6) / 2);
  const y = (v) => top + plotH - (v / max) * plotH;
  const bar = (x, v, color) => {
    if (v <= 0) return '';
    const yy = y(v);
    const h = top + plotH - yy;
    const rr = Math.min(4, bw / 2, h);
    return `<path d="M${x},${top + plotH} V${yy + rr} Q${x},${yy} ${x + rr},${yy} H${x + bw - rr} Q${x + bw},${yy} ${x + bw},${yy + rr} V${top + plotH} Z" fill="${color}"/>`;
  };
  const groups = data.map((d, i) => {
    const cx = i * step + step / 2;
    const isSel = d.month === selected;
    return `<g class="bar-g${isSel ? ' sel' : ''}">
      ${isSel ? `<rect x="${i * step + 1}" y="${top - 6}" width="${step - 2}" height="${plotH + 6}" rx="6" class="bar-sel"/>` : ''}
      ${bar(cx - bw - 1, d.income, 'var(--s1)')}
      ${bar(cx + 1, d.expense, 'var(--s2)')}
      <text x="${cx}" y="${H - 6}" text-anchor="middle" class="axis-lbl">${monthLabel(d.month, { short: true, year: false }).replace('.', '')}</text>
      <rect x="${i * step}" y="0" width="${step}" height="${H}" fill="transparent" data-act="stats-month" data-arg="${d.month}">
        <title>${monthLabel(d.month)}: venituri ${lei(d.income)}, cheltuieli ${lei(d.expense)}</title></rect>
    </g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="bars" role="img" aria-label="Venituri și cheltuieli pe ultimele 12 luni">
    <line x1="0" x2="${W}" y1="${top + plotH}" y2="${top + plotH}" class="axis"/>
    ${groups}
  </svg>
  <div class="legend-row"><span><span class="dot" style="background:var(--s1)"></span>Venituri</span>
  <span><span class="dot" style="background:var(--s2)"></span>Cheltuieli</span></div>`;
}

/** Bară de progres orizontală. */
export function progress(value, { tone = '' } = {}) {
  const p = Math.max(0, Math.min(1, value || 0));
  return `<div class="progress ${tone}"><span style="width:${(p * 100).toFixed(1)}%"></span></div>`;
}

/** Număr scurt pentru etichetele graficelor: 2.100, −980, 12,3k. */
function short(n) {
  const a = Math.abs(n);
  const s = n < 0 ? '−' : '';
  if (a >= 10000) return `${s}${(a / 1000).toLocaleString('ro-RO', { maximumFractionDigits: 1 })}k`;
  return `${s}${Math.round(a).toLocaleString('ro-RO')}`;
}

const cut = (text, n = 9) => (text.length > n ? `${text.slice(0, n - 1)}…` : text);

/**
 * Cascadă: pornește de la venit și scade pas cu pas până la cât a rămas.
 * steps: [{label, amount, kind: 'income' | 'out' | 'save' | 'left'}]; la „out”/„save” amount e pozitiv (se scade).
 */
export function waterfall(steps) {
  const W = 340;
  const H = 196;
  const top = 8;
  const plotH = H - top - 34;
  let level = 0;
  const bars = steps.map((st) => {
    let a;
    let b;
    if (st.kind === 'income') { a = 0; b = st.amount; level = st.amount; }
    else if (st.kind === 'left') { a = 0; b = st.amount; }
    else { a = level; b = level - st.amount; level = b; }
    return { ...st, lo: Math.min(a, b), hi: Math.max(a, b), end: b };
  });
  const lo = Math.min(0, ...bars.map((x) => x.lo));
  const hi = Math.max(1, ...bars.map((x) => x.hi));
  const y = (v) => top + ((hi - v) / (hi - lo)) * plotH;
  const step = W / bars.length;
  const bw = Math.min(30, step - 12);
  const color = { income: 'var(--s3)', out: 'var(--neg)', save: 'var(--accent)' };
  const body = bars.map((x, i) => {
    const bx = i * step + (step - bw) / 2;
    const fill = x.kind === 'left' ? (x.amount < 0 ? 'var(--neg)' : 'var(--s1)') : color[x.kind];
    const h = Math.max(1.5, y(x.lo) - y(x.hi));
    const link = i < bars.length - 1 && x.kind !== 'left'
      ? `<line x1="${bx + bw}" x2="${(i + 1) * step + (step - bw) / 2}" y1="${y(x.end)}" y2="${y(x.end)}" class="wf-link"/>` : '';
    const val = x.kind === 'out' || x.kind === 'save' ? -x.amount : x.amount;
    return `<rect x="${bx}" y="${y(x.hi)}" width="${bw}" height="${h}" rx="3" fill="${fill}"><title>${esc(x.label)}: ${lei(val)}</title></rect>${link}
      <text x="${i * step + step / 2}" y="${H - 18}" text-anchor="middle" class="axis-lbl">${esc(cut(x.label))}</text>
      <text x="${i * step + step / 2}" y="${H - 4}" text-anchor="middle" class="wf-val">${short(val)}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="bars wf" role="img" aria-label="${esc(steps.map((x) => `${x.label} ${Math.round(x.amount)}`).join(', '))}">
    <line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" class="axis"/>${body}</svg>`;
}

/** Cheltuieli pe săptămânile lunii. weeks: [{from, to, total}] */
export function weekBars(weeks) {
  const W = 340;
  const H = 150;
  const top = 18;
  const plotH = H - top - 20;
  const max = Math.max(1, ...weeks.map((w) => w.total));
  const step = W / weeks.length;
  const bw = Math.min(36, step - 18);
  return `<svg viewBox="0 0 ${W} ${H}" class="bars" role="img" aria-label="Cheltuieli pe săptămâni: ${weeks.map((w) => `${w.from}–${w.to}: ${Math.round(w.total)} lei`).join(', ')}">
    <line x1="0" x2="${W}" y1="${top + plotH}" y2="${top + plotH}" class="axis"/>
    ${weeks.map((w, i) => {
    const h = (w.total / max) * plotH;
    const x = i * step + (step - bw) / 2;
    return `${w.total > 0 ? `<rect x="${x}" y="${top + plotH - h}" width="${bw}" height="${h}" rx="4" fill="var(--s1)"/>` : ''}
      <text x="${i * step + step / 2}" y="${top + plotH - h - 5}" text-anchor="middle" class="wf-val">${w.total > 0 ? short(w.total) : ''}</text>
      <text x="${i * step + step / 2}" y="${H - 5}" text-anchor="middle" class="axis-lbl">${w.from === w.to ? w.from : `${w.from}–${w.to}`}</text>`;
  }).join('')}
  </svg>`;
}
