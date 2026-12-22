import api, { getAppContext, route } from '@forge/api';
import { declaredFromAdf, readZones, specPageIds, tablesFromAdf, tablesFromStorage } from './spec.js';

export class Problem extends Error { constructor(message, code = 'PROBLEM') { super(message); this.code = code; } }
/** Files that can be compared, and design files that can only be noticed. */
const SHEET = /^(application\/pdf|image\/(png|jpe?g|webp|svg))/i, SOURCE = /\.(ai|eps|psd|indd|tiff?)$/i;
const KEY = /^[A-Z][A-Z0-9_]+-\d+$/i;
export const cleanKey = (k) => { const s = String(k || '').trim().toUpperCase(); if (!KEY.test(s)) throw new Problem(`“${k}” is not a work item key.`, 'BAD_KEY'); return s; };
const J = async (res, what) => { if (!res.ok) { const t = await res.text().catch(() => ''); throw new Problem(`${what} (${res.status}). ${t.slice(0, 160)}`, `HTTP_${res.status}`); } return res.status === 204 ? null : res.json(); };
const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });

/** Confluence is optional and is not connected by default. Returns null when the platform does not say. */
export function confluenceConnected() {
  try { const c = getAppContext().installation?.contexts; return c?.length ? c.some((x) => x.resourceOwner === 'confluence' || /:confluence:/.test(String(x))) : null; } catch { return null; }
}
/** Only a connected Confluence can be fixed by a consent prompt. */
export const wantsConsent = (e) => /NEEDS_AUTHENTICATION/i.test(`${e?.name} ${e?.message}`) && confluenceConnected() === true;
export async function canEdit(key) {
  const r = await J(await api.asUser().requestJira(route`/rest/api/3/mypermissions?issueKey=${key}&permissions=EDIT_ISSUES`), 'Jira could not check your access');
  return !!r.permissions?.EDIT_ISSUES?.havePermission;
}

/** Reads the work item as the user, so Jira's own permissions decide what they can see. */
export async function readIssue(key, who = api.asUser()) {
  const i = await J(await who.requestJira(route`/rest/api/3/issue/${cleanKey(key)}?fields=summary,description,attachment,project,status`), `Jira could not open ${key}`);
  const art = (i.fields.attachment || []).filter((a) => SHEET.test(a.mimeType || '') || SOURCE.test(a.filename || '')).sort((a, b) => +a.id - +b.id).map((a) => ({ id: String(a.id), filename: a.filename, mimeType: a.mimeType, size: a.size, created: a.created }));
  const images = art.filter((a) => SHEET.test(a.mimeType || ''));
  return { id: i.id, key: i.key, summary: i.fields.summary, status: i.fields.status?.name || '', project: { id: i.fields.project.id, key: i.fields.project.key, name: i.fields.project.name }, description: i.fields.description, images, newest: art.at(-1) || null, declared: declaredFromAdf(i.fields.description) };
}

/**
 * External MCP clients cannot always run asUser calls in an app that spans Jira and Confluence.
 * In that case ask Jira, as the app, whether this account may see the work item. Never skip the check.
 */
export async function readIssueFor(key, accountId, need = ['BROWSE_PROJECTS']) {
  try { return { issue: await readIssue(key), who: api.asUser() }; } catch (e) {
    if (e.code === 'HTTP_404' || e.code === 'HTTP_403' || e.code === 'BAD_KEY' || !accountId) throw e;
    const issue = await readIssue(key, api.asApp()).catch(() => { throw e; });
    const p = await J(await api.asApp().requestJira(route`/rest/api/3/permissions/check`, json('POST', { accountId, projectPermissions: [{ permissions: need, issues: [+issue.id] }] })), 'Jira could not check your access');
    if (!need.every((n) => p.projectPermissions?.some((x) => x.permission === n && x.issues?.map(String).includes(String(issue.id))))) throw new Problem(`You do not have access to do this on ${key}.`, 'HTTP_403');
    return { issue, who: api.asApp() };
  }
}

/** The first linked page that has a zone table is the label spec. A table with an unreadable row is refused as a whole. */
export async function readSpec(issue, who = api.asUser()) {
  const ids = specPageIds(issue.description).slice(0, 6), off = confluenceConnected() === false, missed = [];
  if (ids.length && off) missed.push('Confluence is not connected to this app on this site.');
  else for (const pageId of ids) {
    try {
      const p = await J(await who.requestConfluence(route`/wiki/api/v2/pages/${pageId}?body-format=storage`), 'Confluence could not open the label spec'), t = readZones(tablesFromStorage(p.body?.storage?.value));
      const page = { source: 'confluence', pageId: String(pageId), title: p.title, version: p.version?.number || 1, url: `${p._links?.base || ''}${p._links?.webui || ''}` };
      if (t.found) return { ...page, zones: t.zones, trouble: t.trouble };
      missed.push(`The page “${p.title}” has no table with Zone, X, Y, Width and Height columns.`);
    } catch (e) { missed.push(e.code ? e.message : 'Confluence is not connected to this app on this site.'); if (wantsConsent(e)) throw e; }
  }
  const t = readZones(tablesFromAdf(issue.description)), trouble = t.trouble || missed[0] || '';
  if (t.found) return { source: 'jira', pageId: null, title: `${issue.key} description`, version: null, url: '', zones: t.zones, trouble };
  return { source: 'none', zones: [], trouble: trouble || 'The description does not link to a Confluence label spec.' };
}

export async function download(id) {
  const res = await api.asUser().requestJira(route`/rest/api/3/attachment/content/${id}`);
  if (!res.ok) throw new Problem(`Jira could not open the attachment (${res.status}).`);
  return { type: res.headers.get('content-type') || 'image/png', bytes: Buffer.from(await res.arrayBuffer()) };
}

/** One part of an attachment. Jira may ignore the range and send the whole file; then the part is cut out here. */
export async function downloadPart(id, from, size) {
  const res = await api.asUser().requestJira(route`/rest/api/3/attachment/content/${id}`, { headers: { Range: `bytes=${from}-${from + size - 1}` } });
  if (!res.ok) throw new Problem(`Jira could not open the attachment (${res.status}).`);
  const b = Buffer.from(await res.arrayBuffer()); return res.status === 206 ? b : b.subarray(from, from + size);
}

export async function attach(key, filename, bytes, type = 'application/pdf', who = api.asUser()) {
  const form = new FormData(); form.append('file', new Blob([new Uint8Array(bytes)], { type }), filename);
  const packed = new Response(form);
  return J(await who.requestJira(route`/rest/api/3/issue/${key}/attachments`, { method: 'POST', headers: { 'X-Atlassian-Token': 'no-check', Accept: 'application/json', 'Content-Type': packed.headers.get('content-type') }, body: Buffer.from(await packed.arrayBuffer()) }), 'Jira could not save the attachment');
}

export async function me() { const u = await J(await api.asUser().requestJira(route`/rest/api/3/myself`), 'Jira could not identify you'); return { accountId: u.accountId, name: u.displayName }; }
export async function nameOf(accountId) { return (await J(await api.asApp().requestJira(route`/rest/api/3/user?accountId=${accountId}`), 'Jira could not find that person')).displayName; }
export async function projects() { const r = await J(await api.asUser().requestJira(route`/rest/api/3/project/search?action=create&typeKey=software,business&maxResults=50&orderBy=name`), 'Jira could not list projects'); return r.values.map((p) => ({ id: p.id, key: p.key, name: p.name })); }

export async function createIssue(who, projectId, summary, description) {
  const t = await J(await who.requestJira(route`/rest/api/3/issue/createmeta/${projectId}/issuetypes?maxResults=100`), 'Jira could not list work types');
  const types = (t.issueTypes || t.values || []).filter((x) => !x.subtask && (x.hierarchyLevel ?? 0) === 0), type = types.find((x) => /^task$/i.test(x.name)) || types[0];
  if (!type) throw new Problem('You cannot create work items in this project.');
  return J(await who.requestJira(route`/rest/api/3/issue`, json('POST', { fields: { project: { id: projectId }, issuetype: { id: type.id }, summary: summary.slice(0, 250), description } })), 'Jira could not create the work item');
}
export async function linkIssues(who, from, to) { return who.requestJira(route`/rest/api/3/issueLink`, json('POST', { type: { name: 'Relates' }, inwardIssue: { key: from }, outwardIssue: { key: to } })).catch(() => null); }
export async function comment(key, doc) { return J(await api.asUser().requestJira(route`/rest/api/3/issue/${key}/comment`, json('POST', { body: doc, properties: [{ key: 'sd.public.comment', value: { internal: true } }] })), 'Jira could not add the comment'); }
export async function setProperty(key, value) { return api.asApp().requestJira(route`/rest/api/3/issue/${key}/properties/undeclared`, json('PUT', value)).catch(() => null); }

/** The page goes into the Confluence space that has the same name as the Jira space, or else into the first shared one. */
export async function createSpecPage(title, storage, near, key) {
  const s = await J(await api.asUser().requestConfluence(route`/wiki/api/v2/spaces?limit=250&status=current`), 'Confluence could not list spaces'), shared = s.results.filter((x) => x.type !== 'personal');
  const space = shared.find((x) => near && x.name.toLowerCase() === near.toLowerCase()) || shared[0] || s.results[0]; if (!space) throw new Problem('No Confluence space found.');
  const post = (name) => api.asUser().requestConfluence(route`/wiki/api/v2/pages`, json('POST', { spaceId: space.id, status: 'current', title: name, body: { representation: 'storage', value: storage } }));
  const stamp = `${title} (${new Date().toISOString().slice(0, 19).replace('T', ' ')})`, names = [title, ...(key ? [`${title} (${key})`] : [2, 3, 4, 5].map((n) => `${title} (${n})`)), stamp]; // titles are unique in a space
  let res; for (const name of names) { res = await post(name); if (res.status !== 400) break; }
  const p = await J(res, 'Confluence could not create the label spec');
  return { id: p.id, title: p.title, url: `${p._links?.base || ''}${p._links?.webui || ''}` };
}

/** Replaces only the zone table on the page. Everything else a team wrote there stays. */
export async function updateSpecPage(pageId, version, table) {
  const p = await J(await api.asUser().requestConfluence(route`/wiki/api/v2/pages/${pageId}?body-format=storage`), 'Confluence could not open the label spec');
  if (p.version?.number !== version) throw new Problem('Someone edited the label spec in the meantime. Open the zones again.', 'STALE');
  const old = p.body?.storage?.value || ''; let done = false;
  const value = old.replace(/<table[\s\S]*?<\/table>/g, (t) => { if (done || !readZones(tablesFromStorage(t)).found) return t; done = true; return table; });
  await J(await api.asUser().requestConfluence(route`/wiki/api/v2/pages/${pageId}`, json('PUT', { id: String(pageId), status: 'current', title: p.title, body: { representation: 'storage', value: done ? value : old + table }, version: { number: version + 1, message: 'Zones edited in Undeclared' } })), 'Confluence could not save the label spec');
}
export async function editDescription(key, change) {
  const i = await J(await api.asUser().requestJira(route`/rest/api/3/issue/${key}?fields=description`), 'Jira could not open the description');
  const d = i.fields.description || { type: 'doc', version: 1, content: [] };
  await J(await api.asUser().requestJira(route`/rest/api/3/issue/${key}`, json('PUT', { fields: { description: { ...d, content: change(d.content || []) } } })), 'Jira could not save the description');
}
export async function people(key, query) {
  const r = await J(await api.asUser().requestJira(route`/rest/api/3/user/assignable/search?issueKey=${key}&query=${query}&maxResults=8`), 'Jira could not search people');
  return r.filter((u) => u.accountType === 'atlassian').map((u) => ({ accountId: u.accountId, name: u.displayName }));
}
