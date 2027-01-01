import { expect, test } from '@playwright/test';

const live = process.env.E2E_LIVE === '1';

function readingBody(cardText: string, overall: string) {
    return {
        reading: {
            cards: [{ position: 'Insight', name: 'The Fool', reading: cardText }],
            overall,
        },
        contextUpdate: 'digest',
        userContextDelta: { name: null, gender: null, birthdate: null, location: null, traits: {} },
        userTraits: null,
        provider: 'mock',
        model: 'mock',
    };
}

test.beforeEach(async ({ page }) => {
    if (live) return;
    await page.route('**/api/**', route => route.fulfill({ status: 404, json: {} }));
    await page.route('**/api/reading', route => route.fulfill({ json: readingBody('Card text.', 'Overall text.') }));
});

test('home screen loads and can enter a spread', async ({ page }) => {
    await page.goto('/');

    await expect(page).toHaveTitle(/Tarot Oracle/i);
    await expect(page.locator('tarot-app')).toBeVisible();
    await expect(page.locator('tarot-app .oracle-title')).toContainText('Tarot Oracle');
    await expect(page.locator('tarot-app .spread-choice')).toHaveCount(3);

    await page.locator('tarot-app .spread-choice').first().click();

    await expect(page.locator('card-spread')).toBeVisible();
    await expect(page.locator('card-spread .display-text')).toContainText('1-Card Spread');
    await expect(page.locator('card-spread .dim-text')).toContainText('Tap a card to draw');

    await page.locator('card-spread .card-slot').click();

    await expect(page.locator('card-spread .btn.btn-primary')).toContainText('Get Reading');
});

test('single-card reading completes and shows follow-up actions', async ({ page }) => {
    await page.goto('/');

    await page.locator('tarot-app .spread-choice').first().click();
    await expect(page.locator('card-spread')).toBeVisible();

    await page.locator('card-spread .card-slot').click();
    await page.locator('card-spread .topic-chip', { hasText: 'Love' }).click();
    await page.locator('card-spread .btn.btn-primary', { hasText: 'Get Reading' }).click();

    await expect(page.locator('reading-display')).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('reading-display .card-reading')).toHaveCount(1, { timeout: 60_000 });
    await expect(page.locator('reading-display .overall-title')).toContainText('Overall Reading');
    await expect(page.locator('reading-display .overall-text')).not.toBeEmpty();
    await expect(page.locator('reading-display .btn.btn-primary')).toContainText('Ask Follow-up');
    await expect(page.locator('reading-display .btn', { hasText: 'Listen' })).toBeVisible();
});

test('changing language or tone refreshes the reading in place', async ({ page }) => {
    let readingRequestCount = 0;

    await page.route('**/api/reading', async route => {
        readingRequestCount += 1;
        await route.fulfill({
            json: readingRequestCount === 1
                ? readingBody('First description in English.', 'First overall prediction.')
                : readingBody('Updated description after settings change.', 'Updated overall prediction.'),
        });
    });

    await page.goto('/');
    await page.locator('tarot-app .spread-choice').first().click();
    await page.locator('card-spread .card-slot').click();
    await page.locator('card-spread .btn.btn-primary', { hasText: 'Get Reading' }).click();

    await expect(page.locator('reading-display .overall-text')).toContainText('First overall prediction.');
    await expect(page.locator('reading-display .card-reading-text')).toContainText('First description in English.');

    await page.locator('tarot-app .bottom-bar .btn.btn-ghost', { hasText: '⚙' }).click();
    await page.locator('settings-panel .option-btn', { hasText: 'Русский' }).click();
    await page.locator('settings-panel .option-btn', { hasText: 'Normal' }).click();

    await expect(page.locator('reading-display .overall-text')).toContainText('Updated overall prediction.');
    await expect(page.locator('reading-display .card-reading-text')).toContainText('Updated description after settings change.');
    await expect.poll(() => readingRequestCount).toBe(3);
});
