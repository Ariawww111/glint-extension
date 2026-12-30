import fs from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from './fixtures';

function startFixtureAndMockAiServers(): Promise<{
  pageUrl: string;
  aiBaseUrl: string;
  close: () => Promise<void>;
}> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');

      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      if (req.url === '/v1/chat/completions' && req.method === 'POST') {
        let body = '';
        req.on('data', (chunk) => {
          body += chunk.toString();
        });
        req.on('end', () => {
          const isRefine = body.includes('摘录原文');
          const content = isRefine
            ? JSON.stringify({
                summary: 'AI 自动提炼：用轻量交互沉淀对话灵感',
                tags: ['AI提炼', '产品思考'],
              })
            : '## 核心主题\n- 轻量 AI 知识沉淀\n\n## 关键洞察\n- 减少打断成本可显著提升灵感记录率 [#1]\n\n## 下一步行动建议\n- 定期回顾并导出主题总结';

          res.writeHead(200, {
            'Content-Type': 'application/json; charset=utf-8',
            Connection: 'close',
          });
          res.end(
            JSON.stringify({
              choices: [{ message: { content } }],
            }),
          );
        });
        return;
      }

      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        Connection: 'close',
      });
      res.end(`<!doctype html>
        <html lang="zh-CN">
          <head><title>AI 功能验收页</title></head>
          <body>
            <p id="p1">与 AI 对话时的灵感如果不及时沉淀，很快就会在长对话中被淹没。</p>
          </body>
        </html>`);
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      const origin = `http://127.0.0.1:${addr.port}`;
      resolve({
        pageUrl: `${origin}/page`,
        aiBaseUrl: `${origin}/v1`,
        close: () =>
          new Promise<void>((resClose, rejClose) => {
            server.closeAllConnections();
            server.close((err) => (err ? rejClose(err) : resClose()));
          }),
      });
    });
  });
}

test('supports AI settings, card-level AI refine, and collection AI summary export', async ({
  context,
  extensionId,
}) => {
  const { pageUrl, aiBaseUrl, close } = await startFixtureAndMockAiServers();
  try {
    const webPage = await context.newPage();
    await webPage.goto(pageUrl, { waitUntil: 'load' });
    await webPage.locator('glint-overlay').waitFor({ state: 'attached' });

    await webPage.evaluate(() => {
      const el = document.querySelector('#p1');
      if (!el) throw new Error('Missing #p1');
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });

    const saveBtn = webPage.locator('[data-glint-save-btn="true"]');
    await expect(saveBtn).toBeVisible();
    await saveBtn.click();
    await expect(webPage.locator('[data-glint-toast="true"]')).toHaveText('已记录');

    const sidepanel = await context.newPage();
    await sidepanel.goto(`chrome-extension://${extensionId}/sidepanel.html`);

    const text1 = '与 AI 对话时的灵感如果不及时沉淀，很快就会在长对话中被淹没。';
    await expect(sidepanel.getByText(text1)).toBeVisible();

    // Configure AI settings
    await sidepanel.getByRole('button', { name: 'AI 设置' }).click();
    const settingsDialog = sidepanel.getByRole('dialog', { name: 'AI 设置' });
    await expect(settingsDialog).toBeVisible();
    await settingsDialog.getByLabel('API Key').fill('sk-mock-e2e');
    await settingsDialog.getByLabel('API Base URL').fill(aiBaseUrl);
    await settingsDialog.getByLabel('模型名称').fill('mock-model');
    await settingsDialog.getByRole('button', { name: '保存配置' }).click();
    await expect(settingsDialog).toBeHidden();

    // Card-level AI refine
    const card = sidepanel.locator('article', { hasText: text1 });
    await card.getByRole('button', { name: '✨ AI 整理' }).click();
    await expect(
      card.getByText('AI 自动提炼：用轻量交互沉淀对话灵感'),
    ).toBeVisible();
    await expect(card.getByRole('button', { name: '#AI提炼' })).toBeVisible();
    await expect(card.getByRole('button', { name: '#产品思考' })).toBeVisible();

    // Collection-level AI summary + export
    await sidepanel.getByRole('button', { name: '✨ AI 总结' }).click();
    const summaryDialog = sidepanel.getByRole('dialog', { name: 'AI 灵感总结' });
    await expect(summaryDialog).toBeVisible();
    await expect(summaryDialog.getByText(/轻量 AI 知识沉淀/)).toBeVisible();

    const [download] = await Promise.all([
      sidepanel.waitForEvent('download'),
      summaryDialog.getByRole('button', { name: '导出总结' }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^glint-ai-summary-\d{8}\.md$/);
    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();
    const content = await fs.readFile(downloadPath!, 'utf-8');
    expect(content).toContain('## 核心主题');
    expect(content).toContain('轻量 AI 知识沉淀');
  } finally {
    await close();
  }
});
