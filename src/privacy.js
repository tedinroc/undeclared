/** Atlassian asks apps that keep names to report the accounts once a week, and to change or erase the name when the person did. */
const gone = 'Former user';
/** Every place in a stored label where a person is named: decisions, the release, each step of the history, and the owners of zones. */
function named(rec) {
  const own = (rec.findings || []).map((f) => ({ o: f, name: 'owner', id: 'ownerAccountId', at: rec.analysedAt })), by = [...Object.values(rec.decisions || {}), rec.release, ...(rec.history || [])].filter(Boolean).map((o) => ({ o, name: 'by', id: 'accountId', at: o.at }));
  return [...own, ...by].filter((x) => x.o[x.id]).map((x) => ({ ...x, at: rec.namesAt > x.at ? rec.namesAt : x.at }));
}
/** One line for each person, with the oldest moment at which the name was read. */
export function accounts(recs) {
  const out = new Map(); for (const r of recs) for (const { o, id, at } of named(r)) if (!out.has(o[id]) || at < out.get(o[id])) out.set(o[id], at);
  return [...out].map(([accountId, updatedAt]) => ({ accountId, updatedAt }));
}
/** Puts the new names in, and takes closed accounts out. Returns the labels that changed. */
export function refresh(recs, changes, at) {
  return recs.filter((r) => { let hit = false; for (const { o, name, id } of named(r)) { const c = changes.get(o[id]); if (!c) continue; hit = true; o[name] = c.closed ? gone : c.name; if (c.closed) delete o[id]; } if (hit) r.namesAt = at; return hit; });
}
