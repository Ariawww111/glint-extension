import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { exportFileName, glintsToMarkdown } from '../core/markdown';
import { PLATFORM_LABELS } from '../core/platform';
import type { Glint, Platform } from '../core/types';
import type { GlintMessage } from '../messaging';
import { createGlintRepository } from '../storage/dexieRepository';
import type { GlintRepository, ListQuery } from '../storage/repository';
import { GlintCard } from './GlintCard';

export interface SidePanelAppProps {
  repo?: GlintRepository;
  pageSize?: number;
  undoDurationMs?: number;
  searchDebounceMs?: number;
  now?: () => number;
  onOpenUrl?: (url: string) => void | Promise<void>;
  onCopyText?: (text: string) => void | Promise<void>;
  onExport?: (markdown: string, fileName: string) => void | Promise<void>;
  subscribeChanges?: (listener: () => void) => () => void;
  getShortcut?: () => Promise<string | null>;
}

const DEFAULT_PAGE_SIZE = 50;
const DEFAULT_UNDO_DURATION_MS = 5000;
const DEFAULT_SEARCH_DEBOUNCE_MS = 200;
const PLATFORMS: Platform[] = ['gemini', 'chatgpt', 'claude', 'other'];

async function defaultOpenUrl(url: string): Promise<void> {
  if (typeof browser !== 'undefined' && browser.tabs) {
    try {
      const tabs = await browser.tabs.query({});
      const existing = tabs.find((tab) => tab.url === url && tab.id !== undefined);
      if (existing?.id !== undefined) {
        await browser.tabs.update(existing.id, { active: true });
        if (existing.windowId !== undefined && browser.windows) {
          await browser.windows.update(existing.windowId, { focused: true });
        }
        return;
      }
      await browser.tabs.create({ url });
      return;
    } catch {
      // Fallback below
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

async function defaultCopyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
  }
}

function defaultExportMarkdown(markdown: string, fileName: string): void {
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function defaultSubscribeChanges(listener: () => void): () => void {
  if (typeof browser === 'undefined' || !browser.runtime?.onMessage) {
    return () => {};
  }
  const handler = (message: GlintMessage) => {
    if (message?.type === 'GLINTS_CHANGED') {
      listener();
    }
  };
  browser.runtime.onMessage.addListener(handler);
  return () => {
    browser.runtime.onMessage.removeListener(handler);
  };
}

async function defaultGetShortcut(): Promise<string | null> {
  if (typeof browser === 'undefined' || !browser.commands?.getAll) {
    return 'Ctrl+Shift+Y';
  }
  try {
    const commands = await browser.commands.getAll();
    const saveCmd = commands.find((cmd) => cmd.name === 'save-selection');
    return saveCmd?.shortcut || null;
  } catch {
    return 'Ctrl+Shift+Y';
  }
}

export function SidePanelApp({
  repo: repoProp,
  pageSize = DEFAULT_PAGE_SIZE,
  undoDurationMs = DEFAULT_UNDO_DURATION_MS,
  searchDebounceMs = DEFAULT_SEARCH_DEBOUNCE_MS,
  now = Date.now,
  onOpenUrl = defaultOpenUrl,
  onCopyText = defaultCopyText,
  onExport = defaultExportMarkdown,
  subscribeChanges = defaultSubscribeChanges,
  getShortcut = defaultGetShortcut,
}: SidePanelAppProps) {
  const repo = useMemo(() => repoProp ?? createGlintRepository(), [repoProp]);
  const [items, setItems] = useState<Glint[]>([]);
  const [availableTags, setAvailableTags] = useState<string[]>([]);
  const [limit, setLimit] = useState(pageSize);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedPlatform, setSelectedPlatform] = useState<Platform | ''>('');
  const [selectedTag, setSelectedTag] = useState('');

  const [exportedFeedback, setExportedFeedback] = useState(false);
  const [shortcut, setShortcut] = useState<string | null>('Ctrl+Shift+Y');
  const [undoTarget, setUndoTarget] = useState<Glint | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exportTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hasActiveFilters =
    debouncedSearch.trim().length > 0 ||
    selectedPlatform !== '' ||
    selectedTag !== '';

  const clearUndoTimer = useCallback(() => {
    if (undoTimerRef.current !== null) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, searchDebounceMs);
    return () => clearTimeout(timer);
  }, [searchInput, searchDebounceMs]);

  useEffect(() => {
    setLimit(pageSize);
  }, [debouncedSearch, selectedPlatform, selectedTag, pageSize]);

  const buildFilterQuery = useCallback((): Omit<ListQuery, 'limit' | 'offset'> => {
    const query: Omit<ListQuery, 'limit' | 'offset'> = {};
    if (debouncedSearch.trim().length > 0) {
      query.text = debouncedSearch.trim();
    }
    if (selectedPlatform !== '') {
      query.platform = selectedPlatform;
    }
    if (selectedTag !== '') {
      query.tag = selectedTag;
    }
    return query;
  }, [debouncedSearch, selectedPlatform, selectedTag]);

  const refreshTags = useCallback(async () => {
    const allItems = await repo.all();
    const tagSet = new Set<string>();
    for (const item of allItems) {
      for (const tag of item.tags) {
        tagSet.add(tag);
      }
    }
    setAvailableTags(Array.from(tagSet).sort((a, b) => a.localeCompare(b, 'zh-CN')));
  }, [repo]);

  const loadItems = useCallback(
    async (currentLimit: number) => {
      const filter = buildFilterQuery();
      const fetched = await repo.list({
        ...filter,
        offset: 0,
        limit: currentLimit + 1,
      });
      if (fetched.length > currentLimit) {
        setItems(fetched.slice(0, currentLimit));
        setHasMore(true);
      } else {
        setItems(fetched);
        setHasMore(false);
      }
      setLoading(false);
    },
    [repo, buildFilterQuery],
  );

  useEffect(() => {
    void loadItems(limit);
  }, [loadItems, limit]);

  useEffect(() => {
    void refreshTags();
  }, [refreshTags]);

  useEffect(() => {
    return subscribeChanges(() => {
      void loadItems(limit);
      void refreshTags();
    });
  }, [subscribeChanges, loadItems, refreshTags, limit]);

  useEffect(() => {
    let active = true;
    void getShortcut().then((value) => {
      if (active) {
        setShortcut(value);
      }
    });
    return () => {
      active = false;
    };
  }, [getShortcut]);

  useEffect(() => {
    return () => {
      clearUndoTimer();
      if (exportTimerRef.current !== null) {
        clearTimeout(exportTimerRef.current);
      }
    };
  }, [clearUndoTimer]);

  const handleOpen = useCallback(
    (glint: Glint) => {
      void onOpenUrl(glint.source.url);
    },
    [onOpenUrl],
  );

  const handleCopy = useCallback(
    async (glint: Glint) => {
      await onCopyText(glint.text);
    },
    [onCopyText],
  );

  const handleUpdate = useCallback(
    async (glint: Glint, patch: Partial<Pick<Glint, 'note' | 'tags'>>) => {
      await repo.update(glint.id, patch);
      await Promise.all([loadItems(limit), refreshTags()]);
    },
    [repo, loadItems, refreshTags, limit],
  );

  const handleDelete = useCallback(
    async (glint: Glint) => {
      await repo.remove(glint.id);
      setUndoTarget(glint);
      clearUndoTimer();
      undoTimerRef.current = setTimeout(() => {
        setUndoTarget(null);
        undoTimerRef.current = null;
      }, undoDurationMs);
      await Promise.all([loadItems(limit), refreshTags()]);
    },
    [repo, clearUndoTimer, undoDurationMs, loadItems, refreshTags, limit],
  );

  const handleUndo = useCallback(async () => {
    if (!undoTarget) {
      return;
    }
    const targetId = undoTarget.id;
    clearUndoTimer();
    setUndoTarget(null);
    await repo.restore(targetId);
    await Promise.all([loadItems(limit), refreshTags()]);
  }, [undoTarget, clearUndoTimer, repo, loadItems, refreshTags, limit]);

  const handleClearFilters = useCallback(() => {
    setSearchInput('');
    setDebouncedSearch('');
    setSelectedPlatform('');
    setSelectedTag('');
  }, []);

  const handleExport = useCallback(async () => {
    const records = hasActiveFilters
      ? await repo.list({
          ...buildFilterQuery(),
          offset: 0,
          limit: Number.MAX_SAFE_INTEGER,
        })
      : await repo.all();
    const exportedAt = now();
    const md = glintsToMarkdown(records, exportedAt);
    const fileName = exportFileName(exportedAt);
    await onExport(md, fileName);

    setExportedFeedback(true);
    if (exportTimerRef.current !== null) {
      clearTimeout(exportTimerRef.current);
    }
    exportTimerRef.current = setTimeout(() => {
      setExportedFeedback(false);
      exportTimerRef.current = null;
    }, 1500);
  }, [hasActiveFilters, repo, buildFilterQuery, now, onExport]);

  const handleTagClick = useCallback((tag: string) => {
    setSelectedTag((prev) => (prev === tag ? '' : tag));
  }, []);

  return (
    <main className="min-h-screen bg-gray-50 p-4 pb-16 text-gray-900">
      <header className="mb-3 flex items-center justify-between border-b border-gray-200 pb-3">
        <div className="flex items-baseline gap-2">
          <h1 className="text-lg font-semibold tracking-tight">Glint</h1>
          {!loading && items.length > 0 && (
            <span className="text-xs text-gray-500">
              {hasMore ? `${items.length}+ 条` : `${items.length} 条`}
            </span>
          )}
        </div>
        <button
          type="button"
          disabled={loading || items.length === 0}
          onClick={() => void handleExport()}
          className="rounded-md border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {exportedFeedback ? '已导出' : '导出 Markdown'}
        </button>
      </header>

      <section className="mb-3 space-y-2" aria-label="搜索与筛选">
        <input
          type="search"
          aria-label="搜索记录"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="搜索原文或备注..."
          className="w-full rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs text-gray-800 placeholder:text-gray-400 focus:border-indigo-500 focus:outline-none"
        />

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={selectedPlatform === ''}
            onClick={() => setSelectedPlatform('')}
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition ${
              selectedPlatform === ''
                ? 'bg-gray-900 text-white'
                : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-100'
            }`}
          >
            全部
          </button>
          {PLATFORMS.map((platform) => {
            const active = selectedPlatform === platform;
            return (
              <button
                key={platform}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedPlatform(active ? '' : platform)}
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition ${
                  active
                    ? 'bg-gray-900 text-white'
                    : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-100'
                }`}
              >
                {PLATFORM_LABELS[platform]}
              </button>
            );
          })}
        </div>

        {availableTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" aria-label="标签筛选">
            {availableTags.map((tag) => {
              const active = selectedTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleTagClick(tag)}
                  className={`rounded-md px-2 py-0.5 text-xs font-medium transition ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                  }`}
                >
                  #{tag}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {!loading && items.length === 0 ? (
        hasActiveFilters ? (
          <div className="py-8 text-center">
            <p className="text-sm text-gray-500">没有匹配的记录</p>
            <button
              type="button"
              onClick={handleClearFilters}
              className="mt-2 rounded-md border border-gray-200 bg-white px-3 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100"
            >
              清除筛选
            </button>
          </div>
        ) : (
          <p className="py-8 text-center text-sm text-gray-500">
            还没有记录，选中文字后点击 💡 记录 或按 Ctrl+Shift+Y
          </p>
        )
      ) : (
        <section className="space-y-3" aria-label="灵感列表">
          {items.map((glint) => (
            <GlintCard
              key={glint.id}
              glint={glint}
              onOpen={handleOpen}
              onCopy={handleCopy}
              onDelete={handleDelete}
              onUpdate={handleUpdate}
              onTagClick={handleTagClick}
            />
          ))}
        </section>
      )}

      {hasMore && (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={() => setLimit((prev) => prev + pageSize)}
            className="rounded-lg border border-gray-200 bg-white px-4 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100"
          >
            加载更多
          </button>
        </div>
      )}

      <footer className="mt-6 border-t border-gray-200 pt-3 text-center text-[11px] text-gray-400">
        {shortcut ? (
          <span>
            快捷键：<kbd className="rounded border border-gray-200 bg-white px-1 py-0.5 font-mono text-gray-600">{shortcut}</kbd>
            {' · '}可在 <code className="text-gray-500">chrome://extensions/shortcuts</code> 修改
          </span>
        ) : (
          <span>
            快捷键未绑定（可能存在冲突），请在{' '}
            <code className="text-gray-500">chrome://extensions/shortcuts</code> 设置
          </span>
        )}
      </footer>

      {undoTarget && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-4 bottom-4 flex items-center justify-between rounded-lg bg-gray-900 px-3.5 py-2.5 text-xs text-white shadow-lg"
        >
          <span>已删除记录</span>
          <button
            type="button"
            onClick={() => void handleUndo()}
            className="font-semibold text-indigo-300 hover:text-indigo-200"
          >
            撤销
          </button>
        </div>
      )}
    </main>
  );
}
