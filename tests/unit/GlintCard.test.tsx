import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Glint } from '../../src/core/types';
import { GlintCard } from '../../src/ui/GlintCard';

const baseNow = new Date(2026, 11, 27, 12, 0, 0).getTime();

function makeGlint(overrides: Partial<Glint> = {}): Glint {
  return {
    id: 'g-1',
    text: '一段有启发的观点',
    note: '',
    tags: [],
    source: {
      url: 'https://gemini.google.com/app/123',
      title: 'Gemini 讨论',
      platform: 'gemini',
    },
    createdAt: baseNow - 5 * 60_000,
    updatedAt: baseNow - 5 * 60_000,
    deletedAt: null,
    ...overrides,
  };
}

describe('GlintCard', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders platform badge, relative time, text, source title, and action callbacks', async () => {
    vi.useFakeTimers();
    const onOpen = vi.fn();
    const onCopy = vi.fn().mockResolvedValue(undefined);
    const onDelete = vi.fn();
    const glint = makeGlint();

    render(
      <GlintCard
        glint={glint}
        now={baseNow}
        onOpen={onOpen}
        onCopy={onCopy}
        onDelete={onDelete}
      />,
    );

    expect(screen.getByText('Gemini')).toBeInTheDocument();
    expect(screen.getByText('5 分钟前')).toBeInTheDocument();
    expect(screen.getByText('一段有启发的观点')).toBeInTheDocument();
    expect(screen.getByText('Gemini 讨论')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '展开' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '跳转' }));
    expect(onOpen).toHaveBeenCalledWith(glint);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '复制' }));
    });
    expect(onCopy).toHaveBeenCalledWith(glint);
    expect(screen.getByRole('button', { name: '已复制' })).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(screen.getByRole('button', { name: '复制' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '删除' }));
    expect(onDelete).toHaveBeenCalledWith(glint);
  });

  it('collapses long text by default and toggles expand/collapse', () => {
    const longText = Array.from({ length: 8 }, (_, i) => `第 ${i + 1} 行内容`).join('\n');
    const glint = makeGlint({ text: longText });

    render(
      <GlintCard
        glint={glint}
        now={baseNow}
        onOpen={vi.fn()}
        onCopy={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    const paragraph = screen.getByText(/第 1 行内容/);
    expect(paragraph.className).toContain('line-clamp-6');

    fireEvent.click(screen.getByRole('button', { name: '展开' }));
    expect(paragraph.className).not.toContain('line-clamp-6');

    fireEvent.click(screen.getByRole('button', { name: '收起' }));
    expect(paragraph.className).toContain('line-clamp-6');
  });

  it('renders note and tags, fires onTagClick, and supports inline editing', async () => {
    const onTagClick = vi.fn();
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    const glint = makeGlint({ note: '初始备注', tags: ['产品', '思考'] });

    render(
      <GlintCard
        glint={glint}
        now={baseNow}
        onOpen={vi.fn()}
        onCopy={vi.fn()}
        onDelete={vi.fn()}
        onUpdate={onUpdate}
        onTagClick={onTagClick}
      />,
    );

    expect(screen.getByText('初始备注')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '#产品' }));
    expect(onTagClick).toHaveBeenCalledWith('产品');

    fireEvent.click(screen.getByRole('button', { name: '编辑' }));
    fireEvent.change(screen.getByLabelText('备注'), { target: { value: '更新后的备注' } });
    fireEvent.change(screen.getByLabelText('标签'), { target: { value: '#架构，MVP 架构' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '保存' }));
    });

    expect(onUpdate).toHaveBeenCalledWith(glint, {
      note: '更新后的备注',
      tags: ['架构', 'MVP'],
    });
    expect(screen.queryByLabelText('备注')).not.toBeInTheDocument();
  });
});
