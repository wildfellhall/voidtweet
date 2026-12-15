import { test, expect, type Page } from '@playwright/test';

const key = 'voidtweet.journal.v1';
const composer = (page: Page) => page.getByRole('region', { name: 'Write a thought' });

async function blankJournal(page: Page) {
  await page.addInitScript(() => { if (!localStorage.getItem('voidtweet.journal.v1')) localStorage.setItem('voidtweet.journal.v1', '[]'); });
  await page.goto('/');
}
async function photo(page: Page, name = 'sky.png') {
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 960; canvas.height = 640;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#c6e0eb'; ctx.fillRect(0, 0, 960, 640);
    ctx.fillStyle = '#3b6064'; ctx.beginPath(); ctx.moveTo(0, 580); ctx.lineTo(330, 260); ctx.lineTo(650, 640); ctx.fill();
    ctx.fillStyle = '#577d73'; ctx.beginPath(); ctx.moveTo(280, 640); ctx.lineTo(680, 330); ctx.lineTo(960, 570); ctx.lineTo(960, 640); ctx.fill();
    ctx.fillStyle = '#fff9dc'; ctx.beginPath(); ctx.arc(735, 155, 60, 0, Math.PI * 2); ctx.fill();
    return canvas.toDataURL('image/png').split(',')[1];
  });
  return { name, mimeType: 'image/png', buffer: Buffer.from(data, 'base64') };
}
async function oneMinute(page: Page) {
  await page.getByRole('button', { name: /Returns in/ }).click();
  await page.getByRole('button', { name: '1 minute', exact: true }).click();
}
async function post(page: Page) { await composer(page).getByRole('button', { name: 'Post', exact: true }).click(); }

// Use isolated browser contexts and synthetic canvas fixtures; no personal images or journal data.
test('image drafts, alt text, emojis, returned media, metrics, and replies survive reloads', async ({ page }) => {
  await page.clock.install();
  await blankJournal(page);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.getByLabel('Attach images').setInputFiles([await photo(page), await photo(page, 'second.png')]);
  await expect(composer(page).locator('.media-tile img')).toHaveCount(2);
  await page.getByRole('button', { name: 'Edit description for image 1' }).click();
  await page.getByLabel('Describe what’s in this image.').fill('Green mountains beneath a pale blue sky.');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  const text = page.getByRole('textbox', { name: 'Your thought', exact: true });
  await text.fill('A little fresh air.');
  await text.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(9, 9));
  await page.getByRole('button', { name: 'Add emoji', exact: true }).click();
  await page.getByRole('textbox', { name: 'Search emojis' }).fill('sparkles');
  await page.getByRole('button', { name: 'sparkles', exact: true }).click();
  await expect(text).toHaveValue('A little ✨fresh air.');
  await page.reload();
  await expect(text).toHaveValue('A little ✨fresh air.');
  await expect(composer(page).getByAltText('Green mountains beneath a pale blue sky.')).toBeVisible();
  await oneMinute(page); await post(page);
  await expect(page.locator('article')).toHaveCount(0);
  await expect(composer(page).locator('img')).toHaveCount(0);
  expect(await page.locator('body').innerHTML()).not.toContain('Green mountains beneath');
  await page.clock.fastForward(61_000);
  const article = page.locator('article');
  await expect(article).toHaveCount(1);
  await expect(article.locator('.media-tile img')).toHaveCount(2);
  const counts = await article.locator('.thought-actions > button span').allTextContents();
  expect(counts).toHaveLength(4);
  await article.getByRole('button', { name: 'Like', exact: true }).click();
  await article.getByRole('button', { name: 'Repost', exact: true }).click();
  await page.reload();
  await expect(article.getByRole('button', { name: 'Unlike', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(article.getByRole('button', { name: 'Undo repost', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await article.getByRole('button', { name: 'Unlike', exact: true }).click();
  await article.getByRole('button', { name: 'Undo repost', exact: true }).click();
  expect(await article.locator('.thought-actions > button span').allTextContents()).toEqual(counts);
  await article.getByRole('button', { name: 'View post activity' }).click();
  await expect(page.getByRole('dialog')).toContainText('Simulated engagement');
  await expect(page.locator('.engagement-details > div')).toHaveCount(4);
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await article.getByRole('button', { name: /Open image 1/ }).click();
  await expect(page.getByRole('dialog').locator('img')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.viewer-caption')).toContainText('2 / 2');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.viewer-caption')).toContainText('1 / 2');
  await page.getByRole('button', { name: 'Next image' }).click();
  await expect(page.locator('.viewer-caption')).toContainText('2 / 2');
  await page.keyboard.press('Escape');
  await article.getByRole('button', { name: 'Read description for image 1' }).click();
  await expect(page.getByRole('dialog')).toContainText('Green mountains beneath a pale blue sky.');
  await page.keyboard.press('Escape');
  await article.getByRole('button', { name: 'Reply', exact: true }).click();
  await expect(page.getByRole('dialog').locator('img')).toHaveCount(2);
  await page.getByRole('textbox', { name: 'Your reply', exact: true }).fill('Still a good reminder. ');
  await page.getByRole('button', { name: 'Add emoji to reply' }).click();
  await page.getByRole('textbox', { name: 'Search emojis' }).fill('herb leaf');
  await page.getByRole('textbox', { name: 'Search emojis' }).press('Enter');
  await expect(page.getByRole('dialog', { name: 'Reply to your post', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'herb leaf', exact: true }).click();
  await page.getByRole('button', { name: 'Add emoji to reply' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Reply to your post', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Your reply' })).toBeFocused();
  await page.getByRole('dialog').getByRole('button', { name: 'Reply', exact: true }).click();
  await expect(article.locator('.reply-thread')).toContainText('Still a good reminder. 🌿');
  await expect(article.locator('.reply-thread .avatar')).toHaveCount(1);
  await page.reload();
  await expect(article.locator('.reply-thread')).toContainText('Still a good reminder. 🌿');
  await page.getByRole('button', { name: 'Open settings', exact: true }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export your journal' }).click();
  const stream = await (await downloadPromise).createReadStream();
  const chunks: Buffer[] = []; for await (const chunk of stream!) chunks.push(chunk);
  const data = JSON.parse(Buffer.concat(chunks).toString());
  expect(data.thoughts[0].images[0].dataUrl).toMatch(/^data:image\/png;base64,/);
  expect(data.thoughts[0].images[0].alt).toBe('Green mountains beneath a pale blue sky.');
  await page.keyboard.press('Escape');
  await page.screenshot({ path: 'artifacts/media-replies-desktop.png', fullPage: true });
  await article.getByRole('button', { name: /More options/ }).click();
  await article.getByRole('button', { name: 'Resurface in one week' }).click();
  await expect(article).toHaveCount(0);
  expect(await page.locator('body').innerHTML()).not.toContain('Green mountains beneath');
  await page.clock.fastForward(7 * 86_400_000 + 1000);
  await expect(article.locator('img')).toHaveCount(2);
  await article.getByRole('button', { name: /More options/ }).click();
  await page.getByRole('button', { name: 'Delete post', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(article).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => new Promise<number>((resolve, reject) => {
    const open = indexedDB.open('voidtweet.media', 1);
    open.onsuccess = () => { const req = open.result.transaction('images').objectStore('images').count(); req.onsuccess = () => { resolve(req.result); open.result.close(); }; req.onerror = reject; };
  }))).toBe(0);
  expect(errors).toEqual([]);
});

test('image-only posts, four-image layouts, removal, and invalid files are handled', async ({ page }) => {
  await page.clock.install(); await blankJournal(page);
  await page.getByLabel('Attach images').setInputFiles({ name: 'not-an-image.txt', mimeType: 'text/plain', buffer: Buffer.from('text') });
  await expect(page.getByRole('alert')).toContainText('JPEG, PNG, WebP, or GIF');
  await page.getByLabel('Attach images').setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('invalid bytes') });
  await expect(page.getByRole('alert')).toContainText('could not be opened');
  const file = await photo(page);
  await page.getByLabel('Attach images').setInputFiles([file, file, file, file, file]);
  await expect(page.getByRole('alert')).toContainText('up to four images');
  await page.getByLabel('Attach images').setInputFiles([file, file, file, file]);
  await expect(composer(page).locator('.media-tile img')).toHaveCount(4);
  await expect(page.getByRole('button', { name: 'Add images', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Remove image 2' }).click();
  await expect(composer(page).locator('.media-tile')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Add images', exact: true })).toBeEnabled();
  await oneMinute(page); await post(page);
  await expect(page.locator('article')).toHaveCount(0);
  await page.reload(); await page.clock.fastForward(61_000);
  await expect(page.locator('article .media-tile img')).toHaveCount(3);
  await expect(page.locator('.media-count-3')).toHaveCSS('grid-template-rows', /\d/);
});

test('paste and drop attach local images, and emoji sequences keep their full character budget', async ({ page }) => {
  await blankJournal(page);
  const file = await photo(page);
  await page.getByRole('textbox', { name: 'Your thought', exact: true }).evaluate((element, base64) => {
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const transfer = new DataTransfer(); transfer.items.add(new File([bytes], 'paste.png', { type: 'image/png' }));
    element.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: transfer }));
  }, file.buffer.toString('base64'));
  await expect(composer(page).locator('img')).toHaveCount(1);
  await composer(page).evaluate((element, base64) => {
    const transfer = new DataTransfer(); transfer.items.add(new File([Uint8Array.from(atob(base64), c => c.charCodeAt(0))], 'drop.png', { type: 'image/png' }));
    element.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
  }, file.buffer.toString('base64'));
  await expect(composer(page).locator('img')).toHaveCount(2);
  await page.getByRole('textbox', { name: 'Your thought', exact: true }).fill('👩🏽‍💻'.repeat(500));
  await expect(composer(page).getByRole('button', { name: 'Post', exact: true })).toBeEnabled();
  await expect(page.getByLabel('0 characters remaining')).toBeVisible();
  await page.getByRole('textbox', { name: 'Your thought', exact: true }).fill('👩🏽‍💻'.repeat(501));
  await expect(composer(page).getByRole('button', { name: 'Post', exact: true })).toBeDisabled();
});

test('a failed journal save retains both the draft and attached images', async ({ page }) => {
  await blankJournal(page);
  await page.getByLabel('Attach images').setInputFiles(await photo(page));
  await expect(composer(page).locator('img')).toHaveCount(1);
  await page.getByRole('textbox', { name: 'Your thought', exact: true }).fill('Keep my draft.');
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) { if (name === 'voidtweet.journal.v1') throw new DOMException('Full', 'QuotaExceededError'); original.call(this, name, value); };
  });
  await post(page);
  await expect(page.getByRole('alert')).toContainText('Unable to save this change');
  await expect(page.getByRole('textbox', { name: 'Your thought', exact: true })).toHaveValue('Keep my draft.');
  await expect(composer(page).locator('img')).toHaveCount(1);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), key)).toHaveLength(0);
  await page.reload();
  await expect(composer(page).locator('img')).toHaveCount(1);
  await expect(page.getByRole('textbox', { name: 'Your thought', exact: true })).toHaveValue('Keep my draft.');
  await post(page);
  await expect(composer(page).locator('img')).toHaveCount(0);
});

for (const width of [320, 390]) test(`media, emoji picker, and actions fit a ${width}px phone in both themes`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 });
  await page.clock.install(); await blankJournal(page);
  const file = await photo(page);
  await page.getByLabel('Attach images').setInputFiles([file, file, file, file]);
  await expect(composer(page).locator('img')).toHaveCount(4);
  for (const theme of ['light', 'dark']) {
    await page.getByRole('navigation', { name: 'Mobile navigation' }).getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('radio', { name: theme === 'light' ? 'Light' : 'Dark', exact: true }).check();
    await page.getByRole('button', { name: 'Close dialog' }).click();
    await page.getByRole('button', { name: 'Add emoji' }).click();
    const box = await page.getByRole('dialog', { name: 'Choose an emoji' }).boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('textbox', { name: 'Your thought', exact: true })).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  await oneMinute(page); await post(page); await page.clock.fastForward(61_000);
  await expect(page.locator('article .media-tile img')).toHaveCount(4);
  const actions = await page.locator('.thought-actions button').evaluateAll(buttons => buttons.map(button => { const r = button.getBoundingClientRect(); return { left: r.left, right: r.right }; }));
  expect(actions.every(action => action.left >= 0 && action.right <= width)).toBe(true);
  for (let i = 1; i < actions.length; i++) expect(actions[i].left).toBeGreaterThanOrEqual(actions[i - 1].right - 1);
  await page.locator('article').getByRole('button', { name: 'Reply', exact: true }).click();
  await page.getByRole('textbox', { name: 'Your reply' }).fill('A reply with room to read.');
  await page.getByRole('button', { name: 'Add emoji to reply' }).click();
  const replyPicker = page.getByRole('dialog', { name: 'Choose an emoji', exact: true });
  const pickerBox = await replyPicker.boundingBox();
  expect(pickerBox!.x).toBeGreaterThanOrEqual(0); expect(pickerBox!.x + pickerBox!.width).toBeLessThanOrEqual(width);
  await page.screenshot({ path: `artifacts/reply-picker-${width}.png`, fullPage: true });
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').getByRole('button', { name: 'Reply', exact: true }).click();
  await page.screenshot({ path: `artifacts/media-replies-${width}.png`, fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
