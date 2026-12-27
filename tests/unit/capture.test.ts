// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  DEDUPE_WINDOW_MS,
  isDuplicate,
  isValidCapture,
  normalizeText,
  parseTagInput,
} from '../../src/core/capture';

describe('capture utilities', () => {
  it('normalizes line endings, NBSP, trailing spaces, excess newlines, and outer whitespace', () => {
    const raw = '  \r\n第一行\u00a0测试   \r\n\r\n\r\n\r\n第二行\t \r第三行  \n ';
    expect(normalizeText(raw)).toBe('第一行 测试\n\n第二行\n第三行');
  });

  it('validates non-empty normalized captures', () => {
    expect(isValidCapture('')).toBe(false);
    expect(isValidCapture('   \t\r\n\u00a0  ')).toBe(false);
    expect(isValidCapture('  有启发的观点  ')).toBe(true);
  });

  it('detects duplicates within the dedupe window', () => {
    const last = {
      url: 'https://gemini.google.com/app/1',
      text: 'Hello\r\nworld  ',
      at: 10_000,
    };

    expect(isDuplicate(null, { url: last.url, text: 'Hello\nworld' }, 10_500)).toBe(false);
    expect(isDuplicate(undefined, { url: last.url, text: 'Hello\nworld' }, 10_500)).toBe(false);
    expect(
      isDuplicate(last, { url: 'https://gemini.google.com/app/2', text: 'Hello\nworld' }, 10_500),
    ).toBe(false);
    expect(isDuplicate(last, { url: last.url, text: 'Different' }, 10_500)).toBe(false);

    // Boundary checks
    expect(
      isDuplicate(last, { url: last.url, text: 'Hello\nworld' }, 10_000 + DEDUPE_WINDOW_MS - 1),
    ).toBe(true);
    expect(
      isDuplicate(last, { url: last.url, text: 'Hello\nworld' }, 10_000 + DEDUPE_WINDOW_MS),
    ).toBe(false);

    // Whitespace-only difference counts as duplicate
    expect(isDuplicate(last, { url: last.url, text: '  Hello\nworld\u00a0 ' }, 11_000)).toBe(true);

    // Clock skew (now < last.at) is not duplicate
    expect(isDuplicate(last, { url: last.url, text: 'Hello\nworld' }, 9_999)).toBe(false);
  });

  it('parses tag input separated by whitespace or English/Chinese commas and deduplicates', () => {
    expect(parseTagInput('  #产品, 灵感，#AI  产品 , , # ')).toEqual([
      '产品',
      '灵感',
      'AI',
    ]);
    expect(parseTagInput('   ')).toEqual([]);
  });
});
