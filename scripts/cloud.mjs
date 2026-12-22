// Opens a real Chromium window with its own profile for cloud checks and filming. The owner signs in to Atlassian by hand, once.
import { chromium } from 'playwright-core'; import { globSync } from 'node:fs'; import { homedir } from 'node:os';
const exe = globSync(homedir() + '/Library/Caches/ms-playwright/chromium-*/chrome-mac-arm64/*.app/Contents/MacOS/*').at(-1);
const c = await chromium.launchPersistentContext(homedir() + '/.undeclared-browser', { executablePath: exe, headless: false, viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2, args: ['--remote-debugging-port=9333', '--window-size=1620,1000'] });
const p = c.pages()[0] || (await c.newPage()); await p.goto(process.argv[2] || `${process.env.UNDECLARED_SITE}/jira/for-you`); console.log('open'); await new Promise((r) => c.on('close', r));
