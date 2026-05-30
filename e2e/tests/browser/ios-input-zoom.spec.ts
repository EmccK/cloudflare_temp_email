import { test, expect, devices } from '@playwright/test';
import { FRONTEND_URL } from '../../fixtures/test-helpers';

/**
 * Regression test for the iOS input-focus zoom fix (PR #1033).
 *
 * iOS Safari auto-zooms the page when a user focuses an <input> whose
 * computed font-size is below 16 px.  The fix in App.vue adds a CSS rule
 * behind `@media (hover: none) and (pointer: coarse) and (max-width: 1024px)`
 * that forces every input / textarea / select to 16 px and sets the Naive UI
 * `--n-font-size` custom property to the same value.
 *
 * These tests verify the fix is present and effective by comparing computed
 * styles on a touch-device viewport (where the rule must apply) against a
 * desktop viewport (where it must NOT apply).
 */

const MOBILE_CONTEXT_OPTIONS = {
  ...devices['iPhone 13'],
  ignoreHTTPSErrors: true,
};

const DESKTOP_CONTEXT_OPTIONS = {
  viewport: { width: 1280, height: 720 },
  hasTouch: false,
  isMobile: false,
  ignoreHTTPSErrors: true,
};

test.describe('iOS input-focus zoom prevention', () => {
  test('mobile touch viewport: inputs have font-size >= 16px', async ({
    browser,
  }) => {
    const ctx = await browser.newContext(MOBILE_CONTEXT_OPTIONS);
    const page = await ctx.newPage();

    try {
      await page.goto(`${FRONTEND_URL}/en/`);

      // Wait for the Naive UI input to render (address / password field)
      const nInput = page.locator('.n-input').first();
      await expect(nInput).toBeVisible({ timeout: 10_000 });

      // --- native <input> inside the Naive UI wrapper ---
      const innerInput = nInput.locator('input').first();
      await expect(innerInput).toBeVisible();

      const inputFontSize = await innerInput.evaluate(
        (el) => parseFloat(getComputedStyle(el).fontSize),
      );
      expect(inputFontSize).toBeGreaterThanOrEqual(16);

      // --- Naive UI CSS custom property on the wrapper ---
      const nFontSize = await nInput.evaluate((el) =>
        getComputedStyle(el).getPropertyValue('--n-font-size').trim(),
      );
      expect(nFontSize).toBe('16px');
    } finally {
      await ctx.close();
    }
  });

  test('desktop viewport: inputs use default (smaller) font-size', async ({
    browser,
  }) => {
    const ctx = await browser.newContext(DESKTOP_CONTEXT_OPTIONS);
    const page = await ctx.newPage();

    try {
      await page.goto(`${FRONTEND_URL}/en/`);

      const nInput = page.locator('.n-input').first();
      await expect(nInput).toBeVisible({ timeout: 10_000 });

      const innerInput = nInput.locator('input').first();
      await expect(innerInput).toBeVisible();

      const inputFontSize = await innerInput.evaluate(
        (el) => parseFloat(getComputedStyle(el).fontSize),
      );

      // Naive UI default font-size for inputs is 14px; the iOS fix must NOT
      // apply on desktop, so the size should remain below 16px.
      expect(inputFontSize).toBeLessThan(16);

      // The CSS custom property should either be absent or not forced to 16px
      const nFontSize = await nInput.evaluate((el) =>
        getComputedStyle(el).getPropertyValue('--n-font-size').trim(),
      );
      expect(nFontSize).not.toBe('16px');
    } finally {
      await ctx.close();
    }
  });

  test('mobile touch viewport: stylesheet contains the zoom-prevention rule', async ({
    browser,
  }) => {
    const ctx = await browser.newContext(MOBILE_CONTEXT_OPTIONS);
    const page = await ctx.newPage();

    try {
      await page.goto(`${FRONTEND_URL}/en/`);

      // Scan all stylesheets for the zoom-prevention media rule
      const hasRule = await page.evaluate(() => {
        for (const sheet of Array.from(document.styleSheets)) {
          try {
            for (const rule of Array.from(sheet.cssRules)) {
              if (
                rule instanceof CSSMediaRule &&
                rule.conditionText.includes('hover: none') &&
                rule.conditionText.includes('pointer: coarse')
              ) {
                const ruleText = rule.cssText;
                if (
                  ruleText.includes('font-size') &&
                  ruleText.includes('16px')
                ) {
                  return true;
                }
              }
            }
          } catch {
            // cross-origin stylesheet – skip
          }
        }
        return false;
      });

      expect(hasRule).toBe(true);
    } finally {
      await ctx.close();
    }
  });
});
