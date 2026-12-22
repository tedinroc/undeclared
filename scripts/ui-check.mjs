// One-off UI check against the development bridge: starts, clicks through the flows, takes pictures, exits.
import { createRequire } from 'node:module'; import { chromium } from 'playwright-core'; import { globSync, mkdirSync } from 'node:fs'; import { homedir } from 'node:os';
process.env.MOCK = '1'; process.chdir('static/ui'); const { createServer } = createRequire(process.cwd() + '/')('vite');
const out = process.env.OUT || '../../film/build/ui'; mkdirSync(out, { recursive: true });
const s = await createServer({ server: { port: 5199 }, logLevel: 'error' }); await s.listen();
const b = await chromium.launch({ executablePath: globSync(homedir() + '/Library/Caches/ms-playwright/chromium_headless_shell-*/*/*headless*shell').at(-1) }), errs = [];
const root = new URL('..', import.meta.url).pathname.replace(/\/$/, ''), page = async (q) => { const p = await b.newPage({ viewport: { width: 1520, height: 860 }, deviceScaleFactor: 1 }); await p.addInitScript((r) => { window.ROOT = r; }, root); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text())); await p.goto('http://localhost:5199/' + q); return p; };
const shot = (p, n) => p.screenshot({ path: `${out}/${n}.png` }), titles = async (p) => (await p.locator('.list .row').allInnerTexts()).map((t) => '   ' + t.replace(/\n/g, ' | ')).join('\n');
try {
  let p = await page(''); await p.waitForSelector('.queue'); await shot(p, '1-queue');
  for (const kind of ['carton', 'bar']) {
    p = await page(`?studio&kind=${kind}`); await p.waitForSelector('.list', { timeout: 40000 }); await p.waitForTimeout(700); await shot(p, `${kind}-1`); console.log(kind, await p.locator('.verdict').innerText()); console.log(await titles(p));
    if (process.env.DUMP) console.log(await p.evaluate(() => { const l = window.last; return JSON.stringify({ t: l.texts, w: l.warp, r: l.regions.length }); }));
    for (let i = 1; i < 4; i++) { const r = p.locator('.list .row').nth(i); if (await r.count()) { await r.click(); await p.waitForTimeout(250); await shot(p, `${kind}-1-${i + 1}`); } }
    if (kind === 'carton') { await p.getByText('Test the checker on this proof').click(); const box = await p.locator('.sheet').boundingBox(); for (const [x, y] of [[0.652, 0.135], [0.09, 0.88]]) { await p.mouse.click(box.x + box.width * x, box.y + box.height * y); await p.waitForTimeout(2200); } console.log('test tool:', await p.locator('.testing').innerText()); await shot(p, 'carton-test'); await p.getByText('Stop testing').click(); await p.getByRole('button', { name: 'Swipe' }).click(); await p.waitForTimeout(300); await shot(p, 'carton-swipe'); }
    await p.getByText('Write the correction list').click(); await p.getByText('Attach the corrected sample proof').click(); await p.waitForSelector('.verdict.ok,.verdict.warn', { timeout: 40000 }); console.log(await p.locator('.verdict').innerText()); console.log(await titles(p)); await p.waitForTimeout(500); await shot(p, `${kind}-2`); while (await p.locator('.look').count()) { await p.locator('.look').first().click(); await p.waitForTimeout(300); } console.log(await p.locator('.verdict').innerText()); await shot(p, `${kind}-2-looked`);
    await p.getByRole('button', { name: 'Release for print' }).click(); await p.waitForSelector('.released'); await shot(p, `${kind}-3`);
  }
  p = await page('?studio&zones&nospec'); await p.waitForSelector('.zone', { timeout: 40000 }); await p.waitForTimeout(500); await shot(p, 'zones-1'); console.log('zones\n' + await titles(p));
  const box = await p.locator('.stage').boundingBox(); await p.mouse.move(box.x + box.width * 0.86, box.y + box.height * 0.66); await p.mouse.down(); await p.mouse.move(box.x + box.width * 0.96, box.y + box.height * 0.92, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(300); await shot(p, 'zones-2'); await p.getByRole('button', { name: /^Save/ }).click(); await p.waitForSelector('.setup'); await shot(p, 'setup');
  // A team's own label: zones proposed by the app, new wording typed in, the corrected proof must pass without an error.
  for (const kind of ['carton', 'bar']) { p = await page(`?studio&kind=${kind}`); await p.waitForSelector('.list', { timeout: 40000 }); console.log('own', kind, await p.evaluate(async (kind) => {
    const api = await import('/src/api.ts'), sg = await import('/src/suggest.ts'), sh = await import('/src/sheet.ts'), R = await import('/@fs' + window.ROOT + '/src/reconcile.js'), { ART } = await import('/@fs' + window.ROOT + '/src/sampleArt.js'), { SAMPLES } = await import('/@fs' + window.ROOT + '/src/sample.js'), U = (x) => Uint8Array.from(atob(x), (c) => c.charCodeAt(0));
    const A = await sh.pdfSheet(U(ART[kind + '-approved'])), B = await sh.pdfSheet(U(ART[kind + '-proof-2'])), px = api.pixels(A, B), zones = sg.suggest(A, px.a), names = SAMPLES[kind].declared.map((d) => d[0]); for (const z of zones) if (names.includes(z.name)) z.value = SAMPLES[kind].zones.find((q) => q[0] === z.name)[7];
    const m = api.measure(px, zones), t = api.wordsByZone(A, B, px, m.diff, zones); return zones.map((z) => z.name).join(' | ') + '\n   ' + R.reconcile({ regions: m.regions, zones, declared: SAMPLES[kind].declared.map(([zone, text]) => ({ zone, text })), codes: m.codes, texts: t }).map((f) => f.type + ' ' + f.title).join('\n   ');
  }, kind)); }
  p = await page('?panel'); await p.waitForSelector('.panel .mini', { timeout: 40000 }); await p.waitForTimeout(500); await shot(p, 'panel');
  console.log('errors', errs);
} catch (e) { console.log('FAILED', e.message.slice(0, 600), errs); } finally { await b.close(); await s.close(); }
