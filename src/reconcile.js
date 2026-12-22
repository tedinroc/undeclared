// Three-way check: what was asked for, what the spec allows, and what the proof really shows.
import { conflict, plain, sameWords, sayDiff, wordDiff } from './words.js';
export const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** A 12-digit UPC is a 13-digit code with a 0 in front. All codes are compared with 13 digits. */
const full = (d) => (d.length === 12 ? '0' + d : d);
export const gtinOf = (s) => { const d = (String(s || '').match(/\d[\d ]{10,16}\d/) || [''])[0].replace(/\D/g, ''); return (d.length === 13 || d.length === 12) && String(s).replace(/[\d\s]/g, '').length < 12 ? full(d) : ''; };

/** Zone with the largest overlap. Zone and region are both in percent of the sheet. */
export function zoneFor(region, zones) {
  let best = null, area = 0;
  for (const z of zones) {
    const w = Math.min(region.x + region.w, z.x + z.w) - Math.max(region.x, z.x), h = Math.min(region.y + region.h, z.y + z.h) - Math.max(region.y, z.y);
    if (w > 0 && h > 0 && w * h > area) { area = w * h; best = z; }
  }
  return best;
}
/** “Strength” means every strength zone on the label: “Strength, front” and “Strength, side”. */
export function matchZones(name, zones) {
  const n = norm(name); if (!n) return []; const same = zones.filter((z) => norm(z.name) === n); if (same.length) return same;
  const wide = zones.filter((z) => norm(z.name).startsWith(`${n} `)); return wide.length ? wide : zones.filter((z) => n.startsWith(`${norm(z.name)} `)).slice(0, 1);
}

/** Errors stop the print. The other two stay open until a person has looked at them: matching words say nothing about how they are printed. */
export const ERRORS = ['UNDECLARED', 'WRONG_TEXT', 'WRONG_VALUE', 'UNREADABLE', 'HIDDEN', 'MISSING', 'STYLE', 'CONFLICT', 'LATE', 'NO_ZONE'];
export const isError = (f) => ERRORS.includes(f.type);
/** Only these can be closed by a person's decision. A wrong word, a wrong barcode or a missing change needs a new proof. */
export const canAccept = (f) => ['UNDECLARED', 'STYLE', 'LATE', 'DECLARED', 'VERIFIED'].includes(f.type);
export const needsReason = (f) => ['UNDECLARED', 'STYLE', 'LATE'].includes(f.type);
const LABEL = { UNDECLARED: 'Not requested', WRONG_TEXT: 'Wrong words', WRONG_VALUE: 'Wrong code', UNREADABLE: 'Unreadable', HIDDEN: 'Hidden', MISSING: 'Not done', STYLE: 'Looks wrong', CONFLICT: 'Conflict', LATE: 'Late request', NO_ZONE: 'Zone problem', DECLARED: 'Read it', VERIFIED: 'Look at it' };
/** The words the screens and the Rovo agent use for a finding. */
export const labelOf = (f) => (f.nobody ? 'Not requested' : LABEL[f.type]);
/** Who or what can close it. */
export const closedBy = (f) => (f.type === 'CONFLICT' ? 'Request or spec' : f.type === 'NO_ZONE' ? 'Zones' : canAccept(f) ? f.owner || 'A person' : 'Corrected proof');
/** What a label with open errors needs, as one sentence. The owner is named only when a decision is really enough. */
export function wayOut(findings, decisions = {}) {
  const left = findings.filter((f) => f.open && isError(f) && !(decisions[f.id] && canAccept(f))), words = left.some((f) => ['CONFLICT', 'NO_ZONE'].includes(f.type)), proof = left.some((f) => !canAccept(f) && !['CONFLICT', 'NO_ZONE'].includes(f.type));
  return [proof ? 'It needs a corrected proof.' : words ? '' : 'It needs a corrected proof or a decision by the owner.', words && 'The request or the label spec needs a correction.'].filter(Boolean).join(' ');
}

/**
 * regions: [{id,x,y,w,h,kind}] in percent. zones: from the label spec. declared: [{zone,text}] from the work item.
 * codes: {zone: decoded 13 digits or null}. texts: {zone: {approved, proof, hidden, beyond}} when the files carry text.
 * looks: {zone: [sentence]} for requested zones that are not printed like the approved label.
 * first: the request as it stood when this proof was first compared.
 */
export function reconcile({ regions, zones, declared, codes = {}, texts = {}, looks = {}, first = null }) {
  const out = [], byZone = new Map(), loose = [];
  for (const r of regions) { const z = zoneFor(r, zones); if (!z) loose.push(r); else byZone.set(z.name, [...(byZone.get(z.name) || []), r]); }
  const unknown = [];
  const spread = (list, miss) => { const m = new Map(); for (const d of list) { const zs = matchZones(d.zone, zones); if (!zs.length) miss?.push(d); for (const z of zs) m.set(z.name, m.has(z.name) ? { ...d, text: `${m.get(z.name).text}; ${d.text}` } : d); } return m; };
  const asked = spread(declared, unknown), was = spread(first || declared);

  for (const z of zones) {
    const hits = byZone.get(z.name) || [], ask = asked.get(z.name), want = gtinOf(z.value), got = codes[z.name] ?? null, t = texts[z.name], nobody = hits.length > 0 && !ask;
    const short = (d) => (want[0] === '0' && plain(z.value).replace(/\D/g, '').length === 12 && d[0] === '0' ? d.slice(1) : d); // shown the way the spec writes it
    const base = { zone: z.name, owner: z.owner, ownerAccountId: z.ownerAccountId || null, critical: !!z.critical, expected: want ? short(want) : z.value || '', asked: ask?.text || '', box: hits.length ? hull(hits) : { x: z.x, y: z.y, w: z.w, h: z.h }, area: { x: z.x, y: z.y, w: z.w, h: z.h }, regions: hits.map((h) => h.id), kind: hits.length === 1 ? hits[0].kind : 'altered', printed: t?.proof || '', nobody };
    const add = (k, type, title, more = {}) => out.push({ ...base, id: `${k}:${z.name}`, type, open: true, title, ...more });

    const clash = ask && conflict(ask.text, z.value);
    if (clash) add('C', 'CONFLICT', `${z.name}: the request says “${clash}”. The spec does not.`);
    if (ask && plain(was.get(z.name)?.text) !== plain(ask.text)) add('L', 'LATE', `${z.name}: the request was changed after this proof was compared.`);
    const odd = ask && hits.length ? looks[z.name] || [] : [];
    if (odd.length) add('S', 'STYLE', `${z.name}: ${odd[0]}${odd.length > 1 ? ` ${odd.length - 1} more.` : ''}`, { looks: odd });

    if (want) {
      const printed = full(plain(t?.proof).replace(/\D/g, ''));
      if (!got) add('W', 'UNREADABLE', `${z.name} cannot be read.`, { read: '' });
      else if (got !== want) add('W', 'WRONG_VALUE', `${z.name} reads ${short(got)}. The spec says ${short(want)}.`, { read: short(got) });
      else if (printed && printed !== got) add('W', 'WRONG_VALUE', `${z.name}: the bars read ${short(got)}, but the digits below say ${short(printed)}.`, { read: short(got) });
      else if (nobody) add('U', 'UNDECLARED', `${z.name} looks different. Nobody asked for this change.`, { read: short(got) });
      else if (hits.length && !odd.length) add('D', 'VERIFIED', `${z.name}: reads ${short(got)}, as in the spec.`, { read: short(got) });
      else if (ask && !hits.length) add('M', 'MISSING', `${z.name}: the requested change is not on the proof.`);
      continue;
    }
    // Words are compared only where both the spec and the file have them.
    const check = !!(z.value && t && (plain(t.proof) || plain(t.approved))), match = check && sameWords(z.value, t.proof), diff = check && !match ? wordDiff(z.value, t.proof) : [];
    if (check && t.hidden) add('H', 'HIDDEN', `${z.name}: “${t.hidden}” is in the file but cannot be seen in print.`);
    else if (check && !match) {
      if (ask && t.beyond) add('B', 'NO_ZONE', `${z.name}: “${t.beyond}” is printed just outside this zone. Make the zone larger.`);
      else if (ask && sameWords(t.approved, t.proof)) add('M', 'MISSING', `${z.name}: the requested change is not on the proof.`, { diff });
      else add('T', 'WRONG_TEXT', sayDiff(z.name, diff, z.value, t.proof) + (hits.length || ask ? '' : ' The approved label says the same, so check the spec too.'), { diff });
    } else if (nobody) add('U', 'UNDECLARED', check ? `${z.name} looks different. The words are right, but nobody asked for this change.` : `${z.name} changed. Nobody asked for it.`);
    else if (!hits.length && ask) { if (!match || sameWords(t.approved, t.proof)) add('M', 'MISSING', `${z.name}: the requested change is not on the proof.`); }
    else if (hits.length && ask) { if (match) { if (!odd.length) add('D', 'VERIFIED', `${z.name}: matches the spec.`); } else add('D', 'DECLARED', `${z.name} changed, and a change was requested here. Read every word.`); }
  }
  for (const r of loose) out.push({ id: `X:${Math.round(r.x)}:${Math.round(r.y)}`, type: 'UNDECLARED', open: true, nobody: true, zone: 'Outside every zone', owner: '', ownerAccountId: null, critical: false, expected: '', asked: '', box: hull([r]), regions: [r.id], kind: r.kind, title: 'Something changed outside every zone in the spec.' });
  for (const d of unknown) out.push({ id: `Z:${norm(d.zone)}`, type: 'NO_ZONE', open: true, nobody: false, zone: d.zone, owner: '', ownerAccountId: null, critical: false, expected: '', asked: d.text, box: null, regions: [], kind: 'altered', title: `The spec has no zone called “${d.zone}”.` });
  // Errors first, and among them what nobody asked for.
  const rank = (f) => (isError(f) ? ERRORS.indexOf(f.type) : 20 + (f.type === 'VERIFIED' ? 1 : 0));
  return out.sort((a, b) => Number(isError(b)) - Number(isError(a)) || Number(!!b.nobody) - Number(!!a.nobody) || Number(b.critical) - Number(a.critical) || rank(a) - rank(b));
}

export function verdict(findings, decisions = {}) {
  const open = findings.filter((f) => f.open && !(decisions[f.id] && canAccept(f))), errors = open.filter(isError).length;
  return { state: errors ? 'BLOCKED' : open.length ? 'REVIEW' : 'CLEAR', open: open.length, errors };
}

function hull(rs) {
  const x = Math.min(...rs.map((r) => r.x)), y = Math.min(...rs.map((r) => r.y));
  return { x, y, w: Math.max(...rs.map((r) => r.x + r.w)) - x, h: Math.max(...rs.map((r) => r.y + r.h)) - y };
}
