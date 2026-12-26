import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  GitCompareArrows,
  Loader2,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  SECTION_META,
  SECTION_ORDER,
  getEngineProfiles,
  type LLMSettings,
  type RawSectionBlock,
  type SectionKey,
  type SectionProcessState,
} from '@/src/types/resume';
import { combineBlocksForSection } from '@/src/lib/parser';

interface Step3ProcessProps {
  blocks: RawSectionBlock[];
  statuses: Record<SectionKey, SectionProcessState>;
  isProcessing: boolean;
  settings?: LLMSettings;
  onSelectEngine?: (engineId: string) => void;
  onOpenCompare?: () => void;
  onRunAll: () => void;
  onRunFailed: () => void;
  onRunSection: (key: SectionKey) => void;
  onBack: () => void;
  onContinue: () => void;
}

export function Step3Process({
  blocks,
  statuses,
  isProcessing,
  settings,
  onSelectEngine,
  onOpenCompare,
  onRunAll,
  onRunFailed,
  onRunSection,
  onBack,
  onContinue,
}: Step3ProcessProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const engines = settings ? getEngineProfiles(settings) : [];
  const activeEngineId =
    settings?.activeEngineId && engines.some((e) => e.id === settings.activeEngineId)
      ? settings.activeEngineId
      : engines[0]?.id ?? '';

  const hasActiveSection = SECTION_ORDER.some(
    (k) => statuses[k].status === 'running' || statuses[k].status === 'retrying'
  );

  useEffect(() => {
    if (!hasActiveSection) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [hasActiveSection]);

  const formatSeconds = (ms: number): string => {
    const secs = Math.max(0, ms) / 1000;
    return `${secs.toFixed(1)}s`;
  };

  const getSectionDurationMs = (state: SectionProcessState): number | null => {
    if (
      (state.status === 'running' || state.status === 'retrying') &&
      state.startedAt
    ) {
      return Math.max(0, nowMs - state.startedAt);
    }
    if (typeof state.durationMs === 'number') {
      return state.durationMs;
    }
    return null;
  };

  const totalElapsedMs = SECTION_ORDER.reduce((sum, key) => {
    const d = getSectionDurationMs(statuses[key]);
    return d !== null ? sum + d : sum;
  }, 0);

  const doneCount = SECTION_ORDER.filter(
    (k) => statuses[k].status === 'done'
  ).length;
  const errorCount = SECTION_ORDER.filter(
    (k) => statuses[k].status === 'error'
  ).length;
  const progressPct = Math.round((doneCount / SECTION_ORDER.length) * 100);

  return (
    <div className="mx-auto max-w-4xl px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Process sections
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Prepare each section of your resume. Elapsed time is shown for every section.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onBack}
            disabled={isProcessing}
            className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Back
          </button>
          <button
            type="button"
            onClick={onContinue}
            disabled={isProcessing || doneCount === 0}
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
          >
            <span>Review &amp; Fill Gaps</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Progress panel */}
      <div className="mt-6 rounded-2xl border p-5 glass-panel">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-6 text-sm">
            <div>
              <span className="text-slate-500">Completed:</span>{' '}
              <span className="font-semibold text-slate-900 tabular-nums">
                {doneCount} / {SECTION_ORDER.length}
              </span>
            </div>
            {errorCount > 0 && (
              <div className="text-red-700">
                <span>Needs retry:</span>{' '}
                <span className="font-semibold tabular-nums">{errorCount}</span>
              </div>
            )}
            <div className="text-slate-500 tabular-nums">{progressPct}%</div>
            {totalElapsedMs > 0 && (
              <div>
                <span className="text-slate-500">Total time:</span>{' '}
                <span className="font-mono font-medium text-slate-900 tabular-nums">
                  {formatSeconds(totalElapsedMs)}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {engines.length > 0 && onSelectEngine && (
              <select
                aria-label="Active private LLM engine"
                value={activeEngineId}
                disabled={isProcessing}
                onChange={(e) => onSelectEngine(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none disabled:opacity-50"
              >
                {engines.map((eng) => (
                  <option key={eng.id} value={eng.id}>
                    {eng.label} ({eng.mockMode ? 'Mock' : eng.model})
                  </option>
                ))}
              </select>
            )}
            {onOpenCompare && (
              <button
                type="button"
                onClick={onOpenCompare}
                disabled={isProcessing}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                <GitCompareArrows className="h-3.5 w-3.5 text-slate-600" />
                <span>Compare Engines</span>
              </button>
            )}
            {errorCount > 0 && (
              <button
                type="button"
                onClick={onRunFailed}
                disabled={isProcessing}
                className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Retry Failed</span>
              </button>
            )}
            <button
              type="button"
              onClick={onRunAll}
              disabled={isProcessing}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {isProcessing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              <span>{doneCount > 0 ? 'Re-run All' : 'Start Processing'}</span>
            </button>
          </div>
        </div>

        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full bg-slate-900 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Per-section queue table */}
      <div className="mt-5 overflow-hidden rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
        {SECTION_ORDER.map((key) => {
          const state = statuses[key];
          const sourceText = combineBlocksForSection(blocks, key);
          const charCount = sourceText.length;
          const elapsedMs = getSectionDurationMs(state);

          return (
            <div key={key}>
              <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 hover:bg-slate-50/50 transition-colors">
                <div className="flex items-center gap-3 min-w-[200px] flex-1">
                  {state.status === 'done' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : state.status === 'error' ? (
                    <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                  ) : state.status === 'running' || state.status === 'retrying' ? (
                    <Loader2 className="h-4 w-4 animate-spin text-blue-700 shrink-0" />
                  ) : (
                    <span className="h-4 w-4 rounded-full border border-slate-300 shrink-0" />
                  )}

                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">
                      {SECTION_META[key].label}
                    </p>
                    <p className="text-xs text-slate-500">
                      {charCount === 0 ? 'No content in this section' : null}
                      {charCount === 0 ? ' · ' : ''}
                      {state.status === 'idle' && 'Ready'}
                      {state.status === 'running' && 'Preparing...'}
                      {state.status === 'retrying' && 'Retrying...'}
                      {state.status === 'done' && 'Done'}
                      {state.status === 'error' && 'Could not complete'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {elapsedMs !== null && (
                    <span
                      className={`font-mono text-xs tabular-nums min-w-[52px] text-right ${
                        state.status === 'running' || state.status === 'retrying'
                          ? 'text-blue-700 font-medium'
                          : state.status === 'error'
                            ? 'text-red-700'
                            : 'text-slate-600'
                      }`}
                    >
                      {formatSeconds(elapsedMs)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onRunSection(key)}
                    disabled={isProcessing}
                    className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    {state.status === 'idle' ? 'Run' : 'Re-run'}
                  </button>
                </div>
              </div>

              {state.error && (
                <div className="border-t border-red-100 bg-red-50 px-5 py-2.5 text-xs text-red-900">
                  {state.error}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
