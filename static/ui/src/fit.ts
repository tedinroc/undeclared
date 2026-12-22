// Finds the approved label on a larger sheet by the words both files carry. Pure functions: no DOM.
import type { Word } from './sheet';
export interface Page { w: number; h: number; words: Word[] | null; pages: number }
export interface Fit { s: number; x: number; y: number; n: number } // approved position = s * proof position + (x, y), in pixels; n = words that agree

/** Words that occur once in each file are fixed points. Every two of them propose a scale and an offset, and the proposal most words agree with wins. */
export function locate(a: Page, b: Page): Fit | null {
  const once = (s: Page) => { const m = new Map<string, Word | null>(); for (const w of s.words || []) { const k = `${w.a} ${w.s}`; m.set(k, m.has(k) ? null : w); } return m; };
  const mid = (s: Page, w: Word) => [((w.x + w.w / 2) / 100) * s.w, ((w.y + w.h / 2) / 100) * s.h], B = once(b), pts: { x: number; y: number; u: number; v: number }[] = [];
  for (const [k, p] of once(a)) { const q = B.get(k); if (p && q) { const [x, y] = mid(a, p), [u, v] = mid(b, q); pts.push({ x, y, u, v }); } }
  const near = a.w * 0.003, agree = (f: Fit) => pts.filter((p) => Math.hypot(f.s * p.u + f.x - p.x, f.s * p.v + f.y - p.y) < near); let best: Fit | null = null;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const p = pts[i], q = pts[j], U = q.u - p.u, V = q.v - p.v, X = q.x - p.x, Y = q.y - p.y; if (Math.hypot(X, Y) < a.w * 0.1) continue;
    const s = (X * U + Y * V) / (U * U + V * V || 1); if (!(s > 0.2 && s < 5) || Math.hypot(s * U - X, s * V - Y) > near) continue;
    const f = { s, x: p.x - s * p.u, y: p.y - s * p.v, n: 0 }; f.n = agree(f).length; if (!best || f.n > best.n) best = f;
  }
  if (!best || best.n < 6 || best.n < pts.length / 2) return null;
  for (let k = 0; k < 2; k++) { // least squares over the words that agree
    const on = agree(best), n = on.length, m = on.reduce((t, p) => ({ x: t.x + p.x / n, y: t.y + p.y / n, u: t.u + p.u / n, v: t.v + p.v / n }), { x: 0, y: 0, u: 0, v: 0 }); let d = 0, e = 0;
    for (const p of on) { d += (p.u - m.u) ** 2 + (p.v - m.v) ** 2; e += (p.u - m.u) * (p.x - m.x) + (p.v - m.v) * (p.y - m.y); } const s = e / d; best = { s, x: m.x - s * m.u, y: m.y - s * m.v, n };
  }
  return best;
}

/** Where the approved label lies on the proof, and whether the page cuts it off. Null when both files already have the same artboard, or when the label is not found. */
export function frame(a: Page, b: Page): (Fit & { cut: boolean }) | null {
  if (a.pages !== 1 || b.pages !== 1) return null;
  const f = locate(a, b); if (!f) return null;
  const same = Math.abs(a.w / a.h / (b.w / b.h) - 1) <= 0.01, off = Math.hypot(f.s * b.w / 2 + f.x - a.w / 2, f.s * b.h / 2 + f.y - a.h / 2); if (same && Math.abs(f.s - 1) <= 0.006 && off <= a.w * 0.004) return null;
  return { ...f, cut: Math.max(f.x, f.y, a.w - f.x - f.s * b.w, a.h - f.y - f.s * b.h) > a.w * 0.01 };
}
