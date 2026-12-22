import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
export const SITE = process.env.UNDECLARED_SITE; if (!SITE) throw new Error('Set UNDECLARED_SITE to the address of your test site, for example https://your-site.atlassian.net');
const ID = /app\/([0-9a-f-]{36})/.exec(readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8'))[1];
export const APP = `${SITE}/jira/apps/${ID}/${process.env.FORGE_ENV_ID || 'dcd56c6b-42be-4410-9e7f-a64a90b7988b'}`; // the id of the environment comes from `forge environments list`
export async function connect() { const b = await chromium.connectOverCDP('http://127.0.0.1:9333'); const c = b.contexts()[0]; return { b, c, p: c.pages()[0] }; }
/** The app's own frame that currently shows the given selector. */
export async function frameWith(p, sel, ms = 60000) { const end = Date.now() + ms; while (Date.now() < end) { for (const f of p.frames().reverse()) { try { if (/cdn\.prod\.atlassian-dev\.net/.test(f.url()) && (await f.locator(sel).first().isVisible())) return f; } catch {} } await p.waitForTimeout(400); } throw new Error('no frame shows ' + sel); }
export const shot = (p, n) => p.screenshot({ path: `film/build/cloud/${n}.png` });
