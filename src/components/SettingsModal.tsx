import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  engineProfileToSettings,
  getEngineProfiles,
  type LLMEngineProfile,
  type LLMSettings,
} from '@/src/types/resume';
import { fetchLocalModels, testLocalConnection } from '@/src/lib/llm';

interface SettingsModalProps {
  open: boolean;
  settings: LLMSettings;
  onClose: () => void;
  onSave: (next: LLMSettings) => void;
}

export function SettingsModal({
  open,
  settings,
  onClose,
  onSave,
}: SettingsModalProps) {
  const [engines, setEngines] = useState<LLMEngineProfile[]>([]);
  const [activeId, setActiveId] = useState<string>('engine-1');
  const [selectedId, setSelectedId] = useState<string>('engine-1');
  const [testing, setTesting] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);
  const [modelsByEngine, setModelsByEngine] = useState<Record<string, string[]>>({});
  const [status, setStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (open) {
      const list = getEngineProfiles(settings);
      const primary =
        settings.activeEngineId && list.some((e) => e.id === settings.activeEngineId)
          ? settings.activeEngineId
          : list[0].id;
      setEngines(list.map((e) => ({ ...e })));
      setActiveId(primary);
      setSelectedId(primary);
      setStatus(null);
    }
  }, [open, settings]);

  if (!open) return null;

  const current = engines.find((e) => e.id === selectedId) ?? engines[0];
  const models = current ? modelsByEngine[current.id] ?? [] : [];

  const updateCurrent = (patch: Partial<LLMEngineProfile>) => {
    if (!current) return;
    setEngines((prev) =>
      prev.map((e) => (e.id === current.id ? { ...e, ...patch } : e))
    );
  };

  const handleAddEngine = () => {
    const num = engines.length + 1;
    const newId = `engine-${Date.now()}`;
    const newProfile: LLMEngineProfile = {
      id: newId,
      label: `Engine ${num} (Private)`,
      baseUrl: current?.baseUrl || 'http://localhost:11434/v1',
      model: 'qwen2.5',
      apiKey: '',
      mockMode: false,
    };
    setEngines((prev) => [...prev, newProfile]);
    setSelectedId(newId);
    setStatus(null);
  };

  const handleRemoveEngine = (id: string) => {
    if (engines.length <= 1) return;
    const remaining = engines.filter((e) => e.id !== id);
    setEngines(remaining);
    if (selectedId === id) setSelectedId(remaining[0].id);
    if (activeId === id) setActiveId(remaining[0].id);
    setStatus(null);
  };

  const handleTest = async () => {
    if (!current) return;
    setTesting(true);
    setStatus(null);
    const result = await testLocalConnection(engineProfileToSettings(current));
    setStatus({ ok: result.ok, message: result.message });
    if (result.models.length > 0) {
      setModelsByEngine((prev) => ({ ...prev, [current.id]: result.models }));
    }
    setTesting(false);
  };

  const handleLoadModels = async () => {
    if (!current) return;
    setLoadingModels(true);
    setStatus(null);
    try {
      const list = await fetchLocalModels(engineProfileToSettings(current));
      setModelsByEngine((prev) => ({ ...prev, [current.id]: list }));
      if (list.length > 0) {
        setStatus({
          ok: true,
          message: `Found ${list.length} ${list.length === 1 ? 'model' : 'models'} at ${current.baseUrl}.`,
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
    const cleaned = engines.map((eng, idx) => ({
      ...eng,
      label: eng.label.trim() || `Engine ${idx + 1}`,
      baseUrl: eng.baseUrl.trim() || 'http://localhost:11434/v1',
      model: eng.model.trim() || 'llama3.1',
    }));
    const primary = cleaned.find((eng) => eng.id === activeId) ?? cleaned[0];
    onSave({
      baseUrl: primary.baseUrl,
      model: primary.model,
      apiKey: primary.apiKey,
      mockMode: primary.mockMode,
      activeEngineId: primary.id,
      engines: cleaned,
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
        className="w-full max-w-xl rounded-2xl border border-white/80 bg-white/92 backdrop-blur-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2
              id="settings-title"
              className="text-base font-semibold text-slate-900"
            >
              Private LLM Engines
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Add multiple local or private OpenAI-compatible engines (Ollama, LM Studio, vLLM) to run or compare against the same resume.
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

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5 max-h-[82vh] overflow-y-auto">
          {/* Engine tabs */}
          <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-3">
            {engines.map((eng) => {
              const isSelected = eng.id === current?.id;
              const isPrimary = eng.id === activeId;
              return (
                <button
                  key={eng.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(eng.id);
                    setStatus(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{eng.label || 'Engine'}</span>
                  {isPrimary && (
                    <span
                      className={`rounded px-1 py-0.5 text-[9px] font-semibold uppercase ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      Active
                    </span>
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleAddEngine}
              className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 bg-white/70 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-400 hover:bg-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Engine</span>
            </button>
          </div>

          {current && (
            <div className="space-y-4">
              <div className="flex items-end gap-2">
                <div className="flex-1 space-y-1">
                  <label
                    htmlFor="llm-label"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Engine Name
                  </label>
                  <input
                    id="llm-label"
                    type="text"
                    value={current.label}
                    onChange={(e) => updateCurrent({ label: e.target.value })}
                    placeholder="e.g. Ollama Llama 3.1 or LM Studio Qwen"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
                {activeId !== current.id && (
                  <button
                    type="button"
                    onClick={() => setActiveId(current.id)}
                    className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 hover:bg-emerald-100 shrink-0"
                  >
                    Set Active
                  </button>
                )}
                {engines.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveEngine(current.id)}
                    aria-label="Remove engine"
                    className="rounded-md border border-slate-200 bg-white p-2 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-700 shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="flex items-start justify-between gap-4 rounded-md border border-slate-200 bg-slate-50 p-3">
                <div>
                  <p className="text-xs font-medium text-slate-900">Mock LLM mode</p>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    Use built-in local sample output for this engine without calling a server.
                  </p>
                </div>
                <label className="relative inline-flex cursor-pointer items-center shrink-0 mt-0.5">
                  <input
                    type="checkbox"
                    checked={current.mockMode}
                    onChange={(e) =>
                      updateCurrent({ mockMode: e.target.checked })
                    }
                    className="sr-only peer"
                  />
                  <div className="h-5 w-9 rounded-full bg-slate-300 peer-checked:bg-slate-900 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4" />
                </label>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="llm-base-url"
                  className="block text-xs font-medium text-slate-700"
                >
                  OpenAI-compatible Base URL
                </label>
                <input
                  id="llm-base-url"
                  type="url"
                  value={current.baseUrl}
                  onChange={(e) => updateCurrent({ baseUrl: e.target.value })}
                  disabled={current.mockMode}
                  placeholder="http://localhost:11434/v1"
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
                />
                <p className="text-[11px] text-slate-500">
                  Ollama: <span className="font-mono">http://localhost:11434/v1</span> · LM Studio: <span className="font-mono">http://localhost:1234/v1</span>
                </p>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="llm-model"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Model Name
                  </label>
                  <button
                    type="button"
                    disabled={current.mockMode || loadingModels}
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
                  list={`local-llm-models-${current.id}`}
                  value={current.model}
                  onChange={(e) => updateCurrent({ model: e.target.value })}
                  disabled={current.mockMode}
                  placeholder="llama3.1"
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
                />
                <datalist id={`local-llm-models-${current.id}`}>
                  {models.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
                {models.length > 0 && !current.mockMode && (
                  <select
                    value={models.includes(current.model) ? current.model : ''}
                    onChange={(e) =>
                      e.target.value && updateCurrent({ model: e.target.value })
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

              <div className="space-y-1">
                <label
                  htmlFor="llm-api-key"
                  className="block text-xs font-medium text-slate-700"
                >
                  API Key (optional)
                </label>
                <input
                  id="llm-api-key"
                  type="password"
                  value={current.apiKey}
                  onChange={(e) => updateCurrent({ apiKey: e.target.value })}
                  disabled={current.mockMode}
                  placeholder="Leave blank for local Ollama / LM Studio"
                  autoComplete="off"
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
                />
                <p className="text-[11px] text-slate-500">
                  Stored only inside this browser&apos;s IndexedDB and sent only to the endpoint above.
                </p>
              </div>
            </div>
          )}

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
              <span>Test Engine</span>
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
                Save Engines
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
