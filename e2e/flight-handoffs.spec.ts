import { test, expect } from '@playwright/test';

test('handling warnings are optional, readable and independent of crew status', async ({
  page,
}) => {
  await page.goto('/gantt?q=G-AX02');
  const toggle = page.getByRole('button', { name: 'Check handling' });
  const links = page.locator('ui-gantt path.attention');
  const paris = page.locator('button[data-id="DX 304"]');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(links).toHaveCount(2);
  await expect(paris).toHaveAccessibleName(/FBO.*North.*South/);
  await paris.click();
  await expect(page.getByRole('dialog')).toContainText('Confirm the handover');
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/handling=1/);
  await page.reload();
  const back = page.locator('button[data-id="DX 305"]');
  await expect(back).toHaveAccessibleName(/ICAO.*LFPG.*LFPB/);
  await back.click();
  await expect(page.getByRole('dialog')).toContainText('Verify the airport');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Crew', exact: true }).click();
  await expect(links).toHaveCount(0);
  await expect(back).toContainText('Cleared');
  await page.getByRole('button', { name: 'Schedule', exact: true }).click();
  await expect(links).toHaveCount(2);
  await toggle.click();
  await expect(links).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Undo/ })).toBeDisabled();
});
