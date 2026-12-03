/**
 * Draws the bank marks Wealth shows (assets/banks/<id>.png, 128 px squares):
 * TrueLayer's own bank icons, the ones its consent page shows (fetched from
 * its public logo bucket), and for banks TrueLayer has none for, the mark
 * from Simple Icons (CC0) on its brand colour. Each is the bank's trade mark,
 * used only to say which bank an account is with (docs/CONNECTIONS.md).
 *   node scripts/bank-logos.mjs <mono.json>
 * mono.json: { id: { d, bg, fg } } from simple-icons' paths. Needs Playwright's Chromium.
 */
import fs from 'node:fs';
const { chromium } = await import('/opt/node-tools/node_modules/playwright/index.mjs').catch(() => import('playwright'));

const TRUELAYER = 'https://truelayer-client-logos.s3-eu-west-1.amazonaws.com/banks/banks-icons';
const FROM_TRUELAYER = ['barclays', 'hsbc', 'lloyds', 'natwest', 'nationwide', 'santander', 'halifax', 'monzo', 'revolut', 'tsb', 'rbs', 'bos', 'first-direct', 'danske', 'ulster', 'tesco', 'mbna', 'aib', 'boi'];
const mono = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 128, height: 128 } });
const draw = async (id, svg) => {
  await page.setContent(`<body style="margin:0;background:#fff"><div style="width:128px;height:128px;display:flex;align-items:center;justify-content:center">${svg}</div></body>`);
  await page.screenshot({ path: `assets/banks/${id}.png`, clip: { x: 0, y: 0, width: 128, height: 128 } });
};
for (const id of FROM_TRUELAYER) {
  const svg = await (await fetch(`${TRUELAYER}/ob-${id}-icon.svg`)).text();
  await draw(id, `<img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" style="width:128px;height:128px;object-fit:contain">`);
}
for (const [id, m] of Object.entries(mono)) await draw(id, `<div style="width:128px;height:128px;background:${m.bg};display:flex;align-items:center;justify-content:center"><svg viewBox="0 0 24 24" width="76" height="76"><path fill="${m.fg}" d="${m.d}"/></svg></div>`);
await browser.close();
console.log(`${FROM_TRUELAYER.length + Object.keys(mono).length} marks in assets/banks/`);
