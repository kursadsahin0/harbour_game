import { chromium } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path';
const [mode, outDir, ...times] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
await page.goto('file://' + path.resolve('../comp/index.html'));
await page.evaluate(() => document.fonts.ready);
fs.mkdirSync(outDir, { recursive: true });
const shoot = async (t, name) => { await page.evaluate((t) => window.render(t), t); await page.screenshot({ path: path.join(outDir, name) }); };
if (mode === 'stills') { for (const t of times) await shoot(Number(t), `s_${t}.png`); }
else { const N = Number(times[0]); for (let i = 0; i < N; i++) { await shoot(i / 30, String(i).padStart(4, '0') + '.png'); if (i % 100 === 0) console.log(i); } }
await browser.close();
