import { expect, test } from '@playwright/test';

test('table keeps source order separate from search, filters and sorting', async ({ page }) => {
  await page.goto('/table');
  const table = page.getByRole('table', { name: 'Squad standings' });
  const rows = table.locator('tbody tr');
  const handles = table.locator('tbody .grip');
  await expect(rows).toHaveCount(100);
  await handles.first().press('ArrowDown');
  await expect(rows.first()).toContainText('Pioneer 2');
  await page.getByRole('searchbox').fill('Kestrel');
  await expect(rows).toHaveCount(25);
  await expect(handles).toHaveCount(0);
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.getByLabel('Division', { exact: true }).fill('East');
  await expect(table).toContainText('No matching rows');
  await page.getByText('Clear search, filters & sort').click();
  await table.locator('th .sort').last().click();
  await expect(handles).toHaveCount(0);
  await page.getByText('Clear search, filters & sort').click();
  await expect(rows.first()).toContainText('Pioneer 2');
});
