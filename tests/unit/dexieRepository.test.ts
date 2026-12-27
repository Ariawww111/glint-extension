// @vitest-environment node
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DexieGlintRepository } from '../../src/storage/dexieRepository';
import type { GlintSource } from '../../src/core/types';

let dbCounter = 0;

describe('DexieGlintRepository', () => {
  let dbName: string;
  let nowValue: number;
  let idCounter: number;
  let repo: DexieGlintRepository;

  const geminiSource: GlintSource = {
    url: 'https://gemini.google.com/app/1',
    title: 'Gemini 对话',
    platform: 'gemini',
  };

  beforeEach(() => {
    dbName = `glint-test-${++dbCounter}`;
    nowValue = 1_000;
    idCounter = 0;
    repo = new DexieGlintRepository({
      dbName,
      now: () => nowValue,
      newId: () => `id-${++idCounter}`,
    });
  });

  afterEach(async () => {
    repo.close();
    await Dexie.delete(dbName);
  });

  it('adds a normalized record with default fields', async () => {
    const added = await repo.add({
      text: '  第一行\r\n\r\n\r\n第二行  ',
      source: geminiSource,
    });

    expect(added).toEqual({
      id: 'id-1',
      text: '第一行\n\n第二行',
      note: '',
      tags: [],
      source: geminiSource,
      createdAt: 1_000,
      updatedAt: 1_000,
      deletedAt: null,
    });
    expect(await repo.get('id-1')).toEqual(added);
  });

  it('throws when adding empty or whitespace-only text', async () => {
    await expect(repo.add({ text: '  \r\n\t ', source: geminiSource })).rejects.toThrow(
      'Empty text',
    );
  });

  it('lists active records in reverse createdAt order and excludes deleted ones', async () => {
    nowValue = 1_000;
    const first = await repo.add({ text: 'first', source: geminiSource });
    nowValue = 2_000;
    const second = await repo.add({ text: 'second', source: geminiSource });
    nowValue = 3_000;
    const third = await repo.add({ text: 'third', source: geminiSource });

    nowValue = 4_000;
    await repo.remove(second.id);

    const items = await repo.list();
    expect(items.map((g) => g.id)).toEqual([third.id, first.id]);
  });

  it('searches text and note case-insensitively', async () => {
    nowValue = 1_000;
    const a = await repo.add({ text: 'Alpha Insight', source: geminiSource });
    nowValue = 2_000;
    const b = await repo.add({ text: 'Beta text', source: geminiSource });
    nowValue = 2_500;
    await repo.update(b.id, { note: 'Remember ALPHA later' });

    const matched = await repo.list({ text: '  alpha ' });
    expect(matched.map((g) => g.id)).toEqual([b.id, a.id]);
  });

  it('filters by platform, tag, and combined criteria', async () => {
    const claudeSource: GlintSource = {
      url: 'https://claude.ai/chat/1',
      title: 'Claude',
      platform: 'claude',
    };

    nowValue = 1_000;
    const g1 = await repo.add({ text: 'idea one', source: geminiSource });
    await repo.update(g1.id, { tags: ['design', 'mvp'] });

    nowValue = 2_000;
    const g2 = await repo.add({ text: 'idea two', source: claudeSource });
    await repo.update(g2.id, { tags: ['design'] });

    nowValue = 3_000;
    const g3 = await repo.add({ text: 'other', source: geminiSource });
    await repo.update(g3.id, { tags: ['other'] });

    expect((await repo.list({ platform: 'claude' })).map((g) => g.id)).toEqual([g2.id]);
    expect((await repo.list({ tag: 'design' })).map((g) => g.id)).toEqual([g2.id, g1.id]);
    expect(
      (await repo.list({ platform: 'gemini', tag: 'design', text: 'ONE' })).map((g) => g.id),
    ).toEqual([g1.id]);
  });

  it('defaults limit to 50 items', async () => {
    for (let i = 1; i <= 60; i++) {
      nowValue = i * 10;
      await repo.add({ text: `item-${i}`, source: geminiSource });
    }

    const page = await repo.list();
    expect(page).toHaveLength(50);
    expect(page[0]?.text).toBe('item-60');
    expect(page[49]?.text).toBe('item-11');
  });

  it('paginates accurately with offset and limit even when deleted records are interleaved', async () => {
    const ids: string[] = [];
    for (let i = 1; i <= 10; i++) {
      nowValue = i * 100;
      const g = await repo.add({ text: `item-${i}`, source: geminiSource });
      ids.push(g.id);
    }

    // Remove item-9, item-7, item-4 (in reverse order: 10, [9], 8, [7], 6, 5, [4], 3, 2, 1)
    await repo.remove(ids[8]!);
    await repo.remove(ids[6]!);
    await repo.remove(ids[3]!);

    const page1 = await repo.list({ offset: 0, limit: 3 });
    const page2 = await repo.list({ offset: 3, limit: 3 });
    const page3 = await repo.list({ offset: 6, limit: 3 });

    expect(page1.map((g) => g.text)).toEqual(['item-10', 'item-8', 'item-6']);
    expect(page2.map((g) => g.text)).toEqual(['item-5', 'item-3', 'item-2']);
    expect(page3.map((g) => g.text)).toEqual(['item-1']);
  });

  it('normalizes tags and note on update and advances updatedAt', async () => {
    nowValue = 1_000;
    const g = await repo.add({ text: 'hello', source: geminiSource });

    nowValue = 5_000;
    const updated = await repo.update(g.id, {
      note: '  核心观点  ',
      tags: ['  AI ', '', '效率', 'AI', '   ', '思考 '],
    });

    expect(updated.note).toBe('核心观点');
    expect(updated.tags).toEqual(['AI', '效率', '思考']);
    expect(updated.updatedAt).toBe(5_000);
    expect(updated.createdAt).toBe(1_000);
  });

  it('throws when updating missing or deleted records', async () => {
    await expect(repo.update('missing', { note: 'x' })).rejects.toThrow('Not found');

    const g = await repo.add({ text: 'to delete', source: geminiSource });
    await repo.remove(g.id);
    await expect(repo.update(g.id, { note: 'x' })).rejects.toThrow('Not found');
  });

  it('supports soft remove and restore', async () => {
    nowValue = 1_000;
    const g = await repo.add({ text: 'restorable', source: geminiSource });

    nowValue = 2_000;
    await repo.remove(g.id);
    const deleted = await repo.get(g.id);
    expect(deleted?.deletedAt).toBe(2_000);
    expect(await repo.list()).toHaveLength(0);

    nowValue = 3_000;
    await repo.restore(g.id);
    const restored = await repo.get(g.id);
    expect(restored?.deletedAt).toBeNull();
    expect(restored?.updatedAt).toBe(3_000);
    expect((await repo.list()).map((item) => item.id)).toEqual([g.id]);
  });

  it('returns all non-deleted records in reverse createdAt order', async () => {
    nowValue = 1_000;
    const g1 = await repo.add({ text: 'one', source: geminiSource });
    nowValue = 2_000;
    const g2 = await repo.add({ text: 'two', source: geminiSource });
    nowValue = 3_000;
    const g3 = await repo.add({ text: 'three', source: geminiSource });

    await repo.remove(g2.id);

    const allItems = await repo.all();
    expect(allItems.map((g) => g.id)).toEqual([g3.id, g1.id]);
  });

  it('purges only soft-deleted records older than the threshold', async () => {
    nowValue = 1_000;
    const active = await repo.add({ text: 'active', source: geminiSource });
    const oldDeleted = await repo.add({ text: 'old', source: geminiSource });
    const recentDeleted = await repo.add({ text: 'recent', source: geminiSource });

    nowValue = 2_000;
    await repo.remove(oldDeleted.id);

    nowValue = 8_000;
    await repo.remove(recentDeleted.id);

    nowValue = 10_000;
    const purged = await repo.purgeDeleted(5_000);

    expect(purged).toBe(1);
    expect(await repo.get(oldDeleted.id)).toBeUndefined();
    expect(await repo.get(recentDeleted.id)).toBeDefined();
    expect(await repo.get(active.id)).toBeDefined();
  });
});
