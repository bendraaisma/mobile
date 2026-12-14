import { expect, test } from '@playwright/test';

test('opens and closes the cart drawer from the catalogue header', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Discover products' })).toBeVisible();
  await page.getByRole('button', { name: /Cart \(0\)/ }).click();
  const cart = page.getByRole('dialog', { name: 'Shopping cart' });
  await expect(cart).toBeVisible();
  await expect(page.getByText('Your cart is empty. Browse the catalogue to add a product.')).toBeVisible();
  await page.getByRole('button', { name: 'Close cart' }).click();
  await expect(cart).not.toBeVisible();
});
