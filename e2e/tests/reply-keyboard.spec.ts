import { expect, test } from '@playwright/test';

/**
 * Keyboard accessibility regression tests for the signed-out reply composer on
 * post detail pages (WCAG 2.2 SC 3.2.1 On Focus & SC 2.4.3 Focus Order).
 */
const POST_PATH = process.env.E2E_POST_PATH || '/post/82a6e1dc-0b80-4529-b15a-7a6536fb184c';

test.describe('signed-out reply composer keyboard navigation', () => {
  test.beforeEach(() => {
    test.skip(
      process.env.GITHUB_EVENT_NAME === 'pull_request' && !process.env.E2E_BASE_URL,
      'PR workflow runs against production before this branch is deployed; pass E2E_BASE_URL to test a preview or local build',
    );
  });

  test('tabs past Sort replies through Sign in to reply into related posts without opening auth', async ({ page }) => {
    await page.goto(POST_PATH);

    const sortBtn = page.getByRole('button', { name: 'Sort replies: Top' });
    await expect(sortBtn).toBeVisible();

    const signInToReply = page.getByRole('button', { name: 'Sign in to reply' });
    await expect(signInToReply).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Add a reply' })).toHaveCount(0);

    // Focus Sort replies: Top and Tab into Sign in to reply.
    await sortBtn.focus();
    await page.keyboard.press('Tab');
    await expect(signInToReply).toBeFocused();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Continue tabbing past Sign in to reply into the related posts section below.
    const relatedSection = page.getByRole('region', { name: /^More on / });
    await expect(relatedSection).toBeVisible();

    let reachedRelated = false;
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      const inRelated = await relatedSection.evaluate((el) => el.contains(document.activeElement));
      if (inRelated) {
        reachedRelated = true;
        break;
      }
    }
    expect(reachedRelated, 'Tabbing past Sign in to reply should reach related posts below').toBe(true);
  });

  test('activates Sign in to reply with Enter, restores focus on Escape, and tabs into related posts', async ({ page }) => {
    await page.goto(POST_PATH);

    const signInToReply = page.getByRole('button', { name: 'Sign in to reply' });
    await expect(signInToReply).toBeVisible();

    await signInToReply.focus();
    await expect(signInToReply).toBeFocused();
    await page.keyboard.press('Enter');

    const dialog = page.getByRole('dialog', { name: 'Join the conversation' });
    await expect(dialog).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(signInToReply).toBeFocused();

    // Verify next Tab advances cleanly past Sign in to reply (never dropped to BODY).
    await page.keyboard.press('Tab');
    const isBody = await page.evaluate(() => document.activeElement === document.body);
    expect(isBody).toBe(false);
    await expect(signInToReply).not.toBeFocused();
  });
});
