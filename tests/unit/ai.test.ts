import { describe, expect, it, vi } from 'vitest';
import {
  aiSummaryFileName,
  buildChatCompletionsUrl,
  mergeAiRefineIntoGlint,
  normalizeAiTags,
  parseAiRefineResponse,
  refineGlintWithAi,
  summarizeGlintsWithAi,
} from '../../src/core/ai';
import type { Glint } from '../../src/core/types';
import {
  AI_PRESETS,
  createLocalStorageAiConfigStore,
  DEFAULT_AI_CONFIG,
  isAiConfigured,
  normalizeAiConfig,
  type AiConfig,
} from '../../src/storage/aiConfig';

const sampleGlint: Glint = {
  id: 'g-1',
  text: '好的工具不应该打断用户的思考流，而应该在后台沉淀知识。',
  note: '',
  tags: [],
  source: {
    url: 'https://gemini.google.com/app/123',
    title: '产品设计讨论',
    platform: 'gemini',
  },
  createdAt: new Date(2026, 11, 29, 22, 30).getTime(),
  updatedAt: new Date(2026, 11, 29, 22, 30).getTime(),
  deletedAt: null,
};

const validConfig: AiConfig = {
  apiKey: 'sk-test-123',
  baseUrl: 'https://api.deepseek.com/v1',
  model: 'deepseek-chat',
};

describe('aiConfig', () => {
  it('validates and normalizes AI config', () => {
    expect(isAiConfigured(DEFAULT_AI_CONFIG)).toBe(false);
    expect(isAiConfigured(validConfig)).toBe(true);

    const normalized = normalizeAiConfig({
      apiKey: '  sk-abc  ',
      baseUrl: '  ',
      model: '  gpt-4o-mini ',
    });
    expect(normalized).toEqual({
      apiKey: 'sk-abc',
      baseUrl: DEFAULT_AI_CONFIG.baseUrl,
      model: 'gpt-4o-mini',
    });
  });

  it('persists and clears config in localStorage', () => {
    const store = createLocalStorageAiConfigStore('glint:test-ai-config');
    store.clear();
    expect(store.load()).toEqual(DEFAULT_AI_CONFIG);

    store.save(validConfig);
    expect(store.load()).toEqual(validConfig);

    store.clear();
    expect(store.load()).toEqual(DEFAULT_AI_CONFIG);
  });
});

describe('ai helpers', () => {
  it('builds chat completions URL without duplicating suffixes', () => {
    expect(buildChatCompletionsUrl('https://api.deepseek.com/v1')).toBe(
      'https://api.deepseek.com/v1/chat/completions',
    );
    expect(buildChatCompletionsUrl('https://api.deepseek.com/v1///')).toBe(
      'https://api.deepseek.com/v1/chat/completions',
    );
    expect(
      buildChatCompletionsUrl('https://example.com/v1/chat/completions'),
    ).toBe('https://example.com/v1/chat/completions');
  });

  it('formats AI summary export file name', () => {
    const ms = new Date(2026, 11, 29, 10, 0).getTime();
    expect(aiSummaryFileName(ms)).toBe('glint-ai-summary-20261229.md');
  });

  it('normalizes and parses JSON refine responses including fenced blocks', () => {
    expect(normalizeAiTags(['#产品', ' 效率 ', '产品', 'AI', '额外'])).toEqual([
      '产品',
      '效率',
      'AI',
    ]);

    const fenced = '```json\n{"summary":"减少打断才能沉淀灵感","tags":["#产品设计","知识管理"]}\n```';
    expect(parseAiRefineResponse(fenced)).toEqual({
      summary: '减少打断才能沉淀灵感',
      tags: ['产品设计', '知识管理'],
    });

    expect(() => parseAiRefineResponse('not json at all')).toThrow(/无法解析/);
  });

  it('merges AI refine results without overwriting existing user notes', () => {
    expect(
      mergeAiRefineIntoGlint(
        { note: '', tags: ['原有'] },
        { summary: '核心观点', tags: ['原有', 'AI'] },
      ),
    ).toEqual({
      note: '核心观点',
      tags: ['原有', 'AI'],
    });

    expect(
      mergeAiRefineIntoGlint(
        { note: '我的手动备注', tags: [] },
        { summary: '核心观点', tags: ['产品'] },
      ),
    ).toEqual({
      note: '我的手动备注\n[AI 提炼] 核心观点',
      tags: ['产品'],
    });
  });
});

describe('ai API calls', () => {
  it('calls chat completions endpoint for refineGlintWithAi', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: '{"summary":"低打断设计助力知识沉淀","tags":["产品设计","工作流"]}',
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const result = await refineGlintWithAi(
      sampleGlint,
      validConfig,
      mockFetch as unknown as typeof fetch,
    );

    expect(result).toEqual({
      summary: '低打断设计助力知识沉淀',
      tags: ['产品设计', '工作流'],
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.deepseek.com/v1/chat/completions');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe(
      'Bearer sk-test-123',
    );
  });

  it('calls chat completions endpoint for summarizeGlintsWithAi', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: '## 核心主题\n- 低打断知识管理\n\n## 关键洞察\n- 减少打断 [#1]',
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const markdown = await summarizeGlintsWithAi(
      [sampleGlint],
      validConfig,
      mockFetch as unknown as typeof fetch,
    );

    expect(markdown).toContain('## 核心主题');
    expect(markdown).toContain('[#1]');
  });

  it('throws friendly errors on 401 and unconfigured settings', async () => {
    await expect(
      refineGlintWithAi(sampleGlint, DEFAULT_AI_CONFIG),
    ).rejects.toThrow(/AI 设置/);

    const unauthorizedFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { message: 'Invalid key' } }), {
        status: 401,
      }),
    );

    await expect(
      refineGlintWithAi(
        sampleGlint,
        validConfig,
        unauthorizedFetch as unknown as typeof fetch,
      ),
    ).rejects.toThrow(/API Key 无效/);
  });
});
