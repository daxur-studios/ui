import { readFile, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { build } from 'esbuild';
import { chromium } from '@playwright/test';
import { strict as assert } from 'node:assert';

/** Resolve every Angular package from the supplied workspace so Material stays outside the library. */
const workspace = resolve(process.argv[2] ?? '.');
/** Use the stock Material 3 palette without library or demo styles. */
const material = join(workspace, 'node_modules/@angular/material');
/** Keep browser evidence local and separate from generated concepts. */
const output = resolve('artifacts/game-ui/control-reference');
/** Give each real widget enough room to display without changing its intrinsic sizing. */
const viewport = { width: 1010, height: 1100 };
/** Pair the default schemes with the corresponding prebuilt Material themes. */
const themes = { light: 'azure-blue', dark: 'cyan-orange' };
/** Load local fixture files without depending on a running Angular server. */
const read = (name) => readFile(new URL(name, import.meta.url), 'utf8');
const { version } = JSON.parse(await readFile(join(material, 'package.json'), 'utf8'));
const template = (await read('sheet.html')).replace('VERSION', version);
const { outputFiles } = await build({
  stdin: {
    contents: (await read('bootstrap.js')).replace('__TEMPLATE__', () => JSON.stringify(template)),
    resolveDir: workspace,
  },
  bundle: true,
  write: false,
  format: 'iife',
  logLevel: 'silent',
});
await mkdir(output, { recursive: true });
const browser = await chromium.launch();
try {
  for (const [scheme, theme] of Object.entries(themes)) {
    const page = await browser.newPage({ viewport, colorScheme: scheme });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    await page.setContent(
      '<!doctype html><html><body><reference-sheet></reference-sheet></body></html>',
    );
    await page.addStyleTag({ path: join(material, 'prebuilt-themes', theme + '.css') });
    await page.addStyleTag({ content: await read('sheet.css') });
    await page.addScriptTag({ content: outputFiles[0].text });
    await page
      .locator('.mat-mdc-slider input')
      .first()
      .waitFor({ state: 'attached', timeout: 5000 })
      .catch((e) => {
        throw Error(errors.join('\n') || e.message);
      });
    const sheet = page.locator('reference-sheet');
    await page.mouse.move(0, 0);
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator('input[type=range]').count(), 4);
    assert.equal(await page.locator('mat-slide-toggle [role=switch]').count(), 2);
    assert.equal(await page.locator('mat-select').innerText(), 'Headphones');
    assert.deepEqual(
      await page
        .locator('section')
        .evaluateAll((rows) =>
          rows
            .filter((r) => r.scrollWidth > r.clientWidth || r.scrollHeight > r.clientHeight)
            .map((r) => r.innerText),
        ),
      [],
    );
    assert.deepEqual(errors, []);
    await sheet.screenshot({ path: join(output, scheme + '.png'), animations: 'disabled' });
    console.log(scheme, theme, version, browser.version(), await sheet.boundingBox());
    await page.close();
  }
} finally {
  await browser.close();
}
