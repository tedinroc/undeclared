import { useEffect, useMemo, useRef, useState } from 'react';
import { call, pixels, sheet, type Opened, type Sheet as Leaf } from './api';
import { read } from './sheet';
import { newId, suggest, type Draft } from './suggest';
import { Oops, Wait, n, say } from './shared';

interface Box { x: number; y: number; w: number; h: number }
const r1 = (v: number) => Math.round(v * 10) / 10;

/** Draw the zones of a label on the approved artwork. Saving writes the table in the Confluence label spec. */
export function Zones({ issueKey, onDone }: { issueKey: string; onDone: () => void }) {
  const [o, setO] = useState<Opened | null>(null), [leaf, setLeaf] = useState<Leaf | null>(null), [list, setList] = useState<Draft[]>([]), [sel, setSel] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(''), [drag, setDrag] = useState<(Box & { from: [number, number]; id?: string; grip?: 'move' | 'size'; was?: Box }) | null>(null), [people, setPeople] = useState<{ accountId: string; name: string }[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null), stage = useRef<HTMLDivElement>(null), rows = useRef<HTMLUListElement>(null);
  const px = useMemo(() => (leaf ? pixels(leaf, leaf).a : null), [leaf]);
  useEffect(() => { (async () => { try { const d = await call<Opened>('open', { issueKey }); setO(d); const s = await sheet(issueKey, d.issue.images.find((x) => x.id === d.record?.approved.id) || d.issue.images[0]); setLeaf(s); if (d.spec.zones.length) setList(d.spec.zones.map((z) => ({ ...z, id: newId() }))); } catch (e) { setErr(say(e)); } })(); }, [issueKey]);
  useEffect(() => { if (!px || !leaf || !o) return; const c = canvas.current; if (c) { c.width = px.w; c.height = px.h; c.getContext('2d')!.putImageData(new ImageData(px.data as any, px.w, px.h), 0, 0); } if (!o.spec.zones.length) setList((l) => (l.length ? l : suggest(leaf, px))); }, [px, leaf, o]);
  useEffect(() => { rows.current?.querySelector('.sel')?.scrollIntoView({ block: 'nearest' }); }, [sel]);
  if (err && !o) return <div className="studio pad"><Oops text={err} /></div>; if (!leaf || !o) return <div className="studio"><Wait text="Reading the approved label" /></div>;
  const textIn = (b: Box) => read((leaf.words || []).filter((w) => w.x + w.w / 2 >= b.x && w.x + w.w / 2 <= b.x + b.w && w.y + w.h / 2 >= b.y && w.y + w.h / 2 <= b.y + b.h), leaf.w / leaf.h);
  const set = (id: string, more: Partial<Draft>) => setList((l) => l.map((z) => (z.id === id ? { ...z, ...more } : z)));
  const pos = (e: React.PointerEvent): [number, number] => { const r = stage.current!.getBoundingClientRect(); return [Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)), Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100))]; };
  const down = (e: React.PointerEvent, z?: Draft, grip?: 'move' | 'size') => { e.preventDefault(); e.stopPropagation(); stage.current!.setPointerCapture(e.pointerId); const p = pos(e); if (z) setSel(z.id); setDrag(z ? { x: z.x, y: z.y, w: z.w, h: z.h, from: p, id: z.id, grip, was: z } : { x: p[0], y: p[1], w: 0, h: 0, from: p }); };
  const move = (e: React.PointerEvent) => { if (!drag) return; const [x, y] = pos(e), [a, b] = drag.from; if (!drag.id) setDrag({ ...drag, x: Math.min(a, x), y: Math.min(b, y), w: Math.abs(x - a), h: Math.abs(y - b) }); else { const w = drag.was!; const q = drag.grip === 'size' ? { x: w.x, y: w.y, w: Math.max(1, Math.min(100 - w.x, w.w + x - a)), h: Math.max(1, Math.min(100 - w.y, w.h + y - b)) } : { x: Math.max(0, Math.min(100 - w.w, w.x + x - a)), y: Math.max(0, Math.min(100 - w.h, w.y + y - b)), w: w.w, h: w.h }; set(drag.id, { x: r1(q.x), y: r1(q.y), w: r1(q.w), h: r1(q.h) }); } };
  const up = () => { if (drag && !drag.id && drag.w > 1 && drag.h > 1) { const b = { x: r1(drag.x), y: r1(drag.y), w: r1(drag.w), h: r1(drag.h) }, id = newId(); setList((l) => [{ id, name: `Zone ${l.length + 1}`, ...b, owner: '', ownerAccountId: null, critical: false, value: textIn(b) }, ...l]); setSel(id); } setDrag(null); };
  const find = async (q: string) => { if (q.trim().length < 2) return; try { setPeople((await call<any>('people', { issueKey, q })).people); } catch { setPeople([]); } };
  const save = async () => { setBusy('Writing the label spec'); setErr(''); try { await call('saveSpec', { issueKey, zones: list.map(({ id, ...z }) => z) }); onDone(); } catch (e) { setErr(say(e)); setBusy(''); } };
  return <div className="studio zones">
    <header><div><h1>Zones of {o.issue.summary}</h1><p className="source">{o.spec.source === 'confluence' ? `Saving updates the table on the Confluence page “${o.spec.title}”.` : o.confluence === false || o.spec.source === 'jira' ? 'Saving writes the label spec as a table into this work item.' : 'Saving writes a Confluence page and links it to this work item.'}</p></div>
      <button onClick={() => { setList(suggest(leaf, px!)); setSel(''); }}>Find zones again</button><button onClick={onDone}>Cancel</button><button className="primary" disabled={!!busy || !list.length} onClick={save}>{busy || `Save ${n(list.length, 'zone')}`}</button></header>
    <main><section className="table"><div ref={stage} className="sheet stage" onPointerDown={(e) => down(e)} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)}>
      <canvas ref={canvas} role="img" aria-label="Approved label" />
      {list.map((z) => <div key={z.id} className={`zone ${sel === z.id ? 'sel' : ''} ${z.critical ? 'crit' : ''}`} style={{ left: `${z.x}%`, top: `${z.y}%`, width: `${z.w}%`, height: `${z.h}%` }} onPointerDown={(e) => down(e, z, 'move')}><em>{z.name}</em>{sel === z.id && <i onPointerDown={(e) => down(e, z, 'size')} />}</div>)}
      {drag && !drag.id && <div className="zone new" style={{ left: `${drag.x}%`, top: `${drag.y}%`, width: `${drag.w}%`, height: `${drag.h}%` }} />}</div>
      <div className="under"><span className="legend">Drag on the label to draw a zone. {leaf.words?.length ? 'Its text is read from the PDF.' : 'This file has no text, so type what each zone must say.'}</span></div></section>
      <aside>{err && <Oops text={err} />}<ul className="list" ref={rows}>{list.map((z) => <li key={z.id} className={sel === z.id ? 'sel' : ''}>
        <button className="row" aria-expanded={sel === z.id} onClick={() => setSel(sel === z.id ? '' : z.id)}><span><b>{z.name}</b><small>{z.value || 'Any change is checked. No text to compare.'}</small></span>{z.critical && <b className="tag warn">Critical</b>}</button>
        {sel === z.id && <div className="detail edit"><label>Name<input value={z.name} onChange={(e) => set(z.id, { name: e.target.value })} /></label>
          <label>It must say<textarea rows={3} value={z.value} onChange={(e) => set(z.id, { value: e.target.value })} /></label>
          <label>Owner<input list="people" value={z.owner} placeholder="Team, or a person who must decide" onChange={(e) => { const v = e.target.value, hit = people.find((q) => q.name === v); set(z.id, { owner: v, ownerAccountId: hit?.accountId || null }); if (!hit) find(v); }} /></label><datalist id="people">{people.map((q) => <option key={q.accountId} value={q.name} />)}</datalist>
          <label className="check"><input type="checkbox" checked={z.critical} onChange={(e) => set(z.id, { critical: e.target.checked })} />Critical</label><button className="link" onClick={() => setList((l) => l.filter((q) => q.id !== z.id))}>Remove this zone</button></div>}</li>)}</ul></aside></main></div>;
}
