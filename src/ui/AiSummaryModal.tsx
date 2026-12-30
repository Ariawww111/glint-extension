import { useEffect, useRef, useState } from 'react';

export interface AiSummaryModalProps {
  loading: boolean;
  count: number;
  markdown: string;
  error: string | null;
  onRetry: () => void;
  onOpenSettings: () => void;
  onCopy: (markdown: string) => void | Promise<void>;
  onExport: (markdown: string) => void | Promise<void>;
  onClose: () => void;
}

export function AiSummaryModal({
  loading,
  count,
  markdown,
  error,
  onRetry,
  onOpenSettings,
  onCopy,
  onExport,
  onClose,
}: AiSummaryModalProps) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    if (!markdown) {
      return;
    }
    await onCopy(markdown);
    setCopied(true);
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 1500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="AI 灵感总结"
    >
      <div className="flex max-h-[85vh] w-full max-w-md flex-col rounded-xl border border-gray-200 bg-white p-4 shadow-xl">
        <div className="mb-2 flex items-center justify-between border-b border-gray-100 pb-2.5">
          <div>
            <h2 className="text-sm font-semibold text-gray-900">✨ AI 灵感总结</h2>
            <p className="text-[11px] text-gray-400">
              {count > 0 ? `基于当前 ${count} 条记录生成` : '灵感主题归纳'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭 AI 总结"
            className="rounded-md px-1.5 py-0.5 text-xs text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            ✕
          </button>
        </div>

        <div className="min-h-[140px] flex-1 overflow-y-auto py-2">
          {loading && (
            <div className="flex flex-col items-center justify-center gap-2 py-8 text-xs text-gray-500">
              <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" />
              <span>AI 正在归纳你的灵感...</span>
            </div>
          )}

          {!loading && error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              <p className="font-medium">生成失败</p>
              <p className="mt-1 leading-relaxed">{error}</p>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={onRetry}
                  className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700"
                >
                  重试
                </button>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                >
                  检查 AI 设置
                </button>
              </div>
            </div>
          )}

          {!loading && !error && markdown && (
            <div
              className="whitespace-pre-wrap break-words rounded-lg bg-gray-50 p-3 text-xs leading-relaxed text-gray-800"
              data-ai-summary-content="true"
            >
              {markdown}
            </div>
          )}
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 border-t border-gray-100 pt-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={onRetry}
            className="rounded-md px-2.5 py-1 text-xs text-gray-600 hover:bg-gray-100 disabled:opacity-40"
          >
            重新生成
          </button>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={loading || !markdown}
              onClick={() => void handleCopy()}
              className="rounded-md border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-40"
            >
              {copied ? '已复制' : '复制内容'}
            </button>
            <button
              type="button"
              disabled={loading || !markdown}
              onClick={() => void onExport(markdown)}
              className="rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-40"
            >
              导出总结
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
