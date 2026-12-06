import { expect, test, type Page } from '@playwright/test';

const id = (page: Page, testId: string) => page.getByTestId(testId);
const api = <T>(page: Page, fn: string) => page.evaluate(`window.deadlockInn.${fn}`) as Promise<T>;

/** Scrolls the hotel after the page's own first scroll (done a frame after load), so the two never race. */
async function scrollHotel(page: Page, to: 'top' | 'bottom' | number) {
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await id(page, 'scroller').evaluate((el, t) => (el.scrollTop = t === 'top' ? 0 : t === 'bottom' ? el.scrollHeight : t), to);
}

test('opens on the first level with every level listed', async ({ page }) => {
  await page.goto('/');
  await expect(id(page, 'scenario').locator('option')).toHaveCount(6);
  await expect(id(page, 'scenario')).toHaveValue('standoff');
  await expect(id(page, 'clock')).toContainText('Day 1, 14:00');
  await expect(id(page, 'panel')).toContainText('The Standoff');
  expect(await api<number>(page, 'tick()')).toBe(0);
});

test('a moment opened by URL is the same moment every time', async ({ page }) => {
  await page.goto('/?scenario=standoff&seed=1&tick=588');
  const first = await api<string>(page, 'hash()');
  await expect(id(page, 'incident-count')).toHaveText('(1)');
  await page.goto('/?scenario=standoff&seed=1&tick=588');
  expect(await api<string>(page, 'hash()')).toBe(first);
  await id(page, 'tab-incidents').click();
  await expect(id(page, 'incident')).toContainText('STANDOFF!');
  await expect(id(page, 'incident')).toContainText('Bolt holds the cart and waits for the elevator');
});

test('the tree view shows where a stuck robot is stuck', async ({ page }) => {
  await page.goto('/?scenario=standoff&seed=1&tick=588&select=r0');
  await expect(id(page, 'inspect-name')).toContainText('Bolt');
  const active = id(page, 'tree').locator('.active');
  await expect(active).toHaveText('WaitFor elevator');
  await expect(id(page, 'panel')).toContainText('Sudsy has it');
});

test('playing After You! pauses on the livelock with a banner', async ({ page }) => {
  await page.goto('/?scenario=after-you&seed=1');
  await id(page, 'speed-16').click();
  await id(page, 'play').click();
  await expect.poll(() => api<boolean>(page, 'playing()'), { timeout: 15_000 }).toBe(false);
  await expect(id(page, 'banner')).toBeVisible();
  await expect(id(page, 'banner')).toContainText('AFTER YOU!');
  const incidents = await api<{ kind: string; tick: number }[]>(page, 'incidents()');
  expect(incidents.map((i) => i.kind)).toEqual(['livelock']);
  expect(await api<number>(page, 'tick()')).toBe(incidents[0].tick + 1);
});

test('Show me jumps to the moment of an incident', async ({ page }) => {
  await page.goto('/?scenario=grand-opening&seed=1&tick=900');
  await id(page, 'tab-incidents').click();
  const incidents = await api<{ tick: number; robots: number[] }[]>(page, 'incidents()');
  expect(incidents.length).toBeGreaterThan(0);
  await id(page, 'jump-0').click();
  expect(await api<number>(page, 'tick()')).toBe(incidents[0].tick + 1);
  await expect(id(page, 'tree')).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`tick=${incidents[0].tick + 1}`));
});

test('clicking a robot on the canvas selects it', async ({ page }) => {
  await page.goto('/?scenario=standoff&seed=1');
  await id(page, 'intro-close').click();
  const canvas = id(page, 'hotel');
  // Bolt starts on the lobby floor at cell 3. Canvas: 36 px cells, lobby floor line at y 876.
  const box = (await canvas.boundingBox())!;
  const k = box.width / 1080;
  await scrollHotel(page, 'bottom');
  const after = (await canvas.boundingBox())!;
  await page.mouse.click(after.x + (3 * 36 + 18) * k, after.y + (876 - 30) * k);
  await expect(id(page, 'inspect-name')).toContainText('Bolt');
  await expect(page).toHaveURL(/select=r0/);
});

test('step advances one tick and changing the seed restarts the level', async ({ page }) => {
  await page.goto('/?scenario=towel-fight');
  await id(page, 'step').click();
  await id(page, 'step').click();
  expect(await api<number>(page, 'tick()')).toBe(2);
  await id(page, 'seed').fill('5');
  await id(page, 'seed').press('Enter');
  expect(await api<number>(page, 'tick()')).toBe(0);
  await expect(page).toHaveURL(/seed=5/);
});

test('looks right: the Supply Closet standoff', async ({ page }) => {
  await page.goto('/?scenario=philosophers&seed=6&tick=619&select=r0');
  await scrollHotel(page, 'bottom');
  await expect(page).toHaveScreenshot('philosophers-standoff.png');
});

test('looks right: a busy hotel', async ({ page }) => {
  await page.goto('/?scenario=grand-opening&seed=1&tick=400');
  await scrollHotel(page, 'top');
  await expect(page).toHaveScreenshot('grand-opening.png');
});

test('the Guests tab lists every party, with the news and the room map', async ({ page }) => {
  await page.goto('/?scenario=grand-opening&seed=1&tick=600');
  await id(page, 'tab-guests').click();
  await expect(id(page, 'newspaper')).toContainText('The Daily Squeak');
  await expect(id(page, 'room-map').locator('button')).toHaveCount(25);
  const rows = id(page, 'party-row');
  expect(await rows.count()).toBeGreaterThan(5);
  await rows.first().locator('button.link').click();
  await expect(id(page, 'guest-needs')).toBeVisible();
  await expect(id(page, 'guest-mood')).toContainText(/delighted|happy|okay|grumpy|furious/);
  await expect(page).toHaveURL(/select=g\d+/);
});

test('clicking an empty part of a room inspects the room', async ({ page }) => {
  await page.goto('/?scenario=grand-opening&seed=1&tick=600');
  await id(page, 'tab-guests').click();
  await id(page, 'room-map').locator('button', { hasText: '305' }).click();
  await expect(id(page, 'inspect-name')).toContainText('Room 305');
  await expect(page).toHaveURL(/select=m14/);
  await page.goto('/?scenario=grand-opening&seed=1&tick=600&select=m14');
  await expect(id(page, 'inspect-name')).toContainText('Room 305');
});

test('reviews can be filtered', async ({ page }) => {
  await page.goto('/?scenario=grand-opening&seed=1&tick=2000');
  await id(page, 'tab-reviews').click();
  const all = await id(page, 'review').count();
  expect(all).toBeGreaterThan(3);
  await page.locator('select[data-review-filter]').selectOption('low');
  const low = await id(page, 'review').count();
  expect(low).toBeLessThan(all);
});

test('looks right: guests at home', async ({ page }) => {
  await page.goto('/?scenario=towel-fight&seed=1&tick=500&tab=guests');
  await scrollHotel(page, 200);
  await expect(page).toHaveScreenshot('guests-at-home.png');
});

test('a level opens with its intro card, and Play closes it', async ({ page }) => {
  await page.goto('/?scenario=after-you&seed=1');
  await expect(id(page, 'intro')).toContainText('Livelock');
  await id(page, 'play').click();
  await expect(id(page, 'intro-layer')).toBeHidden();
  await page.goto('/?scenario=after-you&seed=1&tick=50');
  await expect(id(page, 'intro-layer')).toBeHidden();
});

test('keyboard: ? shows the shortcuts, space plays, N jumps to the next trouble', async ({ page }) => {
  await page.goto('/?scenario=standoff&seed=1');
  await page.keyboard.press('Escape');
  await expect(id(page, 'intro-layer')).toBeHidden();
  await page.keyboard.press('?');
  await expect(id(page, 'help')).toContainText('Keyboard shortcuts');
  await page.keyboard.press('Escape');
  await expect(id(page, 'help')).toBeHidden();
  await page.keyboard.press('n');
  const first = (await api<{ tick: number }[]>(page, 'incidents()'))[0];
  expect(await api<number>(page, 'tick()')).toBe(first.tick + 1);
  await page.keyboard.press(']');
  await expect(id(page, 'inspect-name')).toBeVisible();
  await page.keyboard.press(' ');
  expect(await api<boolean>(page, 'playing()')).toBe(true);
});

test('the timeline replays to any tick and marks every incident', async ({ page }) => {
  await page.goto('/?scenario=grand-opening&seed=1&tick=900');
  const marks = id(page, 'timeline-marks').locator('.mark');
  expect(await marks.count()).toBe((await api<unknown[]>(page, 'incidents()')).length);
  await id(page, 'timeline').fill('300');
  await id(page, 'timeline').dispatchEvent('change');
  expect(await api<number>(page, 'tick()')).toBe(300);
  await expect(id(page, 'timeline-readout')).toContainText('tick 300');
});
