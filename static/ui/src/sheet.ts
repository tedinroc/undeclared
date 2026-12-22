// Turns an attachment (PDF, PNG, JPG, WebP or SVG) into one flat sheet and, for a PDF, the words printed on it.
import type { Img } from './engine';
import type { Fit } from './fit';
export interface Word { s: string; x: number; y: number; w: number; h: number; a: number } // percent of the sheet, a = angle in degrees
export interface Sheet { el: HTMLCanvasElement | HTMLImageElement; w: number; h: number; words: Word[] | null; pages: number; pt?: number; again?: (f: Fit, w: number, h: number) => Promise<Sheet> } // pt = width in points; again = the same page drawn sharp in another frame

const WIDTH = 2000, MAX_PAGES = 4;
let lib: Promise<typeof import('pdfjs-dist')> | null = null;
/** Type is drawn as outlines (disableFontFace): a browser moves each line of real text to a whole pixel, which would look like a change. */
/** pdf.js runs in the page itself: a Forge frame may not start a worker from another file. */
function pdfjs() {
  return (lib ??= (async () => {
    const [p, w] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.mjs' as any)]);
    (globalThis as any).pdfjsWorker = w; return p;
  })());
}

const ruler = () => { const g = document.createElement('canvas').getContext('2d')!; g.font = '20px sans-serif'; return (s: string) => g.measureText(s).width; };

async function open(bytes: Uint8Array) { // pdf.js takes the bytes away, so it gets a copy
  const p = await pdfjs(), task = p.getDocument({ data: bytes.slice(), isEvalSupported: false, disableFontFace: true, cMapUrl: './pdf/cmaps/', cMapPacked: true, standardFontDataUrl: './pdf/fonts/' }); return { p, task, doc: await task.promise };
}
/** pdf.js leaves out a picture that it cannot decode and says nothing. A label with a hole in it must not be compared. */
async function whole(p: Awaited<ReturnType<typeof pdfjs>>, page: any) {
  const ops = await page.getOperatorList(), names = new Set<string>(ops.fnArray.flatMap((f: number, i: number) => (f === p.OPS.paintImageXObject ? [ops.argsArray[i][0]] : [])));
  for (const n of names) if (!(await new Promise((ok) => (n.startsWith('g_') ? page.commonObjs : page.objs).get(n, ok)))) throw new Error('PICTURE');
}
export async function pdfSheet(bytes: Uint8Array): Promise<Sheet> {
  const { p, task, doc } = await open(bytes);
  if (doc.numPages > MAX_PAGES) throw new Error(`PAGES:${doc.numPages}`);
  const views = await Promise.all(Array.from({ length: doc.numPages }, (_, i) => doc.getPage(i + 1)));
  const wide = Math.max(...views.map((v) => v.getViewport({ scale: 1 }).width)), scale = WIDTH / wide;
  const vps = views.map((v) => v.getViewport({ scale })), H = Math.round(vps.reduce((s, v) => s + v.height, 0));
  const c = document.createElement('canvas'); c.width = WIDTH; c.height = H; const g = c.getContext('2d', { willReadFrequently: true })!; g.fillStyle = '#fff'; g.fillRect(0, 0, WIDTH, H);
  const words: Word[] = [], width = ruler(); let top = 0;
  for (let i = 0; i < views.length; i++) {
    const vp = vps[i], one = document.createElement('canvas'); one.width = Math.ceil(vp.width); one.height = Math.ceil(vp.height);
    await views[i].render({ canvasContext: one.getContext('2d')!, viewport: vp, background: '#fff' }).promise; await whole(p, views[i]); g.drawImage(one, 0, top);
    const text = await views[i].getTextContent();
    for (const it of text.items as any[]) if (it.str?.trim()) words.push(...split(it, p.Util.transform(vp.transform, it.transform), scale, width).map((q) => ({ ...q, x: (q.x / WIDTH) * 100, y: ((q.y + top) / H) * 100, w: (q.w / WIDTH) * 100, h: (q.h / H) * 100 })));
    top += vp.height;
  }
  await task.destroy(); return { el: c, w: WIDTH, h: H, words, pages: views.length, pt: wide, again: views.length === 1 ? (f, w, h) => part(bytes, f, w, h) : undefined };
}

/** One page drawn into a frame of w by h pixels. Whatever lies outside the frame is left out, and a strip the page does not reach stays transparent. */
async function part(bytes: Uint8Array, f: Fit, w: number, h: number): Promise<Sheet> {
  const { p, task, doc } = await open(bytes), page = await doc.getPage(1), scale = (WIDTH / page.getViewport({ scale: 1 }).width) * f.s, vp = page.getViewport({ scale, offsetX: f.x, offsetY: f.y });
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!; c.width = w; c.height = h; await page.render({ canvasContext: g, viewport: vp, background: '#fff' }).promise;
  const x0 = Math.ceil(f.x), y0 = Math.ceil(f.y), x1 = Math.floor(f.x + vp.width), y1 = Math.floor(f.y + vp.height); g.setTransform(1, 0, 0, 1, 0, 0);
  if (x0 > 0) g.clearRect(0, 0, x0, h); if (y0 > 0) g.clearRect(0, 0, w, y0); if (x1 < w) g.clearRect(x1, 0, w - x1, h); if (y1 < h) g.clearRect(0, y1, w, h - y1);
  const width = ruler(), text = await page.getTextContent(), words = (text.items as any[]).filter((it) => it.str?.trim()).flatMap((it) => split(it, p.Util.transform(vp.transform, it.transform), scale, width)).filter((q) => { const x = q.x + q.w / 2, y = q.y + q.h / 2; return x > 0 && y > 0 && x < w && y < h; });
  await task.destroy(); return { el: c, w, h, pages: 1, words: words.map((q) => ({ ...q, x: (q.x / w) * 100, y: (q.y / h) * 100, w: (q.w / w) * 100, h: (q.h / h) * 100 })) };
}

/** One text run into words, each with its own box, along the direction of the text. */
function split(it: { str: string; width: number; height: number }, m: number[], scale: number, width: (s: string) => number): Word[] {
  const ang = Math.atan2(m[1], m[0]), high = Math.hypot(m[2], m[3]) || it.height * scale, long = it.width * scale, all = width(it.str) || 1, out: Word[] = [];
  const ux = Math.cos(ang), uy = Math.sin(ang), vx = m[2] / (high || 1), vy = m[3] / (high || 1); // along the baseline, and up from it
  for (const q of it.str.matchAll(/\S+/g)) {
    const s0 = (width(it.str.slice(0, q.index)) / all) * long, s1 = (width(it.str.slice(0, q.index! + q[0].length)) / all) * long;
    const pts = [[s0, -0.2 * high], [s1, -0.2 * high], [s0, 0.78 * high], [s1, 0.78 * high]].map(([s, u]) => [m[4] + ux * s + vx * u, m[5] + uy * s + vy * u]);
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x = Math.min(...xs), y = Math.min(...ys);
    out.push({ s: q[0], x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, a: Math.round((ang * 180) / Math.PI) });
  }
  return out;
}

/** Words in reading order: line by line along the direction in which they are printed. */
export function read(words: Word[], ratio = 1): string {
  const byAngle = new Map<number, Word[]>(); for (const w of words) byAngle.set(w.a, [...(byAngle.get(w.a) || []), w]);
  return [...byAngle].map(([a, ws]) => {
    const t = (-a * Math.PI) / 180, at = ws.map((w) => { const cx = (w.x + w.w / 2) * ratio, cy = w.y + w.h / 2, side = Math.abs(a) % 180 === 90; return { w, u: cx * Math.cos(t) - cy * Math.sin(t), v: cx * Math.sin(t) + cy * Math.cos(t), h: side ? w.w * ratio : w.h }; }).sort((p, q) => p.v - q.v);
    const lines: (typeof at)[] = []; for (const k of at) { const l = lines.at(-1); if (l && Math.abs(k.v - l[l.length - 1].v) < Math.min(k.h, l[0].h) * 0.45) l.push(k); else lines.push([k]); }
    // a bracket or a comma set in another font is its own piece of text: no space where none is printed
    return lines.map((l) => l.sort((p, q) => p.u - q.u).reduce((s, k, i) => { const b = l[i - 1], half = (z: typeof k) => (Math.abs(a) % 180 === 90 ? z.w.h : z.w.w * ratio) / 2, glued = b && (/[([]$/.test(b.w.s) || /^[)\],.;:]/.test(k.w.s)) && k.u - half(k) - b.u - half(b) < 0.12 * k.h; return s + (i && !glued ? ' ' : '') + k.w.s; }, '')).join(' ');
  }).join(' ');
}

/** True when a word in the file cannot be seen in print: covered by a box, or in the colour of its background. */
export function unseen(img: Img, w: Word): boolean {
  if (Math.abs(w.a) % 180 !== 0) return false;
  const x0 = Math.max(0, Math.floor((w.x / 100) * img.w)), x1 = Math.min(img.w, Math.ceil(((w.x + w.w) / 100) * img.w)), y0 = Math.max(0, Math.floor((w.y / 100) * img.h)), y1 = Math.min(img.h, Math.ceil(((w.y + w.h) / 100) * img.h)), high = y1 - y0;
  if (x1 - x0 < 3 || high < 4) return false;
  const L = (x: number, y: number) => { const i = (y * img.w + x) * 4; return (img.data[i] * 77 + img.data[i + 1] * 150 + img.data[i + 2] * 29) >> 8; };
  let gap = 0, worst = 0, ink = 0;
  for (let x = x0; x < x1; x++) { let lo = 255, hi = 0; for (let y = y0; y < y1; y++) { const v = L(x, y); if (v < lo) lo = v; if (v > hi) hi = v; } if (hi - lo > 32) { ink++; gap = 0; } else { gap++; if (gap > worst) worst = gap; } }
  return ink === 0 || worst > Math.max(6, high * 0.62);
}
