import { expect, test } from '@playwright/test';

test('redirects first-time visitors to login setup', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByPlaceholder('Enter PIN')).toBeVisible();
});
