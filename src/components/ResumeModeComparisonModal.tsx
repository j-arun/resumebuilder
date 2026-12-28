import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Scale,
  ScanSearch,
  X,
} from 'lucide-react';
import {
  SECTION_META,
  type HybridResumeMap,
  type ModelTier,
  type ResumeData,
  type SectionKey,
  type SectionVariantsMap,
} from '@/src/types/resume';
import {
  computeResumeModeMetrics,
  formatDurationCompact,
  type ModeSectionKey,
} from '@/src/lib/modeMetrics';

interface ResumeModeComparisonModalProps {
  open: boolean;
  resumeTitle: string;
  fileName?: string;
  hybridMap?: HybridResumeMap | null;
  sectionVariants?: SectionVariantsMap | null;
  activeResumeData?: ResumeData | null;
  onApplyVariant?: (sectionKey: SectionKey, tier: ModelTier) => void;
  onClose: () => void;
}

function renderReadableBlocks(key: SectionKey, data: unknown): string[] {
  if (!data || typeof data !== 'object') return ['(No content)'];
  const d = data as Record<string, unknown>;

  if (key === 'contact') {
    const lines: string[] = [];
    if (d.fullName) lines.push(`Name: ${String(d.fullName)}`);
    if (d.headline) lines.push(`Headline: ${String(d.headline)}`);
    if (d.email) lines.push(`Email: ${String(d.email)}`);
    if (d.phone) lines.push(`Phone: ${String(d.phone)}`);
    if (d.location) lines.push(`Location: ${String(d.location)}`);
    if (d.linkedin) lines.push(`LinkedIn: ${String(d.linkedin)}`);
    return lines.length > 0 ? lines : ['(Empty contact)'];
  }

  if (key === 'summary') {
    const txt = typeof d.text === 'string' ? d.text.trim() : '';
    return txt ? [txt] : ['(Empty summary)'];
  }

  if (key === 'skills') {
    const groups = Array.isArray(d.groups)
      ? (d.groups as ResumeData['skills']['groups'])
      : [];
    return groups.length > 0
      ? groups.map((g) => `${g.category}: ${(g.items || []).join(', ')}`)
      : ['(No skills)'];
  }

  const items = Array.isArray(d.items) ? d.items : [];
  if (items.length === 0) return ['(No items)'];

  if (key === 'experience') {
    return (items as ResumeData['experience']['items']).map((it) => {
      const header = [it.role, it.company, it.dates].filter(Boolean).join(' · ');
      const bullets = (it.bullets || []).map((b) => `  • ${b}`).join('\n');
      return bullets ? `${header}\n${bullets}` : header;
    });
  }

  if (key === 'projects') {
    return (items as ResumeData['projects']['items']).map((p) => {
      const header = [p.name, p.role, p.dates].filter(Boolean).join(' · ');
      const stack = p.techStack?.length
        ? `\n  Stack: ${p.techStack.join(', ')}`
        : '';
      const resp = (p.responsibilities || []).map((r) => `  • ${r}`).join('\n');
      const out = (p.outcomes || []).map((o) => `  ★ ${o}`).join('\n');
      return [header + stack, resp, out].filter(Boolean).join('\n');
    });
  }

  if (key === 'education') {
    return (items as ResumeData['education']['items']).map((e) =>
      [e.degree, e.institution, e.dates].filter(Boolean).join(' · ')
    );
  }

  if (key === 'certifications') {
    return (items as ResumeData['certifications']['items']).map((c) =>
      [c.name, c.issuer, c.date].filter(Boolean).join(' · ')
    );
  }

  if (key === 'awards') {
    return (items as ResumeData['awards']['items']).map((a) => {
      const line = [a.title, a.issuer, a.date].filter(Boolean).join(' · ');
      return a.details ? `${line}\n  ${a.details}` : line;
    });
  }

  return items.map((item) => JSON.stringify(item));
}

export function ResumeModeComparisonModal({
  open,
  resumeTitle,
  fileName,
  hybridMap,
  sectionVariants,
  activeResumeData,
  onApplyVariant,
  onClose,
}: ResumeModeComparisonModalProps) {
  const [expandedKey, setExpandedKey] = useState<ModeSectionKey | null>(null);

  const metrics = useMemo(
    () => computeResumeModeMetrics(hybridMap, sectionVariants),
    [hybridMap, sectionVariants]
  );

  useEffect(() => {
    if (!open) return;
    const firstDiff = metrics.rows.find((r) => r.status === 'both-diff');
    setExpandedKey(firstDiff?.key ?? null);
  }, [open, metrics.rows]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const totalPhase1PlusLight =
    (metrics.phase1DurationMs ?? 0) + (metrics.lightTotalMs ?? 0);
  const totalPhase1PlusStrong =
    (metrics.phase1DurationMs ?? 0) + (metrics.strongTotalMs ?? 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-6 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="resume-mode-metrics-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Scale className="h-4 w-4 text-blue-800 shrink-0" />
              <h2
                id="resume-mode-metrics-title"
                className="text-base font-semibold text-slate-900 truncate"
              >
                Mode Metrics &amp; Diff — {resumeTitle}
              </h2>
            </div>
            <p className="text-xs text-slate-500 truncate">
              {fileName ? `${fileName} · ` : ''}
              {metrics.hasBothModes
                ? `${metrics.bothSectionCount} section(s) run in both Light & Strong · ${metrics.diffSectionCount} differ · ${metrics.sameSectionCount} identical`
                : 'Showing saved timing metrics. Run the same resume in both Light and Strong modes to compare data differences.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close mode metrics"
            className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-5">
          {/* Top timing summary cards */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <ScanSearch className="h-3.5 w-3.5 text-blue-700" />
                <span>Phase 1 Scan</span>
              </div>
              <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
                {formatDurationCompact(metrics.phase1DurationMs)}
              </p>
              <p className="truncate text-[10.5px] text-slate-500 font-mono">
                {metrics.phase1Model
                  ? `${metrics.phase1Model}${metrics.phase1LineCount ? ` · ${metrics.phase1LineCount} lines` : ''}`
                  : 'Not run'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <Clock className="h-3.5 w-3.5 text-emerald-700" />
                <span>Phase 2 Light</span>
              </div>
              <p className="font-mono text-lg font-semibold text-emerald-800 tabular-nums">
                {formatDurationCompact(metrics.lightTotalMs)}
              </p>
              <p className="truncate text-[10.5px] text-slate-500">
                {metrics.lightSectionCount > 0
                  ? `${metrics.lightSectionCount}/8 sections${metrics.lightModel ? ` · ${metrics.lightModel}` : ''}`
                  : 'Not run yet'}
              </p>
            </div>

            <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-blue-800">
                <Clock className="h-3.5 w-3.5 text-blue-700" />
                <span>Phase 2 Strong</span>
              </div>
              <p className="font-mono text-lg font-semibold text-blue-950 tabular-nums">
                {formatDurationCompact(metrics.strongTotalMs)}
              </p>
              <p className="truncate text-[10.5px] text-slate-600">
                {metrics.strongSectionCount > 0
                  ? `${metrics.strongSectionCount}/8 sections${metrics.strongModel ? ` · ${metrics.strongModel}` : ''}`
                  : 'Not run yet'}
              </p>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-900">
                <Scale className="h-3.5 w-3.5 text-amber-700" />
                <span>Time &amp; Data Diff</span>
              </div>
              <p className="text-sm font-semibold text-slate-900 leading-snug pt-0.5">
                {metrics.totalTimeDeltaLabel || 'Need both runs'}
              </p>
              <p className="text-[10.5px] text-slate-600 tabular-nums">
                {metrics.bothSectionCount > 0
                  ? `${metrics.diffSectionCount} of ${metrics.bothSectionCount} sections differ`
                  : 'Compare unlocks when both exist'}
              </p>
            </div>
          </div>

          {metrics.phase1DurationMs !== null &&
            (metrics.lightTotalMs !== null || metrics.strongTotalMs !== null) && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-600 tabular-nums">
                <span className="font-medium text-slate-800">
                  End-to-end totals (Phase 1 + Phase 2):
                </span>
                {metrics.lightTotalMs !== null && (
                  <span>
                    With Light:{' '}
                    <span className="font-mono font-semibold text-emerald-800">
                      {formatDurationCompact(totalPhase1PlusLight)}
                    </span>
                  </span>
                )}
                {metrics.strongTotalMs !== null && (
                  <span>
                    With Strong:{' '}
                    <span className="font-mono font-semibold text-blue-900">
                      {formatDurationCompact(totalPhase1PlusStrong)}
                    </span>
                  </span>
                )}
              </div>
            )}

          {/* Per-section comparison table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="grid grid-cols-[minmax(130px,1.2fr)_85px_85px_1fr_105px_84px] items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 max-md:hidden">
              <span>Section</span>
              <span className="text-right">Light</span>
              <span className="text-right">Strong</span>
              <span>Data comparison</span>
              <span>Status</span>
              <span className="text-right">Details</span>
            </div>

            <div className="divide-y divide-slate-100">
              {metrics.rows.map((row) => {
                const isExpanded = expandedKey === row.key;
                const canExpand = Boolean(row.light || row.strong);
                const currentJson =
                  activeResumeData && activeResumeData[row.key] !== undefined
                    ? JSON.stringify(activeResumeData[row.key])
                    : null;
                const activeTier: ModelTier | null =
                  currentJson && row.strong && JSON.stringify(row.strong.data) === currentJson
                    ? 'strong'
                    : currentJson && row.light && JSON.stringify(row.light.data) === currentJson
                      ? 'light'
                      : null;

                return (
                  <div key={row.key}>
                    <div className="grid grid-cols-1 md:grid-cols-[minmax(130px,1.2fr)_85px_85px_1fr_105px_84px] items-center gap-2 px-4 py-3 text-xs hover:bg-slate-50/70 transition-colors">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">
                          {SECTION_META[row.key].label}
                        </p>
                        {row.timeDeltaLabel && (
                          <p className="text-[10.5px] font-mono text-amber-800 md:hidden">
                            {row.timeDeltaLabel}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between md:justify-end gap-2 font-mono tabular-nums text-slate-700">
                        <span className="text-[11px] text-slate-400 md:hidden">Light:</span>
                        <span>{formatDurationCompact(row.lightDurationMs)}</span>
                      </div>

                      <div className="flex items-center justify-between md:justify-end gap-2 font-mono tabular-nums text-blue-900">
                        <span className="text-[11px] text-slate-400 md:hidden">Strong:</span>
                        <span>{formatDurationCompact(row.strongDurationMs)}</span>
                      </div>

                      <div className="min-w-0 space-y-0.5 text-[11.5px] text-slate-600">
                        {row.status === 'both-diff' || row.status === 'both-same' ? (
                          <>
                            <p className="truncate">
                              <span className="text-slate-400">L:</span> {row.lightSummary}
                              <span className="mx-1.5 text-slate-300">→</span>
                              <span className="text-blue-700">S:</span> {row.strongSummary}
                            </p>
                            {row.timeDeltaLabel && (
                              <p className="text-[10.5px] font-mono text-slate-500 max-md:hidden">
                                {row.timeDeltaLabel}
                              </p>
                            )}
                          </>
                        ) : row.lightSummary ? (
                          <p className="truncate">Light: {row.lightSummary}</p>
                        ) : row.strongSummary ? (
                          <p className="truncate">Strong: {row.strongSummary}</p>
                        ) : (
                          <p className="text-slate-400">Not run in either mode</p>
                        )}
                      </div>

                      <div>
                        {row.status === 'both-diff' && (
                          <span className="inline-flex rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10.5px] font-medium text-amber-900">
                            Differs
                          </span>
                        )}
                        {row.status === 'both-same' && (
                          <span className="inline-flex rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10.5px] font-medium text-emerald-800">
                            Identical
                          </span>
                        )}
                        {row.status === 'light-only' && (
                          <span className="inline-flex rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10.5px] font-medium text-slate-700">
                            Light only
                          </span>
                        )}
                        {row.status === 'strong-only' && (
                          <span className="inline-flex rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10.5px] font-medium text-blue-800">
                            Strong only
                          </span>
                        )}
                        {row.status === 'none' && (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </div>

                      <div className="flex justify-end">
                        {canExpand && (
                          <button
                            type="button"
                            onClick={() => setExpandedKey(isExpanded ? null : row.key)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <span>{isExpanded ? 'Hide' : row.light && row.strong ? 'Diff' : 'View'}</span>
                            {isExpanded ? (
                              <ChevronUp className="h-3 w-3" />
                            ) : (
                              <ChevronDown className="h-3 w-3" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && canExpand && (
                      <div className="border-t border-slate-200 bg-slate-50/70 p-4">
                        <div className="grid gap-3 md:grid-cols-2">
                          {/* Light pane */}
                          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                            <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-semibold text-slate-900">
                                    Light
                                  </span>
                                  {activeTier === 'light' && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[9.5px] font-medium text-emerald-800">
                                      <Check className="h-2.5 w-2.5" /> Active
                                    </span>
                                  )}
                                </div>
                                <p className="truncate font-mono text-[10.5px] text-slate-500">
                                  {row.light
                                    ? `${row.light.model} · ${formatDurationCompact(row.light.durationMs)}`
                                    : 'Not run'}
                                </p>
                              </div>
                              {row.light && onApplyVariant && (
                                <button
                                  type="button"
                                  onClick={() => onApplyVariant(row.key, 'light')}
                                  className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[10.5px] font-medium text-slate-800 hover:bg-slate-900 hover:text-white transition-colors shrink-0"
                                >
                                  Use Light
                                </button>
                              )}
                            </div>
                            <div className="max-h-72 overflow-y-auto p-3 space-y-2 text-[11.5px] leading-relaxed text-slate-800">
                              {row.light ? (
                                renderReadableBlocks(row.key, row.light.data).map((txt, i) => (
                                  <pre
                                    key={i}
                                    className="whitespace-pre-wrap break-words rounded border border-slate-100 bg-slate-50/70 p-2 font-sans"
                                  >
                                    {txt}
                                  </pre>
                                ))
                              ) : (
                                <p className="text-slate-400">No Light output saved for this section.</p>
                              )}
                            </div>
                          </div>

                          {/* Strong pane */}
                          <div className="rounded-lg border border-blue-200 bg-white overflow-hidden">
                            <div className="flex items-center justify-between gap-2 border-b border-blue-100 bg-blue-50/60 px-3 py-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-semibold text-blue-950">
                                    Strong
                                  </span>
                                  {activeTier === 'strong' && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-blue-100 px-1.5 py-0.5 text-[9.5px] font-medium text-blue-800">
                                      <Check className="h-2.5 w-2.5" /> Active
                                    </span>
                                  )}
                                </div>
                                <p className="truncate font-mono text-[10.5px] text-slate-600">
                                  {row.strong
                                    ? `${row.strong.model} · ${formatDurationCompact(row.strong.durationMs)}`
                                    : 'Not run'}
                                </p>
                              </div>
                              {row.strong && onApplyVariant && (
                                <button
                                  type="button"
                                  onClick={() => onApplyVariant(row.key, 'strong')}
                                  className="rounded bg-blue-900 px-2.5 py-1 text-[10.5px] font-medium text-white hover:bg-blue-800 transition-colors shrink-0"
                                >
                                  Use Strong
                                </button>
                              )}
                            </div>
                            <div className="max-h-72 overflow-y-auto p-3 space-y-2 text-[11.5px] leading-relaxed text-slate-800">
                              {row.strong ? (
                                renderReadableBlocks(row.key, row.strong.data).map((txt, i) => (
                                  <pre
                                    key={i}
                                    className="whitespace-pre-wrap break-words rounded border border-blue-100/70 bg-blue-50/30 p-2 font-sans"
                                  >
                                    {txt}
                                  </pre>
                                ))
                              ) : (
                                <p className="text-slate-400">No Strong output saved for this section.</p>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-slate-200 bg-slate-50 px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-slate-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
