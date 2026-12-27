import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Glint } from '../core/types';
import type { GlintMessage } from '../messaging';
import { createGlintRepository } from '../storage/dexieRepository';
import type { GlintRepository } from '../storage/repository';
import { GlintCard } from './GlintCard';

export interface SidePanelAppProps {
  repo?: GlintRepository;
  pageSize?: number;
  undoDurationMs?: number;
  onOpenUrl?: (url: string) => void | Promise<void>;
  onCopyText?: (text: string) => void | Promise<void>;
  subscribeChanges?: (listener: () => void) => () => void;
}

const DEFAULT_PAGE_SIZE = 50;
const DEFAULT_UNDO_DURATION_MS = 5000;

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

export function SidePanelApp({
  repo: repoProp,
  pageSize = DEFAULT_PAGE_SIZE,
  undoDurationMs = DEFAULT_UNDO_DURATION_MS,
  onOpenUrl = defaultOpenUrl,
  onCopyText = defaultCopyText,
  subscribeChanges = defaultSubscribeChanges,
}: SidePanelAppProps) {
  const repo = useMemo(() => repoProp ?? createGlintRepository(), [repoProp]);
  const [items, setItems] = useState<Glint[]>([]);
  const [limit, setLimit] = useState(pageSize);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [undoTarget, setUndoTarget] = useState<Glint | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearUndoTimer = useCallback(() => {
    if (undoTimerRef.current !== null) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
  }, []);

  const loadItems = useCallback(
    async (currentLimit: number) => {
      const fetched = await repo.list({ offset: 0, limit: currentLimit + 1 });
      if (fetched.length > currentLimit) {
        setItems(fetched.slice(0, currentLimit));
        setHasMore(true);
      } else {
        setItems(fetched);
        setHasMore(false);
      }
      setLoading(false);
    },
    [repo],
  );

  useEffect(() => {
    void loadItems(limit);
  }, [loadItems, limit]);

  useEffect(() => {
    return subscribeChanges(() => {
      void loadItems(limit);
    });
  }, [subscribeChanges, loadItems, limit]);

  useEffect(() => {
    return () => {
      clearUndoTimer();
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

  const handleDelete = useCallback(
    async (glint: Glint) => {
      await repo.remove(glint.id);
      setUndoTarget(glint);
      clearUndoTimer();
      undoTimerRef.current = setTimeout(() => {
        setUndoTarget(null);
        undoTimerRef.current = null;
      }, undoDurationMs);
      await loadItems(limit);
    },
    [repo, clearUndoTimer, undoDurationMs, loadItems, limit],
  );

  const handleUndo = useCallback(async () => {
    if (!undoTarget) {
      return;
    }
    const targetId = undoTarget.id;
    clearUndoTimer();
    setUndoTarget(null);
    await repo.restore(targetId);
    await loadItems(limit);
  }, [undoTarget, clearUndoTimer, repo, loadItems, limit]);

  return (
    <main className="min-h-screen bg-gray-50 p-4 pb-16 text-gray-900">
      <header className="mb-4 flex items-center justify-between border-b border-gray-200 pb-3">
        <h1 className="text-lg font-semibold tracking-tight">Glint</h1>
        {!loading && items.length > 0 && (
          <span className="text-xs text-gray-500">
            {hasMore ? `${items.length}+ 条` : `${items.length} 条`}
          </span>
        )}
      </header>

      {!loading && items.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-500">
          还没有记录，选中文字后点击 💡 记录 或按 Ctrl+Shift+Y
        </p>
      ) : (
        <section className="space-y-3" aria-label="灵感列表">
          {items.map((glint) => (
            <GlintCard
              key={glint.id}
              glint={glint}
              onOpen={handleOpen}
              onCopy={handleCopy}
              onDelete={handleDelete}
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
