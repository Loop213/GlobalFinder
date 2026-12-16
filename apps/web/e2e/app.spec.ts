import { test, expect } from '@playwright/test';

test.describe('Global Buyer Finder AI — Frontend E2E', () => {
  test('renders landing page, navigates to login, and validates form accessibility', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /International B2B Buyers/i })).toBeVisible();

    await page.getByRole('link', { name: /Sign In/i }).first().click();
    await expect(page).toHaveURL(/\/login/);

    await expect(page.getByLabel(/Work Email/i)).toBeVisible();
    await expect(page.getByLabel(/Password/i)).toBeVisible();
    await page.getByRole('button', { name: /Fill Demo/i }).click();
    await expect(page.getByLabel(/Work Email/i)).toHaveValue('admin@demo-buyerfinder.example.com');
  });

  test('renders registration page with required organization fields', async ({ page }) => {
    await page.goto('/register');
    await expect(page.getByRole('heading', { name: /Create Organization Workspace/i })).toBeVisible();
    await expect(page.getByLabel(/Company \/ Organization Name/i)).toBeVisible();
  });
});
