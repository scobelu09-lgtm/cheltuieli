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
