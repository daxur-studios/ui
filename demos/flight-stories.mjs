/** Short, independently repeatable decisions for the flight planning presentation. */
const button = (page, name) => page.getByRole('button', { name, exact: true });
const bar = (page, code) => page.locator('button[data-id="' + code + '"]');
/** Fail on a missing result before the recorder spends a long time holding the pointer. */
const READY_MS = 5000;
const seen = (target) => () => target.waitFor({ timeout: READY_MS });
const selected = (page, code) =>
  seen(page.locator('button[data-id="' + code + '"][aria-pressed=true]'));
/** Default fleet scale, in CSS pixels per UTC minute. */
const SCALE = 1.8;
/** Move from aircraft two to four, including the stacked lane on three. */
const LANES = 3;
/** Vertical pitch of the ungrouped flight chart in CSS pixels. */
const LANE_HEIGHT = 76;
/** The trial plan leaves half an hour later. */
const DELAY = 30;

export const flightStories = {
  'gantt-access': {
    route: '/gantt/private',
    intro: 'If a jet is sitting empty, can we always sell a charter?',
    async walkthrough(page) {
      const dialog = page.getByRole('dialog');
      const option = (name) => dialog.getByRole('button').filter({ hasText: name });
      const release = bar(page, 'charter-1');
      const windows = page.getByRole('region', { name: 'Charter releases' });
      const remove = windows.getByRole('button', { name: 'Remove' }).first();
      const charter = bar(page, 'C31');
      const hold = bar(page, 'owner-5');
      await seen(hold)();
      return [
        {
          id: 'owner',
          target: hold,
          label: '6–7 Mar · Owner only',
          side: 'left',
          narration: 'Here the owner has reserved the weekend, even without an itinerary.',
        },
        {
          id: 'geneva',
          target: bar(page, 'F24'),
          label: 'Tuesday · Geneva',
          click: true,
          narration: 'For Tuesday, let’s free up jet three.',
          ready: seen(dialog.locator('.budget')),
        },
        {
          id: 'allowance',
          target: dialog.locator('.budget'),
          label: '1 h 40 min flying',
          narration: 'This member pays in flying hours. Geneva uses one hour and forty minutes.',
        },
        {
          id: 'switch',
          target: option('G-AV02'),
          label: 'Same flight · Jet 2',
          click: true,
          narration: 'Switching jets costs no extra hours.',
          ready: seen(option('G-AV02').filter({ hasText: 'Selected' })),
        },
        {
          id: 'save',
          target: button(page, 'Save trip'),
          label: 'Free up jet 3',
          click: true,
          narration: 'Save the move.',
          ready: seen(release),
        },
        {
          id: 'open',
          target: release,
          label: '2–4 Mar · Open',
          click: true,
          narration: 'Jet three now shows a charter window starting Tuesday.',
          ready: seen(remove),
        },
        {
          id: 'ledger',
          target: dialog.locator('.ledger').filter({ hasText: 'Aster' }),
          label: '1 h 20 min left',
          narration: 'The member still has an hour and twenty minutes left.',
        },
        {
          id: 'withdraw',
          target: remove,
          label: 'Withdraw 2–4 Mar',
          click: true,
          narration: 'What if we withdraw that first charter window?',
          ready: async () => {
            const starts = windows.getByLabel('From');
            await starts.nth(1).waitFor({ state: 'detached', timeout: READY_MS });
            return (await starts.inputValue()) === '2027-03-08';
          },
        },
        {
          id: 'apply',
          target: button(page, 'Save access'),
          label: 'Save the change',
          click: true,
          narration: 'Let’s see what happens to Paris.',
          ready: seen(page.getByRole('status').filter({ hasText: 'Access windows' })),
        },
        {
          id: 'paris',
          target: charter,
          label: 'Paris · 9 guests',
          click: true,
          narration: 'Open the Paris request for Tuesday.',
          ready: seen(option('No charter release')),
        },
        {
          id: 'closed',
          target: option('No charter release'),
          label: 'Free, but closed',
          narration: 'The jet is empty, but we no longer have permission to charter it.',
        },
        {
          id: 'cancel',
          target: button(page, 'Cancel'),
          label: 'Keep Paris open',
          click: true,
          narration: 'Leave the request open.',
          ready: () => dialog.waitFor({ state: 'hidden', timeout: READY_MS }),
        },
        {
          id: 'undo',
          target: button(page, 'Undo'),
          label: 'Restore release',
          click: true,
          narration: 'Undo just the change to access.',
          ready: seen(release),
        },
        {
          id: 'restored',
          target: release,
          label: 'Charter open again',
          narration: 'Paris can use jet three again. Geneva stays on jet two.',
        },
      ];
    },
  },
  'gantt-private': {
    route: '/gantt/private',
    intro: 'Can we fit a one-off charter into our three-jet fleet for March?',
    async walkthrough(page) {
      const charter = bar(page, 'C31');
      const shared = bar(page, 'F24');
      const dialog = page.getByRole('dialog');
      const option = (name) => dialog.getByRole('button').filter({ hasText: name });
      const status = (name) => seen(page.getByRole('status').filter({ hasText: name }));
      const save = button(page, 'Save trip');
      await seen(charter)();
      return [
        {
          id: 'charter',
          target: charter,
          label: 'Paris · 9 guests',
          narration: 'Nine guests want to fly to Paris on Tuesday.',
          click: true,
          ready: seen(option('Held by F24')),
        },
        {
          id: 'access',
          target: option('Shared fleet only'),
          label: 'Reserved for members',
          narration: 'Jet two is free, but only fractional owners can book it.',
        },
        {
          id: 'held',
          target: option('Held by F24'),
          label: 'Only charter jet',
          narration: 'Jet three can take charters. A Geneva trip holds it.',
        },
        {
          id: 'leave',
          target: button(page, 'Cancel'),
          label: 'Keep the request',
          narration: 'Leave Paris open for now.',
          click: true,
          ready: async () => {
            await dialog.waitFor({ state: 'hidden', timeout: READY_MS });
          },
        },
        {
          id: 'geneva',
          target: shared,
          label: 'Geneva · 6 guests',
          narration: 'Can we move the six guests going to Geneva?',
          click: true,
          ready: seen(option('G-AV02')),
        },
        {
          id: 'swap',
          target: option('G-AV02'),
          label: '8 seats · eligible',
          narration: 'Their fractional booking fits on jet two.',
          click: true,
          ready: seen(option('G-AV02').filter({ hasText: 'Selected' })),
        },
        {
          id: 'apply',
          target: save,
          label: 'Keep the same crew',
          narration: 'Save the aircraft change. The crew stays together.',
          click: true,
          ready: status('F24 updated · G-AV02'),
        },
        {
          id: 'return',
          target: charter,
          label: 'Recheck Paris',
          narration: 'Now open the charter again.',
          click: true,
          ready: seen(option('G-AV03').filter({ hasText: 'Available' })),
        },
        {
          id: 'choose',
          target: option('G-AV03'),
          label: '10 seats · available',
          narration: 'Jet three is free and seats all nine guests.',
          click: true,
          ready: seen(option('G-AV03').filter({ hasText: 'Selected' })),
        },
        {
          id: 'hold',
          target: save,
          label: 'Reserve the jet',
          narration: 'Reserve it for Paris.',
          click: true,
          ready: status('C31 updated · G-AV03'),
        },
        {
          id: 'result',
          target: charter,
          label: '2 crew seats open',
          narration: 'The aircraft is planned. We can assign both pilots later.',
        },
      ];
    },
  },
  'gantt-ranked': {
    route: '/gantt?continuity=1&q=G-AX02&t=480',
    intro: 'If we delay this round trip, how much extra flying would a change of aircraft cost?',
    async walkthrough(page) {
      const flight = bar(page, 'DX 304');
      const sheet = page.getByRole('dialog', { name: 'Review move' });
      const include = sheet.getByRole('button', { name: /Include DX 305/ });
      const option = (name) => sheet.getByRole('button', { name });
      const shorter = option(/1 · G-AX02 · 11:30/);
      const longer = option(/G-AX04 · 11:30/);
      const plan = sheet.getByRole('region', { name: 'Plan B' });
      /** From 09:15 to 11:30 UTC, leaving the original return in place until included. */
      const delay = 135;
      await seen(flight)();
      // Use the chart's precision gesture to bypass the 11:27 return edge at this zoom.
      await page.keyboard.down('Alt');
      return [
        {
          id: 'outbound',
          target: flight,
          label: 'Try 11:30 UTC',
          narration: 'Move the London departure to eleven thirty.',
          drag: { offset: { x: delay * SCALE } },
          beforeDrop: seen(page.locator('output').filter({ hasText: '11:30' })),
          ready: async () => {
            await page.keyboard.up('Alt');
            await seen(include)();
          },
        },
        {
          id: 'return',
          target: include,
          side: 'left',
          label: 'Keep the return with it',
          narration: 'Include the flight back from Paris. It moves by the same amount.',
          click: true,
          ready: seen(sheet.filter({ hasText: '13:42' })),
        },
        {
          id: 'search',
          target: button(page, 'Find alternatives'),
          side: 'left',
          label: 'Compare aircraft',
          narration: 'Look for options that also get the aircraft ready for tomorrow.',
          click: true,
          ready: seen(longer.filter({ hasText: 'Ferry 250 min' })),
        },
        {
          id: 'cost',
          target: longer,
          label: 'Change aircraft · 250 min',
          narration:
            'Switching to aircraft four adds two hundred and fifty minutes of positioning flights.',
        },
        {
          id: 'keep',
          target: shorter,
          label: 'Keep this aircraft · 80 min',
          narration: 'Keeping aircraft two takes just eighty. Preview that option.',
          click: true,
          ready: seen(plan.filter({ hasText: 'Added ferry · 80 min' })),
        },
        {
          id: 'tomorrow',
          target: plan.locator('.item').filter({ hasText: 'LHR → EDI' }),
          label: 'Tomorrow · London to Edinburgh',
          narration: 'One ferry gets the aircraft to Edinburgh before the first departure.',
        },
        {
          id: 'scope',
          target: plan.locator('.totals'),
          label: '170 minutes saved · Draft only',
          narration:
            'That saves a hundred and seventy flying minutes. Crew travel still needs checking.',
        },
      ];
    },
  },
  'gantt-options': {
    route: '/gantt?continuity=1&locations=1&t=270&q=G-AX02',
    intro: 'This aircraft finished yesterday in London. How will it reach Edinburgh?',
    async walkthrough(page) {
      const original = bar(page, 'DX 220');
      const sheet = page.getByRole('dialog', { name: 'Review move' });
      const plan = (name) => sheet.getByRole('region', { name: 'Plan ' + name });
      const ferry = bar(page, 'PF 1-1');
      const crew = sheet.getByRole('button', { name: /Lea King \/ Gus Bell/ });
      const copy = button(page, 'Compare schedules · Copy to B');
      const add = button(page, 'Add ferry · LHR → EDI');
      const assign = button(page, 'Assign Kai Wells / Robin Shaw');
      const apply = button(page, 'Apply plan B');
      /** Ten minutes leaves the revised arrival exactly at the start of the wash. */
      const shift = 10;
      await seen(original)();
      return [
        {
          id: 'gap',
          target: original,
          point: true,
          label: 'Edinburgh · Aircraft missing',
          narration: 'The first departure needs the aircraft in Edinburgh.',
        },
        {
          id: 'later',
          target: original,
          label: 'Try a 07:00 departure',
          narration: 'Try leaving ten minutes later.',
          drag: { offset: { x: shift * SCALE } },
          beforeDrop: seen(page.locator('output').filter({ hasText: '07:00' })),
          ready: seen(sheet.filter({ hasText: 'Missing A321 qualification' })),
        },
        {
          id: 'qualified',
          target: crew,
          side: 'left',
          label: 'Crew qualified for this aircraft',
          narration: 'First, fix a crew qualification issue with this pairing.',
          click: true,
          ready: seen(sheet.filter({ hasText: 'Crew checks passed' })),
        },
        {
          id: 'compare',
          target: copy,
          side: 'left',
          label: 'Keep A · Try a second plan',
          narration: 'Keep that change in plan A. Try another idea alongside it.',
          click: true,
          ready: seen(plan('B').filter({ hasText: 'Existing gap remains' })),
        },
        {
          id: 'missing',
          target: plan('A').locator('.totals'),
          label: 'A · One route gap',
          narration: 'The later departure still leaves the aircraft in London.',
        },
        {
          id: 'position',
          target: add,
          side: 'left',
          label: 'B · Fly to Edinburgh first',
          narration: 'In plan B, add a positioning flight from London.',
          click: true,
          ready: seen(plan('B').filter({ hasText: 'Crew needed' })),
        },
        {
          id: 'pair',
          target: assign,
          side: 'left',
          label: 'Assign the ferry crew',
          narration: 'Kai and Robin can cover the extra flight.',
          click: true,
          ready: seen(plan('B').filter({ hasText: 'Ready to apply' })),
        },
        {
          id: 'trade',
          target: plan('B').locator('.totals'),
          label: 'B · 80 minutes · No gap',
          narration: 'Eighty extra flying minutes close the gap.',
        },
        {
          id: 'apply',
          target: apply,
          side: 'left',
          label: 'Apply B only',
          narration: 'Apply the second plan.',
          click: true,
          ready: async () => {
            await seen(ferry)();
            await seen(
              page.locator(
                'button[data-id="DX 220"][aria-label*="07:00"]:not([aria-label*="Aircraft gap"])',
              ),
            )();
          },
        },
        {
          id: 'arrival',
          target: ferry,
          point: true,
          label: 'Arrives in Edinburgh at 06:45',
          narration: 'The aircraft arrives fifteen minutes before departure.',
        },
        {
          id: 'undo',
          target: page.getByRole('button', { name: /Undo/ }),
          label: 'Undo the whole plan',
          narration: 'One undo restores the original schedule and crew.',
          click: true,
          ready: async () => {
            await ferry.waitFor({ state: 'hidden', timeout: READY_MS });
            await seen(
              page.locator(
                'button[data-id="DX 220"][aria-label*="06:50"][aria-label*="Aircraft gap"]',
              ),
            )();
          },
        },
      ];
    },
  },
  'gantt-continuity': {
    route: '/gantt?continuity=1',
    intro: 'Aircraft four has an open slot. Can it take just the outbound flight to Paris?',
    async walkthrough(page) {
      const flight = bar(page, 'DX 304');
      const prior = bar(page, 'DX 503');
      const sheet = page.getByRole('dialog', { name: 'Review move' });
      const gap = sheet.locator('demo-ferry-preview');
      const dublin = gap.filter({ hasText: 'DUB → LHR' });
      const paris = gap.filter({ hasText: 'LHR → CDG' });
      const cancel = button(page, 'Cancel');
      await flight.waitFor();
      return [
        {
          id: 'from',
          target: flight,
          point: true,
          label: 'DX 304 · London to Paris',
          narration: 'This flight normally takes aircraft two to Paris.',
        },
        {
          id: 'previous',
          target: prior,
          point: true,
          label: 'Aircraft 04 · Lands in Dublin',
          narration: 'Aircraft four finishes in Dublin at nine eighteen.',
        },
        {
          id: 'try',
          target: flight,
          label: 'Try 09:45 on aircraft 04',
          narration: 'Try moving the London departure here, half an hour later.',
          drag: { offset: { x: DELAY * SCALE, y: LANES * LANE_HEIGHT } },
          beforeDrop: seen(page.locator('output').filter({ hasText: 'Missing flight DUB → LHR' })),
          ready: async () => {
            await seen(dublin.filter({ hasText: '27 min between flights' }))();
            await seen(paris.filter({ hasText: '09:52–11:12' }))();
            await seen(sheet.locator('button.apply:disabled'))();
          },
        },
        {
          id: 'short',
          target: dublin,
          side: 'left',
          label: 'Only 27 minutes',
          narration: 'That leaves just twenty seven minutes to get from Dublin to London.',
        },
        {
          id: 'return',
          target: paris.locator('.ends'),
          side: 'left',
          label: 'Aircraft 02 · Stranded in London',
          narration: 'And the original aircraft still needs to reach Paris for the return flight.',
        },
        {
          id: 'estimate',
          target: paris.locator('.ferry'),
          side: 'left',
          label: '09:52 to 11:12 · Unbooked',
          narration: 'A ferry could fit after the wash. The dashed line is only an estimate.',
        },
        {
          id: 'cancel',
          target: cancel,
          side: 'left',
          label: 'Discard this move',
          narration: 'Cancel the trial.',
          click: true,
          ready: async () => {
            await sheet.waitFor({ state: 'hidden', timeout: READY_MS });
            await seen(
              page.locator('button[data-id="DX 304"][aria-label*="09:15"][aria-label*="G-AX02"]'),
            )();
          },
        },
        {
          id: 'kept',
          target: flight,
          label: '09:15 · Still on aircraft 02',
          narration: 'The original flight stays in place. No ferry was booked.',
        },
      ];
    },
  },
  'gantt-positioning': {
    route: '/gantt?view=assignments&q=Ada&locations=1&t=360',
    intro: 'Who can cover the Amsterdam return without an extra trip?',
    async walkthrough(page) {
      const flight = bar(page, 'Captain/DX 105');
      const find = button(page, 'Find cover on board');
      const person = (name) => page.locator('button[data-person="' + name + '"]');
      const noor = person('Noor Hill');
      const robin = person('Robin Shaw');
      const ben = person('Ben Lee');
      const transfer = bar(page, 'transfer/Robin Shaw/DX 105');
      const draft = bar(page, 'draft/DX 105');
      const onward = bar(page, 'First officer/DX 208');
      const apply = button(page, 'Apply assignment');
      await flight.waitFor();
      return [
        {
          id: 'flight',
          target: flight,
          label: 'DX 105 · Amsterdam to London',
          narration: 'This flight needs a different crew pairing.',
          click: true,
          ready: seen(find),
        },
        {
          id: 'compare',
          target: find,
          label: 'Compare first officers',
          side: 'left',
          narration: 'Check where each person will be.',
          click: true,
          ready: seen(noor.filter({ hasText: '70m short' })),
        },
        {
          id: 'short',
          target: noor,
          label: 'Noor · 70 minutes short',
          narration:
            'Noor is free, but lands in London just twenty minutes before departure in Amsterdam.',
        },
        {
          id: 'robin',
          target: robin,
          label: 'Try Robin',
          narration: 'Robin could travel in from London.',
          click: true,
          ready: seen(transfer),
        },
        {
          id: 'travel',
          target: transfer,
          label: '07:00 to 08:30 · Estimate only',
          narration: 'The striped bar allows ninety minutes. No travel has been booked.',
        },
        {
          id: 'ben',
          target: ben,
          label: 'Ben · Already in Amsterdam',
          narration: 'Ben arrives in Amsterdam on the previous flight. Try him instead.',
          click: true,
          ready: async () => {
            await seen(draft.locator('b').filter({ hasText: 'DX 105' }))();
            await seen(page.locator('.itinerary').filter({ hasText: 'Ben Lee' }))();
            await bar(page, 'transfer/Ben Lee/DX 208').waitFor({
              state: 'detached',
              timeout: READY_MS,
            });
          },
        },
        {
          id: 'direct',
          target: draft,
          label: 'DX 105 · Arrives at 10:00',
          narration: 'Flying this leg gets Ben back to London at ten.',
        },
        {
          id: 'next',
          target: onward,
          label: 'Next departure · 10:55',
          narration: 'His next flight leaves from the same airport fifty five minutes later.',
        },
        {
          id: 'apply',
          target: apply,
          side: 'left',
          label: 'Assign Ben',
          narration: 'Confirm Ben for this flight.',
          click: true,
          ready: seen(
            page.locator('button[data-id="First officer/DX 105"][aria-label*="Ben Lee"]'),
          ),
        },
        {
          id: 'result',
          target: bar(page, 'First officer/DX 105'),
          label: 'Ben Lee · No extra transfer',
          narration: 'One crew change connects all three flights.',
        },
      ];
    },
  },
  'gantt-cover': {
    route: '/gantt?view=assignments&period=week&standby=1&t=0',
    intro: 'Can Robin cover the Amsterdam return without changing the rest of the week?',
    async walkthrough(page) {
      const sunday = bar(page, 'day/Robin Shaw/0');
      const slot = bar(page, 'gap/Robin Shaw/0');
      const choice = page.getByRole('button', { name: /DX 105.*Replace Sam Dale/ });
      const draft = bar(page, 'draft/DX 105');
      const booking = bar(page, 'First officer/DX 105');
      await sunday.filter({ hasText: '24h free' }).waitFor();
      return [
        {
          id: 'sunday',
          target: sunday,
          label: 'Robin Shaw · Sunday',
          narration: 'Robin is on standby. Open Sunday to see the hours.',
          click: true,
          ready: seen(slot),
        },
        {
          id: 'slot',
          target: slot,
          label: 'Find flights in this window',
          narration: 'Select the open shift to find flights that fit.',
          click: true,
          ready: seen(choice.filter({ hasText: 'Pairing restriction' })),
        },
        {
          id: 'choose',
          target: choice,
          label: 'DX 105 · Replace Sam',
          side: 'left',
          narration: 'The current pair has a restriction. Try Robin in Sam’s seat.',
          click: true,
          ready: seen(draft),
        },
        {
          id: 'preview',
          target: draft,
          label: 'Draft · 08:30 to 10:00',
          narration: 'The dashed flight shows where Robin would work.',
        },
        {
          id: 'checks',
          target: page.getByText('Checks passed · Preview only'),
          label: 'Pair checked',
          narration: 'The new pair passes the sample checks.',
        },
        {
          id: 'apply',
          target: button(page, 'Apply assignment'),
          label: 'Confirm one flight',
          side: 'left',
          narration: 'Apply just this assignment.',
          click: true,
          ready: seen(
            page.locator('button[data-id="First officer/DX 105"][aria-label*="Robin Shaw"]'),
          ),
        },
        {
          id: 'booked',
          target: booking,
          label: 'Flight ends at 10:00',
          narration: 'Robin returns to standby at ten.',
        },
        {
          id: 'week',
          target: button(page, 'Week'),
          label: 'Check the week',
          side: 'left',
          narration: 'Now check the rest of the week.',
          click: true,
          ready: async () => {
            await seen(sunday.filter({ hasText: '22h 30m free' }))();
            await seen(bar(page, 'day/Robin Shaw/1440').filter({ hasText: '24h free' }))();
          },
        },
        {
          id: 'result',
          target: sunday,
          label: 'One flight · Sunday only',
          narration: 'Sunday has one flight. The other six days are still open.',
        },
      ];
    },
  },
  'gantt-handoffs': {
    route: '/gantt?q=G-AX02',
    intro: 'These three legs connect on the schedule. Do the ground bookings agree?',
    async walkthrough(page) {
      const pos = bar(page, 'DX 220');
      const paris = bar(page, 'DX 304');
      const london = bar(page, 'DX 305');
      const dialog = page.getByRole('dialog');
      const fbo = dialog.getByText(/Arrival with North/);
      const airport = dialog.getByText(/departure handling booked at LFPB/);
      await pos.filter({ hasText: 'POS' }).waitFor();
      await london.waitFor();
      return [
        {
          id: 'ferry',
          target: pos,
          label: 'Ferry · No passengers',
          narration: 'The purple leg positions the aircraft in London.',
        },
        {
          id: 'passengers',
          target: paris,
          label: 'Passenger flight',
          narration: 'Passengers board here for Paris.',
        },
        {
          id: 'compare',
          target: button(page, 'Check handling'),
          label: 'Compare ground bookings',
          narration: 'Check the handling requests between flights.',
          click: true,
          ready: async () => {
            await seen(paris.filter({ hasText: 'FBO' }))();
            await seen(london.filter({ hasText: 'ICAO' }))();
            await seen(page.locator('path.attention').nth(1))();
          },
        },
        {
          id: 'handlers',
          target: paris,
          label: 'FBO · Check the handover',
          narration: 'Follow the first red arrow to the departure.',
          click: true,
          ready: seen(fbo),
        },
        {
          id: 'fbo',
          target: fbo,
          label: 'Same airport · Two handlers',
          side: 'left',
          narration: 'Different handlers are booked in London. Confirm the handover.',
        },
        {
          id: 'close',
          target: button(page, 'Close'),
          label: 'Return to the trip',
          narration: 'Now check the return leg.',
          click: true,
          ready: () => dialog.waitFor({ state: 'hidden' }),
        },
        {
          id: 'return',
          target: london,
          label: 'ICAO · Check the airport',
          narration: 'This warning is about the airport itself.',
          click: true,
          ready: seen(airport),
        },
        {
          id: 'airport',
          target: airport,
          label: 'LFPG ≠ LFPB',
          side: 'left',
          narration:
            'The departure service is booked at a different Paris airport. That needs a call.',
        },
      ];
    },
  },

  'gantt-standby': {
    route: '/gantt?view=crew&z=0&t=0',
    intro: 'Who is on call this week, and who already has flights?',
    async walkthrough(page) {
      const reserve = bar(page, 'C0004/0/standby');
      const duty = bar(page, 'C0001/0/duty');
      const first = bar(page, 'C0001/0/DX 104');
      const next = bar(page, 'C0001/0/DX 105');
      await reserve.filter({ hasText: '7 days' }).waitFor();
      await duty.waitFor();
      return [
        {
          id: 'alex',
          target: reserve,
          label: 'Alex Silva · 7 days on call',
          narration: 'Alex has a full week of standby, with no assigned flights.',
        },
        {
          id: 'maya',
          target: duty,
          label: 'Maya Chen · Sunday',
          narration: 'Open Maya’s first duty to see what it includes.',
          click: true,
          ready: seen(first),
        },
        {
          id: 'taxi',
          target: bar(page, 'C0001/0/Taxi to LHR'),
          label: '05:00 · Taxi',
          narration: 'Her day starts with a taxi at five.',
        },
        {
          id: 'first',
          target: first,
          label: '06:15 · First leg',
          narration: 'She flies out at six fifteen.',
        },
        {
          id: 'second',
          target: next,
          label: '08:30 · Return',
          narration: 'She is also assigned to the return at eight thirty.',
        },
      ];
    },
  },
  'gantt-sandbox': {
    route: '/gantt',
    intro: 'Can we try a different aircraft for both Paris flights?',
    async walkthrough(page) {
      const out = bar(page, 'DX 304'),
        back = bar(page, 'DX 305');
      const crew = button(page, 'Crew');
      const select = button(page, 'Select');
      const check = async (row, a, b) => {
        for (const [code, time] of [
          ['DX 304', a],
          ['DX 305', b],
        ])
          await seen(
            page.locator(
              'button[data-id="' +
                code +
                '"][aria-label*="' +
                row +
                '"][aria-label*="' +
                time +
                '"]',
            ),
          )();
      };
      await check('G-AX02', '09:15', '11:27');
      return [
        {
          id: 'select',
          target: select,
          label: 'Try a group move',
          narration: 'In this local sandbox, turn on Select.',
          click: true,
          ready: seen(select.and(page.locator('[aria-pressed=true]'))),
        },
        {
          id: 'out',
          target: out,
          label: '09:15 · Outbound',
          narration: 'Pick the flight to Paris.',
          click: true,
          ready: selected(page, 'DX 304'),
        },
        {
          id: 'back',
          target: back,
          label: '11:27 · Return',
          narration: 'Add the return leg.',
          click: true,
          ready: selected(page, 'DX 305'),
        },
        {
          id: 'move',
          target: out,
          label: 'Aircraft 04 · 30 min later',
          narration: 'Drag both down to aircraft four, half an hour later.',
          drag: { offset: { x: DELAY * SCALE, y: LANES * LANE_HEIGHT } },
          beforeDrop: async () => {
            for (const time of ['09:45', '11:57'])
              await seen(page.locator('[data-preview]').filter({ hasText: time }))();
          },
          ready: () => check('G-AX04', '09:45', '11:57'),
        },
        {
          id: 'gap',
          target: back,
          label: '11:57 · Same turnaround',
          narration: 'The gap between flights stays the same.',
        },
        {
          id: 'crew',
          target: crew,
          label: 'Check the crew',
          narration: 'Will the same crew work on this aircraft?',
          click: true,
          ready: async () => {
            await seen(out.filter({ hasText: 'Rating' }))();
            await seen(back.filter({ hasText: 'Rating' }))();
          },
        },
        {
          id: 'rating',
          target: out,
          label: 'Both legs · Missing A319 rating',
          narration: 'Both legs now have a qualification warning.',
        },
        {
          id: 'undo',
          target: page.getByRole('button', { name: /Undo/ }),
          label: 'Undo both legs',
          narration: 'Undo the whole experiment in one step.',
          click: true,
          ready: async () => {
            await check('G-AX02', '09:15', '11:27');
            await seen(out.filter({ hasText: 'Cleared' }))();
            await seen(back.filter({ hasText: 'Cleared' }))();
          },
        },
        {
          id: 'clear',
          target: out,
          label: 'Aircraft 02 · Restored',
          narration: 'Both flights are back on the original aircraft.',
        },
      ];
    },
  },
};
