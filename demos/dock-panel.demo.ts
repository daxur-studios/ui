import { defineDemo, daxurSpeech } from '@daxur-studios/stop-motion-ui';
import assert from 'node:assert/strict';

/** Dedicated recording server for the dockable panel walkthrough. */
const DEMO_ORIGIN = 'http://localhost:4241';

export default defineDemo({
  baseURL: DEMO_ORIGIN,
  viewport: { width: 1280, height: 800 },
  audioProvider: daxurSpeech({ voice: 'Fola' }),
  webServer: {
    command: [
      process.execPath,
      'node_modules/@angular/cli/bin/ng.js',
      'serve',
      'demo',
      '--port',
      '4241',
    ],
    url: DEMO_ORIGIN,
  },
  async run({ page, demo }) {
    await page.goto('/dock-panel');
    await page.locator('[data-dock-demo-ready="true"]').waitFor();

    const outerPanel = page.locator('ui-dock-panel').first();
    const innerPanel = page.locator('ui-dock-panel').nth(1);

    await demo.capture({
      id: 'intro',
      narration: 'Here is the dockable panel built on Portal Layout, starting on the left edge.',
    });

    await demo.click(outerPanel.locator('[data-edge-target="right"]').first(), {
      id: 'dock-right',
      narration: 'One click docks it on the right while keeping the workspace clear.',
      ready: async () => {
        await page.getByTestId('outer-dock-readout').filter({ hasText: 'right' }).waitFor();
        assert.equal(await outerPanel.getAttribute('data-dock'), 'right');
      },
    });

    await demo.click(outerPanel.locator('[data-edge-target="top"]').first(), {
      id: 'dock-top',
      narration: 'Along the top edge, it adapts for horizontal tools or filters.',
      ready: async () => {
        await page.getByTestId('outer-dock-readout').filter({ hasText: 'top' }).waitFor();
        assert.equal(await outerPanel.getAttribute('data-dock'), 'top');
      },
    });

    await demo.click(outerPanel.locator('[data-edge-target="bottom"]').first(), {
      id: 'dock-bottom',
      narration: 'On the bottom edge, header and content reflow cleanly.',
      ready: async () => {
        await page.getByTestId('outer-dock-readout').filter({ hasText: 'bottom' }).waitFor();
        assert.equal(await outerPanel.getAttribute('data-dock'), 'bottom');
      },
    });

    await demo.click(page.getByRole('button', { name: 'Toggle Quick Notes' }), {
      id: 'nested-collapse',
      narration: 'Panels nest cleanly, and closing or Escape affects only the innermost panel.',
      ready: async () => {
        await page.getByTestId('inner-state-readout').filter({ hasText: 'collapsed' }).waitFor();
        assert.equal(await innerPanel.getAttribute('data-expanded'), 'false');
        assert.equal(await outerPanel.getAttribute('data-expanded'), 'true');
      },
    });

    await demo.click(page.getByRole('button', { name: 'Toggle Quick Notes' }), {
      id: 'nested-reopen',
      narration: 'Reopening restores the nested panel without touching the outer dock.',
      ready: async () => {
        await page.getByTestId('inner-state-readout').filter({ hasText: 'bottom' }).waitFor();
        assert.equal(await innerPanel.getAttribute('data-expanded'), 'true');
      },
    });

    await demo.click(page.getByTestId('scroll-log-btn'), {
      id: 'scroll-content',
      narration: 'Scrolling stays inside the panel so the outer page never drifts.',
      ready: async () => {
        await page.getByTestId('scroll-log-btn').filter({ hasText: 'Scroll top' }).waitFor();
        const scrollText = await page.getByTestId('panel-scroll-readout').innerText();
        assert.doesNotMatch(scrollText, /\b0px$/);
        const outerText = await page.getByTestId('outer-scroll-readout').innerText();
        assert.match(outerText, /\b0px$/);
      },
    });

    await demo.click(page.getByTestId('mobile-preview-btn'), {
      id: 'mobile-view',
      narration: 'On mobile, the panel stacks cleanly with readable controls and contained scrolling.',
      ready: async () => {
        await page.locator('.demo-stage--mobile').waitFor();
      },
    });
  },
});
