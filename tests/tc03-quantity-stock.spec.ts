import { test, expect, Page, Locator } from '@playwright/test';

// ONE product. Change it here, or from the command line with PRODUCT=/en/p/...
const PRODUCT_URL = '/en/p/srimangal-first-flush-golden-tip-tea';

// Accessible names the +/- buttons might have (icon text OR aria-label).
// The minus accepts hyphen "-", true minus "−" and en dash "–" (they look alike).
const PLUS_NAME  = /^\+$|increase|plus/i;
const MINUS_NAME = /^[-−–]$|decrease|minus|reduce/i;

// ---------------------------------------------------------------
// HELPERS
// ---------------------------------------------------------------

// Smallest <div> containing BOTH the "Quantity" label and the + button.
// (.last() = deepest match, because parents come before children.)
function qtyArea(page: Page): Locator {
  return page
    .locator('div')
    .filter({ has: page.getByText('Quantity', { exact: true }) })
    .filter({ has: page.getByRole('button', { name: PLUS_NAME }) })
    .last();
}

const plus  = (page: Page) => qtyArea(page).getByRole('button', { name: PLUS_NAME });
const minus = (page: Page) => qtyArea(page).getByRole('button', { name: MINUS_NAME });

// Current quantity, whether it is an <input> or plain text.
async function readQty(page: Page): Promise<number> {
  const area = qtyArea(page);
  const input = area.locator('input');
  if ((await input.count()) > 0) {
    return Number(await input.first().inputValue());
  }
  const text = await area.getByText(/^\s*\d+\s*$/).first().innerText();
  return Number(text.trim());
}

// "In Stock (65 available)" -> 65. Returns null if the page does not show it.
async function readStock(page: Page): Promise<number | null> {
  const el = page.getByText(/\d+\s+available/i).first();
  if ((await el.count()) === 0) return null;
  return Number((await el.innerText()).match(/\d+/)![0]);
}

// Click only if enabled. A disabled + at the limit is correct behavior,
// and a plain click() on it would wait and time out.
async function clickIfEnabled(button: Locator): Promise<boolean> {
  if (await button.isDisabled()) return false;
  await button.click();
  return true;
}

// Click + until the number stops changing. Returns the maximum reached.
async function clickPlusUntilStops(page: Page, cap = 100): Promise<number> {
  let current = await readQty(page);
  for (let i = 0; i < cap; i++) {
    if (!(await clickIfEnabled(plus(page)))) break;            // + disabled: limit reached

    const moved = await expect
      .poll(() => readQty(page), { timeout: 700 })
      .not.toBe(current)
      .then(() => true)
      .catch(() => false);
    if (!moved) break;                                          // click did nothing: limit reached

    current = await readQty(page);
  }
  return current;
}

// ---------------------------------------------------------------
// TESTS
// ---------------------------------------------------------------
test.describe('TC-03 Quantity and stock limit', () => {

  test.beforeEach(async ({ page }) => {
    await page.goto(PRODUCT_URL);
    await expect(page.getByText('Quantity', { exact: true })).toBeVisible();
  });

  test('quantity starts at 1', async ({ page }) => {
    await expect.poll(() => readQty(page)).toBe(1);
  });

  test('plus increases and minus decreases by 1', async ({ page }) => {
    await plus(page).click();
    await expect.poll(() => readQty(page)).toBe(2);
    await plus(page).click();
    await expect.poll(() => readQty(page)).toBe(3);
    await minus(page).click();
    await expect.poll(() => readQty(page)).toBe(2);
  });

  test('quantity never goes below 1', async ({ page }) => {
    for (let i = 0; i < 3; i++) {
      await clickIfEnabled(minus(page));                        // may be disabled at 1: fine
    }
    // To prove something does NOT change, give the UI a moment to (wrongly)
    // change first. This is one of the few valid uses of a wait.
    await page.waitForTimeout(300);
    expect(await readQty(page)).toBe(1);
  });

  // ---- STOCK FUNCTIONALITY ----

  test('STOCK: + stops at a limit and never exceeds stock', async ({ page }) => {
    test.setTimeout(90_000);

    const stock = await readStock(page);
    const max = await clickPlusUntilStops(page);

    // These appear in the HTML report: this is the data for your client.
    test.info().annotations.push({ type: 'observed max quantity', description: String(max) });
    test.info().annotations.push({ type: 'stock shown on page', description: String(stock) });
    console.log(`[${PRODUCT_URL}] observed max = ${max}, stock on page = ${stock}`);

    expect(max, 'customer should be able to order more than 1').toBeGreaterThan(1);
    expect(max, 'no upper limit found within 100 clicks').toBeLessThan(100);
    if (stock !== null) {
      expect(max, `quantity (${max}) must not exceed stock (${stock})`).toBeLessThanOrEqual(stock);
    }
  });

  test('STOCK: extra + clicks at the limit change nothing', async ({ page }) => {
    test.setTimeout(90_000);

    const max = await clickPlusUntilStops(page);
    for (let i = 0; i < 3; i++) {
      await clickIfEnabled(plus(page));                         // may be disabled: fine
    }
    await page.waitForTimeout(300);
    expect(await readQty(page), 'quantity must stay at the limit').toBe(max);
  });

  test('STOCK: minus still works from the limit', async ({ page }) => {
    test.setTimeout(90_000);

    const max = await clickPlusUntilStops(page);
    test.skip(max <= 1, 'max is 1, nothing to decrease');

    await minus(page).click();
    await expect.poll(() => readQty(page)).toBe(max - 1);
  });

  test('STOCK: typing a huge number cannot beat the limit (input box only)', async ({ page }) => {
    const input = qtyArea(page).locator('input');
    test.skip((await input.count()) === 0, 'quantity is not an input box');

    const stock = await readStock(page);
    await input.first().fill('9999');
    await input.first().blur();
    await page.waitForTimeout(300);

    const shown = Number(await input.first().inputValue());
    console.log(`[${PRODUCT_URL}] typed 9999 -> box shows ${shown}`);
    if (stock !== null) {
      expect(shown, `typed value must be capped at stock (${stock})`).toBeLessThanOrEqual(stock);
    }
  });

});