import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiService } from '../../src/core/ai';
import type { GlintSource } from '../../src/core/types';
import {
  DEFAULT_AI_CONFIG,
  type AiConfig,
  type AiConfigStore,
} from '../../src/storage/aiConfig';
import { DexieGlintRepository } from '../../src/storage/dexieRepository';
import { SidePanelApp } from '../../src/ui/SidePanelApp';

let dbCounter = 0;

function createMemoryAiConfigStore(initial?: Partial<AiConfig>): AiConfigStore {
  let current: AiConfig = { ...DEFAULT_AI_CONFIG, ...initial };
  return {
    load: () => ({ ...current }),
    save: (next) => {
      current = { ...next };
    },
    clear: () => {
      current = { ...DEFAULT_AI_CONFIG };
    },
  };
}

describe('SidePanelApp', () => {
  let dbName: string;
  let nowValue: number;
  let idCounter: number;
  let repo: DexieGlintRepository;

  const geminiSource: GlintSource = {
    url: 'https://gemini.google.com/app/1',
    title: 'Gemini 对话',
    platform: 'gemini',
  };

  beforeEach(() => {
    dbName = `glint-sidepanel-test-${++dbCounter}`;
    nowValue = 1_000;
    idCounter = 0;
    repo = new DexieGlintRepository({
      dbName,
      now: () => nowValue,
      newId: () => `sp-${++idCounter}`,
    });
  });

  afterEach(async () => {
    vi.useRealTimers();
    repo.close();
    await Dexie.delete(dbName);
  });

  it('shows empty state when repository has no records', async () => {
    render(<SidePanelApp repo={repo} subscribeChanges={() => () => {}} />);
    expect(screen.getByRole('heading', { name: 'Glint' })).toBeInTheDocument();
    expect(await screen.findByText(/还没有记录/)).toBeInTheDocument();
  });

  it('lists glints in reverse order and supports load more pagination', async () => {
    for (let i = 1; i <= 5; i++) {
      nowValue = i * 1_000;
      await repo.add({ text: `观点 ${i}`, source: geminiSource });
    }

    render(
      <SidePanelApp repo={repo} pageSize={2} subscribeChanges={() => () => {}} />,
    );

    expect(await screen.findByText('观点 5')).toBeInTheDocument();
    expect(screen.getByText('观点 4')).toBeInTheDocument();
    expect(screen.queryByText('观点 3')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '加载更多' }));
    expect(await screen.findByText('观点 3')).toBeInTheDocument();
    expect(screen.getByText('观点 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '加载更多' }));
    expect(await screen.findByText('观点 1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '加载更多' })).not.toBeInTheDocument();
  });

  it('deletes a record with undo support and restores it on undo click', async () => {
    await repo.add({ text: '可撤销的灵感', source: geminiSource });

    render(<SidePanelApp repo={repo} subscribeChanges={() => () => {}} />);
    expect(await screen.findByText('可撤销的灵感')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '删除' }));

    await waitFor(() => {
      expect(screen.queryByText('可撤销的灵感')).not.toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: '撤销' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '撤销' }));
    expect(await screen.findByText('可撤销的灵感')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '撤销' })).not.toBeInTheDocument();
  });

  it('auto-hides undo banner after undoDurationMs', async () => {
    await repo.add({ text: '临时记录', source: geminiSource });

    render(
      <SidePanelApp
        repo={repo}
        undoDurationMs={250}
        subscribeChanges={() => () => {}}
      />,
    );
    expect(await screen.findByText('临时记录')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '删除' }));
    expect(await screen.findByRole('button', { name: '撤销' })).toBeInTheDocument();

    await waitFor(
      () => {
        expect(screen.queryByRole('button', { name: '撤销' })).not.toBeInTheDocument();
      },
      { timeout: 1000 },
    );
  });

  it('refreshes list when external change notification fires', async () => {
    let notify: (() => void) | null = null;
    render(
      <SidePanelApp
        repo={repo}
        subscribeChanges={(listener) => {
          notify = listener;
          return () => {
            notify = null;
          };
        }}
      />,
    );

    expect(await screen.findByText(/还没有记录/)).toBeInTheDocument();

    nowValue = 2_000;
    await repo.add({ text: '实时推送的新观点', source: geminiSource });

    act(() => {
      notify?.();
    });

    expect(await screen.findByText('实时推送的新观点')).toBeInTheDocument();
  });

  it('edits note and tags inline and filters by search, platform, and tag', async () => {
    const claudeSource: GlintSource = {
      url: 'https://claude.ai/chat/1',
      title: 'Claude 对话',
      platform: 'claude',
    };

    nowValue = 1_000;
    await repo.add({ text: '第一条关于架构的思考', source: geminiSource });
    nowValue = 2_000;
    await repo.add({ text: '第二条关于写作的灵感', source: claudeSource });

    render(
      <SidePanelApp
        repo={repo}
        searchDebounceMs={10}
        subscribeChanges={() => () => {}}
      />,
    );

    expect(await screen.findByText('第一条关于架构的思考')).toBeInTheDocument();
    expect(screen.getByText('第二条关于写作的灵感')).toBeInTheDocument();

    // Edit the first rendered card (Claude, newest)
    const editButtons = screen.getAllByRole('button', { name: '编辑' });
    fireEvent.click(editButtons[0]!);
    fireEvent.change(screen.getByLabelText('备注'), { target: { value: '重点复盘笔记' } });
    fireEvent.change(screen.getByLabelText('标签'), { target: { value: '写作 重点' } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));

    expect(await screen.findByText('重点复盘笔记')).toBeInTheDocument();

    // Search by note text
    fireEvent.change(screen.getByLabelText('搜索记录'), { target: { value: '复盘' } });
    await waitFor(() => {
      expect(screen.queryByText('第一条关于架构的思考')).not.toBeInTheDocument();
    });
    expect(screen.getByText('第二条关于写作的灵感')).toBeInTheDocument();

    // Non-matching search shows empty filter state and clear button
    fireEvent.change(screen.getByLabelText('搜索记录'), { target: { value: '不存在的关键词' } });
    expect(await screen.findByText('没有匹配的记录')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '清除筛选' }));
    expect(await screen.findByText('第一条关于架构的思考')).toBeInTheDocument();

    // Filter by platform
    fireEvent.click(screen.getByRole('button', { name: 'Gemini', pressed: false }));
    await waitFor(() => {
      expect(screen.queryByText('第二条关于写作的灵感')).not.toBeInTheDocument();
    });
    expect(screen.getByText('第一条关于架构的思考')).toBeInTheDocument();

    // Reset platform and filter by tag chip
    fireEvent.click(screen.getByRole('button', { name: '全部' }));
    expect(await screen.findByText('第二条关于写作的灵感')).toBeInTheDocument();
    const tagFilterButtons = screen.getAllByRole('button', { name: '#重点' });
    fireEvent.click(tagFilterButtons[0]!);
    await waitFor(() => {
      expect(screen.queryByText('第一条关于架构的思考')).not.toBeInTheDocument();
    });
    expect(screen.getByText('第二条关于写作的灵感')).toBeInTheDocument();
  });

  it('exports all or filtered glints to Markdown', async () => {
    const fixedTime = new Date(2026, 11, 27, 2, 10).getTime();
    nowValue = fixedTime;
    const g1 = await repo.add({ text: '保留的观点', source: geminiSource });
    await repo.update(g1.id, { note: '核心备注', tags: ['MVP'] });

    nowValue = fixedTime + 1_000;
    await repo.add({ text: '另一条无关记录', source: geminiSource });

    const onExport = vi.fn();
    render(
      <SidePanelApp
        repo={repo}
        searchDebounceMs={10}
        now={() => fixedTime}
        onExport={onExport}
        subscribeChanges={() => () => {}}
      />,
    );

    expect(await screen.findByText('保留的观点')).toBeInTheDocument();

    // Export all
    fireEvent.click(screen.getByRole('button', { name: '导出 Markdown' }));
    await waitFor(() => {
      expect(onExport).toHaveBeenCalledTimes(1);
    });
    expect(onExport.mock.calls[0]?.[1]).toBe('glint-export-20261227.md');
    expect(onExport.mock.calls[0]?.[0]).toContain('共 2 条');

    // Filter by tag and export filtered subset
    const tagChip = screen.getAllByRole('button', { name: '#MVP' })[0]!;
    fireEvent.click(tagChip);
    await waitFor(() => {
      expect(screen.queryByText('另一条无关记录')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /导出/ }));
    await waitFor(() => {
      expect(onExport).toHaveBeenCalledTimes(2);
    });
    const filteredMd = onExport.mock.calls[1]?.[0] as string;
    expect(filteredMd).toContain('共 1 条');
    expect(filteredMd).toContain('> 保留的观点');
    expect(filteredMd).toContain('- 标签：#MVP');
    expect(filteredMd).toContain('- 备注：核心备注');
    expect(filteredMd).not.toContain('另一条无关记录');
  });

  it('displays active shortcut and shows conflict hint when unbound', async () => {
    const { unmount } = render(
      <SidePanelApp
        repo={repo}
        subscribeChanges={() => () => {}}
        getShortcut={async () => 'Alt+Shift+G'}
      />,
    );
    expect(await screen.findByText('Alt+Shift+G')).toBeInTheDocument();
    unmount();

    render(
      <SidePanelApp
        repo={repo}
        subscribeChanges={() => () => {}}
        getShortcut={async () => null}
      />,
    );
    expect(await screen.findByText(/快捷键未绑定/)).toBeInTheDocument();
  });

  it('opens AI settings when refining without config, then refines card and summarizes collection', async () => {
    await repo.add({
      text: '把碎片化的 AI 对话提炼成结构化卡片',
      source: geminiSource,
    });

    const aiConfigStore = createMemoryAiConfigStore();
    const aiService: AiService = {
      refineGlint: vi.fn().mockResolvedValue({
        summary: '将碎片对话转化为可复用知识卡片',
        tags: ['知识管理', 'AI'],
      }),
      summarizeGlints: vi.fn().mockResolvedValue(
        '## 核心主题\n- 知识沉淀\n\n## 关键洞察\n- 提炼卡片价值高 [#1]',
      ),
    };
    const onExport = vi.fn();
    const fixedTime = new Date(2026, 11, 29, 22, 40).getTime();

    render(
      <SidePanelApp
        repo={repo}
        aiService={aiService}
        aiConfigStore={aiConfigStore}
        now={() => fixedTime}
        onExport={onExport}
        subscribeChanges={() => () => {}}
      />,
    );

    expect(
      await screen.findByText('把碎片化的 AI 对话提炼成结构化卡片'),
    ).toBeInTheDocument();

    // Unconfigured refine opens AI settings with hint
    fireEvent.click(screen.getByRole('button', { name: '✨ AI 整理' }));
    expect(screen.getByRole('dialog', { name: 'AI 设置' })).toBeInTheDocument();
    expect(screen.getByText(/请先配置 AI 模型/)).toBeInTheDocument();

    // Fill API key and save
    fireEvent.change(screen.getByLabelText('API Key'), {
      target: { value: 'sk-unit-test' },
    });
    fireEvent.click(screen.getByRole('button', { name: '保存配置' }));
    expect(screen.queryByRole('dialog', { name: 'AI 设置' })).not.toBeInTheDocument();

    // Now refine succeeds and updates note & tags
    fireEvent.click(screen.getByRole('button', { name: '✨ AI 整理' }));
    expect(
      await screen.findByText('将碎片对话转化为可复用知识卡片'),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: '#知识管理' }).length).toBeGreaterThan(0);

    // Collection AI summary & export
    fireEvent.click(screen.getByRole('button', { name: '✨ AI 总结' }));
    expect(await screen.findByText(/提炼卡片价值高/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '导出总结' }));
    await waitFor(() => {
      expect(onExport).toHaveBeenCalledWith(
        '## 核心主题\n- 知识沉淀\n\n## 关键洞察\n- 提炼卡片价值高 [#1]',
        'glint-ai-summary-20261229.md',
      );
    });
  });
});
