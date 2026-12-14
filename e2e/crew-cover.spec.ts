import { test, expect, type Page } from '@playwright/test';

const week = '/gantt?view=assignments&standby=1&period=week&t=0';
const bar = (p: Page, id: string) => p.locator('button[data-id="' + id + '"]');
const person = (p: Page, id: string) => p.locator('button[data-person="' + id + '"]');
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
const robin = 'Robin Shaw';
const slot = 'gap/' + robin + '/0';
const sunday = 'day/' + robin + '/0';
const flight = 'First officer/DX 105';
const preview = 'draft/DX 105';
const choice = (p: Page) => p.getByRole('button', { name: /DX 105.*Replace Sam Dale/ });

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 936 });
});

test('reserve week, slot, proposal and confirmed seat share one occurrence and undo', async ({
  page,
}) => {
  await page.goto(week);
  await expect(bar(page, sunday)).toContainText('24h free');
  await expect(bar(page, 'day/Ray Lin/7200')).toContainText('Off duty');
  await bar(page, sunday).click();
  await bar(page, slot).click();
  await expect(choice(page)).toContainText('Pairing restriction');
  await choice(page).click();
  await expect(bar(page, preview)).toHaveAccessibleName(/Robin Shaw.*Draft/);
  await expect(bar(page, slot)).toHaveAccessibleName(/00:00–08:30/);
  await expect(bar(page, flight)).toHaveCount(0);
  await button(page, 'Apply assignment').click();
  await expect(bar(page, flight)).toBeFocused();
  await expect(bar(page, flight)).toHaveAccessibleName(/Robin Shaw.*Cleared/);
  await expect(bar(page, 'gap/Robin Shaw/600')).toContainText('10:00–24:00');
  await button(page, 'Week').click();
  await expect(bar(page, sunday)).toContainText('1 flight');
  await expect(bar(page, sunday)).toContainText('22h 30m free');
  await expect(bar(page, 'day/Robin Shaw/1440')).toContainText('24h free');
  await button(page, '↶ Undo').click();
  await expect(bar(page, sunday)).toContainText('24h free');
  await button(page, 'Flights').click();
  await bar(page, 'DX 105').click();
  await button(page, 'Change crew').click();
  await expect(page.getByRole('group', { name: 'Seat to replace' })).toContainText('Sam Dale');
});

test('flight-first review includes hidden conflicts and saves both replacements in one edit', async ({
  page,
}) => {
  await page.goto('/gantt?view=assignments&q=Ada&issues=1');
  await bar(page, 'Captain/DX 105').click();
  await button(page, 'Find cover on board').click();
  await expect(button(page, 'Apply assignment')).toBeDisabled();
  await expect(person(page, 'Gus Bell')).toBeDisabled();
  await expect(person(page, 'Gus Bell')).toContainText('Missing A320');
  await expect(person(page, 'Bea Cook')).toContainText('Busy · DX 721');
  await expect(person(page, 'Bea Cook')).toBeDisabled();
  await bar(page, 'First officer/DX 208').click();
  await expect(page.getByRole('group', { name: 'Review crew' })).toContainText('Choose a name');
  await expect(button(page, 'Apply assignment')).toBeDisabled();
  await person(page, 'Ben Lee').click();
  await expect(bar(page, preview)).toHaveAccessibleName(/Ben Lee/);
  await page.getByRole('button', { name: /Captain Ada Ross/ }).click();
  await person(page, 'Kai Wells').click();
  await expect(bar(page, preview)).toHaveAccessibleName(/Kai Wells/);
  await button(page, 'Apply assignment').click();
  await expect(bar(page, 'Captain/DX 105')).toHaveAccessibleName(/Kai Wells.*Cleared/);
  await button(page, 'Flights').click();
  await bar(page, 'DX 105').click();
  await button(page, 'Change crew').click();
  await expect(page.getByRole('group', { name: 'Seat to replace' })).toContainText('Kai Wells');
  await expect(page.getByRole('group', { name: 'Seat to replace' })).toContainText('Ben Lee');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Undo/ }).click();
  await button(page, 'Crew').click();
  await expect(bar(page, 'DX 105')).toHaveAccessibleName(/Pairing/);
});

test('keyboard cancel returns to the gap without saving and a short gap offers no partial leg', async ({
  page,
}) => {
  await page.goto('/gantt?view=assignments&q=Ben');
  const opening = bar(page, 'gap/Ben Lee/465');
  await opening.press('Enter');
  await choice(page).press('Enter');
  await expect(bar(page, preview)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(opening).toBeFocused();
  await expect(button(page, '↶ Undo')).toBeDisabled();
  await expect(opening).toContainText('07:45–10:55');
  await page.getByLabel('Filter team').fill('Ada');
  await bar(page, 'gap/Ada Ross/465').click();
  await expect(page.getByRole('dialog')).toContainText('No flights fit');
});

test('phone can check and assign on another date with the standby filter preserved', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(week + '&theme=light');
  await button(page, 'Next day').click();
  await expect.poll(() => new URL(page.url()).searchParams.get('t')).toBe('1440');
  await page.reload();
  await expect(button(page, 'Standby team')).toHaveAttribute('aria-pressed', 'true');
  await bar(page, 'day/Robin Shaw/1440').click();
  await bar(page, 'gap/Robin Shaw/1440').click();
  await choice(page).click();
  await expect(bar(page, 'draft/1/DX 105')).toContainText('Draft');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await button(page, 'Apply assignment').click();
  await expect(bar(page, 'First officer/1/DX 105')).toContainText('DX 105');
  await button(page, 'Previous day').click();
  await expect(bar(page, slot)).toContainText('00:00–24:00');
});
