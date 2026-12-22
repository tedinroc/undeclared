// Reads the label spec (a table) and the declared changes from Confluence storage format or a Jira description (ADF).
import { norm } from './reconcile.js';
import { ENTITIES } from './entities.js';
const unhtml = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&(\w+);/g, (m, n) => ENTITIES[n] ?? m).replace(/\s+/g, ' ').trim();

/** Merged cells count for every row and column they cover, so “Owner” merged over three rows is the owner of all three. */
function grid(rows) {
  const out = []; let hold = [];
  for (const r of rows) {
    const line = [], next = []; let c = 0;
    const carry = () => { while (hold[c]) { line[c] = hold[c].cell; if (hold[c].left > 1) next[c] = { cell: hold[c].cell, left: hold[c].left - 1 }; c++; } };
    for (const { cols = 1, rows: down = 1, ...cell } of r) { carry(); for (let k = 0; k < Math.min(cols, 30); k++, c++) { line[c] = cell; if (down > 1) next[c] = { cell, left: down - 1 }; } }
    carry(); out.push(line); hold = next;
  }
  return out;
}
const span = (attrs, name) => +((attrs || '').match(new RegExp(`${name}="(\\d+)"`)) || [0, 1])[1] || 1;
export function tablesFromStorage(xhtml) {
  return [...String(xhtml || '').matchAll(/<table[\s\S]*?<\/table>/g)].map((t) => grid([...t[0].matchAll(/<tr[\s\S]*?<\/tr>/g)].map((r) => [...r[0].matchAll(/<t[hd]\b([^>]*?)(?:\/>|>([\s\S]*?)<\/t[hd]>)/g)].map((c) => ({ text: unhtml(c[2] || ''), accountId: ((c[2] || '').match(/ri:account-id="([^"]+)"/) || [])[1] || null, cols: span(c[1], 'colspan'), rows: span(c[1], 'rowspan') })))));
}

export function adfText(n) {
  if (!n) return '';
  if (n.type === 'text') return n.text || '';
  if (n.type === 'hardBreak') return '\n';
  if (n.type === 'mention') return n.attrs?.text || '';
  if (n.type === 'inlineCard' || n.type === 'blockCard') return n.attrs?.url || '';
  return (n.content || []).map(adfText).join('');
}
const walk = (n, f) => { if (!n) return; f(n); (n.content || []).forEach((c) => walk(c, f)); };

export function tablesFromAdf(doc) {
  const out = [];
  walk(doc, (n) => { if (n.type === 'table') out.push(grid((n.content || []).map((r) => (r.content || []).map((c) => { let accountId = null, text = adfText(c), who = ''; walk(c, (m) => { if (m.type === 'mention') { accountId = m.attrs?.id || accountId; who = m.attrs?.text || who; text = text.replace(who, ''); } }); return { text: text.trim() || who.replace(/^@/, ''), accountId, cols: c.attrs?.colspan || 1, rows: c.attrs?.rowspan || 1 }; })))); });
  return out;
}

/**
 * A spec table has a Zone column and X, Y, Width, Height in percent of the sheet. Column order is free.
 * A row that cannot be read is never skipped in silence, because then one part of the label would not be checked.
 */
export function readZones(tables) {
  for (const t of tables) for (let k = 0; k < Math.min(3, t.length); k++) {
    const head = t[k].map((c) => norm(c?.text)), col = (...names) => { for (const n of names) { const i = head.findIndex((h) => h === n || h.startsWith(n + ' ')); if (i >= 0) return i; } return -1; };
    const exact = (n) => head.indexOf(n), c = { zone: col('zone'), x: col('x', 'left'), y: col('y', 'top'), w: col('width', 'w'), h: col('height', 'h'), owner: col('owner'), cls: col('class', 'risk', 'critical'), value: col('approved text', 'approved value', 'approved copy', 'label copy', 'label text', 'text', 'value', 'wording', 'copy', 'must say', 'it must say') };
    if (c.value < 0) c.value = exact('approved'); // but never “Approved by”
    if ([c.zone, c.x, c.y, c.w, c.h].some((i) => i < 0)) continue;
    const num = (r, i) => parseFloat(String(r[i]?.text || '').replace(',', '.')), rows = t.slice(k + 1).filter((r) => r.some((q) => q?.text));
    const all = rows.map((r) => ({ name: r[c.zone]?.text || '', x: num(r, c.x), y: num(r, c.y), w: num(r, c.w), h: num(r, c.h), owner: r[c.owner]?.text || '', ownerAccountId: r[c.owner]?.accountId || null, critical: /crit|high|yes/i.test(r[c.cls]?.text || ''), value: r[c.value]?.text || '' }));
    const bad = all.find((z) => !z.name || ![z.x, z.y, z.w, z.h].every(Number.isFinite) || z.w <= 0 || z.h <= 0), seen = new Set(), twice = all.find((z) => seen.size === seen.add(norm(z.name)).size);
    const trouble = c.value < 0 ? 'The zone table has no column for the approved text.' : bad ? (bad.name ? `The row “${bad.name}” in the zone table has no position or size.` : 'One row in the zone table has no zone name.') : twice ? `Two rows in the zone table are called “${twice.name}”.` : '';
    return { found: true, zones: trouble ? [] : all, trouble };
  }
  return { found: false, zones: [], trouble: '' };
}
export const zonesFromTables = (tables) => readZones(tables).zones;

/** List items under a heading that contains “declared” or “changes”: "Zone: what should change". */
export function declaredFromAdf(doc) {
  const out = []; let on = false;
  for (const n of doc?.content || []) {
    if (n.type === 'heading') { on = /declared|changes/i.test(adfText(n)); continue; }
    if (!on || !['bulletList', 'orderedList', 'taskList'].includes(n.type)) continue;
    for (const li of n.content || []) { const m = adfText(li).trim().match(/^([^:]{2,60}):\s*([\s\S]+)$/); if (m) out.push({ zone: m[1].trim(), text: m[2].trim() }); }
  }
  return out;
}

/** Every Confluence page the description links to. A link under “Label spec” comes first, because a request often links a brief too. */
export function specPageIds(doc) {
  const first = [], rest = []; let on = false;
  for (const n of doc?.content || []) {
    if (n.type === 'heading') on = /label spec/i.test(adfText(n));
    walk(n, (q) => { const u = q.attrs?.url || (q.marks || []).find((m) => m.type === 'link')?.attrs?.href, m = String(u || '').match(/\/wiki\/spaces\/[^/]+\/pages\/(\d+)|\/wiki\/pages\/viewpage\.action\?pageId=(\d+)/); if (m) (on ? first : rest).push(m[1] || m[2]); });
  }
  return [...new Set([...first, ...rest])];
}
