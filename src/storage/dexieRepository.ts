import Dexie, { type Table } from 'dexie';
import type { Glint, NewGlintInput } from '../core/types';
import type { GlintRepository, ListQuery } from './repository';
import { normalizeText } from '../core/capture';

class GlintDB extends Dexie {
  glints!: Table<Glint, string>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      glints: 'id, createdAt, updatedAt, deletedAt, source.platform, *tags',
    });
  }
}

export interface DexieGlintRepositoryOptions {
  dbName?: string;
  now?: () => number;
  newId?: () => string;
}

export class DexieGlintRepository implements GlintRepository {
  private readonly db: GlintDB;
  private readonly now: () => number;
  private readonly newId: () => string;

  constructor(opts: DexieGlintRepositoryOptions = {}) {
    this.db = new GlintDB(opts.dbName ?? 'glint');
    this.now = opts.now ?? Date.now;
    this.newId = opts.newId ?? (() => crypto.randomUUID());
  }

  close(): void {
    this.db.close();
  }

  async add(input: NewGlintInput): Promise<Glint> {
    const text = normalizeText(input.text);
    if (text.length === 0) {
      throw new Error('Empty text');
    }

    const timestamp = this.now();
    const record: Glint = {
      id: this.newId(),
      text,
      note: '',
      tags: [],
      source: { ...input.source },
      createdAt: timestamp,
      updatedAt: timestamp,
      deletedAt: null,
    };

    await this.db.glints.add(record);
    return record;
  }

  async get(id: string): Promise<Glint | undefined> {
    return this.db.glints.get(id);
  }

  async list(q: ListQuery = {}): Promise<Glint[]> {
    const queryText = q.text?.trim().toLowerCase() ?? '';
    const offset = q.offset ?? 0;
    const limit = q.limit ?? 50;

    return this.db.glints
      .orderBy('createdAt')
      .reverse()
      .filter((g) => {
        if (g.deletedAt !== null) {
          return false;
        }
        if (q.platform && g.source.platform !== q.platform) {
          return false;
        }
        if (q.tag && !g.tags.includes(q.tag)) {
          return false;
        }
        if (queryText.length > 0) {
          const haystack = `${g.text}\n${g.note}`.toLowerCase();
          if (!haystack.includes(queryText)) {
            return false;
          }
        }
        return true;
      })
      .offset(offset)
      .limit(limit)
      .toArray();
  }

  async update(
    id: string,
    patch: Partial<Pick<Glint, 'note' | 'tags'>>,
  ): Promise<Glint> {
    const existing = await this.db.glints.get(id);
    if (!existing || existing.deletedAt !== null) {
      throw new Error('Not found');
    }

    const nextNote = patch.note !== undefined ? patch.note.trim() : existing.note;
    let nextTags = existing.tags;
    if (patch.tags !== undefined) {
      const seen = new Set<string>();
      const cleaned: string[] = [];
      for (const rawTag of patch.tags) {
        const tag = rawTag.trim();
        if (tag.length > 0 && !seen.has(tag)) {
          seen.add(tag);
          cleaned.push(tag);
        }
      }
      nextTags = cleaned;
    }

    const updated: Glint = {
      ...existing,
      note: nextNote,
      tags: nextTags,
      updatedAt: this.now(),
    };

    await this.db.glints.put(updated);
    return updated;
  }

  async remove(id: string): Promise<void> {
    const existing = await this.db.glints.get(id);
    if (!existing) {
      return;
    }
    const timestamp = this.now();
    await this.db.glints.update(id, {
      deletedAt: timestamp,
      updatedAt: timestamp,
    });
  }

  async restore(id: string): Promise<void> {
    const existing = await this.db.glints.get(id);
    if (!existing) {
      return;
    }
    await this.db.glints.update(id, {
      deletedAt: null,
      updatedAt: this.now(),
    });
  }

  async all(): Promise<Glint[]> {
    return this.db.glints
      .orderBy('createdAt')
      .reverse()
      .filter((g) => g.deletedAt === null)
      .toArray();
  }

  async purgeDeleted(olderThanMs: number): Promise<number> {
    const current = this.now();
    const expired = await this.db.glints
      .filter((g) => g.deletedAt !== null && current - g.deletedAt > olderThanMs)
      .toArray();
    const ids = expired.map((g) => g.id);
    if (ids.length > 0) {
      await this.db.glints.bulkDelete(ids);
    }
    return ids.length;
  }
}

export function createGlintRepository(): GlintRepository {
  return new DexieGlintRepository();
}
