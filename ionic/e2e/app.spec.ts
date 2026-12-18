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

test('keeps the assistant launcher visible while scrolling the catalogue', async ({ page }) => {
  const products = Array.from({ length: 20 }, (_, index) => ({
    id: index + 1,
    title: `Product ${index + 1}`,
    price: 10,
    description: 'A product.',
    category: 'items',
    image: 'product.png',
    rating: { rate: 4, count: 10 },
  }));
  await page.route('**/api/*/products', async (route) => route.fulfill({ json: products }));
  await page.route('**/api/*/ai/status', async (route) => route.fulfill({ status: 404 }));
  await page.goto('/');
  await expect(page.getByText('20 products from Spring Boot')).toBeVisible();
  const launcher = page.getByRole('button', { name: 'Ask AI about products' });
  const initialPosition = await launcher.boundingBox();
  await page
    .locator('ion-content')
    .first()
    .evaluate((element) =>
      (element as HTMLElement & { scrollToBottom: (duration: number) => Promise<void> }).scrollToBottom(0),
    );
  await expect(launcher).toBeVisible();
  const scrolledPosition = await launcher.boundingBox();
  expect(initialPosition).not.toBeNull();
  expect(scrolledPosition).not.toBeNull();
  expect(Math.abs(initialPosition!.y - scrolledPosition!.y)).toBeLessThan(2);
});

test('keeps assistant input and placeholder readable with dark native controls', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.route('**/api/*/products', async (route) => route.fulfill({ json: [] }));
  await page.route('**/api/*/ai/status', async (route) =>
    route.fulfill({ json: { available: true, status: 'ONLINE', message: null } }),
  );
  await page.goto('/');
  await page.addStyleTag({ content: 'html { color-scheme: dark; }' });
  await page.getByRole('button', { name: 'Ask AI about products' }).click();
  const input = page.getByRole('textbox', { name: 'Ask me about our products' });
  await expect(input).toBeEnabled();

  const contrasts = await input.evaluate((element) => {
    const channels = (color: string) => color.match(/[\d.]+/g)!.map(Number);
    const luminance = (color: number[]) =>
      color
        .slice(0, 3)
        .map((channel) => {
          const value = channel / 255;
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        })
        .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
    const style = getComputedStyle(element);
    const placeholder = getComputedStyle(element, '::placeholder');
    const background = channels(style.backgroundColor);
    const contrast = (foreground: string, opacity: number) => {
      const text = channels(foreground);
      const alpha = (text[3] ?? 1) * opacity;
      const blended = text.slice(0, 3).map((value, index) => value * alpha + background[index] * (1 - alpha));
      const textLuminance = luminance(blended);
      const backgroundLuminance = luminance(background);
      return (
        (Math.max(textLuminance, backgroundLuminance) + 0.05) / (Math.min(textLuminance, backgroundLuminance) + 0.05)
      );
    };
    return {
      backgroundOpacity: background[3] ?? 1,
      text: contrast(style.color, Number(style.opacity)),
      placeholder: contrast(placeholder.color, Number(placeholder.opacity) * Number(style.opacity)),
    };
  });
  expect(contrasts.backgroundOpacity).toBe(1);
  expect(contrasts.text).toBeGreaterThanOrEqual(4.5);
  expect(contrasts.placeholder).toBeGreaterThanOrEqual(4.5);
});

test('asks the selected backend and opens a result from its original catalogue', async ({ page }) => {
  page.setDefaultTimeout(5_000);
  const product = {
    id: 12,
    title: 'Catalog laptop',
    price: 499,
    description: 'A real catalog product.',
    category: 'electronics',
    image: 'laptop.png',
    rating: { rate: 4.5, count: 10 },
  };
  await page.route('**/api/*/products', async (route) => {
    await route.fulfill({ json: [product] });
  });
  await page.route('**/api/*/ai/status', async (route) => {
    if (route.request().url().includes('/quarkus/')) {
      await route.fulfill({ status: 404, json: { message: 'Not found' } });
    } else {
      await route.fulfill({ json: { available: true, status: 'ONLINE', message: null } });
    }
  });
  await page.route('**/api/*/ai/chat', async (route) => {
    expect(route.request().url()).toContain('/springboot/ai/chat');
    expect(route.request().postDataJSON()).toEqual({ messages: [{ role: 'user', content: 'Find a laptop.' }] });
    await route.fulfill({
      json: { message: { role: 'assistant', content: ' Here is a match.' }, products: [product] },
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Ask AI about products' }).click();
  const assistant = page.getByRole('dialog', { name: 'Product Assistant' });
  await expect(assistant).toBeVisible();
  await expect(page.locator('.assistant-status')).toHaveText('Online');
  await page.getByRole('textbox', { name: 'Ask me about our products' }).fill('Find a laptop.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.locator('.assistant-message__content').last()).toHaveText('Here is a match.');
  await page.getByRole('button', { name: 'Close Product Assistant' }).click();
  await expect(assistant).not.toBeVisible();

  await page.locator('ion-select.backend-selector [part="control"]').click();
  await page.getByRole('radio', { name: 'Java / Quarkus' }).click();
  await page.getByRole('button', { name: 'Ask AI about products' }).click();
  await expect(page.locator('.assistant-status')).toHaveText('Offline');
  await expect(page.getByText('Our AI assistant is temporarily unavailable. Please try again later.')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Ask me about our products' })).toBeDisabled();
  await page.getByRole('button', { name: 'View product (Spring Boot)' }).click();

  const details = page.getByRole('dialog', { name: 'Product details' });
  await expect(details).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Catalog laptop' })).toBeVisible();
  await page.getByRole('button', { name: 'Add to cart', exact: true }).click();
  await page.getByRole('button', { name: 'Close product details' }).click();
  await expect(page.getByText('1 product from Spring Boot')).toBeVisible();
  await expect(page.getByRole('button', { name: /Cart \(1\)/ })).toBeVisible();
});
