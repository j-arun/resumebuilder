import { useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Download,
  Loader2,
  Plus,
  RefreshCw,
  ScanSearch,
  Trash2,
} from 'lucide-react';
import {
  SECTION_META,
  SECTION_ORDER,
  type MissingFieldQuestion,
  type RawSectionBlock,
  type ResumeData,
  type SectionKey,
} from '@/src/types/resume';
import { combineBlocksForSection } from '@/src/lib/parser';
import { sortProjectsByTimeline } from '@/src/lib/projectParser';

function splitDateRange(raw: string | null | undefined): { start: string; end: string } {
  const value = (raw || '').trim();
  if (!value) return { start: '', end: '' };
  const parts = value.split(/\s*(?:–|—|\s-\s|\s+to\s+)\s*/i);
  if (parts.length >= 2) {
    return {
      start: parts[0].trim(),
      end: parts.slice(1).join(' – ').trim(),
    };
  }
  return { start: value, end: '' };
}

function joinDateRange(start: string, end: string): string | null {
  const s = start.trim();
  const e = end.trim();
  if (s && e) return `${s} – ${e}`;
  if (s) return s;
  if (e) return e;
  return null;
}

interface Step4ReviewProps {
  blocks: RawSectionBlock[];
  resumeData: ResumeData;
  questions: MissingFieldQuestion[];
  skippedQuestionIds: string[];
  initialTab?: 'review' | 'gaps';
  reprocessingSection: SectionKey | null;
  onUpdateResume: (next: ResumeData, touchedSection?: SectionKey) => void;
  onAnswerQuestion: (question: MissingFieldQuestion, answer: string) => void;
  onSkipQuestion: (questionId: string) => void;
  onRestoreSkipped: () => void;
  onReprocessSection: (sectionKey: SectionKey) => void;
  onCancelReprocess?: (sectionKey: SectionKey) => void;
  onScanProjects?: () => { found: number };
  onSaveLoadedJson?: () => void;
  onBack: () => void;
  onContinue: () => void;
}

export function Step4Review({
  blocks,
  resumeData,
  questions,
  skippedQuestionIds,
  initialTab = 'review',
  reprocessingSection,
  onUpdateResume,
  onAnswerQuestion,
  onSkipQuestion,
  onRestoreSkipped,
  onReprocessSection,
  onCancelReprocess,
  onScanProjects,
  onSaveLoadedJson,
  onBack,
  onContinue,
}: Step4ReviewProps) {
  const [tab, setTab] = useState<'review' | 'gaps'>(initialTab);
  const [activeSection, setActiveSection] = useState<SectionKey>('contact');
  const [draftAnswers, setDraftAnswers] = useState<Record<string, string>>({});
  const [scanMsg, setScanMsg] = useState<string | null>(null);

  const skippedSet = new Set(skippedQuestionIds);
  const openQuestions = questions.filter((q) => !skippedSet.has(q.id));
  const originalText = combineBlocksForSection(blocks, activeSection);

  const patch = (updater: (draft: ResumeData) => void) => {
    const next = structuredClone(resumeData);
    updater(next);
    onUpdateResume(next, activeSection);
  };

  return (
    <div className="mx-auto max-w-[1380px] px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Review &amp; answer missing details
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Compare your original text beside the structured result. Every field is editable, and missing values stay blank unless you supply them.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onBack}
            className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Back
          </button>
          <button
            type="button"
            onClick={onContinue}
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            <span>Choose Template &amp; Layout</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Mode segmented switch */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setTab('review')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              tab === 'review'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Side-by-Side Editor
          </button>
          <button
            type="button"
            onClick={() => setTab('gaps')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors tabular-nums ${
              tab === 'gaps'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Missing Details ({openQuestions.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'gaps' && skippedQuestionIds.length > 0 && (
            <button
              type="button"
              onClick={onRestoreSkipped}
              className="text-xs font-medium text-blue-700 hover:text-blue-800"
            >
              Restore {skippedQuestionIds.length} skipped{' '}
              {skippedQuestionIds.length === 1 ? 'question' : 'questions'}
            </button>
          )}
          {onSaveLoadedJson && (
            <button
              type="button"
              onClick={onSaveLoadedJson}
              title="Download this processed resume as JSON so you never need to re-run the LLM"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Save Loaded JSON</span>
            </button>
          )}
        </div>
      </div>

      {tab === 'gaps' ? (
        <div className="mt-5 max-w-3xl space-y-3">
          {questions.length > 0 && (
            <p className="text-xs text-slate-500">
              Every visible template section is checked fresh each time you reopen this resume. Items skipped here only stay hidden during the current session.
            </p>
          )}
          {openQuestions.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white px-6 py-12 text-center">
              <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-600" />
              <p className="mt-3 text-sm font-semibold text-slate-900">
                {skippedQuestionIds.length > 0
                  ? 'All remaining details skipped for this session'
                  : 'All template details are addressed'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {skippedQuestionIds.length > 0
                  ? `${skippedQuestionIds.length} skipped ${skippedQuestionIds.length === 1 ? 'item' : 'items'} will be re-checked before publishing and the next time you open this resume.`
                  : 'No unanswered questions remain. Continue to Template & Layout to arrange sections and inspect the live resume preview.'}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {skippedQuestionIds.length > 0 && (
                  <button
                    type="button"
                    onClick={onRestoreSkipped}
                    className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Revisit {skippedQuestionIds.length} skipped
                  </button>
                )}
                <button
                  type="button"
                  onClick={onContinue}
                  className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <span>Open Template Preview</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : (
            openQuestions.map((q) => {
              const value = draftAnswers[q.id] ?? '';
              return (
                <div
                  key={q.id}
                  className="rounded-lg border border-slate-200 bg-white p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-medium text-slate-500">
                      {SECTION_META[q.sectionKey].label} · {q.label}
                    </p>
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-slate-900">
                    {q.prompt}
                  </p>
                  <div className="mt-3">
                    {q.inputType === 'textarea' ? (
                      <textarea
                        rows={3}
                        value={value}
                        onChange={(e) =>
                          setDraftAnswers((prev) => ({
                            ...prev,
                            [q.id]: e.target.value,
                          }))
                        }
                        placeholder={q.placeholder}
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                      />
                    ) : (
                      <input
                        type="text"
                        value={value}
                        onChange={(e) =>
                          setDraftAnswers((prev) => ({
                            ...prev,
                            [q.id]: e.target.value,
                          }))
                        }
                        placeholder={q.placeholder}
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                      />
                    )}
                  </div>
                  <div className="mt-3 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => onSkipQuestion(q.id)}
                      className="rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                    >
                      Skip (leave blank)
                    </button>
                    <button
                      type="button"
                      disabled={!value.trim()}
                      onClick={() => {
                        onAnswerQuestion(q, value);
                        setDraftAnswers((prev) => {
                          const copy = { ...prev };
                          delete copy[q.id];
                          return copy;
                        });
                      }}
                      className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
                    >
                      Save Answer
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          {questions.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
              <div className="flex items-center gap-2.5 text-xs text-amber-950">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" />
                <span className="tabular-nums">
                  {openQuestions.length > 0 ? (
                    <>
                      <strong>{openQuestions.length}</strong> missing{' '}
                      {openQuestions.length === 1 ? 'detail' : 'details'} detected
                      {skippedQuestionIds.length > 0
                        ? ` (${skippedQuestionIds.length} more skipped this session)`
                        : ''}
                      . Review before moving to Template &amp; Publish.
                    </>
                  ) : (
                    <>
                      <strong>{skippedQuestionIds.length}</strong>{' '}
                      {skippedQuestionIds.length === 1 ? 'detail was' : 'details were'}{' '}
                      skipped this session and will be re-checked on reopen.
                    </>
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (openQuestions.length === 0) onRestoreSkipped();
                  setTab('gaps');
                }}
                className="rounded-md border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100/50 transition-colors"
              >
                {openQuestions.length > 0
                  ? `Answer Missing Details (${openQuestions.length})`
                  : `Revisit Skipped (${skippedQuestionIds.length})`}
              </button>
            </div>
          )}
          <div className="grid gap-5 lg:grid-cols-[190px_1fr_1.15fr]">
          {/* Section picker */}
          <aside className="flex lg:flex-col gap-1 overflow-x-auto pb-1">
            {SECTION_ORDER.map((key) => {
              const secOpenCount = openQuestions.filter(
                (q) => q.sectionKey === key
              ).length;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveSection(key)}
                  className={`flex items-center justify-between gap-2 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    activeSection === key
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-200/60'
                  }`}
                >
                  <span>{SECTION_META[key].label}</span>
                  {secOpenCount > 0 && (
                    <span
                      className={`text-[11px] tabular-nums ${
                        activeSection === key ? 'text-amber-300' : 'text-amber-700'
                      }`}
                    >
                      {secOpenCount}
                    </span>
                  )}
                </button>
              );
            })}
          </aside>

          {/* Left: Verbatim original source text */}
          <section className="flex flex-col rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div>
                <h2 className="text-xs font-semibold text-slate-900">
                  Original Text
                </h2>
                <p className="text-[11px] text-slate-500">
                  {SECTION_META[activeSection].label} source block
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {reprocessingSection === activeSection && onCancelReprocess && (
                  <button
                    type="button"
                    onClick={() => onCancelReprocess(activeSection)}
                    className="inline-flex items-center gap-1 rounded-md border border-red-300 bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-800 hover:bg-red-100 transition-colors"
                  >
                    <span>Cancel</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={reprocessingSection === activeSection}
                  onClick={() => onReprocessSection(activeSection)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {reprocessingSection === activeSection ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3 w-3" />
                  )}
                  <span>Re-process</span>
                </button>
              </div>
            </div>
            <div className="flex-1 p-4 bg-slate-50/40 max-h-[640px] overflow-y-auto">
              {originalText ? (
                <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-700">
                  {originalText}
                </pre>
              ) : (
                <p className="text-xs text-slate-400">
                  No original text was assigned to this section during Step 2. You can still add structured entries manually on the right.
                </p>
              )}
            </div>
          </section>

          {/* Right: Editable structured fields */}
          <section className="flex flex-col rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div>
                <h2 className="text-xs font-semibold text-slate-900">
                  Structured Result (Editable)
                </h2>
                <p className="text-[11px] text-slate-500">
                  {SECTION_META[activeSection].description}
                </p>
              </div>
            </div>

            <div className="flex-1 p-4 space-y-4 max-h-[640px] overflow-y-auto">
              {activeSection === 'contact' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      ['fullName', 'Full Name'],
                      ['headline', 'Headline / Target Title'],
                      ['email', 'Email'],
                      ['phone', 'Phone'],
                      ['location', 'Location'],
                      ['linkedin', 'LinkedIn'],
                      ['github', 'GitHub'],
                      ['website', 'Website / Portfolio'],
                    ] as const
                  ).map(([field, label]) => (
                    <div key={field} className="space-y-1">
                      <label className="block text-[11px] font-medium text-slate-600">
                        {label}
                      </label>
                      <input
                        type="text"
                        value={resumeData.contact[field] ?? ''}
                        placeholder="Not provided"
                        onChange={(e) =>
                          patch((d) => {
                            d.contact[field] = e.target.value.trim()
                              ? e.target.value
                              : null;
                          })
                        }
                        className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                  ))}
                  <div className="space-y-1 sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-600">
                      Other Links (one per line)
                    </label>
                    <textarea
                      rows={2}
                      value={resumeData.contact.otherLinks.join('\n')}
                      onChange={(e) =>
                        patch((d) => {
                          d.contact.otherLinks = e.target.value
                            .split('\n')
                            .map((s) => s.trim())
                            .filter(Boolean);
                        })
                      }
                      className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {activeSection === 'summary' && (
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-medium text-slate-600">
                    Career Profile (3–4 lines)
                  </label>
                  <textarea
                    rows={6}
                    value={resumeData.summary.text ?? ''}
                    placeholder="No summary extracted yet."
                    onChange={(e) =>
                      patch((d) => {
                        d.summary.text = e.target.value.trim()
                          ? e.target.value
                          : null;
                      })
                    }
                    className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm leading-relaxed text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
              )}

              {activeSection === 'skills' && (
                <div className="space-y-3">
                  {resumeData.skills.groups.map((group, idx) => (
                    <div
                      key={idx}
                      className="rounded-md border border-slate-200 p-3 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={group.category}
                          placeholder="Category name"
                          onChange={(e) =>
                            patch((d) => {
                              d.skills.groups[idx].category = e.target.value;
                            })
                          }
                          className="flex-1 rounded border border-slate-200 px-2 py-1 text-xs font-medium text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            patch((d) => {
                              d.skills.groups.splice(idx, 1);
                            })
                          }
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={group.items.join(', ')}
                        placeholder="Comma-separated skills"
                        onChange={(e) =>
                          patch((d) => {
                            d.skills.groups[idx].items = e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean);
                          })
                        }
                        className="w-full rounded border border-slate-200 px-2 py-1.5 text-xs text-slate-800 focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      patch((d) => {
                        d.skills.groups.push({
                          category: 'New Group',
                          items: [],
                        });
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add skill group</span>
                  </button>
                </div>
              )}

              {activeSection === 'experience' && (
                <div className="space-y-4">
                  {resumeData.experience.items.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-md border border-slate-200 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                          Role #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            patch((d) => {
                              d.experience.items.splice(idx, 1);
                            })
                          }
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {(() => {
                        const { start, end } = splitDateRange(item.dates);
                        const isLatestOrCurrent =
                          idx === 0 || /present|current|now|ongoing/i.test(end);
                        return (
                          <div className="grid gap-2 sm:grid-cols-2">
                            <div className="space-y-1">
                              <label className="block text-[10.5px] font-medium text-slate-500">
                                Company
                              </label>
                              <input
                                type="text"
                                value={item.company ?? ''}
                                placeholder="Company"
                                onChange={(e) =>
                                  patch((d) => {
                                    d.experience.items[idx].company =
                                      e.target.value || null;
                                  })
                                }
                                className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="block text-[10.5px] font-medium text-slate-500">
                                Role / Title
                              </label>
                              <input
                                type="text"
                                value={item.role ?? ''}
                                placeholder="Role / Title"
                                onChange={(e) =>
                                  patch((d) => {
                                    d.experience.items[idx].role =
                                      e.target.value || null;
                                  })
                                }
                                className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="block text-[10.5px] font-medium text-slate-500">
                                Start date
                              </label>
                              <input
                                type="text"
                                value={start}
                                placeholder="e.g. Jan 2022"
                                onChange={(e) =>
                                  patch((d) => {
                                    d.experience.items[idx].dates = joinDateRange(
                                      e.target.value,
                                      end
                                    );
                                  })
                                }
                                className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                              />
                            </div>
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <label className="block text-[10.5px] font-medium text-slate-500">
                                  {isLatestOrCurrent
                                    ? 'Last working date (End)'
                                    : 'End date'}
                                </label>
                                <button
                                  type="button"
                                  onClick={() =>
                                    patch((d) => {
                                      d.experience.items[idx].dates = joinDateRange(
                                        start,
                                        'Present'
                                      );
                                    })
                                  }
                                  className="text-[10px] font-medium text-blue-700 hover:text-blue-900"
                                >
                                  Set Present
                                </button>
                              </div>
                              <input
                                type="text"
                                value={end}
                                placeholder="e.g. Present or Dec 2026"
                                onChange={(e) =>
                                  patch((d) => {
                                    d.experience.items[idx].dates = joinDateRange(
                                      start,
                                      e.target.value
                                    );
                                  })
                                }
                                className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                              />
                            </div>
                            <div className="space-y-1 sm:col-span-2">
                              <label className="block text-[10.5px] font-medium text-slate-500">
                                Location
                              </label>
                              <input
                                type="text"
                                value={item.location ?? ''}
                                placeholder="Location"
                                onChange={(e) =>
                                  patch((d) => {
                                    d.experience.items[idx].location =
                                      e.target.value || null;
                                  })
                                }
                                className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                              />
                            </div>
                          </div>
                        );
                      })()}
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-slate-600">
                          Action Bullets (one per line)
                        </label>
                        <textarea
                          rows={4}
                          value={item.bullets.join('\n')}
                          onChange={(e) =>
                            patch((d) => {
                              d.experience.items[idx].bullets = e.target.value
                                .split('\n')
                                .map((s) => s.trim())
                                .filter(Boolean);
                            })
                          }
                          className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs leading-relaxed text-slate-800 focus:border-slate-900 focus:outline-none"
                        />
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      patch((d) => {
                        d.experience.items.push({
                          company: null,
                          role: null,
                          dates: null,
                          location: null,
                          bullets: [],
                        });
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add experience entry</span>
                  </button>
                </div>
              )}

              {activeSection === 'projects' && (
                <div className="space-y-4">
                  {onScanProjects && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
                      <span className="text-[11px] text-slate-600">
                        {scanMsg || 'Scan your full uploaded resume for Project Summary or labeled project blocks.'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const res = onScanProjects();
                          setScanMsg(
                            res.found > 0
                              ? `Found ${res.found} project ${res.found === 1 ? 'entry' : 'entries'} from your document — review and edit below.`
                              : 'No labeled project blocks detected. Use "Add project" below or paste a list in Step 5.'
                          );
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-100 shrink-0"
                      >
                        <ScanSearch className="h-3.5 w-3.5 text-slate-600" />
                        <span>Scan Document</span>
                      </button>
                    </div>
                  )}
                  {resumeData.projects.items.length >= 2 && (
                    <div className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2">
                      <span className="text-[11px] text-slate-600">
                        Order projects chronologically using each project&apos;s year/date range.
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          patch((d) => {
                            d.projects.items = sortProjectsByTimeline(d.projects.items);
                          })
                        }
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-100 shrink-0"
                      >
                        Sort by date
                      </button>
                    </div>
                  )}
                  {resumeData.projects.items.map((proj, idx) => (
                    <div
                      key={idx}
                      className="rounded-md border border-slate-200 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                          Project #{idx + 1}
                        </span>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() =>
                              patch((d) => {
                                const tmp = d.projects.items[idx - 1];
                                d.projects.items[idx - 1] = d.projects.items[idx];
                                d.projects.items[idx] = tmp;
                              })
                            }
                            aria-label="Move project up"
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === resumeData.projects.items.length - 1}
                            onClick={() =>
                              patch((d) => {
                                const tmp = d.projects.items[idx + 1];
                                d.projects.items[idx + 1] = d.projects.items[idx];
                                d.projects.items[idx] = tmp;
                              })
                            }
                            aria-label="Move project down"
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              patch((d) => {
                                d.projects.items.splice(idx, 1);
                              })
                            }
                            aria-label="Delete project"
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={proj.name ?? ''}
                          placeholder="Project name"
                          onChange={(e) =>
                            patch((d) => {
                              d.projects.items[idx].name =
                                e.target.value || null;
                            })
                          }
                          className="rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none sm:col-span-2"
                        />
                        <input
                          type="text"
                          value={proj.domain ?? ''}
                          placeholder="Domain (e.g. FinTech)"
                          onChange={(e) =>
                            patch((d) => {
                              d.projects.items[idx].domain =
                                e.target.value || null;
                            })
                          }
                          className="rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={proj.role ?? ''}
                          placeholder="Your role"
                          onChange={(e) =>
                            patch((d) => {
                              d.projects.items[idx].role =
                                e.target.value || null;
                            })
                          }
                          className="rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={proj.dates ?? ''}
                          placeholder="Dates / Year (e.g. 2022 – 2024)"
                          onChange={(e) =>
                            patch((d) => {
                              d.projects.items[idx].dates =
                                e.target.value || null;
                            })
                          }
                          className="rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none sm:col-span-2"
                        />
                      </div>
                      <input
                        type="text"
                        value={proj.techStack.join(', ')}
                        placeholder="Tech stack (comma-separated)"
                        onChange={(e) =>
                          patch((d) => {
                            d.projects.items[idx].techStack = e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean);
                          })
                        }
                        className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                      <textarea
                        rows={3}
                        value={proj.responsibilities.join('\n')}
                        placeholder="Responsibilities (one per line)"
                        onChange={(e) =>
                          patch((d) => {
                            d.projects.items[idx].responsibilities =
                              e.target.value
                                .split('\n')
                                .map((s) => s.trim())
                                .filter(Boolean);
                          })
                        }
                        className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 focus:border-slate-900 focus:outline-none"
                      />
                      <textarea
                        rows={2}
                        value={proj.outcomes.join('\n')}
                        placeholder="Outcomes (one per line)"
                        onChange={(e) =>
                          patch((d) => {
                            d.projects.items[idx].outcomes = e.target.value
                              .split('\n')
                              .map((s) => s.trim())
                              .filter(Boolean);
                          })
                        }
                        className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      patch((d) => {
                        d.projects.items.push({
                          name: null,
                          domain: null,
                          role: null,
                          dates: null,
                          techStack: [],
                          responsibilities: [],
                          outcomes: [],
                        });
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add project</span>
                  </button>
                </div>
              )}

              {activeSection === 'education' && (
                <div className="space-y-3">
                  {resumeData.education.items.map((edu, idx) => (
                    <div
                      key={idx}
                      className="rounded-md border border-slate-200 p-3 space-y-2"
                    >
                      <div className="flex justify-between items-center">
                        <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                          Education #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            patch((d) => {
                              d.education.items.splice(idx, 1);
                            })
                          }
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={edu.institution ?? ''}
                          placeholder="Institution"
                          onChange={(e) =>
                            patch((d) => {
                              d.education.items[idx].institution =
                                e.target.value || null;
                            })
                          }
                          className="rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={edu.degree ?? ''}
                          placeholder="Degree"
                          onChange={(e) =>
                            patch((d) => {
                              d.education.items[idx].degree =
                                e.target.value || null;
                            })
                          }
                          className="rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={edu.dates ?? ''}
                          placeholder="Dates"
                          onChange={(e) =>
                            patch((d) => {
                              d.education.items[idx].dates =
                                e.target.value || null;
                            })
                          }
                          className="rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={edu.location ?? ''}
                          placeholder="Location"
                          onChange={(e) =>
                            patch((d) => {
                              d.education.items[idx].location =
                                e.target.value || null;
                            })
                          }
                          className="rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={edu.details.join('\n')}
                        placeholder="Honors, GPA, thesis (one per line)"
                        onChange={(e) =>
                          patch((d) => {
                            d.education.items[idx].details = e.target.value
                              .split('\n')
                              .map((s) => s.trim())
                              .filter(Boolean);
                          })
                        }
                        className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      patch((d) => {
                        d.education.items.push({
                          institution: null,
                          degree: null,
                          dates: null,
                          location: null,
                          details: [],
                        });
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add education</span>
                  </button>
                </div>
              )}

              {activeSection === 'certifications' && (
                <div className="space-y-3">
                  {resumeData.certifications.items.map((cert, idx) => (
                    <div
                      key={idx}
                      className="rounded-md border border-slate-200 p-3 space-y-2"
                    >
                      <div className="flex justify-between items-center">
                        <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                          Certification #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            patch((d) => {
                              d.certifications.items.splice(idx, 1);
                            })
                          }
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={cert.name ?? ''}
                          placeholder="Certification name"
                          onChange={(e) =>
                            patch((d) => {
                              d.certifications.items[idx].name =
                                e.target.value || null;
                            })
                          }
                          className="rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 sm:col-span-2 focus:border-slate-900 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={cert.issuer ?? ''}
                          placeholder="Issuer"
                          onChange={(e) =>
                            patch((d) => {
                              d.certifications.items[idx].issuer =
                                e.target.value || null;
                            })
                          }
                          className="rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={cert.date ?? ''}
                          placeholder="Date"
                          onChange={(e) =>
                            patch((d) => {
                              d.certifications.items[idx].date =
                                e.target.value || null;
                            })
                          }
                          className="rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={cert.credentialId ?? ''}
                          placeholder="Credential ID (optional)"
                          onChange={(e) =>
                            patch((d) => {
                              d.certifications.items[idx].credentialId =
                                e.target.value || null;
                            })
                          }
                          className="rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 sm:col-span-2 focus:border-slate-900 focus:outline-none"
                        />
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      patch((d) => {
                        d.certifications.items.push({
                          name: null,
                          issuer: null,
                          date: null,
                          credentialId: null,
                        });
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add certification</span>
                  </button>
                </div>
              )}

              {activeSection === 'awards' && (
                <div className="space-y-3">
                  {(resumeData.awards?.items || []).map((award, idx) => (
                    <div
                      key={idx}
                      className="rounded-md border border-slate-200 p-3 space-y-2"
                    >
                      <div className="flex justify-between items-center">
                        <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                          Award / Recognition #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            patch((d) => {
                              d.awards.items.splice(idx, 1);
                            })
                          }
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={award.title ?? ''}
                          placeholder="Award or recognition title"
                          onChange={(e) =>
                            patch((d) => {
                              d.awards.items[idx].title =
                                e.target.value || null;
                            })
                          }
                          className="rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 sm:col-span-2 focus:border-slate-900 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={award.issuer ?? ''}
                          placeholder="Organization / Client / Issuer"
                          onChange={(e) =>
                            patch((d) => {
                              d.awards.items[idx].issuer =
                                e.target.value || null;
                            })
                          }
                          className="rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={award.date ?? ''}
                          placeholder="Year / Date"
                          onChange={(e) =>
                            patch((d) => {
                              d.awards.items[idx].date = e.target.value || null;
                            })
                          }
                          className="rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={award.details ?? ''}
                          placeholder="Short citation / context (optional)"
                          onChange={(e) =>
                            patch((d) => {
                              d.awards.items[idx].details =
                                e.target.value || null;
                            })
                          }
                          className="rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 sm:col-span-2 focus:border-slate-900 focus:outline-none"
                        />
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      patch((d) => {
                        if (!d.awards) d.awards = { items: [] };
                        d.awards.items.push({
                          title: null,
                          issuer: null,
                          date: null,
                          details: null,
                        });
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add award / recognition</span>
                  </button>
                </div>
              )}

              {activeSection === 'other' && (
                <div className="space-y-3">
                  {resumeData.other.items.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-md border border-slate-200 p-3 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={item.title ?? ''}
                          placeholder="Heading (e.g. Languages, Awards)"
                          onChange={(e) =>
                            patch((d) => {
                              d.other.items[idx].title = e.target.value || null;
                            })
                          }
                          className="flex-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            patch((d) => {
                              d.other.items.splice(idx, 1);
                            })
                          }
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={item.items.join('\n')}
                        placeholder="Items (one per line)"
                        onChange={(e) =>
                          patch((d) => {
                            d.other.items[idx].items = e.target.value
                              .split('\n')
                              .map((s) => s.trim())
                              .filter(Boolean);
                          })
                        }
                        className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      patch((d) => {
                        d.other.items.push({ title: null, items: [] });
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add entry</span>
                  </button>
                </div>
              )}
            </div>
          </section>
          </div>
        </div>
      )}
    </div>
  );
}
