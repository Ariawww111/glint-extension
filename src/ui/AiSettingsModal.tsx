import { useState } from 'react';
import {
  AI_PRESETS,
  isAiConfigured,
  type AiConfig,
} from '../storage/aiConfig';

export interface AiSettingsModalProps {
  config: AiConfig;
  hint?: string | null;
  onSave: (config: AiConfig) => void;
  onClear: () => void;
  onClose: () => void;
}

export function AiSettingsModal({
  config,
  hint,
  onSave,
  onClear,
  onClose,
}: AiSettingsModalProps) {
  const [apiKey, setApiKey] = useState(config.apiKey);
  const [baseUrl, setBaseUrl] = useState(config.baseUrl);
  const [model, setModel] = useState(config.model);
  const [showKey, setShowKey] = useState(false);

  const configured = isAiConfigured(config);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      apiKey: apiKey.trim(),
      baseUrl: baseUrl.trim(),
      model: model.trim(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="AI 设置"
    >
      <div className="w-full max-w-sm rounded-xl border border-gray-200 bg-white p-4 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-900">AI 模型设置</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭 AI 设置"
            className="rounded-md px-1.5 py-0.5 text-xs text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            ✕
          </button>
        </div>

        {hint && (
          <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-800">
            {hint}
          </p>
        )}

        <div className="mb-3">
          <p className="mb-1.5 text-xs font-medium text-gray-600">快速选择服务商</p>
          <div className="flex flex-wrap gap-1.5">
            {AI_PRESETS.map((preset) => {
              const active =
                baseUrl.trim() === preset.baseUrl && model.trim() === preset.model;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setBaseUrl(preset.baseUrl);
                    setModel(preset.model);
                  }}
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">
              API Key
              <div className="mt-1 flex gap-1.5">
                <input
                  type={showKey ? 'text' : 'password'}
                  aria-label="API Key"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="sk-..."
                  autoComplete="off"
                  className="w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-800 focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  className="shrink-0 rounded-md border border-gray-200 bg-gray-50 px-2 py-1 text-xs text-gray-600 hover:bg-gray-100"
                >
                  {showKey ? '隐藏' : '显示'}
                </button>
              </div>
            </label>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">
              API Base URL（兼容 OpenAI 格式）
              <input
                type="url"
                aria-label="API Base URL"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://api.deepseek.com/v1"
                className="mt-1 w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-800 focus:border-indigo-500 focus:outline-none"
              />
            </label>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">
              模型名称
              <input
                type="text"
                aria-label="模型名称"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="deepseek-chat"
                className="mt-1 w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-800 focus:border-indigo-500 focus:outline-none"
              />
            </label>
          </div>

          <p className="text-[11px] leading-relaxed text-gray-400">
            API Key 仅保存在本机浏览器中，请求直接发往你配置的接口地址。
          </p>

          <div className="flex items-center justify-between pt-1">
            {configured ? (
              <button
                type="button"
                onClick={onClear}
                className="rounded-md px-2 py-1 text-xs text-red-600 hover:bg-red-50"
              >
                清空配置
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-100"
              >
                取消
              </button>
              <button
                type="submit"
                className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
              >
                保存配置
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
