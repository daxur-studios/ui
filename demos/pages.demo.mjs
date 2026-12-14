import { defineDemo } from '@daxur-studios/stop-motion-ui';
import { fileURLToPath } from 'node:url';
import { kokoroSpeech } from './kokoro-tts.mjs';
import { pages } from './pages.mjs';

const key = process.env.UI_DEMO_PAGE ?? 'sigil';
if (pages[key]?.walkthrough)
  throw new Error('Continuous capture required. Run node demos/record-pages.mjs ' + key);
const { route, intro, action } = pages[key];
const port = '4238';
const sharedHost = process.env.UI_DEMO_BASE_URL;
const baseURL = sharedHost ?? 'http://localhost:' + port;

export default defineDemo({
  baseURL,
  viewport: /^(button|slider)-/.test(key)
    ? { width: 1024, height: 660 }
    : { width: 1440, height: 936 },
  audioProvider: kokoroSpeech(),
  webServer: sharedHost
    ? undefined
    : {
        command: [
          process.execPath,
          fileURLToPath(new URL('../node_modules/@angular/cli/bin/ng.js', import.meta.url)),
          'serve',
          'demo',
          '--port',
          port,
          '--no-watch',
          '--no-live-reload',
        ],
        url: baseURL,
        reuseExistingServer: true,
      },
  async run({ page, demo }) {
    await page.goto(route);
    await page.locator('h1').first().waitFor();
    if (route.startsWith('/spikes/') && !key.startsWith('cybersigil'))
      await page.locator('[data-spike-ready]').waitFor();
    if (key === 'sigil' || key === 'home')
      await page.locator('canvas[uiMetal=crest][data-painted]').first().waitFor();
    if (route === '/gantt') await page.locator('[data-id="DX 105"]').waitFor();
    if (key === 'flight') await page.locator('ui-flight-dip path').first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    await demo.capture({ id: 'opening', narration: intro });
    await action(page, demo);
  },
});
