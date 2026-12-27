// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { formatRelativeTime } from '../../src/core/time';

describe('formatRelativeTime', () => {
  const now = new Date(2026, 11, 27, 12, 0, 0).getTime();

  it('formats seconds, minutes, hours, days, and fallback dates', () => {
    expect(formatRelativeTime(now - 10_000, now)).toBe('刚刚');
    expect(formatRelativeTime(now + 5_000, now)).toBe('刚刚');
    expect(formatRelativeTime(now - 5 * 60_000, now)).toBe('5 分钟前');
    expect(formatRelativeTime(now - 3 * 3_600_000, now)).toBe('3 小时前');
    expect(formatRelativeTime(now - 2 * 86_400_000, now)).toBe('2 天前');

    const older = new Date(2026, 11, 10, 8, 30, 0).getTime();
    expect(formatRelativeTime(older, now)).toBe('2026-12-10');
  });
});
