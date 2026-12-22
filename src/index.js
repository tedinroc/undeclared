import Resolver from '@forge/resolver';
import api, { privacy } from '@forge/api';
import { kvs, WhereConditions } from '@forge/kvs';
import { createHash } from 'node:crypto';
import { Problem, attach, canEdit, comment, confluenceConnected, createIssue, createSpecPage, download, downloadPart, editDescription, linkIssues, me, nameOf, people, projects, readIssue, readIssueFor, readSpec, setProperty, updateSpecPage, wantsConsent } from './atlassian.js';
import { readZones, tablesFromAdf } from './spec.js';
import { canAccept, closedBy, gtinOf, labelOf, needsReason, reconcile, verdict, wayOut } from './reconcile.js';
import { accounts, refresh } from './privacy.js';
import { SAMPLES } from './sample.js';
import { ART } from './sampleArt.js';

const id = (key) => `proof:${key}`;
const load = (key) => kvs.get(id(key));
const now = () => new Date().toISOString();
/** Changes when the request or any row of the spec changes, wherever the spec lives. */
const basisOf = (declared, zones) => createHash('sha256').update(JSON.stringify([declared, zones])).digest('hex').slice(0, 16);
/** The newest artwork file, unless a person already looked at it and chose an older file as the proof. */
const newer = (issue, rec) => { const n = issue.newest; return n && +n.id > +(rec.seen || rec.proof.id) ? n : null; };
/** Storage does not keep the order of keys, so stored lists are never compared as JSON. */
const listed = (d) => (d || []).map((x) => `${x.zone}: ${x.text}`).join('\n');
const stateOf = (r) => (r.release ? 'RELEASED' : verdict(r.findings, r.decisions).state);
async function save(r) {
  const v = verdict(r.findings, r.decisions); r.state = stateOf(r); r.open = v.open; r.errors = v.errors;
  await kvs.set(id(r.issueKey), r);
  await setProperty(r.issueKey, { state: r.state, open: r.open, proofAttachment: r.proof.id, updated: now() });
  return r;
}
const log = (r, who, what) => { r.history = [...(r.history || []), { at: now(), by: who?.name || 'Undeclared', ...(who?.accountId ? { accountId: who.accountId } : {}), what }].slice(-40); };

const p = (...c) => ({ type: 'paragraph', content: c }), t = (text, bold) => ({ type: 'text', text, ...(bold ? { marks: [{ type: 'strong' }] } : {}) });
const h = (text) => ({ type: 'heading', attrs: { level: 3 }, content: [t(text)] }), li = (...c) => ({ type: 'listItem', content: [p(...c)] }), ul = (items) => ({ type: 'bulletList', content: items }), quoted = (s) => `“${s}”${/[.!?]$/.test(s) ? '' : '.'}`, doc = (...c) => ({ type: 'doc', version: 1, content: c });
const link = (text, href) => ({ type: 'text', text, marks: [{ type: 'link', attrs: { href } }] });

const r = new Resolver();
const on = (name, fn) => r.define(name, async (req) => {
  try { return { ok: true, data: await fn(req.payload || {}, req.context) }; } catch (e) {
    if (/NEEDS_AUTHENTICATION/i.test(`${e?.name} ${e?.message}`) || e?.constructor?.name === 'NeedsAuthenticationError') throw e; // Forge shows its own consent prompt
    console.error(name, e?.code || '', e?.message); return { ok: false, error: e instanceof Problem ? e.message : 'Something went wrong in the app. Try again.', code: e?.code || 'ERROR' };
  }
});

on('open', async ({ issueKey }) => {
  const issue = await readIssue(issueKey), [spec, record, user] = await Promise.all([readSpec(issue), load(issue.key), me()]);
  const { description, ...rest } = issue; return { issue: rest, spec, basis: basisOf(issue.declared, spec.zones), record: record || null, user, confluence: confluenceConnected() };
});
const PART = 3_000_000, LIMIT = 30_000_000;
on('file', async ({ attachmentId, issueKey, part = 0 }) => {
  const issue = await readIssue(issueKey), a = issue.images.find((x) => x.id === String(attachmentId));
  if (!a) throw new Problem('That attachment is no longer on this work item.');
  if (a.size > LIMIT) throw new Problem(`${a.filename} is ${(a.size / 1e6).toFixed(1)} MB. The limit is 30 MB.`);
  const k = Math.max(0, Math.floor(+part) || 0); return { base64: (await downloadPart(a.id, k * PART, PART)).toString('base64'), type: a.mimeType, parts: Math.max(1, Math.ceil(a.size / PART)) };
});

/** The browser measures pixels. The server reads the request and the spec again and decides what each difference means. */
on('analyse', async ({ issueKey, approvedId, proofId, regions, codes, texts, looks, warp, trim, coarse, saw, picked }) => {
  const issue = await readIssue(issueKey), [spec, before, user] = await Promise.all([readSpec(issue), load(issue.key), me()]);
  const approved = issue.images.find((x) => x.id === approvedId), proof = issue.images.find((x) => x.id === proofId);
  if (!approved || !proof) throw new Problem('Choose an approved label and a proof that are attached to this work item.');
  if (!spec.zones.length) throw new Problem(spec.trouble, 'NO_SPEC');
  // What was not measured is not a pass, and a file that arrived during the comparison has not been compared.
  if (!Array.isArray(regions) || !codes || !texts || spec.zones.some((z) => gtinOf(z.value) && codes[z.name] === undefined)) throw new Problem('The comparison did not finish. Try again.', 'INCOMPLETE');
  if (+issue.newest.id > +saw) throw new Problem(`${issue.newest.filename} was attached in the meantime.`, 'STALE');
  const ok = (n) => Number.isFinite(n) && n >= -1 && n <= 101;
  const clean = (regions || []).slice(0, 400).filter((q) => [q.x, q.y, q.w, q.h].every(ok)).map((q) => ({ id: String(q.id).slice(0, 8), x: q.x, y: q.y, w: q.w, h: q.h, kind: String(q.kind).slice(0, 10) }));
  const files = before && before.proof.id === proof.id && before.approved.id === approved.id, basis = basisOf(issue.declared, spec.zones);
  const cut = (v) => String(v || '').slice(0, 4000), said = Object.fromEntries(spec.zones.filter((z) => texts?.[z.name]).map((z) => [z.name, { approved: cut(texts[z.name].approved), proof: cut(texts[z.name].proof), hidden: cut(texts[z.name].hidden), beyond: cut(texts[z.name].beyond) }])), odd = Object.fromEntries(spec.zones.filter((z) => Array.isArray(looks?.[z.name])).map((z) => [z.name, looks[z.name].slice(0, 8).map((q) => String(q).slice(0, 240))]));
  // The request counts as it stood when this proof was first compared. Changing it afterwards needs the owner.
  const first = files && before.first ? before.first : issue.declared;
  const findings = reconcile({ regions: clean, zones: spec.zones, declared: issue.declared, codes, texts: said, looks: odd, first });
  const print = (list) => JSON.stringify(list.map((f) => [f.id, f.type, f.asked, f.expected, f.read || '', f.printed || '', f.looks || []]).sort()), same = files && before.basis === basis && print(before.findings) === print(findings);
  // A decision counts only while the question is the same.
  const was = new Map((files ? before.findings : []).map((f) => [f.id, f])), decisions = Object.fromEntries(Object.entries(files ? before.decisions : {}).filter(([k]) => { const a = was.get(k), b = findings.find((f) => f.id === k); return a && b && print([a]) === print([b]); }));
  const rec = { issueKey: issue.key, issueId: issue.id, summary: issue.summary, approved, proof, spec: { source: spec.source, title: spec.title, url: spec.url, version: spec.version, pageId: spec.pageId || null }, declared: issue.declared, first, words: Object.keys(said).length > 0, findings, regions: clean, warp: ['s', 'r', 'tx', 'ty', 'cx', 'cy'].every((k) => Number.isFinite(warp?.[k])) ? warp : null, trim: ['s', 'x', 'y', 'w', 'h'].every((k) => Number.isFinite(trim?.[k])) ? { s: trim.s, x: trim.x, y: trim.y, w: trim.w, h: trim.h } : null, coarse: Number.isFinite(coarse) ? coarse : 0, basis, seen: issue.newest.id, decisions, release: null, correction: before?.correction || null, history: before?.history || [], analysedAt: now() };
  if (same && before.release && verdict(findings, rec.decisions).state === 'CLEAR') rec.release = before.release;
  if (!same) log(rec, user, `Compared ${proof.filename} with ${approved.filename}: ${findings.filter((f) => f.open).length} open`);
  if (files && listed(before.declared) !== listed(issue.declared)) log(rec, user, 'The declared changes were edited after this proof was compared');
  if (files && before.spec.version !== spec.version) log(rec, user, `The label spec is now version ${spec.version}`);
  if (picked && proof.id !== rec.seen) log(rec, user, `Chose ${proof.filename} as the proof. Newer files on the work item were not used`);
  if (!(await canEdit(issue.key))) { rec.state = stateOf(rec); const v = verdict(rec.findings, rec.decisions); rec.open = v.open; rec.errors = v.errors; return { ...rec, readOnly: true }; }
  return save(rec);
});

async function current(issueKey) {
  const issue = await readIssue(issueKey), rec = await load(issue.key); if (!rec) throw new Problem('Compare the proof first.');
  if (!(await canEdit(issue.key))) throw new Problem('You need permission to edit this work item.', 'READ_ONLY');
  const newest = newer(issue, rec); if (newest) throw new Problem(`A newer proof is attached (${newest.filename}). Compare it first.`, 'STALE');
  if (rec.release) throw new Problem('This proof is already released.'); return { issue, rec, user: await me() };
}
on('accept', async ({ issueKey, findingId, reason }) => {
  const { rec, user } = await current(issueKey), f = rec.findings.find((x) => x.id === findingId), why = String(reason || '').trim();
  if (!f || !canAccept(f)) throw new Problem('This finding cannot be accepted. It needs a new proof, or a correction to the request or the spec.');
  if (needsReason(f) && why.length < 8) throw new Problem('Write why this change is acceptable (at least 8 characters).');
  if (needsReason(f) && f.critical && !f.ownerAccountId) throw new Problem(`${f.zone} is a critical zone without a linked person. Open Zones and choose its owner first.`, 'NO_OWNER');
  if ((needsReason(f) || f.critical) && f.ownerAccountId && f.ownerAccountId !== user.accountId) throw new Problem(`Only ${f.owner} can decide this for ${f.zone}.`, 'NOT_OWNER');
  rec.decisions[f.id] = { by: user.name, accountId: user.accountId, at: now(), reason: why.slice(0, 400) };
  log(rec, user, needsReason(f) ? `Accepted ${f.type === 'LATE' ? 'a late request for' : f.type === 'STYLE' ? 'another look of' : 'an undeclared change to'} ${f.zone}: ${why.slice(0, 400)}` : f.type === 'VERIFIED' ? `Looked at ${f.zone} and confirmed how it is printed` : `Read ${f.zone} and confirmed the wording`); return save(rec);
});
on('undo', async ({ issueKey, findingId }) => { const { rec, user } = await current(issueKey); if (rec.decisions[findingId]) { delete rec.decisions[findingId]; log(rec, user, `Reopened ${findingId.slice(2)}`); } return save(rec); });
on('release', async ({ issueKey }) => {
  const { rec, user } = await current(issueKey), v = verdict(rec.findings, rec.decisions);
  if (v.state !== 'CLEAR') throw new Problem(`${v.open} finding${v.open === 1 ? ' is' : 's are'} still open.`);
  const file = await download(rec.proof.id), sha256 = createHash('sha256').update(file.bytes).digest('hex');
  rec.release = { by: user.name, accountId: user.accountId, at: now(), sha256 }; log(rec, user, `Released ${rec.proof.filename}`); await save(rec);
  await comment(rec.issueKey, doc(p(t('Label released for print. ', true), t(`${rec.proof.filename} was checked against ${rec.approved.filename} and ${rec.spec.title}${rec.spec.version ? ` (version ${rec.spec.version})` : ''}.`)), p(t(`File fingerprint (SHA-256): ${sha256}`)))).catch(() => null); return rec;
});

/** A conflict between the request and the spec is ours to fix, not the printer's. */
const FOR_PRINTER = ['UNDECLARED', 'WRONG_TEXT', 'WRONG_VALUE', 'UNREADABLE', 'HIDDEN', 'MISSING', 'STYLE'];
const isPicture = (s) => typeof s === 'string' && /^\/9j\/[\w+/=]+$/.test(s), numbered = (rec) => `${rec.proof.id} ${rec.findings.map((f) => f.id).join('|')}`.slice(0, 2000);
/** The marked picture is drawn where the proof is open. It is kept until the list is written, so that the agent can attach it too. */
on('preview', async ({ issueKey, picture }) => { const { rec } = await current(issueKey); if (isPicture(picture) && picture.length < 220_000 && rec.correction?.proofId !== rec.proof.id) await kvs.set(`mark:${rec.issueKey}`, { of: numbered(rec), picture }); return { ok: true }; });
async function sendBack(rec, issue, who, user, given) {
  const late = newer(issue, rec); if (late) throw new Problem(`A newer proof is attached (${late.filename}). Compare it first.`, 'STALE');
  const v = rec.findings.map((f, i) => ({ ...f, no: i + 1 })).filter((f) => f.open && FOR_PRINTER.includes(f.type) && !(rec.decisions[f.id] && canAccept(f)));
  if (!v.length) throw new Problem('There are no errors to send back.');
  if (rec.correction?.proofId === rec.proof.id) return { rec, created: false };
  const kept = given ? null : await kvs.get(`mark:${rec.issueKey}`), picture = given || (kept?.of === numbered(rec) ? kept.picture : null);
  const say = { UNDECLARED: (f) => [t(`${f.zone}: `, true), t(`put back what was approved${f.expected ? `: ${quoted(f.expected)}` : '.'} This was not part of the change.`)], WRONG_TEXT: (f) => [t(`${f.zone}: `, true), t(`the proof says “${f.printed}”. It must say ${quoted(f.expected)}`)], HIDDEN: (f) => [t(`${f.zone}: `, true), t(`some words cannot be seen in print. It must say ${quoted(f.expected)}`)], MISSING: (f) => [t(`${f.zone}: `, true), t(`make the requested change: ${f.asked}${/[.”]$/.test(f.asked) ? '' : '.'}${f.expected ? ` It must say ${quoted(f.expected)}` : ''}`)], WRONG_VALUE: (f) => [t(`${f.zone}: `, true), t(`the code reads ${f.read}. It must read ${f.expected}.`)], UNREADABLE: (f) => [t(`${f.zone}: `, true), t(`the code cannot be read. It must read ${f.expected}.`)], STYLE: (f) => [t(`${f.zone}: `, true), t(`${(f.looks || []).join(' ')} Print it as on the approved label.`)] };
  const made = await createIssue(who, issue.project.id, `Correct ${rec.proof.filename}: ${v.length} ${v.length === 1 ? 'error' : 'errors'} (${rec.issueKey})`, doc(p(t(`The proof ${rec.proof.filename} does not match the request in ${rec.issueKey}. Please correct these and send a new proof.${picture ? ' The numbers are on the attached picture.' : ''}`)), ul(v.map((f) => li(...(picture ? [t(`(${f.no}) `, true)] : []), ...say[f.type](f))))));
  if (picture) await attach(made.key, `${rec.proof.filename.replace(/\.\w+$/, '')}-marked.jpg`, Buffer.from(picture, 'base64'), 'image/jpeg', who).catch((e) => console.warn('picture', e?.message));
  await kvs.delete(`mark:${rec.issueKey}`).catch(() => null); await linkIssues(who, made.key, rec.issueKey); rec.correction = { key: made.key, proofId: rec.proof.id, at: now(), count: v.length, picture: !!picture }; log(rec, user, `Wrote the correction list ${made.key} with ${v.length} ${v.length === 1 ? 'item' : 'items'}`); return { rec: await save(rec), created: true };
}
on('sendBack', async ({ issueKey, picture }) => { const { issue, rec, user } = await current(issueKey); return (await sendBack(rec, issue, api.asUser(), user, isPicture(picture) ? picture : null)).rec; });

async function all(max = 300) {
  const out = []; let q = kvs.query().where('key', WhereConditions.beginsWith('proof:')).limit(100), cursor;
  do { const page = await (cursor ? q.cursor(cursor) : q).getMany(); out.push(...page.results.map((x) => x.value)); cursor = page.nextCursor; } while (cursor && out.length < max); return out;
}
/** Only list work items this person can open in Jira. */
async function visible(accountId) {
  const lost = [];
  const recs = (await all()).sort((a, b) => (a.analysedAt < b.analysedAt ? 1 : -1)), seen = await Promise.all(recs.slice(0, 60).map((x) => readIssueFor(x.issueKey, accountId).then(({ issue }) => ({ ...x, summary: issue.summary, status: issue.status, stale: !!newer(issue, x) })).catch((e) => { if (!['HTTP_403', 'HTTP_404'].includes(e?.code)) lost.push(e); return null; })));
  if (lost.length && !seen.some(Boolean)) throw lost[0];
  const list = seen.filter(Boolean).sort((a, b) => (a.analysedAt < b.analysedAt ? 1 : -1)); list.unread = lost.length + Math.max(0, recs.length - 60); return list; // a label that was not read is never “not blocked”
}
on('queue', async (_, ctx) => ({ records: (await visible(ctx.accountId)).map(({ regions, history, findings, declared, decisions, ...x }) => ({ ...x, waiting: x.release ? [] : [...new Set(findings.filter((f) => f.open && !(decisions?.[f.id] && canAccept(f))).map(closedBy))] })), projects: await projects(), user: await me(), confluence: confluenceConnected() }));

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const COLS = ['Zone', 'Approved text or value', 'Owner', 'Class', 'X %', 'Y %', 'Width %', 'Height %'], WIDE = [170, 330, 190, 90, 60, 60, 80, 80];
/** The label spec as a Confluence table that people can read and edit. An owner with an account becomes a mention. */
const specTable = (zones) => `<table data-table-width="1060" data-layout="center"><colgroup>${WIDE.map((w) => `<col style="width: ${w}px;" />`).join('')}</colgroup><tbody><tr>${COLS.map((c) => `<th><p>${c}</p></th>`).join('')}</tr>${zones.map((z) => `<tr>${[`<strong>${esc(z.name)}</strong>`, esc(z.value || ''), `${z.ownerAccountId ? `<ac:link><ri:user ri:account-id="${esc(z.ownerAccountId)}"/></ac:link> ` : ''}${esc(z.owner || '')}`, z.critical ? 'Critical' : 'Standard', z.x, z.y, z.w, z.h].map((c) => `<td><p>${c}</p></td>`).join('')}</tr>`).join('')}</tbody></table>`;
const INTRO = '<p>Every printed zone on this label, who owns it, and what it must say. Undeclared reads this table each time it compares a proof. Positions are in percent of the artwork, from the top left.</p>';
const adfTable = (zones) => { const cell = (type, s) => ({ type, attrs: {}, content: [s?.id ? p({ type: 'mention', attrs: { id: s.id } }, t(` ${s.name}`)) : String(s) ? p(t(String(s))) : p()] }); return { type: 'table', attrs: { isNumberColumnEnabled: false, layout: 'default' }, content: [{ type: 'tableRow', content: COLS.map((c) => cell('tableHeader', c)) }, ...zones.map((z) => ({ type: 'tableRow', content: [z.name, z.value, z.ownerAccountId ? { id: z.ownerAccountId, name: z.owner || 'Owner' } : z.owner, z.critical ? 'Critical' : 'Standard', z.x, z.y, z.w, z.h].map((c) => cell('tableCell', c ?? '')) }))] }; };
const OFF = 'Confluence is not connected to this app, so the label spec was written into the work item.';
async function writeSpec(title, zones, near, key) {
  if (confluenceConnected() === false) return { page: null, note: OFF };
  try { return { page: await createSpecPage(title, INTRO + specTable(zones), near, key), note: '' }; } catch (e) {
    if (wantsConsent(e)) throw e; console.warn('spec page', e?.message);
    return { page: null, note: confluenceConnected() ? 'You could not create a page in Confluence, so the label spec was written into the work item.' : OFF };
  }
}

on('saveSpec', async ({ issueKey, zones }) => {
  const issue = await readIssue(issueKey); if (!(await canEdit(issue.key))) throw new Problem('You need permission to edit this work item.', 'READ_ONLY');
  const names = new Set(), num = (n) => Math.round(Math.min(100, Math.max(0, +n || 0)) * 10) / 10;
  const list = (zones || []).slice(0, 80).map((z) => ({ name: String(z.name || '').trim().slice(0, 60), x: num(z.x), y: num(z.y), w: num(z.w), h: num(z.h), owner: String(z.owner || '').trim().slice(0, 80), ownerAccountId: /^[\w:-]{5,128}$/.test(z.ownerAccountId || '') ? z.ownerAccountId : null, critical: !!z.critical, value: String(z.value || '').trim().slice(0, 4000) }));
  if (!list.length) throw new Problem('Draw at least one zone.');
  for (const z of list) { const k = z.name.toLowerCase(); if (!z.name) throw new Problem('Every zone needs a name.'); if (z.name.includes(':')) throw new Problem(`Leave the colon out of “${z.name}”.`); if (names.has(k)) throw new Problem(`Two zones are called “${z.name}”.`); names.add(k); if (!z.w || !z.h) throw new Problem(`${z.name} has no size.`); }
  const spec = await readSpec(issue); let note = '';
  if (spec.source === 'confluence') await updateSpecPage(spec.pageId, spec.version, specTable(list));
  else {
    const made = await writeSpec(`Label spec: ${issue.summary}`.slice(0, 220), list, issue.project.name, issue.key); note = made.note;
    await editDescription(issue.key, (c) => { const keep = spec.source === 'jira' ? c.filter((n) => !(n.type === 'table' && readZones(tablesFromAdf({ type: 'doc', content: [n] })).found)) : c, has = keep.some((n) => n.type === 'heading' && /^label spec$/i.test((n.content || []).map((x) => x.text).join('').trim())); return [...keep, ...(has ? [] : [h('Label spec')]), made.page ? p(link(made.page.title, made.page.url)) : adfTable(list)]; });
  }
  return { note };
});
on('people', async ({ issueKey, q }) => ({ people: await people((await readIssue(issueKey)).key, String(q || '').slice(0, 60)) }));
/** Adds one bullet under “Declared changes” in the description, so the request stays where the team reads it. */
on('declare', async ({ issueKey, zone, text }) => {
  const issue = await readIssue(issueKey), z = String(zone || '').trim().slice(0, 60), s = String(text || '').trim().slice(0, 500); if (!z || s.length < 3) throw new Problem('Choose a zone and write what should change.');
  await editDescription(issue.key, (c) => { const out = structuredClone(c), k = out.findIndex((n) => n.type === 'heading' && /declared|changes/i.test((n.content || []).map((x) => x.text || '').join(''))), item = li(t(`${z}: ${s}`)); if (k < 0) return [...out, h('Declared changes'), ul([item])]; const l = out[k + 1]; if (l?.type === 'bulletList') l.content.push(item); else out.splice(k + 1, 0, ul([item])); return out; });
  return { ok: true };
});

on('sample', async ({ projectId, kind }) => {
  const s = SAMPLES[kind] || SAMPLES.carton, k = SAMPLES[kind] ? kind : 'carton', user = await me();
  const zones = s.zones.map(([name, x, y, w, hh, owner, cls, value]) => ({ name, x, y, w, h: hh, owner, critical: cls === 'Critical', value, ownerAccountId: s.owned.includes(name) ? user.accountId : null }));
  const { page, note } = await writeSpec(s.spec, zones, (await projects()).find((x) => x.id === projectId)?.name);
  const description = doc(p(t(s.intro)), h('Declared changes'), ul(s.declared.map(([z, x]) => li(t(`${z}: ${x}`)))), h('Label spec'), page ? p(link(page.title, page.url)) : adfTable(zones));
  const made = await createIssue(api.asUser(), projectId, s.summary, description);
  await attach(made.key, `${s.file}-approved.pdf`, Buffer.from(ART[`${k}-approved`], 'base64')); await attach(made.key, `${s.file}-proof-1.pdf`, Buffer.from(ART[`${k}-proof-1`], 'base64'));
  return { key: made.key, page, note };
});
on('sampleFix', async ({ issueKey }) => { const issue = await readIssue(issueKey), k = Object.keys(SAMPLES).find((x) => issue.images.some((a) => a.filename === `${SAMPLES[x].file}-proof-1.pdf`)); if (!k) throw new Problem('This only works on a sample label.'); await attach(issue.key, `${SAMPLES[k].file}-proof-2.pdf`, Buffer.from(ART[`${k}-proof-2`], 'base64')); return { ok: true }; });
export const handler = r.getDefinitions();

/** Workflow validator: the newest proof must be the released one. Fails closed. */
export async function gate({ issue }) {
  try {
    const rec = await load(issue.key); if (!rec) return { result: false, errorMessage: 'This label has no compared proof. Open the Undeclared panel first.' };
    const live = await readIssue(issue.key, api.asApp()), newest = newer(live, rec), spec = await readSpec(live, api.asApp());
    if (!spec.zones.length) return { result: false, errorMessage: `Undeclared could not read the label spec. ${spec.trouble}` };
    if (basisOf(live.declared, spec.zones) !== rec.basis) return { result: false, errorMessage: 'The request or the label spec was edited after this proof was compared. Open Undeclared on this work item to compare it again.' };
    if (newest) return { result: false, errorMessage: `A newer proof (${newest.filename}) has not been compared.` };
    return rec.release ? { result: true } : { result: false, errorMessage: rec.errors ? `Undeclared found ${rec.errors} error${rec.errors === 1 ? '' : 's'} on this label. ${wayOut(rec.findings, rec.decisions)}` : rec.open ? `Nobody has looked at ${rec.open} requested change${rec.open === 1 ? '' : 's'} on this label yet.` : 'This label has no errors, but nobody has released it yet.' };
  } catch (e) { console.error('gate', e?.message); return { result: false, errorMessage: 'Undeclared could not check this label. Try again.' }; }
}

/** The status Jira shows beside “Label proof check” before anyone opens it. Shows nothing on work items without a label. */
export async function badge(payload) {
  const say = (label, type) => ({ status: { type: 'lozenge', value: { label, type } } });
  try {
    const key = payload?.extension?.issue?.key, rec = key && (await load(key)); if (!rec) return {};
    const live = await readIssue(key, api.asApp()); if (newer(live, rec)) return say('New file', 'moved');
    const spec = await readSpec(live, api.asApp()); if (basisOf(live.declared, spec.zones) !== rec.basis) return say('Check again', 'moved');
    const state = stateOf(rec); return state === 'BLOCKED' ? say(`${rec.errors} error${rec.errors === 1 ? '' : 's'}`, 'removed') : state === 'REVIEW' ? say(`${rec.open} to look at`, 'moved') : state === 'RELEASED' ? say('Released', 'success') : say('Can be released', 'inprogress');
  } catch (e) { console.error('badge', e?.message); return {}; }
}

/** The account comes from the platform, never from the inputs a model fills in. */
const who = (q, ctx) => ctx?.principal?.accountId || q?.context?.accountId || null;
/** The sentence without the zone in front: the agent names the zone itself. */
const plainly = (f) => { const s = f.title.startsWith(f.zone) ? f.title.slice(f.zone.length).replace(/^[:\s]+/, '').replace(/^says /, 'the proof says ').replace(/^reads /, 'the bars read ').replace(/^(looks|changed|cannot)/, 'this part $1') : f.title; return s.charAt(0).toUpperCase() + s.slice(1); };
const brief = (x) => ({ workItem: x.issueKey, summary: x.summary, state: x.stale ? 'NEW PROOF NOT COMPARED' : stateOf(x), errors: x.errors, changesToLookAt: x.open - x.errors, proof: x.proof.filename });
const tool = (fn) => async (q, ctx) => { try { return await fn(q || {}, who(q, ctx)); } catch (e) { console.error('action', e?.code || '', e?.message); return { ok: false, error: e instanceof Problem ? e.message : 'The app could not do this. Try again.' }; } };
export const actionList = tool(async (q, account) => { const want = String(q.state || '').toUpperCase(), all = await visible(account), list = all.map(brief); const hit = want ? list.filter((x) => x.state === want) : list; return { ok: true, count: hit.length, proofs: hit.slice(0, 25), ...(all.unread ? { warning: `${all.unread} more label proofs could not be read, so this list is not complete.` } : {}) }; });
export const actionGet = tool(async (q, account) => {
  const { issue } = await readIssueFor(q.issueKey, account), rec = await load(issue.key);
  if (!rec) return { ok: true, workItem: issue.key, state: 'NOT COMPARED', note: 'Open the Undeclared panel on this work item to compare the proof.' };
  return { ok: true, ...brief({ ...rec, summary: issue.summary, stale: !!newer(issue, rec) }), approvedLabel: rec.approved.filename, spec: { title: rec.spec.title, version: rec.spec.version, url: rec.spec.url }, declaredChanges: rec.declared, differences: rec.findings.map((f) => ({ result: labelOf(f), requested: f.asked || 'nobody asked for a change here', zone: f.zone, critical: f.critical, owner: f.owner, whatIsWrong: plainly(f), specSays: f.expected, proofSays: f.printed || undefined, barcodeReads: f.read, canOnlyBeClosedBy: closedBy(f), status: rec.decisions[f.id] ? `accepted by ${rec.decisions[f.id].by}: ${rec.decisions[f.id].reason || 'looked at and confirmed'}` : 'open' })), correctionWorkItem: rec.correction?.key || null, released: rec.release };
});
export const actionSend = tool(async (q, account) => { const { issue, who: as } = await readIssueFor(q.issueKey, account, ['BROWSE_PROJECTS', 'CREATE_ISSUES']), rec = await load(issue.key); if (!rec) throw new Problem('Compare the proof first.'); const { rec: out, created } = await sendBack(rec, issue, as, { name: 'Label Proof Checker' }); return { ok: true, created, correctionWorkItem: out.correction.key, linkedTo: issue.key, corrections: out.correction.count, markedPictureAttached: !!out.correction.picture }; });

/** Once a week: tell Atlassian whose names are stored, then change or erase the names of people who changed or closed their account. */
export async function reportPeople() {
  const recs = await all(Infinity), changes = new Map(); for (const u of await privacy.reportPersonalData(accounts(recs))) { if (u.status === 'closed') changes.set(u.accountId, { closed: true }); else { const name = await nameOf(u.accountId).catch(() => null); if (name) changes.set(u.accountId, { name }); } }
  for (const { issueKey } of refresh(recs, changes, now())) { const rec = await load(issueKey); if (rec) { refresh([rec], changes, now()); await kvs.set(id(issueKey), rec); } } // read again: somebody may have worked on the label in the meantime
}
