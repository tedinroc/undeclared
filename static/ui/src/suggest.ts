// Proposes the zones of a label from the approved artwork itself: blocks of printed text, and the barcode.
import { findEan13, type Img } from './engine';
import { read, type Sheet, type Word } from './sheet';
export interface Draft { id: string; name: string; x: number; y: number; w: number; h: number; owner: string; ownerAccountId: string | null; critical: boolean; value: string }
let seq = 0; export const newId = () => `z${++seq}`;

const RULES: [RegExp, string, boolean][] = [
  [/^[\d.,\s]+(mg|mcg|µg|μg|micrograms?|iu)\b.{0,24}$/i, 'Strength', true],
  [/^[\d.,\s]+(g|kg|ml|cl|l|oz)\b.{0,14}$/i, 'Net weight', true],
  [/keep out of|warning|caution|danger|do not use/i, 'Warnings', true],
  [/allerg|^contains\b/i, 'Allergy advice', true],
  [/ingredients/i, 'Ingredients', true],
  [/nutrition|\b(kcal|kj)\b/i, 'Nutrition', false],
  [/best before|use by/i, 'Best before', false],
  [/(contains|each).*\d\s?(mg|mcg|µg|g)\b/i, 'Active substance', true],
  [/\b(take|dose|dosage|swallow|apply)\b/i, 'Dosage', true],
  [/\bstore\b|storage|refrigerate/i, 'Storage', false],
  [/\b(ltd|limited|gmbh|inc|llc|plc|s\.?a\.?|b\.?v\.?|laboratories|manufactured|distributed)\b/i, 'Manufacturer', false],
  [/\b(lot|batch|exp)\b/i, 'Lot and expiry', false],
  [/\b\d+\s*(tablets|capsules|sachets|pieces|bars|vials)\b/i, 'Pack size', false],
];

/** Lines first, then lines of similar size that sit close together. */
function blocks(words: Word[], ratio: number): Word[][] {
  const box = (ws: Word[]) => ({ x: Math.min(...ws.map((w) => w.x)), y: Math.min(...ws.map((w) => w.y)), r: Math.max(...ws.map((w) => w.x + w.w)), b: Math.max(...ws.map((w) => w.y + w.h)), h: Math.max(...ws.map((w) => (Math.abs(w.a) % 180 === 90 ? w.w * ratio : w.h))) });
  const lines: Word[][] = [];
  for (const w of [...words].sort((p, q) => p.y + p.h / 2 - q.y - q.h / 2 || p.x - q.x)) {
    const l = lines.find((k) => k[0].a === w.a && k.some((v) => (Math.abs(w.a) % 180 === 90 ? Math.abs(v.x + v.w / 2 - w.x - w.w / 2) * ratio < w.w * ratio * 0.5 && Math.max(v.y, w.y) - Math.min(v.y + v.h, w.y + w.h) < w.w * ratio * 1.4 : Math.max(v.h, w.h) < Math.min(v.h, w.h) * 1.7 && Math.abs(v.y + v.h / 2 - w.y - w.h / 2) < Math.min(v.h, w.h) * 0.5 && (Math.max(v.x, w.x) - Math.min(v.x + v.w, w.x + w.w)) * ratio < Math.min(v.h, w.h) * 1.4))); if (l) l.push(w); else lines.push([w]);
  }
  const out = lines.map((ws) => ws); let again = true;
  while (again) { again = false; for (let i = 0; i < out.length && !again; i++) for (let j = i + 1; j < out.length; j++) { const p = box(out[i]), q = box(out[j]); if (out[i][0].a !== out[j][0].a) continue; const gap = Math.max(p.y, q.y) - Math.min(p.b, q.b), over = Math.min(p.r, q.r) - Math.max(p.x, q.x), big = Math.max(p.h, q.h), small = Math.min(p.h, q.h); if (over > 0 && gap < small * 0.8 && big < small * 1.45) { out[i] = [...out[i], ...out[j]]; out.splice(j, 1); again = true; break; } } }
  return out;
}

export function suggest(s: Sheet, img: Img): Draft[] {
  const ratio = s.w / s.h, out: Draft[] = [], pad = { x: 0.45, y: 0.5 }, code = findEan13(img); let words = s.words || [];
  const make = (name: string, x: number, y: number, r: number, b: number, value: string, critical: boolean) => { const X = Math.max(0, x - pad.x), Y = Math.max(0, y - pad.y); out.push({ id: newId(), name, x: +X.toFixed(1), y: +Y.toFixed(1), w: +(Math.min(100, r + pad.x) - X).toFixed(1), h: +(Math.min(100, b + pad.y) - Y).toFixed(1), owner: '', ownerAccountId: null, critical, value }); };
  if (code) {
    const x = (code.x / img.w) * 100, y = (code.y / img.h) * 100, r = ((code.x + code.w) / img.w) * 100, b = ((code.y + code.h) / img.h) * 100, near = words.filter((w) => /^\d+$/.test(w.s) && w.x + w.w > x - 4 && w.x < r + 3 && w.y < b + 6 && w.y + w.h > y - 6), all = [{ x, y, w: r - x, h: b - y }, ...near];
    words = words.filter((w) => !near.includes(w)); make('Barcode', Math.min(...all.map((w) => w.x)), Math.min(...all.map((w) => w.y)), Math.max(...all.map((w) => w.x + w.w)), Math.max(...all.map((w) => w.y + w.h)), code.code, true);
  }
  const found = blocks(words, ratio).map((ws) => ({ ws, text: read(ws, ratio), h: Math.max(...ws.map((w) => w.h)) })), tall = Math.max(0, ...found.filter((f) => !/\d/.test(f.text)).map((f) => f.h));
  // A nutrition table is two or three columns of text, but one zone.
  const table = found.filter((f) => /nutrition|\b(kcal|kj)\b/i.test(f.text)); if (table.length > 1) { const ws = table.flatMap((f) => f.ws); table.forEach((f) => found.splice(found.indexOf(f), 1)); found.push({ ws, text: read(ws, ratio), h: Math.max(...ws.map((w) => w.h)) }); }
  const known = new Map(found.filter((f) => f.h === tall).map((f) => [f.text, 'Product name'])); // the same words on another panel are the same kind of zone
  for (const f of found) {
    const rule = RULES.find(([re]) => re.test(f.text)), name = rule?.[1] || known.get(f.text) || (f.h === tall ? 'Product name' : f.text.split(' ').slice(0, 3).join(' ').replace(/[:.,;]+$/g, '').replace(/:/g, ''));
    make(name, Math.min(...f.ws.map((w) => w.x)), Math.min(...f.ws.map((w) => w.y)), Math.max(...f.ws.map((w) => w.x + w.w)), Math.max(...f.ws.map((w) => w.y + w.h)), f.text, rule ? rule[2] : f.h === tall);
  }
  const count = new Map<string, number>(); for (const z of out) { const k = z.name.toLowerCase(), n = (count.get(k) || 0) + 1; count.set(k, n); if (n > 1) z.name = `${z.name}, ${n}`; }
  roomy(out, words, ratio, img); return out.sort((a, b) => Number(b.critical) - Number(a.critical) || a.y - b.y);
}

/** A requested change often adds a line below or a few words at the end. Let each zone grow over free paper of the same colour, but never into another zone, a rule or the edge of the panel. */
function roomy(zs: Draft[], words: Word[], ratio: number, img: Img) {
  type B = { x: number; y: number; w: number; h: number }; const hits = (p: B, q: B, gap = 0.3) => p.x < q.x + q.w + gap && q.x < p.x + p.w + gap && p.y < q.y + q.h + gap && q.y < p.y + p.h + gap;
  const each = (b: B, f: (r: number, g: number, l: number) => boolean) => { for (let y = Math.floor((b.y / 100) * img.h); y < ((b.y + b.h) / 100) * img.h && y < img.h; y += 2) for (let x = Math.floor((b.x / 100) * img.w); x < ((b.x + b.w) / 100) * img.w && x < img.w; x += 2) { const i = (y * img.w + x) * 4; if (!f(img.data[i], img.data[i + 1], img.data[i + 2])) return false; } return true; };
  for (const z of zs) {
    if (/^barcode/i.test(z.name)) continue; const mine = words.filter((w) => w.x + w.w / 2 > z.x && w.x + w.w / 2 < z.x + z.w && w.y + w.h / 2 > z.y && w.y + w.h / 2 < z.y + z.h), line = Math.max(1, ...mine.map((w) => (Math.abs(w.a) % 180 === 90 ? w.w * ratio : w.h)));
    const seen = new Map<number, number>(); each(z, (r, g, l) => { const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (l >> 3); seen.set(k, (seen.get(k) || 0) + 1); return true; }); const top = [...seen].sort((p, q) => q[1] - p[1])[0]?.[0] || 0, R = ((top >> 10) << 3) + 4, G = (((top >> 5) & 31) << 3) + 4, L = ((top & 31) << 3) + 4;
    const free = (t: B, strip: B) => t.x + t.w <= 100 && t.y + t.h <= 100 && zs.every((q) => q === z || !hits(t, q)) && words.every((w) => mine.includes(w) || !hits(t, w)) && each(strip, (r, g, l) => Math.abs(r - R) < 14 && Math.abs(g - G) < 14 && Math.abs(l - L) < 14);
    for (let k = 0; k < Math.min(8, line * 2.2) && free({ ...z, h: z.h + 0.5 }, { x: z.x, y: z.y + z.h, w: z.w, h: 0.7 }); k += 0.5) z.h = +(z.h + 0.5).toFixed(1);
    for (let k = 0; k < 14 && free({ ...z, w: z.w + 0.5 }, { x: z.x + z.w, y: z.y, w: 0.6, h: z.h }); k += 0.5) z.w = +(z.w + 0.5).toFixed(1);
  }
}
