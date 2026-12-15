import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const PAGES_TO_CHECK = [
  '/',
  '/physics/kinematics/',
  '/chemistry/chemical-bonding/',
  '/physics/kinematics/practice/',
  '/mock/',
  '/privacy/',
];

test.describe('Mobile-First Layout, Accessibility & Practice Flow', () => {
  for (const urlPath of PAGES_TO_CHECK) {
    test(`renders ${urlPath} with no horizontal overflow and zero critical/serious axe violations`, async ({
      page,
    }) => {
      await page.goto(urlPath, { waitUntil: 'networkidle' });

      // Ensure viewport does not overflow horizontally on 320px/360px/desktop
      const hasOverflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth > window.innerWidth + 1;
      });
      expect(hasOverflow).toBe(false);

      const axeResults = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();

      expect(axeResults.violations).toEqual([]);
    });
  }

  test('completes a kinematics practice question, reveals solution, and exports analytics', async ({
    page,
  }) => {
    await page.goto('/physics/kinematics/practice/', { waitUntil: 'networkidle' });

    // Switch per-page selector to 5 questions per page and verify multiple cards render
    await page.locator('#per-page-select').selectOption('5');
    await expect(page.locator('#question-stage .question-card')).toHaveCount(5);

    // Select option on Q1
    const firstRadio = page.locator('input[type="radio"]').first();
    await expect(firstRadio).toBeVisible();
    await firstRadio.check();

    // Check anti-peek solution reveal
    const checkBtn = page.getByRole('button', { name: /Check Answer & Solution/i }).first();
    await checkBtn.click();
    await expect(page.locator('#question-stage')).toContainText('Correct Answer:');

    // Submit test and verify summary dashboard renders
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page.getByRole('heading', { name: /Test Summary & Analytics/i })).toBeVisible();
  });
});
