// @vitest-environment node
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createCaptureService } from '../../src/background/captureService';
import { DEDUPE_WINDOW_MS } from '../../src/core/capture';
import { DexieGlintRepository } from '../../src/storage/dexieRepository';

let dbCounter = 0;

describe('captureService', () => {
  let dbName: string;
  let nowValue: number;
  let idCounter: number;
  let repo: DexieGlintRepository;

  beforeEach(() => {
    dbName = `glint-capture-test-${++dbCounter}`;
    nowValue = 10_000;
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

  it('saves valid selection with detected platform', async () => {
    const service = createCaptureService(repo, { now: () => nowValue });

    const res = await service.saveSelection({
      text: '  很有启发的一句话  ',
      url: 'https://gemini.google.com/app/abc',
      title: '我的 Gemini 对话',
    });

    expect(res).toEqual({ ok: true, status: 'saved', id: 'id-1' });
    const all = await repo.all();
    expect(all).toHaveLength(1);
    expect(all[0]?.text).toBe('很有启发的一句话');
    expect(all[0]?.source).toEqual({
      url: 'https://gemini.google.com/app/abc',
      title: '我的 Gemini 对话',
      platform: 'gemini',
    });
  });

  it('rejects empty or whitespace-only selections without writing', async () => {
    const service = createCaptureService(repo, { now: () => nowValue });

    const res = await service.saveSelection({
      text: '  \n\t ',
      url: 'https://gemini.google.com/app/abc',
      title: 'Test',
    });

    expect(res).toEqual({ ok: false, error: 'Empty selection' });
    expect(await repo.all()).toHaveLength(0);
  });

  it('deduplicates identical captures on the same URL within 3 seconds', async () => {
    const service = createCaptureService(repo, { now: () => nowValue });
    const url = 'https://claude.ai/chat/1';

    const first = await service.saveSelection({
      text: '第一行\r\n第二行',
      url,
      title: 'Claude',
    });
    expect(first).toEqual({ ok: true, status: 'saved', id: 'id-1' });

    nowValue += DEDUPE_WINDOW_MS - 1;
    const duplicate = await service.saveSelection({
      text: '  第一行\n第二行  ',
      url,
      title: 'Claude',
    });
    expect(duplicate).toEqual({ ok: true, status: 'duplicate' });
    expect(await repo.all()).toHaveLength(1);

    // Different URL within window is allowed
    const otherUrl = await service.saveSelection({
      text: '第一行\n第二行',
      url: 'https://claude.ai/chat/2',
      title: 'Claude 2',
    });
    expect(otherUrl).toEqual({ ok: true, status: 'saved', id: 'id-2' });

    // Same URL after window is allowed
    nowValue += DEDUPE_WINDOW_MS;
    const afterWindow = await service.saveSelection({
      text: '第一行\n第二行',
      url: 'https://claude.ai/chat/2',
      title: 'Claude 2',
    });
    expect(afterWindow).toEqual({ ok: true, status: 'saved', id: 'id-3' });
    expect(await repo.all()).toHaveLength(3);
  });
});
