import { useCallback, useEffect, useState } from 'react';
import { router } from '@forge/bridge';
import { AppError, analyse, call, type Finding, type Opened, type Rec } from './api';
import { isError as bad, labelOf } from '../../../src/reconcile.js';

export const isError = (f: Finding) => bad(f) as boolean;
export const n = (k: number, one: string, many = one + 's') => `${k} ${k === 1 ? one : many}`;
export const when = (s: string) => new Date(s).toLocaleString('en-US', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const say = (e: unknown) => (e instanceof AppError ? e.message : (console.error(e), 'The app could not finish this. Try again.'));

/** The findings in the three groups a person thinks in: what nobody asked for, what was asked for, and what is wrong with the request itself. */
export function groups(r: Rec): { title: string; list: Finding[] }[] {
  const own = (f: Finding) => ['CONFLICT', 'LATE', 'NO_ZONE'].includes(f.type), nobody = r.findings.filter((f) => !own(f) && !f.asked), asked = r.findings.filter((f) => !own(f) && f.asked), rest = r.findings.filter(own);
  return [{ title: nobody.every((f) => f.nobody) ? 'Nobody asked for this' : 'Not part of the request', list: nobody }, { title: r.declared.length === 1 ? 'You asked for 1 change' : `You asked for ${r.declared.length} changes`, list: asked }, { title: 'The request itself', list: rest }].filter((g) => g.list.length);
}
export function headline(r: Rec): { tone: string; text: string; sub: string } {
  if (r.release) return { tone: 'ok', text: 'Released for print', sub: `${r.release.by}, ${when(r.release.at)}` };
  const live = r.findings.filter((f) => !r.decisions[f.id]), nobody = live.filter((f) => isError(f) && f.nobody).length, asked = new Set(r.findings.filter((f) => f.asked).map((f) => f.zone)), wrong = new Set(live.filter((f) => isError(f) && f.asked).map((f) => f.zone)), read = live.filter((f) => f.type === 'DECLARED').length;
  if (r.errors) return { tone: 'bad', text: `Do not print. ${n(r.errors, 'error')} on this proof.`, sub: [nobody ? `${n(nobody, 'change')} nobody asked for.` : '', asked.size ? `${asked.size - wrong.size} of ${n(asked.size, 'requested change')} ${asked.size - wrong.size === 1 ? 'is' : 'are'} right.` : ''].filter(Boolean).join(' ') };
  if (r.open) return { tone: 'warn', text: `No errors. ${n(r.open, 'change')} to look at.`, sub: read ? 'Some of the text could not be compared with the spec, so a person must read it.' : 'Each was requested and matches the spec. A person confirms how it is printed.' };
  return { tone: 'ok', text: 'Every difference is accounted for', sub: r.findings.length ? `${n(r.findings.length, 'change')}, each requested, as the spec says, and looked at.` : 'The proof and the approved label are the same.' };
}

export const Wait = ({ text }: { text: string }) => <div className="wait" role="status"><i />{text}…</div>;
export const Oops = ({ text, retry }: { text: string; retry?: () => void }) => <div className="oops" role="alert">{text}{retry && <button className="link" onClick={retry}>Try again</button>}</div>;
export const Tag = ({ f }: { f: Finding }) => <b className={`tag ${isError(f) ? 'bad' : 'warn'}`}>{labelOf(f)}</b>;
export function Source({ rec, trouble }: { rec: Rec; trouble?: string }) {
  return <p className="source">{rec.proof.filename} against {rec.approved.filename}.{rec.trim ? ` The printer’s marks around the label were left out.${Math.abs(rec.trim.s - 1) > 0.005 ? ` The label is ${(rec.trim.s * 100).toFixed(1)}% of the approved size in this file.` : ''}` : ''}{rec.coarse ? ` One file is only ${rec.coarse.toLocaleString('en-US')} pixels wide, so a very small change can go unseen. A PDF is safer.` : ''} Rules from {rec.spec.url ? <button className="link" onClick={() => router.open(rec.spec.url!)}>{rec.spec.title}, version {rec.spec.version}</button> : `the ${rec.spec.title}`}.{trouble ? ` ${trouble}` : ''}</p>;
}

/** Loads the work item and compares the newest proof on its own when it has not been compared yet. */
export function useLabel(issueKey: string) {
  const [o, setO] = useState<Opened | null>(null), [rec, setRec] = useState<Rec | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState('Reading the request and the label spec'), [later, setLater] = useState('');
  const go = useCallback(async (pick?: { a?: string; b?: string; nothing?: boolean; hold?: boolean }, again = 0): Promise<void> => {
    setErr(''); setLater(''); setBusy('Reading the request and the label spec');
    try {
      const d = await call<Opened>('open', { issueKey }); setO(d); const im = d.issue.images, r = d.record, last = im[im.length - 1]?.id, has = (id?: string) => im.some((x) => x.id === id);
      if (pick?.hold || im.length < 2 || !d.spec.zones.length || (!d.issue.declared.length && !r && !pick)) { setRec(null); return; } // an empty request is asked about before anything is compared
      const a = pick?.a || (has(r?.approved.id) ? r!.approved.id : im[0].id), b = pick?.b || (r && +r.seen >= +last && has(r.proof.id) ? r.proof.id : last), same = r && r.proof.id === b && r.approved.id === a && r.basis === d.basis;
      if (same && !pick) { setRec(r); if (+(d.issue.newest?.id || 0) > +r!.seen) setLater(d.issue.newest!.filename); return; }
      setBusy('Comparing the proof with the approved label'); setRec((await analyse(d, a, b, !!pick?.b)).record);
    } catch (e: any) { if (e?.code === 'STALE' && again < 2) return go(pick?.b ? undefined : pick, again + 1); setErr(say(e)); setRec(null); } finally { setBusy(''); }
  }, [issueKey]);
  useEffect(() => { go(); }, [go]);
  return { o, rec, setRec, err, busy, go, later };
}
/** A file that cannot be compared (a design file) was attached after the proof. A person says what it is. */
export const Later = ({ L }: { L: ReturnType<typeof useLabel> }) => (L.later && L.rec ? <div className="oops warn" role="alert"><span>{L.later} was attached after this proof and cannot be compared. Attach it as a PDF, or keep checking {L.rec.proof.filename}.</span><button className="link" onClick={() => L.go({ a: L.rec!.approved.id, b: L.rec!.proof.id })}>It is not a proof</button></div> : null);

/** A pasted screenshot is an image on the work item too, so a person must be able to say which files to compare. */
export function Files({ L }: { L: ReturnType<typeof useLabel> }) {
  const im = L.o?.issue.images || [], [a, setA] = useState(im[0]?.id || ''), [b, setB] = useState(im[im.length - 1]?.id || ''); if (im.length < 2) return null;
  const pick = (v: string, set: (s: string) => void, label: string) => <label>{label}<select value={v} onChange={(e) => set(e.target.value)}>{im.map((x) => <option key={x.id} value={x.id}>{x.filename}</option>)}</select></label>;
  return <div className="setup">{pick(a, setA, 'Approved label')}{pick(b, setB, 'Printer’s proof')}<button disabled={a === b} onClick={() => L.go({ a, b })}>Compare these files</button></div>;
}

export function Setup({ o, again, onZones }: { o: Opened; again: (pick?: { nothing?: boolean; hold?: boolean }) => void; onZones: () => void }) {
  const im = o.issue.images, zones = o.spec.zones, [zone, setZone] = useState(''), [text, setText] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const add = async () => { setBusy(true); setErr(''); try { await call('declare', { issueKey: o.issue.key, zone: zone || zones[0].name, text }); setText(''); again({ hold: true }); } catch (e) { setErr(say(e)); } finally { setBusy(false); } };
  const step = (ok: boolean, t: string, body: any) => <li className={ok ? 'done' : ''}><b>{t}{ok && ' ✓'}</b>{body}</li>;
  return <div className="setup"><strong>Set up this label check</strong><ol>
    {step(im.length > 0, 'Attach the approved label', im.length === 0 && <span>Drop the PDF on this work item. PNG, JPG, WebP and SVG work too, but only a PDF has text to check.</span>)}
    {step(zones.length > 0, 'Say what each part of the label must say', zones.length === 0 && <><span>{im.length ? `The app finds the text and the barcode on the approved label. You set the new wording and the owners, and it writes ${o.confluence === false ? 'a table into this work item' : 'a Confluence page'}.` : 'Needs the approved label first.'}{!/does not link/.test(o.spec.trouble || '') ? ` ${o.spec.trouble}` : ''}</span>{im.length > 0 && <button className="primary" onClick={onZones}>Set up the zones</button>}</>)}
    {step(o.issue.declared.length > 0, 'List what may change', <>{o.issue.declared.length > 0 && <ul>{o.issue.declared.map((d, i) => <li key={i}>{d.zone}: {d.text}</li>)}</ul>}{zones.length > 0 && <div className="declare"><select aria-label="Zone" value={zone || zones[0].name} onChange={(e) => setZone(e.target.value)}>{zones.map((z) => <option key={z.name}>{z.name}</option>)}</select><input aria-label="What should change" placeholder="What should change" value={text} onChange={(e) => setText(e.target.value)} /><button disabled={busy || text.trim().length < 3} onClick={add}>Add</button></div>}{zones.length > 0 && im.length > 1 && !o.issue.declared.length && <button onClick={() => again({ nothing: true })}>Nothing may change. Compare now</button>}{zones.length === 0 && <span>These are bullets under “Declared changes” in the description. Everything else on the label must stay the same.</span>}{err && <Oops text={err} />}</>)}
    {step(im.length > 1, 'Attach the printer’s proof', im.length < 2 && <span>The newest file on the work item is the one that is checked.</span>)}
  </ol><button onClick={() => again()}>{im.length > 1 && zones.length > 0 && o.issue.declared.length > 0 ? 'Compare the proof' : 'Check again'}</button></div>;
}
