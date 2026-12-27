import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GlintSource } from '../../src/core/types';
import { DexieGlintRepository } from '../../src/storage/dexieRepository';
import { SidePanelApp } from '../../src/ui/SidePanelApp';

let dbCounter = 0;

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
        undoDurationMs={50}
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
});
