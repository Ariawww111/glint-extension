export type Platform = 'gemini' | 'chatgpt' | 'claude' | 'other';

export interface GlintSource {
  url: string;
  title: string;
  platform: Platform;
}

export interface Glint {
  id: string;
  text: string;
  note: string;
  tags: string[];
  source: GlintSource;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface NewGlintInput {
  text: string;
  source: GlintSource;
}
