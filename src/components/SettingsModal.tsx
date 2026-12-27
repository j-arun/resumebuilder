import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import type { LLMSettings } from '@/src/types/resume';
import { fetchLocalModels, testLocalConnection } from '@/src/lib/llm';
import {
  PROFILE_DEFINITIONS,
  PROFILE_ORDER,
  buildProfileUrl,
  type ProfileId,
} from '@/src/lib/profiles';

interface SettingsModalProps {
  open: boolean;
  settings: LLMSettings;
  multiProfileEnabled: boolean;
  activeProfile: ProfileId;
  onToggleMultiProfile: (enabled: boolean) => void;
  onClose: () => void;
  onSave: (next: LLMSettings) => void;
}

export function SettingsModal({
  open,
  settings,
  multiProfileEnabled,
  activeProfile,
  onToggleMultiProfile,
  onClose,
  onSave,
}: SettingsModalProps) {
  const [draft, setDraft] = useState<LLMSettings>(settings);
  const [testing, setTesting] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [status, setStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setDraft({
        baseUrl: settings.baseUrl,
        model: settings.model,
        apiKey: settings.apiKey,
        mockMode: settings.mockMode,
      });
      setStatus(null);
    }
  }, [open, settings]);

  if (!open) return null;

  const handleTest = async () => {
    setTesting(true);
    setStatus(null);
    const result = await testLocalConnection(draft);
    setStatus({ ok: result.ok, message: result.message });
    if (result.models.length > 0) {
      setModels(result.models);
    }
    setTesting(false);
  };

  const handleLoadModels = async () => {
    setLoadingModels(true);
    setStatus(null);
    try {
      const list = await fetchLocalModels(draft);
      setModels(list);
      if (list.length > 0) {
        setStatus({
          ok: true,
          message: `Found ${list.length} ${list.length === 1 ? 'model' : 'models'} at ${draft.baseUrl}.`,
        });
      } else {
        setStatus({
          ok: false,
          message: 'Connected, but no models were returned by /models.',
        });
      }
    } catch (err) {
      setStatus({
        ok: false,
        message:
          err instanceof Error ? err.message : 'Unable to fetch models list.',
      });
    }
    setLoadingModels(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      baseUrl: draft.baseUrl.trim() || 'http://localhost:11434/v1',
      model: draft.model.trim() || 'llama3.1',
      apiKey: draft.apiKey,
      mockMode: draft.mockMode,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-white/80 bg-white/92 backdrop-blur-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <h2
                id="settings-title"
                className="text-base font-semibold text-slate-900"
              >
                Local LLM Settings
              </h2>
              {multiProfileEnabled && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[10px] font-semibold ${PROFILE_DEFINITIONS[activeProfile].badgeClass}`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${PROFILE_DEFINITIONS[activeProfile].dotClass}`}
                  />
                  {PROFILE_DEFINITIONS[activeProfile].label}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {multiProfileEnabled
                ? `Saved only for the ${PROFILE_DEFINITIONS[activeProfile].label} profile workspace. Calls stay directly between this browser and your engine.`
                : 'Switch your private endpoint or model anytime. Calls stay directly between this browser and your engine.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 px-6 py-5">
          <div className="flex items-start justify-between gap-4 rounded-md border border-slate-200 bg-slate-50 p-3.5">
            <div>
              <p className="text-sm font-medium text-slate-900">Mock LLM mode</p>
              <p className="mt-0.5 text-xs text-slate-600">
                Use deterministic local dummy output to preview every wizard step without calling Ollama.
              </p>
            </div>
            <label className="relative inline-flex cursor-pointer items-center shrink-0 mt-0.5">
              <input
                type="checkbox"
                checked={draft.mockMode}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, mockMode: e.target.checked }))
                }
                className="sr-only peer"
              />
              <div className="h-5 w-9 rounded-full bg-slate-300 peer-checked:bg-slate-900 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4" />
            </label>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="llm-base-url"
              className="block text-xs font-medium text-slate-700"
            >
              OpenAI-compatible Base URL
            </label>
            <input
              id="llm-base-url"
              type="url"
              value={draft.baseUrl}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, baseUrl: e.target.value }))
              }
              disabled={draft.mockMode}
              placeholder="http://localhost:11434/v1"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
            />
            <p className="text-[11px] text-slate-500">
              Ollama: <span className="font-mono">http://localhost:11434/v1</span> · LM Studio: <span className="font-mono">http://localhost:1234/v1</span>
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="llm-model"
                className="block text-xs font-medium text-slate-700"
              >
                Model Name
              </label>
              <button
                type="button"
                disabled={draft.mockMode || loadingModels}
                onClick={handleLoadModels}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:text-blue-800 disabled:text-slate-400"
              >
                {loadingModels ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <RefreshCw className="h-3 w-3" />
                )}
                <span>Fetch models</span>
              </button>
            </div>
            <input
              id="llm-model"
              type="text"
              list="local-llm-models"
              value={draft.model}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, model: e.target.value }))
              }
              disabled={draft.mockMode}
              placeholder="llama3.1"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
            />
            <datalist id="local-llm-models">
              {models.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
            {models.length > 0 && !draft.mockMode && (
              <select
                value={models.includes(draft.model) ? draft.model : ''}
                onChange={(e) =>
                  e.target.value &&
                  setDraft((prev) => ({ ...prev, model: e.target.value }))
                }
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-700 focus:border-slate-900 focus:outline-none"
              >
                <option value="">Choose from detected models...</option>
                {models.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="llm-api-key"
              className="block text-xs font-medium text-slate-700"
            >
              API Key (optional)
            </label>
            <input
              id="llm-api-key"
              type="password"
              value={draft.apiKey}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, apiKey: e.target.value }))
              }
              disabled={draft.mockMode}
              placeholder="Leave blank for local Ollama / LM Studio"
              autoComplete="off"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
            />
            <p className="text-[11px] text-slate-500">
              Stored only inside this browser&apos;s IndexedDB. Sent only to the endpoint configured above.
            </p>
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-900">
                  Comparative LLM Testing (Light / Medium / Strong)
                </p>
                <p className="text-xs leading-relaxed text-slate-600">
                  This section is for testing how well different local LLMs interpret your resume and comparing generated content and extracted skills side by side as a comparative study. It is turned off by default for normal use (single workspace on <span className="font-semibold text-slate-800">Strong</span>).
                </p>
                <p className="text-[11px] leading-relaxed text-slate-500">
                  Each profile uses its own separate local database and LLM settings—so running or changing a model in <span className="font-medium text-slate-700">Light</span> or <span className="font-medium text-slate-700">Medium</span> will never overwrite or impact your <span className="font-medium text-slate-700">Strong</span> profile.
                </p>
              </div>
              <label className="relative inline-flex cursor-pointer items-center shrink-0 mt-0.5">
                <input
                  type="checkbox"
                  checked={multiProfileEnabled}
                  onChange={(e) => onToggleMultiProfile(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="h-5 w-9 rounded-full bg-slate-300 peer-checked:bg-slate-900 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4" />
              </label>
            </div>

            {multiProfileEnabled && (
              <div className="border-t border-slate-200 pt-2.5">
                <p className="text-[11px] font-medium text-slate-600 mb-2">
                  Open an isolated profile in a separate tab:
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {PROFILE_ORDER.map((pid) => {
                    const def = PROFILE_DEFINITIONS[pid];
                    const isCurrent = pid === activeProfile;
                    return (
                      <a
                        key={pid}
                        href={buildProfileUrl(pid)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          isCurrent
                            ? `${def.badgeClass} hover:opacity-90`
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${def.dotClass}`} />
                        <span>{def.label}</span>
                        <ExternalLink className="h-3 w-3 opacity-60" />
                      </a>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {status && (
            <div
              className={`flex items-start gap-2.5 rounded-md border px-3 py-2.5 text-xs ${
                status.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-900'
              }`}
            >
              {status.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
              )}
              <span>{status.message}</span>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Test Connection</span>
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors"
              >
                Save Settings
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
