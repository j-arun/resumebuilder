import { AlertCircle, ArrowRight, CheckCircle2, X } from 'lucide-react';
import {
  SECTION_META,
  type MissingFieldQuestion,
} from '@/src/types/resume';

interface PrePublishGapModalProps {
  open: boolean;
  questions: MissingFieldQuestion[];
  skippedQuestionIds: string[];
  onClose: () => void;
  onReviewGaps: () => void;
  onContinueAnyway: () => void;
}

export function PrePublishGapModal({
  open,
  questions,
  skippedQuestionIds,
  onClose,
  onReviewGaps,
  onContinueAnyway,
}: PrePublishGapModalProps) {
  if (!open) return null;

  const skippedSet = new Set(skippedQuestionIds);
  const openCount = questions.filter((q) => !skippedSet.has(q.id)).length;
  const skippedCount = questions.filter((q) => skippedSet.has(q.id)).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pre-publish-gap-title"
    >
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-amber-50/80 px-6 py-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <h2
                id="pre-publish-gap-title"
                className="text-base font-semibold text-slate-900"
              >
                Check template discrepancies before publishing
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-amber-950/90 tabular-nums">
                {questions.length}{' '}
                {questions.length === 1 ? 'discrepancy was' : 'discrepancies were'}{' '}
                found in your visible template sections
                {openCount > 0 && skippedCount > 0
                  ? ` (${openCount} unanswered, ${skippedCount} skipped earlier this session).`
                  : skippedCount > 0
                    ? ` (all ${skippedCount} were skipped earlier this session).`
                    : '.'}{' '}
                Reviewing them now ensures nothing missing slips into your PDF export.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close discrepancy check"
            className="rounded-md p-1 text-slate-500 hover:bg-amber-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[340px] space-y-2 overflow-y-auto px-6 py-4">
          {questions.length === 0 ? (
            <div className="flex items-center gap-2 py-4 text-sm text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              <span>No discrepancies found for the active template.</span>
            </div>
          ) : (
            questions.map((q) => {
              const wasSkipped = skippedSet.has(q.id);
              return (
                <div
                  key={q.id}
                  className={`rounded-lg border px-3.5 py-2.5 ${
                    wasSkipped
                      ? 'border-slate-200 bg-slate-50'
                      : 'border-amber-200 bg-amber-50/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold text-slate-700">
                      {SECTION_META[q.sectionKey].label} · {q.label}
                    </p>
                    {wasSkipped ? (
                      <span className="shrink-0 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                        Skipped earlier
                      </span>
                    ) : (
                      <span className="shrink-0 rounded bg-amber-200/80 px-1.5 py-0.5 text-[10px] font-medium text-amber-950">
                        Open
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">{q.prompt}</p>
                </div>
              );
            })
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-200/70"
          >
            Stay on Template
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onContinueAnyway}
              className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Continue to Export Anyway
            </button>
            <button
              type="button"
              onClick={onReviewGaps}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              <span>Review &amp; Fix in Step 4</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
