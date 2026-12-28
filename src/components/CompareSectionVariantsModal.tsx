import { useEffect } from 'react';
import { Check, Scale, X } from 'lucide-react';
import {
  SECTION_META,
  type ModelTier,
  type ResumeData,
  type SectionKey,
  type SectionRunVariant,
} from '@/src/types/resume';
import { formatDurationDelta } from '@/src/lib/modeMetrics';

interface CompareSectionVariantsModalProps {
  open: boolean;
  sectionKey: SectionKey | null;
  lightVariant?: SectionRunVariant;
  strongVariant?: SectionRunVariant;
  activeTier?: ModelTier | null;
  onClose: () => void;
  onChooseVariant: (sectionKey: SectionKey, tier: ModelTier) => void;
}

function summarizeVariant(key: SectionKey, data: unknown): string {
  if (!data || typeof data !== 'object') return 'Empty';
  const d = data as Record<string, unknown>;
  if (key === 'contact') {
    const filled = Object.values(d).filter((v) =>
      Array.isArray(v) ? v.length > 0 : Boolean(v)
    ).length;
    return `${filled} contact fields`;
  }
  if (key === 'summary') {
    const txt = typeof d.text === 'string' ? d.text.trim() : '';
    const words = txt ? txt.split(/\s+/).length : 0;
    return `${words} words (${txt.length} chars)`;
  }
  if (key === 'skills') {
    const groups = Array.isArray(d.groups) ? (d.groups as ResumeData['skills']['groups']) : [];
    const total = groups.reduce((s, g) => s + (Array.isArray(g.items) ? g.items.length : 0), 0);
    return `${total} skills in ${groups.length} groups`;
  }
  const items = Array.isArray(d.items) ? d.items : [];
  if (key === 'experience') {
    const bullets = (items as ResumeData['experience']['items']).reduce(
      (s, it) => s + (Array.isArray(it.bullets) ? it.bullets.length : 0),
      0
    );
    return `${items.length} roles · ${bullets} bullets`;
  }
  if (key === 'projects') {
    return `${items.length} projects`;
  }
  if (key === 'education') {
    return `${items.length} education entries`;
  }
  if (key === 'certifications') {
    return `${items.length} certifications`;
  }
  if (key === 'awards') {
    return `${items.length} awards`;
  }
  return `${items.length} items`;
}

function renderReadablePreview(key: SectionKey, data: unknown): string[] {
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
    const groups = Array.isArray(d.groups) ? (d.groups as ResumeData['skills']['groups']) : [];
    return groups.length > 0
      ? groups.map((g) => `${g.category}: ${(g.items || []).join(', ')}`)
      : ['(No skills)'];
  }

  const items = Array.isArray(d.items) ? d.items : [];
  if (items.length === 0) return ['(No items extracted)'];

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
      const stack = p.techStack?.length ? `\n  Stack: ${p.techStack.join(', ')}` : '';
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

export function CompareSectionVariantsModal({
  open,
  sectionKey,
  lightVariant,
  strongVariant,
  activeTier,
  onClose,
  onChooseVariant,
}: CompareSectionVariantsModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !sectionKey) return null;

  const lightLines = lightVariant
    ? renderReadablePreview(sectionKey, lightVariant.data)
    : [];
  const strongLines = strongVariant
    ? renderReadablePreview(sectionKey, strongVariant.data)
    : [];

  const lightJson = lightVariant ? JSON.stringify(lightVariant.data) : '';
  const strongJson = strongVariant ? JSON.stringify(strongVariant.data) : '';
  const identical = Boolean(lightVariant && strongVariant && lightJson === strongJson);
  const timeDeltaLabel = formatDurationDelta(
    lightVariant?.durationMs ?? null,
    strongVariant?.durationMs ?? null
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3 sm:p-6 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-variant-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-5xl flex-col rounded-2xl border border-white/80 bg-white/95 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <Scale className="h-4 w-4 text-slate-700 shrink-0" />
            <div className="min-w-0">
              <h2
                id="compare-variant-title"
                className="text-base font-semibold text-slate-900 truncate"
              >
                Compare Light vs Strong — {SECTION_META[sectionKey].label}
              </h2>
              <p className="text-xs text-slate-500">
                {identical
                  ? 'Both runs produced identical extracted content.'
                  : 'Review counts and details side by side, then choose which result to keep.'}
                {timeDeltaLabel ? ` · Time Δ: ${timeDeltaLabel}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6">
          <div className="grid gap-4 md:grid-cols-2">
            {/* Light Column */}
            <div
              className={`flex flex-col rounded-xl border ${
                activeTier === 'light'
                  ? 'border-emerald-300 bg-emerald-50/30'
                  : 'border-slate-200 bg-white'
              } overflow-hidden`}
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      Light
                    </span>
                    {activeTier === 'light' && (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                        <Check className="h-2.5 w-2.5" /> Active
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-[11px] text-slate-500 truncate">
                    {lightVariant
                      ? `${lightVariant.model} · ${(lightVariant.durationMs / 1000).toFixed(1)}s`
                      : 'Not run yet'}
                  </p>
                </div>
                {lightVariant && (
                  <button
                    type="button"
                    onClick={() => {
                      onChooseVariant(sectionKey, 'light');
                      onClose();
                    }}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium shrink-0 transition-colors ${
                      activeTier === 'light'
                        ? 'border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    }`}
                  >
                    Keep Light
                  </button>
                )}
              </div>

              {lightVariant ? (
                <div className="p-4 space-y-3">
                  <div className="rounded-md bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700">
                    {summarizeVariant(sectionKey, lightVariant.data)}
                  </div>
                  <div className="space-y-2.5 text-xs leading-relaxed text-slate-800">
                    {lightLines.map((block, idx) => (
                      <pre
                        key={idx}
                        className="whitespace-pre-wrap break-words font-sans rounded-md border border-slate-100 bg-slate-50/70 p-2.5"
                      >
                        {block}
                      </pre>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-6 text-xs text-slate-500">
                  Run this section with Light to compare results.
                </div>
              )}
            </div>

            {/* Strong Column */}
            <div
              className={`flex flex-col rounded-xl border ${
                activeTier === 'strong'
                  ? 'border-blue-300 bg-blue-50/30'
                  : 'border-slate-200 bg-white'
              } overflow-hidden`}
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      Strong
                    </span>
                    {activeTier === 'strong' && (
                      <span className="inline-flex items-center gap-1 rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-medium text-blue-800">
                        <Check className="h-2.5 w-2.5" /> Active
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-[11px] text-slate-500 truncate">
                    {strongVariant
                      ? `${strongVariant.model} · ${(strongVariant.durationMs / 1000).toFixed(1)}s`
                      : 'Not run yet'}
                  </p>
                </div>
                {strongVariant && (
                  <button
                    type="button"
                    onClick={() => {
                      onChooseVariant(sectionKey, 'strong');
                      onClose();
                    }}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium shrink-0 transition-colors ${
                      activeTier === 'strong'
                        ? 'border border-blue-300 bg-white text-blue-800 hover:bg-blue-50'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    }`}
                  >
                    Keep Strong
                  </button>
                )}
              </div>

              {strongVariant ? (
                <div className="p-4 space-y-3">
                  <div className="rounded-md bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700">
                    {summarizeVariant(sectionKey, strongVariant.data)}
                  </div>
                  <div className="space-y-2.5 text-xs leading-relaxed text-slate-800">
                    {strongLines.map((block, idx) => (
                      <pre
                        key={idx}
                        className="whitespace-pre-wrap break-words font-sans rounded-md border border-slate-100 bg-slate-50/70 p-2.5"
                      >
                        {block}
                      </pre>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-6 text-xs text-slate-500">
                  Run this section with Strong to compare results.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
