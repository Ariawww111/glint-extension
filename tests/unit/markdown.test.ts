// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { Glint } from '../../src/core/types';
import {
  exportFileName,
  formatDateTime,
  glintsToMarkdown,
  glintToMarkdown,
} from '../../src/core/markdown';

const sampleTime = new Date(2026, 11, 27, 0, 20).getTime();

function makeGlint(overrides: Partial<Glint> = {}): Glint {
  return {
    id: 'g-1',
    text: '第一行\n\n第三行',
    note: '值得反复思考',
    tags: ['产品', '灵感'],
    source: {
      url: 'https://gemini.google.com/app/123',
      title: '对话 [草稿]',
      platform: 'gemini',
    },
    createdAt: sampleTime,
    updatedAt: sampleTime,
    deletedAt: null,
    ...overrides,
  };
}

describe('markdown export', () => {
  it('formats local date time and export filename', () => {
    expect(formatDateTime(sampleTime)).toBe('2026-12-27 00:20');
    expect(exportFileName(sampleTime)).toBe('glint-export-20261227.md');
  });

  it('renders multiline quotes, escaped title brackets, tags, and note', () => {
    const md = glintToMarkdown(makeGlint());
    expect(md).toBe(
      [
        '> 第一行',
        '>',
        '> 第三行',
        '',
        '- 来源：[对话 \\[草稿\\]](https://gemini.google.com/app/123) · Gemini · 2026-12-27 00:20',
        '- 标签：#产品 #灵感',
        '- 备注：值得反复思考',
        '',
        '---',
      ].join('\n'),
    );
  });

  it('omits tags and note lines when empty and falls back to URL for empty title', () => {
    const md = glintToMarkdown(
      makeGlint({
        text: '单行内容',
        tags: [],
        note: '   ',
        source: {
          url: 'https://example.com/post',
          title: '   ',
          platform: 'other',
        },
      }),
    );

    expect(md).toBe(
      [
        '> 单行内容',
        '',
        '- 来源：[https://example.com/post](https://example.com/post) · 其他 · 2026-12-27 00:20',
        '',
        '---',
      ].join('\n'),
    );
  });

  it('renders full export header with count and joins items', () => {
    const md = glintsToMarkdown([makeGlint(), makeGlint({ id: 'g-2', text: '第二条' })], sampleTime);
    expect(md.startsWith('# Glint 导出\n\n导出时间：2026-12-27 00:20 · 共 2 条\n\n')).toBe(true);
    expect(md).toContain('> 第二条');
  });
});
