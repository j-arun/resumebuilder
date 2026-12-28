import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Info,
  Loader2,
  Lock,
  Play,
  RotateCcw,
  Scale,
  ScanSearch,
  Square,
} from 'lucide-react';
import {
  SECTION_META,
  SECTION_ORDER,
  createInitialSectionStatuses,
  type HybridResumeMap,
  type ModelTier,
  type ProcessingMode,
  type RawSectionBlock,
  type ResumeData,
  type SectionKey,
  type SectionProcessState,
  type SectionVariantsMap,
} from '@/src/types/resume';
import { combineBlocksForSection } from '@/src/lib/parser';
import type { HybridScanProgress, HybridScanStage } from '@/src/lib/hybrid';
import {
  InspectProcessingModal,
  type InspectProcessingTarget,
} from '@/src/components/InspectProcessingModal';
import { computeResumeModeMetrics, formatDurationCompact } from '@/src/lib/modeMetrics';
import { ResumeModeComparisonModal } from '@/src/components/ResumeModeComparisonModal';

interface Step3ProcessProps {
  blocks: RawSectionBlock[];
  resumeData?: ResumeData;
  statuses: Record<SectionKey, SectionProcessState>;
  isProcessing: boolean;
  activeModelLabel?: string;
  processingMode: ProcessingMode;
  lightModelName: string;
  strongModelName: string;
  hybridMap: HybridResumeMap | null;
  isScanningHybrid: boolean;
  hybridScanStartedAt?: number | null;
  hybridScanProgress?: HybridScanProgress | null;
  hybridScanError?: string | null;
  phase2Tier: ModelTier;
  keepStrongForExpProj: boolean;
  sectionVariants: SectionVariantsMap;
  onChangePhase2Tier: (tier: ModelTier) => void;
  onChangeKeepStrongForExpProj: (value: boolean) => void;
  onRunHybridScan: () => void;
  onCancelHybridScan: () => void;
  onCompareSectionVariants: (key: SectionKey) => void;
  onApplySectionVariant?: (key: SectionKey, tier: ModelTier) => void;
  onRunAll: () => void;
  onRunFailed: () => void;
  onRunSection: (key: SectionKey) => void;
  onCancelSection?: (key: SectionKey) => void;
  onCancelAll?: () => void;
  onOpenSettings?: () => void;
  onBack: () => void;
  onContinue: () => void;
}

export function Step3Process({
  blocks,
  resumeData,
  statuses,
  isProcessing,
  activeModelLabel,
  processingMode,
  lightModelName,
  strongModelName,
  hybridMap,
  isScanningHybrid,
  hybridScanStartedAt,
  hybridScanProgress,
  hybridScanError,
  phase2Tier,
  keepStrongForExpProj,
  sectionVariants,
  onChangePhase2Tier,
  onChangeKeepStrongForExpProj,
  onRunHybridScan,
  onCancelHybridScan,
  onCompareSectionVariants,
  onApplySectionVariant,
  onRunAll,
  onRunFailed,
  onRunSection,
  onCancelSection,
  onCancelAll,
  onOpenSettings,
  onBack,
  onContinue,
}: Step3ProcessProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [inspectTarget, setInspectTarget] = useState<InspectProcessingTarget | null>(null);
  const [metricsOpen, setMetricsOpen] = useState(false);

  const modeMetrics = useMemo(
    () => computeResumeModeMetrics(hybridMap, sectionVariants),
    [hybridMap, sectionVariants]
  );

  const isHybrid = processingMode === 'hybrid';
  const busy = isProcessing || isScanningHybrid;

  const processSections = SECTION_ORDER.filter((k) => k !== 'other');
  const fallbackStatus = createInitialSectionStatuses();
  const hasActiveSection = processSections.some((k) => {
    const st = statuses[k] ?? fallbackStatus[k];
    return st.status === 'running' || st.status === 'retrying';
  });

  const hasActiveTimer = hasActiveSection || isScanningHybrid;

  useEffect(() => {
    if (!hasActiveTimer) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [hasActiveTimer]);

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

  const phase1ElapsedMs: number | null = isScanningHybrid && hybridScanStartedAt
    ? Math.max(0, nowMs - hybridScanStartedAt)
    : typeof hybridMap?.durationMs === 'number'
      ? hybridMap.durationMs
      : null;

  const totalElapsedMs = processSections.reduce((sum, key) => {
    const d = getSectionDurationMs(statuses[key] ?? fallbackStatus[key]);
    return d !== null ? sum + d : sum;
  }, 0);

  const combinedHybridMs =
    (phase1ElapsedMs ?? 0) + totalElapsedMs;

  const doneCount = processSections.filter(
    (k) => (statuses[k] ?? fallbackStatus[k]).status === 'done'
  ).length;
  const errorCount = processSections.filter(
    (k) => (statuses[k] ?? fallbackStatus[k]).status === 'error'
  ).length;
  const progressPct = Math.round((doneCount / processSections.length) * 100);

  const stageOrder: { id: HybridScanStage; label: string }[] = [
    { id: 'preparing', label: '1. Number lines' },
    { id: 'reading', label: '2. Read resume' },
    { id: 'streaming', label: '3. Receive map' },
    { id: 'validating', label: '4. Validate & save' },
  ];

  const activeStageIndex = isScanningHybrid
    ? stageOrder.findIndex((s) => s.id === (hybridScanProgress?.stage ?? 'preparing'))
    : hybridMap
      ? stageOrder.length
      : -1;

  const phase1StatusText = isScanningHybrid
    ? (() => {
        const st = hybridScanProgress?.stage;
        if (st === 'preparing') return 'Numbering resume lines…';
        if (st === 'reading') {
          return `Waiting for model response (${hybridScanProgress?.lineCount || 0} lines)…`;
        }
        if (st === 'streaming') {
          return `Receiving map output live (${hybridScanProgress?.charsReceived ?? 0} chars)…`;
        }
        if (st === 'validating') {
          return `Validating JSON map & slicing buckets (${hybridScanProgress?.charsReceived ?? 0} chars)…`;
        }
        return 'Scanning resume…';
      })()
    : hybridMap
      ? `Complete · ${hybridMap.lineCount} lines mapped & saved on disk`
      : 'Ready to scan full resume';

  const signalChips: string[] = [];
  if (hybridMap?.nestedSignals.projectsInExperience) {
    signalChips.push('Nested projects in Experience');
  }
  if (hybridMap?.nestedSignals.awardsInBullets) {
    signalChips.push('Awards buried in bullets');
  }
  if (hybridMap?.nestedSignals.mixedCertsAwards) {
    signalChips.push('Mixed certs & awards');
  }
  if (hybridMap?.nestedSignals.scatteredSkills) {
    signalChips.push('Scattered skills');
  }
  if (hybridMap?.nestedSignals.complexLayout) {
    signalChips.push('Complex layout');
  }

  return (
    <div className="mx-auto max-w-4xl px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {isHybrid ? 'Hybrid processing' : 'Process sections'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Processed results stay saved on disk — editing, switching templates, or exporting again is instant and does not re-run the model.
          </p>
          {activeModelLabel && (
            <p className="mt-1.5 text-xs text-slate-500">
              Active engine:{' '}
              <span className="font-mono font-semibold text-slate-800">
                {activeModelLabel}
              </span>
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onBack}
            disabled={busy}
            className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Back
          </button>
          <button
            type="button"
            onClick={onContinue}
            disabled={busy || doneCount === 0}
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
          >
            <span>Review &amp; Fill Gaps</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Hybrid Phase 1: One-Time Full-Resume Structural Scan */}
      {isHybrid && (
        <div className="mt-6 rounded-2xl border border-blue-200 bg-blue-50/40 p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <ScanSearch className="h-4 w-4 text-blue-800 shrink-0" />
                <h2 className="text-sm font-semibold text-slate-900">
                  Phase 1 — End-to-End Structural Scan
                </h2>
                {hybridMap && (
                  <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                    <Lock className="h-3 w-3" />
                    <span>Complete &amp; Locked</span>
                  </span>
                )}
              </div>
              <p className="text-xs leading-relaxed text-slate-600">
                {hybridMap ? (
                  <>
                    Phase 1 is done for this resume and locked on disk. This saved content will be used for Phase 2 — run <span className="font-medium text-slate-800">Light</span> or <span className="font-medium text-slate-800">Strong</span> as many times as you like to render and compare.
                  </>
                ) : (
                  <>
                    Reads the entire resume once with{' '}
                    <span className="font-mono font-medium text-slate-800">
                      {strongModelName || lightModelName}
                    </span>{' '}
                    to map nested projects, awards, certifications, and scattered skills into clean verbatim buckets.
                  </>
                )}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isScanningHybrid ? (
                <button
                  type="button"
                  onClick={onCancelHybridScan}
                  className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-800 hover:bg-red-100"
                >
                  <Square className="h-3 w-3 fill-current" />
                  <span>Cancel Scan</span>
                </button>
              ) : hybridMap ? (
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800">
                    <Lock className="h-3.5 w-3.5" />
                    <span>Phase 1 Locked</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setInspectTarget({ kind: 'phase1' })}
                    title="View Phase 1 mapped buckets and raw JSON"
                    aria-label="View Phase 1 saved output"
                    className="inline-flex items-center justify-center rounded-md border border-blue-200 bg-white p-1.5 text-blue-700 hover:bg-blue-50 hover:text-blue-900 transition-colors"
                  >
                    <Info className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onRunHybridScan}
                  disabled={isProcessing}
                  className="inline-flex items-center gap-1.5 rounded-md bg-blue-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  <ScanSearch className="h-3.5 w-3.5" />
                  <span>Run Phase 1 Scan</span>
                </button>
              )}
            </div>
          </div>

          {/* Phase 1 Real Stage Tracker + Honest Progress Bar & Live Output Counter */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {stageOrder.map((step, idx) => {
                const isDoneStep = activeStageIndex > idx;
                const isActiveStep = isScanningHybrid && activeStageIndex === idx;
                return (
                  <div
                    key={step.id}
                    className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                      isDoneStep
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : isActiveStep
                          ? 'border-blue-300 bg-white text-blue-900 shadow-sm'
                          : 'border-blue-100 bg-white/50 text-slate-400'
                    }`}
                  >
                    {isDoneStep ? (
                      <CheckCircle2 className="h-3 w-3 text-emerald-600 shrink-0" />
                    ) : isActiveStep ? (
                      <Loader2 className="h-3 w-3 animate-spin text-blue-800 shrink-0" />
                    ) : (
                      <span className="h-2.5 w-2.5 rounded-full border border-slate-300 shrink-0" />
                    )}
                    <span className="truncate">{step.label}</span>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span
                className={
                  isScanningHybrid
                    ? 'font-medium text-blue-900'
                    : hybridMap
                      ? 'font-medium text-emerald-800'
                      : 'text-slate-600'
                }
              >
                {phase1StatusText}
              </span>
              <div className="flex items-center gap-3 font-mono text-xs tabular-nums shrink-0">
                {isScanningHybrid ? (
                  <span className="font-semibold text-blue-900">
                    {hybridScanProgress?.charsReceived
                      ? `${hybridScanProgress.charsReceived} chars`
                      : 'Live'}
                  </span>
                ) : hybridMap ? (
                  <span className="font-semibold text-emerald-700">100%</span>
                ) : (
                  <span className="text-slate-400">0%</span>
                )}
                <span className="text-slate-600 min-w-[44px] text-right">
                  {phase1ElapsedMs !== null ? formatSeconds(phase1ElapsedMs) : '0.0s'}
                </span>
              </div>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-blue-100">
              {isScanningHybrid ? (
                <div className="h-full w-full bg-gradient-to-r from-blue-200 via-blue-800 to-blue-200 animate-pulse" />
              ) : (
                <div
                  className={`h-full transition-all duration-300 ${
                    hybridMap ? 'bg-emerald-600 w-full' : 'bg-blue-900 w-0'
                  }`}
                />
              )}
            </div>
          </div>

          {hybridScanError && (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
              <span>{hybridScanError}</span>
            </div>
          )}

          {hybridMap && (
            <div className="rounded-xl border border-blue-200/80 bg-white p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-900">
                  Recommendation for Phase 2:{' '}
                  <span
                    className={
                      hybridMap.recommendedPhase2 === 'strong'
                        ? 'text-blue-800'
                        : 'text-emerald-700'
                    }
                  >
                    {hybridMap.recommendedPhase2 === 'strong'
                      ? 'Strong (Deep)'
                      : hybridMap.recommendedExpProjStrong
                        ? 'Light + Strong on Experience & Projects'
                        : 'Light (Fast)'}
                  </span>
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  {hybridMap.lineCount} lines mapped · {(hybridMap.durationMs / 1000).toFixed(1)}s
                </span>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                {hybridMap.recommendationReason}
              </p>

              {signalChips.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {signalChips.map((chip) => (
                    <span
                      key={chip}
                      className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900"
                    >
                      {chip}
                    </span>
                  ))}
                </div>
              )}

              {hybridMap.notes.length > 0 && (
                <ul className="space-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-600 list-disc pl-4">
                  {hybridMap.notes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {/* Progress panel (+ Phase 2 switch in Hybrid mode) */}
      <div className="mt-6 rounded-2xl border p-5 glass-panel space-y-4">
        {isHybrid && (
          <div className="space-y-3 border-b border-slate-200 pb-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-900">
                  Phase 2 — Choose Model for Formatting All Sections
                </p>
                <p className="text-[11px] text-slate-500">
                  Every section runs on the exact model selected here — Light never upgrades individual sections to Strong.
                </p>
              </div>

              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onChangePhase2Tier('light')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    phase2Tier === 'light'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>Light (Fast)</span>
                  <span className="ml-1.5 font-mono text-[10px] opacity-70">
                    {lightModelName}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onChangePhase2Tier('strong')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    phase2Tier === 'strong'
                      ? 'bg-blue-900 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>Strong (Deep)</span>
                  <span className="ml-1.5 font-mono text-[10px] opacity-80">
                    {strongModelName}
                  </span>
                </button>
              </div>
            </div>

            {lightModelName.trim().toLowerCase() ===
              strongModelName.trim().toLowerCase() && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                <div className="flex items-start gap-2 min-w-0 flex-1">
                  <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                  <span>
                    Both <strong>Light</strong> and <strong>Strong</strong> are currently set to{' '}
                    <span className="font-mono font-semibold">{lightModelName}</span>. Set a
                    different smaller model for Light and a larger model for Strong in Settings.
                  </span>
                </div>
                {onOpenSettings && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="rounded-md border border-amber-400 bg-white px-2.5 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100 shrink-0 transition-colors"
                  >
                    Open Settings
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-6 text-sm">
            <div>
              <span className="text-slate-500">Completed:</span>{' '}
              <span className="font-semibold text-slate-900 tabular-nums">
                {doneCount} / {processSections.length}
              </span>
            </div>
            {errorCount > 0 && (
              <div className="text-red-700">
                <span>Needs retry:</span>{' '}
                <span className="font-semibold tabular-nums">{errorCount}</span>
              </div>
            )}
            <div className="text-slate-500 tabular-nums">{progressPct}%</div>
            {!isHybrid && totalElapsedMs > 0 && (
              <div>
                <span className="text-slate-500">Total time:</span>{' '}
                <span className="font-mono font-medium text-slate-900 tabular-nums">
                  {formatSeconds(totalElapsedMs)}
                </span>
              </div>
            )}
            {isHybrid && (phase1ElapsedMs !== null || totalElapsedMs > 0) && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <span>
                  <span className="text-slate-500">Phase 1:</span>{' '}
                  <span className="font-mono font-medium text-slate-900 tabular-nums">
                    {phase1ElapsedMs !== null ? formatSeconds(phase1ElapsedMs) : '—'}
                  </span>
                </span>
                <span>
                  <span className="text-slate-500">Phase 2:</span>{' '}
                  <span className="font-mono font-medium text-slate-900 tabular-nums">
                    {totalElapsedMs > 0 ? formatSeconds(totalElapsedMs) : '—'}
                  </span>
                </span>
                <span>
                  <span className="text-slate-500">Total:</span>{' '}
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatSeconds(combinedHybridMs)}
                  </span>
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {modeMetrics.hasAnyData && (
              <button
                type="button"
                onClick={() => setMetricsOpen(true)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                  modeMetrics.hasBothModes
                    ? 'border-blue-200 bg-blue-50 text-blue-900 hover:bg-blue-100'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Scale className="h-3.5 w-3.5" />
                <span>
                  {modeMetrics.hasBothModes
                    ? `Metrics & Diff${modeMetrics.diffSectionCount > 0 ? ` (${modeMetrics.diffSectionCount})` : ''}`
                    : `Metrics (${formatDurationCompact(
                        (modeMetrics.phase1DurationMs ?? 0) +
                          (modeMetrics.lightTotalMs ?? 0) +
                          (modeMetrics.strongTotalMs ?? 0)
                      )})`}
                </span>
              </button>
            )}
            {errorCount > 0 && (
              <button
                type="button"
                onClick={onRunFailed}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Retry Failed</span>
              </button>
            )}
            {isProcessing && onCancelAll && (
              <button
                type="button"
                onClick={onCancelAll}
                className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-800 hover:bg-red-100 transition-colors"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>Cancel All</span>
              </button>
            )}
            <button
              type="button"
              onClick={onRunAll}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {isProcessing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              <span>
                {isHybrid
                  ? doneCount > 0
                    ? `Re-run Phase 2 (${phase2Tier === 'strong' ? 'Strong' : 'Light'})`
                    : `Run Phase 2 (${phase2Tier === 'strong' ? 'Strong' : 'Light'})`
                  : doneCount > 0
                    ? 'Re-run All'
                    : 'Start Processing'}
              </span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full bg-slate-900 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="flex items-center gap-3 font-mono text-xs tabular-nums shrink-0">
            <span className="font-semibold text-slate-900 min-w-[36px] text-right">
              {progressPct}%
            </span>
            <span className="text-slate-500 text-[11px]">
              ({doneCount}/{processSections.length})
            </span>
            <span className="text-slate-600 min-w-[44px] text-right">
              {formatSeconds(totalElapsedMs)}
            </span>
          </div>
        </div>
      </div>

      {/* Per-section queue table */}
      <div className="mt-5 overflow-hidden rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
        {processSections.map((key) => {
          const state = statuses[key] ?? fallbackStatus[key];
          const sourceText =
            isHybrid && hybridMap?.bucketTexts[key]?.trim()
              ? hybridMap.bucketTexts[key]
              : combineBlocksForSection(blocks, key);
          const charCount = sourceText.length;
          const elapsedMs = getSectionDurationMs(state);
          const variants = sectionVariants[key];
          const hasBothVariants = Boolean(variants?.light && variants?.strong);
          const willUseStrong = isHybrid && phase2Tier === 'strong';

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
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-slate-900">
                        {SECTION_META[key].label}
                      </p>
                      {isHybrid && (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-medium font-mono ${
                            willUseStrong
                              ? 'bg-blue-50 text-blue-800 border border-blue-200'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}
                        >
                          {willUseStrong
                            ? `Strong · ${strongModelName}`
                            : `Light · ${lightModelName}`}
                        </span>
                      )}
                      {isHybrid && variants?.light && !hasBothVariants && (
                        <span className="text-[10px] text-slate-400">
                          Light saved ({variants.light.model})
                        </span>
                      )}
                      {isHybrid && variants?.strong && !hasBothVariants && (
                        <span className="text-[10px] text-blue-500">
                          Strong saved ({variants.strong.model})
                        </span>
                      )}
                      {(state.status === 'done' ||
                        Boolean(variants?.light) ||
                        Boolean(variants?.strong) ||
                        Boolean(state.rawResponse)) && (
                        <button
                          type="button"
                          onClick={() =>
                            setInspectTarget({ kind: 'section', sectionKey: key })
                          }
                          title={`View passed input & saved output for ${SECTION_META[key].label}`}
                          aria-label={`View saved content for ${SECTION_META[key].label}`}
                          className="inline-flex items-center justify-center rounded-full p-0.5 text-slate-400 hover:bg-blue-50 hover:text-blue-700 transition-colors"
                        >
                          <Info className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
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

                <div className="flex items-center gap-2.5 shrink-0">
                  {isHybrid && hasBothVariants && (
                    <button
                      type="button"
                      onClick={() => onCompareSectionVariants(key)}
                      className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-900 hover:bg-blue-100 transition-colors"
                    >
                      <Scale className="h-3 w-3" />
                      <span>Compare</span>
                    </button>
                  )}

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
                  {(state.status === 'running' || state.status === 'retrying') && onCancelSection ? (
                    <button
                      type="button"
                      onClick={() => onCancelSection(key)}
                      className="inline-flex items-center gap-1 rounded-md border border-red-300 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-800 hover:bg-red-100 transition-colors"
                    >
                      <Square className="h-2.5 w-2.5 fill-current" />
                      <span>Cancel</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onRunSection(key)}
                      disabled={busy}
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      {state.status === 'idle' ? 'Run' : 'Re-run'}
                    </button>
                  )}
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

      <p className="mt-3 text-xs text-slate-500">
        {isHybrid
          ? 'Tip: Run Phase 2 with Light first, then switch to Strong and re-run any section — a Compare button appears automatically whenever both Light and Strong results are saved.'
          : 'Certifications and Awards & Recognition are scanned separately and automatically. Only Other is skipped here to save processing time — add or edit it directly in Step 4 if needed.'}
      </p>

      <InspectProcessingModal
        open={inspectTarget !== null}
        target={inspectTarget}
        isHybrid={isHybrid}
        hybridMap={hybridMap}
        sourceInputText={
          inspectTarget?.kind === 'section'
            ? isHybrid && hybridMap?.bucketTexts[inspectTarget.sectionKey]?.trim()
              ? hybridMap.bucketTexts[inspectTarget.sectionKey]
              : combineBlocksForSection(blocks, inspectTarget.sectionKey)
            : ''
        }
        sectionState={
          inspectTarget?.kind === 'section'
            ? statuses[inspectTarget.sectionKey] ?? fallbackStatus[inspectTarget.sectionKey]
            : undefined
        }
        lightVariant={
          inspectTarget?.kind === 'section'
            ? sectionVariants[inspectTarget.sectionKey]?.light
            : undefined
        }
        strongVariant={
          inspectTarget?.kind === 'section'
            ? sectionVariants[inspectTarget.sectionKey]?.strong
            : undefined
        }
        activeSectionData={
          inspectTarget?.kind === 'section' && resumeData
            ? resumeData[inspectTarget.sectionKey]
            : undefined
        }
        onClose={() => setInspectTarget(null)}
      />

      <ResumeModeComparisonModal
        open={metricsOpen}
        resumeTitle={resumeData?.contact.fullName?.trim() || 'Current Resume'}
        hybridMap={hybridMap}
        sectionVariants={sectionVariants}
        activeResumeData={resumeData}
        onApplyVariant={onApplySectionVariant}
        onClose={() => setMetricsOpen(false)}
      />
    </div>
  );
}
