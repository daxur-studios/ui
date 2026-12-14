import { expect, test, type Page } from '@playwright/test';

const leg = (page: Page, id = 'DX 105') => page.locator('button[data-id="' + id + '"]');
const review = (page: Page) => page.getByRole('dialog', { name: /Review (move|resize)/ });
const apply = (page: Page) => review(page).getByRole('button', { name: 'Apply changes' });
const undo = (page: Page) => page.getByRole('button', { name: /Undo/ });
const time = (page: Page) => review(page).getByLabel('Proposed time UTC');
const simulate = (page: Page) => review(page).getByText('Simulate a schedule update');
const latest = (page: Page) => review(page).getByRole('button', { name: 'Review latest' });
/** Default detailed fleet scale in pixels per minute. */
const SCALE = 1.8;

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 900 });
  await page.goto('/gantt?review=1');
  await expect(page.getByRole('button', { name: 'Review moves' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(leg(page)).toBeVisible();
});

test('live warning includes the hidden booking, then a replacement resolves both flags and undo restores both', async ({
  page,
}, info) => {
  await page.getByLabel('Filter timeline').fill('DX 105');
  await expect(leg(page, 'DX 612')).toHaveCount(0);
  const bar = leg(page);
  await bar.hover();
  const box = (await bar.boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 40 * SCALE, box.y + box.height / 2, { steps: 5 });
  await expect(page.locator('output')).toContainText('New · DX 105 · Sam Dale · Busy · DX 612');
  await expect(page.locator('.invalid .ghost')).toHaveCount(1);
  await expect(bar).toContainText('08:30');
  await page.mouse.up();
  await expect(review(page)).toContainText('Existing · Pairing restriction');
  await expect(review(page)).toContainText('New · Sam Dale · Busy · DX 612');
  await expect(apply(page)).toBeDisabled();
  await expect(page.locator('.invalid .ghost')).toHaveCount(1);
  await expect(bar).toContainText('08:30');
  await info.attach('Live draft', { body: await page.screenshot(), contentType: 'image/png' });
  await review(page)
    .getByRole('button', { name: /Ada Ross \/ Ben Lee/ })
    .click();
  await expect(review(page)).toContainText('Ready to apply');
  await expect(page.locator('.invalid .ghost')).toHaveCount(0);
  await apply(page).click();
  await expect(bar).toBeFocused();
  await expect(bar).toContainText('07:50');
  await expect(page.locator('.ghost')).toHaveCount(0);
  await bar.click();
  await expect(page.locator('dialog[open]')).toContainText('Ben Lee');
  await page.keyboard.press('Escape');
  await undo(page).click();
  await expect(bar).toContainText('08:30');
  await bar.click();
  await expect(page.locator('dialog[open]')).toContainText('Sam Dale');
});

test('keyboard draft, explicit followers, slot recheck, exact times and one undo', async ({
  page,
}) => {
  const bar = leg(page);
  await bar.press('ArrowRight');
  await expect(page.locator('.ghost')).toHaveCount(1);
  await review(page)
    .getByRole('button', { name: /Ada Ross \/ Ben Lee/ })
    .press('Enter');
  await time(page).fill('09:30');
  await expect(review(page)).toContainText('must finish before DX 208');
  await expect(apply(page)).toBeDisabled();
  await review(page)
    .getByRole('button', { name: /Include DX 208/ })
    .press('Enter');
  await expect(review(page)).toContainText('overlaps Inspection');
  await expect(apply(page)).toBeDisabled();
  await expect(leg(page, 'DX 208')).toContainText('10:55');
  await time(page).fill('08:45');
  await expect(page.locator('[data-preview="DX 208"]')).toContainText('11:10');
  await expect(apply(page)).toBeEnabled();
  await apply(page).press('Enter');
  await expect(bar).toBeFocused();
  await expect(bar).toContainText('08:45');
  await expect(leg(page, 'DX 208')).toContainText('11:10');
  await undo(page).click();
  await expect(undo(page)).toBeDisabled();
  await expect(bar).toContainText('08:30');
  await expect(leg(page, 'DX 208')).toContainText('10:55');
});

test('move selected stages every member and Escape discards edits without losing selection', async ({
  page,
}) => {
  for (const id of ['DX 105', 'DX 208']) await leg(page, id).press('Control+Space');
  await page.getByRole('button', { name: 'Move selected' }).click();
  await expect(review(page)).toContainText('2 items');
  await time(page).fill('08:40');
  await expect(page.locator('.ghost')).toHaveCount(2);
  await review(page).getByLabel('Aircraft for DX 208').selectOption('G-AX02');
  await expect(review(page)).toContainText('Missing A321 qualification');
  await expect(apply(page)).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(review(page)).toHaveCount(0);
  await expect(page.locator('.ghost')).toHaveCount(0);
  await expect(leg(page)).toBeFocused();
  await expect(leg(page)).toContainText('08:30');
  await expect(undo(page)).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Clear selection' })).toContainText('2 selected');
});

test('on a narrow light screen the inspector can propose another aircraft and a complete crew', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/gantt?review=1&theme=light&t=510');
  await leg(page).click();
  await page.getByRole('button', { name: 'Propose move' }).click();
  await review(page).getByLabel('Aircraft for DX 105').selectOption('G-AX04');
  await expect(review(page)).toContainText('overlaps DX 503');
  await expect(apply(page)).toBeDisabled();
  await review(page).getByLabel('Aircraft for DX 105').selectOption('G-AX10');
  await time(page).fill('09:30');
  await expect(review(page)).toContainText('Missing A319 qualification');
  await expect(review(page).getByRole('button', { name: /swap/ }).first()).toBeVisible();
  await info.attach('Compact review', { body: await page.screenshot(), contentType: 'image/png' });
  expect(
    await review(page)
      .locator('.body')
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await review(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(undo(page)).toBeDisabled();
});

test('aircraft choices show slot impact and applying a two-seat swap follows the flight', async ({
  page,
}) => {
  const bar = leg(page);
  await bar.press('ArrowRight');
  const rows = review(page).getByLabel('Aircraft for DX 105');
  await expect(rows.locator('option[value="G-AX04"]')).toContainText('Occupied');
  await time(page).fill('09:20');
  await expect(rows.locator('option[value="G-AX04"]')).toContainText('Free · check crew');
  await rows.selectOption('G-AX04');
  await expect(apply(page)).toBeDisabled();
  await review(page)
    .getByRole('button', { name: /Mia Dean \/ Kit Park/ })
    .click();
  await apply(page).click();
  await expect(bar).toHaveAccessibleName(/09:20/);
  await expect(bar).toBeFocused();
  await bar.press('Enter');
  await expect(page.locator('dialog[open]')).toContainText('G-AX04');
  await expect(page.locator('dialog[open]')).toContainText('Mia Dean · Kit Park');
  await page.keyboard.press('Escape');
  await undo(page).click();
  await expect(bar).toHaveAccessibleName(/08:30/);
});

test('resize keeps the resource and refuses an inverted interval', async ({ page }) => {
  const bar = leg(page, 'DX 304');
  await bar.press('Shift+ArrowRight');
  await expect(review(page)).toContainText('Review resize');
  await expect(review(page).getByLabel('Aircraft for DX 304')).toHaveCount(0);
  await time(page).fill('08:00');
  await expect(apply(page)).toBeDisabled();
  await time(page).fill('10:45');
  await apply(page).click();
  await expect(bar).toHaveAccessibleName(/10:45/);
  await expect(leg(page, 'DX 305')).toHaveAccessibleName(/11:27/);
});

test('a competing hold survives recheck, a corrected move and undo', async ({ page }, info) => {
  const bar = leg(page);
  await bar.press('ArrowRight');
  await time(page).fill('09:20');
  await review(page).getByLabel('Aircraft for DX 105').selectOption('G-AX04');
  await review(page)
    .getByRole('button', { name: /Mia Dean \/ Kit Park/ })
    .click();
  await expect(apply(page)).toBeEnabled();
  await simulate(page).click();
  await review(page).getByRole('button', { name: 'Reserve proposed slot' }).click();
  await expect(review(page).getByRole('alert').first()).toContainText('G-AX04 reserved');
  await expect(review(page)).toContainText('09:20–10:50');
  await expect(apply(page)).toHaveCount(0);
  await expect(bar).toContainText('08:30');
  await info.attach('Another planner reserved the aircraft', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
  await latest(page).click();
  await expect(time(page)).toHaveValue('09:20');
  await expect(review(page)).toContainText('Mia Dean / Kit Park');
  await expect(review(page)).toContainText('overlaps Planner hold');
  await expect(apply(page)).toBeDisabled();
  await review(page).getByLabel('Aircraft for DX 105').selectOption('G-AX01');
  await review(page).getByRole('button', { name: 'Restore original crew' }).click();
  await review(page)
    .getByRole('button', { name: /Ada Ross \/ Ben Lee/ })
    .click();
  await apply(page).click();
  await expect(bar).toContainText('09:20');
  await undo(page).click();
  await expect(bar).toContainText('08:30');
  await bar.press('ArrowRight');
  await time(page).fill('09:20');
  await review(page).getByLabel('Aircraft for DX 105').selectOption('G-AX04');
  await expect(review(page)).toContainText('overlaps Planner hold');
});

for (const stage of ['checking', 'saving']) {
  test(
    'group refresh while ' + stage + ' retains the draft and requires a second decision',
    async ({ page }) => {
      const bar = leg(page, 'DX 304');
      const other = leg(page, 'DX 305');
      for (const item of [bar, other]) await item.press('Control+Space');
      await bar.press('ArrowRight');
      await time(page).fill('09:40');
      await simulate(page).click();
      await review(page).getByLabel('On next apply').selectOption(stage);
      await apply(page).click();
      await expect(latest(page)).toBeVisible();
      await expect(bar).toHaveAccessibleName(/09:20/);
      await expect(other).toHaveAccessibleName(/11:27/);
      await expect(time(page)).toHaveValue('09:40');
      await expect(page.locator('.ghost')).toHaveCount(2);
      await expect(review(page)).toContainText('11:52');
      await latest(page).press('Enter');
      await expect(review(page)).toContainText('11:47');
      await expect(bar).toHaveAccessibleName(/09:20/);
      await apply(page).press('Enter');
      await expect(bar).toBeFocused();
      await expect(bar).toHaveAccessibleName(/09:40/);
      await expect(other).toHaveAccessibleName(/11:47/);
      await expect(page.getByRole('button', { name: 'Clear selection' })).toContainText(
        '2 selected',
      );
      await undo(page).click();
      await expect(bar).toHaveAccessibleName(/09:20/);
      await expect(other).toHaveAccessibleName(/11:27/);
      await expect(undo(page)).toBeDisabled();
    },
  );
}

test('a compact stale review retains the draft and requires a fresh decision', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/gantt?review=1&theme=light&t=510');
  await leg(page).press('ArrowRight');
  await time(page).fill('07:50');
  await review(page)
    .getByRole('button', { name: /Ada Ross \/ Ben Lee/ })
    .click();
  await simulate(page).click();
  await review(page).getByRole('button', { name: 'Another planner moves DX 105' }).click();
  await expect(review(page)).toContainText('08:35');
  await expect(latest(page)).toBeInViewport();
  expect(
    await review(page)
      .locator('.body')
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await latest(page).click();
  await expect(time(page)).toHaveValue('07:50');
  await expect(review(page)).toContainText('Ada Ross / Ben Lee');
  await expect(apply(page)).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(leg(page)).toHaveAccessibleName(/08:35/);
});

test('a refresh during drag preserves pointer intent and cancellation keeps the newer flight', async ({
  page,
}) => {
  const bar = leg(page, 'DX 304');
  await page.getByRole('button', { name: 'Update on drag' }).click();
  await bar.hover();
  const box = (await bar.boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 20 * SCALE, box.y + box.height / 2, { steps: 6 });
  await expect(page.locator('output')).toContainText('Release to compare');
  await expect(bar).toHaveAccessibleName(/09:15/);
  await page.mouse.up();
  await expect(latest(page)).toBeVisible();
  await expect(bar).toHaveAccessibleName(/09:20/);
  await expect(time(page)).toHaveValue('09:35');
  await page.keyboard.press('Escape');
  await expect(review(page)).toHaveCount(0);
  await expect(bar).toBeFocused();
  await expect(bar).toHaveAccessibleName(/09:20/);
  await expect(undo(page)).toBeDisabled();
});

test('rejection keeps the draft and a lost reply can be reconciled exactly once', async ({
  page,
}) => {
  const bar = leg(page, 'DX 304');
  await bar.press('ArrowRight');
  await time(page).fill('09:40');
  await simulate(page).click();
  const scenario = review(page).getByLabel('On next apply');
  await scenario.selectOption('reject');
  await apply(page).click();
  await expect(review(page)).toContainText('Save rejected');
  await expect(time(page)).toHaveValue('09:40');
  await expect(bar).toHaveAccessibleName(/09:15/);
  await expect(undo(page)).toBeDisabled();
  await scenario.selectOption('lost');
  await apply(page).click();
  await expect(review(page)).toContainText('Save status unknown');
  await page.keyboard.press('Escape');
  await expect(review(page)).toBeVisible();
  await expect(bar).toHaveAccessibleName(/09:15/);
  await expect(time(page)).toBeDisabled();
  await expect(apply(page)).toHaveCount(0);
  await review(page).getByRole('button', { name: 'Check save result' }).click();
  await expect(bar).toBeFocused();
  await expect(bar).toHaveAccessibleName(/09:40/);
  await expect(page.locator('output')).toContainText('Confirmed locally');
  await undo(page).click();
  await expect(bar).toHaveAccessibleName(/09:15/);
  await expect(undo(page)).toBeDisabled();
});
