// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { detectPlatform, PLATFORM_LABELS } from '../../src/core/platform';

describe('platform detection', () => {
  it('detects supported AI platforms', () => {
    expect(detectPlatform('https://gemini.google.com/app/123')).toBe('gemini');
    expect(detectPlatform('https://chatgpt.com/c/abc')).toBe('chatgpt');
    expect(detectPlatform('https://team.chatgpt.com/c/abc')).toBe('chatgpt');
    expect(detectPlatform('https://chat.openai.com/c/abc')).toBe('chatgpt');
    expect(detectPlatform('https://claude.ai/chat/xyz')).toBe('claude');
    expect(detectPlatform('https://docs.claude.ai/guide')).toBe('claude');
  });

  it('returns other for lookalike, unrelated, and invalid URLs', () => {
    expect(detectPlatform('https://notgemini.google.com.evil.com/app')).toBe('other');
    expect(detectPlatform('https://fakechatgpt.com/c/1')).toBe('other');
    expect(detectPlatform('https://myclaude.ai/chat')).toBe('other');
    expect(detectPlatform('https://sub.gemini.google.com/app')).toBe('other');
    expect(detectPlatform('https://example.com')).toBe('other');
    expect(detectPlatform('not-a-valid-url')).toBe('other');
  });

  it('exposes readable labels for all platforms', () => {
    expect(PLATFORM_LABELS).toEqual({
      gemini: 'Gemini',
      chatgpt: 'ChatGPT',
      claude: 'Claude',
      other: '其他',
    });
  });
});
