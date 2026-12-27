import type { Platform } from './types';

export const PLATFORM_LABELS: Record<Platform, string> = {
  gemini: 'Gemini',
  chatgpt: 'ChatGPT',
  claude: 'Claude',
  other: '其他',
};

export function detectPlatform(url: string): Platform {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return 'other';
  }

  if (host === 'gemini.google.com') {
    return 'gemini';
  }
  if (
    host === 'chatgpt.com' ||
    host.endsWith('.chatgpt.com') ||
    host === 'chat.openai.com'
  ) {
    return 'chatgpt';
  }
  if (host === 'claude.ai' || host.endsWith('.claude.ai')) {
    return 'claude';
  }
  return 'other';
}
