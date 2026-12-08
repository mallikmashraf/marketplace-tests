import { test, expect, Page } from '@playwright/test';

const PRODUCT_URL =
  'https://marketplace.intelligentdive.com/en/p/srimangal-first-flush-golden-tip-tea';

// Validation messages (from your codegen recording; partial matches)
const ERR = {
  name:    /please enter the recipient.s/i,
  mobile:  /enter a valid bangladeshi/i,
  address: /please enter house, road and/i,
  area:    /please enter the area or/i,
};

// Checkout form fields (from your codegen)
const fullName = (p: Page) => p.getByRole('textbox', { name: 'Full name' });
const mobile   = (p: Page) => p.getByRole('textbox', { name: 'Mobile number' });
const address  = (p: Page) => p.getByRole('textbox', { name: 'House, road, block' });
const area     = (p: Page) => p.getByRole('textbox', { name: 'Area / Thana' });
const district = (p: Page) => p.getByLabel('District');

const continueBtn = (page: Page) => page.getByTestId('address-continue');

test.describe('TC-05 Checkout validation', () => {

  // Product page -> Buy Now -> checkout form (no cart involved)
  test.beforeEach(async ({ page }) => {
    await page.goto(PRODUCT_URL);
    await page.getByTestId('buy-now').first().click();
    await expect(continueBtn(page)).toBeVisible();
  });

  test('TC-05a: empty form shows validation errors', async ({ page }) => {
    await test.step('Click Continue to delivery with every field empty', async () => {
      await continueBtn(page).click();
    });

    await test.step('Check all validation messages are shown', async () => {
      await expect.soft(page.getByText(ERR.name),    'full name error').toBeVisible();
      await expect.soft(page.getByText(ERR.mobile),  'mobile error').toBeVisible();
      await expect.soft(page.getByText(ERR.address), 'house/road error').toBeVisible();
      await expect.soft(page.getByText(ERR.area),    'area error').toBeVisible();
    });

    await test.step('Check the form did not move on', async () => {
      await expect(continueBtn(page)).toBeVisible();
    });
  });

  test('TC-05b: correct values are accepted and the form proceeds', async ({ page }) => {
    await test.step('Fill every required field with correct values', async () => {
      await fullName(page).fill('Rahim Uddin');
      await mobile(page).fill('01712345678');
      await address(page).fill('House 12, Road 5, Block B');
      await area(page).fill('Dhanmondi');
      await district(page).selectOption('Dhaka');
      // Delivery note is optional, so it is left empty on purpose
    });

    await test.step('Click Continue to delivery', async () => {
      await continueBtn(page).click();
    });

    await test.step('Check the form moved on with no errors', async () => {
      // The next step has no "Continue to delivery" button.
      // If yours keeps it, change this to check something unique to the next step.
      await expect(continueBtn(page), 'form should move to the next step').toBeHidden();
      await expect(page.getByText(ERR.name)).toBeHidden();
      await expect(page.getByText(ERR.mobile)).toBeHidden();
      await expect(page.getByText(ERR.address)).toBeHidden();
      await expect(page.getByText(ERR.area)).toBeHidden();
    });
  });

});