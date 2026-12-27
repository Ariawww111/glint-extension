import { useEffect, useRef, useState } from 'react';
import { formatDateTime } from '../core/markdown';
import { PLATFORM_LABELS } from '../core/platform';
import { formatRelativeTime } from '../core/time';
import type { Glint, Platform } from '../core/types';

export interface GlintCardProps {
  glint: Glint;
  now?: number;
  onOpen: (glint: Glint) => void;
  onCopy: (glint: Glint) => void | Promise<void>;
  onDelete: (glint: Glint) => void | Promise<void>;
}

const PLATFORM_BADGE_STYLES: Record<Platform, string> = {
  gemini: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  chatgpt: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  claude: 'bg-amber-50 text-amber-700 border-amber-200',
  other: 'bg-gray-100 text-gray-600 border-gray-200',
};

export function isLongGlintText(text: string): boolean {
  return text.length > 240 || text.split('\n').length > 6;
}

export function GlintCard({ glint, now, onOpen, onCopy, onDelete }: GlintCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const longText = isLongGlintText(glint.text);
  const platformLabel = PLATFORM_LABELS[glint.source.platform];
  const badgeClass = PLATFORM_BADGE_STYLES[glint.source.platform];
  const relativeTime = formatRelativeTime(glint.createdAt, now);
  const fullTime = formatDateTime(glint.createdAt);

  const handleCopy = async () => {
    await onCopy(glint);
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
    <article
      className="rounded-xl border border-gray-200 bg-white p-3.5 shadow-xs transition hover:border-gray-300"
      data-glint-card={glint.id}
    >
      <div className="mb-2 flex items-center justify-between gap-2 text-xs">
        <span
          className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 font-medium ${badgeClass}`}
        >
          {platformLabel}
        </span>
        <time className="shrink-0 text-gray-400" title={fullTime} dateTime={new Date(glint.createdAt).toISOString()}>
          {relativeTime}
        </time>
      </div>

      <p
        className={`whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-800 ${
          longText && !expanded ? 'line-clamp-6' : ''
        }`}
      >
        {glint.text}
      </p>

      {longText && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="mt-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700"
        >
          {expanded ? '收起' : '展开'}
        </button>
      )}

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-gray-100 pt-2.5 text-xs">
        <span
          className="min-w-0 truncate text-gray-400"
          title={glint.source.title || glint.source.url}
        >
          {glint.source.title || glint.source.url}
        </span>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpen(glint)}
            className="rounded-md px-2 py-1 text-gray-600 hover:bg-gray-100 hover:text-gray-900"
          >
            跳转
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="rounded-md px-2 py-1 text-gray-600 hover:bg-gray-100 hover:text-gray-900"
          >
            {copied ? '已复制' : '复制'}
          </button>
          <button
            type="button"
            onClick={() => void onDelete(glint)}
            className="rounded-md px-2 py-1 text-gray-500 hover:bg-red-50 hover:text-red-600"
          >
            删除
          </button>
        </div>
      </div>
    </article>
  );
}
