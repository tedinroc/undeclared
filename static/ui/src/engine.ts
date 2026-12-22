// Pixel comparison of an approved label and a printer's proof. Pure functions: no DOM, no network.
export interface Img { data: Uint8ClampedArray; w: number; h: number; from?: string } // from = how the sheet was drawn
export interface Region { id: string; x: number; y: number; w: number; h: number; ink: number; kind: 'removed' | 'added' | 'altered' }
export interface Zone { name: string; x: number; y: number; w: number; h: number }
export interface Diff { regions: Region[]; shift: { dx: number; dy: number }; warp: Warp; stats?: any; changedPx: number; ms: number }

const lum = (d: Uint8ClampedArray, i: number) => (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;

/** A proof is rarely registered to the pixel. Find the whole-sheet offset that gives the least difference. */
export function register(a: Img, b: Img, max = 8): { dx: number; dy: number } {
  const step = Math.max(2, Math.round(Math.min(a.w, a.h) / 220));
  const cost = (dx: number, dy: number, s: number) => {
    let sum = 0, n = 0;
    for (let y = max; y < a.h - max; y += s) for (let x = max; x < a.w - max; x += s) {
      const v = Math.abs(lum(a.data, (y * a.w + x) * 4) - lum(b.data, ((y + dy) * b.w + x + dx) * 4));
      sum += v > 60 ? 60 : v; n++;
    }
    return sum / n;
  };
  let best = { dx: 0, dy: 0 }, c = cost(0, 0, step);
  for (let dy = -max; dy <= max; dy++) for (let dx = -max; dx <= max; dx++) {
    const k = cost(dx, dy, step);
    if (k < c - 0.02) { c = k; best = { dx, dy }; }
  }
  return best;
}

type Plane = Float32Array;
/** Separable Gaussian. Both sheets get the same small blur, so anti-aliasing and re-sampling cancel out but missing ink does not. */
function blur(p: Plane, w: number, h: number, s: number): Plane {
  const r = Math.ceil(s * 2.6), k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * s * s))), t = k.reduce((m, v) => m + v, 0), a = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let i = 0; i < k.length; i++) k[i] /= t;
  for (let y = 0; y < h; y++) for (let x = 0, j = y * w; x < w; x++, j++) { let v = 0; for (let i = -r; i <= r; i++) { const X = x + i; v += k[i + r] * p[y * w + (X < 0 ? 0 : X >= w ? w - 1 : X)]; } a[j] = v; }
  for (let i = -r; i <= r; i++) { const c = k[i + r]; for (let y = 0; y < h; y++) { const Y = y + i, q = (Y < 0 ? 0 : Y >= h ? h - 1 : Y) * w, j = y * w; for (let x = 0; x < w; x++) o[j + x] += c * a[q + x]; } }
  return o;
}
const luma = (a: Img): Plane => { const o = new Float32Array(a.w * a.h); for (let i = 0; i < o.length; i++) o[i] = a.data[i * 4] * 0.3 + a.data[i * 4 + 1] * 0.59 + a.data[i * 4 + 2] * 0.11; return o; };

export interface Warp { s: number; r: number; tx: number; ty: number; cx: number; cy: number }
const at = (m: Warp, x: number, y: number) => { const u = x - m.cx, v = y - m.cy; return [x + m.s * u - m.r * v + m.tx, y + m.r * u + m.s * v + m.ty]; };

/** Sub-pixel position, scale and rotation of the proof. Each textured tile votes; the sheet follows the majority, so a moved block stays a finding. */
function align(A: Plane, B: Plane, w: number, h: number, dx: number, dy: number): Warp {
  const S = Math.max(40, Math.round(w / 14)), tiles: { x: number; y: number; u: number; v: number; g: number }[] = [], R = 5;
  const bil = (x: number, y: number) => { const X = Math.floor(x), Y = Math.floor(y), a = x - X, b = y - Y, i = Y * w + X; return (B[i] * (1 - a) + B[i + 1] * a) * (1 - b) + (B[i + w] * (1 - a) + B[i + w + 1] * a) * b; };
  const solve = (x0: number, y0: number, u: number, v: number) => { // Lucas-Kanade on one tile
    let g = 0;
    for (let n = 0; n < 6; n++) {
      let xx = 0, xy = 0, yy = 0, ex = 0, ey = 0;
      for (let y = y0; y < y0 + S; y += 2) for (let x = x0; x < x0 + S; x += 2) { const i = y * w + x, gx = (A[i + 1] - A[i - 1]) / 2, gy = (A[i + w] - A[i - w]) / 2; if (gx * gx + gy * gy < 4) continue; const e = Math.max(-60, Math.min(60, A[i] - bil(x + u, y + v))); xx += gx * gx; xy += gx * gy; yy += gy * gy; ex += e * gx; ey += e * gy; }
      const det = xx * yy - xy * xy; g = (xx + yy - Math.hypot(xx - yy, 2 * xy)) / 2; if (g < 400) return null;
      const du = (yy * ex - xy * ey) / det, dv = (xx * ey - xy * ex) / det; u += du; v += dv; if (Math.hypot(du, dv) < 0.01) break;
    }
    return Math.abs(u - dx) < R + 3 && Math.abs(v - dy) < R + 3 ? { u, v, g: Math.sqrt(g) } : null;
  };
  const lim = 14;
  for (let y0 = lim; y0 + S < h - lim; y0 += S) for (let x0 = lim; x0 + S < w - lim; x0 += S) {
    let best = 1e18, u = 0, v = 0, ink = 0;
    for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { let c = 0; for (let y = y0; y < y0 + S; y += 3) for (let x = x0; x < x0 + S; x += 3) c += Math.min(60, Math.abs(A[y * w + x] - B[(y + dy + b) * w + x + dx + a])); c += (Math.abs(a) + Math.abs(b)) * 0.5; if (a === 0 && b === 0) ink = c; if (c < best) { best = c; u = a; v = b; } }
    void ink; const t = solve(x0, y0, dx + u, dy + v); if (t) tiles.push({ x: x0 + S / 2, y: y0 + S / 2, ...t });
  }
  const cx = w / 2, cy = h / 2, flat: Warp = { s: 0, r: 0, tx: dx, ty: dy, cx, cy }; if (tiles.length < 4) return flat;
  const off = (m: Warp, t: (typeof tiles)[0]) => { const p = at(m, t.x, t.y); return Math.hypot(p[0] - t.x - t.u, p[1] - t.y - t.v); };
  const score = (m: Warp) => tiles.reduce((n, t) => n + t.g * Math.max(0, 1 - off(m, t) / 0.8), 0);
  const fit = (m: Warp, free: boolean): Warp => { // weighted least squares on the tiles that already agree
    for (let n = 0; n < 4; n++) {
      let W = 0, x = 0, y = 0, u = 0, v = 0; const q = tiles.map((t) => ({ ...t, k: t.g * Math.max(0, 1 - off(m, t) / 1.2) })); for (const t of q) { W += t.k; x += t.k * t.x; y += t.k * t.y; u += t.k * t.u; v += t.k * t.v; } if (!W) return m;
      x /= W; y /= W; u /= W; v /= W; let d = 0, s = 0, r = 0; if (free) { for (const t of q) { const X = t.x - x, Y = t.y - y; d += t.k * (X * X + Y * Y); s += t.k * (X * (t.u - u) + Y * (t.v - v)); r += t.k * (X * (t.v - v) - Y * (t.u - u)); } s /= d || 1; r /= d || 1; }
      m = { s, r, cx, cy, tx: u + s * (cx - x) - r * (cy - y), ty: v + r * (cx - x) + s * (cy - y) };
    }
    return m;
  };
  let still = flat, free = flat, a = -1, b = -1;
  for (const t of tiles) { const m = { ...flat, tx: t.u, ty: t.v }, k = score(m); if (k > a) { a = k; still = m; } }
  for (let i = 0; i < tiles.length; i++) for (let j = i + 1; j < tiles.length; j++) { const p = tiles[i], q = tiles[j], X = q.x - p.x, Y = q.y - p.y, d = X * X + Y * Y; if (d < (w * w) / 16) continue; const U = q.u - p.u, V = q.v - p.v, s = (X * U + Y * V) / d, r = (X * V - Y * U) / d; if (Math.abs(s) > 0.012 || Math.abs(r) > 0.012) continue; const m = { s, r, cx, cy, tx: p.u + s * (cx - p.x) - r * (cy - p.y), ty: p.v + r * (cx - p.x) + s * (cy - p.y) }, k = score(m); if (k > b) { b = k; free = m; } }
  still = fit(still, false); free = fit(free, true); // turning or scaling the sheet needs clear evidence, otherwise one moved block could bend it
  return score(free) > score(still) * 1.2 ? free : still;
}

/** Position on the proof -> position on the approved sheet, both in percent. */
export const place = (m: Warp, w: number, h: number) => (x: number, y: number) => {
  const X = (x / 100) * w, Y = (y / 100) * h; let u = X - m.tx, v = Y - m.ty; // the transform is close to identity, so a few steps invert it
  for (let i = 0; i < 4; i++) { const [p, q] = at(m, u, v); u += X - p; v += Y - q; } return { x: (u / w) * 100, y: (v / h) * 100 };
};

/** The proof redrawn on the grid of the approved sheet. Pixels the proof does not have are transparent. */
export function redraw(b: Img, m: Warp): Img {
  const { w, h } = b, o = new Uint8ClampedArray(w * h * 4), S = b.data, whole = !m.s && !m.r && Math.abs(m.tx - Math.round(m.tx)) < 0.06 && Math.abs(m.ty - Math.round(m.ty)) < 0.06;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let [X, Y] = at(m, x, y); if (whole) { X = Math.round(X); Y = Math.round(Y); } const i = (y * w + x) * 4; if (X < 0 || Y < 0 || X > w - 1 || Y > h - 1) continue;
    const u = Math.min(w - 2, Math.floor(X)), v = Math.min(h - 2, Math.floor(Y)), a = X - u, c = Y - v, j = (v * w + u) * 4, k = j + w * 4; if (S[j + 3] + S[j + 7] + S[k + 3] + S[k + 7] < 1020) continue;
    for (let q = 0; q < 3; q++) o[i + q] = (S[j + q] * (1 - a) + S[j + 4 + q] * a) * (1 - c) + (S[k + q] * (1 - a) + S[k + 4 + q] * a) * c; o[i + 3] = 255;
  }
  return { ...b, data: o };
}
const half = (a: Img, q: number, W: number, H: number): Plane => { const o = new Float32Array(W * H), d = a.data, s = a.w * 4; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * 2 * a.w + x * 2) * 4 + q; o[y * W + x] = (d[i] + d[i + 4] + d[i + s] + d[i + s + 4]) / 4; } return o; };

/** How much brightness an outline gains or loses when it moves by one pixel. Unlike the slope of the blurred sheet it does not vanish in the middle of a thin stroke. */
const outline = (p: Plane, w: number, h: number, s: number): Plane => { const o = new Float32Array(w * h); for (let y = 0; y < h - 1; y++) for (let x = 0, i = y * w; x < w - 1; x++, i++) o[i] = Math.hypot(p[i + 1] - p[i], p[i + w] - p[i]); return blur(o, w, h, s); };

/** zones (in pixels) keep neighbouring changes apart: a mark in one zone is never joined to a mark in another. weight (in pixels) is how much heavier or lighter one file may draw its type. A picture and a PDF never agree on that, two files of one kind do. */
export function compare(a: Img, b: Img, opt: { ink?: number; tone?: number; slack?: number; margin?: number; soft?: number; minInk?: number; cap?: number; merge?: number; weight?: number; zones?: { x: number; y: number; w: number; h: number }[] } = (globalThis as any).OPT || {}): Diff {
  const t0 = performance.now(), T = opt.ink ?? 34, C = opt.tone ?? 15, K = opt.slack ?? 0.45, minInk = opt.minInk ?? 5, merge = opt.merge ?? 10, fat = opt.weight ?? (a.from === b.from ? 0 : 0.35);
  if (a.w !== b.w || a.h !== b.h) throw new Error('Scale both sheets to the same size first');
  const { w, h } = a, rough = register(a, b), la = luma(a), A = blur(la, w, h, 1), warp = align(A, blur(luma(b), w, h, 1), w, h, rough.dx, rough.dy), p = redraw(b, warp), shift = { dx: Math.round(warp.tx), dy: Math.round(warp.ty) };
  for (let i = 0; i < w * h * 4; i += 4) if (!p.data[i + 3]) { p.data[i] = a.data[i]; p.data[i + 1] = a.data[i + 1]; p.data[i + 2] = a.data[i + 2]; }
  const lp = luma(p), B = blur(lp, w, h, 1);
  const mask = new Uint8Array(w * h); let changedPx = 0; const dx = 0, dy = 0; 
  // What is compared: ink = brightness at full detail; tone = brightness and colour at half detail, because JPEG blurs colour.
  const W = w >> 1, H = h >> 1, F = opt.margin ?? 1.6, planes = (s: Img) => { const [r, g, l] = [0, 1, 2].map((q) => half(s, q, W, H)), y = r.map((v, i) => v * 0.3 + g[i] * 0.59 + l[i] * 0.11); return [y, r, g, l]; };
  const ha = planes(a), hb = planes(p), ta = ha.map((c) => blur(c, W, H, 1.3)), tb = hb.map((c) => blur(c, W, H, 1.3));
  const give = (p: Plane, q: Plane, w: number, h: number, s: number, z: number) => { if (!fat) return null; const e = outline(p, w, h, s), f = outline(q, w, h, s); for (let i = 0; i < e.length; i++) e[i] = ((e[i] + f[i]) / 2) * (fat / z); return e; };
  const sets = [{ P: A, Q: B, E: give(la, lp, w, h, 1, 1), W: w, H: h, n: 32, t: T, z: 1 }, ...ta.map((P, i) => ({ P, Q: tb[i], E: give(ha[i], hb[i], W, H, 1.3, 2), W, H, n: 16, t: i ? C * 1.6 : C, z: 2 }))];
  // Difference beyond what a position error explains (K times the local edge) and what a heavier or lighter outline explains.
  const over = (P: Plane, Q: Plane, E: Plane | null, W: number, i: number, x: number, y: number, u: number, v: number) => {
    let q = Q[i], e = Q[i + 1], f = Q[i - 1], g = Q[i + W], h2 = Q[i - W];
    if (u || v) { const X = Math.floor(x + u), Y = Math.floor(y + v), a = x + u - X, b = y + v - Y, c = (k: number) => (Q[k] * (1 - a) + Q[k + 1] * a) * (1 - b) + (Q[k + W] * (1 - a) + Q[k + W + 1] * a) * b, j = Y * W + X; q = c(j); e = c(j + 1); f = c(j - 1); g = c(j + W); h2 = c(j - W); }
    const d = Math.abs(P[i] - q) - (E ? E[i] : 0); return d < 3 ? 0 : d - K * Math.hypot((P[i + 1] - P[i - 1] + e - f) / 4, (P[i + W] - P[i - W] + g - h2) / 4);
  };
  const stats: any[] = [], c = merge, gw = Math.ceil(w / c), gh = Math.ceil(h / c), hot = new Uint8Array(gw * gh);
  const lim = sets.map(({ P, Q, E, W, H, n, t, z }, i0) => { // the threshold rises with the noise of this pair, so a JPEG proof is judged as a JPEG
    const e = new Float32Array(W * H), m: number[] = []; let mx = 0; for (let y = 4; y < H - 5; y++) for (let x = 4; x < W - 5; x++) { const v = over(P, Q, E, W, y * W + x, x, y, 0, 0); if (v > 0) e[y * W + x] = v; if (v > mx) mx = v; }
    for (let Y = 0; Y + n <= H; Y += n) for (let X = 0; X + n <= W; X += n) { let k = 0, lo = 255, hi = 0; for (let y = Y; y < Y + n; y++) for (let x = X; x < X + n; x++) { const i = y * W + x; if (e[i] > k) k = e[i]; if (P[i] < lo) lo = P[i]; if (P[i] > hi) hi = P[i]; } if (hi - lo > 40) m.push(k); }
    m.sort((q, r) => q - r); const nz = m.length ? m[(m.length * 0.75) | 0] : 0, l = Math.max(t, Math.min(nz * F, opt.cap ? opt.cap * (z === 1 ? 1 : i0 ? 24 / 45 : 15 / 45) : t * 1.6)); stats.push([nz, l, mx]);
    for (let y = 4; y < H - 5; y++) for (let x = 4; x < W - 5; x++) if (e[y * W + x] > l) hot[(((y * z) / c) | 0) * gw + (((x * z) / c) | 0)] = 1; return l;
  });
  // A line of text may sit up to one pixel off on its own. Slide the proof under each marked spot; keep only what no small slide explains.
  let spots = 0; for (const v of hot) spots += v; const slides: [number, number][] = [[0, 0]]; if (spots < 6000) for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) if (u || v) slides.push([u / 2, v / 2]);
  for (let k = 0; k < hot.length; k++) if (hot[k]) {
    const x0 = (k % gw) * c, y0 = ((k / gw) | 0) * c, R = 12; let best = 1e18, su = 0, sv = 0;
    if (slides.length > 1) for (const [u, v] of slides) { let e = (Math.abs(u) + Math.abs(v)) * 20; sets.slice(0, 2).forEach(({ P, Q, E, W, H, z }, q) => { for (let y = Math.max(5, ((y0 - R) / z) | 0); y < Math.min(H - 6, (y0 + c + R) / z); y += 3 - z) for (let x = Math.max(5, ((x0 - R) / z) | 0); x < Math.min(W - 6, (x0 + c + R) / z); x += 3 - z) { const d = over(P, Q, E, W, y * W + x, x, y, u / z, v / z); if (d > lim[q]) e += d; } }); if (e < best) { best = e; su = u; sv = v; } }
    sets.forEach(({ P, Q, E, W, H, z }, q) => { for (let y = Math.max(5, (y0 / z) | 0); y < Math.min(H - 6, (y0 + c) / z); y++) for (let x = Math.max(5, (x0 / z) | 0); x < Math.min(W - 6, (x0 + c) / z); x++) if (over(P, Q, E, W, y * W + x, x, y, su / z, sv / z) > lim[q]) for (let j = 0; j < z; j++) for (let l = 0; l < z; l++) { const i = (y * z + j) * w + x * z + l; if (p.data[i * 4 + 3]) mask[i] = 1; } });
  }
  flats(ta, tb, W, H, p.data, w, mask);
  for (let i = 0; i < mask.length; i++) if (mask[i]) changedPx++;
  // Join neighbouring marks on a coarse grid so one changed word is one finding. Smaller zones win where zones overlap.
  const own = new Uint8Array(w * h), zs = (opt.zones || []).map((z, i) => ({ ...z, i: i + 1 })).sort((m, n) => n.w * n.h - m.w * m.h);
  for (const z of zs) for (let y = Math.max(0, Math.round(z.y)); y < Math.min(h, Math.round(z.y + z.h)); y++) own.fill(z.i, y * w + Math.max(0, Math.round(z.x)), y * w + Math.min(w, Math.round(z.x + z.w)));
  const regions: Region[] = [], bAt = p;
  for (let zi = 0; zi <= zs.length; zi++) {
  const cell = new Int32Array(gw * gh), mine = (i: number) => mask[i] && own[i] === zi;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mine(y * w + x)) cell[((y / c) | 0) * gw + ((x / c) | 0)]++;
  const seen = new Uint8Array(gw * gh);
  for (let s = 0; s < cell.length; s++) {
    if (!cell[s] || seen[s]) continue;
    const q = [s]; seen[s] = 1; let ink = 0, x0 = w, y0 = h, x1 = 0, y1 = 0;
    while (q.length) {
      const k = q.pop()!, cx = k % gw, cy = (k / gw) | 0; ink += cell[k];
      for (let y = cy * c; y < Math.min(h, cy * c + c); y++) for (let x = cx * c; x < Math.min(w, cx * c + c); x++)
        if (mine(y * w + x)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      for (let v = -1; v <= 1; v++) for (let u = -2; u <= 2; u++) {
        const X = cx + u, Y = cy + v; if (X < 0 || Y < 0 || X >= gw || Y >= gh) continue;
        const n = Y * gw + X; if (cell[n] && !seen[n]) { seen[n] = 1; q.push(n); }
      }
    }
    if (ink < minInk) continue;
    // Ink present only on the approved sheet was removed; only on the proof, added.
    const bg = background(a, x0, y0, x1, y1); let rem = 0, add = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (mine(y * w + x)) {
      const bx = Math.min(w - 1, Math.max(0, x + dx)), by = Math.min(h - 1, Math.max(0, y + dy));
      const A = Math.abs(lum(a.data, (y * w + x) * 4) - bg), B = Math.abs(lum(bAt.data, (by * w + bx) * 4) - bg);
      if (A > B) rem++; else add++;
    }
    const kind = rem > ink * 0.9 ? 'removed' : add > ink * 0.9 ? 'added' : 'altered';
    regions.push({ id: '', x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, ink, kind });
  }
  }
  regions.sort((p, q) => q.ink - p.ink);
  regions.forEach((r, i) => (r.id = `D${i + 1}`));
  return { regions, shift, warp, stats, changedPx, ms: performance.now() - t0 };
}

/** A plain area printed in a slightly different colour has no edges to find. Compare the average colour of tiles that are plain on both sheets. */
function flats(ta: Plane[], tb: Plane[], W: number, H: number, alpha: Uint8ClampedArray, w: number, mask: Uint8Array) {
  const n = 8, gw = (W / n) | 0, gh = (H / n) | 0, off = new Uint8Array(gw * gh);
  for (let Y = 0; Y < gh; Y++) for (let X = 0; X < gw; X++) {
    let most = 0, plain = alpha[((Y * n + n / 2) * 2 * w + (X * n + n / 2) * 2) * 4 + 3] > 0;
    for (let q = 1; q < 4 && plain; q++) {
      let a = 0, b = 0, al = 255, ah = 0, bl = 255, bh = 0;
      for (let y = Y * n; y < Y * n + n; y++) for (let x = X * n; x < X * n + n; x++) { const u = ta[q][y * W + x], v = tb[q][y * W + x]; a += u; b += v; if (u < al) al = u; if (u > ah) ah = u; if (v < bl) bl = v; if (v > bh) bh = v; }
      if (ah - al > 8 || bh - bl > 8) plain = false; else most = Math.max(most, Math.abs(a - b) / (n * n));
    }
    if (plain && most > 9) off[Y * gw + X] = 1;
  }
  for (let Y = 1; Y < gh - 1; Y++) for (let X = 1; X < gw - 1; X++) { // a single tile is noise, a block of them is a colour
    const k = Y * gw + X; if (!off[k] || off[k - 1] + off[k + 1] + off[k - gw] + off[k + gw] < 2) continue;
    for (let y = Y * n * 2; y < (Y + 1) * n * 2; y++) mask.fill(1, y * w + X * n * 2, y * w + (X + 1) * n * 2);
  }
}

function background(a: Img, x0: number, y0: number, x1: number, y1: number): number {
  const hist = new Uint32Array(256), p = 4;
  for (let y = Math.max(0, y0 - p); y <= Math.min(a.h - 1, y1 + p); y++) for (let x = Math.max(0, x0 - p); x <= Math.min(a.w - 1, x1 + p); x++) hist[lum(a.data, (y * a.w + x) * 4)]++;
  let m = 0; for (let i = 1; i < 256; i++) if (hist[i] > hist[m]) m = i; return m;
}

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
const runsOf = (bits: string) => { const r: number[] = []; let c = 1; for (let i = 1; i < 7; i++) bits[i] === bits[i - 1] ? c++ : (r.push(c), (c = 1)); r.push(c); return r; };
const LR = L.map(runsOf), GR = LR.map((r) => [...r].reverse());

export const gtinCheck = (d: string) => (10 - ([...d.slice(0, 12)].reduce((s, c, i) => s + +c * (i % 2 ? 3 : 1), 0) % 10)) % 10;

/** Every valid EAN-13 along one row of pixels, with the place where it starts and ends. */
function scanRow(img: Img, y: number, x0: number, x1: number, local = false): { code: string; from: number; to: number }[] {
  const v: number[] = []; for (let x = x0; x < x1; x++) v.push(lum(img.data, (y * img.w + x) * 4)); if (v.length < 95) return [];
  let mids: number[] | null = null, mid = 0;
  if (local) { // a whole sheet has many backgrounds, so the threshold follows the neighbourhood
    const S = 64, lo: number[] = [], hi: number[] = []; for (let i = 0; i < v.length; i += S) { let l = 255, h = 0; for (let j = Math.max(0, i - S); j < Math.min(v.length, i + 2 * S); j++) { if (v[j] < l) l = v[j]; if (v[j] > h) h = v[j]; } lo.push(l); hi.push(h); } mids = lo.map((l, i) => (hi[i] - l < 60 ? -1 : (l + hi[i]) / 2));
  } else { let lo = 255, hi = 0; for (const k of v) { if (k < lo) lo = k; if (k > hi) hi = k; } if (hi - lo < 60) return []; mid = (lo + hi) / 2; }
  const runs: number[] = [], dark: boolean[] = [], start: number[] = [0], M = (i: number) => (mids ? mids[(i / 64) | 0] : mid); let edge = 0;
  for (let i = 1; i <= v.length; i++) {
    const was = v[i - 1] < M(i - 1);
    if (i === v.length) { runs.push(i - edge); dark.push(was); break; }
    if (v[i] < M(i) !== was) { const m = M(i), t = i - 1 + Math.min(1, Math.max(0, (v[i - 1] - m) / (v[i - 1] - v[i] || 1))) + 0.5; runs.push(t - edge); dark.push(was); edge = t; start.push(t); }
  }
  const out: { code: string; from: number; to: number }[] = [];
  for (let s = 0; s + 59 <= runs.length; s++) { if (!dark[s]) continue; const bars = runs.slice(s, s + 59), code = decode(bars) || decode(bars.reverse()); if (code) out.push({ code, from: x0 + start[s], to: x0 + start[s + 58] + runs[s + 58] }); }
  return out;
}

/** The zone turned by 90 degrees, for a barcode that runs up or down the side of a pack. */
function turned(img: Img, z: { x: number; y: number; w: number; h: number }): Img {
  const x0 = Math.max(0, Math.floor(z.x)), y0 = Math.max(0, Math.floor(z.y)), w = Math.min(img.w, Math.ceil(z.x + z.w)) - x0, h = Math.min(img.h, Math.ceil(z.y + z.h)) - y0, data = new Uint8ClampedArray(Math.max(0, w * h) * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((y + y0) * img.w + x + x0) * 4, j = (x * h + (h - 1 - y)) * 4; for (let k = 0; k < 4; k++) data[j + k] = img.data[i + k]; }
  return { data, w: h, h: w };
}
/** Read an EAN-13 from the pixels inside a zone, in any of the four directions. Several scan lines must agree; returns null when it cannot be read. */
export function readEan13(img: Img, z: { x: number; y: number; w: number; h: number }): string | null {
  const up = readAcross(img, z); if (up) return up; const t = turned(img, z); return readAcross(t, { x: 0, y: 0, w: t.w, h: t.h });
}
function readAcross(img: Img, z: { x: number; y: number; w: number; h: number }): string | null {
  const votes = new Map<string, number>(), x0 = Math.max(0, Math.floor(z.x)), x1 = Math.min(img.w, Math.ceil(z.x + z.w));
  for (let f = 0.12; f < 0.8; f += 0.04) { const y = Math.floor(z.y + z.h * f); if (y < 0 || y >= img.h) continue; for (const { code } of scanRow(img, y, x0, x1)) votes.set(code, (votes.get(code) || 0) + 1); }
  const top = [...votes].sort((p, q) => q[1] - p[1])[0];
  return top && top[1] >= 3 ? top[0] : null;
}

/** Find an EAN-13 anywhere on the sheet, with its box in pixels. */
export function findEan13(img: Img): { code: string; x: number; y: number; w: number; h: number } | null {
  const hits = new Map<string, { n: number; x0: number; x1: number; y0: number; y1: number }>(), step = Math.max(2, Math.round(img.h / 250));
  for (let y = 1; y < img.h; y += step) for (const r of scanRow(img, y, 0, img.w, true)) { const q = hits.get(r.code); if (!q) hits.set(r.code, { n: 1, x0: r.from, x1: r.to, y0: y, y1: y }); else { q.n++; q.x0 = Math.min(q.x0, r.from); q.x1 = Math.max(q.x1, r.to); q.y1 = y; } }
  const top = [...hits].sort((p, q) => q[1].n - p[1].n)[0]; if (!top || top[1].n < 4) return null;
  const { x0, x1, y0, y1 } = top[1]; return { code: top[0], x: x0, y: y0, w: x1 - x0, h: y1 - y0 + step };
}

function decode(r: number[]): string | null {
  const unit = r.reduce((s, x) => s + x, 0) / 95;
  const one = (i: number) => Math.abs(r[i] / unit - 1) < 0.65;
  if (![0, 1, 2, 27, 28, 29, 30, 31, 56, 57, 58].every(one)) return null;
  const digit = (i: number) => {
    const s = r[i] + r[i + 1] + r[i + 2] + r[i + 3]; let b = { e: 9, d: -1, g: false };
    for (let d = 0; d < 10; d++) for (const g of [false, true]) {
      const p = (g ? GR : LR)[d]; let e = 0; for (let k = 0; k < 4; k++) e += Math.abs((r[i + k] / s) * 7 - p[k]);
      if (e < b.e) b = { e, d, g };
    }
    return b.e < 1.7 ? b : null;
  };
  let left = '', par = '', right = '';
  for (let k = 0; k < 6; k++) { const d = digit(3 + k * 4); if (!d) return null; left += d.d; par += d.g ? 'G' : 'L'; }
  for (let k = 0; k < 6; k++) { const d = digit(32 + k * 4); if (!d || d.g) return null; right += d.d; }
  const first = PARITY.indexOf(par); if (first < 0) return null;
  const code = first + left + right; return gtinCheck(code) === +code[12] ? code : null;
}
