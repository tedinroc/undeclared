// Alters the two sample labels in known ways, runs the app's own code on every altered file, and reports what it caught, missed and wrongly flagged.
// Usage: node scripts/benchmark.mjs   (writes docs/benchmark.md)
//        ONLY="printer|PNG against" node scripts/benchmark.mjs   (only the columns whose name matches, writes nothing)
import { createRequire } from 'node:module'; import { chromium } from 'playwright-core'; import { globSync, mkdirSync, writeFileSync } from 'node:fs'; import { homedir } from 'node:os';
import { SHEETS, face } from '../art/make.mjs'; import { SAMPLES } from '../src/sample.js';
const root = process.cwd(), C = SHEETS['carton-approved'], B = SHEETS['bar-approved'];
const cover = (x, y, w, h, c = '#fff') => (s) => s.replace(/<\/g>$/, `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/></g>`);
const swap = (a, b) => (s) => { if (!s.includes(a)) throw new Error('nothing to alter: ' + a); return s.replace(a, b); };
const inZone = (z, a, b) => (s) => { const i = s.indexOf(`data-zone="${z}"`), j = s.indexOf(a, i); if (i < 0 || j < 0) throw new Error(`nothing to alter: ${z} ${a}`); return s.slice(0, j) + b + s.slice(j + a.length); };
// label, what was changed, where, how
const CASES = [
  [C, 'Decimal point lost on one panel: 0.5 mg to 5 mg', 'Strength, side', inZone('Strength, side', '>0.5 mg<', '>5 mg<')],
  [C, 'Decimal point lost in 27 px text', 'Active substance', swap('contains 0.5 mg', 'contains 05 mg')],
  [C, 'mg to mcg on the front', 'Strength, front', inZone('Strength, front', '>0.5 mg<', '>0.5 mcg<')],
  [C, '“not” removed: Do chew', 'Dosage', swap('Do not chew', 'Do chew')],
  [C, 'ONCE to TWICE', 'Dosage', swap('ONCE', 'TWICE')],
  [C, '25 °C to 28 °C', 'Storage', swap('25 °C', '28 °C')],
  [C, '28 tablets to 23 tablets', 'Pack size, front', inZone('Pack size, front', '28 tablets', '23 tablets')],
  [C, 'One letter dropped in the substance name', 'Name, side', inZone('Name, side', 'tavorelline', 'tavoreline')],
  [C, 'Whole warning missing', 'Warnings', swap('Keep out of the sight and reach of children.', '')],
  [C, 'White box over the word “not”, text still in the file', 'Dosage', cover(1428, 264, 44, 30)],
  [C, 'Warning printed in white, text still in the file', 'Warnings', (s) => { const i = s.indexOf('data-zone="Warnings"'), j = s.indexOf('fill="#14213D"', i); return s.slice(0, j) + 'fill="#ffffff"' + s.slice(j + 14); }],
  [C, 'Warning in regular type instead of bold', 'Warnings', (s) => { const i = s.indexOf('data-zone="Warnings"'), j = s.indexOf('font-weight="700"', i); return s.slice(0, j) + 'font-weight="400"' + s.slice(j + 17); }],
  [C, 'Warning set 2 px smaller', 'Warnings', (s) => { const i = s.indexOf('data-zone="Warnings"'), j = s.indexOf('font-size="24"', i); return s.slice(0, j) + 'font-size="22"' + s.slice(j + 14); }],
  [C, 'Barcode of another product', 'Barcode', (s) => { const n = SHEETS['carton-proof-1'], cut = (q) => q.slice(q.indexOf('<g data-zone="Barcode"'), q.indexOf('<g data-zone="Lot and expiry"')); return s.replace(cut(s), cut(n)); }],
  [C, 'Digits under the bars do not match the bars', 'Barcode', swap('>500100<', '>500101<')],
  [C, 'Barcode damaged by a 30 px strip', 'Barcode', cover(1250, 690, 30, 190)],
  [C, 'Side panel in a slightly different green', 'Side panel', swap('<rect x="800" y="60" width="250" height="880" fill="#0B6E69"/>', '<rect x="800" y="60" width="250" height="880" fill="#0B7F69"/>')],
  [C, 'One ring of the artwork missing', 'Artwork', (s) => s.replace(/<circle[^>]*r="160"[^>]*>/, '')],
  [C, '4 px speck on an empty area', 'Empty area', cover(300, 760, 4, 4, '#333')],
  [C, 'Box for lot and expiry missing', 'Lot and expiry', (s) => s.replace(/<rect x="1572"[^>]*>/, '')],
  [B, 'Milk removed from the ingredients', 'Ingredients', swap('butter (<tspan font-weight="700">milk</tspan>)', 'butter')],
  [B, 'An allergen no longer in bold in the ingredients', 'Ingredients', swap('<tspan font-weight="700">milk</tspan>', 'milk')],
  [B, 'Salt 0.31 g to 3.1 g', 'Nutrition', swap('0.31 g', '3.1 g')],
  [B, 'Thousands comma to decimal point: 1,820 to 1.820', 'Nutrition', swap('1,820', '1.820')],
  [B, '40 g to 45 g', 'Net weight', swap('>40 g<', '>45 g<')],
  [B, 'Honey 18% to 13%', 'Ingredients', swap('honey (18%)', 'honey (13%)')],
];
const turn = (t) => (s) => `<g transform="${t}">${s}</g>`;
// What a printer sends: the label at 90% on a larger sheet, with bleed, crop marks, colour bars and a line about the job.
const SHEET = { w: 2100, h: 1500 }, marks = (s) => { const [x, y, w, h] = [240, 260, 1620, 900], l = (a, b, c, d) => `<path d="M${a} ${b}L${c} ${d}" stroke="#000" stroke-width="1"/>`; return `<rect width="2100" height="1500" fill="#fff"/><svg x="${x - 27}" y="${y - 27}" width="${w + 54}" height="${h + 54}" viewBox="-30 -30 1860 1060">${s}</svg>${[x, x + w].map((X) => l(X, y - 90, X, y - 36) + l(X, y + h + 36, X, y + h + 90)).join('')}${[y, y + h].map((Y) => l(x - 90, Y, x - 36, Y) + l(x + w + 36, Y, x + w + 90, Y)).join('')}${['#00AEEF', '#EC008C', '#FFF200', '#231F20', '#7F7F7F', '#C0392B'].map((c, k) => `<rect x="${700 + k * 60}" y="1330" width="50" height="50" fill="${c}"/>`).join('')}<text x="240" y="90" font-size="24">Job 48213-2 · Proof 3 · 14 March 2026 · 0.5 mg · Scale 90% · Operator R. Vance · Cyan Magenta Yellow Black</text>`; };
// column, file type, what happens to the proof, file type of the approved label
const FORMS = [['PDF', 'pdf', (s) => s], ['PDF, 1.3 px off register', 'pdf', turn('translate(1.3,-0.7)')], ['PDF, 0.2° rotated', 'pdf', turn('rotate(0.2 900 500)')], ['PDF, 0.3% larger', 'pdf', turn('translate(-2.7,-1.5) scale(1.003)')], ['PNG', 'png', (s) => s], ['JPG, quality 75', 'jpg', (s) => s],
  ['PDF with printer’s marks', 'pdf', marks, 'pdf', SHEET], ['PNG against the approved PDF', 'png', (s) => s, 'pdf'], ['JPG, quality 80, against the approved PDF', 'jpg80', (s) => s, 'pdf']].filter((f) => new RegExp(process.env.ONLY || '.').test(f[0]));

const b = await chromium.launch({ executablePath: globSync(homedir() + '/Library/Caches/ms-playwright/chromium_headless_shell-*/*/*headless*shell').at(-1) }), draw = await b.newPage();
const file = async (body, kind, { w, h } = { w: 1800, h: 1000 }) => { await draw.setViewportSize({ width: w, height: h }); await draw.setContent(`<style>${face}@page{size:${w}px ${h}px;margin:0}*{margin:0}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Inter">${body}</svg>`); await draw.evaluate(() => document.fonts.ready); return (kind === 'pdf' ? await draw.pdf({ width: `${w}px`, height: `${h}px`, printBackground: true, pageRanges: '1' }) : await draw.screenshot(kind === 'png' ? {} : { type: 'jpeg', quality: +kind.slice(3) || 75 })).toString('base64'); };
process.env.MOCK = '1'; process.chdir('static/ui'); const { createServer } = createRequire(process.cwd() + '/')('vite'), s = await createServer({ server: { port: +process.env.PORT || 5198 }, logLevel: 'error' }); await s.listen(); process.chdir(root);
const page = await b.newPage(); await page.goto(`http://localhost:${process.env.PORT || 5198}/?studio&kind=carton`); await page.waitForSelector('.list', { timeout: 60000 });
const run = (a, p, kinds, zones) => page.evaluate(async ([a, p, kinds, zones]) => {
  const api = await import('/src/api.ts'), sh = await import('/src/sheet.ts'), rec = await import('/@fs' + window.ROOT + '/src/reconcile.js'), U = (x) => Uint8Array.from(atob(x), (c) => c.charCodeAt(0));
  const open = async (x, k) => k === 'pdf' ? sh.pdfSheet(U(x)) : new Promise((ok) => { const i = new Image(); i.onload = () => ok({ el: i, w: i.naturalWidth, h: i.naturalHeight, words: null, pages: 1 }); i.src = `data:image/${k === 'png' ? 'png' : 'jpeg'};base64,${x}`; });
  try {
    const { m, texts } = await api.examine(await open(a, kinds[0]), await open(p, kinds[1]), zones);
    return { f: rec.reconcile({ regions: m.regions, zones, declared: [], codes: m.codes, texts }).filter((f) => f.open).map((f) => ({ zone: f.zone, type: f.type, title: f.title, x: f.box?.x, y: f.box?.y })), ms: Math.round(m.diff.ms) };
  } catch (e) { return { refused: e.message, f: [], ms: 0 }; }
}, [a, p, kinds, zones]);
await page.evaluate((r) => { window.ROOT = r; }, root);
// The approved label is the reference here, so the spec carries the words of the approved label.
const OLD = { Manufacturer: 'Marrowdale Laboratories Ltd 14 Quay Lane, Northmoor NM2 4XX, United Kingdom', Warnings: 'Keep out of the sight and reach of children.', Barcode: '9521234500100', Ingredients: 'Ingredients Wholegrain oats (54%), honey (18%), butter (milk), sunflower oil, brown sugar, sunflower seeds, salt.', 'Allergy advice': 'Allergy advice For allergens, see ingredients in bold.' };
const zonesOf = (k) => SAMPLES[k].zones.map(([name, x, y, w, h, owner, c, value]) => ({ name, x, y, w, h, owner, critical: c === 'Critical', value: k === 'bar' && name === 'Barcode' ? value : OLD[name] || value, ownerAccountId: null })), Z = { carton: zonesOf('carton'), bar: zonesOf('bar') };
const out = [], quiet = [], other = []; let slow = 0; const body = { carton: C, bar: B };
for (const [form, kind, bend, base = kind, size] of FORMS) {
  const ref = { carton: await file(C, base), bar: await file(B, base) }, test = async (k, s, z = k) => { const r = await run(ref[z], await file(bend(s), kind, size), [base, kind], Z[z]); slow = Math.max(slow, r.ms); return r; };
  for (const k of ['carton', 'bar']) { quiet.push({ form, k, ...(await test(k, body[k])) }); other.push({ form, k, ...(await test(k, body[k], k === 'bar' ? 'carton' : 'bar')) }); }
  for (const [body, what, where, alter] of CASES) { const k = body === C ? 'carton' : 'bar', r = await test(k, alter(body)), named = Z[k].some((z) => z.name === where), hit = r.f.filter((f) => (named ? f.zone === where : true)), extra = named ? r.f.filter((f) => f.zone !== where) : []; out.push({ form, what, where, ok: hit.length > 0, refused: r.refused, type: hit[0]?.type || '', extra: extra.map((f) => f.zone) }); }
  const o = out.filter((x) => x.form === form), mine = (l) => l.filter((q) => q.form === form); console.log(form, `caught ${o.filter((x) => x.ok).length}/${o.length}`, 'missed:', o.filter((x) => !x.ok).map((x) => x.what + (x.refused ? ` (refused: ${x.refused})` : '')), 'elsewhere:', o.filter((x) => x.extra.length).map((x) => [x.what, x.extra]), 'unaltered:', mine(quiet).map((q) => q.refused || (q.f.length ? q.f.map((f) => f.title) : 0)), 'the other label:', mine(other).map((q) => q.refused ? 'refused' : `${q.f.length} errors`));
}
await b.close(); await s.close();
if (process.env.ONLY) process.exit();
const mark = (x) => (x.ok ? 'caught' : x.refused ? '**refused**' : '**missed**') + (x.extra.length ? ` (also flagged ${x.extra.join(', ')})` : '');
mkdirSync('docs', { recursive: true });
writeFileSync('docs/benchmark.md', `# What the checker catches\n\nMade by \`scripts/benchmark.mjs\`, which runs the app's own comparison code. Each row alters one thing on a sample label that nobody asked to change. The approved label and the proof have the same file type, except in the last three columns, where the approved label is a PDF. The pictures are 1,800 pixels wide. The printer’s sheet carries the label at 90% with bleed, crop marks, colour bars and a line about the job. “Caught” means the app raises an error in the right place.\n\n| Altered | Where | ${FORMS.map((f) => f[0]).join(' | ')} |\n|---|---|${FORMS.map(() => '---|').join('')}\n${CASES.map(([, what, where]) => `| ${what} | ${where} | ${FORMS.map(([f]) => mark(out.find((x) => x.form === f && x.what === what))).join(' | ')} |`).join('\n')}\n| **Caught** | | ${FORMS.map(([f]) => { const o = out.filter((x) => x.form === f); return `**${o.filter((x) => x.ok).length} of ${o.length}**`; }).join(' | ')} |\n| Errors on the two unaltered labels | | ${FORMS.map(([f]) => quiet.filter((q) => q.form === f).reduce((n, q) => n + (q.refused ? NaN : q.f.length), 0)).join(' | ')} |\n| The proof of the other label | | ${FORMS.map(([f]) => { const q = other.filter((x) => x.form === f); return q.every((x) => x.refused) ? 'refused' : `${q.reduce((n, x) => n + x.f.length, 0)} errors`; }).join(' | ')} |\n\nSlowest comparison: ${slow} ms.\n`);
console.log('slowest ms', slow);
