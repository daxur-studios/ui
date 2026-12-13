/** The game previews open in a fresh browser context with the same audio mix. */
const mode = async (page, demo, narration) =>
  demo.click(page.getByRole('button', { name: 'Light mode' }), {
    id: 'light',
    narration,
    ready: () => page.locator('ui-game-surface[data-mode="light"]').waitFor(),
  });

export const gamePages = {
  sigil: {
    route: '/game/sigil',
    intro:
      'Look at the hollow star above the title. Its curved metal branches also frame the sliders and buttons.',
    async action(page, demo) {
      await demo.click(page.getByRole('button', { name: /New sigil/ }), {
        id: 'regenerate',
        narration:
          'A new seed redraws the wings and their reflections. The controls stay in place.',
        ready: () => page.locator('canvas[uiMetal="crest"][data-painted="8"]').waitFor(),
      });
      await demo.click(page.getByRole('switch', { name: 'Mute all' }), {
        id: 'mute',
        narration: 'Mute all locks the four levels without losing the mix.',
        ready: () => page.locator('input[type=range]:disabled').first().waitFor(),
      });
      await demo.click(page.getByRole('button', { name: 'Reset' }), {
        id: 'restore',
        narration: 'Reset brings back the starting levels.',
        ready: () => page.locator('input[type=range]:enabled').first().waitFor(),
      });
      await mode(page, demo, 'In light mode the same metal sits on a pearl surface.');
    },
  },
  flight: {
    route: '/game/flight',
    intro: 'In Flight, the bend in each line marks the volume. Look at Music, just over halfway.',
    async action(page, demo) {
      const music = page.getByRole('slider', { name: 'Music', exact: true });
      const fin = page
        .locator('ui-game-level')
        .filter({ has: music })
        .locator('ellipse:last-child');
      const settled = async (opacity) =>
        page.waitForFunction(
          ([node, value]) => getComputedStyle(node).opacity === value,
          [await fin.elementHandle(), opacity],
        );
      await music.hover();
      await settled('1');
      await demo.capture({
        id: 'wave',
        narration: 'Hover over the bend and silver fins open around the orange marker.',
      });
      const box = await music.boundingBox();
      const y = box.y + box.height / 2;
      await page.mouse.move(box.x + box.width * 0.56, y);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.32, y, { steps: 12 });
      await page.mouse.up();
      await page.waitForFunction((node) => node.valueAsNumber < 35, await music.elementHandle());
      await demo.capture({
        id: 'volume',
        narration: 'Drag left to turn the music down. The other levels stay where they were.',
      });
      await demo.click(page.getByRole('button', { name: 'Apply' }), {
        id: 'apply',
        narration: 'Apply saves this mix in the current browser.',
        ready: async () => {
          await page.getByText('Saved on this device').waitFor();
          await settled('0');
        },
      });
      await mode(page, demo, 'The controls keep their values when you switch to daylight colours.');
    },
  },
  home: {
    route: '/',
    intro: 'The library opens with two designs for the same audio settings.',
    async action(page, demo) {
      await demo.click(page.getByRole('link', { name: /Cybersigil/ }), {
        id: 'sigil',
        narration: 'Choose the winged crest to see a panel made from procedural chrome.',
        ready: () => page.locator('demo-game canvas[uiMetal=crest][data-painted]').waitFor(),
      });
      await demo.click(page.getByRole('link', { name: 'Flight' }), {
        id: 'flight',
        narration:
          'Switch to Flight to compare a cleaner design with the same labels and settings.',
        ready: () => page.locator('ui-game-surface[data-skin=flight]').waitFor(),
      });
    },
  },
};
