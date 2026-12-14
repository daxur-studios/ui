import { test, expect, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const bar = (page: Page, id: string) => page.locator('button[data-id="' + id + '"]');
const candidate = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Candidates' }).getByRole('button', { name: new RegExp(name) });
test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 930 });
});

test('repair a pairing, respect hidden bookings, and undo from the linked roster', async ({
  page,
}, info) => {
  await page.goto('/gantt?lens=Crew&issues=1');
  const leg = bar(page, 'DX 105');
  await leg.click();
  await button(page, 'Change crew').click();
  await expect(button(page, 'Apply assignment')).toBeDisabled();
  await expect(candidate(page, 'Sam Dale')).toBeDisabled();
  await expect(candidate(page, 'Ray Lin')).toContainText('Outside');
  await expect(candidate(page, 'Bea Cook')).toContainText('Busy · DX 721');
  await expect(candidate(page, 'Bea Cook')).toBeDisabled();
  await info.attach('Candidate availability', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
  await candidate(page, 'Ben Lee').click();
  await button(page, 'Apply assignment').click();
  await expect(leg).toHaveCount(0);
  await button(page, 'Flight assignments').click();
  await expect(bar(page, 'First officer/DX 105')).toHaveAccessibleName(/Ben Lee.*Cleared/);
  await info.attach('Assignments', { body: await page.screenshot(), contentType: 'image/png' });
  await page.getByRole('button', { name: /Undo/ }).click();
  await expect(bar(page, 'First officer/DX 105')).toHaveCount(0);
  await expect(bar(page, 'Captain/DX 105')).toHaveAccessibleName(/Pairing restriction/);
  await button(page, 'Flights').click();
  await expect(leg).toHaveAccessibleName(/Pairing/);
});

test('search a replacement across roles, go back to a leg and keep other occurrences independent', async ({
  page,
}) => {
  await page.goto('/gantt?view=crew');
  await button(page, 'Flight assignments').click();
  await expect(bar(page, 'Captain/DX 220').locator('.issue')).toHaveCount(0);
  await bar(page, 'Captain/DX 220').click();
  await button(page, 'Change crew').click();
  await expect(candidate(page, 'Noor Hill')).toContainText('Missing A321 qualification');
  await candidate(page, 'Robin Shaw').click();
  await page.getByRole('button', { name: /Captain Lea King/ }).click();
  await candidate(page, 'Kai Wells').click();
  await button(page, 'Apply assignment').click();
  await page.keyboard.press('Control+f');
  const find = page.getByLabel('Search all bars');
  await find.fill('Robin Shaw');
  await find.press('Enter');
  const leg = bar(page, 'First officer/DX 220');
  await expect(leg).toHaveAccessibleName(/Robin Shaw.*Cleared/);
  await expect(leg.locator('.located')).toBeInViewport();
  await find.press('Escape');
  await leg.click();
  await expect(page.getByRole('dialog')).toContainText('Kai Wells · Robin Shaw');
  await button(page, 'Show in fleet').click();
  await expect(bar(page, 'DX 220')).toHaveAccessibleName(/Cleared/);
  await button(page, 'Flight assignments').click();
  await button(page, 'Next day').click();
  await page.getByLabel('Filter team').fill('Noor Hill');
  await expect(bar(page, 'First officer/1/DX 220')).toHaveAccessibleName(
    /Noor Hill.*Missing A321 qualification/,
  );
});

test('find reveals an unloaded flight through a filter and opens the same day in the fleet', async ({
  page,
}) => {
  await page.goto('/gantt?view=assignments&q=Ada&issues=1');
  await expect(bar(page, 'Captain/DX 105')).toBeVisible();
  await page.keyboard.press('Control+f');
  const search = page.getByLabel('Search all bars');
  await page.getByLabel('Find from date').fill('2027-01-01');
  await search.fill('DX 514');
  await search.press('Enter');
  const distant = bar(page, 'Captain/19/DX 514');
  await expect(distant.locator('.located')).toBeInViewport();
  await search.press('Escape');
  await expect(distant).toHaveCount(0);
  await expect(page.getByLabel('Filter team')).toHaveValue('Ada');
  await button(page, 'Flags only').click();
  await page.getByLabel('Filter team').fill('Luis Cruz');
  await distant.click();
  await button(page, 'Show in fleet').click();
  await expect(bar(page, '19/DX 514')).toBeInViewport();
});

test('mobile draft can be cancelled and a shared link restores the team filter', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/gantt?view=assignments&theme=light&t=490');
  const filter = page.getByLabel('Filter team');
  await filter.fill('Ada Ross');
  await bar(page, 'Captain/DX 105').click();
  await button(page, 'Change crew').click();
  await page.getByLabel('Filter candidates').fill('Robin');
  await candidate(page, 'Robin Shaw').click();
  await expect(button(page, 'Apply assignment')).toBeEnabled();
  const dialog = page.getByRole('dialog');
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy();
  await info.attach('Phone draft', { body: await page.screenshot(), contentType: 'image/png' });
  await page.keyboard.press('Escape');
  await expect(bar(page, 'Captain/DX 105')).toHaveAccessibleName(/Pairing/);
  await expect(page.getByRole('button', { name: /Undo/ })).toBeDisabled();
  await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe('Ada Ross');
  await page.reload();
  await expect(filter).toHaveValue('Ada Ross');
  await expect(bar(page, 'Captain/DX 105')).toBeVisible();
});

test('a shifted flight survives switching examples and undoes in order', async ({ page }) => {
  await page.goto('/gantt?lens=Crew');
  const leg = bar(page, 'DX 105');
  await leg.click();
  await button(page, 'Change crew').click();
  await candidate(page, 'Ben Lee').click();
  await button(page, 'Apply assignment').click();
  await expect(leg).toHaveAccessibleName(/Cleared/);
  await leg.press('ArrowRight');
  await button(page, 'Video').click();
  await expect(page.getByRole('button', { name: /Undo/ })).toBeDisabled();
  await button(page, 'Flights').click();
  await button(page, 'Crew').click();
  await expect(leg).toHaveAccessibleName(/08:35.*Cleared|Cleared.*08:35/);
  await page.getByRole('button', { name: /Undo/ }).click();
  await expect(leg).toHaveAccessibleName(/08:30.*Cleared|Cleared.*08:30/);
  await page.getByRole('button', { name: /Undo/ }).click();
  await expect(leg).toHaveAccessibleName(/Pairing/);
});
test('a flight move creates a double booking across aircraft and undo clears both alerts', async ({
  page,
}) => {
  await page.goto('/gantt?lens=Crew');
  const arrival = bar(page, 'DX 220'),
    departure = bar(page, 'DX 105');
  for (const leg of [arrival, departure]) {
    await leg.click();
    await button(page, 'Change crew').click();
    await candidate(page, 'Robin Shaw').click();
    await button(page, 'Apply assignment').click();
    await expect(leg).toHaveAccessibleName(/Cleared/);
  }
  for (let i = 0; i < 4; i++) await departure.press('ArrowLeft');
  await expect(departure).toHaveAccessibleName(/08:10/);
  await expect(arrival).toHaveAccessibleName(/Cleared/);
  await departure.press('ArrowLeft');
  await expect(departure).toHaveAccessibleName(/Busy · DX 220/);
  await expect(arrival).toHaveAccessibleName(/Busy · DX 105/);
  await button(page, 'Flight assignments').click();
  await button(page, 'Flags only').click();
  await expect(bar(page, 'Captain/DX 220')).toHaveCount(0);
  await expect(bar(page, 'First officer/DX 220')).toHaveAccessibleName(/Busy · DX 105/);
  await page.getByRole('button', { name: /Undo/ }).click();
  await expect(bar(page, 'First officer/DX 220')).toHaveCount(0);
  await button(page, 'Flights').click();
  await expect(arrival).toHaveAccessibleName(/Cleared/);
  await expect(departure).toHaveAccessibleName(/Cleared/);
});
