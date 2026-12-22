import { useCallback, useEffect, useState } from 'react';
import { Modal, events, router, view } from '@forge/bridge';
import { call, type Opened, type Rec } from './api';
import { Files, Later, Oops, Setup, Source, Tag, Wait, headline, n, say, useLabel, when } from './shared';
import { Sheet, Studio, usePair } from './Studio';
import { Zones } from './Zones';

export default function App() {
  const [ctx, setCtx] = useState<any>(null);
  useEffect(() => { view.theme?.enable?.().catch(() => {}); view.getContext().then(setCtx); }, []);
  if (!ctx) return <Wait text="Opening" />;
  const modal = ctx.extension?.modal, key = ctx.extension?.issue?.key;
  if (modal?.issueKey) return <Table issueKey={modal.issueKey} zones={!!modal.zones} />;
  return key ? <Panel issueKey={key} /> : <Queue />;
}
function Table({ issueKey, zones }: { issueKey: string; zones: boolean }) {
  const [edit, setEdit] = useState(zones);
  return edit ? <Zones issueKey={issueKey} onDone={() => (zones ? view.close() : setEdit(false))} /> : <Studio issueKey={issueKey} onZones={() => setEdit(true)} />;
}

const show = (issueKey: string, onClose: () => void, zones = false) => new Modal({ resource: 'ui', size: 'max', context: { issueKey, zones }, onClose } as any).open();

function Panel({ issueKey }: { issueKey: string }) {
  const L = useLabel(issueKey), { o, rec } = L, open = (zones = false) => show(issueKey, () => L.go(), zones);
  // While the check is being set up, a file that is attached in Jira shows up here without a click.
  useEffect(() => {
    if (!o || rec || L.busy) return; let on = true; const had = o.issue.images.map((x) => x.id).join();
    const sub = events.on('JIRA_ISSUE_CHANGED', () => { call<Opened>('open', { issueKey }).then((d) => { if (on && d.issue.images.map((x) => x.id).join() !== had) L.go(); }).catch(() => {}); });
    return () => { on = false; Promise.resolve(sub).then((s) => s?.unsubscribe?.()).catch(() => {}); };
  }, [o, rec, L.busy, issueKey]);
  if (L.busy) return <Wait text={L.busy} />;
  if (L.err) return <div className="panel"><Oops text={L.err} retry={() => L.go()} /><Files L={L} /></div>;
  if (!o) return null;
  if (!rec) return <div className="panel"><Setup o={o} again={L.go} onZones={() => open(true)} /></div>;
  const h = headline(rec), list = rec.findings.filter((f) => f.open && !rec.decisions[f.id]);
  return <div className="panel">
    <div className={`verdict ${h.tone}`}><strong>{h.text}</strong><span>{h.sub}</span></div>
    <Later L={L} />
    <div className="panelrow">
      <Thumb rec={rec} open={() => open()} />
      <div className="panelside">
        {list.length > 0 ? <ul className="mini">{list.map((f) => <li key={f.id}><Tag f={f} /><span>{f.title}</span></li>)}</ul> : <p className="quiet">{rec.release ? `${rec.proof.filename} is the released file.` : 'Open the light table to release it.'}</p>}
        <button className="primary" onClick={() => open()}>{rec.release ? 'See the record' : 'Open light table'}</button>
      </div>
    </div>
    <Source rec={rec} trouble={o.spec.trouble} />
    {!rec.release && o.issue.images.length > 2 && <details><summary>Compare other files</summary><Files L={L} /></details>}
  </div>;
}
function Thumb({ rec, open }: { rec: Rec; open: () => void }) { const pair = usePair(rec); return <div className="thumb" role="button" tabIndex={0} onClick={open} onKeyDown={(e) => e.key === 'Enter' && open()} aria-label="Open the light table"><Sheet rec={rec} mode="proof" small pair={pair} /></div>; }

const STATE = { BLOCKED: ['bad', 'Do not print'], REVIEW: ['warn', 'To look at'], CLEAR: ['ok', 'Can be released'], RELEASED: ['ok', 'Released'] } as const;
function Queue() {
  const [d, setD] = useState<{ records: Rec[]; confluence: boolean | null; unread: number; projects: { id: string; key: string; name: string }[] } | null>(null), [err, setErr] = useState(''), [proj, setProj] = useState(''), [kind, setKind] = useState('carton'), [work, setWork] = useState(false), [made, setMade] = useState<{ key: string; note: string; page: any } | null>(null);
  const go = useCallback(() => { setErr(''); call<any>('queue').then((x) => { setD(x); setProj((p) => p || x.projects.find((q: any) => q.key === x.records[0]?.issueKey.replace(/-\d+$/, ''))?.id || x.projects[0]?.id || ''); }).catch((e) => setErr(say(e))); }, []);
  useEffect(go, [go]);
  const open = (key: string) => show(key, go);
  const sample = async () => { setWork(true); setErr(''); try { const r = await call<any>('sample', { projectId: proj, kind }); setMade(r); open(r.key); } catch (e) { setErr(say(e)); } finally { setWork(false); } };
  if (err && !d) return <div className="queue"><Oops text={err} retry={go} /></div>; if (!d) return <Wait text="Reading your labels" />;
  const blocked = d.records.filter((r) => r.state === 'BLOCKED').length, make = <div className="make"><select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Sample"><option value="carton">Medicine carton</option><option value="bar">Oat bar wrapper</option></select><select value={proj} onChange={(e) => setProj(e.target.value)} aria-label="Space for the sample">{d.projects.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.key})</option>)}</select><button className={d.records.length ? '' : 'primary'} disabled={work || !proj} onClick={sample}>{work ? 'Creating the sample…' : 'Create a sample label'}</button></div>;
  const link = d.confluence === false && <div className="hint"><b>Connect Confluence to keep each label spec on a page.</b><span>A site admin does this in Atlassian Administration: Apps, Sites, this site, Connected apps, then “View app details” for Undeclared, “Connections”, and “Connect” next to Confluence. Until then the spec is a table in the work item, and everything else works the same.</span></div>;
  const gate = <details className="hint"><summary>Let Jira itself refuse a label that is not released</summary><ol><li>On a label’s work item, open the status menu, then “View workflow” and “Edit workflow”.</li><li>Select the arrow that sends a label to print, and press “Add rule”.</li><li>Under “Validate details”, select “Label proof is released (Undeclared)”, then update the workflow.</li></ol><span>From then on, that transition fails until the newest proof has been compared, has no errors and has been released by a person.</span></details>;
  return <div className="queue"><header><div><h1>{d.records.length ? (blocked ? `${n(blocked, 'label')} must not be printed` : 'No label is blocked') : 'Check a label before it is printed'}</h1><p className="quiet">{d.records.length ? 'Every proof that was compared with its approved label.' : 'Undeclared compares the printer’s proof with the approved label, the change request and the label spec. It finds what nobody asked for.'}</p></div>{d.records.length > 0 && make}</header>
    {err && <Oops text={err} />}{d.unread > 0 && <p className="quiet">{n(d.unread, 'label')} could not be read, so this list is not complete.</p>}{made && <p className="made">Created {made.key}. {made.note || `The label spec is the Confluence page “${made.page?.title}”.`} <button className="link" onClick={() => router.open(`/browse/${made.key}`)}>Open the work item</button></p>}
    {link}{d.records.length === 0 ? <div className="first"><img src="./first.png" width="1000" height="344" alt="A medicine carton. The front says 0.5 mg, the side panel says 5 mg." /><ol><li><b>Create a sample</b><span>One work item with a change request, a label spec, an approved carton and a printer’s proof with four errors in it.</span></li><li><b>See what the printer changed</b><span>One panel has another strength. The barcode, the address and a warning are wrong too.</span></li><li><b>Check your own label</b><span>Attach an approved PDF to any work item and open Undeclared there. It finds the zones for you.</span></li></ol>{make}</div>
      : <table><thead><tr><th>Label</th><th>Result</th><th>Errors</th><th>To look at</th><th>Waiting for</th><th>Compared</th></tr></thead><tbody>{d.records.map((r) => <tr key={r.issueKey}><td><button className="link" onClick={() => open(r.issueKey)}>{r.issueKey}</button> {r.summary}<small>{r.proof.filename}</small></td><td><b className={`tag ${r.stale ? 'warn' : STATE[r.state][0]}`}>{r.stale ? 'New proof waiting' : STATE[r.state][1]}</b></td><td>{r.errors}</td><td>{r.open - r.errors}</td><td>{r.stale ? 'Comparison' : r.waiting?.length ? r.waiting.join(', ') : r.state === 'CLEAR' ? 'Release' : ''}</td><td>{when(r.analysedAt)}</td></tr>)}</tbody></table>}{gate}</div>;
}
