import { flightStories } from './flight-stories.mjs';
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
  ...flightStories,
  ...gamePages,
  'gantt-calendar': {
    route: '/gantt?q=G-AX02',
    intro: 'Can we fit a fifteen minute inspection between eight and ten?',
    async walkthrough(page) {
      const control = (name) => page.getByRole('button', { name, exact: true });
      const morning = control('08:00 – 10:00');
      const report = page.getByRole('dialog', { name: 'Aircraft capacity' });
      const total = report.locator('.stats > div').filter({ hasText: '20 min' });
      const longest = report.locator('.stats > div').filter({ hasText: '10 min' });
      const wash = report.locator('.block').filter({ hasText: 'Wash · 08:20–09:05' });
      const gaps = report.locator('.chips');
      await page.locator('button[data-id="DX 304"]').filter({ hasText: '09:15' }).waitFor();
      return [
        {
          id: 'calendar',
          target: control('Calendar'),
          label: 'Choose the time window',
          narration: 'Open the calendar for this aircraft.',
          click: true,
          ready: () => morning.waitFor(),
        },
        {
          id: 'morning',
          target: morning,
          label: '08:00 to 10:00 UTC',
          narration: 'Choose eight to ten this morning.',
          click: true,
          ready: () =>
            page
              .getByRole('dialog')
              .getByRole('status')
              .filter({ hasText: '08:00 – 10:00' })
              .waitFor(),
        },
        {
          id: 'pin',
          target: control('Show in planner'),
          label: 'Keep these two hours',
          narration: 'Show those two hours without moving a flight.',
          click: true,
          ready: () => page.locator('.pinned').filter({ hasText: '08:00 – 10:00' }).waitFor(),
        },
        {
          id: 'capacity',
          target: control('Capacity'),
          label: 'Check capacity',
          narration: 'Check the capacity report.',
          click: true,
          ready: async () => {
            await total.waitFor();
            await longest.waitFor();
            await wash.waitFor();
            await gaps.getByText(/08:10–08:20/).waitFor();
            await gaps.getByText(/09:05–09:15/).waitFor();
          },
        },
        {
          id: 'total',
          target: total,
          label: '20 minutes in total',
          narration: 'Twenty minutes are unbooked. That sounds like enough.',
        },
        {
          id: 'wash',
          target: wash,
          label: 'Wash · 08:20 to 09:05',
          narration: 'But a wash splits that time in two.',
        },
        {
          id: 'before',
          target: gaps.getByText(/08:10–08:20/),
          label: '10 minutes before',
          narration: 'Ten minutes before the wash.',
        },
        {
          id: 'after',
          target: gaps.getByText(/09:05–09:15/),
          label: '10 minutes after',
          narration: 'And ten minutes after.',
        },
        {
          id: 'decision',
          target: longest,
          label: '15 minutes won’t fit',
          narration: 'Neither gap is long enough for the inspection.',
        },
      ];
    },
  },
  'gantt-grid': {
    route: '/gantt?q=G-AX02',
    intro: 'Does the same first officer cover all three flights on this aircraft?',
    async walkthrough(page) {
      const control = (name) => page.getByRole('button', { name, exact: true });
      const select = control('Select');
      const flight = page.locator('button[data-id="DX 304"]');
      const row = (code) => page.locator('tr[data-occurrence="DX ' + code + '"]');
      const checked = row('304').locator('input:checked');
      const inbound = row('220').getByText('Noor Hill');
      const outbound = row('304').getByText('Gus Bell');
      const back = row('305').getByText('Gus Bell');
      await flight.filter({ hasText: '09:15' }).waitFor();
      return [
        {
          id: 'select',
          target: select,
          label: 'Select flights',
          narration: 'Let’s mark the middle flight for reference.',
          click: true,
          ready: () => select.and(page.locator('[aria-pressed="true"]')).waitFor(),
        },
        {
          id: 'paris',
          target: flight,
          label: 'London to Paris',
          narration: 'That’s the nine fifteen to Paris.',
          click: true,
          ready: () => flight.and(page.locator('[aria-pressed="true"]')).waitFor(),
        },
        {
          id: 'grid',
          target: control('Grid'),
          label: 'Compare crew assignments',
          narration: 'Open the grid to see who’s assigned.',
          click: true,
          ready: async () => {
            await checked.waitFor();
            await inbound.waitFor();
            await outbound.waitFor();
            await back.waitFor();
          },
        },
        {
          id: 'first',
          target: inbound,
          label: 'First flight · Noor Hill',
          narration: 'Noor Hill is first officer on the flight into London.',
        },
        {
          id: 'second',
          target: outbound,
          label: 'Paris flight · Gus Bell',
          narration: 'On our selected flight, Gus Bell takes over.',
        },
        {
          id: 'third',
          target: back,
          label: 'Return · Gus Bell',
          narration: 'Gus also covers the return from Paris.',
        },
        {
          id: 'locate',
          target: control('Locate DX 304 on timeline'),
          label: 'Find the handover',
          narration: 'Use Locate to see where the crew changes.',
          click: true,
          ready: () => flight.locator('.current').waitFor(),
        },
        {
          id: 'handover',
          target: flight,
          label: 'Crew change · 09:15 flight',
          narration: 'The crew changes here, before the nine fifteen departure.',
        },
      ];
    },
  },
  'gantt-recovery': {
    route: '/gantt?review=1',
    intro: 'What happens if two planners move the same flight?',
    async walkthrough(page) {
      const flight = page.locator('button[data-id="DX 304"]');
      const arm = page.getByRole('button', { name: 'Update on drag' });
      const sheet = page.getByRole('dialog', { name: 'Review move' });
      const change = sheet.getByRole('alert').filter({ hasText: 'Another planner' });
      const proposed = sheet.locator('.to').filter({ hasText: '09:35' });
      /** Twenty minutes at the default detailed zoom. */
      const later = { offset: { x: 20 * 1.8 } };
      await flight.filter({ hasText: '09:15' }).waitFor();
      return [
        {
          id: 'arm',
          target: arm,
          label: 'Simulate a second planner',
          narration: 'Turn on a simulated update for the next drag.',
          click: true,
          ready: () => arm.and(page.locator('[aria-pressed="true"]')).waitFor(),
        },
        {
          id: 'original',
          target: flight,
          label: 'Paris · 09:15',
          narration: 'The Paris flight leaves at nine fifteen.',
          point: true,
        },
        {
          id: 'drag',
          target: flight,
          label: '09:15 → 09:35',
          narration: 'Move it twenty minutes later, to nine thirty five.',
          drag: later,
          beforeDrop: async () => {
            await page.locator('output').filter({ hasText: 'Release to compare' }).waitFor();
            await page.locator('[data-preview="DX 304"]').filter({ hasText: '09:35' }).waitFor();
          },
          ready: async () => {
            await change.filter({ hasText: '09:20' }).waitFor();
            await flight.filter({ hasText: '09:20' }).waitFor();
          },
        },
        {
          id: 'changed',
          target: change,
          side: 'left',
          label: 'Now booked · 09:20',
          narration: 'While we dragged, another planner booked nine twenty.',
        },
        {
          id: 'draft',
          target: proposed,
          side: 'left',
          label: 'Our draft · 09:35',
          narration: 'Our draft still says nine thirty five.',
        },
        {
          id: 'review',
          target: sheet.getByRole('button', { name: 'Review latest' }),
          side: 'left',
          label: 'Check the new schedule',
          narration: 'Review the change before deciding.',
          click: true,
          ready: async () => {
            await sheet.locator('.was').filter({ hasText: '09:20' }).waitFor();
            await proposed.waitFor();
            await sheet.getByText(/Ready to apply/).waitFor();
          },
        },
        {
          id: 'compare',
          target: sheet.getByRole('article', { name: 'DX 304' }),
          side: 'left',
          label: '09:20 → 09:35',
          narration: 'The difference is now fifteen minutes. The crew is available.',
        },
        {
          id: 'apply',
          target: sheet.getByRole('button', { name: 'Apply changes' }),
          side: 'left',
          label: 'Confirm our move',
          narration: 'Apply the revised move.',
          click: true,
          ready: async () => {
            await flight.filter({ hasText: '09:35' }).waitFor();
            await page.locator('output').filter({ hasText: 'Confirmed locally' }).waitFor();
          },
        },
        {
          id: 'accepted',
          target: flight,
          label: 'Confirmed · 09:35',
          narration: 'Nine thirty five is confirmed.',
        },
        {
          id: 'undo',
          target: page.getByRole('button', { name: /Undo/ }),
          label: 'Undo our move',
          narration: 'Undo just our change.',
          click: true,
          ready: () => flight.filter({ hasText: '09:20' }).waitFor(),
        },
        {
          id: 'restored',
          target: flight,
          label: 'Preserved · 09:20',
          narration: 'The other planner’s nine twenty booking is still there.',
        },
      ];
    },
  },
  'gantt-review': {
    route: '/gantt',
    intro: 'Can we leave Amsterdam forty minutes earlier?',
    async walkthrough(page) {
      const flight = page.locator('button[data-id="DX 105"]');
      const sheet = page.getByRole('dialog', { name: 'Review move' });
      const busy = page.locator('button[data-id="DX 612"]').filter({ hasText: '08:03' });
      const output = (hasText) => page.locator('output').filter({ hasText }).waitFor();
      /** Forty minutes at the initial 1.8 pixels per minute. Preview and drag share this offset. */
      const earlier = { offset: { x: -40 * 1.8 } };
      await flight.filter({ hasText: '08:30' }).waitFor();
      return [
        {
          id: 'review-mode',
          target: page.getByRole('button', { name: 'Review moves' }),
          label: 'Review moves',
          narration: 'Turn on Review moves to check the plan before applying it.',
          click: true,
          ready: () => output('Slot and crew checks on'),
        },
        {
          id: 'from',
          target: flight,
          label: 'DX 105 · 08:30',
          narration: 'This flight leaves at eight thirty.',
          point: true,
        },
        {
          id: 'to',
          target: flight,
          drag: earlier,
          label: '07:50 ← 08:30',
          narration: 'Drag it left to seven fifty.',
          beforeDrop: async () => {
            await output('Sam Dale · Busy · DX 612');
            await page.locator('[data-preview="DX 105"]').filter({ hasText: '07:50' }).waitFor();
            await busy.waitFor();
          },
          ready: async () => {
            await sheet.filter({ hasText: '2 conflicts' }).waitFor();
            await sheet.getByText('Existing · Pairing restriction').waitFor();
          },
        },
        {
          id: 'clash',
          target: busy,
          label: 'Sam busy until 08:03',
          narration: 'Sam is still on the Madrid flight until eight oh three.',
        },
        {
          id: 'review-crew',
          target: sheet.getByText(/New · Sam Dale · Busy · DX 612/),
          side: 'left',
          label: 'New · 13 min overlap',
          narration: 'That adds a thirteen minute overlap to an existing crew pairing problem.',
        },
        {
          id: 'choose-crew',
          target: sheet.getByRole('button', { name: /Ada Ross \/ Ben Lee/ }),
          label: 'Sam → Ben Lee',
          side: 'left',
          narration: 'Keep Ada and replace Sam with Ben Lee.',
          click: true,
          ready: async () => {
            await sheet.filter({ hasText: 'Ready to apply' }).waitFor();
            await sheet.getByText('Ada Ross / Ben Lee', { exact: true }).waitFor();
          },
        },
        {
          id: 'confirm',
          target: sheet.getByRole('button', { name: 'Apply changes' }),
          side: 'left',
          label: 'Apply both changes',
          narration: 'Both conflicts clear. Apply the new time and crew together.',
          click: true,
          ready: () => flight.filter({ hasText: '07:50' }).waitFor(),
        },
        {
          id: 'result',
          target: flight,
          label: 'DX 105 · 07:50',
          narration: 'The departure now reads seven fifty.',
        },
        {
          id: 'restore',
          target: page.getByRole('button', { name: /Undo/ }),
          label: 'Undo both changes',
          narration: 'One undo restores the original crew and departure.',
          click: true,
          ready: () => flight.filter({ hasText: '08:30' }).waitFor(),
        },
        {
          id: 'restored',
          target: flight,
          label: 'Restored · 08:30',
          narration: 'Back to eight thirty.',
        },
      ];
    },
  },
  'gantt-assignments': {
    route: '/gantt',
    intro: 'Follow the Amsterdam return flight, leaving at eight thirty on the first row.',
    async action(page, demo) {
      const button = (name) => page.getByRole('button', { name, exact: true });
      const flight = page.locator('[data-id="DX 105"]');
      const visible = (target) => () => target.waitFor();
      await demo.click(button('Crew'), {
        id: 'flags',
        narration:
          'The crew view flags a pairing problem on that flight. The flight just before it is clear.',
        ready: visible(flight.filter({ hasText: 'Pairing' })),
      });
      await demo.click(flight, {
        id: 'pair',
        narration: 'Ada and Sam are assigned together. We can change either seat.',
        ready: visible(page.getByRole('dialog').filter({ hasText: 'Ada Ross · Sam Dale' })),
      });
      const ben = page.getByRole('button', { name: /Ben Lee Available/ });
      await demo.click(button('Change crew'), {
        id: 'compare',
        narration:
          'The outline shows our flight. Solid blocks show other bookings. Ben has a gap between his two flights.',
        ready: visible(ben),
      });
      await demo.click(ben, {
        id: 'draft',
        narration:
          'Choosing Ben clears the warning. We can still cancel before applying the change.',
        ready: visible(page.getByText('Schedule checks passed', { exact: true })),
      });
      await demo.click(button('Apply assignment'), {
        id: 'apply',
        narration: 'The Amsterdam flight now passes the checks in this sample schedule.',
        ready: visible(flight.filter({ hasText: 'Cleared' })),
      });
      const booking = page.locator('[data-id="First officer/DX 105"]');
      await demo.click(button('Flight assignments'), {
        id: 'team',
        narration:
          'Now the rows are people. Ben is on the second row, with the return flight between his other two bookings.',
        ready: visible(booking),
      });
      await demo.click(page.getByRole('button', { name: /Undo/ }), {
        id: 'undo',
        narration:
          'Undo removes the flight from Ben’s row and restores the pairing warning on Ada’s row.',
        ready: visible(page.locator('[data-id="Captain/DX 105"] .issue')),
      });
    },
  },
  'gantt-crewing': {
    route: '/gantt',
    intro:
      'Blue flights carry customers. The purple flight on the second row is positioning the aircraft. Bright corners mark edges you can trim.',
    async action(page, demo) {
      const button = (name) => page.getByRole('button', { name, exact: true });
      const visible = (selector) => () => page.locator(selector).first().waitFor();
      await demo.click(button('Tasks'), {
        id: 'tasks',
        narration:
          'In Tasks, red and green show what needs attention. The positioning label stays on the flight.',
        ready: visible('.ticket.alert'),
      });
      await demo.click(button('Crewing'), {
        id: 'crew',
        narration: 'Crewing opens the team linked to these flights.',
        ready: visible('demo-assignment-board'),
      });
      await demo.click(button('Sample roster'), {
        id: 'sample-roster',
        narration:
          'The larger roster puts one person on each row. Follow Maya from her taxi to her last flight. The thin line underneath spans the entire duty.',
        ready: visible('[data-id="C0001/0/DX 104"]'),
      });
      await demo.click(page.locator('[data-id="C0004/0/standby"]'), {
        id: 'reserve',
        narration: 'Alex is on call. The details show that this assignment covers seven days.',
        ready: visible('dialog[open]'),
      });
      await demo.click(button('Show week'), {
        id: 'week',
        narration: 'Zoom out to compare daily duties against the whole standby period.',
        ready: visible('[data-id="C0001/0/duty"]'),
      });
      await page.getByLabel('Find crew').fill('C5000');
      await demo.click(button('Next match'), {
        id: 'find',
        narration:
          'A staff number takes us straight to the last person in this sample of five thousand. The address now remembers the view.',
        ready: async () => {
          await page.locator('[data-person="C5000"].match').waitFor();
          await page.waitForURL((url) => url.searchParams.get('focus') === 'C5000');
        },
      });
      await demo.click(button('Reset view'), {
        id: 'reset',
        narration: 'Reset brings us back to the first person and the original shift time.',
        ready: visible('[data-id="C0001/0/Taxi to LHR"]'),
      });
    },
  },
  'gantt-lenses': {
    route: '/gantt',
    intro: 'Follow the Amsterdam flight in the top row. It should reach London at ten.',
    async action(page, demo) {
      const button = (name) => page.getByRole('button', { name, exact: true });
      const flight = page.locator('[data-id="DX 105"]');
      const tap = (name, id, narration, ready) =>
        demo.click(button(name), { id, narration, ready });
      const selected = (name) => () =>
        button(name).and(page.locator('[aria-pressed=true]')).waitFor();
      await tap(
        'Tracking',
        'bracket',
        'The upper bracket is the schedule. The lower one is the tracking estimate. It reaches eleven, five minutes into the next flight.',
        () => flight.filter({ hasText: '+60m' }).waitFor(),
      );
      await tap(
        'Mini bar',
        'mini',
        'The second design uses a narrow bar for the whole estimated flight. The bright tip marks arrival.',
        selected('Mini bar'),
      );
      await tap(
        'Delta',
        'delta',
        'The third design draws an arrow for just the difference. An hour late is easy to spot.',
        selected('Delta'),
      );
      await tap(
        'Mock DX 105 ETA',
        'report',
        'A new sample report brings arrival forward to ten twenty. The arrow shrinks. The schedule stays put.',
        () => flight.filter({ hasText: '+20m' }).waitFor(),
      );
      await tap(
        'Tasks',
        'tasks',
        'Switch to tasks. Two checks are still open on the Amsterdam flight. Green ticks mark completed lists.',
        () => flight.filter({ hasText: '2 open' }).waitFor(),
      );
      await demo.click(flight, {
        id: 'list',
        narration:
          'Open the flight to see what is missing. Here, the load sheet and dispatch release are outstanding.',
        ready: () =>
          page
            .getByRole('dialog')
            .getByText(/Open · Load/)
            .waitFor(),
      });
      await button('Close').click();
      await tap(
        'Crew',
        'crew',
        'Crew shows a pairing restriction on the first row, and a missing aircraft qualification on the second.',
        () => flight.filter({ hasText: 'Pairing' }).waitFor(),
      );
      await tap(
        'Flags only',
        'flags',
        'Filter to just the flagged flights. These are fictional alerts for the team to review.',
        selected('Flags only'),
      );
      await button('Saved views').click();
      await page.getByLabel('View name').fill('Crew review');
      await tap(
        'Save view',
        'save',
        'Save this view in the browser to return to the same checks, filters, and zoom.',
        () => button('Load Crew review').waitFor(),
      );
    },
  },
  'gantt-rows': {
    route: '/gantt',
    intro:
      'Let’s put two flights on different aircraft into one selection, and rearrange the schedule around them.',
    async action(page, demo) {
      const order = page.getByLabel('Row order');
      const leg = (id) => page.locator('[data-id="' + id + '"]');
      const grip = (id) => page.getByLabel('Reorder ' + id, { exact: true });
      await leg('DX 105').click({ modifiers: ['Control'] });
      await leg('DX 220').click({ modifiers: ['Control'] });
      await order.selectOption('grouped');
      await page.locator('.fold strong').nth(1).waitFor();
      await demo.capture({
        id: 'types',
        narration:
          'Group by type brings similar aircraft together. The green check marks show where the selected flights are.',
      });
      await demo.click(page.getByLabel('Collapse A320'), {
        id: 'fold',
        narration: 'Fold away the first group. One flight is hidden, but both are still selected.',
        ready: () => page.getByLabel('Clear selection').filter({ hasText: '1 hidden' }).waitFor(),
      });
      await grip('G-AX05').hover();
      await page.mouse.down();
      await grip('G-AX02').hover({ force: true });
      await page.locator('.drop i').waitFor();
      await demo.capture({
        id: 'lift',
        narration: 'Drag the grip next to Madrid. The line shows where the whole row will land.',
      });
      await page.mouse.up();
      await page.locator('.resource b').first().filter({ hasText: 'G-AX05' }).waitFor();
      await demo.capture({
        id: 'land',
        narration:
          'Madrid now sits above Edinburgh. All the flight times and aircraft assignments stay the same.',
      });
      await demo.click(page.getByLabel('Next selected'), {
        id: 'find',
        narration:
          'Next selected brings the hidden flight back into view, alongside the other selection.',
        ready: () => leg('DX 105').locator('.current').waitFor(),
      });
      await demo.click(page.getByText('Selected only', { exact: true }), {
        id: 'restore',
        narration: 'Leave this view and the same group is folded. Madrid is still at the top.',
        ready: () => page.getByLabel('Expand A320').waitFor(),
      });
      await page.getByRole('button', { name: 'Video', exact: true }).click();
      await order.selectOption('manual');
      await grip('V1').press('ArrowUp');
      await page.locator('.resource b').first().filter({ hasText: 'V1' }).waitFor();
      await demo.capture({
        id: 'tracks',
        narration:
          'In the video editor, choose manual order. Here the up arrow moved the footage above the titles.',
      });
    },
  },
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
