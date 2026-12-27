import { isDuplicate, isValidCapture, type LastCapture } from '../core/capture';
import { detectPlatform } from '../core/platform';
import type { SaveSelectionResponse } from '../messaging';
import type { GlintRepository } from '../storage/repository';

export interface SaveSelectionInput {
  text: string;
  url: string;
  title: string;
}

export interface CaptureService {
  saveSelection(input: SaveSelectionInput): Promise<SaveSelectionResponse>;
}

export interface CaptureServiceOptions {
  now?: () => number;
}

export function createCaptureService(
  repo: GlintRepository,
  opts: CaptureServiceOptions = {},
): CaptureService {
  const now = opts.now ?? Date.now;
  let lastCapture: LastCapture | null = null;

  return {
    async saveSelection(input: SaveSelectionInput): Promise<SaveSelectionResponse> {
      if (!isValidCapture(input.text)) {
        return { ok: false, error: 'Empty selection' };
      }

      const timestamp = now();
      if (isDuplicate(lastCapture, { url: input.url, text: input.text }, timestamp)) {
        return { ok: true, status: 'duplicate' };
      }

      const record = await repo.add({
        text: input.text,
        source: {
          url: input.url,
          title: input.title,
          platform: detectPlatform(input.url),
        },
      });

      lastCapture = {
        url: input.url,
        text: record.text,
        at: timestamp,
      };

      return { ok: true, status: 'saved', id: record.id };
    },
  };
}
