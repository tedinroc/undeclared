import { invoke } from '@forge/bridge';
import { compare, place, readEan13, redraw, type Diff, type Img, type Warp } from './engine';
import { looks } from './looks';
import { pdfSheet, read, unseen, type Sheet, type Word } from './sheet';
import { frame } from './fit';
import { gtinOf, matchZones, zoneFor } from '../../../src/reconcile.js';
import { sameWords } from '../../../src/words.js';
export type { Sheet, Word };
export interface Box { x: number; y: number; w: number; h: number }
/** Where the label sits on a proof with printer's marks, in percent of that sheet. s = its size against the approved label. */
export interface Trim extends Box { s: number }
export type Kind = 'UNDECLARED' | 'WRONG_TEXT' | 'WRONG_VALUE' | 'UNREADABLE' | 'HIDDEN' | 'MISSING' | 'STYLE' | 'CONFLICT' | 'LATE' | 'NO_ZONE' | 'DECLARED' | 'VERIFIED';
export interface Finding { id: string; type: Kind; open: boolean; zone: string; owner: string; ownerAccountId: string | null; critical: boolean; nobody?: boolean; looks?: string[]; expected: string; asked: string; printed?: string; box: Box | null; area?: Box; regions: string[]; kind: string; title: string; read?: string; diff?: { want: string; got: string }[] }
export interface Att { id: string; filename: string; mimeType: string; created: string; size: number }
export interface Zone extends Box { name: string; owner: string; critical: boolean; value: string; ownerAccountId: string | null }
export interface Spec { source: 'confluence' | 'jira' | 'none'; pageId?: string | null; title?: string; url?: string; version?: number | null; zones: Zone[]; trouble?: string }
export interface Rec { issueKey: string; summary: string; approved: Att; proof: Att; spec: Spec; basis: string; seen: string; warp: Warp | null; declared: { zone: string; text: string }[]; findings: Finding[]; regions: (Box & { id: string; kind: string })[]; words: boolean; trim?: Trim | null; coarse?: number; decisions: Record<string, { by: string; at: string; reason: string }>; release: null | { by: string; at: string; sha256: string }; correction: null | { key: string; proofId: string; count: number }; history: { at: string; by: string; what: string }[]; state: 'BLOCKED' | 'REVIEW' | 'CLEAR' | 'RELEASED'; open: number; errors: number; waiting?: string[]; analysedAt: string; readOnly?: boolean; stale?: boolean }
export interface Opened { issue: { key: string; summary: string; images: Att[]; newest: Att | null; declared: { zone: string; text: string }[] }; spec: Spec; basis: string; record: Rec | null; user: { accountId: string; name: string }; confluence: boolean | null }
export class AppError extends Error { constructor(m: string, public code: string) { super(m); } }

export async function call<T>(name: string, payload: object = {}): Promise<T> {
  const r = (await invoke(name, payload)) as { ok: boolean; data: T; error: string; code: string };
  if (!r?.ok) throw new AppError(r?.error || 'The app did not answer. Try again.', r?.code || ''); return r.data;
}

/** Files come from Jira in parts, because one answer from the app's backend is limited in size. */
async function bytes(issueKey: string, id: string): Promise<{ data: Uint8Array; type: string }> {
  const part = (k: number) => call<{ base64: string; type: string; parts: number }>('file', { issueKey, attachmentId: id, part: k }), first = await part(0);
  const rest = await Promise.all(Array.from({ length: first.parts - 1 }, (_, i) => part(i + 1)));
  const all = [first, ...rest].map((p) => Uint8Array.from(atob(p.base64), (c) => c.charCodeAt(0))), data = new Uint8Array(all.reduce((s, a) => s + a.length, 0)); let at = 0; for (const a of all) { data.set(a, at); at += a.length; }
  return { data, type: first.type };
}
const cache = new Map<string, Promise<Sheet>>();
export function sheet(issueKey: string, a: Att): Promise<Sheet> {
  const k = `${issueKey}/${a.id}`;
  if (!cache.has(k)) { const q = load(issueKey, a); q.catch(() => cache.delete(k)); cache.set(k, q); }
  return cache.get(k)!;
}
async function load(issueKey: string, a: Att): Promise<Sheet> {
  const { data, type } = await bytes(issueKey, a.id);
  if (/pdf/.test(type)) try { return await pdfSheet(data); } catch (e: any) { const n = /^PAGES:(\d+)/.exec(e?.message || '')?.[1]; console.error('pdf', e?.name, e?.message); throw new AppError(n ? `${a.filename} has ${n} pages. The limit is 4 pages.` : e?.message === 'PICTURE' ? `${a.filename} holds a picture in a format that cannot be shown here. Export the PDF again with JPEG or ZIP images.` : e?.name === 'PasswordException' ? `${a.filename} is locked with a password.` : `${a.filename} could not be opened as a PDF.`, 'PDF'); }
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type }));
  const grow = (i: HTMLImageElement) => (/svg/.test(type) ? 2000 / (i.naturalWidth || 1600) : 1); // a drawing has no pixels of its own
  return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok({ el: i, w: Math.round((i.naturalWidth || 1600) * grow(i)), h: Math.round((i.naturalHeight || 1000) * grow(i)), words: null, pages: 1 }); i.onerror = () => no(new AppError(`${a.filename} could not be shown as an image.`, 'IMAGE')); i.src = url; });
}

export interface Pair { a: Sheet; b: Sheet; trim: Trim | null }
const FINE = 1000, fitted = new WeakMap<Sheet, { a: Sheet; out: Promise<Pair> }>();
/** The two sheets to compare. A printer puts the label on a larger sheet, with crop marks and a slug line: such a proof is drawn again so that it covers the frame of the approved label and nothing else. */
export function sameFrame(a: Sheet, b: Sheet): Promise<Pair> {
  const was = fitted.get(b); if (was?.a === a) return was.out;
  const out = lay(a, b); fitted.set(b, { a, out }); out.catch(() => fitted.delete(b)); return out;
}
async function lay(a: Sheet, b: Sheet): Promise<Pair> {
  const f = b.again ? frame(a, b) : null;
  if (f?.cut) throw new AppError('The proof does not show the whole artwork of the approved label. Export it with the same artboard as the approved label.', 'RATIO');
  if (f) { // left out only when there is something around the label, not when the label merely sits a little to one side
    const box = { x: (-f.x / f.s / b.w) * 100, y: (-f.y / f.s / b.h) * 100, w: (a.w / f.s / b.w) * 100, h: (a.h / f.s / b.h) * 100, s: b.pt! / f.s / a.pt! };
    return { a, b: await b.again!(f, a.w, a.h), trim: box.w * box.h < 9800 ? box : null };
  }
  const w = Math.min(a.w, b.w), fit = (s: Sheet) => (s.w > w && s.again ? s.again({ s: w / s.w, x: 0, y: 0, n: 0 }, w, Math.round((s.h * w) / s.w)) : s); // a PDF is drawn sharp at the size of the picture beside it
  const [p, q] = await Promise.all([fit(a), fit(b)]); return { a: p, b: q, trim: null };
}

/** Both sheets are drawn at one size, that of the smaller one, so that they can be compared pixel by pixel. */
export function pixels(a: Sheet, b: Sheet): { a: Img; b: Img; ratioOff: boolean } {
  const w = Math.min(2000, Math.max(900, Math.min(a.w, b.w))), h = Math.round((w * a.h) / a.w);
  const draw = (s: Sheet): Img => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true })!; if (!s.words) { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); } g.imageSmoothingQuality = 'high'; g.drawImage(s.el, 0, 0, w, h); return { data: g.getImageData(0, 0, w, h).data, w, h, from: s.words ? (s.words.length ? 'type' : 'outlines') : 'picture' }; };
  return { a: draw(a), b: draw(b), ratioOff: Math.abs(a.w / a.h / (b.w / b.h) - 1) > 0.01 };
}

const inside = (z: Box, x: number, y: number) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h;
export interface Texts { [zone: string]: { approved: string; proof: string; hidden: string; beyond?: string } }
/** The words each zone carries on both sheets. Null when a file has no text, for example a scan or outlined type. */
export function wordsByZone(a: Sheet, b: Sheet, px: { a: Img; b: Img }, d: Diff, zones: Zone[]): Texts {
  const out: Texts = {}; if (!a.words?.length || !b.words?.length) return out;
  const back = place(d.warp, px.a.w, px.a.h); // proof position -> approved position, in percent
  const B = b.words.map((w) => ({ w, at: back(w.x + w.w / 2, w.y + w.h / 2) }));
  // New words that belong to no zone, for example a line that was added just below the zone it was requested for.
  const stray = B.filter((q) => !zones.some((z) => inside(z, q.at.x, q.at.y)) && !a.words!.some((w) => w.s === q.w.s && Math.abs(w.x + w.w / 2 - q.at.x) < 0.8 && Math.abs(w.y + w.h / 2 - q.at.y) < 0.8));
  for (const z of zones) {
    const A = a.words.filter((w) => inside(z, w.x + w.w / 2, w.y + w.h / 2)), P = B.filter((q) => inside(z, q.at.x, q.at.y)).map((q) => q.w); if (!A.length && !P.length) continue;
    const dim = new Set(A.filter((w) => unseen(px.a, w)).map((w) => w.s)), gone = P.filter((w) => unseen(px.b, w) && !dim.has(w.s));
    out[z.name] = { approved: read(A, a.w / a.h), proof: read(P, a.w / a.h), hidden: read(gone, a.w / a.h), beyond: read(stray.filter((q) => inside({ x: z.x, y: z.y, w: z.w + 14, h: z.h + 9 }, q.at.x, q.at.y)).map((q) => q.w), a.w / a.h) };
  }
  return out;
}
/** What does not look right in the named zones, beyond the requested wording. Only zones with a problem are returned. px: both sheets as drawn, before the proof is moved onto the approved grid. */
export function looksByZone(a: Sheet, b: Sheet, px: { a: Img; b: Img }, d: Diff, zones: Zone[], names: string[]): Record<string, string[]> {
  const out: Record<string, string[]> = {}, todo = zones.filter((z) => names.includes(z.name)); if (!todo.length) return out;
  const { w, h } = px.a, back = place(d.warp, w, h), k = 1 + d.warp.s, r = Math.abs(d.warp.r), turn = (d.warp.r * 180) / Math.PI, flat = redraw(px.b, d.warp);
  // A turned sheet makes the boxes of long words taller, and a larger sheet makes them larger. Take both out again.
  const B = b.words?.length ? b.words.map((q) => { const c = back(q.x + q.w / 2, q.y + q.h / 2), W = Math.max(q.w * 0.5, q.w - (q.h * h * r) / w) / k, H = Math.max(q.h * 0.5, q.h - (q.w * w * r) / h) / k; return { ...q, a: Math.round(q.a - turn), x: c.x - W / 2, y: c.y - H / 2, w: W, h: H }; }) : null;
  for (const z of todo) { const t = looks(px.a, flat, a.words?.length ? a.words : null, B, z, !!gtinOf(z.value)); if (t.length) out[z.name] = t; }
  return out;
}
export function measure(px: { a: Img; b: Img }, zones: Zone[]) {
  const { a, b } = px, diff: Diff = compare(a, b, { zones: zones.map((z) => ({ x: (z.x / 100) * a.w, y: (z.y / 100) * a.h, w: (z.w / 100) * a.w, h: (z.h / 100) * a.h })) }), codes: Record<string, string | null> = {};
  for (const z of zones) if (gtinOf(z.value)) codes[z.name] = readEan13(b, { x: (z.x / 100) * b.w + diff.shift.dx, y: (z.y / 100) * b.h + diff.shift.dy, w: (z.w / 100) * b.w, h: (z.h / 100) * b.h });
  const regions = diff.regions.map((r) => ({ id: r.id, kind: r.kind, x: (r.x / a.w) * 100, y: (r.y / a.h) * 100, w: (r.w / a.w) * 100, h: (r.h / a.h) * 100 }));
  return { diff, codes, regions };
}
/** Everything that is measured on two files. Refuses a pair that cannot be compared, so that nothing is stored for it. */
export async function examine(sa: Sheet, sb: Sheet, zones: Zone[]) {
  if (sa.pages !== sb.pages) throw new AppError(`The approved label has ${sa.pages} page${sa.pages === 1 ? '' : 's'} and the proof has ${sb.pages}.`, 'PAGES');
  for (const [s, name] of [[sa, 'approved label'], [sb, 'proof']] as const) if (s.w < FINE) throw new AppError(`The ${name} is only ${s.w} pixels wide. That is too small to compare fine print. Attach a PDF, or a picture that is at least 1,800 pixels wide.`, 'SMALL');
  const two = await sameFrame(sa, sb), px = pixels(two.a, two.b); if (px.ratioOff) throw new AppError(sa.words?.length && sb.words?.length ? 'The approved label was not found on this proof, and the two files have different proportions. Is it the right label?' : 'The two files have different proportions. If the proof has printer’s marks around the label, attach a PDF with live text, or the artwork at trim size.', 'RATIO');
  const m = measure(px, zones), texts = wordsByZone(two.a, two.b, px, m.diff, zones); if (stranger(m.regions, texts, zones)) throw new AppError('Almost every part of this proof is different. Is it the right label? If it has printer’s marks around it, attach the artwork at trim size.', 'STRANGER');
  return { ...two, px, m, texts, coarse: Math.min(sa.w, sb.w) < 1600 ? Math.min(sa.w, sb.w) : 0 }; // coarse = width of a picture in which a changed comma can go unseen
}
/** Another label, or one that cannot be laid over the approved one: nearly every zone differs, and where there are words, most of them differ too. */
export function stranger(regions: (Box & { id: string })[], texts: Texts, zones: Zone[]): boolean {
  const hit = new Set(regions.map((r) => zoneFor(r, zones)?.name)), said = zones.filter((z) => texts[z.name]?.approved), off = said.filter((z) => !sameWords(texts[z.name].approved, texts[z.name].proof));
  return zones.length >= 4 && zones.filter((z) => hit.has(z.name)).length >= zones.length * 0.8 && off.length >= said.length * 0.75;
}
/** The names of the zones where a change was requested. */
export const requested = (declared: { zone: string }[], zones: Zone[]): string[] => declared.flatMap((d) => matchZones(d.zone, zones).map((z: Zone) => z.name));
export async function analyse(o: Opened, approvedId: string, proofId: string, picked = false): Promise<{ record: Rec; ms: number }> {
  const find = (id: string) => o.issue.images.find((x) => x.id === id)!, [sa, sb] = await Promise.all([sheet(o.issue.key, find(approvedId)), sheet(o.issue.key, find(proofId))]), { a, b, px, m, texts, trim, coarse } = await examine(sa, sb, o.spec.zones), looks = looksByZone(a, b, px, m.diff, o.spec.zones, requested(o.issue.declared, o.spec.zones));
  return { record: await call<Rec>('analyse', { issueKey: o.issue.key, approvedId, proofId, regions: m.regions.slice(0, 400), codes: m.codes, texts, looks, warp: m.diff.warp, trim, coarse, saw: o.issue.newest?.id, picked }), ms: m.diff.ms };
}
