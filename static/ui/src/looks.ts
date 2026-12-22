// What a requested change may not touch: size, colour and weight of the type, the bars of a barcode, and marks that nobody asked for. Pure functions: no DOM, no network.
import { findEan13, type Img } from './engine';
import type { Word } from './sheet';
interface Box { x: number; y: number; w: number; h: number }
type RGB = [number, number, number];
/** A word or a part of a word, in pixels. em = height of the type, line = number of its line, word = text without marks. */
interface Atom extends Box { s: string; em: number; a: number; line: number; word: boolean; space: boolean; look: Look }
interface Look { ground: RGB; ink: RGB; contrast: number; stroke: number }

const TINY = 0.75, FAINT = 0.6, DIM = 30, WHERE = ['at the top left', 'at the top', 'at the top right', 'at the left', 'in the middle', 'at the right', 'at the bottom left', 'at the bottom', 'at the bottom right'];
const gap = (p: ArrayLike<number>, q: ArrayLike<number>, i = 0, j = 0) => Math.hypot(p[i] - q[j], p[i + 1] - q[j + 1], p[i + 2] - q[j + 2]);
const clip = (g: Img, b: Box): Box => { const x = Math.max(0, Math.floor(b.x)), y = Math.max(0, Math.floor(b.y)); return { x, y, w: Math.max(0, Math.min(g.w, Math.ceil(b.x + b.w)) - x), h: Math.max(0, Math.min(g.h, Math.ceil(b.y + b.h)) - y) }; };
const grow = (b: Box, x: number, y = x): Box => ({ x: b.x - x, y: b.y - y, w: b.w + 2 * x, h: b.h + 2 * y });
const middle = (v: number[]) => [...v].sort((p, q) => p - q)[v.length >> 1];

/** The colour that covers most of a box. */
function groundOf(g: Img, b: Box): { c: RGB; share: number } {
  const n = new Uint32Array(4096), sum = new Float64Array(4096 * 3); let top = 0, all = 0;
  for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) { const i = (y * g.w + x) * 4; if (!g.data[i + 3]) continue; const k = ((g.data[i] >> 4) << 8) | ((g.data[i + 1] >> 4) << 4) | (g.data[i + 2] >> 4); n[k]++; all++; for (let q = 0; q < 3; q++) sum[k * 3 + q] += g.data[i + q]; if (n[k] > n[top]) top = k; }
  const m = n[top] || 1; return { c: [sum[top * 3] / m, sum[top * 3 + 1] / m, sum[top * 3 + 2] / m], share: all ? n[top] / all : 0 };
}
/** Ink against its ground. The stroke is ink area over outline, so it does not depend on which letters there are or on where the box ends. */
function lookOf(g: Img, box: Box): Look {
  const b = clip(g, box), ground = groundOf(g, b).c, d: number[] = []; let far = 0;
  for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) { const i = (y * g.w + x) * 4, v = g.data[i + 3] ? gap(g.data, ground, i) : 0; d.push(v); if (v > far) far = v; }
  const top = [...d].sort((p, q) => q - p)[Math.min(d.length - 1, 5)] || 0, ink: RGB = [0, 0, 0]; let n = 0;
  d.forEach((v, k) => { if (v < top * 0.88) return; const i = ((b.y + ((k / b.w) | 0)) * g.w + b.x + (k % b.w)) * 4; for (let q = 0; q < 3; q++) ink[q] += g.data[i + q]; n++; });
  for (let q = 0; q < 3; q++) ink[q] /= n || 1;
  const contrast = top < 8 ? 0 : gap(ink, ground); let area = 0, edge = 0;
  if (contrast) for (let y = 0; y < b.h - 1; y++) for (let x = 0; x < b.w - 1; x++) { const k = y * b.w + x, v = Math.min(1, d[k] / contrast); area += v; edge += Math.hypot(Math.min(1, d[k + 1] / contrast) - v, Math.min(1, d[k + b.w] / contrast) - v); }
  return { ground, ink, contrast, stroke: edge ? (2 * area) / edge : 0 };
}

/** Another colour, not a paler print of the same one: the step from ground to ink points elsewhere. */
const turned = (p: Look, q: Look) => { let s = 0; for (let i = 0; i < 3; i++) s += (p.ink[i] - p.ground[i]) * (q.ink[i] - q.ground[i]); return q.contrast > 40 && s < 0.96 * p.contrast * q.contrast; };

const NARROW = /[iljtfrI.,:;'"“”‘’!|()[\]/-]/, WIDE = /[mwMW@%]/, wide = (s: string) => [...s].reduce((n, c) => n + (NARROW.test(c) ? 0.55 : WIDE.test(c) ? 1.5 : 1), 0);
/** Words in reading order, cut where letters meet marks: a file with one bold word splits “(milk),” in three, a file without it does not. */
function atoms(g: Img, words: Word[], zone: Box): Atom[] {
  const px = words.filter((w) => { const x = w.x + w.w / 2, y = w.y + w.h / 2; return x >= zone.x && x <= zone.x + zone.w && y >= zone.y && y <= zone.y + zone.h; }).map((w) => ({ s: w.s.normalize('NFKC'), a: w.a, x: (w.x / 100) * g.w, y: (w.y / 100) * g.h, w: (w.w / 100) * g.w, h: (w.h / 100) * g.h }));
  const side = (a: number) => Math.abs(a) % 180 === 90, t = (a: number) => (-a * Math.PI) / 180, u = (w: Box & { a: number }) => (w.x + w.w / 2) * Math.cos(t(w.a)) - (w.y + w.h / 2) * Math.sin(t(w.a)), v = (w: Box & { a: number }) => (w.x + w.w / 2) * Math.sin(t(w.a)) + (w.y + w.h / 2) * Math.cos(t(w.a)), em = (w: Box & { a: number }) => (side(w.a) ? w.w : w.h);
  const lines: (typeof px)[] = []; for (const w of px.filter((w) => w.a % 90 === 0).sort((p, q) => p.a - q.a || v(p) - v(q))) { const l = lines.at(-1), k = l?.at(-1); if (k && k.a === w.a && Math.abs(v(w) - v(k)) < Math.min(em(w), em(l![0])) * 0.45) l!.push(w); else lines.push([w]); }
  const out: Atom[] = [];
  lines.forEach((l, line) => {
    const whole: typeof px = []; let end = -1e9;
    const spaced = new Set<(typeof px)[0]>(), long = (w: (typeof px)[0]) => (side(w.a) ? w.h : w.w);
    for (const w of l.sort((p, q) => u(p) - u(q))) { // a file may also cut a word at a kerning pair
      const k = whole.at(-1), from = u(w) - long(w) / 2, near = from - end < em(w) * 0.12; end = from + long(w);
      if (k && near && w.a === 0 && Math.abs(k.h - w.h) < 0.5 && /[\p{L}\p{N}]$/u.test(k.s) && /^[\p{L}\p{N}]/u.test(w.s)) { k.s += w.s; k.w = w.x + w.w - k.x; continue; }
      if (!near) spaced.add(w); whole.push(w);
    }
    for (const w of whole) {
      const parts = w.a ? [w.s] : w.s.match(/[\p{L}\p{N}]+(?:[.,'’-][\p{L}\p{N}]+)*|[^\p{L}\p{N}]+/gu) || [], all = wide(w.s) || 1; let at = 0;
      parts.forEach((s, i) => { const n = wide(s), box = { x: w.x + (at / all) * w.w, y: w.y, w: w.a ? w.w : (n / all) * w.w, h: w.h }; at += n; out.push({ ...box, s, em: em(w), a: w.a, line, word: /[\p{L}\p{N}]/u.test(s), space: !i && spaced.has(w), look: lookOf(g, box) }); });
    }
  });
  return out;
}

/** Longest common run of words, in order: [approved, proof]. */
function pair(a: Atom[], b: Atom[], key: (s: string) => string): [Atom, Atom][] {
  const n = a.length, m = b.length, A = a.map((w) => key(w.s)), B = b.map((w) => key(w.s)), t = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1)), out: [Atom, Atom][] = [];
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = A[i] === B[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  for (let i = 0, j = 0; i < n && j < m; ) if (A[i] === B[j]) out.push([a[i++], b[j++]]); else if (t[i + 1][j] >= t[i][j + 1]) i++; else j++;
  return out;
}

/** A short word that both texts happen to share, such as “of the”, is not the same print. Keep stretches that are long enough to be the old text. */
function kept(a: Atom[], b: Atom[], pairs: [Atom, Atom][]): [Atom, Atom][] {
  const A = new Map(a.filter((w) => w.word).map((w, i) => [w, i])), B = new Map(b.filter((w) => w.word).map((w, i) => [w, i])), runs: [Atom, Atom][][] = [];
  for (const p of pairs) if (p[1].word) { const l = runs.at(-1)?.at(-1); if (l && A.get(p[0]) === A.get(l[0])! + 1 && B.get(p[1]) === B.get(l[1])! + 1) runs.at(-1)!.push(p); else runs.push([p]); }
  return runs.filter((r) => r.length === A.size || r.reduce((n, p) => n + p[1].s.length, 0) >= (r.length > 1 ? 8 : 6)).flat();
}

/** The same word at the same size must be the same picture. Returns the ink that differs after the best small shift, in shares of the type height squared. */
function unlike(a: Img, b: Img, p: Atom, q: Atom): number {
  const e = p.em * 0.12, A = clip(a, { x: p.x + e, y: p.y, w: Math.max(4, p.w - 2 * e), h: p.h }), L = (g: Img, x: number, y: number) => { const i = (Math.min(g.h - 1, Math.max(0, y)) * g.w + Math.min(g.w - 1, Math.max(0, x))) * 4; return (g.data[i] * 77 + g.data[i + 1] * 150 + g.data[i + 2] * 29) >> 8; };
  const X = Math.round(q.x - p.x), Y = Math.round(q.y - p.y), R = Math.max(4, Math.round(p.em * 0.35)), T = Math.max(26, p.look.contrast * 0.16); let best = 1e18, u = 0, v = 0;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -R; dx <= R; dx++) { let s = 0; for (let y = A.y; y < A.y + A.h && s < best; y += 2) for (let x = A.x; x < A.x + A.w; x++) s += Math.abs(L(a, x, y) - L(b, x + X + dx, y + Y + dy)); if (s < best) { best = s; u = X + dx; v = Y + dy; } }
  const out = (g: Img, x: number, y: number, k: number) => { let lo = 255, hi = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const c = L(g, x + i, y + j); if (c < lo) lo = c; if (c > hi) hi = c; } return k < lo - T || k > hi + T; };
  let n = 0; for (let y = A.y; y < A.y + A.h; y++) for (let x = A.x; x < A.x + A.w; x++) if (out(b, x + u, y + v, L(a, x, y)) || out(a, x, y, L(b, x + u, y + v))) n++;
  return n / (p.em * p.em);
}

const quote = (l: Atom[]) => { const s = l.map((w, i) => (i && w.space ? ' ' : i && w.line !== l[i - 1].line ? ' ' : '') + w.s).join(''); return `“${s.length > 60 ? `${s.slice(0, 57).trimEnd()}…` : s}”`; };
/** One sentence for each stretch of words with the same problem. */
function sentences(b: Atom[], bad: Map<Atom, string>, say: (key: string, words: Atom[]) => string): string[] {
  const out: string[] = []; let run: Atom[] = [], held: Atom[] = [], key = '';
  const cut = () => { if (run.length) out.push(say(key, run)); run = []; held = []; key = ''; };
  for (const w of b) { const k = bad.get(w); if (k && k === key) { run.push(...held, w); held = []; } else if (k) { cut(); run = [w]; key = k; } else if (run.length && !w.word) held.push(w); else cut(); }
  cut(); return out;
}

/** Type: words on both sheets keep their size, colour and weight. New words are compared with the approved type of the zone. */
function type(a: Img, b: Img, A: Atom[], B: Atom[], code: boolean, ruled: Set<number>): string[] {
  const pairs = kept(A, B, pair(A, B, (s) => (code ? s.replace(/\d/g, '0') : s))), bad = new Map<Atom, string>(), rate = new Map<Atom, number>(), old = new Set(pairs.map((p) => p[1]));
  for (const [p, q] of pairs) {
    const r = q.em / p.em, k: string[] = [], u = p.look, v = q.look; rate.set(q, r); if (Math.abs(r - 1) > 0.04) k.push(r < 1 ? 'smaller' : 'larger');
    if (u.contrast > DIM && v.contrast < DIM) k.splice(0, 9, 'unseen'); else if (u.contrast) {
      const faint = v.contrast / u.contrast, far = gap(u.ink, v.ink) > 60; if (far && turned(u, v)) k.push('colour'); else if (faint < (r < 0.8 ? 0.65 : 0.82)) k.push('paler'); else if (r > 0.6 && far) k.push('colour');
      if (gap(u.ground, v.ground) > 60) k.push('ground');
      const heavy = v.stroke / q.em / (u.stroke / p.em || 1), same = p.s === q.s && !code && !ruled.has(q.line); // the bars may touch the digits below them
      if (r > 0.75 && same && !k.includes('ground')) { if (heavy < 0.84) k.push('light'); else if (heavy > 1.19) k.push('bold'); }
      if (!k.length && same && unlike(a, b, p, q) > 0.05) k.push('other');
    }
    if (k.length) bad.set(q, k.join());
  }
  const out = sentences(B, bad, (key, l) => {
    const k = key.split(','), pct = Math.round(Math.abs(middle(l.map((w) => rate.get(w) ?? 1)) - 1) * 100), more = [k.includes('smaller') && `${pct}% smaller`, k.includes('larger') && `${pct}% larger`, k.includes('paler') && 'paler'].filter(Boolean).join(' and ');
    const s = [k.includes('unseen') && 'cannot be seen in print', more && `is printed ${more} than on the approved label`, k.includes('colour') && 'is in another colour', k.includes('light') && 'is no longer in bold', k.includes('bold') && 'is now in bold', k.includes('ground') && 'is on another background colour', k.includes('other') && 'does not look the same as on the approved label'].filter(Boolean);
    return `${quote(l)} ${s.join(', and ')}.`;
  });
  const ref = A.filter((w) => w.word && w.look.contrast); if (!ref.length) return out;
  const em = Math.min(...ref.map((w) => w.em)), seen = Math.min(...ref.map((w) => w.look.contrast)), fresh = new Map<Atom, string>();
  for (const w of B) if (w.word && !old.has(w)) {
    const k: string[] = []; if (w.em < em * TINY) k.push('smaller'); if (w.look.contrast > 40 && ref.every((q) => gap(q.look.ink, w.look.ink) > 110 && turned(q.look, w.look))) k.push('colour'); else if (w.look.contrast < seen * FAINT) k.push('paler');
    if (w.look.contrast < DIM) k.splice(0, 9, 'unseen'); if (k.length) fresh.set(w, k.join());
  }
  return [...out, ...sentences(B, fresh, (key, l) => { const k = key.split(','), pct = Math.round((1 - middle(l.map((w) => w.em)) / em) * 100), more = [k.includes('smaller') && `${pct}% smaller`, k.includes('paler') && 'much paler'].filter(Boolean).join(' and '); return `${quote(l)} ${[k.includes('unseen') && 'cannot be seen in print', more && `is printed ${more} than the approved text here`, k.includes('colour') && 'is in a colour that the approved text here does not have'].filter(Boolean).join(', and ')}.`; })];
}

/** The barcode in a zone, in pixels of the sheet. Only rows that decode count, so digits and boxes do not. */
function barsOf(g: Img, z: Box): (Box & { unit: number }) | null {
  const c: Img = { w: z.w, h: z.h, data: new Uint8ClampedArray(z.w * z.h * 4) }; for (let y = 0; y < z.h; y++) c.data.set(g.data.subarray(((z.y + y) * g.w + z.x) * 4, ((z.y + y) * g.w + z.x + z.w) * 4), y * z.w * 4);
  const f = findEan13(c); return f && { x: z.x + f.x, y: z.y + f.y, w: f.w, h: f.h, unit: f.w / 95 };
}

/** Largest solid square of ink that ends at each pixel. Type has thin strokes, a block does not. */
function solid(ink: Uint8Array, w: number, h: number): Uint16Array { const s = new Uint16Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (ink[i]) s[i] = x && y ? Math.min(s[i - 1], s[i - w], s[i - w - 1]) + 1 : 1; } return s; }

/** Places in the zone where a mark is set, in words. Specks under 12 pixels are noise. */
function places(m: Uint8Array, w: number, h: number): string {
  const at = new Set<number>();
  for (let s = 0; s < m.length; s++) if (m[s]) {
    const q = [s]; m[s] = 0; let n = 0, sx = 0, sy = 0;
    while (q.length) { const k = q.pop()!, x = k % w, y = (k / w) | 0; n++; sx += x; sy += y; for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) if (m[j * w + i]) { m[j * w + i] = 0; q.push(j * w + i); } }
    if (n >= 12) at.add(Math.min(2, Math.floor((sy / n / h) * 3)) * 3 + Math.min(2, Math.floor((sx / n / w) * 3)));
  }
  return at.size > 3 ? 'in several places' : [...at].sort().map((k) => WHERE[k]).join(', ').replace(/, ([^,]*)$/, ' and $1');
}

const JOINED = /[_\u0590-\u08ff\u0900-\u0dff]/, SOLID = /[^\p{L}\p{N}\p{P}\s]|[•■●▪◆█]/u; // underscores and scripts whose letters are joined by a line; signs that are solid by nature
const linesOf = (l: Atom[]) => [...new Set(l.map((w) => w.line))].map((k) => l.filter((w) => w.line === k)).filter((q) => q[0].a === 0 && q.some((w) => w.look.contrast));
const boxOf = (g: Img, l: Atom[]) => { const x = Math.min(...l.map((w) => w.x)), y = Math.min(...l.map((w) => w.y)); return clip(g, { x, y, w: Math.max(...l.map((w) => w.x + w.w)) - x, h: Math.max(...l.map((w) => w.y + w.h)) - y }); };
const clearest = (l: Atom[]) => l.reduce((p, q) => (q.look.contrast > p.look.contrast ? q : p)).look;
const inkOf = (g: Img, b: Box, k: Look, share: number) => { const m = new Uint8Array(b.w * b.h), least = Math.max(40, k.contrast * share); for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { const i = ((b.y + y) * g.w + b.x + x) * 4; m[y * b.w + x] = g.data[i + 3] && gap(g.data, k.ground, i) > least ? 1 : 0; } return m; };
/** The longest unbroken stretch of ink in one row, and how many rows it is thick. */
function stretch(m: Uint8Array, w: number, h: number): { n: number; y: number; thick: number } {
  let n = 0, X = 0, Y = 0, thick = 0; for (let y = 0; y < h; y++) for (let x = 0, c = 0; x < w; x++) { c = m[y * w + x] ? c + 1 : 0; if (c > n) { n = c; X = x; Y = y; } }
  for (let y = 0; y < h; y++) { let c = 0; for (let x = X - n + 1; x <= X; x++) c += m[y * w + x]; if (c > n * 0.9) thick++; } return { n, y: Y, thick };
}
/** A rule through or under a line of type is longer than any stroke of a letter. Returns the ruled lines. */
function struck(a: Img, b: Img, A: Atom[], B: Atom[], out: string[]): Set<number> {
  const usual = Math.max(1, ...linesOf(A).map((l) => { const f = boxOf(a, l); return stretch(inkOf(a, f, clearest(l), 0.3), f.w, f.h).n / l[0].em; })), ruled = new Set<number>();
  for (const l of linesOf(B)) {
    if (l.some((w) => JOINED.test(w.s))) continue; const f = boxOf(b, l), k = clearest(l), r = stretch(inkOf(b, f, k, 0.3), f.w, f.h);
    if (r.n < Math.max(36, Math.max(2.2, usual * 1.6) * l[0].em) || r.thick > Math.max(4, l[0].em * 0.3) || stretch(inkOf(a, f, k, 0.3), f.w, f.h).n > r.n * 0.7) continue;
    ruled.add(l[0].line); out.push(`A line was added ${r.y > f.h * 0.82 ? 'under' : 'through'} ${quote(l).replace(/[.]”$/, '”')}.`);
  }
  return ruled;
}

/** Ink that neither the words nor the bars explain. free: boxes that the words or bars of each sheet explain. */
function marks(a: Img, b: Img, z: Box, fa: (Box & { ground: RGB })[], fb: Box[]): { added: Uint8Array; gone: Uint8Array } {
  const { w, h } = z, A = new Uint8Array(w * h), B = new Uint8Array(w * h), added = new Uint8Array(w * h), gone = new Uint8Array(w * h), T = 42, R = 2, plain = groundOf(a, z).c;
  const paint = (m: Uint8Array, f: Box, v: number) => { for (let y = Math.max(0, Math.floor(f.y - z.y)); y < Math.min(h, Math.ceil(f.y + f.h - z.y)); y++) m.fill(v, y * w + Math.max(0, Math.floor(f.x - z.x)), y * w + Math.max(0, Math.min(w, Math.ceil(f.x + f.w - z.x)))); };
  fa.forEach((f, i) => paint(A, f, Math.min(255, i + 1))); fb.forEach((f) => paint(B, f, 1));
  // A pixel is new when its colour is outside what the other sheet shows within two pixels.
  const off = (g: Img, X: number, Y: number, q: Img, i: number) => { for (let c = 0; c < 3; c++) { let lo = 255, hi = 0; for (let y = Math.max(0, Y - R); y <= Math.min(g.h - 1, Y + R); y++) for (let x = Math.max(0, X - R); x <= Math.min(g.w - 1, X + R); x++) { const v = g.data[(y * g.w + x) * 4 + c]; if (v < lo) lo = v; if (v > hi) hi = v; } const v = q.data[i + c]; if (v < lo - T || v > hi + T) return true; } return false; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x, X = z.x + x, Y = z.y + y, i = (Y * a.w + X) * 4; if (B[k] || !b.data[i + 3]) continue;
    if (A[k]) { if (gap(b.data, fa[A[k] - 1].ground, i) > T * 1.7 && off(a, X, Y, b, i)) added[k] = 1; continue; }
    const bare = gap(b.data, plain, i) < T, was = gap(a.data, plain, i) >= T; if (off(a, X, Y, b, i)) (bare && was ? gone : added)[k] = 1; else if (off(b, X, Y, a, i)) gone[k] = 1;
  }
  return { added, gone };
}

/** Blocks and foreign colours that sit on the type itself. */
function blocks(a: Img, b: Img, z: Box, A: Atom[], B: Atom[], added: Uint8Array) {
  const put = (x: number, y: number) => { x -= z.x; y -= z.y; if (x >= 0 && y >= 0 && x < z.w && y < z.h) added[y * z.w + x] = 1; };
  for (const q of B) {
    if (!q.look.contrast) continue; const f = clip(b, q), { ground: G, ink: K, contrast: c } = q.look; // print is ground, ink or a mix of the two
    for (let y = f.y; y < f.y + f.h; y++) for (let x = f.x; x < f.x + f.w; x++) { const i = (y * b.w + x) * 4, t = Math.max(0, Math.min(1, ((b.data[i] - G[0]) * (K[0] - G[0]) + (b.data[i + 1] - G[1]) * (K[1] - G[1]) + (b.data[i + 2] - G[2]) * (K[2] - G[2])) / (c * c))); if (Math.hypot(b.data[i] - G[0] - t * (K[0] - G[0]), b.data[i + 1] - G[1] - t * (K[1] - G[1]), b.data[i + 2] - G[2] - t * (K[2] - G[2])) > 80) put(x, y); }
  }
  const thick = (g: Img, l: Atom[]) => { const f = boxOf(g, l), s = solid(inkOf(g, f, clearest(l), 0.6), f.w, f.h); let most = 0; for (const v of s) if (v > most) most = v; return { f, s, most }; };
  const usual = Math.max(0, ...linesOf(A).map((l) => thick(a, l).most / l[0].em)); // the widest solid square in the approved type
  for (const l of linesOf(B)) if (!l.some((w) => SOLID.test(w.s))) { const { f, s } = thick(b, l), least = Math.max(7, l[0].em * Math.max(0.42, usual * 1.5)); s.forEach((v, i) => { if (v >= least) for (let q = 0; q < 4; q++) for (let p = 0; p < 4; p++) put(f.x + (i % f.w) - p, f.y + ((i / f.w) | 0) - q); }); }
}

/** A file without words: only what is safe to say from the picture. Needs a plain ground. */
function picture(a: Img, b: Img, z: Box, out: string[]) {
  const ga = groundOf(a, z), gb = groundOf(b, z); if (ga.share < 0.55 || gb.share < 0.55 || gap(ga.c, gb.c) > 40) return; const { w, h } = z;
  const scan = (g: Img, G: RGB) => {
    const ink = new Uint8Array(w * h), hue = new Set<number>(), odd: [number, number][] = [], rows: { y: number; h: number; x0: number; x1: number; c: number }[] = []; let row: (typeof rows)[0] | null = null;
    for (let y = 0; y < h; y++) { let n = 0, x0 = w, x1 = 0, c = 0; for (let x = 0; x < w; x++) { const i = ((z.y + y) * g.w + z.x + x) * 4, k = y * w + x; if (!g.data[i + 3]) continue; const d = gap(g.data, G, i); if (d > 90) ink[k] = 1; if (d > 36) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (d > c) c = d; } if (d > 140) { const key = [0, 1, 2].reduce((s, q) => s * 17 + Math.round(((g.data[i + q] - G[q]) / d) * 8 + 8), 0); hue.add(key); odd.push([k, key]); } } if (n < 3) row = null; else { if (!row) rows.push((row = { y, h: 0, x0, x1, c: 0 })); row.h++; row.x0 = Math.min(row.x0, x0); row.x1 = Math.max(row.x1, x1); row.c = Math.max(row.c, c); } }
    let run = 0; for (let y = 0; y < h; y++) for (let x = 0, c = 0; x < w; x++) { c = ink[y * w + x] ? c + 1 : 0; if (c > run) run = c; }
    return { s: solid(ink, w, h), hue, odd, rows: rows.filter((r) => r.h > 4 && r.x1 - r.x0 > r.h * 2), run };
  };
  const A = scan(a, ga.c), B = scan(b, gb.c), added = new Uint8Array(w * h); let most = 0; for (const v of A.s) if (v > most) most = v;
  B.s.forEach((v, i) => { if (v >= Math.max(9, most * 1.7)) for (let q = 0; q < 4; q++) for (let p = 0; p < 4; p++) added[i - p - q * w] = 1; });
  const near = (k: number) => { const c = [(k / 289) | 0, ((k / 17) | 0) % 17, k % 17]; for (const j of A.hue) if (Math.hypot(c[0] - ((j / 289) | 0), c[1] - (((j / 17) | 0) % 17), c[2] - (j % 17)) < 3.2) return true; return false; }, known = new Map<number, boolean>(); let other = 0; if (A.hue.size) for (const [, k] of B.odd) { if (!known.has(k)) known.set(k, near(k)); if (!known.get(k)) other++; }
  const where = places(added, w, h); if (where) out.push(`Something that is not text was added ${where}.`);
  if (other > 40 && !where) out.push('Something is printed in a colour that the approved label does not have here.');
  if (!A.rows.length) return; const high = Math.min(...A.rows.map((r) => r.h)), clear = Math.min(...A.rows.map((r) => r.c)), tall = Math.max(...A.rows.map((r) => r.h));
  if (!where && B.run > Math.max(tall * 2.4, A.run * 1.8)) out.push('A line was added through or under the text.');
  if (B.rows.some((r) => r.h < high * 0.5)) out.push('A line of text is much smaller than on the approved label.');
  if (B.rows.some((r) => r.c < clear * 0.5)) out.push('A line of text is much paler than on the approved label.');
}

/**
 * a: the approved sheet. b: the proof, redrawn on the grid of the approved sheet. Words: percent of the approved sheet, null when a file has none.
 * Returns one plain sentence for each thing in the zone that does not look as it should, apart from the wording.
 */
export function looks(a: Img, b: Img, wordsA: Word[] | null, wordsB: Word[] | null, zone: Box, code: boolean): string[] {
  const z = clip(a, { x: (zone.x / 100) * a.w, y: (zone.y / 100) * a.h, w: (zone.w / 100) * a.w, h: (zone.h / 100) * a.h }), out: string[] = []; if (z.w < 8 || z.h < 8) return out;
  const A = wordsA ? atoms(a, wordsA, zone) : [], B = wordsB ? atoms(b, wordsB, zone) : [], typed = A.length > 0 && B.length > 0, p = code ? barsOf(a, z) : null, q = code ? barsOf(b, z) : null;
  if (p && q) { // the code is read elsewhere; here only the shape of the bars counts
    const tall = q.h / p.h - 1, long = q.w / p.w - 1; if (Math.abs(tall) > 0.08) out.push(`The bars are ${Math.round(Math.abs(tall) * 100)}% ${tall < 0 ? 'shorter' : 'taller'} than on the approved label.`); if (Math.abs(long) > 0.04) out.push(`The bars are ${Math.round(Math.abs(long) * 100)}% ${long < 0 ? 'narrower' : 'wider'} than on the approved label.`);
  } else if (code) return typed ? type(a, b, A, B, code, new Set()) : out; // a code that cannot be read is an error of its own
  if (typed) { const ruled = struck(a, b, A, B, out); out.push(...type(a, b, A, B, code, ruled)); }
  const digits = (l: Atom[]) => l.reduce((n, w) => n + w.s.replace(/\D/g, '').length, 0), below = (g: Img, c: Box & { unit: number }) => { const f = clip(g, { x: c.x, y: c.y + c.h + 3.5 * c.unit, w: c.w, h: 7 * c.unit }), G = groundOf(g, f).c; let n = 0; for (let y = f.y; y < f.y + f.h; y++) for (let x = f.x; x < f.x + f.w; x++) if (gap(g.data, G, (y * g.w + x) * 4) > 90) n++; return n; };
  if (p && q && (wordsB && A.length ? digits(A) >= 12 && digits(B) < 6 : below(a, p) > p.unit * p.unit * 40 && below(b, q) < below(a, p) * 0.4 && Math.abs(q.y + q.h - p.y - p.h) < 6 * p.unit)) out.push('The digits under the bars are missing.');
  const around = (c: (Box & { unit: number }) | null) => (c ? [{ x: c.x - 3 * c.unit, y: c.y - c.unit, w: c.w + 6 * c.unit, h: c.h + 7 * c.unit, ground: [255, 255, 255] as RGB }] : []), under = (c: (Box & { unit: number }) | null) => (c ? [{ x: c.x - 11 * c.unit, y: c.y + c.h, w: c.w + 18 * c.unit, h: 11 * c.unit, ground: [255, 255, 255] as RGB }] : []);
  if (typed || (p && q)) {
    const every = (g: Img, l: Word[] | null) => (l || []).map((w) => ({ em: Math.min((w.w / 100) * g.w, (w.h / 100) * g.h), x: (w.x / 100) * g.w, y: (w.y / 100) * g.h, w: (w.w / 100) * g.w, h: (w.h / 100) * g.h })).filter((w) => w.x < z.x + z.w + w.em && w.x + w.w > z.x - w.em && w.y < z.y + z.h + w.em && w.y + w.h > z.y - w.em).map((w) => ({ ...grow(w, w.em * 0.2, w.em * 0.24), ground: groundOf(g, clip(g, w)).c }));
    const m = marks(a, b, z, [...every(a, wordsA), ...around(p), ...(typed ? [] : under(p))], [...every(b, wordsB), ...around(q), ...(typed ? [] : [...under(q), ...under(p)])]); if (typed) blocks(a, b, z, A, B, m.added);
    const add = places(m.added, z.w, z.h), lost = places(m.gone, z.w, z.h); if (add) out.push(`Something that is not text was added ${add}.`); if (lost) out.push(`Something that is not text is missing ${lost}.`);
  } else if (!wordsB || !A.length) picture(a, b, z, out);
  return out;
}
