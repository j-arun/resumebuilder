import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Columns2,
  ExternalLink,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import type { LLMSettings, ProcessingMode } from '@/src/types/resume';
import { fetchLocalModels, testLocalConnection } from '@/src/lib/llm';
import { detectModelPromptProfile } from '@/src/lib/prompts';
import {
  PROFILE_DEFINITIONS,
  PROFILE_ORDER,
  buildProfileUrl,
  type ProfileId,
} from '@/src/lib/profiles';

interface SettingsModalProps {
  open: boolean;
  settings: LLMSettings;
  activeProfile: ProfileId;
  storageInfo?: { persistentDisk: boolean; storageDir: string } | null;
  onSelectWorkspace?: (profileId: ProfileId) => void;
  onOpenCompare?: () => void;
  onClose: () => void;
  onSave: (next: LLMSettings) => void;
}

function makeLightKey(s: LLMSettings): string {
  return `${s.mockMode ? 'mock' : 'live'}|${s.baseUrl.trim()}|${s.model.trim()}|${s.apiKey}`;
}

function makeStrongKey(s: LLMSettings): string {
  const strong = (s.strongModel || '').trim() || s.model.trim();
  return `${s.mockMode ? 'mock' : 'live'}|${s.baseUrl.trim()}|${strong}|${s.apiKey}`;
}

export function SettingsModal({
  open,
  settings,
  activeProfile,
  storageInfo,
  onSelectWorkspace,
  onOpenCompare,
  onClose,
  onSave,
}: SettingsModalProps) {
  const [draft, setDraft] = useState<LLMSettings>(settings);
  const [testing, setTesting] = useState(false);
  const [testingStrong, setTestingStrong] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [verifiedKey, setVerifiedKey] = useState<string | null>(null);
  const [verifiedStrongKey, setVerifiedStrongKey] = useState<string | null>(null);
  const [strongStatus, setStrongStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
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
        processingMode: settings.processingMode === 'hybrid' ? 'hybrid' : 'light',
        strongModel: settings.strongModel || '',
      });
      setStatus(null);
      setStrongStatus(null);
      setVerifiedKey(null);
      setVerifiedStrongKey(null);
    }
  }, [open, settings, activeProfile]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const currentKey = makeLightKey(draft);
  const isCurrentVerified = verifiedKey === currentKey;
  const currentStrongKey = makeStrongKey(draft);
  const isStrongVerified = verifiedStrongKey === currentStrongKey;
  const profileDef = PROFILE_DEFINITIONS[activeProfile];

  const handleTest = async () => {
    setTesting(true);
    setStatus(null);
    const result = await testLocalConnection(draft);
    setStatus({ ok: result.ok, message: result.message });
    if (result.models.length > 0) {
      setModels(result.models);
    }
    if (result.ok) {
      setVerifiedKey(currentKey);
    } else if (verifiedKey === currentKey) {
      setVerifiedKey(null);
    }
    setTesting(false);
  };

  const handleTestStrong = async () => {
    const strongName = (draft.strongModel || '').trim();
    if (!strongName) {
      setStrongStatus({
        ok: false,
        message: 'Enter or select a Strong model name above before testing.',
      });
      return;
    }
    setTestingStrong(true);
    setStrongStatus(null);
    const result = await testLocalConnection({ ...draft, model: strongName });
    setStrongStatus({ ok: result.ok, message: result.message });
    if (result.models.length > 0) {
      setModels(result.models);
    }
    if (result.ok) {
      setVerifiedStrongKey(currentStrongKey);
    } else if (verifiedStrongKey === currentStrongKey) {
      setVerifiedStrongKey(null);
    }
    setTestingStrong(false);
  };

  const handleLoadModels = async () => {
    setLoadingModels(true);
    setStatus(null);
    try {
      const list = await fetchLocalModels(draft);
      setModels(list);
      if (list.length > 0) {
        const currentModel = draft.model.trim();
        const exists = list.some(
          (m) => m === currentModel || m === `${currentModel}:latest` || m.startsWith(`${currentModel}:`)
        );
        const strongModelTrim = (draft.strongModel || '').trim();
        const strongExists =
          draft.processingMode !== 'hybrid' ||
          !strongModelTrim ||
          list.some(
            (m) =>
              m === strongModelTrim ||
              m === `${strongModelTrim}:latest` ||
              m.startsWith(`${strongModelTrim}:`)
          );
        if (exists && strongExists) {
          setStatus({
            ok: true,
            message: `Found ${list.length} ${list.length === 1 ? 'model' : 'models'} at ${draft.baseUrl}. Click a model chip to assign Light or Strong.`,
          });
        } else {
          const missing: string[] = [];
          if (!exists) missing.push(`Light "${currentModel || '(empty)'}"`);
          if (!strongExists) missing.push(`Strong "${strongModelTrim}"`);
          setStatus({
            ok: false,
            message: `Found ${list.length} ${list.length === 1 ? 'model' : 'models'}, but ${missing.join(' and ')} ${missing.length === 1 ? 'is' : 'are'} not installed there. Pick from the detected models below.`,
          });
        }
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
    const cleanedUrl = draft.baseUrl.trim() || 'http://localhost:11434/v1';
    const cleanedModel = draft.model.trim();
    if (!draft.mockMode && !cleanedModel) {
      setStatus({
        ok: false,
        message: 'Enter or select a valid model name before saving.',
      });
      return;
    }
    onSave({
      baseUrl: cleanedUrl,
      model: cleanedModel || 'mock-deterministic-v1',
      apiKey: draft.apiKey,
      mockMode: draft.mockMode,
      processingMode: draft.processingMode === 'hybrid' ? 'hybrid' : 'light',
      strongModel: (draft.strongModel || '').trim(),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3 sm:p-6 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-2xl border border-white/80 bg-white/95 backdrop-blur-2xl shadow-2xl overflow-hidden"
      >
        {/* Pinned Header */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 px-5 py-3.5 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="settings-title"
                className="text-base font-semibold text-slate-900"
              >
                Local LLM Settings
              </h2>
              {activeProfile !== 'strong' && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[10px] font-semibold ${profileDef.badgeClass}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${profileDef.dotClass}`} />
                  {profileDef.label} Archive
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Choose Light (default) or Hybrid two-phase mode, and test your private local model directly on this device.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 sm:px-6 space-y-4">
          {/* Processing Mode selector: Light (Default) vs Hybrid (Two-Phase) */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 space-y-2.5">
            <div>
              <p className="text-sm font-medium text-slate-900">Processing Mode</p>
              <p className="mt-0.5 text-xs text-slate-600">
                Keep <span className="font-medium text-slate-800">Light</span> for straightforward resumes. Switch to <span className="font-medium text-slate-800">Hybrid</span> for messy or nested resumes (one Strong full-resume scan saved on disk, then fast Phase 2 formatting).
              </p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {(['light', 'hybrid'] as ProcessingMode[]).map((mode) => {
                const selected = (draft.processingMode || 'light') === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, processingMode: mode }))
                    }
                    className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      selected
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <p className="text-xs font-semibold">
                      {mode === 'light'
                        ? 'Light Mode (Default)'
                        : 'Hybrid Mode (Two-Phase)'}
                    </p>
                    <p
                      className={`mt-0.5 text-[11px] leading-snug ${
                        selected ? 'text-slate-200' : 'text-slate-500'
                      }`}
                    >
                      {mode === 'light'
                        ? 'Single-phase fast flow on your primary model.'
                        : 'Pass 1 Strong structural map + Pass 2 Light or Strong.'}
                    </p>
                  </button>
                );
              })}
            </div>
            {storageInfo && (
              <p className="text-[11px] text-slate-500">
                Storage:{' '}
                {storageInfo.persistentDisk
                  ? `Saved permanently to local disk (${storageInfo.storageDir}) with browser backup.`
                  : 'Browser IndexedDB fallback active.'}
              </p>
            )}
          </div>

          <div className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3">
            <div>
              <p className="text-sm font-medium text-slate-900">Mock LLM mode</p>
              <p className="mt-0.5 text-xs text-slate-600">
                Use deterministic dummy output to preview every wizard step without calling Ollama.
              </p>
            </div>
            <label className="relative inline-flex cursor-pointer items-center shrink-0 mt-0.5">
              <input
                type="checkbox"
                checked={draft.mockMode}
                onChange={(e) => {
                  setDraft((prev) => ({ ...prev, mockMode: e.target.checked }));
                  setStatus(null);
                }}
                className="sr-only peer"
              />
              <div className="h-5 w-9 rounded-full bg-slate-300 peer-checked:bg-slate-900 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4" />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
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
                Ollama: <span className="font-mono">http://localhost:11434/v1</span>
              </p>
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
                placeholder="Leave blank for Ollama / LM Studio"
                autoComplete="off"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
              />
              <p className="text-[11px] text-slate-500">
                Stored only in this browser&apos;s local DB.
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="llm-model"
                  className="block text-xs font-semibold text-slate-800"
                >
                  {draft.processingMode === 'hybrid'
                    ? 'Light Model (Fast — e.g. 7B–8B)'
                    : 'Model Name'}
                </label>
                {!draft.mockMode && (
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                      isCurrentVerified
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-amber-200 bg-amber-50 text-amber-700'
                    }`}
                  >
                    {isCurrentVerified ? 'Verified' : 'Not tested'}
                  </span>
                )}
              </div>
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
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, model: e.target.value }));
                setStatus(null);
              }}
              disabled={draft.mockMode}
              placeholder="e.g. llama3.2:3b or llama2:13b"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
            />
            {!draft.mockMode && draft.model.trim() && (() => {
              const promptProfile = detectModelPromptProfile(draft.model);
              return (
                <p className="text-[11px] text-slate-600">
                  Auto prompt profile:{' '}
                  <span className="font-semibold text-slate-900">
                    {promptProfile.label}
                  </span>{' '}
                  — {promptProfile.description}
                </p>
              );
            })()}

            <datalist id="local-llm-models">
              {models.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>

            {models.length > 0 && !draft.mockMode && (
              <div className="pt-1 space-y-1.5">
                <p className="text-[11px] text-slate-500">
                  Detected models on this server (click to select):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {models.map((m) => {
                    const selected = draft.model.trim() === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setDraft((prev) => ({ ...prev, model: m }));
                          setStatus(null);
                        }}
                        className={`rounded border px-2 py-1 font-mono text-[11px] transition-colors ${
                          selected
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {draft.processingMode === 'hybrid' && (
            <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="llm-strong-model"
                    className="block text-xs font-semibold text-slate-900"
                  >
                    Strong Model (Deep — Phase 1 &amp; Strong Phase 2)
                  </label>
                  {!draft.mockMode && (draft.strongModel || '').trim() && (
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                        isStrongVerified
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-amber-200 bg-amber-50 text-amber-700'
                      }`}
                    >
                      {isStrongVerified ? 'Verified' : 'Not tested'}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={draft.mockMode || testingStrong}
                  onClick={handleTestStrong}
                  className="inline-flex items-center gap-1 rounded border border-blue-300 bg-white px-2.5 py-1 text-[11px] font-medium text-blue-900 hover:bg-blue-50 disabled:opacity-50 transition-colors"
                >
                  {testingStrong && <Loader2 className="h-3 w-3 animate-spin" />}
                  <span>Test Strong Model</span>
                </button>
              </div>
              <input
                id="llm-strong-model"
                type="text"
                list="local-llm-models"
                value={draft.strongModel || ''}
                onChange={(e) => {
                  setDraft((prev) => ({ ...prev, strongModel: e.target.value }));
                  setStrongStatus(null);
                }}
                disabled={draft.mockMode}
                placeholder="e.g. qwen3:14b or llama3.1:14b (blank = falls back to Light Model above)"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
              />
              {strongStatus && (
                <div
                  className={`flex items-start gap-2 rounded-md border px-2.5 py-1.5 text-[11px] ${
                    strongStatus.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-red-200 bg-red-50 text-red-900'
                  }`}
                >
                  {strongStatus.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 mt-0.5" />
                  ) : (
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-600 mt-0.5" />
                  )}
                  <span className="break-words">{strongStatus.message}</span>
                </div>
              )}
              {models.length > 0 && !draft.mockMode && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {models.map((m) => {
                    const selected = (draft.strongModel || '').trim() === m;
                    return (
                      <button
                        key={`strong-${m}`}
                        type="button"
                        onClick={() => {
                          setDraft((prev) => ({ ...prev, strongModel: m }));
                          setStrongStatus(null);
                        }}
                        className={`rounded border px-2 py-1 font-mono text-[11px] transition-colors ${
                          selected
                            ? 'border-blue-900 bg-blue-900 text-white'
                            : 'border-blue-200 bg-white text-slate-700 hover:bg-blue-50'
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              )}

              {!draft.mockMode &&
                (() => {
                  const lightVal = draft.model.trim() || 'llama3.1';
                  const strongVal = (draft.strongModel || '').trim() || lightVal;
                  const isSame = lightVal.toLowerCase() === strongVal.toLowerCase();
                  return isSame ? (
                    <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-[11.5px] text-amber-950">
                      <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                      <span>
                        <strong>Warning:</strong> Both <strong>Light</strong> and{' '}
                        <strong>Strong</strong> are currently set to{' '}
                        <span className="font-mono font-semibold">{lightVal}</span>.
                        Pick a smaller model in <strong>Light Model</strong> above and a
                        larger model here so Light actually runs faster.
                      </span>
                    </div>
                  ) : (
                    <p className="text-[11px] text-emerald-800">
                      Configured separately — Light:{' '}
                      <span className="font-mono font-semibold">{lightVal}</span> · Strong:{' '}
                      <span className="font-mono font-semibold">{strongVal}</span>
                    </p>
                  );
                })()}

              <p className="text-[11px] text-slate-600">
                Strong runs once end-to-end in Phase 1 to map nested blocks into clean JSON buckets saved permanently on disk.
              </p>
            </div>
          )}

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-900">
                  Legacy Workspaces &amp; Compare (Archive)
                </p>
                <p className="text-[11px] leading-relaxed text-slate-600">
                  New resumes live in one unified workspace using <span className="font-medium text-slate-800">Light</span> or <span className="font-medium text-slate-800">Hybrid</span> mode above. Your older <span className="font-medium text-slate-800">Strong</span>, <span className="font-medium text-slate-800">Medium</span>, and <span className="font-medium text-slate-800">Light</span> workspaces remain safely stored here.
                </p>
              </div>
              {onOpenCompare && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCompare();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 shrink-0 transition-colors"
                >
                  <Columns2 className="h-3.5 w-3.5 text-slate-500" />
                  <span>Compare Saved</span>
                </button>
              )}
            </div>

            <div className="border-t border-slate-200 pt-2.5 flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-slate-500 mr-1">Switch or inspect:</span>
              {PROFILE_ORDER.map((pid) => {
                const def = PROFILE_DEFINITIONS[pid];
                const isCurrent = pid === activeProfile;
                const displayLabel =
                  pid === 'strong' ? 'Primary (Strong)' : `${def.label} Archive`;
                return onSelectWorkspace ? (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => {
                      onSelectWorkspace(pid);
                      onClose();
                    }}
                    className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      isCurrent
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isCurrent ? 'bg-white' : def.dotClass
                      }`}
                    />
                    <span>{displayLabel}</span>
                  </button>
                ) : (
                  <a
                    key={pid}
                    href={buildProfileUrl(pid)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${def.dotClass}`} />
                    <span>{displayLabel}</span>
                    <ExternalLink className="h-3 w-3 opacity-60" />
                  </a>
                );
              })}
            </div>
          </div>
        </div>

        {/* Pinned Footer (status + actions always visible) */}
        <div className="shrink-0 border-t border-slate-200 bg-white px-5 py-3.5 sm:px-6 space-y-3">
          {status && (
            <div
              className={`flex items-start gap-2 rounded-md border px-3 py-2 text-xs ${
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
              <span className="break-words">{status.message}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors"
            >
              {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                {draft.processingMode === 'hybrid'
                  ? 'Test Light Model'
                  : 'Test Selected Model'}
              </span>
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
                Save &amp; Use
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
