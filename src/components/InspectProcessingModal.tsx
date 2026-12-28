import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Info, Layers, Lock, X } from 'lucide-react';
import {
  SECTION_META,
  SECTION_ORDER,
  type HybridResumeMap,
  type ModelTier,
  type ResumeData,
  type SectionKey,
  type SectionProcessState,
  type SectionRunVariant,
} from '@/src/types/resume';

export type InspectProcessingTarget =
  | { kind: 'phase1' }
  | { kind: 'section'; sectionKey: SectionKey };

interface InspectProcessingModalProps {
  open: boolean;
  target: InspectProcessingTarget | null;
  isHybrid: boolean;
  hybridMap: HybridResumeMap | null;
  sectionKey?: SectionKey | null;
  sourceInputText?: string;
  sectionState?: SectionProcessState;
  lightVariant?: SectionRunVariant;
  strongVariant?: SectionRunVariant;
  activeSectionData?: unknown;
  onClose: () => void;
}

type Phase1Tab = 'buckets' | 'raw-json';
type SectionTab = 'content' | 'input' | 'json';

function formatReadableData(key: SectionKey, data: unknown): string[] {
  if (!data || typeof data !== 'object') return ['(No content saved)'];
  const d = data as Record<string, unknown>;

  if (key === 'contact') {
    const lines: string[] = [];
    if (d.fullName) lines.push(`Name: ${String(d.fullName)}`);
    if (d.headline) lines.push(`Headline: ${String(d.headline)}`);
    if (d.email) lines.push(`Email: ${String(d.email)}`);
    if (d.phone) lines.push(`Phone: ${String(d.phone)}`);
    if (d.location) lines.push(`Location: ${String(d.location)}`);
    if (d.linkedin) lines.push(`LinkedIn: ${String(d.linkedin)}`);
    if (d.github) lines.push(`GitHub: ${String(d.github)}`);
    if (d.website) lines.push(`Website: ${String(d.website)}`);
    if (Array.isArray(d.otherLinks) && d.otherLinks.length > 0) {
      lines.push(`Other Links: ${d.otherLinks.map(String).join(', ')}`);
    }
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
      : ['(No skills saved)'];
  }

  const items = Array.isArray(d.items) ? d.items : [];
  if (items.length === 0) return ['(No items saved)'];

  if (key === 'experience') {
    return (items as ResumeData['experience']['items']).map((it) => {
      const header = [it.role, it.company, it.dates, it.location]
        .filter(Boolean)
        .join(' · ');
      const bullets = (it.bullets || []).map((b) => `  • ${b}`).join('\n');
      return bullets ? `${header}\n${bullets}` : header;
    });
  }

  if (key === 'projects') {
    return (items as ResumeData['projects']['items']).map((p) => {
      const header = [p.name, p.domain, p.role, p.dates]
        .filter(Boolean)
        .join(' · ');
      const stack = p.techStack?.length
        ? `\n  Stack: ${p.techStack.join(', ')}`
        : '';
      const resp = (p.responsibilities || []).map((r) => `  • ${r}`).join('\n');
      const out = (p.outcomes || []).map((o) => `  ★ ${o}`).join('\n');
      return [header + stack, resp, out].filter(Boolean).join('\n');
    });
  }

  if (key === 'education') {
    return (items as ResumeData['education']['items']).map((e) => {
      const header = [e.degree, e.institution, e.dates, e.location]
        .filter(Boolean)
        .join(' · ');
      const details = (e.details || []).map((dt) => `  • ${dt}`).join('\n');
      return details ? `${header}\n${details}` : header;
    });
  }

  if (key === 'certifications') {
    return (items as ResumeData['certifications']['items']).map((c) =>
      [c.name, c.issuer, c.date, c.credentialId ? `ID: ${c.credentialId}` : '']
        .filter(Boolean)
        .join(' · ')
    );
  }

  if (key === 'awards') {
    return (items as ResumeData['awards']['items']).map((a) =>
      [a.title, a.issuer, a.date, a.details].filter(Boolean).join(' · ')
    );
  }

  return items.map((item) => JSON.stringify(item));
}

function summarizeSectionCount(key: SectionKey, data: unknown): string {
  if (!data || typeof data !== 'object') return 'Empty';
  const d = data as Record<string, unknown>;
  if (key === 'contact') {
    const filled = Object.values(d).filter((v) =>
      Array.isArray(v) ? v.length > 0 : Boolean(v)
    ).length;
    return `${filled} fields`;
  }
  if (key === 'summary') {
    const txt = typeof d.text === 'string' ? d.text.trim() : '';
    const words = txt ? txt.split(/\s+/).length : 0;
    return `${words} words`;
  }
  if (key === 'skills') {
    const groups = Array.isArray(d.groups)
      ? (d.groups as ResumeData['skills']['groups'])
      : [];
    const total = groups.reduce(
      (sum, g) => sum + (Array.isArray(g.items) ? g.items.length : 0),
      0
    );
    return `${total} skills · ${groups.length} groups`;
  }
  const items = Array.isArray(d.items) ? d.items : [];
  if (key === 'experience') {
    const bullets = (items as ResumeData['experience']['items']).reduce(
      (sum, it) => sum + (Array.isArray(it.bullets) ? it.bullets.length : 0),
      0
    );
    return `${items.length} roles · ${bullets} bullets`;
  }
  if (key === 'projects') return `${items.length} key projects`;
  if (key === 'education') return `${items.length} entries`;
  if (key === 'certifications') return `${items.length} certifications`;
  if (key === 'awards') return `${items.length} awards`;
  return `${items.length} items`;
}

function formatDuration(ms?: number | null): string {
  if (typeof ms !== 'number' || Number.isNaN(ms)) return '—';
  return `${(Math.max(0, ms) / 1000).toFixed(1)}s`;
}

export function InspectProcessingModal({
  open,
  target,
  isHybrid,
  hybridMap,
  sourceInputText = '',
  sectionState,
  lightVariant,
  strongVariant,
  activeSectionData,
  onClose,
}: InspectProcessingModalProps) {
  const [phase1Tab, setPhase1Tab] = useState<Phase1Tab>('buckets');
  const [sectionTab, setSectionTab] = useState<SectionTab>('content');
  const [selectedVariant, setSelectedVariant] = useState<'strong' | 'light' | 'active'>('strong');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !target) return;
    setCopied(false);
    if (target.kind === 'phase1') {
      setPhase1Tab('buckets');
    } else {
      setSectionTab('content');
      if (strongVariant) setSelectedVariant('strong');
      else if (lightVariant) setSelectedVariant('light');
      else setSelectedVariant('active');
    }
  }, [open, target, strongVariant, lightVariant]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const phase1RawJson = useMemo(() => {
    if (!hybridMap) return '';
    if (hybridMap.rawMapResponse?.trim()) return hybridMap.rawMapResponse;
    return JSON.stringify(
      {
        ranges: hybridMap.ranges,
        nestedSignals: hybridMap.nestedSignals,
        notes: hybridMap.notes,
      },
      null,
      2
    );
  }, [hybridMap]);

  if (!open || !target) return null;

  const isPhase1 = target.kind === 'phase1';
  const sectionKey = target.kind === 'section' ? target.sectionKey : null;

  const availableVariantTabs: { id: 'strong' | 'light' | 'active'; label: string }[] = [];
  if (!isPhase1) {
    if (strongVariant) availableVariantTabs.push({ id: 'strong', label: 'Strong saved' });
    if (lightVariant) availableVariantTabs.push({ id: 'light', label: 'Light saved' });
    if (!strongVariant && !lightVariant) {
      availableVariantTabs.push({ id: 'active', label: 'Saved output' });
    }
  }

  const activeVariantRecord: SectionRunVariant | undefined =
    selectedVariant === 'strong'
      ? strongVariant
      : selectedVariant === 'light'
        ? lightVariant
        : undefined;

  const displayedData = activeVariantRecord?.data ?? activeSectionData;
  const displayedJson = (() => {
    if (activeVariantRecord?.rawResponse?.trim()) return activeVariantRecord.rawResponse;
    if (selectedVariant === 'active' && sectionState?.rawResponse?.trim()) {
      return sectionState.rawResponse;
    }
    if (displayedData !== undefined) return JSON.stringify(displayedData, null, 2);
    return '';
  })();

  const displayedTier: ModelTier | null = activeVariantRecord?.tier ?? null;
  const readableLines = sectionKey
    ? formatReadableData(sectionKey, displayedData)
    : [];

  const phase1Buckets = hybridMap
    ? SECTION_ORDER.filter((k) => {
        const hasRanges = (hybridMap.ranges[k]?.length ?? 0) > 0;
        const hasText = Boolean(hybridMap.bucketTexts[k]?.trim());
        return hasRanges || hasText;
      })
    : [];

  const textToCopy = (() => {
    if (isPhase1) {
      if (phase1Tab === 'raw-json') return phase1RawJson;
      return phase1Buckets
        .map((k) => {
          const ranges = (hybridMap?.ranges[k] || [])
            .map((r) => `L${r.start}-L${r.end}`)
            .join(', ');
          const body = hybridMap?.bucketTexts[k]?.trim() || '(empty)';
          return `=== ${SECTION_META[k].label}${ranges ? ` (${ranges})` : ''} ===\n${body}`;
        })
        .join('\n\n');
    }
    if (sectionTab === 'input') return sourceInputText;
    if (sectionTab === 'json') return displayedJson;
    return readableLines.join('\n\n');
  })();

  const handleCopy = async () => {
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures in restricted browser contexts
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inspect-processing-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {isPhase1 ? (
                <Lock className="h-4 w-4 text-emerald-700 shrink-0" />
              ) : (
                <Info className="h-4 w-4 text-blue-700 shrink-0" />
              )}
              <h2
                id="inspect-processing-title"
                className="text-base font-semibold text-slate-900"
              >
                {isPhase1
                  ? 'Phase 1 — Saved Structural Map & Buckets'
                  : `${sectionKey ? SECTION_META[sectionKey].label : 'Section'} — Passed Input & Saved Output`}
              </h2>
              {isPhase1 && hybridMap && (
                <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-800">
                  Locked on disk
                </span>
              )}
              {!isPhase1 && displayedTier && (
                <span
                  className={`rounded border px-2 py-0.5 text-[10px] font-medium ${
                    displayedTier === 'strong'
                      ? 'border-blue-200 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-slate-100 text-slate-700'
                  }`}
                >
                  {displayedTier === 'strong' ? 'Strong' : 'Light'}
                </span>
              )}
            </div>

            {isPhase1 && hybridMap && (
              <p className="text-xs text-slate-500">
                Model:{' '}
                <span className="font-mono text-slate-700">{hybridMap.modelUsed}</span>
                {' · '}
                {hybridMap.lineCount} lines mapped
                {' · '}
                {formatDuration(hybridMap.durationMs)}
                {' · '}
                Saved {new Date(hybridMap.scannedAt).toLocaleString()}
              </p>
            )}

            {!isPhase1 && sectionKey && (
              <p className="text-xs text-slate-500">
                {activeVariantRecord ? (
                  <>
                    Model:{' '}
                    <span className="font-mono text-slate-700">
                      {activeVariantRecord.model}
                    </span>
                    {' · '}
                    {formatDuration(activeVariantRecord.durationMs)}
                    {' · '}
                    {summarizeSectionCount(sectionKey, displayedData)}
                    {' · '}
                    Saved {new Date(activeVariantRecord.ranAt).toLocaleString()}
                  </>
                ) : (
                  <>
                    {summarizeSectionCount(sectionKey, displayedData)}
                    {typeof sectionState?.durationMs === 'number'
                      ? ` · ${formatDuration(sectionState.durationMs)}`
                      : ''}
                    {isHybrid ? ' · From Phase 1 bucket' : ' · From parsed section text'}
                  </>
                )}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              disabled={!textToCopy}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close details"
              className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Sub-navigation bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-6 py-2.5">
          {isPhase1 ? (
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setPhase1Tab('buckets')}
                className={`rounded-md px-3 py-1 font-medium transition-colors ${
                  phase1Tab === 'buckets'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Mapped Buckets ({phase1Buckets.length})
              </button>
              <button
                type="button"
                onClick={() => setPhase1Tab('raw-json')}
                className={`rounded-md px-3 py-1 font-medium transition-colors ${
                  phase1Tab === 'raw-json'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Raw Map JSON
              </button>
            </div>
          ) : (
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setSectionTab('content')}
                className={`rounded-md px-3 py-1 font-medium transition-colors ${
                  sectionTab === 'content'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Extracted Content
              </button>
              <button
                type="button"
                onClick={() => setSectionTab('input')}
                className={`rounded-md px-3 py-1 font-medium transition-colors ${
                  sectionTab === 'input'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Passed Input ({sourceInputText.length} chars)
              </button>
              <button
                type="button"
                onClick={() => setSectionTab('json')}
                className={`rounded-md px-3 py-1 font-medium transition-colors ${
                  sectionTab === 'json'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Stored JSON
              </button>
            </div>
          )}

          {!isPhase1 && availableVariantTabs.length > 1 && (
            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              <Layers className="ml-1.5 mr-0.5 h-3.5 w-3.5 text-slate-400" />
              {availableVariantTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSelectedVariant(tab.id)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    selectedVariant === tab.id
                      ? tab.id === 'strong'
                        ? 'bg-blue-900 text-white shadow-sm'
                        : 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {isPhase1 && hybridMap && phase1Tab === 'buckets' && (
            <>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700 space-y-1">
                <p>
                  <span className="font-semibold text-slate-900">Phase 2 recommendation:</span>{' '}
                  {hybridMap.recommendationReason}
                </p>
                {hybridMap.notes.length > 0 && (
                  <ul className="list-disc pl-4 pt-1 text-slate-600 space-y-0.5">
                    {hybridMap.notes.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                )}
              </div>

              {phase1Buckets.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No mapped section buckets found in this Phase 1 scan.
                </p>
              ) : (
                <div className="space-y-3">
                  {phase1Buckets.map((k) => {
                    const ranges = hybridMap.ranges[k] || [];
                    const text = hybridMap.bucketTexts[k]?.trim() || '';
                    return (
                      <div
                        key={k}
                        className="overflow-hidden rounded-lg border border-slate-200 bg-white"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-2">
                          <span className="text-xs font-semibold text-slate-900">
                            {SECTION_META[k].label}
                          </span>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-500">
                            {ranges.length > 0 && (
                              <span className="rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-blue-800">
                                {ranges.map((r) => `L${r.start}–L${r.end}`).join(', ')}
                              </span>
                            )}
                            <span>{text.length} chars</span>
                          </div>
                        </div>
                        <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap break-words px-4 py-3 font-sans text-xs leading-relaxed text-slate-700">
                          {text || '(No text sliced for this section)'}
                        </pre>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {isPhase1 && phase1Tab === 'raw-json' && (
            <pre className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-slate-100 whitespace-pre-wrap break-words">
              {phase1RawJson || '(No raw JSON stored)'}
            </pre>
          )}

          {!isPhase1 && sectionTab === 'content' && (
            <div className="space-y-2.5">
              {readableLines.map((block, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-200 bg-slate-50/60 px-4 py-3 text-xs leading-relaxed text-slate-800 whitespace-pre-wrap break-words"
                >
                  {block}
                </div>
              ))}
            </div>
          )}

          {!isPhase1 && sectionTab === 'input' && (
            <div className="space-y-2">
              <p className="text-xs text-slate-500">
                {isHybrid && hybridMap?.bucketTexts[sectionKey!]?.trim()
                  ? 'Exact verbatim bucket passed from Phase 1 into Phase 2 for this section.'
                  : 'Exact raw text passed into the model for this section.'}
              </p>
              <pre className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-4 font-sans text-xs leading-relaxed text-slate-800 whitespace-pre-wrap break-words">
                {sourceInputText.trim() || '(Empty source input)'}
              </pre>
            </div>
          )}

          {!isPhase1 && sectionTab === 'json' && (
            <pre className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-slate-100 whitespace-pre-wrap break-words">
              {displayedJson || '(No JSON output stored yet)'}
            </pre>
          )}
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
