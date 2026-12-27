import { expect, test } from '@playwright/test';

test('public home, login and signed-out workspace protection', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'From notes to know-how.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Start studying' })).toBeVisible();
  expect(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({
    path: 'test-results/' + info.project.name + '-home.png',
    fullPage: true,
  });
  await page.getByRole('link', { name: 'Start studying' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel('Email address')).toBeVisible();
  await page.getByLabel('Email address').fill('reader@example.com');
  expect(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({
    path: 'test-results/' + info.project.name + '-login.png',
    fullPage: true,
  });
  for (const route of [
    '/dashboard',
    '/library',
    '/library/new',
    '/library/10000000-0000-4000-8000-000000000001',
  ]) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/login$/);
  }
  expect(errors).toEqual([]);
});
