import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from './fixtures';

function startFixtureServer(): Promise<{ url: string; close: () => Promise<void> }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        Connection: 'close',
      });
      res.end(`<!doctype html>
        <html lang="zh-CN">
          <head><title>侧边栏联动测试页</title></head>
          <body>
            <p id="target">侧边栏应该实时显示这段被选中的文字，并支持删除和撤销。</p>
          </body>
        </html>`);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      resolve({
        url: `http://127.0.0.1:${addr.port}/demo`,
        close: () =>
          new Promise<void>((resClose, rejClose) => {
            server.closeAllConnections();
            server.close((err) => (err ? rejClose(err) : resClose()));
          }),
      });
    });
  });
}

test('sidepanel updates live on capture and supports delete with undo', async ({
  context,
  extensionId,
}) => {
  const server = await startFixtureServer();
  try {
    // 1. Open sidepanel first and verify empty state
    const sidepanel = await context.newPage();
    await sidepanel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
    await expect(sidepanel.getByText(/还没有记录/)).toBeVisible();

    // 2. Capture text on a web page in another tab
    const webPage = await context.newPage();
    await webPage.goto(server.url, { waitUntil: 'load' });
    await webPage.locator('glint-overlay').waitFor({ state: 'attached' });

    await webPage.evaluate(() => {
      const el = document.querySelector('#target');
      if (!el) throw new Error('Missing #target');
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });

    const saveButton = webPage.locator('[data-glint-save-btn="true"]');
    await expect(saveButton).toBeVisible();
    await saveButton.click();
    await expect(webPage.locator('[data-glint-toast="true"]')).toHaveText('已记录');

    // 3. Without reloading sidepanel, verify the new card appears live
    await sidepanel.bringToFront();
    const expectedText = '侧边栏应该实时显示这段被选中的文字，并支持删除和撤销。';
    await expect(sidepanel.getByText(expectedText)).toBeVisible();
    await expect(sidepanel.getByText('侧边栏联动测试页')).toBeVisible();

    // 4. Delete and then undo
    await sidepanel.getByRole('button', { name: '删除' }).click();
    await expect(sidepanel.getByText(expectedText)).toBeHidden();
    const undoBtn = sidepanel.getByRole('button', { name: '撤销' });
    await expect(undoBtn).toBeVisible();

    await undoBtn.click();
    await expect(sidepanel.getByText(expectedText)).toBeVisible();

    // 5. Delete again and confirm empty state returns
    await sidepanel.getByRole('button', { name: '删除' }).click();
    await expect(sidepanel.getByText(/还没有记录/)).toBeVisible();
  } finally {
    await server.close();
  }
});
