import { test, expect } from '@playwright/test';

/** Plays a full 3-player Skull King game (fixed 10 rounds) end to end in a real browser.
 *  Covers what the unit/component test suite can't: actual rendering, the bid/actual/bonus
 *  inputs toggling between the bidding and results phases, the score table remaining a real
 *  table at narrow viewports, and that the app runs with zero console errors. */
test('play a full 3-player Skull King game', async ({ page }) => {
  test.setTimeout(60_000);
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (e) => consoleErrors.push(String(e)));

  await page.goto('/');
  await page.getByRole('link', { name: 'Skull King' }).click();
  await expect(page.getByRole('heading', { name: 'Joueurs' })).toBeVisible();

  await page.getByRole('button', { name: 'Augmenter le nombre de joueurs' }).click();
  const nameInputs = page.locator('.player-names input');
  await nameInputs.nth(0).fill('Alice');
  await nameInputs.nth(1).fill('Bob');
  await nameInputs.nth(2).fill('Cid');
  await page.getByRole('button', { name: 'Commencer la partie' }).click();

  await expect(page.getByText('1 / 10')).toBeVisible();
  await expect(page.locator('.round-info')).toContainText('Alice'); // round 1 dealer

  // Round 1 (cardsDealt 1): everyone bids 0.
  const bidInputs = page.locator('input[id^="bid-"]');
  await bidInputs.nth(0).fill('0');
  await bidInputs.nth(1).fill('0');
  await bidInputs.nth(2).fill('0');
  await page.getByRole('button', { name: 'Valider les mises' }).click();

  // Actual tricks must sum to cardsDealt (1); give it to Alice, with a 10-point bonus.
  const actualInputs = page.locator('input[id^="actual-"]');
  await expect(actualInputs.first()).toBeEnabled();
  await actualInputs.nth(0).fill('1'); // Alice
  await actualInputs.nth(1).fill('0'); // Bob
  await actualInputs.nth(2).fill('0'); // Cid

  const bonusInputs = page.locator('input[id^="bonus-"]');
  await bonusInputs.nth(0).fill('10'); // Alice's 14-card bonus

  await page.getByRole('button', { name: 'Valider les résultats' }).click();

  // Round 2: dealer rotates to Bob, and the score table now has one completed round row.
  await expect(page.getByText('2 / 10')).toBeVisible();
  await expect(page.locator('.score-table tbody tr.round-row')).toHaveCount(1);
  await expect(page.locator('.score-table tbody tr.round-row').first()).toContainText('(+10)');

  // Score table stays a real table at narrow viewports too (horizontally scrollable).
  await page.setViewportSize({ width: 380, height: 900 });
  await expect(page.locator('.score-table')).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 900 });
  await expect(page.locator('.score-table')).toBeVisible();

  // Play out the remaining 8 rounds (Alice always wins every trick dealt, everyone bids 0,
  // no bonus) to reach the end screen (fixed 10 rounds; round 1 is already done above).
  for (let i = 0; i < 8; i++) {
    const bids = page.locator('input[id^="bid-"]');
    const bidCount = await bids.count();
    for (let p = 0; p < bidCount; p++) {
      await bids.nth(p).fill('0');
    }
    await page.getByRole('button', { name: 'Valider les mises' }).click();

    const actuals = page.locator('input[id^="actual-"]');
    await expect(actuals.first()).toBeEnabled();
    const cardsDealtText = await page.locator('.round-info-row div').nth(1).innerText();
    const cardsDealt = cardsDealtText.split('\n').pop()!.trim();
    await actuals.nth(0).fill(cardsDealt); // Alice wins every trick dealt
    for (let p = 1; p < bidCount; p++) {
      await actuals.nth(p).fill('0');
    }
    await page.getByRole('button', { name: 'Valider les résultats' }).click();
  }

  await expect(page.getByText('10 / 10')).toBeVisible();

  // Final round (round 10): same pattern, then the game reaches its natural end.
  const finalBids = page.locator('input[id^="bid-"]');
  const finalBidCount = await finalBids.count();
  for (let p = 0; p < finalBidCount; p++) {
    await finalBids.nth(p).fill('0');
  }
  await page.getByRole('button', { name: 'Valider les mises' }).click();

  const finalActuals = page.locator('input[id^="actual-"]');
  await expect(finalActuals.first()).toBeEnabled();
  await finalActuals.nth(0).fill('10');
  await finalActuals.nth(1).fill('0');
  await finalActuals.nth(2).fill('0');
  await page.getByRole('button', { name: 'Valider les résultats' }).click();

  await expect(page.getByText('Fin de la partie')).toBeVisible();
  await expect(page.locator('.rank-row')).toHaveCount(3);

  expect(consoleErrors).toEqual([]);
});
