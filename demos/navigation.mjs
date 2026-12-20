import { chromium } from 'playwright';
import { recordPage, kokoroSpeech } from '@daxur-studios/stop-motion-ui';

/** Exercise the same preview and semantic controls as the navigation browser suite. */
const viewport = { width: 1160, height: 768 };
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  const button = (name) => page.getByRole('button', { name, exact: true });
  const link = (name) => page.getByRole('link', { name, exact: true });
  const search = page.getByRole('searchbox');
  const url = new URL('/navigation', process.env.UI_PREVIEW_URL ?? 'http://localhost:4226');
  await page.goto(url.href);
  await link('Releases').waitFor();
  await search.fill('2.7');
  await page.getByText('Faster sync').waitFor();
  await search.blur();
  await page.evaluate(() => document.fonts.ready);
  const result = await recordPage(
    page,
    {
      audioProvider: kokoroSpeech(),
      steps: [
        {
          id: 'path',
          target: link('Releases'),
          point: true,
          narration: 'Releases is three levels deep. The sidebar opens the whole path.',
        },
        {
          id: 'narrow',
          target: button('tablet'),
          click: true,
          narration: 'Narrow the workspace. Projects becomes an icon, and the search stays put.',
          ready: () => button('More').waitFor(),
        },
        {
          id: 'more',
          target: button('More'),
          click: true,
          narration: 'Export still fits under More.',
          ready: () => button('Export').waitFor(),
        },
        {
          id: 'phone',
          target: button('phone'),
          click: true,
          narration: 'On a phone, Create stays visible.',
          ready: () => button('Open navigation').waitFor(),
        },
        {
          id: 'drawer',
          target: button('Open navigation'),
          click: true,
          narration: 'The drawer opens at the current page.',
          ready: () => button('Back').waitFor(),
        },
        {
          id: 'parent',
          target: button('Back'),
          click: true,
          narration: 'Go up one level to see the other projects.',
          ready: () => button('Aurora').waitFor(),
        },
        {
          id: 'child',
          target: button('Aurora'),
          click: true,
          narration: 'Open Aurora again.',
          ready: () => link('Releases').waitFor(),
        },
        {
          id: 'select',
          target: link('Releases'),
          click: true,
          narration: 'Select Releases to return to the workspace.',
          ready: () => button('Open navigation').waitFor(),
        },
        {
          id: 'restore',
          target: button('laptop'),
          click: true,
          narration: 'Back on the laptop, the original search and all four controls are here.',
          ready: async () => {
            await button('Export').waitFor();
            if ((await search.inputValue()) !== '2.7') throw Error('Lost query');
          },
        },
        {
          id: 'theme',
          target: button('Dark theme'),
          click: true,
          narration: 'The same components can use a denser, dark theme.',
          ready: () => page.locator('[data-ui-mode=dark].stage').waitFor(),
        },
        { id: 'finish', narration: 'The active project and search results stay the same.' },
      ],
    },
    {
      out: 'artifacts/videos/navigation',
      narration: process.argv.includes('--narrate') ? 'short' : 'off',
    },
  );
  console.log(result.video);
} finally {
  await browser.close();
}
