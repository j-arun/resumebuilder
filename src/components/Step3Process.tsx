import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Loader2,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  SECTION_META,
  SECTION_ORDER,
  type LLMSettings,
  type RawSectionBlock,
  type SectionKey,
  type SectionProcessState,
} from '@/src/types/resume';
import { combineBlocksForSection } from '@/src/lib/parser';

interface Step3ProcessProps {
  blocks: RawSectionBlock[];
  settings: LLMSettings;
  statuses: Record<SectionKey, SectionProcessState>;
  isProcessing: boolean;
  onRunAll: () => void;
  onRunFailed: () => void;
  onRunSection: (key: SectionKey) => void;
  onOpenSettings: () => void;
  onBack: () => void;
  onContinue: () => void;
}

export function Step3Process({
  blocks,
  settings,
  statuses,
  isProcessing,
  onRunAll,
  onRunFailed,
  onRunSection,
  onOpenSettings,
  onBack,
  onContinue,
}: Step3ProcessProps) {
  const [expandedJson, setExpandedJson] = useState<SectionKey | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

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
    <div className="mx-auto max-w-5xl px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Process sections with local LLM
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Each of the 8 sections runs as its own JSON-validated call (with 1 automatic retry on invalid JSON) using{' '}
            <span className="font-mono text-slate-800">
              {settings.mockMode ? 'Mock LLM mode' : `${settings.baseUrl} (${settings.model})`}
            </span>
            .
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
      <div className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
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
                <span>Errors:</span>{' '}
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

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenSettings}
              disabled={isProcessing}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Endpoint Settings
            </button>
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
              <span>{doneCount > 0 ? 'Re-run All Sections' : 'Start Processing'}</span>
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
          const isOpen = expandedJson === key;
          const elapsedMs = getSectionDurationMs(state);

          return (
            <div key={key}>
              <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 hover:bg-slate-50/50 transition-colors">
                <div className="flex items-center gap-3 min-w-[220px] flex-1">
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
                    <p className="text-xs text-slate-500 tabular-nums">
                      {charCount === 0
                        ? 'Empty source section'
                        : `${charCount.toLocaleString()} chars`}
                      {' · '}
                      {state.status === 'idle' && 'Waiting'}
                      {state.status === 'running' && `Running call (attempt ${state.attempts})`}
                      {state.status === 'retrying' && `Retrying invalid JSON (attempt ${state.attempts})`}
                      {state.status === 'done' &&
                        `Validated (${state.attempts} ${state.attempts === 1 ? 'attempt' : 'attempts'})`}
                      {state.status === 'error' && `Failed (${state.attempts} attempts)`}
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
                  {state.rawResponse && (
                    <button
                      type="button"
                      onClick={() => setExpandedJson(isOpen ? null : key)}
                      className="inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                    >
                      {isOpen ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                      <span>JSON</span>
                    </button>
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

              {isOpen && state.rawResponse && (
                <div className="border-t border-slate-100 bg-slate-50 px-5 py-3">
                  <pre className="max-h-64 overflow-auto font-mono text-[11px] leading-relaxed text-slate-800 whitespace-pre-wrap">
                    {state.rawResponse}
                  </pre>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
