// Compares the words printed on a label with the words the spec says it must carry.
/** Same letters, other code points: ligatures, curly quotes, long dashes and non-breaking spaces are not wording. */
export const plain = (s) => String(s || '').normalize('NFKC').replace(/[\u2018\u2019\u201b\u2032]/g, "'").replace(/[\u201c\u201d\u201e\u2033]/g, '"').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/[\u00ad\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim();
/** Files split words at kerning pairs, so spacing is not compared. Case and every other character are. */
export const sameWords = (a, b) => plain(a).replace(/ /g, '') === plain(b).replace(/ /g, '');

/** Word by word: [{want, got}] where the two differ. One side is empty when a word was dropped or added. */
export function wordDiff(want, got) {
  const a = plain(want).split(' ').filter(Boolean), b = plain(got).split(' ').filter(Boolean), n = a.length, m = b.length;
  const t = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out = []; let i = 0, j = 0, w = [], g = [];
  const cut = () => { if (w.length || g.length) out.push({ want: w.join(' '), got: g.join(' ') }); w = []; g = []; };
  while (i < n || j < m) { if (i < n && j < m && a[i] === b[j]) { cut(); i++; j++; } else if (j >= m || (i < n && t[i + 1][j] >= t[i][j + 1])) w.push(a[i++]); else g.push(b[j++]); }
  cut(); return out.filter((d) => !sameWords(d.want, d.got));
}

const short = (s) => (s.length > 60 ? `${s.slice(0, 57)}…` : s);
/** One sentence for the first difference. A short text is quoted whole, so “5 mg” is never shown as “5”. */
export function sayDiff(name, d, want = '', got = '') {
  let f = d[0]; if (!f) return `${name} does not match the spec.`;
  if (plain(want).length <= 24 && plain(got).length <= 24 && got && want) return `${name} says “${plain(got)}”. The spec says “${plain(want)}”.`;
  const tail = f.want && f.got ? (f.want.match(/[.,;:]$/) || [''])[0] : ''; if (tail && f.got.endsWith(tail)) f = { want: f.want.slice(0, -1), got: f.got.slice(0, -1) };
  const more = d.length > 1 ? ` ${d.length - 1} more.` : '';
  if (!f.got) return `${name}: “${short(f.want)}” is missing.${more}`;
  if (!f.want) return `${name}: “${short(f.got)}” should not be there.${more}`;
  return `${name} says “${short(f.got)}”. The spec says “${short(f.want)}”.${more}`;
}

const AMOUNT = /\d+(?:[.,]\d+)*\s?(?:mg|mcg|µg|μg|micrograms?|g|kg|ml|cl|l|iu|kcal|kj|°c|%|tablets?|capsules?)(?![a-z])/gi;
/** The last quoted text, code or amount in a request is what it asks for. What follows “instead of” is the old text. Returns it when the spec does not contain it. */
export function conflict(asked, value) {
  const said = plain(asked), s = said.replace(/\b(instead of|rather than|in place of|replacing|previously)\b.*$/i, ''), v = plain(value).toLowerCase().replace(/ /g, ''); if (!v) return '';
  const quoted = [...s.matchAll(/"([^"]{2,})"/g)].at(-1)?.[1], code = s.match(/\d[\d ]{11,16}\d/)?.[0], amount = [...s.matchAll(AMOUNT)].at(-1)?.[0], want = quoted || code || amount; if (!want) return '';
  const k = want.toLowerCase().replace(/ /g, '').replace(/[.,]$/, ''), at = v.indexOf(k);
  return at >= 0 && !(/^\d/.test(k) && /\d[.,]?$/.test(v.slice(0, at))) ? '' : want;
}
