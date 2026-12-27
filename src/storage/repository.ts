import type { Glint, NewGlintInput, Platform } from '../core/types';

export interface ListQuery {
  text?: string;
  platform?: Platform;
  tag?: string;
  limit?: number;
  offset?: number;
}

export interface GlintRepository {
  add(input: NewGlintInput): Promise<Glint>;
  get(id: string): Promise<Glint | undefined>;
  list(q?: ListQuery): Promise<Glint[]>;
  update(id: string, patch: Partial<Pick<Glint, 'note' | 'tags'>>): Promise<Glint>;
  remove(id: string): Promise<void>;
  restore(id: string): Promise<void>;
  all(): Promise<Glint[]>;
  purgeDeleted(olderThanMs: number): Promise<number>;
}
