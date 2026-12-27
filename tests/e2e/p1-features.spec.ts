import fs from 'node:fs/promises';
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
          <head><title>P1 验收测试页</title></head>
          <body>
            <p id="p1">第一条核心洞察：好产品应该尽量减少打断成本。</p>
            <p id="p2">第二条普通摘录：用于对比筛选与导出范围。</p>
          </body>
        </html>`);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      resolve({
        url: `http://127.0.0.1:${addr.port}/p1`,
        close: () =>
          new Promise<void>((resClose, rejClose) => {
            server.closeAllConnections();
            server.close((err) => (err ? rejClose(err) : resClose()));
          }),
      });
    });
  });
}

test('supports note/tag editing, search/tag filtering, and Markdown export download', async ({
  context,
  extensionId,
}) => {
  const server = await startFixtureServer();
  try {
    const webPage = await context.newPage();
    await webPage.goto(server.url, { waitUntil: 'load' });
    await webPage.locator('glint-overlay').waitFor({ state: 'attached' });

    const captureParagraph = async (selector: string) => {
      await webPage.evaluate((sel) => {
        const el = document.querySelector(sel);
        if (!el) throw new Error(`Missing ${sel}`);
        const range = document.createRange();
        range.selectNodeContents(el);
        const selObj = window.getSelection();
        selObj?.removeAllRanges();
        selObj?.addRange(range);
        document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      }, selector);

      const saveBtn = webPage.locator('[data-glint-save-btn="true"]');
      await expect(saveBtn).toBeVisible();
      await saveBtn.click();
      await expect(webPage.locator('[data-glint-toast="true"]')).toHaveText('已记录');
    };

    await captureParagraph('#p1');
    await captureParagraph('#p2');

    const sidepanel = await context.newPage();
    await sidepanel.goto(`chrome-extension://${extensionId}/sidepanel.html`);

    const text1 = '第一条核心洞察：好产品应该尽量减少打断成本。';
    const text2 = '第二条普通摘录：用于对比筛选与导出范围。';
    await expect(sidepanel.getByText(text1)).toBeVisible();
    await expect(sidepanel.getByText(text2)).toBeVisible();

    // Edit the card containing text1
    const card1 = sidepanel.locator('article', { hasText: text1 });
    await card1.getByRole('button', { name: '编辑' }).click();
    await card1.getByLabel('备注').fill('MVP 核心原则');
    await card1.getByLabel('标签').fill('重点 产品');
    await card1.getByRole('button', { name: '保存' }).click();

    await expect(card1.getByText('MVP 核心原则')).toBeVisible();
    await expect(card1.getByRole('button', { name: '#重点' })).toBeVisible();

    // Search by note text
    const searchInput = sidepanel.getByLabel('搜索记录');
    await searchInput.fill('核心原则');
    await expect(sidepanel.getByText(text1)).toBeVisible();
    await expect(sidepanel.getByText(text2)).toBeHidden();

    // Clear search, then filter by tag chip
    await searchInput.fill('');
    await expect(sidepanel.getByText(text2)).toBeVisible();

    const tagFilterSection = sidepanel.getByLabel('标签筛选');
    await tagFilterSection.getByRole('button', { name: '#重点' }).click();
    await expect(sidepanel.getByText(text1)).toBeVisible();
    await expect(sidepanel.getByText(text2)).toBeHidden();

    // Export filtered result and verify downloaded Markdown file
    const downloadPromise = sidepanel.waitForEvent('download');
    await sidepanel.getByRole('button', { name: '导出 Markdown' }).click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(/^glint-export-\d{8}\.md$/);
    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();

    const content = await fs.readFile(downloadPath!, 'utf-8');
    expect(content).toContain('# Glint 导出');
    expect(content).toContain('共 1 条');
    expect(content).toContain(`> ${text1}`);
    expect(content).toContain('- 标签：#重点 #产品');
    expect(content).toContain('- 备注：MVP 核心原则');
    expect(content).not.toContain(text2);
  } finally {
    await server.close();
  }
});
