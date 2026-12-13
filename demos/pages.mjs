import { gamePages } from './game-pages.mjs';
/** A live interaction and an observable result for every public route. */
const spike = (name, intro, action) => ({ route: '/spikes/' + name + '-spike', intro, action });
const slider = (name, intro) =>
  spike('slider-' + name, intro, async (page, demo) => {
    const control = page.getByRole('slider').first();
    const before = await page.getByTestId('live-value').innerText();
    await control.press('End');
    await page
      .getByTestId('live-value')
      .filter({ hasNotText: new RegExp('^' + before + '$') })
      .waitFor();
    await demo.capture({
      id: 'maximum',
      narration:
        'Pressing End takes the first slider to its maximum. The readout below follows the new value.',
    });
    await demo.click(page.getByTestId('form-toggle-disabled'), {
      id: 'disable',
      narration: 'The form can also lock its own slider, while leaving the others available.',
      ready: () =>
        page
          .getByRole('slider')
          .last()
          .and(page.locator('[aria-disabled=true], :disabled'))
          .waitFor(),
    });
  });
const button = (name, intro) =>
  spike('button-' + name, intro, async (page, demo) => {
    await demo.click(page.getByTestId('action-btn'), {
      id: 'action',
      narration: 'One click adds a single trigger to the counter.',
      ready: () => page.getByTestId('trigger-count').getByText('1', { exact: true }).waitFor(),
    });
    await demo.click(page.getByTestId('toggle-btn'), {
      id: 'toggle',
      narration: 'The middle button holds its state after release. The last one stays disabled.',
      ready: () => page.getByTestId('toggle-value').getByText('true', { exact: true }).waitFor(),
    });
  });
const nextSeed = (id, text, narration) => async (page, demo) => {
  await demo.click(page.getByTestId(id), {
    id: 'change',
    narration,
    ready: () => page.locator('h1').filter({ hasText: text }).waitFor(),
  });
};
export const pages = {
  ...gamePages,
  'gantt-filters': {
    route: '/gantt',
    intro:
      'Build a group from flights on different aircraft. Start with a flight number, a route, or an airport.',
    async action(page, demo) {
      const search = page.getByLabel('Filter timeline');
      const add = page.getByLabel('Add matches');
      const scale = page.getByLabel('Time scale');
      await search.fill('DX 220');
      await add.filter({ hasText: 'Add 1' }).waitFor();
      await demo.click(add, {
        id: 'first',
        narration:
          'Add the Edinburgh flight. This picks all matching bookings in the time window, including rows below the screen.',
        ready: () => page.getByLabel('Clear selection').filter({ hasText: '1 selected' }).waitFor(),
      });
      await search.fill('DX 502');
      await demo.click(add, {
        id: 'second',
        narration:
          'Now add Dublin. Edinburgh stays selected. The count tells you that one flight is hidden.',
        ready: () => page.getByLabel('Clear selection').filter({ hasText: '1 hidden' }).waitFor(),
      });
      await demo.click(page.getByRole('button', { name: 'Selected only' }), {
        id: 'together',
        narration:
          'Selected only brings both flights together. Hidden bookings still count when checking for conflicts.',
        ready: () => page.locator('[data-id="DX 220"][aria-pressed=true]').waitFor(),
      });
      await page.getByLabel('Row order').selectOption('reverse');
      await demo.click(page.getByLabel('Next selected'), {
        id: 'visit',
        narration:
          'Reverse the row order, then step through the selection. The green outline marks the current flight.',
        ready: () => page.locator('[data-id="DX 220"] .current').waitFor(),
      });
      await search.fill('DX');
      await page.getByLabel('Row order').selectOption('selected');
      await scale.selectOption('day');
      await page.locator('.shade').first().waitFor();
      await demo.capture({
        id: 'days',
        narration:
          'Put the selected aircraft first. In Days, shaded hours fall outside the shift, but remain editable.',
      });
      await scale.selectOption('month');
      const target = page.locator('[data-id="G-AX02/1"]');
      await target.waitFor();
      await demo.capture({
        id: 'months',
        narration:
          'At month scale, each number counts matching flights starting that day. Green cells contain your selections.',
      });
      await demo.click(target, {
        id: 'open',
        narration:
          'Open a day to get back to individual flights. The arrows can still take you back to the original selection.',
        ready: () => page.locator('[data-id="1/DX 220"]').waitFor(),
      });
    },
  },
  gantt: {
    route: '/gantt',
    intro:
      'The flight board stacks overlapping bookings. The arrows show which legs depend on one another.',
    async action(page, demo) {
      const plot = await page.locator('.plot').boundingBox();
      await page.mouse.move(plot.x + 245, plot.y + 6);
      await page.mouse.down();
      await page.mouse.move(plot.x + 520, plot.y + 146, { steps: 6 });
      await page.locator('output').filter({ hasText: '2 selected' }).waitFor();
      await demo.capture({
        id: 'box',
        narration:
          'Start in empty space and draw over two flights. The outlines show which flights will be selected when you let go.',
      });
      await page.mouse.move(plot.x + 520, plot.y + plot.height - 1, { steps: 6 });
      await page.locator('[data-id="DX 514"][aria-pressed="true"]').waitFor();
      await page.waitForFunction(() => {
        const viewport = document.querySelector('.viewport');
        return viewport.scrollTop + viewport.clientHeight >= viewport.scrollHeight - 1;
      });
      await demo.capture({
        id: 'extend',
        narration:
          'Hold near the bottom to scroll. Flights above the screen stay in the box. On a phone, turn on Select first.',
      });
      await page.keyboard.press('Escape');
      await page.mouse.up();
      await page.locator('.viewport').evaluate((el) => (el.scrollTop = 0));
      await page.locator('[data-id="DX 105"]').waitFor();
      const leg = page.locator('[data-id="DX 220"]');
      const select = page.getByRole('button', { name: 'Select', exact: true });
      const dublin = page.locator('[data-id="DX 502"]');
      await select.click();
      await leg.click();
      await demo.click(dublin, {
        id: 'selection',
        narration:
          'Escape cancels the box. Now use Select to pick Edinburgh and Dublin. The white outlines show the two flights you control.',
        ready: () => page.getByLabel('Clear selection').filter({ hasText: '2 selected' }).waitFor(),
      });
      await leg.hover();
      const box = await leg.boundingBox();
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 19, box.y + box.height / 2, { steps: 6 });
      await page.locator('[data-preview="DX 305"]').filter({ hasText: '11:39' }).waitFor();
      await page.locator('.magnet').waitFor();
      await page.locator('output').filter({ hasText: 'Aligned 07:47' }).waitFor();
      await demo.capture({
        id: 'preview',
        narration:
          'Drag Edinburgh. The gold line shows Dublin snapping to the start of refuelling. Ripple adds the two green flights.',
      });
      await page.mouse.up();
      await leg.filter({ hasText: '07:02' }).waitFor();
      await page.locator('[data-id="DX 502"][aria-label*="07:47"]').waitFor();
      await demo.capture({
        id: 'move',
        narration: 'All four flights move by twelve minutes. The gaps between them stay the same.',
      });
      await demo.click(page.getByRole('button', { name: /Undo/ }), {
        id: 'undo',
        narration:
          'One undo restores all four. Clear the selection to go back to inspecting flights.',
        ready: () => leg.filter({ hasText: '06:50' }).waitFor(),
      });
      await page.getByLabel('Clear selection').click();
      const slots = page.getByRole('button', { name: 'Check slots' });
      await demo.click(slots, {
        id: 'slots',
        narration:
          'Check slots marks unavailable time with stripes. Aircraft bookings must now stay clear of each other.',
        ready: () => page.locator('[data-closure="wash"]').waitFor(),
      });
      async function blocked(target, selector, id, narration) {
        await target.hover();
        const rect = await target.boundingBox();
        await page.mouse.down();
        await page.mouse.move(rect.x + rect.width / 2 + 54, rect.y + rect.height / 2, { steps: 6 });
        await page.locator(selector).waitFor();
        await demo.capture({ id, narration });
        await page.mouse.up();
      }
      await blocked(
        dublin,
        '[data-id="MX 04"].blocker',
        'collision',
        'Moving Dublin later would cover the fuel stop. The red outline shows what is in the way.',
      );
      await blocked(
        leg,
        '[data-closure="wash"].blocker',
        'closure',
        'Edinburgh would run into the aircraft wash. Release here, and all three linked flights stay put.',
      );
      await leg.filter({ hasText: '06:50' }).waitFor();
      await slots.click();
      await demo.click(page.locator('[data-id="MX 04"]'), {
        id: 'details',
        narration:
          'The narrow purple strip is an eight minute refuel. Select it for the full details.',
        ready: () => page.getByRole('dialog', { name: 'Refuel' }).waitFor(),
      });
      await demo.click(page.getByText('Zoom to selection'), {
        id: 'zoom',
        narration: 'Zoom in to reveal its short code and make room to trim either edge.',
        ready: () => page.locator('[data-id="MX 04"] [data-edge=end]').waitFor(),
      });
      await demo.click(page.getByRole('button', { name: 'Video', exact: true }), {
        id: 'video',
        narration:
          'The same timeline can edit video in frames. Overlapping voice clips stack, while effects share one lane.',
        ready: () => page.locator('[data-id="A02"]').waitFor(),
      });
      const trim = page.locator('[data-id="V01"] [data-edge=end]');
      await trim.hover();
      const handle = await trim.boundingBox();
      await page.mouse.down();
      await page.mouse.move(handle.x + handle.width / 2 - 54, handle.y + handle.height / 2, {
        steps: 6,
      });
      await page.locator('[data-preview="V03"]').waitFor();
      await demo.capture({
        id: 'cuts',
        narration:
          'Shorten the first shot. The next two clips slide back to close the gap, while the audio stays in place.',
      });
      await page.mouse.up();
      await page.locator('[data-id="V02"]').filter({ hasText: '04:00' }).waitFor();
    },
  },
  'button-chamfer-hud': button(
    'chamfer-hud',
    'This button uses clipped corners and diagonal cuts to frame its label.',
  ),
  'button-bracket-reticle': button(
    'bracket-reticle',
    'Here, four corner brackets mark the edges of the button.',
  ),
  'button-trace-pill': button(
    'trace-pill',
    'A thin rounded outline and a small indicator keep the button compact.',
  ),
  'slider-svg': slider(
    'svg',
    'This angled rail lets you adjust the field of view by one degree at a time.',
  ),
  'slider-segmented-hud': slider(
    'segmented-hud',
    'Here, separate cells make changes to the battery level easy to count.',
  ),
  'slider-reticle-rail': slider(
    'reticle-rail',
    'This gain control places a bracket across two parallel rails.',
  ),
  'slider-notch-rail': slider(
    'notch-rail',
    'This thrust slider keeps its number in place while the marker travels along the notched rail.',
  ),
  'cybersigil-blade-lab': spike(
    'cybersigil-blade-lab',
    'Each tile shows a different seed for the same blade generator.',
    nextSeed(
      'next',
      '25',
      'The next twenty four designs use the same rules. Look at how the tapered branches change.',
    ),
  ),
  'cybersigil-chrome-kit': spike(
    'cybersigil-chrome-kit',
    'This earlier design uses thin metal tubes to connect the window to its content.',
    nextSeed(
      'seed-next',
      'seed 2',
      'Change the seed and compare the curves around the same layout.',
    ),
  ),
  'cybersigil-shape-lab': spike(
    'cybersigil-shape-lab',
    'The shape lab explores how individual chrome strokes can form a complete interface.',
    async (page, demo) => {
      await demo.click(page.getByTestId('mode-ui-composite'), {
        id: 'composite',
        narration: 'The composite view assembles the parts around a single window.',
        ready: () => page.getByTestId('ui-composite').waitFor(),
      });
    },
  ),
  catalog: {
    route: '/catalog',
    intro: 'The catalog keeps the earlier design experiments available for comparison.',
    action: async (page, demo) => {
      await demo.click(page.getByTestId('filter-slider'), {
        id: 'filter',
        narration: 'Choose sliders to compare just the different rail and handle designs.',
        ready: () => page.locator('[data-testid=filter-slider].active').waitFor(),
      });
    },
  },
};
