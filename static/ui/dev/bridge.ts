// Development stand-in for the Forge bridge. Used only by `MOCK=1 vite`; never part of a build.
import { reconcile, verdict } from '../../../src/reconcile.js';
import { SAMPLES } from '../../../src/sample.js';
import { ART } from '../../../src/sampleArt.js';
const q = new URLSearchParams(location.search), kind = (q.get('kind') || 'carton') as 'carton' | 'bar', S = (SAMPLES as any)[kind];
let zones = q.has('nospec') ? [] : S.zones.map(([name, x, y, w, h, owner, c, value]: any) => ({ name, x, y, w, h, owner, critical: c === 'Critical', value, ownerAccountId: null }));
const att = (id: string, filename: string) => ({ id, filename, mimeType: 'application/pdf', created: new Date().toISOString(), author: 'Dev', size: 1 }), art = ART as any, url: any = { 1: art[`${kind}-approved`], 2: art[`${kind}-proof-1`], 3: art[`${kind}-proof-2`] };
const images = [att('1', `${S.file}-approved.pdf`), ...(q.has('nospec') ? [] : [att('2', `${S.file}-proof-1.pdf`)])]; let rec: any = null, declared = q.has('nospec') ? [] : S.declared.map(([zone, text]: any) => ({ zone, text }));
const spec = () => (zones.length ? { source: 'confluence', title: S.spec, url: '#', version: 1, zones } : { source: 'none', zones: [], trouble: 'The description does not link to a Confluence label spec.' });
const up = () => { const v = verdict(rec.findings, rec.decisions); rec = { ...rec, state: rec.release ? 'RELEASED' : v.state, open: v.open, errors: v.errors }; return rec; };
const H: any = {
  open: () => ({ issue: { key: 'DEV-1', summary: S.summary, images, newest: images.at(-1), declared }, spec: spec(), basis: JSON.stringify([declared, zones]), record: rec, user: { accountId: 'dev', name: 'Dev' } }),
  file: ({ attachmentId }: any) => ({ base64: url[attachmentId], type: 'application/pdf', parts: 1 }),
  analyse: ({ approvedId, proofId, regions, codes, texts, looks, trim, coarse, warp }: any) => { (window as any).last = { regions, codes, texts, looks, warp, trim }; rec = { issueKey: 'DEV-1', summary: S.summary, approved: images.find((i) => i.id === approvedId), proof: images.find((i) => i.id === proofId), spec: spec(), declared, basis: JSON.stringify([declared, zones]), seen: images.at(-1)!.id, findings: reconcile({ regions, zones, declared, codes, texts, looks }), regions, warp, trim, coarse, decisions: {}, release: null, correction: rec?.correction || null, history: [{ at: new Date().toISOString(), by: 'Dev', what: 'Compared' }], analysedAt: new Date().toISOString() }; return up(); },
  accept: ({ findingId, reason }: any) => { rec.decisions = { ...rec.decisions, [findingId]: { by: 'Dev', at: new Date().toISOString(), reason: reason || '' } }; return up(); },
  undo: ({ findingId }: any) => { const d = { ...rec.decisions }; delete d[findingId]; rec.decisions = d; return up(); },
  release: () => { rec.release = { by: 'Dev', at: new Date().toISOString(), sha256: 'dev'.repeat(20) }; return up(); },
  sendBack: () => { rec.correction = { key: 'DEV-2', proofId: rec.proof.id, count: rec.errors }; return up(); },
  sampleFix: () => { images.push(att('3', `${S.file}-proof-2.pdf`)); return {}; },
  saveSpec: ({ zones: z }: any) => { zones = z; return { note: '' }; }, people: () => ({ people: [{ accountId: 'dev', name: 'Dev Person' }] }), declare: ({ zone, text }: any) => { declared = [...declared, { zone, text }]; return { ok: true }; },
  queue: () => ({ records: rec ? [rec] : [], confluence: !q.has('noconf'), unread: 0, projects: [{ id: '1', key: 'DEV', name: 'Development' }] }), sample: () => ({ key: 'DEV-1', page: { title: S.spec } }),
};
export const invoke = async (n: string, p: any) => { try { return { ok: true, data: structuredClone(await H[n](p)) }; } catch (e: any) { return { ok: false, error: e.message }; } };
export const view = { getContext: async () => ({ extension: q.has('studio') ? { modal: { issueKey: 'DEV-1', zones: q.has('zones') } } : q.has('panel') ? { issue: { key: 'DEV-1' } } : {} }), close: () => history.back(), theme: { enable: async () => {} } };
export class Modal { constructor(public o: any) {} open() { location.search = '?studio'; } }
export const router = { open: (u: string) => console.log('open', u) };
