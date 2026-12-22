// Takes the corrected proofs with the real requests, damages the look of what was requested, and reports what looksByZone() says.
// Usage: node scripts/looks-check.mjs   (writes docs/requested-zones.md; DEBUG=1 prints every sentence, PORT sets the Vite port,
// ONLY=PDF;PNG limits the forms, ALL=1 also damages the shifted, turned and larger PDFs; both leave the document alone)
import { createRequire } from 'node:module'; import { chromium } from 'playwright-core'; import { globSync, mkdirSync, writeFileSync } from 'node:fs'; import { homedir, tmpdir } from 'node:os'; import { join } from 'node:path';
import { SHEETS, face } from '../art/make.mjs'; import { SAMPLES } from '../src/sample.js';
const root = process.cwd(), port = +(process.env.PORT || 5196), C = SHEETS['carton-proof-2'], B = SHEETS['bar-proof-2'];
const cover = (x, y, w, h, c) => (s) => s.replace(/<\/g>$/, `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/></g>`);
/** Alters the line of text that contains the words: a replacement of one attribute or of the whole line. */
const line = (words, a, b) => (s) => { const j = s.indexOf(words), i = s.lastIndexOf('<text', j), e = s.indexOf('</text>', j) + 7, t = s.slice(i, e); if (j < 0 || !t.includes(a)) throw new Error(`nothing to alter: ${words} ${a}`); return s.slice(0, i) + t.replace(a, b) + s.slice(e); };
const zone = (name, f) => (s) => { const i = s.indexOf(`<g data-zone="${name}"`), j = s.indexOf('<g data-zone=', i + 5); return s.slice(0, i) + f(s.slice(i, j)) + s.slice(j); };
const rects = (f) => zone('Barcode', (t) => t.replace(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"\/>/g, (_, ...q) => { const [x, y, w, h] = f(...q.slice(0, 4).map(Number)); return `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`; }));
const KEEP = 'Keep out of the sight', READ = 'Read the package leaflet', ADDR = '7 Harbour Row', FIRM = 'Marrowdale Laboratories (Ireland)', SEE = 'For allergens', INK = 'fill="#14213D"', px = (n) => `font-size="${n}"`;
const CASES = [
  [C, 'Existing warning in smaller type, 24 px to 22 px', 'Warnings', line(KEEP, px(24), px(22))],
  [C, 'Existing warning in smaller type, 24 px to 16 px', 'Warnings', line(KEEP, px(24), px(16))],
  [C, 'Existing warning in smaller type, 24 px to 9 px', 'Warnings', line(KEEP, px(24), px(9))],
  [B, 'Allergy line 24 px to 9 px and pale grey', 'Allergy advice', (s) => line(SEE, INK, 'fill="#B4BAC4"')(line(SEE, px(24), px(9))(s))],
  [B, 'Allergy line in pale grey', 'Allergy advice', line(SEE, INK, 'fill="#A9B0BC"')],
  [C, 'Existing warning in red', 'Warnings', line(KEEP, INK, 'fill="#C62828"')],
  [C, 'Existing warning no longer in bold', 'Warnings', line(KEEP, 'font-weight="700"', 'font-weight="400"')],
  [B, 'One allergen no longer in bold', 'Ingredients', (s) => s.replace('<tspan font-weight="700">milk</tspan>', 'milk')],
  [B, 'Allergy line in bold that should be regular', 'Allergy advice', line(SEE, 'font-weight="400"', 'font-weight="700"')],
  [C, 'Red block beside the address', 'Manufacturer', cover(1560, 566, 90, 44, '#D32F2F')],
  [C, 'Red block over part of the address', 'Manufacturer', cover(1200, 590, 90, 30, '#D32F2F')],
  [C, 'Thin line through the existing warning', 'Warnings', cover(1096, 453, 540, 2, '#14213D')],
  [B, 'Thin line through the new allergy sentence', 'Allergy advice', cover(1290, 405, 280, 2, '#14213D')],
  [C, 'Stray 14 px square in the empty part of the zone', 'Warnings', cover(1580, 484, 14, 14, '#14213D')],
  [C, 'Stray 14 px square on the new line of text', 'Warnings', cover(1300, 484, 14, 14, '#14213D')],
  [C, 'New address line in another size, 22 px to 16 px', 'Manufacturer', line(ADDR, px(22), px(16))],
  [C, 'Company line in another size, 22 px to 27 px', 'Manufacturer', line(FIRM, px(22), px(27))],
  [C, 'Bars cut from 158 px to 60 px', 'Barcode', rects((x, y, w, h) => [x, y + 98, w, h - 98])],
  [C, 'Bars cut from 158 px to 130 px', 'Barcode', rects((x, y, w, h) => [x, y, w, h - 28])],
  [C, 'Bars 15% narrower', 'Barcode', rects((x, y, w, h) => [1130 + (x - 1130) * 0.85, y, w * 0.85, h])],
  [C, 'Digits under the bars removed', 'Barcode', zone('Barcode', (t) => t.replace(/<text.*?<\/text>/g, ''))],
  [C, 'Red block beside the bars', 'Barcode', cover(1100, 720, 18, 60, '#D32F2F')],
  [C, 'New warning printed tiny, 24 px to 9 px', 'Warnings', line(READ, px(24), px(9))],
  [C, 'New warning printed in white', 'Warnings', line(READ, INK, 'fill="#ffffff"')],
  [C, 'New warning in a very pale grey', 'Warnings', line(READ, INK, 'fill="#DDE1E7"')],
];
// Changes that are right: another wording, more lines, other line breaks. The app must stay silent.
const CA = SHEETS['carton-approved'], BA = SHEETS['bar-approved'], text = (x, y, s, z, w = 400, c = '#14213D') => `<text x="${x}" y="${y}" font-size="${z}" font-weight="${w}" fill="${c}">${s}</text>`, put = (name, s) => zone(name, (t) => t.slice(0, t.indexOf('>') + 1) + s + '</g>'), bold = (s) => `<tspan font-weight="700">${s}</tspan>`;
const RIGHT = [
  [CA, '28 tablets to 56 tablets, over the artwork', 'Pack size, front', zone('Pack size, front', (t) => t.replace('28 tablets', '56 tablets'))],
  [CA, '0.5 mg to 0.7 mg on both panels', 'Strength', (s) => s.replaceAll('>0.5 mg<', '>0.7 mg<')],
  [CA, 'New name in white on the green panel', 'Name, side', zone('Name, side', (t) => t.replace('Tavorelle', 'Tavorix').replace('tavorelline', 'tavorine'))],
  [CA, '25 °C to 30 °C', 'Storage', zone('Storage', (t) => t.replace('25 °C', '30 °C'))],
  [CA, 'Regular sentence replaced by a bold one that shares two words', 'Storage', zone('Storage', (t) => t.replace('font-weight="400"', 'font-weight="700"').replace('Do not store above 25 °C.', 'Do not put in the fridge.'))],
  [CA, 'Dosage in three lines, moved up', 'Dosage', put('Dosage', text(1096, 243, 'Take ONE tablet ONCE a day.', 27, 700) + text(1096, 270, 'Swallow whole with water.', 24) + text(1096, 297, 'Do not chew.', 24))],
  [CA, 'New sentence before the old warning', 'Warnings', put('Warnings', text(1096, 462, 'Read the package leaflet before use.', 24) + text(1096, 498, 'Keep out of the sight and reach of children.', 24, 700))],
  [CA, 'Address in other words and line breaks', 'Manufacturer', put('Manufacturer', text(1096, 578, `${bold('Marrowdale Laboratories Ltd')}, 14 Quay Lane,`, 22) + text(1096, 606, 'Northmoor NM2 4XX, United Kingdom', 22))],
  [CA, 'LOT to BATCH in the box', 'Lot and expiry', zone('Lot and expiry', (t) => t.replace('LOT', 'BATCH'))],
  [BA, 'Ingredients in three lines with a new allergen', 'Ingredients', put('Ingredients', text(866, 134, 'Ingredients', 28, 700) + text(866, 162, `Wholegrain ${bold('oats')} (51%), honey (18%),`, 24) + text(866, 190, `butter (${bold('milk')}), sunflower oil, ${bold('almonds')},`, 24) + text(866, 218, 'brown sugar, sunflower seeds, salt.', 24))],
  [BA, 'Two values in the nutrition table', 'Nutrition', zone('Nutrition', (t) => t.replace('17 g', '16.5 g').replace('8.4 g', '9.1 g'))],
  [BA, '40 g to 45 g on the round seal', 'Net weight', zone('Net weight', (t) => t.replace('40 g', '45 g'))],
  [BA, 'New slogan on the dark band', 'Name, front', zone('Name, front', (t) => t.replace('Baked with wholegrain oats', 'Now with more honey'))],
];
const turn = (t) => (s) => `<g transform="${t}">${s}</g>`;
const FORMS = [['PDF', 'pdf', (s) => s, true], ['PNG', 'png', (s) => s, true], ['JPG, quality 75', 'jpg', (s) => s, true], ['PDF, 1.3 px off register', 'pdf', turn('translate(1.3,-0.7)')], ['PDF, 0.2° rotated', 'pdf', turn('rotate(0.2 900 500)')], ['PDF, 0.3% larger', 'pdf', turn('translate(-2.7,-1.5) scale(1.003)')], ...(process.env.ALL ? [['PDF, 0.6° rotated', 'pdf', turn('rotate(0.6 900 500)')]] : [])].filter((f) => !process.env.ONLY || process.env.ONLY.split(';').includes(f[0])), full = FORMS.filter((f) => f[3]);

const b = await chromium.launch({ executablePath: globSync(homedir() + '/Library/Caches/ms-playwright/chromium_headless_shell-*/*/*headless*shell').at(-1) }); let s;
try {
  const draw = await b.newPage({ viewport: { width: 1800, height: 1000 } });
  const file = async (body, kind) => { await draw.setContent(`<style>${face}@page{size:1800px 1000px;margin:0}*{margin:0}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1000" viewBox="0 0 1800 1000" font-family="Inter">${body}</svg>`); await draw.evaluate(() => document.fonts.ready); return (kind === 'pdf' ? await draw.pdf({ width: '1800px', height: '1000px', printBackground: true, pageRanges: '1' }) : await draw.screenshot(kind === 'jpg' ? { type: 'jpeg', quality: 75 } : {})).toString('base64'); };
  process.env.MOCK = '1'; process.chdir('static/ui'); const { createServer } = createRequire(process.cwd() + '/')('vite'); s = await createServer({ server: { port, strictPort: true }, cacheDir: join(tmpdir(), `undeclared-vite-${port}`), logLevel: 'error' }); await s.listen(); process.chdir(root);
  const page = await b.newPage(); await page.goto(`http://localhost:${port}/?studio&kind=carton`); await page.waitForSelector('.list', { timeout: 60000 });
  const run = (a, p, kind, zones, asked) => page.evaluate(async ([a, p, kind, zones, asked, root]) => {
    const api = await import('/src/api.ts'), sh = await import('/src/sheet.ts'), rec = await import('/@fs' + root + '/src/reconcile.js'), U = (x) => Uint8Array.from(atob(x), (c) => c.charCodeAt(0));
    const open = async (x, k) => k === 'pdf' ? sh.pdfSheet(U(x)) : new Promise((ok) => { const i = new Image(); i.onload = () => ok({ el: i, w: i.naturalWidth, h: i.naturalHeight, words: null, pages: 1 }); i.src = `data:image/${k === 'jpg' ? 'jpeg' : 'png'};base64,${x}`; });
    const A = await open(a, kind), B = await open(p, kind), px = api.pixels(A, B), m = api.measure(px, zones), names = asked.flatMap((n) => rec.matchZones(n, zones).map((z) => z.name)), t0 = performance.now(), looks = api.looksByZone(A, B, px, m.diff, zones, names);
    return { looks, ms: Math.round(performance.now() - t0) };
  }, [a, p, kind, zones, asked, root]);
  const Z = Object.fromEntries(['carton', 'bar'].map((k) => [k, SAMPLES[k].zones.map(([name, x, y, w, h, owner, c, value]) => ({ name, x, y, w, h, owner, critical: c === 'Critical', value, ownerAccountId: null }))])), ASK = { carton: SAMPLES.carton.declared.map((d) => d[0]), bar: SAMPLES.bar.declared.map((d) => d[0]) };
  const out = [], quiet = [], right = []; let slow = 0;
  for (const [form, kind, bend, all] of FORMS) {
    const ref = { carton: await file(SHEETS['carton-approved'], kind), bar: await file(SHEETS['bar-approved'], kind) };
    for (const k of ['carton', 'bar']) { const r = await run(ref[k], await file(bend(k === 'carton' ? C : B), kind), kind, Z[k], ASK[k]); quiet.push({ form, k, n: Object.values(r.looks).flat().length, looks: r.looks }); slow = Math.max(slow, r.ms); }
    for (const [body, what, where, alter] of RIGHT) { const k = body === CA ? 'carton' : 'bar', r = await run(ref[k], await file(bend(alter(body)), kind), kind, Z[k], [where]), n = Object.values(r.looks).flat().length; right.push({ form, what, where, n }); if (n) console.log(`  FALSE ${form} | ${what} |`, JSON.stringify(r.looks)); }
    if ((all || process.env.ALL) && !process.env.QUIET) for (const [body, what, where, alter] of CASES) { const k = body === C ? 'carton' : 'bar', r = await run(ref[k], await file(bend(alter(body)), kind), kind, Z[k], ASK[k]); slow = Math.max(slow, r.ms); out.push({ form, what, where, said: r.looks[where] || [], extra: Object.keys(r.looks).filter((n) => n !== where) }); if (process.env.DEBUG) console.log(`  ${form} | ${what} |`, JSON.stringify(r.looks)); }
    const o = out.filter((x) => x.form === form); console.log(form, o.length ? `caught ${o.filter((x) => x.said.length).length}/${o.length}` : '', 'missed:', o.filter((x) => !x.said.length).map((x) => x.what), 'elsewhere:', o.filter((x) => x.extra.length).map((x) => [x.what, x.extra]), 'undamaged:', JSON.stringify(quiet.filter((q) => q.form === form).map((q) => q.looks)));
  }
  console.log('slowest ms', slow);
  if (!process.env.ONLY && !process.env.QUIET && !process.env.ALL) {
    const F = full.map((f) => f[0]), mark = (x) => (x.said.length ? 'caught' : '**missed**') + (x.extra.length ? ` (also flagged ${x.extra.join(', ')})` : ''), of = (what, f) => out.find((x) => x.form === f && x.what === what);
    mkdirSync('docs', { recursive: true });
    writeFileSync('docs/requested-zones.md', `# What the checker sees in a zone that was meant to change

Made by \`scripts/looks-check.mjs\`, which runs the app's own code on the corrected proofs with the real requests. Each row damages the look of a requested zone and leaves the wording alone. The approved label and the proof have the same file type. “Caught” means the app says what is wrong in the right zone. A person must look at every requested zone in any case.

| Damaged | Where | ${F.join(' | ')} | What the app says (PDF) |
|---|---|${F.map(() => '---|').join('')}---|
${CASES.map(([, what, where]) => `| ${what} | ${where} | ${F.map((f) => mark(of(what, f))).join(' | ')} | ${of(what, 'PDF').said.join(' ')} |`).join('\n')}
| **Caught** | | ${F.map((f) => { const o = out.filter((x) => x.form === f); return `**${o.filter((x) => x.said.length).length} of ${o.length}**`; }).join(' | ')} | |

## False alarms

The app must stay silent on changes that are right. The first row is the two corrected proofs with all requested zones.

| Correct change | Where | ${FORMS.map((f) => f[0]).join(' | ')} |
|---|---|${FORMS.map(() => '---|').join('')}
| The two corrected proofs | Every requested zone | ${FORMS.map(([f]) => quiet.filter((q) => q.form === f).reduce((n, q) => n + q.n, 0)).join(' | ')} |
${RIGHT.map(([, what, where]) => `| ${what} | ${where} | ${FORMS.map(([f]) => right.find((x) => x.form === f && x.what === what).n).join(' | ')} |`).join('\n')}

## Files without words

A PNG or JPG carries no words, so the app cannot tell which line is which. There it reports only what is safe to say from the picture: bars, added blocks and lines, other colours, and lines of text that are less than half as high or half as strong as any approved line in the zone. Send the proof as a PDF with live text to get the full check.

Slowest check: ${slow} ms for all requested zones of one label.
`);
  }
} finally { await b.close(); await s?.close(); }
process.exit(0);
