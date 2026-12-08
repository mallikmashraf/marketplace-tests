import { test, expect } from '@playwright/test';

// TC-02: Clicking a product opens its details page
test('TC-02 Clicking a product opens its details page', async ({ page }) => {

  // STEP 1: Open the home page
  await page.goto('/en');

  // STEP 2: Scroll to "Best Selling Products" so the cards are rendered
  await page.getByRole('heading', { name: 'Best Selling Products' }).scrollIntoViewIfNeeded();

  // Product card = a link to /en/p/... that CONTAINS an h3 title.
  // (The hero carousel link has no h3 inside, so it is excluded.)
  const productLinks = page
    .locator('a[href*="/en/p/"]')
    .filter({ has: page.getByRole('heading', { level: 3 }) });

  await expect(productLinks.first()).toBeVisible();
  console.log('Product cards found:', await productLinks.count());

  // STEP 3: Pick the first card and remember where it SHOULD go
  const firstProduct = productLinks.first();
  const href = await firstProduct.getAttribute('href');
  const expectedPath = new URL(href!, page.url()).pathname;
  console.log('Clicking product that points to:', expectedPath);
  // STEP 4: Click it
  await firstProduct.click();

  // STEP 5: Verify we landed on the right page
  await page.waitForURL((url) => url.pathname === expectedPath);
  console.log('Landed on:', page.url());

  // STEP 6: Verify the details page actually rendered (not blank, not a 404)
  const mainHeading = page.getByRole('heading', { level: 1 });
  await expect(mainHeading.first()).toBeVisible();
  console.log('Details page heading:', await mainHeading.first().innerText());
  await expect(page.getByText(/404|page not found/i)).toHaveCount(0);
});