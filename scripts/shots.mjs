// Takes a full set of screens from the real site for review.
import { connect, frameWith, shot, APP, SITE } from './cloud-lib.mjs';
const { b, p } = await connect(); const say = (...a) => console.log(...a);
await p.goto(APP, { waitUntil: 'domcontentloaded', timeout: 60000 }); let f = await frameWith(p, '.queue table'); await p.waitForTimeout(1500); await shot(p, 'r1-queue');
const open = async (key) => { await p.goto(APP, { waitUntil: 'domcontentloaded', timeout: 60000 }); f = await frameWith(p, '.queue table'); await f.locator('tbody button', { hasText: new RegExp(`^${key}$`) }).click(); f = await frameWith(p, '.studio .list', 60000); await p.waitForTimeout(6000); };
await open('PACK-6'); await shot(p, 'r2-errors'); await f.locator('.list .row').nth(3).click(); await p.waitForTimeout(800); await shot(p, 'r3-address'); await f.getByRole('button', { name: 'Swipe' }).click(); await p.waitForTimeout(800); await shot(p, 'r4-swipe');
await open('PACK-1'); await shot(p, 'r5-clear'); await open('PACK-3'); await shot(p, 'r6-released');
await p.goto(`${SITE}/browse/PACK-6`, { waitUntil: 'domcontentloaded', timeout: 60000 }); await p.waitForTimeout(9000); await shot(p, 'r7-issue');
const url = await p.locator('a', { hasText: /^Label spec: Tavorelle/ }).first().getAttribute('href').catch(() => null); say(url); if (url) { await p.goto(new URL(url, SITE).href, { waitUntil: 'domcontentloaded', timeout: 60000 }); await p.waitForTimeout(9000); await shot(p, 'r8-spec'); }
await b.close();
