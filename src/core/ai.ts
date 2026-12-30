import { formatDateTime } from './markdown';
import { PLATFORM_LABELS } from './platform';
import type { Glint } from './types';
import { isAiConfigured, type AiConfig } from '../storage/aiConfig';

export interface AiRefineResult {
  summary: string;
  tags: string[];
}

export interface AiService {
  refineGlint(glint: Glint, config: AiConfig): Promise<AiRefineResult>;
  summarizeGlints(glints: Glint[], config: AiConfig): Promise<string>;
}

interface ChatMessage {
  role: 'system' | 'user';
  content: string;
}

interface OpenAiChatResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
  error?: {
    message?: string;
  };
}

const MAX_SUMMARY_GLINTS = 50;
const MAX_REFINE_TAGS = 3;

export function buildChatCompletionsUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/chat/completions')) {
    return trimmed;
  }
  return `${trimmed}/chat/completions`;
}

export function aiSummaryFileName(ms: number): string {
  const d = new Date(ms);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `glint-ai-summary-${year}${month}${day}.md`;
}

export function normalizeAiTags(rawTags: unknown): string[] {
  if (!Array.isArray(rawTags)) {
    return [];
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of rawTags) {
    if (typeof item !== 'string') {
      continue;
    }
    const cleaned = item.trim().replace(/^#+/, '').replace(/\s+/g, '');
    if (!cleaned || seen.has(cleaned)) {
      continue;
    }
    seen.add(cleaned);
    result.push(cleaned);
    if (result.length >= MAX_REFINE_TAGS) {
      break;
    }
  }
  return result;
}

export function parseAiRefineResponse(raw: string): AiRefineResult {
  const trimmed = raw.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch?.[1] ? fencedMatch[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');

  if (start === -1 || end === -1 || end <= start) {
    throw new Error('AI 返回格式无法解析，请重试');
  }

  let parsed: { summary?: unknown; tags?: unknown };
  try {
    parsed = JSON.parse(candidate.slice(start, end + 1)) as {
      summary?: unknown;
      tags?: unknown;
    };
  } catch {
    throw new Error('AI 返回格式无法解析，请重试');
  }

  const summary = typeof parsed.summary === 'string' ? parsed.summary.trim() : '';
  const tags = normalizeAiTags(parsed.tags);

  if (!summary && tags.length === 0) {
    throw new Error('AI 未返回有效摘要或标签，请重试');
  }

  return { summary, tags };
}

export function mergeAiRefineIntoGlint(
  glint: Pick<Glint, 'note' | 'tags'>,
  result: AiRefineResult,
): Pick<Glint, 'note' | 'tags'> {
  const existingNote = glint.note.trim();
  const summary = result.summary.trim();
  let nextNote = glint.note;
  if (summary.length > 0) {
    if (existingNote.length === 0) {
      nextNote = summary;
    } else if (!existingNote.includes(summary)) {
      nextNote = `${existingNote}\n[AI 提炼] ${summary}`;
    }
  }

  const mergedTags: string[] = [];
  const seen = new Set<string>();
  for (const tag of [...glint.tags, ...result.tags]) {
    const cleaned = tag.trim();
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      mergedTags.push(cleaned);
    }
  }

  return {
    note: nextNote,
    tags: mergedTags,
  };
}

async function callChatCompletion(
  config: AiConfig,
  messages: ChatMessage[],
  fetchFn: typeof fetch,
  temperature = 0.3,
): Promise<string> {
  if (!isAiConfigured(config)) {
    throw new Error('请先在「AI 设置」中填写 API Key、接口地址和模型名称');
  }

  const url = buildChatCompletionsUrl(config.baseUrl);
  let response: Response;
  try {
    response = await fetchFn(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: config.model.trim(),
        messages,
        temperature,
      }),
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(`无法连接 AI 接口，请检查网络或 Base URL（${detail}）`);
  }

  let data: OpenAiChatResponse | null = null;
  try {
    data = (await response.json()) as OpenAiChatResponse;
  } catch {
    // Non-JSON error body handled below
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error('API Key 无效或无访问权限，请检查 AI 设置');
    }
    if (response.status === 429) {
      throw new Error('AI 接口请求过于频繁或额度不足，请稍后再试');
    }
    const apiMessage = data?.error?.message?.trim();
    throw new Error(
      apiMessage
        ? `AI 接口错误（${response.status}）：${apiMessage}`
        : `AI 接口请求失败（HTTP ${response.status}）`,
    );
  }

  const content = data?.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error('AI 返回了空内容，请重试');
  }
  return content;
}

export async function refineGlintWithAi(
  glint: Glint,
  config: AiConfig,
  fetchFn: typeof fetch = fetch,
): Promise<AiRefineResult> {
  const platformLabel = PLATFORM_LABELS[glint.source.platform];
  const userLines = [
    `来源平台：${platformLabel}`,
    glint.source.title ? `页面标题：${glint.source.title}` : '',
    `摘录原文：\n${glint.text}`,
  ].filter(Boolean);

  const raw = await callChatCompletion(
    config,
    [
      {
        role: 'system',
        content:
          '你是个人知识卡片整理助手。请根据用户收藏的 AI 对话摘录，提炼一句凝练的核心观点（不超过 50 字），并给出 1 到 3 个简短中文标签（不要包含 # 符号）。请严格只返回 JSON，格式为：{"summary":"...","tags":["标签1","标签2"]}。',
      },
      {
        role: 'user',
        content: userLines.join('\n'),
      },
    ],
    fetchFn,
    0.2,
  );

  return parseAiRefineResponse(raw);
}

export async function summarizeGlintsWithAi(
  glints: Glint[],
  config: AiConfig,
  fetchFn: typeof fetch = fetch,
): Promise<string> {
  if (glints.length === 0) {
    throw new Error('当前没有可供总结的记录');
  }

  const slice = glints.slice(0, MAX_SUMMARY_GLINTS);
  const formattedItems = slice
    .map((g, idx) => {
      const parts = [
        `[#${idx + 1}] (${PLATFORM_LABELS[g.source.platform]} · ${formatDateTime(g.createdAt)})`,
        `原文：${g.text}`,
      ];
      if (g.note.trim()) {
        parts.push(`备注：${g.note.trim()}`);
      }
      if (g.tags.length > 0) {
        parts.push(`标签：${g.tags.map((t) => `#${t}`).join(' ')}`);
      }
      return parts.join('\n');
    })
    .join('\n\n');

  const content = await callChatCompletion(
    config,
    [
      {
        role: 'system',
        content:
          '你是个人灵感与知识归纳助手。请对用户从 AI 对话中收藏的多条碎片摘录进行结构化综述，使用清晰的中文 Markdown 输出，包含以下三个二级标题：\n## 核心主题\n## 关键洞察\n## 下一步行动建议\n在关键洞察中尽量用 [#编号] 标注对应来源卡片，语言简洁有洞察力。',
      },
      {
        role: 'user',
        content: `以下是共 ${slice.length} 条灵感记录：\n\n${formattedItems}`,
      },
    ],
    fetchFn,
    0.4,
  );

  return content;
}

export function createAiService(fetchFn: typeof fetch = fetch): AiService {
  return {
    refineGlint(glint, config) {
      return refineGlintWithAi(glint, config, fetchFn);
    },
    summarizeGlints(glints, config) {
      return summarizeGlintsWithAi(glints, config, fetchFn);
    },
  };
}
