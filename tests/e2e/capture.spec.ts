import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from './fixtures';

interface StoredGlint {
  id: string;
  text: string;
  source: {
    url: string;
    title: string;
    platform: string;
  };
}

function startFixtureServer(): Promise<{ url: string; close: () => Promise<void> }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        Connection: 'close',
      });
      res.end(`<!doctype html>
        <html lang="zh-CN">
          <head><title>Gemini 模拟对话</title></head>
          <body>
            <article>
              <p id="quote-1">好观点藏在长对话里，当时来不及记，之后又很难翻回去找。</p>
              <p id="quote-2">第二段用于验证多条记录与去重逻辑。</p>
            </article>
          </body>
        </html>`);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      resolve({
        url: `http://127.0.0.1:${addr.port}/chat/1`,
        close: () =>
          new Promise<void>((resClose, rejClose) => {
            server.closeAllConnections();
            server.close((err) => (err ? rejClose(err) : resClose()));
          }),
      });
    });
  });
}

async function readGlintsFromExtensionDb(
  page: import('@playwright/test').Page,
): Promise<StoredGlint[]> {
  return page.evaluate(
    () =>
      new Promise<StoredGlint[]>((resolve, reject) => {
        const req = indexedDB.open('glint');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('glints')) {
            db.close();
            resolve([]);
            return;
          }
          const tx = db.transaction('glints', 'readonly');
          const getAll = tx.objectStore('glints').getAll();
          getAll.onsuccess = () => {
            db.close();
            resolve(getAll.result as StoredGlint[]);
          };
          getAll.onerror = () => {
            db.close();
            reject(getAll.error);
          };
        };
      }),
  );
}

test('captures selected text via floating button, shows toast, persists to IndexedDB, and deduplicates', async ({
  context,
  extensionId,
}) => {
  const server = await startFixtureServer();
  try {
    const page = await context.newPage();
    await page.goto(server.url, { waitUntil: 'load' });
    await page.locator('glint-overlay').waitFor({ state: 'attached' });

    // Select text in #quote-1 and trigger mouseup
    const selectParagraph = async (selector: string) => {
      await page.evaluate((sel) => {
        const el = document.querySelector(sel);
        if (!el) throw new Error(`Missing element ${sel}`);
        const range = document.createRange();
        range.selectNodeContents(el);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      }, selector);
    };

    await selectParagraph('#quote-1');

    const saveButton = page.locator('[data-glint-save-btn="true"]');
    await expect(saveButton).toBeVisible();
    await saveButton.click();

    await expect(saveButton).toBeHidden();
    const toast = page.locator('[data-glint-toast="true"]');
    await expect(toast).toBeVisible();
    await expect(toast).toHaveText('已记录');

    // Verify record persisted in extension's IndexedDB
    const extPage = await context.newPage();
    await extPage.goto(`chrome-extension://${extensionId}/sidepanel.html`);
    const recordsAfterFirst = await readGlintsFromExtensionDb(extPage);
    expect(recordsAfterFirst).toHaveLength(1);
    expect(recordsAfterFirst[0]?.text).toBe(
      '好观点藏在长对话里，当时来不及记，之后又很难翻回去找。',
    );
    expect(recordsAfterFirst[0]?.source).toEqual({
      url: server.url,
      title: 'Gemini 模拟对话',
      platform: 'other',
    });

    // Save identical selection again within 3s -> toast still shows, DB count remains 1
    await page.bringToFront();
    await selectParagraph('#quote-1');
    await expect(saveButton).toBeVisible();
    await saveButton.click();
    await expect(toast).toBeVisible();
    await expect(toast).toHaveText('已记录');

    const recordsAfterDuplicate = await readGlintsFromExtensionDb(extPage);
    expect(recordsAfterDuplicate).toHaveLength(1);
  } finally {
    await server.close();
  }
});

test('still captures when host page clears selection on capture-phase pointerdown', async ({
  context,
  extensionId,
}) => {
  const server = await startFixtureServer();
  try {
    const page = await context.newPage();
    await page.goto(server.url, { waitUntil: 'load' });
    await page.locator('glint-overlay').waitFor({ state: 'attached' });

    // Simulate SPA frameworks (e.g. Gemini/Angular/Radix) clearing selection on window capture pointerdown.
    await page.evaluate(() => {
      window.addEventListener(
        'pointerdown',
        () => {
          window.getSelection()?.removeAllRanges();
        },
        true,
      );
    });

    await page.evaluate(() => {
      const el = document.querySelector('#quote-2');
      if (!el) throw new Error('Missing #quote-2');
      const range = document.createRange();
      range.selectNodeContents(el);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });

    const saveButton = page.locator('[data-glint-save-btn="true"]');
    await expect(saveButton).toBeVisible();
    await saveButton.click();

    await expect(saveButton).toBeHidden();
    const toast = page.locator('[data-glint-toast="true"]');
    await expect(toast).toBeVisible();
    await expect(toast).toHaveText('已记录');

    const extPage = await context.newPage();
    await extPage.goto(`chrome-extension://${extensionId}/sidepanel.html`);
    const records = await readGlintsFromExtensionDb(extPage);
    expect(records).toHaveLength(1);
    expect(records[0]?.text).toBe('第二段用于验证多条记录与去重逻辑。');
  } finally {
    await server.close();
  }
});
