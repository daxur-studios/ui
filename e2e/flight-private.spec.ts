import { test, expect, type Page } from '@playwright/test';

const cell = (p: Page, id: string) => p.locator('[data-id="' + id + '"]');
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
const choice = (p: Page, name: string) =>
  p.getByRole('dialog').getByRole('button').filter({ hasText: name });
test.beforeEach(async ({ page }) => {
  await page.goto('/gantt/private');
  await expect(cell(page, 'C31')).toBeVisible();
});
test('a flexible booking can release the only charter jet without changing crew', async ({
  page,
}) => {
  await cell(page, 'C31').click();
  await expect(choice(page, 'Sole owner only')).toBeDisabled();
  await expect(choice(page, 'Shared fleet only')).toBeDisabled();
  await expect(choice(page, 'Held by F24')).toBeDisabled();
  await button(page, 'Cancel').click();
  await cell(page, 'F24').click();
  await choice(page, 'G-AV02').click();
  await button(page, 'Save trip').click();
  await expect(cell(page, 'Lea-1')).toContainText('F24');
  await cell(page, 'C31').click();
  await choice(page, 'G-AV03').click();
  await expect(choice(page, 'Kai West')).toBeDisabled();
  await expect(choice(page, 'Lea King')).toContainText('Flying F24');
  await choice(page, 'Mia Dean').click();
  await button(page, 'Save trip').click();
  await expect(cell(page, 'C31')).toContainText('1 open');
  await expect(cell(page, 'Mia-1')).toContainText('C31');
  await button(page, 'Undo').click();
  await expect(cell(page, 'Mia-1')).toContainText('Flying');
  await expect(cell(page, 'C31')).toContainText('2 open');
});
test('changing one leg leaves the return and duty untouched', async ({ page }) => {
  await cell(page, 'O12').focus();
  await page.keyboard.press('Enter');
  await choice(page, 'Lea King').click();
  await button(page, 'Save trip').click();
  await expect(cell(page, 'Lea-0')).toContainText('Flying');
  await expect(cell(page, 'Lea-3')).toContainText('O12');
  await cell(page, 'O12').click();
  await choice(page, 'NCE → FAB').click();
  await expect(choice(page, 'Lea King')).toHaveAttribute('aria-pressed', 'true');
});
test('range and daily changes block conflicting bookings atomically', async ({ page }) => {
  await cell(page, 'Lea-0').click();
  await page.getByLabel('Duty type').selectOption('Training');
  await expect(button(page, 'Save duty')).toBeDisabled();
  await expect(page.getByRole('alert')).toContainText('O12');
  await button(page, 'Availability range').click();
  await page.getByLabel('Through').fill('2027-03-04');
  await page.getByLabel('Coverage').selectOption('Away');
  await expect(button(page, 'Save availability')).toBeDisabled();
  await expect(page.getByRole('alert')).toContainText('F24');
  await button(page, 'Cancel').click();
  await expect(cell(page, 'Lea-2')).toContainText('Available');
  await expect(button(page, 'Undo')).toBeDisabled();
});
test('set coverage, then duty, then assign the new officer', async ({ page }) => {
  await cell(page, 'Kai-1').click();
  await button(page, 'Availability range').click();
  await page.getByLabel('Through').fill('2027-03-03');
  await page.getByLabel('Coverage').selectOption('Away');
  await button(page, 'Save availability').click();
  await expect(cell(page, 'Kai-1')).toContainText('Standby');
  await expect(cell(page, 'Kai-2')).toContainText('Away');
  await button(page, 'Undo').click();
  await cell(page, 'Kai-1').click();
  await page.getByLabel('Duty type').selectOption('Flying');
  await button(page, 'Save duty').click();
  await cell(page, 'C31').click();
  await choice(page, 'Kai West').click();
  await button(page, 'Save trip').click();
  await expect(cell(page, 'Kai-1')).toContainText('C31');
});
test('a new two-leg trip has no implicit seats and respects a multi-day hold', async ({ page }) => {
  await button(page, '+ New trip').click();
  await page.getByRole('combobox', { name: 'Access' }).selectOption('Owner');
  await page.getByLabel('Outbound from FAB').fill('2027-03-02');
  await page.getByLabel('Return to FAB').fill('2027-03-03');
  await button(page, 'Create request').click();
  await expect(cell(page, 'R6')).toContainText('4 open');
  await cell(page, 'R6').click();
  await expect(choice(page, 'Held by O12')).toBeDisabled();
  await button(page, 'Cancel').click();
  await button(page, 'Undo').click();
  await expect(cell(page, 'R6')).toHaveCount(0);
});
test('compact board reaches unplanned weeks and keeps controls inside the page', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await button(page, 'Light mode').click();
  await expect(cell(page, 'C31')).toBeInViewport();
  await cell(page, 'C31').click();
  await expect(button(page, 'Save trip')).toBeInViewport();
  await button(page, 'Cancel').click();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(390);
  await button(page, 'Next dates').click();
  await expect(cell(page, 'Lea-2')).toBeVisible();
});

test('an owner hold blocks a new trip and editing it protects existing bookings offscreen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 936 });
  await cell(page, 'owner-5').click();
  const owner = page.getByRole('region', { name: 'Owner reservations' });
  await owner.getByLabel('Through').fill('2027-03-10');
  await expect(page.getByRole('alert')).toContainText('O18');
  await expect(button(page, 'Save access')).toBeDisabled();
  await owner.getByLabel('Through').fill('2027-03-08');
  await owner.getByLabel('From').fill('2027-03-05');
  await button(page, 'Save access').click();
  await expect(cell(page, 'owner-4')).toBeVisible();
  await button(page, '+ New trip').click();
  await page.getByRole('combobox', { name: 'Access' }).selectOption('Owner');
  await page.getByLabel('Outbound from FAB').fill('2027-03-05');
  await button(page, 'Create request').click();
  await cell(page, 'R6').click();
  await expect(choice(page, 'Owner reservation')).toBeDisabled();
  await button(page, 'Cancel').click();
  await button(page, 'Undo').click();
  await button(page, 'Undo').click();
  await expect(cell(page, 'owner-5')).toBeVisible();
});
test('a free aircraft still needs a release and a booked charter protects its dates', async ({
  page,
}) => {
  await cell(page, 'F24').click();
  await choice(page, 'G-AV02').click();
  await button(page, 'Save trip').click();
  await cell(page, 'charter-1').click();
  const release = page.getByRole('region', { name: 'Charter releases' });
  await release.getByRole('button', { name: 'Remove' }).first().click();
  await expect(page.getByText('1h 40m booked', { exact: false })).toBeVisible();
  await button(page, 'Save access').click();
  await expect(cell(page, 'charter-1')).toHaveCount(0);
  await cell(page, 'C31').click();
  await expect(choice(page, 'No charter release')).toBeDisabled();
  await button(page, 'Cancel').click();
  await button(page, 'Undo').click();
  await cell(page, 'C31').click();
  await choice(page, 'G-AV03').click();
  await button(page, 'Save trip').click();
  await expect(cell(page, 'charter-2')).toBeVisible();
  await button(page, 'Access & hours').click();
  await release.getByRole('button', { name: 'Remove' }).first().click();
  await expect(page.getByRole('alert')).toContainText('C31');
  await expect(button(page, 'Save access')).toBeDisabled();
});
test('a member request remains open until funded, with refunds on unassignment and undo', async ({
  page,
}) => {
  await button(page, '+ New trip').click();
  await page.getByRole('combobox', { name: 'Access' }).selectOption('Fractional');
  await expect(page.getByLabel('Membership')).toHaveValue('Aster');
  await button(page, 'Create request').click();
  await cell(page, 'R6').click();
  await expect(choice(page, 'G-AV02')).toBeDisabled();
  await expect(page.getByText(/40m short/)).toBeVisible();
  await button(page, 'Cancel').click();
  await button(page, 'Access & hours').click();
  const hours = page.getByLabel('Aster · Hours');
  await hours.fill('1');
  await expect(page.getByRole('alert')).toContainText('F24');
  await expect(button(page, 'Save access')).toBeDisabled();
  await hours.fill('4');
  await button(page, 'Save access').click();
  await cell(page, 'R6').click();
  await choice(page, 'G-AV02').click();
  await button(page, 'Save trip').click();
  await button(page, 'Access & hours').click();
  await expect(page.getByText(/3h 40m booked/)).toContainText('20m left');
  await button(page, 'Cancel').click();
  await cell(page, 'R6').click();
  await choice(page, 'Unassigned').click();
  await button(page, 'Save trip').click();
  await button(page, 'Access & hours').click();
  await expect(page.getByText(/1h 40m booked/)).toContainText('2h 20m left');
  await button(page, 'Cancel').click();
  await button(page, 'Undo').click();
  await button(page, 'Access & hours').click();
  await expect(page.getByText(/3h 40m booked/)).toContainText('20m left');
});
test('narrow access editor can add a release by keyboard and cancel a later draft', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await button(page, 'Light mode').click();
  await button(page, 'Access & hours').focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  const release = page.getByRole('region', { name: 'Charter releases' });
  await release.getByRole('button', { name: '+ Add dates' }).press('Enter');
  await expect(release.getByLabel('Through').last()).toHaveValue('2027-03-01');
  const owner = page.getByRole('region', { name: 'Owner reservations' });
  await owner.getByLabel('From').fill('2027-03-01');
  await expect(page.getByRole('alert')).toBeInViewport();
  await expect(page.getByRole('alert')).toContainText('O12');
  await owner.getByLabel('From').fill('2027-03-06');
  expect(await dialog.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  await expect(button(page, 'Save access')).toBeInViewport();
  await button(page, 'Save access').press('Enter');
  await expect(cell(page, 'charter-0')).toBeVisible();
  await cell(page, 'charter-0').click();
  await release.getByRole('button', { name: 'Remove' }).last().click();
  await page.keyboard.press('Escape');
  await expect(cell(page, 'charter-0')).toBeVisible();
});
