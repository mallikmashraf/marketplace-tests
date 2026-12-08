import { test, expect, Page, Locator } from '@playwright/test';

const PRODUCT_URL = '/en/p/srimangal-first-flush-golden-tip-tea';
const PLUS_NAME   = /^\+$|increase|plus/i;
const ADD_TO_CART = /add to cart/i;

// ---------------------------------------------------------------
// HELPERS: product page
// ---------------------------------------------------------------

// Smallest <div> with the "Quantity" label AND the Add to Cart button
// (avoids the Add to Cart buttons in "You may also like").
function purchaseArea(page: Page): Locator {
  return page
    .locator('div')
    .filter({ has: page.getByText('Quantity', { exact: true }) })
    .filter({ has: page.getByRole('button', { name: ADD_TO_CART }) })
    .last();
}

const plus      = (page: Page) => purchaseArea(page).getByRole('button', { name: PLUS_NAME });
const addToCart = (page: Page) => purchaseArea(page).getByRole('button', { name: ADD_TO_CART });

// Read a quantity inside any area, whether it is an <input> or plain text.
async function readQtyIn(area: Locator): Promise<number> {
  const input = area.locator('input');
  if ((await input.count()) > 0) {
    return Number(await input.first().inputValue());
  }
  const text = await area.getByText(/^\s*\d+\s*$/).first().innerText();
  return Number(text.trim());
}

// Starting from the default quantity 1, set the quantity and click Add to Cart.
async function setQtyAndAdd(page: Page, qty: number) {
  for (let i = 1; i < qty; i++) {
    await plus(page).click();
  }
  await expect.poll(() => readQtyIn(purchaseArea(page))).toBe(qty);
  await addToCart(page).click();
}

// ---------------------------------------------------------------
// HELPERS: the "Item added to your cart" popup
// ---------------------------------------------------------------

// Smallest block containing the success message AND the Continue Shopping text.
function popup(page: Page): Locator {
  return page
    .locator('div')
    .filter({ has: page.getByText(/added to (your )?cart/i) })
    .filter({ has: page.getByText(/continue shopping/i) })
    .last();
}

// Buttons might be <button> or <a>, so accept both.
const viewCart = (page: Page) =>
  popup(page).getByRole('link', { name: /view cart/i })
    .or(popup(page).getByRole('button', { name: /view cart/i }));

const continueShopping = (page: Page) =>
  popup(page).getByRole('button', { name: /continue shopping/i })
    .or(popup(page).getByRole('link', { name: /continue shopping/i }));

// ---------------------------------------------------------------
// HELPERS: the mini cart number at the top of the page
// ---------------------------------------------------------------

// Header cart links = links to /en/cart, but NOT the popup's "View Cart..." link.
const headerCartLinks = (page: Page) =>
  page.locator('a[href*="/en/cart"]').filter({ hasNotText: /view cart|checkout/i });

// The number shown in the first VISIBLE header cart link (0 if no number shown).
async function miniCartCount(page: Page): Promise<number> {
  const links = headerCartLinks(page);
  const n = await links.count();
  for (let i = 0; i < n; i++) {
    const link = links.nth(i);
    if (await link.isVisible()) {
      const match = (await link.innerText()).match(/\d+/);
      return match ? Number(match[0]) : 0;
    }
  }
  return 0;
}

// The smallest block on the CART page with the product name and a quantity.
function cartRow(page: Page, productName: string): Locator {
  return page
    .locator('div, li, tr')
    .filter({ has: page.getByText(productName) })
    .filter({ has: page.locator('input').or(page.getByText(/^\s*\d+\s*$/)) })
    .last();
}

// ---------------------------------------------------------------
// TESTS (each test gets a fresh browser, so the cart starts empty)
// ---------------------------------------------------------------
test.describe('TC-04 Add to Cart popup and mini cart', () => {

  test.beforeEach(async ({ page }) => {
    await page.goto(PRODUCT_URL);
    await expect(page.getByText('Quantity', { exact: true })).toBeVisible();
  });

  // STAGE 1: run this FIRST and read the console.
  test('DISCOVER: popup and mini cart structure', async ({ page }) => {
    console.log('HEADER CART LINKS BEFORE:',
      await headerCartLinks(page).evaluateAll(els => els.map(e => e.outerHTML)));
    console.log('mini cart count BEFORE:', await miniCartCount(page));

    await setQtyAndAdd(page, 3);
    await page.waitForTimeout(1500);               // exploration only

    console.log('POPUP VISIBLE:', await popup(page).isVisible());
    console.log('POPUP TEXT:', await popup(page).innerText());
    console.log('POPUP HTML:', await popup(page).evaluate(el => el.outerHTML));
    console.log('HEADER CART LINKS AFTER:',
      await headerCartLinks(page).evaluateAll(els => els.map(e => e.outerHTML)));
    console.log('mini cart count AFTER:', await miniCartCount(page));
    await page.screenshot({ path: 'results/popup-and-minicart.png', fullPage: true });
  });

  // STAGE 2: the real checks

  test('TC-04d: popup appears with both buttons after Add to Cart', async ({ page }) => {
    await addToCart(page).click();

    await expect(popup(page)).toBeVisible();
    await expect(popup(page).getByText(/added to (your )?cart/i).first()).toBeVisible();
    await expect(viewCart(page)).toBeVisible();
    await expect(continueShopping(page)).toBeVisible();
  });

  test('TC-04e: "View Cart and Checkout" opens the cart with the item', async ({ page }) => {
    const name = (await page.getByRole('heading', { level: 1 }).first().innerText()).trim();

    await setQtyAndAdd(page, 3);
    await expect(popup(page)).toBeVisible();
    await viewCart(page).click();

    await expect(page).toHaveURL(/\/en\/cart/);
    const row = cartRow(page, name);
    await expect(row, `"${name}" should be in the cart`).toBeVisible();
    await expect.poll(() => readQtyIn(row), { message: 'cart quantity' }).toBe(3);
  });

  test('TC-04f: "Continue Shopping" closes the popup and resumes the page', async ({ page }) => {
    const urlBefore = page.url();

    await addToCart(page).click();
    await expect(popup(page)).toBeVisible();
    await continueShopping(page).click();

    await expect(popup(page)).toBeHidden();                 // popup is gone
    expect(page.url(), 'must stay on the product page').toBe(urlBefore);
    await expect(addToCart(page)).toBeEnabled();            // page is usable again
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  });

  test('TC-04g: mini cart number is accurate after adding', async ({ page }) => {
    expect(await miniCartCount(page), 'cart should start empty').toBe(0);

    await setQtyAndAdd(page, 3);
    // ASSUMPTION to confirm: the number shows total units (3), not products (1).
    await expect
      .poll(() => miniCartCount(page), { message: 'mini cart after adding 3' })
      .toBe(3);

    await continueShopping(page).click();
    await expect(popup(page)).toBeHidden();
    await expect
      .poll(() => miniCartCount(page), { message: 'mini cart after closing popup' })
      .toBe(3);                                              // still 3
  });

  test('TC-04h: mini cart keeps adding up when you continue shopping', async ({ page }) => {
    await setQtyAndAdd(page, 3);
    await expect.poll(() => miniCartCount(page)).toBe(3);
    await continueShopping(page).click();
    await expect(popup(page)).toBeHidden();

    // After "continue shopping", does the quantity box reset to 1 or stay at 3?
    // Read it instead of guessing, and record it in the report.
    const qtyNow = await readQtyIn(purchaseArea(page));
    test.info().annotations.push({
      type: 'quantity box after Continue Shopping',
      description: String(qtyNow),
    });

    await addToCart(page).click();
    await expect
      .poll(() => miniCartCount(page), { message: `expected 3 + ${qtyNow}` })
      .toBe(3 + qtyNow);
  });

});