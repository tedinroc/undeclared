import { useEffect, useMemo, useRef, useState } from 'react';
import { router, view } from '@forge/bridge';
import { call, measure, pixels, sameFrame, sheet, wordsByZone, type Finding, type Rec, type Sheet as Leaf } from './api';
import { redraw } from './engine';
import { canAccept, needsReason, reconcile } from '../../../src/reconcile.js';
import { plain, wordDiff } from '../../../src/words.js';
import { Files, Later, Oops, Setup, Source, Tag, Wait, groups, headline, isError, n, say, useLabel, when } from './shared';

export type Mode = 'overlay' | 'swipe' | 'blink' | 'proof';
type Dot = { x: number; y: number };

export function usePair(rec: Rec) {
  const [im, setIm] = useState<{ a: Leaf; b: Leaf } | null>(null), [err, setErr] = useState('');
  useEffect(() => { let on = true; setIm(null); Promise.all([sheet(rec.issueKey, rec.approved), sheet(rec.issueKey, rec.proof)]).then(([a, b]) => sameFrame(a, b)).then((im) => on && setIm(im)).catch((e) => on && setErr(say(e))); return () => { on = false; }; }, [rec.issueKey, rec.approved.id, rec.proof.id]);
  const px = useMemo(() => { if (!im) return null; const p = pixels(im.a, im.b), b = rec.warp ? redraw(p.b, rec.warp) : p.b; for (let i = 0; i < b.data.length; i += 4) if (!b.data[i + 3]) { b.data[i] = b.data[i + 1] = b.data[i + 2] = b.data[i + 3] = 255; } return { a: p.a, b, raw: p }; }, [im, rec.warp]);
  return { im, px, err };
}

export function Sheet({ rec, mode, small, sel, onSel, damage, onDamage, pair }: { rec: Rec; mode: Mode; small?: boolean; sel?: string; onSel?: (id: string) => void; damage?: Dot[]; onDamage?: (p: Dot) => void; pair: ReturnType<typeof usePair> }) {
  const ref = useRef<HTMLCanvasElement>(null), [cut, setCut] = useState(50), [flip, setFlip] = useState(false), { px, err } = pair;
  useEffect(() => { if (mode !== 'blink') return; const t = setInterval(() => setFlip((v) => !v), 700); return () => clearInterval(t); }, [mode]);
  useEffect(() => {
    const c = ref.current; if (!c || !px) return; const { a, b } = px, g = c.getContext('2d')!, W = a.w, H = a.h; c.width = W; c.height = H;
    let base = b.data; if (damage?.length) { base = new Uint8ClampedArray(b.data); for (const d of damage) stamp(base, W, H, d); }
    let out: Uint8ClampedArray = base;
    if (mode === 'overlay') {
      out = new Uint8ClampedArray(base.length); const L = (d: Uint8ClampedArray, i: number) => (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8, at = (v: number, of: number) => Math.round((v / 100) * of);
      for (let i = 0; i < base.length; i += 4) { out[i] = out[i + 1] = out[i + 2] = 255 - (255 - L(base, i)) * 0.3; out[i + 3] = 255; }
      // Colour only where the comparison confirmed a difference. Ink is whatever stands out from the ground there, so white type on a dark panel is ink too.
      for (const r of rec.regions) {
        const x0 = Math.max(0, at(r.x, W) - 6), x1 = Math.min(W, at(r.x + r.w, W) + 6), y0 = Math.max(0, at(r.y, H) - 6), y1 = Math.min(H, at(r.y + r.h, H) + 6), seen = new Uint32Array(256); let ground = 0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) seen[L(a.data, (y * W + x) * 4)]++; for (let i = 1; i < 256; i++) if (seen[i] > seen[ground]) ground = i;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * W + x) * 4, p = Math.abs(L(a.data, i) - ground), q = Math.abs(L(base, i) - ground); if (Math.abs(p - q) <= 40) continue; const s = 1 - Math.min(1, Math.abs(p - q) / 150), [c, m, k] = p > q ? [24 + 190 * s, 95 + 130 * s, 212 + 30 * s] : [214 + 30 * s, 104 + 120 * s, 6 + 190 * s]; out[i] = c; out[i + 1] = m; out[i + 2] = k; }
      }
    }
    if (mode === 'blink' && flip) out = a.data;
    g.putImageData(new ImageData(out as any, W, H), 0, 0);
    if (mode === 'swipe') { const k = Math.round((cut / 100) * W); if (k > 0) g.putImageData(new ImageData(new Uint8ClampedArray(a.data), W, H), 0, 0, 0, 0, k, H); }
  }, [px, mode, cut, flip, damage, rec.regions]);
  if (err) return <Oops text={err} />; if (!px) return <Wait text="Laying out the sheets" />;
  const marks = rec.findings.filter((f) => f.box && f.type !== 'CONFLICT');
  return <div className={`sheet${small ? ' small' : ''}${onDamage ? ' damaging' : ''}`} onClick={(e) => { if (!onDamage) return; const r = e.currentTarget.getBoundingClientRect(); onDamage({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 }); }}>
    <canvas ref={ref} role="img" aria-label={`Label proof ${rec.proof.filename}`} />
    {marks.map((f) => { const b = f.box!, done = !!rec.decisions[f.id] || !f.open, k = rec.findings.indexOf(f) + 1; return <button key={f.id} tabIndex={small ? -1 : 0} className={`mark ${done ? 'done' : isError(f) ? 'bad' : 'warn'} ${f.type === 'MISSING' ? 'dash' : ''} ${sel === f.id ? 'sel' : ''}`} style={{ left: `${b.x - 0.5}%`, top: `${b.y - 0.8}%`, width: `${b.w + 1}%`, height: `${b.h + 1.6}%` }} onClick={(e) => { if (onDamage || small) return; e.stopPropagation(); onSel?.(f.id); }} aria-label={f.title}><em>{k}</em></button>; })}
    {mode === 'swipe' && !small && <><span className="cut" style={{ left: `${cut}%` }} /><span className="side l">Approved</span><span className="side r">Proof</span><input className="cutter" type="range" min={0} max={100} step={0.2} value={cut} onChange={(e) => setCut(+e.target.value)} aria-label="Slide between approved label and proof" /></>}
    {mode === 'blink' && <span className="which">{flip ? 'Approved' : 'Proof'}</span>}
  </div>;
}
/** The proof with the numbered boxes, for the people who have to correct it. Small enough for one call to the app. */
function picture(rec: Rec, b: { data: Uint8ClampedArray; w: number; h: number }, limit = 330_000): string {
  const full = document.createElement('canvas'), c = document.createElement('canvas'), W = Math.min(1600, b.w), H = Math.round((W * b.h) / b.w), g = c.getContext('2d')!; full.width = b.w; full.height = b.h; full.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(b.data) as any, b.w, b.h), 0, 0);
  c.width = W; c.height = H; g.imageSmoothingQuality = 'high'; g.drawImage(full, 0, 0, W, H); g.lineWidth = 3; g.font = '700 20px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  rec.findings.forEach((f, i) => { if (!f.box || !f.open || !isError(f) || rec.decisions[f.id]) return; const x = (f.box.x / 100) * W - 7, y = (f.box.y / 100) * H - 7; g.strokeStyle = g.fillStyle = '#c9372c'; g.strokeRect(x, y, (f.box.w / 100) * W + 14, (f.box.h / 100) * H + 14); g.beginPath(); g.arc(x, y, 16, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillText(String(i + 1), x, y + 1); });
  for (let q = 0.86; ; q -= 0.12) { const s = c.toDataURL('image/jpeg', q).split(',')[1]; if (s.length < limit || q < 0.4) return s; }
}
/** The test tool wipes a 14 px square in the colour of the paper around it. Where nothing is printed it leaves a speck instead. */
function stamp(d: Uint8ClampedArray, W: number, H: number, p: Dot) {
  const S = 14, x0 = Math.min(W - S - 1, Math.max(1, Math.round((p.x / 100) * W - S / 2))), y0 = Math.min(H - S - 1, Math.max(1, Math.round((p.y / 100) * H - S / 2))), seen = new Map<number, number>(), key = (i: number) => ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3);
  for (let y = Math.max(0, y0 - 22); y < Math.min(H, y0 + S + 22); y++) for (let x = Math.max(0, x0 - 22); x < Math.min(W, x0 + S + 22); x++) { const k = key((y * W + x) * 4); seen.set(k, (seen.get(k) || 0) + 1); }
  const top = [...seen].sort((a, b) => b[1] - a[1])[0][0], paper = [(top >> 10) << 3, ((top >> 5) & 31) << 3, (top & 31) << 3].map((v) => (v > 244 ? 255 : v + 4)); let ink = 0;
  for (let y = y0; y < y0 + S; y++) for (let x = x0; x < x0 + S; x++) { const i = (y * W + x) * 4; if (Math.abs(d[i] - paper[0]) + Math.abs(d[i + 1] - paper[1]) + Math.abs(d[i + 2] - paper[2]) > 90) ink++; }
  const c = ink > 6 ? paper : paper[0] + paper[1] + paper[2] > 380 ? [24, 24, 24] : [255, 255, 255];
  for (let y = y0; y < y0 + S; y++) for (let x = x0; x < x0 + S; x++) { const i = (y * W + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; }
}

function Crop({ f, pair }: { f: Finding; pair: ReturnType<typeof usePair> }) {
  const a = useRef<HTMLCanvasElement>(null), b = useRef<HTMLCanvasElement>(null), { px } = pair;
  useEffect(() => {
    if (!f.box || !px) return; const B = f.area || f.box, { w: W, h: H } = px.a, pad = 1.1, x = Math.max(0, B.x - pad), y = Math.max(0, B.y - pad * 1.4), w = Math.min(100 - x, B.w + pad * 2), h = Math.min(100 - y, B.h + pad * 2.8), sw = Math.round((w / 100) * W), sh = Math.round((h / 100) * H), sx = Math.round((x / 100) * W), sy = Math.round((y / 100) * H);
    [px.a, px.b].forEach((s, k) => { const c = (k ? b : a).current; if (!c) return; c.width = sw; c.height = sh; c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(s.data) as any, W, H), -sx, -sy, sx, sy, sw, sh); });
  }, [px, f]);
  const B = (f.area || f.box)!, long = ((B.w + 2.2) * (px?.a.w || 1)) / ((B.h + 3) * (px?.a.h || 1)) > 2.6; return <div className={`crops${long ? ' tall' : ''}`}><figure><canvas ref={a} /><figcaption>Approved label</figcaption></figure><figure><canvas ref={b} /><figcaption>This proof</figcaption></figure></div>;
}

/** Shows the exact words that differ. */
function Words({ want, got }: { want: string; got: string }) {
  const d = useMemo(() => wordDiff(want, got), [want, got]);
  const paint = (s: string, key: 'want' | 'got') => { const out: any[] = []; let rest = plain(s), i = 0; for (const x of d) { const k = x[key]; if (!k) continue; const p = rest.indexOf(k); if (p < 0) continue; out.push(rest.slice(0, p), <mark key={i++} className={key}>{k}</mark>); rest = rest.slice(p + k.length); } return [...out, rest]; };
  return <><dt>Spec says</dt><dd>{paint(want, 'want')}</dd><dt>Proof says</dt><dd>{got ? paint(got, 'got') : 'nothing'}</dd></>;
}

export function Studio({ issueKey, onZones }: { issueKey: string; onZones: () => void }) {
  const L = useLabel(issueKey), { o, rec } = L, close = <button className="away" onClick={() => view.close()}>Close</button>;
  if (L.busy && !rec) return <div className="studio"><Wait text={L.busy} /></div>;
  if (L.err || !o) return <div className="studio pad">{close}<Oops text={L.err} retry={() => L.go()} /><Files L={L} /></div>;
  if (!rec) return <div className="studio pad">{close}<Setup o={o} again={L.go} onZones={onZones} /></div>;
  return <Table key={`${rec.approved.id}/${rec.proof.id}`} L={L} rec={rec} onZones={onZones} />;
}

function Table({ L, rec, onZones }: { L: ReturnType<typeof useLabel>; rec: Rec; onZones: () => void }) {
  const o = L.o!, issueKey = rec.issueKey, pair = usePair(rec), first = rec.findings.find((x) => x.open && !rec.decisions[x.id])?.id || '';
  const [mode, setMode] = useState<Mode>('proof'), [sel, setSel] = useState(first), [reason, setReason] = useState(''), [work, setWork] = useState(''), [note, setNote] = useState(''), [damage, setDamage] = useState<Dot[] | null>(null), [hist, setHist] = useState(false), [found, setFound] = useState<Finding[] | null>(null);
  useEffect(() => { setReason(''); setNote(''); }, [sel]);
  useEffect(() => {
    if (!damage?.length || !pair.px || !pair.im) { setFound(null); return; } let on = true;
    const t = setTimeout(() => { const { a, b } = pair.px!, hurt = { ...b, data: new Uint8ClampedArray(b.data) }; for (const d of damage) stamp(hurt.data, b.w, b.h, d); const px = { a, b: hurt }, m = measure(px, o.spec.zones), had = new Set(rec.findings.filter((q) => q.open).map((q) => q.id)), all = reconcile({ regions: m.regions, zones: o.spec.zones, declared: o.issue.declared, codes: m.codes, texts: wordsByZone(pair.im!.a, pair.im!.b, px, m.diff, o.spec.zones) }) as Finding[]; if (on) setFound(all.filter((q) => q.open && !had.has(q.id))); }, 30);
    return () => { on = false; clearTimeout(t); };
  }, [damage, pair.px, rec, o]);
  const act = async (name: string, payload: object, doing: string) => { setWork(doing); setNote(''); try { const r = await call<Rec>(name, { issueKey, ...payload }); L.setRec(r); if (name === 'accept') setSel(r.findings.find((x) => x.open && !r.decisions[x.id])?.id || sel); } catch (e) { setNote(say(e)); } finally { setWork(''); } };
  const h = headline(rec), hasFix = /^(tavorelle-carton|brindle-oat-bar)-proof-1\.pdf$/.test(rec.proof.filename) && o.issue.images.at(-1)?.id === rec.proof.id, forPrinter = rec.findings.filter((f) => f.open && isError(f) && !rec.decisions[f.id] && !['CONFLICT', 'LATE', 'NO_ZONE'].includes(f.type)).length;
  const listed = rec.correction?.proofId === rec.proof.id; useEffect(() => { if (pair.px && forPrinter && !listed && !rec.release) call('preview', { issueKey, picture: picture(rec, pair.px.b, 210_000) }).catch(() => null); }, [pair.px, rec.analysedAt, listed]); // so that the agent can attach it
  return <div className="studio">
    <header><div><h1>{rec.summary}</h1><Source rec={rec} trouble={o.spec.trouble} /></div>
      <div className="modes" role="group" aria-label="View">{(['overlay', 'swipe', 'blink', 'proof'] as Mode[]).map((m) => <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{{ overlay: 'Overlay', swipe: 'Swipe', blink: 'Blink', proof: 'Proof' }[m]}</button>)}</div>
      <button onClick={onZones}>Zones</button><button onClick={() => view.close()}>Close</button></header>
    <main>
      <section className="table"><Sheet rec={rec} pair={pair} mode={mode} sel={sel} onSel={setSel} damage={damage || undefined} onDamage={damage ? (p) => setDamage([...damage, p]) : undefined} />
        <div className="under">{mode === 'overlay' && !damage && <span className="legend"><i className="rm" />Only on the approved label<i className="ad" />Only on the proof</span>}
          {damage ? <span className="testing"><b>Test the checker.</b> {damage.length === 0 ? 'Click any print on the label to wipe a 14-pixel square.' : !found ? 'Comparing…' : found.length ? <><b className="caught">Caught in {found.map((x) => x.zone).join(', ')}.</b> </> : o.spec.zones.some((z) => { const d = damage[damage.length - 1]; return d.x >= z.x && d.x <= z.x + z.w && d.y >= z.y && d.y <= z.y + z.h && rec.findings.some((q) => q.zone === z.name); }) ? 'This part is on the list already, so a new proof or a person has to close it. Try another spot.' : 'Nothing was printed there. Try another spot.'} Nothing is saved. <button className="link" onClick={() => setDamage(null)}>Stop testing</button></span> : <button className="link" onClick={() => { setDamage([]); setMode('proof'); }}>Test the checker on this proof</button>}</div>
      </section>
      <aside>
        <div className={`verdict ${h.tone}`}><strong>{h.text}</strong><span>{h.sub}</span></div>
        <Later L={L} />
        {groups(rec).map((q) => <section key={q.title} className="group"><h2>{q.title}</h2><ul className="list">{q.list.map((x) => { const i = rec.findings.indexOf(x), d = rec.decisions[x.id], on = sel === x.id; return <li key={x.id} className={on ? 'sel' : ''}>
          <button className="row" aria-expanded={on} onClick={() => setSel(on ? '' : x.id)}><em className={d || !x.open ? 'done' : isError(x) ? 'bad' : 'warn'}>{i + 1}</em><span>{x.title}</span>{d ? <b className="tag ok">{x.type === 'DECLARED' ? 'Read' : x.type === 'VERIFIED' ? 'Looks right' : 'Accepted'}</b> : <Tag f={x} />}</button>
          {on && <div className="detail">{x.box && x.type !== 'CONFLICT' && <Crop f={x} pair={pair} />}
            {(x.looks?.length || 0) > 1 && <ul className="looks">{x.looks!.map((s) => <li key={s}>{s}</li>)}</ul>}<dl>{x.asked && <><dt>Requested</dt><dd>{x.asked}</dd></>}{x.printed && x.expected && !x.read && ['WRONG_TEXT', 'MISSING', 'HIDDEN'].includes(x.type) ? <Words want={x.expected} got={x.printed} /> : x.expected && <><dt>Spec says</dt><dd className={x.read ? 'mono' : ''}>{x.expected}</dd></>}{x.read && <><dt>Bars read</dt><dd className="mono">{x.read}</dd></>}{x.owner && <><dt>Owner</dt><dd>{x.owner}{x.critical ? ' (critical zone)' : ''}</dd></>}</dl>
            {d ? <p className="quiet">{d.by}, {when(d.at)}{d.reason ? `: “${d.reason}”` : ''} {!rec.release && <button className="link" disabled={!!work} onClick={() => act('undo', { findingId: x.id }, 'Reopening')}>Reopen</button>}</p>
              : rec.release || !x.open ? null : x.type === 'DECLARED' || x.type === 'VERIFIED' ? <button className="look" disabled={!!work} onClick={() => act('accept', { findingId: x.id }, 'Saving')}>{x.type === 'DECLARED' ? 'I read it, the wording is right' : 'It looks right'}</button>
              : needsReason(x) ? <details><summary>Accept this change instead</summary><label>Why is it acceptable?<textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></label><button disabled={!!work || reason.trim().length < 8} onClick={() => act('accept', { findingId: x.id, reason }, 'Saving')}>Accept change</button></details>
              : !canAccept(x) ? <p className="quiet">{x.type === 'CONFLICT' ? 'Correct the request or the spec. Then this is checked again.' : x.type === 'NO_ZONE' ? <button onClick={onZones}>Open the zones</button> : 'Only a new proof can close this.'}</p> : null}</div>}</li>; })}</ul></section>)}
        {rec.findings.length === 0 && <p className="quiet none">The proof and the approved label are the same.</p>}
        {note && <Oops text={note} />}
        <footer>
          {rec.release ? <div className="released"><b>File fingerprint (SHA-256)</b><code>{rec.release.sha256}</code></div> : rec.readOnly ? <p className="quiet">You can view this check. Deciding needs permission to edit the work item.</p> : <>
            {forPrinter > 0 && (rec.correction?.proofId === rec.proof.id ? <button className="primary" onClick={() => router.open(`/browse/${rec.correction!.key}`)}>Open {rec.correction!.key}, {n(rec.correction!.count, 'correction')}</button> : <button className="primary" disabled={!!work} onClick={() => act('sendBack', { picture: pair.px ? picture(rec, pair.px.b) : null }, 'Writing the correction list')}>Write the correction list ({forPrinter})</button>)}
            {rec.errors === 0 && <button className="primary" disabled={!!work || rec.open > 0} onClick={() => act('release', {}, 'Releasing')}>Release for print</button>}
            {hasFix && <button disabled={!!work} onClick={async () => { setWork('Attaching the corrected proof'); try { await call('sampleFix', { issueKey }); await L.go(); } catch (e) { setNote(say(e)); } finally { setWork(''); } }}>Attach the corrected sample proof</button>}</>}
          {work && <span className="quiet" role="status">{work}…</span>}
          <button className="link" onClick={() => setHist(!hist)}>{hist ? 'Hide history' : `History (${rec.history.length})`}</button>
          {hist && <ol className="history">{[...rec.history].reverse().map((x, i) => <li key={i}><time>{when(x.at)}</time> {x.by}: {x.what}</li>)}</ol>}
        </footer>
      </aside>
    </main></div>;
}
