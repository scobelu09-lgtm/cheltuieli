// PDF fără biblioteci: desenăm rezumatul pe un canvas (pagini A4), apoi punem
// fiecare pagină ca imagine JPEG într-un fișier PDF scris de mână.
// Merge offline și păstrează diacriticele și emoji-urile, pentru că le desenează telefonul.

// ---------- Fișierul PDF ----------
const A4 = { w: 595.28, h: 841.89 }; // în puncte (1/72 inch)

/**
 * Construiește un PDF cu câte o pagină A4 pentru fiecare imagine JPEG.
 * pages: [{ bytes: Uint8Array (JPEG), width, height }] – dimensiunile în pixeli.
 */
export function pdfFromJpegs(pages, { title = 'Rezumat' } = {}) {
  const enc = new TextEncoder();
  const chunks = [];
  let length = 0;
  const offsets = [];
  const push = (data) => {
    const b = typeof data === 'string' ? enc.encode(data) : data;
    chunks.push(b);
    length += b.length;
  };
  const obj = (n, body) => { offsets[n] = length; push(`${n} 0 obj\n${body}\nendobj\n`); };

  push('%PDF-1.4\n');
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // marcaj binar
  const n = pages.length;
  const pageIds = pages.map((_, i) => 4 + i * 3);
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${n} >>`);
  // Titlul documentului: doar ASCII, ca să nu avem nevoie de codificări speciale.
  obj(3, `<< /Title (${title.normalize('NFD').replace(/[^\x20-\x7e]/g, '').replace(/[()\\]/g, '')}) /Producer (Cheltuieli) >>`);
  pages.forEach((p, i) => {
    const pageId = pageIds[i];
    const content = `q ${A4.w} 0 0 ${A4.h} 0 0 cm /Im0 Do Q`;
    obj(pageId, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.w} ${A4.h}] /Resources << /XObject << /Im0 ${pageId + 2} 0 R >> >> /Contents ${pageId + 1} 0 R >>`);
    obj(pageId + 1, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    offsets[pageId + 2] = length;
    push(`${pageId + 2} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`);
    push(p.bytes);
    push('\nendstream\nendobj\n');
  });
  const total = 3 + n * 3 + 1; // obiectele 0…ultimul
  const xref = length;
  let table = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let i = 1; i < total; i++) table += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  push(`${table}trailer\n<< /Size ${total} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

// ---------- Desenarea rezumatului ----------
const K = 2.5; // pixeli pe punct: text clar la tipărire și pe ecran
const M = 36; // margine
const CW = A4.w - 2 * M; // lățimea conținutului
const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const C = {
  ink: '#0b0b0b', ink2: '#52514e', muted: '#898781', line: '#e1e0d9', tile: '#f3f2ee',
  pos: '#006300', neg: '#c62f2f', accent: '#0f766e', bar: '#2a78d6', track: '#e8e7e1',
};
const TONE = { pos: C.pos, neg: C.neg, muted: C.muted };
const font = (size, weight = 400) => `${weight} ${size}px ${FONT}`;

class Painter {
  constructor() {
    this.pages = [];
    this.newPage();
  }

  newPage() {
    const cv = document.createElement('canvas');
    cv.width = Math.round(A4.w * K);
    cv.height = Math.round(A4.h * K);
    const ctx = cv.getContext('2d');
    ctx.scale(K, K);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, A4.w, A4.h);
    ctx.textBaseline = 'alphabetic';
    this.pages.push(cv);
    this.ctx = ctx;
    this.y = M;
  }

  /** Trece pe pagina următoare dacă nu mai încap h puncte. */
  ensure(h) {
    if (this.y + h > A4.h - M - 18) this.newPage();
  }

  text(t, x, y, { size = 10, weight = 400, color = C.ink, align = 'left', max } = {}) {
    const ctx = this.ctx;
    ctx.font = font(size, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    let s = String(t);
    if (max && ctx.measureText(s).width > max) {
      while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
      s += '…';
    }
    ctx.fillText(s, x, y);
  }

  /** Împarte textul pe rânduri care încap în lățimea dată. */
  wrap(t, width, size, weight = 400) {
    this.ctx.font = font(size, weight);
    const lines = [];
    let line = '';
    for (const word of String(t).split(/\s+/)) {
      const tryLine = line ? `${line} ${word}` : word;
      if (this.ctx.measureText(tryLine).width > width && line) { lines.push(line); line = word; } else line = tryLine;
    }
    if (line) lines.push(line);
    return lines;
  }

  para(t, { size = 9.5, color = C.muted, x = M, width = CW, gap = 4 } = {}) {
    const lh = size * 1.4;
    for (const l of this.wrap(t, width, size)) {
      this.ensure(lh);
      this.text(l, x, this.y + size, { size, color });
      this.y += lh;
    }
    this.y += gap;
  }

  /** Paragraf din bucăți cu stiluri diferite (de ex. suma îngroșată, colorată). */
  rich(parts, { size = 12.5 } = {}) {
    const lh = size * 1.45;
    const words = [];
    for (const p of parts) {
      for (const w of p.text.split(/(\s+)/)) if (w) words.push({ w, weight: p.bold ? 700 : 400, color: TONE[p.tone] || C.ink });
    }
    let x = M;
    this.ensure(lh);
    for (const t of words) {
      this.ctx.font = font(size, t.weight);
      const wd = this.ctx.measureText(t.w).width;
      if (/^\s+$/.test(t.w)) { if (x > M) x += wd; continue; }
      if (x + wd > M + CW && x > M) { this.y += lh; x = M; this.ensure(lh); }
      this.text(t.w, x, this.y + size, { size, weight: t.weight, color: t.color });
      x += wd;
    }
    this.y += lh + 6;
  }

  heading(title, minNext = 60) {
    this.ensure(28 + minNext);
    this.y += 10;
    this.text(title, M, this.y + 13, { size: 13, weight: 700 });
    this.y += 20;
    this.rule();
    this.y += 6;
  }

  rule(color = C.line) {
    const ctx = this.ctx;
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(M, this.y);
    ctx.lineTo(M + CW, this.y);
    ctx.stroke();
  }

  roundRect(x, y, w, h, r, fill) {
    const ctx = this.ctx;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fill();
  }
}

function drawHeader(p, r, generated) {
  p.text(`Rezumatul lunii · ${r.account}`, M, p.y + 10, { size: 10, weight: 600, color: C.accent });
  p.text(generated, M + CW, p.y + 10, { size: 8.5, color: C.muted, align: 'right' });
  p.y += 16;
  const month = r.month.charAt(0).toUpperCase() + r.month.slice(1);
  p.text(month, M, p.y + 22, { size: 24, weight: 800 });
  p.y += 34;
  p.rich(r.lead);

  // Trei casete: venit, cheltuit, rămas.
  const gap = 10;
  const w = (CW - gap * 2) / 3;
  p.ensure(52);
  r.stats.forEach((st, i) => {
    const x = M + i * (w + gap);
    p.roundRect(x, p.y, w, 46, 8, C.tile);
    p.text(st.label.toUpperCase(), x + 10, p.y + 16, { size: 8, weight: 700, color: C.muted });
    p.text(st.value, x + 10, p.y + 36, { size: 15, weight: 750, color: TONE[st.tone] || C.ink, max: w - 20 });
  });
  p.y += 54;
  for (const n of r.notes) p.para(n);
}

function drawPie(p, sec) {
  const size = 150;
  const rows = sec.slices.length;
  const h = Math.max(size, rows * 20);
  p.heading(sec.title, h);
  const ctx = p.ctx;
  const cx = M + size / 2;
  const cy = p.y + size / 2;
  const R = size / 2;
  const total = sec.slices.reduce((a, x) => a + x.value, 0);
  let a = -Math.PI / 2;
  for (const s of sec.slices) {
    const a1 = a + (s.value / total) * Math.PI * 2;
    ctx.fillStyle = s.hex;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R, a, a1);
    ctx.closePath();
    ctx.fill();
    // linie albă între felii
    if (sec.slices.length > 1) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    if (s.pct >= 0.08) {
      const mid = (a + a1) / 2;
      p.text(`${Math.round(s.pct * 100)}%`, cx + Math.cos(mid) * R * 0.62, cy + Math.sin(mid) * R * 0.62 + 3.5, { size: 9.5, weight: 700, color: '#ffffff', align: 'center' });
    }
    a = a1;
  }
  // Legenda, în dreapta.
  const lx = M + size + 24;
  const lw = M + CW - lx;
  let ly = p.y + Math.max(0, (size - rows * 20) / 2);
  for (const s of sec.slices) {
    p.roundRect(lx, ly + 4, 9, 9, 2, s.hex);
    p.text(`${s.icon || ''} ${s.label}`, lx + 16, ly + 12.5, { size: 10, max: lw - 130 });
    p.text(s.value.toLocaleString('ro-RO', { maximumFractionDigits: 2 }) + ' lei', M + CW - 40, ly + 12.5, { size: 10, weight: 600, align: 'right' });
    p.text(`${Math.round(s.pct * 100)}%`, M + CW, ly + 12.5, { size: 10, color: C.muted, align: 'right' });
    ly += 20;
  }
  p.y += h + 6;
  if (sec.hint) p.para(sec.hint);
}

function drawTable(p, sec) {
  const rowH = 19;
  p.heading(sec.title, rowH * Math.min(3, sec.rows.length + 1));
  const xs = [];
  let x = M;
  for (const w of sec.widths) { xs.push(x); x += w * CW; }
  const cellX = (i) => (sec.align[i] === 'r' ? xs[i] + sec.widths[i] * CW - 2 : xs[i] + (i ? 6 : 0));
  const maxW = (i) => sec.widths[i] * CW - 8;
  if (sec.head) {
    p.ensure(rowH);
    sec.head.forEach((h, i) => p.text(h, cellX(i), p.y + 11, { size: 8.5, weight: 600, color: C.muted, align: sec.align[i] === 'r' ? 'right' : 'left', max: maxW(i) }));
    p.y += 16;
  }
  for (const r of sec.rows) {
    p.ensure(rowH);
    p.rule();
    r.cells.forEach((c, i) => p.text(c.text, cellX(i), p.y + 13, {
      size: 10, weight: r.strong ? 700 : 400, color: TONE[c.tone] || C.ink, align: sec.align[i] === 'r' ? 'right' : 'left', max: maxW(i),
    }));
    p.y += rowH;
  }
  if (sec.rows.length) p.y += 4;
  if (sec.empty) p.para(sec.empty, { color: C.muted });
  if (sec.hint) p.para(sec.hint);
  for (const n of sec.notes || []) {
    const lines = p.wrap(n.text, CW - 20, 10);
    p.ensure(lines.length * 14 + 4);
    p.text(n.icon, M, p.y + 10.5, { size: 10 });
    for (const l of lines) { p.text(l, M + 20, p.y + 10.5, { size: 10, color: C.ink2 }); p.y += 14; }
    p.y += 4;
  }
}

function drawWeeks(p, sec) {
  const h = 120;
  p.heading(sec.title, h);
  const max = Math.max(1, ...sec.weeks.map((w) => w.total));
  const step = CW / sec.weeks.length;
  const bw = Math.min(48, step - 30);
  const base = p.y + h - 20;
  const plotH = h - 40;
  p.ctx.strokeStyle = C.line;
  p.ctx.lineWidth = 0.8;
  p.ctx.beginPath(); p.ctx.moveTo(M, base); p.ctx.lineTo(M + CW, base); p.ctx.stroke();
  sec.weeks.forEach((w, i) => {
    const bh = (w.total / max) * plotH;
    const x = M + i * step + (step - bw) / 2;
    if (bh > 0) p.roundRect(x, base - bh, bw, bh, 3, C.bar);
    if (w.total > 0) p.text(`${Math.round(w.total).toLocaleString('ro-RO')} lei`, x + bw / 2, base - bh - 5, { size: 9, weight: 600, align: 'center' });
    p.text(w.from === w.to ? `${w.from}` : `${w.from}–${w.to}`, x + bw / 2, base + 13, { size: 9, color: C.muted, align: 'center' });
  });
  p.y += h + 4;
}

function drawGoals(p, sec) {
  p.heading(sec.title, 40);
  for (const g of sec.goals) {
    p.ensure(40);
    p.text(g.name, M, p.y + 11, { size: 10.5, weight: 600, max: CW - 160 });
    const right = `${g.thisMonth > 0 ? `+${g.thisMonth.toLocaleString('ro-RO')} lei luna asta · ` : ''}${Math.round(g.ratio * 100)}%`;
    p.text(right, M + CW, p.y + 11, { size: 10, color: g.thisMonth > 0 ? C.pos : C.ink2, align: 'right' });
    p.roundRect(M, p.y + 17, CW, 6, 3, C.track);
    if (g.ratio > 0) p.roundRect(M, p.y + 17, Math.max(6, CW * g.ratio), 6, 3, C.accent);
    p.text(`${g.saved.toLocaleString('ro-RO')} lei din ${g.target.toLocaleString('ro-RO')} lei`, M, p.y + 34, { size: 8.5, color: C.muted });
    p.y += 42;
  }
}

/** Desenează raportul (modelul din ui/summary.js) și întoarce PDF-ul ca Blob. */
export async function summaryPdf(r, { generated = '' } = {}) {
  const p = new Painter();
  drawHeader(p, r, generated);
  for (const sec of r.sections) {
    if (sec.kind === 'pie') drawPie(p, sec);
    else if (sec.kind === 'weeks') drawWeeks(p, sec);
    else if (sec.kind === 'goals') drawGoals(p, sec);
    else if (sec.kind === 'empty') { p.heading(sec.title, 20); p.para(sec.text); }
    else drawTable(p, sec);
  }
  // Subsol pe fiecare pagină: aplicația și numărul paginii.
  p.pages.forEach((cv, i) => {
    const ctx = cv.getContext('2d');
    ctx.font = font(8);
    ctx.fillStyle = C.muted;
    ctx.textAlign = 'left';
    ctx.fillText('Cheltuieli · rezumatul lunii', M, A4.h - M + 6);
    ctx.textAlign = 'right';
    ctx.fillText(`Pagina ${i + 1} din ${p.pages.length}`, M + CW, A4.h - M + 6);
  });
  const jpegs = [];
  for (const cv of p.pages) {
    const blob = await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.9));
    jpegs.push({ bytes: new Uint8Array(await blob.arrayBuffer()), width: cv.width, height: cv.height });
  }
  return new Blob([pdfFromJpegs(jpegs, { title: `Rezumatul lunii ${r.month} - ${r.account}` })], { type: 'application/pdf' });
}
