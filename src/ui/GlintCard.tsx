import { useEffect, useRef, useState } from 'react';
import { parseTagInput } from '../core/capture';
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
  onUpdate?: (
    glint: Glint,
    patch: Partial<Pick<Glint, 'note' | 'tags'>>,
  ) => void | Promise<void>;
  onTagClick?: (tag: string) => void;
  onAiRefine?: (glint: Glint) => void | Promise<void>;
  aiRefining?: boolean;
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

export function GlintCard({
  glint,
  now,
  onOpen,
  onCopy,
  onDelete,
  onUpdate,
  onTagClick,
  onAiRefine,
  aiRefining = false,
}: GlintCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [noteDraft, setNoteDraft] = useState(glint.note);
  const [tagsDraft, setTagsDraft] = useState(glint.tags.join(' '));
  const [saving, setSaving] = useState(false);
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

  const handleStartEdit = () => {
    setNoteDraft(glint.note);
    setTagsDraft(glint.tags.join(' '));
    setEditing(true);
  };

  const handleCancelEdit = () => {
    setNoteDraft(glint.note);
    setTagsDraft(glint.tags.join(' '));
    setEditing(false);
  };

  const handleSaveEdit = async () => {
    if (!onUpdate || saving) {
      return;
    }
    setSaving(true);
    try {
      await onUpdate(glint, {
        note: noteDraft,
        tags: parseTagInput(tagsDraft),
      });
      setEditing(false);
    } finally {
      setSaving(false);
    }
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
        <time
          className="shrink-0 text-gray-400"
          title={fullTime}
          dateTime={new Date(glint.createdAt).toISOString()}
        >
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

      {!editing && glint.note.length > 0 && (
        <div className="mt-2.5 rounded-lg bg-gray-50 px-2.5 py-1.5 text-xs leading-relaxed text-gray-600">
          <span className="font-medium text-gray-500">备注：</span>
          <span className="whitespace-pre-wrap break-words">{glint.note}</span>
        </div>
      )}

      {!editing && glint.tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {glint.tags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onTagClick?.(tag)}
              className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
            >
              #{tag}
            </button>
          ))}
        </div>
      )}

      {editing && (
        <div className="mt-3 space-y-2 rounded-lg border border-gray-200 bg-gray-50 p-2.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">
              备注
              <textarea
                aria-label="备注"
                rows={2}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="补充一句备注..."
                className="mt-1 w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs text-gray-800 focus:border-indigo-500 focus:outline-none"
              />
            </label>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">
              标签
              <input
                type="text"
                aria-label="标签"
                value={tagsDraft}
                onChange={(e) => setTagsDraft(e.target.value)}
                placeholder="用空格或逗号分隔，如 产品 灵感"
                className="mt-1 w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs text-gray-800 focus:border-indigo-500 focus:outline-none"
              />
            </label>
          </div>
          <div className="flex justify-end gap-1.5 pt-1">
            <button
              type="button"
              onClick={handleCancelEdit}
              className="rounded-md px-2.5 py-1 text-xs text-gray-600 hover:bg-gray-200"
            >
              取消
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveEdit()}
              className="rounded-md bg-gray-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-gray-800 disabled:opacity-50"
            >
              保存
            </button>
          </div>
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-gray-100 pt-2.5 text-xs">
        <span
          className="min-w-0 truncate text-gray-400"
          title={glint.source.title || glint.source.url}
        >
          {glint.source.title || glint.source.url}
        </span>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-0.5">
          {onAiRefine && !editing && (
            <button
              type="button"
              disabled={aiRefining}
              onClick={() => void onAiRefine(glint)}
              className="rounded-md px-2 py-1 font-medium text-indigo-600 hover:bg-indigo-50 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {aiRefining ? '整理中...' : '✨ AI 整理'}
            </button>
          )}
          {onUpdate && !editing && (
            <button
              type="button"
              onClick={handleStartEdit}
              className="rounded-md px-2 py-1 text-gray-600 hover:bg-gray-100 hover:text-gray-900"
            >
              编辑
            </button>
          )}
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
