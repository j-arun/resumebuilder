import { useState } from 'react';
import {
  AlertCircle,
  Check,
  GitCompareArrows,
  Loader2,
  Play,
  Settings2,
  X,
} from 'lucide-react';
import {
  SECTION_META,
  engineProfileToSettings,
  getEngineProfiles,
  type LLMEngineProfile,
  type LLMSettings,
  type RawSectionBlock,
  type ResumeData,
  type SectionKey,
} from '@/src/types/resume';
import { combineBlocksForSection } from '@/src/lib/parser';
import { scanTextForProjects } from '@/src/lib/projectParser';
import { processSectionWithLLM } from '@/src/lib/llm';

const COMPARABLE_SECTIONS: SectionKey[] = [
  'summary',
  'skills',
  'experience',
  'projects',
  'education',
  'certifications',
];

interface RunResult {
  status: 'idle' | 'running' | 'done' | 'error';
  data: Partial<ResumeData>;
  durations: Partial<Record<SectionKey, number>>;
  errors: Partial<Record<SectionKey, string>>;
  totalMs: number;
}

function emptyRunResult(): RunResult {
  return {
    status: 'idle',
    data: {},
    durations: {},
    errors: {},
    totalMs: 0,
  };
}

interface EngineCompareModalProps {
  open: boolean;
  settings: LLMSettings;
  blocks: RawSectionBlock[];
  extractedText: string;
  onClose: () => void;
  onOpenSettings: () => void;
  onApplySections: (updates: Partial<ResumeData>) => void;
}

function renderReadableSection(
  key: SectionKey,
  data: Partial<ResumeData>
) {
  if (key === 'summary') {
    const text = data.summary?.text;
    return text ? (
      <p className="text-xs leading-relaxed text-slate-800 whitespace-pre-wrap">
        {text}
      </p>
    ) : (
      <p className="text-xs italic text-slate-400">Empty summary returned.</p>
    );
  }

  if (key === 'skills') {
    const groups = data.skills?.groups ?? [];
    if (groups.length === 0) {
      return <p className="text-xs italic text-slate-400">No skills extracted.</p>;
    }
    return (
      <div className="space-y-2">
        {groups.map((g, i) => (
          <div key={i} className="text-xs">
            <span className="font-semibold text-slate-900">{g.category}: </span>
            <span className="text-slate-700">{g.items.join(', ')}</span>
          </div>
        ))}
      </div>
    );
  }

  if (key === 'experience') {
    const items = data.experience?.items ?? [];
    if (items.length === 0) {
      return <p className="text-xs italic text-slate-400">No experience entries extracted.</p>;
    }
    return (
      <div className="space-y-3">
        {items.map((exp, i) => (
          <div key={i} className="space-y-1">
            <p className="text-xs font-semibold text-slate-900">
              {exp.role || 'Role'}
              {exp.company ? ` · ${exp.company}` : ''}
            </p>
            {(exp.dates || exp.location) && (
              <p className="text-[11px] text-slate-500">
                {[exp.dates, exp.location].filter(Boolean).join(' · ')}
              </p>
            )}
            {exp.bullets.length > 0 && (
              <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-700">
                {exp.bullets.map((b, bi) => (
                  <li key={bi}>{b}</li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    );
  }

  if (key === 'projects') {
    const items = data.projects?.items ?? [];
    if (items.length === 0) {
      return <p className="text-xs italic text-slate-400">No projects extracted.</p>;
    }
    return (
      <div className="space-y-3">
        {items.map((p, i) => (
          <div key={i} className="space-y-1 rounded-md border border-slate-200/80 bg-white/70 p-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-xs font-semibold text-slate-900">
                {p.name || `Project ${i + 1}`}
              </p>
              {p.domain && (
                <span className="text-[10.5px] text-slate-500">{p.domain}</span>
              )}
            </div>
            {p.role && <p className="text-[11px] text-slate-600">{p.role}</p>}
            {p.techStack.length > 0 && (
              <p className="text-[10.5px] text-blue-800">{p.techStack.join(' · ')}</p>
            )}
            {p.responsibilities.length > 0 && (
              <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-700">
                {p.responsibilities.map((r, ri) => (
                  <li key={ri}>{r}</li>
                ))}
              </ul>
            )}
            {p.outcomes.length > 0 && (
              <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-emerald-800">
                {p.outcomes.map((o, oi) => (
                  <li key={oi}>{o}</li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    );
  }

  if (key === 'education') {
    const items = data.education?.items ?? [];
    if (items.length === 0) {
      return <p className="text-xs italic text-slate-400">No education entries extracted.</p>;
    }
    return (
      <div className="space-y-2">
        {items.map((ed, i) => (
          <div key={i} className="text-xs">
            <p className="font-semibold text-slate-900">{ed.degree || 'Degree'}</p>
            <p className="text-[11px] text-slate-600">
              {[ed.institution, ed.dates].filter(Boolean).join(' · ')}
            </p>
          </div>
        ))}
      </div>
    );
  }

  if (key === 'certifications') {
    const items = data.certifications?.items ?? [];
    if (items.length === 0) {
      return <p className="text-xs italic text-slate-400">No certifications extracted.</p>;
    }
    return (
      <ul className="space-y-1 text-xs text-slate-800">
        {items.map((c, i) => (
          <li key={i}>
            <span className="font-medium">{c.name || 'Certification'}</span>
            {c.issuer ? ` — ${c.issuer}` : ''}
            {c.date ? ` (${c.date})` : ''}
          </li>
        ))}
      </ul>
    );
  }

  return null;
}

export function EngineCompareModal({
  open,
  settings,
  blocks,
  extractedText,
  onClose,
  onOpenSettings,
  onApplySections,
}: EngineCompareModalProps) {
  const engines = getEngineProfiles(settings);
  const [engineAId, setEngineAId] = useState<string>(engines[0]?.id ?? '');
  const [engineBId, setEngineBId] = useState<string>(
    engines[1]?.id ?? engines[0]?.id ?? ''
  );
  const [scope, setScope] = useState<SectionKey | 'all'>('projects');
  const [resultA, setResultA] = useState<RunResult>(emptyRunResult);
  const [resultB, setResultB] = useState<RunResult>(emptyRunResult);
  const [appliedBadge, setAppliedBadge] = useState<string | null>(null);

  if (!open) return null;

  const engineA: LLMEngineProfile | undefined =
    engines.find((e) => e.id === engineAId) ?? engines[0];
  const engineB: LLMEngineProfile | undefined =
    engines.find((e) => e.id === engineBId) ?? engines[1] ?? engines[0];

  const isRunning = resultA.status === 'running' || resultB.status === 'running';
  const targetSections: SectionKey[] =
    scope === 'all' ? ['summary', 'skills', 'experience', 'projects'] : [scope];

  const getSectionSourceText = (key: SectionKey): string => {
    let text = combineBlocksForSection(blocks, key);
    if (key === 'projects' && !text.trim()) {
      const fromBlocks = blocks
        .map((b) => `${b.heading ? b.heading + '\n' : ''}${b.text}`)
        .join('\n\n')
        .trim();
      const scanned = scanTextForProjects(
        [extractedText, fromBlocks].filter(Boolean).join('\n\n')
      );
      if (scanned.rawSnippet) text = scanned.rawSnippet;
    }
    return text;
  };

  const runForEngine = async (
    profile: LLMEngineProfile,
    setter: React.Dispatch<React.SetStateAction<RunResult>>
  ) => {
    setter({ status: 'running', data: {}, durations: {}, errors: {}, totalMs: 0 });
    const startAll = performance.now();
    const collected: Partial<ResumeData> = {};
    const durations: Partial<Record<SectionKey, number>> = {};
    const errors: Partial<Record<SectionKey, string>> = {};
    const engineSettings = engineProfileToSettings(profile);

    for (const key of targetSections) {
      const t0 = performance.now();
      try {
        const text = getSectionSourceText(key);
        const outcome = await processSectionWithLLM(key, text, engineSettings);
        (collected as Record<string, unknown>)[key] = outcome.data;
        durations[key] = Math.max(0, Math.round(performance.now() - t0));
      } catch (err) {
        errors[key] = err instanceof Error ? err.message : String(err);
        durations[key] = Math.max(0, Math.round(performance.now() - t0));
      }
      setter({
        status: 'running',
        data: { ...collected },
        durations: { ...durations },
        errors: { ...errors },
        totalMs: Math.max(0, Math.round(performance.now() - startAll)),
      });
    }

    const hasAnySuccess = Object.keys(collected).length > 0;
    setter({
      status: hasAnySuccess ? 'done' : 'error',
      data: collected,
      durations,
      errors,
      totalMs: Math.max(0, Math.round(performance.now() - startAll)),
    });
  };

  const handleRunComparison = async () => {
    if (!engineA || !engineB) return;
    setAppliedBadge(null);
    await Promise.all([
      runForEngine(engineA, setResultA),
      runForEngine(engineB, setResultB),
    ]);
  };

  const handleUseResult = (label: string, res: RunResult, onlyKey?: SectionKey) => {
    if (onlyKey) {
      const val = res.data[onlyKey];
      if (!val) return;
      onApplySections({ [onlyKey]: val } as Partial<ResumeData>);
      setAppliedBadge(`Applied ${SECTION_META[onlyKey].label} from ${label}.`);
      return;
    }
    if (Object.keys(res.data).length === 0) return;
    onApplySections(res.data);
    setAppliedBadge(`Applied results from ${label} to your active resume.`);
  };

  const renderColumn = (
    sideLabel: string,
    profile: LLMEngineProfile | undefined,
    result: RunResult
  ) => (
    <div className="flex flex-col rounded-xl border border-slate-200/90 bg-slate-50/60 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white/80 px-4 py-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-900 truncate">
            {sideLabel}: {profile?.label || 'Unconfigured'}
          </p>
          <p className="text-[11px] font-mono text-slate-500 truncate">
            {profile?.mockMode ? 'Mock Mode' : `${profile?.model || '—'}`}
            {result.totalMs > 0 ? ` · ${(result.totalMs / 1000).toFixed(1)}s` : ''}
          </p>
        </div>
        {Object.keys(result.data).length > 0 && (
          <button
            type="button"
            onClick={() => handleUseResult(profile?.label || sideLabel, result)}
            className="rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800 shrink-0"
          >
            Use All
          </button>
        )}
      </div>

      <div className="flex-1 space-y-4 p-4 overflow-y-auto max-h-[420px]">
        {result.status === 'idle' && (
          <p className="py-8 text-center text-xs text-slate-500">
            Click <strong>Run Comparison</strong> to generate from this engine.
          </p>
        )}

        {result.status === 'running' && Object.keys(result.data).length === 0 && (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span className="text-xs">Running {profile?.model}...</span>
          </div>
        )}

        {result.status !== 'idle' &&
          targetSections.map((key) => {
            const err = result.errors[key];
            const hasData = Boolean(result.data[key]);
            const dur = result.durations[key];
            return (
              <div key={key} className="space-y-2 border-b border-slate-200/70 pb-3 last:border-b-0 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                      {SECTION_META[key].label}
                    </span>
                    {typeof dur === 'number' && (
                      <span className="font-mono text-[10.5px] text-slate-400 tabular-nums">
                        {(dur / 1000).toFixed(1)}s
                      </span>
                    )}
                  </div>
                  {hasData && targetSections.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        handleUseResult(profile?.label || sideLabel, result, key)
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[10.5px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Use This
                    </button>
                  )}
                </div>

                {err ? (
                  <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] text-red-900">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-red-600" />
                    <span>{err}</span>
                  </div>
                ) : hasData ? (
                  renderReadableSection(key, result.data)
                ) : result.status === 'running' ? (
                  <p className="text-xs text-slate-400">Waiting...</p>
                ) : null}
              </div>
            );
          })}
      </div>
    </div>
  );

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Compare private LLM engines"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/80 bg-white/92 backdrop-blur-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <GitCompareArrows className="h-5 w-5 text-slate-800 shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Compare Two Private LLM Engines
              </h2>
              <p className="text-xs text-slate-500">
                Run two local or private engines against the exact same resume and pick the best result.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Settings2 className="h-3.5 w-3.5" />
              <span>Manage Engines</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close comparison"
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="border-b border-slate-200/80 bg-slate-50/70 px-6 py-3.5">
          {engines.length < 2 && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
              <span>
                You currently have only <strong>1</strong> private engine configured. Add a second engine (for example another Ollama model like <span className="font-mono">qwen2.5</span> or LM Studio) to compare side by side.
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="rounded-md bg-amber-900 px-3 py-1 text-[11px] font-medium text-white hover:bg-amber-800 shrink-0"
              >
                Add Second Engine
              </button>
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-[1fr_1fr_180px_auto] items-end">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Left Engine (A)
              </label>
              <select
                value={engineA?.id ?? ''}
                onChange={(e) => setEngineAId(e.target.value)}
                disabled={isRunning}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-slate-900 focus:outline-none"
              >
                {engines.map((eng) => (
                  <option key={eng.id} value={eng.id}>
                    {eng.label} ({eng.mockMode ? 'Mock' : eng.model})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Right Engine (B)
              </label>
              <select
                value={engineB?.id ?? ''}
                onChange={(e) => setEngineBId(e.target.value)}
                disabled={isRunning}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-slate-900 focus:outline-none"
              >
                {engines.map((eng) => (
                  <option key={eng.id} value={eng.id}>
                    {eng.label} ({eng.mockMode ? 'Mock' : eng.model})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Section to Compare
              </label>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as SectionKey | 'all')}
                disabled={isRunning}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-slate-900 focus:outline-none"
              >
                <option value="all">Key Sections (4)</option>
                {COMPARABLE_SECTIONS.map((k) => (
                  <option key={k} value={k}>
                    {SECTION_META[k].label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleRunComparison}
              disabled={isRunning || !engineA || !engineB}
              className="inline-flex items-center justify-center gap-1.5 rounded-md bg-slate-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 h-[34px]"
            >
              {isRunning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              <span>Run Comparison</span>
            </button>
          </div>

          {appliedBadge && (
            <div className="mt-3 flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-900">
              <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              <span>{appliedBadge}</span>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid gap-4 md:grid-cols-2">
            {renderColumn('A', engineA, resultA)}
            {renderColumn('B', engineB, resultB)}
          </div>
        </div>
      </div>
    </div>
  );
}
