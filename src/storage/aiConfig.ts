export interface AiConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export interface AiPreset {
  id: string;
  label: string;
  baseUrl: string;
  model: string;
}

export interface AiConfigStore {
  load(): AiConfig;
  save(config: AiConfig): void;
  clear(): void;
}

export const AI_CONFIG_STORAGE_KEY = 'glint:ai-config:v1';

export const AI_PRESETS: readonly AiPreset[] = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
  {
    id: 'gemini',
    label: 'Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.5-flash',
  },
  {
    id: 'moonshot',
    label: 'Kimi',
    baseUrl: 'https://api.moonshot.cn/v1',
    model: 'moonshot-v1-8k',
  },
] as const;

export const DEFAULT_AI_CONFIG: AiConfig = {
  apiKey: '',
  baseUrl: 'https://api.deepseek.com/v1',
  model: 'deepseek-chat',
};

export function normalizeAiConfig(input: Partial<AiConfig> | null | undefined): AiConfig {
  return {
    apiKey: typeof input?.apiKey === 'string' ? input.apiKey.trim() : '',
    baseUrl:
      typeof input?.baseUrl === 'string' && input.baseUrl.trim().length > 0
        ? input.baseUrl.trim()
        : DEFAULT_AI_CONFIG.baseUrl,
    model:
      typeof input?.model === 'string' && input.model.trim().length > 0
        ? input.model.trim()
        : DEFAULT_AI_CONFIG.model,
  };
}

export function isAiConfigured(config: AiConfig): boolean {
  return (
    config.apiKey.trim().length > 0 &&
    config.baseUrl.trim().length > 0 &&
    config.model.trim().length > 0
  );
}

export function createLocalStorageAiConfigStore(
  storageKey: string = AI_CONFIG_STORAGE_KEY,
): AiConfigStore {
  return {
    load(): AiConfig {
      try {
        if (typeof localStorage === 'undefined') {
          return { ...DEFAULT_AI_CONFIG };
        }
        const raw = localStorage.getItem(storageKey);
        if (!raw) {
          return { ...DEFAULT_AI_CONFIG };
        }
        const parsed = JSON.parse(raw) as Partial<AiConfig>;
        return normalizeAiConfig(parsed);
      } catch {
        return { ...DEFAULT_AI_CONFIG };
      }
    },
    save(config: AiConfig): void {
      const normalized = normalizeAiConfig(config);
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(storageKey, JSON.stringify(normalized));
        }
      } catch {
        // Ignore storage quota / privacy mode errors
      }
    },
    clear(): void {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem(storageKey);
        }
      } catch {
        // Ignore storage errors
      }
    },
  };
}
