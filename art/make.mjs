// Draws the two sample labels (fictional products) as print-style PDFs and writes src/sample.js data. GTINs use GS1's 952 demonstration prefix.
import { chromium } from 'playwright-core'; import { readFileSync, writeFileSync, globSync } from 'node:fs'; import { homedir } from 'node:os'; import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url)), ui = here + '../static/ui/node_modules/@fontsource/inter/files/';
const face = [400, 500, 600, 700, 800].map((w) => `@font-face{font-family:Inter;font-weight:${w};src:url(data:font/woff2;base64,${readFileSync(`${ui}inter-latin-${w}-normal.woff2`).toString('base64')})}`).join('');
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'], P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'], inv = (s) => s.replace(/./g, (c) => (c === '0' ? 1 : 0));
export const ean = (d12) => d12 + ((10 - ([...d12].reduce((s, c, i) => s + +c * (i % 2 ? 3 : 1), 0) % 10)) % 10);
function bars(d, x, y, m, h, bg = '') {
  let b = '101'; [...d.slice(1, 7)].forEach((c, i) => (b += P[+d[0]][i] === 'L' ? L[+c] : [...inv(L[+c])].reverse().join(''))); b += '01010'; for (const c of d.slice(7)) b += inv(L[+c]); b += '101';
  let out = bg; for (let i = 0; i < 95; ) { if (b[i] === '0') { i++; continue; } let j = i; while (b[j] === '1') j++; const g = i < 3 || i > 91 || (i >= 45 && i < 50); out += `<rect x="${x + i * m}" y="${y}" width="${(j - i) * m}" height="${h + (g ? 12 : 0)}"/>`; i = j; }
  const T = (tx, s, w) => `<text x="${tx}" y="${y + h + 26}" font-size="26" ${w ? `textLength="${w}"` : ''}>${s}</text>`;
  return out + T(x - 26, d[0]) + T(x + 5 * m, d.slice(1, 7), 38 * m) + T(x + 52 * m, d.slice(7), 38 * m);
}
const t = (x, y, s, z, w = 400, c = '#14213D', e = '') => `<text x="${x}" y="${y}" font-size="${z}" font-weight="${w}" fill="${c}" ${e}>${s}</text>`;
const zone = (name, inner) => `<g data-zone="${name}">${inner}</g>`, line = (x1, y, x2, c = '#D5DBE3') => `<rect x="${x1}" y="${y}" width="${x2 - x1}" height="1.6" fill="${c}"/>`;

const TEAL = '#0B6E69', INK = '#14213D';
function carton({ side, code, addr, leaflet, dx = 0, dy = 0 }) {
  const mid = 'text-anchor="middle"';
  const rings = [250, 205, 160, 115, 70].map((r, i) => `<circle cx="790" cy="900" r="${r}" fill="none" stroke="${['#F6C667', '#F2B134', '#EE9B2B', '#E98524', '#E06F1F'][i]}" stroke-width="22"/>`).join('');
  return `<g transform="translate(${dx},${dy})"><rect x="-30" y="-30" width="1880" height="1060" fill="#EEF1F5"/>
  <clipPath id="f"><rect x="60" y="60" width="740" height="880"/></clipPath>
  <rect x="60" y="60" width="740" height="880" fill="#fff"/><g clip-path="url(#f)">${rings}</g><rect x="60" y="60" width="740" height="210" fill="${TEAL}"/>
  <rect x="800" y="60" width="250" height="880" fill="${TEAL}"/><rect x="1050" y="60" width="690" height="880" fill="#fff"/><rect x="1050" y="60" width="690" height="18" fill="${TEAL}"/>
  ${zone('Name, front', t(106, 190, 'Tavorelle', 104, 800, '#fff', 'letter-spacing="-3"') + t(108, 340, 'tavorelline tablets', 44, 500))}
  ${zone('Strength, front', t(98, 555, '0.5 mg', 206, 800, TEAL, 'letter-spacing="-8"'))}
  ${zone('Pack size, front', t(108, 660, 'For oral use', 34) + t(108, 895, '28 tablets', 52, 700))}
  ${zone('Name, side', t(925, 190, 'Tavorelle', 46, 800, '#fff', mid) + t(925, 236, 'tavorelline tablets', 22, 500, '#fff', mid))}
  ${zone('Strength, side', t(925, 536, side, 62, 800, '#fff', mid + ' letter-spacing="-2"'))}
  ${zone('Pack size, side', t(925, 895, '28 tablets', 32, 700, '#fff', mid))}
  ${zone('Active substance', t(1096, 142, 'Each tablet contains 0.5 mg tavorelline.', 27, 700) + t(1096, 180, 'Also contains lactose.', 24))}${line(1096, 206, 1694)}
  ${zone('Dosage', t(1096, 250, 'Take ONE tablet ONCE a day.', 27, 700) + t(1096, 288, 'Swallow whole with water. Do not chew.', 24))}${line(1096, 314, 1694)}
  ${zone('Storage', t(1096, 358, 'Do not store above 25 °C.', 24) + t(1096, 392, 'Keep in the original carton.', 24))}${line(1096, 418, 1694)}
  ${zone('Warnings', t(1096, 462, 'Keep out of the sight and reach of children.', 24, 700) + (leaflet ? t(1096, 498, 'Read the package leaflet before use.', 24) : ''))}
  ${zone('Manufacturer', addr.map((a, i) => t(1096, 582 + i * 32, a, 22, i ? 400 : 700)).join(''))}
  ${zone('Barcode', `<g fill="#0A0A0A">${bars(code, 1130, 700, 4, 158)}</g>`)}
  ${zone('Lot and expiry', `<rect x="1572" y="700" width="124" height="184" fill="none" stroke="${INK}" stroke-width="2"/>` + t(1586, 736, 'LOT', 20, 700) + t(1586, 826, 'EXP', 20, 700))}</g>`;
}
const BERRY = '#7A1F3D';
function bar({ weight, code, ingredients, contains, dx = 0, dy = 0 }) {
  const oats = Array.from({ length: 54 }, (_, i) => { const x = 100 + ((0.5 + i * 0.7549) % 1) * 660, y = 425 + ((0.5 + i * 0.5698) % 1) * 480, r = (i * 47) % 180; return `<ellipse cx="${x}" cy="${y}" rx="26" ry="11" transform="rotate(${r} ${x} ${y})" fill="${['#E9C48A', '#DDB06C', '#F2D8AC', '#C98F45'][i % 4]}"/>`; }).join('');
  return `<g transform="translate(${dx},${dy})"><rect x="-30" y="-30" width="1860" height="1060" fill="#EEF1F5"/><rect x="60" y="60" width="740" height="880" fill="#FFF6E6"/>${oats}<rect x="60" y="60" width="740" height="330" fill="${BERRY}"/><rect x="820" y="60" width="920" height="880" fill="#fff"/>
  ${zone('Name, front', t(106, 190, 'Brindle', 112, 800, '#fff', 'letter-spacing="-3"') + t(110, 262, 'Honey oat bar', 50, 600, '#FFD9A0') + t(110, 340, 'Baked with wholegrain oats', 30, 500, '#fff'))}
  <circle cx="660" cy="820" r="92" fill="${BERRY}"/>${zone('Net weight', t(660, 838, weight, 52, 800, '#fff', 'text-anchor="middle"'))}
  ${zone('Ingredients', t(866, 138, 'Ingredients', 28, 700) + ingredients.map((s, i) => t(866, 180 + i * 34, s, 24)).join(''))}
  ${line(866, 330, 1694)}${zone('Allergy advice', t(866, 376, 'Allergy advice', 28, 700) + t(866, 414, `For allergens, see ingredients in bold.${contains}`, 24))}
  ${line(866, 450, 1694)}${zone('Nutrition', t(866, 496, 'Nutrition per 100 g', 28, 700) + [['Energy', '1,820 kJ / 435 kcal'], ['Fat', '17 g'], ['of which saturates', '6.2 g'], ['Carbohydrate', '58 g'], ['of which sugars', '21 g'], ['Protein', '8.4 g'], ['Salt', '0.31 g']].map(([a, b], i) => t(866, 532 + i * 30, a, 22) + t(1400, 532 + i * 30, b, 22, 500, INK, 'text-anchor="end"')).join(''))}
  ${zone('Storage', t(1440, 532, 'Store in a cool,', 22) + t(1440, 562, 'dry place.', 22))}
  ${zone('Barcode', `<g fill="#0A0A0A">${bars(code, 900, 748, 4, 128)}</g>`)}
  ${zone('Best before', `<rect x="1330" y="748" width="364" height="150" fill="none" stroke="${INK}" stroke-width="2"/>` + t(1348, 784, 'Best before', 22, 700))}</g>`;
}
const UK = ['Marrowdale Laboratories Ltd', '14 Quay Lane, Northmoor NM2 4XX, United Kingdom'], IE = ['Marrowdale Laboratories (Ireland) Ltd', '7 Harbour Row, Port Avelin, Ireland'], BAD = ['Marrowdale Laboratories (Ireland) Ltd', '7 Harbour Row, Port Avalin, Ireland'];
const G = { old: ean('952123450010'), new: ean('952123450027'), wrong: ean('952123450034'), bar: ean('952123450111') };
const b = (s) => `<tspan font-weight="700">${s}</tspan>`; // allergens stand out in the list, as UK and EU food law asks
const OLDI = [`Wholegrain ${b('oats')} (54%), honey (18%), butter (${b('milk')}),`, 'sunflower oil, brown sugar, sunflower seeds, salt.'], NEWI = [`Wholegrain ${b('oats')} (51%), honey (18%), butter (${b('milk')}),`, `sunflower oil, brown sugar, ${b('sesame')} seeds (3%), salt.`];
const SHEETS = {
  'carton-approved': carton({ side: '0.5 mg', code: G.old, addr: UK, leaflet: false }),
  'carton-proof-1': carton({ side: '5 mg', code: G.wrong, addr: BAD, leaflet: false, dx: 2, dy: 1 }),
  'carton-proof-2': carton({ side: '0.5 mg', code: G.new, addr: IE, leaflet: true, dx: -1, dy: 2 }),
  'bar-approved': bar({ weight: '40 g', code: G.bar, ingredients: OLDI, contains: '' }),
  'bar-proof-1': bar({ weight: '45 g', code: G.bar, ingredients: NEWI, contains: '', dx: 1, dy: -2 }),
  'bar-proof-2': bar({ weight: '40 g', code: G.bar, ingredients: NEWI, contains: ' May also contain nuts.', dx: -2, dy: 1 }),
};
export { SHEETS, face };
if (process.argv[1] === fileURLToPath(import.meta.url)) await draw();
async function draw() {
const exe = globSync(homedir() + '/Library/Caches/ms-playwright/chromium_headless_shell-*/*/*headless*shell*').find((f) => !/\.\w+$/.test(f)) || globSync(homedir() + '/Library/Caches/ms-playwright/chromium-*/chrome-mac-arm64/*.app/Contents/MacOS/*').at(-1);
const br = await chromium.launch({ executablePath: exe }), p = await br.newPage({ viewport: { width: 1800, height: 1000 } }), boxes = {}, art = {};
for (const [name, body] of Object.entries(SHEETS)) {
  await p.setContent(`<style>${face}@page{size:1800px 1000px;margin:0}*{margin:0}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1000" viewBox="0 0 1800 1000" font-family="Inter">${body}</svg>`); await p.evaluate(() => document.fonts.ready);
  const pdf = await p.pdf({ width: '1800px', height: '1000px', printBackground: true, pageRanges: '1' }); writeFileSync(`${here}${name}.pdf`, pdf); art[name] = pdf.toString('base64');
  await p.screenshot({ path: `${here}${name}.png` });
  boxes[name] = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-zone]')].map((g) => { const r = g.getBoundingClientRect(); return [g.dataset.zone, [r.x, r.y, r.right, r.bottom]]; })));
}
await br.close();
const zones = (a, c) => Object.fromEntries(Object.keys(boxes[a]).map((k) => { const u = boxes[a][k], v = boxes[c][k], x = Math.min(u[0], v[0]) - 8, y = Math.min(u[1], v[1]) - 5; return [k, [x / 18, y / 10, (Math.max(u[2], v[2]) + 8 - x) / 18, (Math.max(u[3], v[3]) + 5 - y) / 10].map((n) => +n.toFixed(1))]; }));
writeFileSync(here + 'zones.json', JSON.stringify({ gtins: G, carton: zones('carton-approved', 'carton-proof-2'), bar: zones('bar-approved', 'bar-proof-2') }, null, 1));
writeFileSync(here + '../src/sampleArt.js', `// Made by art/make.mjs. PDF files in base64.\nexport const ART = ${JSON.stringify(art)};\n`);
console.log(G, Object.fromEntries(Object.entries(art).map(([k, v]) => [k, v.length])));
}
