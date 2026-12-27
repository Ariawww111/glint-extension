export const DEDUPE_WINDOW_MS = 3000;

export interface LastCapture {
  url: string;
  text: string;
  at: number;
}

export function normalizeText(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function isValidCapture(raw: string): boolean {
  return normalizeText(raw).length > 0;
}

export function parseTagInput(raw: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const part of raw.split(/[\s,，]+/)) {
    const cleaned = part.replace(/^#+/, '').trim();
    if (cleaned.length > 0 && !seen.has(cleaned)) {
      seen.add(cleaned);
      tags.push(cleaned);
    }
  }
  return tags;
}

export function isDuplicate(
  last: LastCapture | null | undefined,
  next: { url: string; text: string },
  now: number,
): boolean {
  if (!last) {
    return false;
  }
  if (last.url !== next.url) {
    return false;
  }
  const elapsed = now - last.at;
  if (elapsed < 0 || elapsed >= DEDUPE_WINDOW_MS) {
    return false;
  }
  return normalizeText(last.text) === normalizeText(next.text);
}
