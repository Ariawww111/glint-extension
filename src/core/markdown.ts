import type { Glint } from './types';
import { PLATFORM_LABELS } from './platform';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatDateTime(ms: number): string {
  const d = new Date(ms);
  const year = d.getFullYear();
  const month = pad2(d.getMonth() + 1);
  const day = pad2(d.getDate());
  const hours = pad2(d.getHours());
  const minutes = pad2(d.getMinutes());
  return `${year}-${month}-${day} ${hours}:${minutes}`;
}

export function exportFileName(ms: number): string {
  const d = new Date(ms);
  const year = d.getFullYear();
  const month = pad2(d.getMonth() + 1);
  const day = pad2(d.getDate());
  return `glint-export-${year}${month}${day}.md`;
}

function escapeMarkdownLinkText(text: string): string {
  return text.replace(/\[/g, '\\[').replace(/\]/g, '\\]');
}

export function glintToMarkdown(g: Glint): string {
  const quoted = g.text
    .split('\n')
    .map((line) => (line.length === 0 ? '>' : `> ${line}`))
    .join('\n');

  const rawTitle = g.source.title.trim() || g.source.url;
  const escapedTitle = escapeMarkdownLinkText(rawTitle);
  const platformLabel = PLATFORM_LABELS[g.source.platform];
  const metaLines = [
    `- 来源：[${escapedTitle}](${g.source.url}) · ${platformLabel} · ${formatDateTime(g.createdAt)}`,
  ];

  if (g.tags.length > 0) {
    metaLines.push(`- 标签：${g.tags.map((tag) => `#${tag}`).join(' ')}`);
  }

  const trimmedNote = g.note.trim();
  if (trimmedNote.length > 0) {
    metaLines.push(`- 备注：${trimmedNote}`);
  }

  return `${quoted}\n\n${metaLines.join('\n')}\n\n---`;
}

export function glintsToMarkdown(gs: Glint[], exportedAt: number): string {
  const header = `# Glint 导出\n\n导出时间：${formatDateTime(exportedAt)} · 共 ${gs.length} 条\n\n`;
  if (gs.length === 0) {
    return header;
  }
  return header + gs.map(glintToMarkdown).join('\n\n');
}
