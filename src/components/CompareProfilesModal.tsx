import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ExternalLink,
  Loader2,
  RefreshCw,
  Undo2,
  X,
} from 'lucide-react';
import {
  TEMPLATE_DEFINITIONS,
  type CachedResumeRecord,
  type ProjectItem,
  type ResumeData,
  type SectionKey,
} from '@/src/types/resume';
import {
  copyResumeDataToProfile,
  deleteCachedResume,
  loadProfileSnapshot,
  restoreCachedResume,
  type ProfileSnapshot,
} from '@/src/lib/db';
import {
  PROFILE_DEFINITIONS,
  PROFILE_ORDER,
  buildProfileUrl,
  type ProfileId,
} from '@/src/lib/profiles';

interface CompareProfilesModalProps {
  open: boolean;
  activeProfile: ProfileId;
  onClose: () => void;
  onProfileDataUpdated?: (
    profileId: ProfileId,
    record: CachedResumeRecord,
    touchedSection?: SectionKey
  ) => void;
  onProfileDataReverted?: (
    profileId: ProfileId,
    targetFileHash: string,
    restoredRecord: CachedResumeRecord | null
  ) => void;
}

type CopyableSection = Exclude<SectionKey, 'other'>;

interface LatestResumeInfo {
  data: ResumeData | null;
  sourceLabel: string | null;
  fileName: string | null;
  timestamp: number | null;
  templateName: string | null;
}

interface UndoEntry {
  profileId: ProfileId;
  targetFileHash: string;
  previousDraft: CachedResumeRecord | null;
  description: string;
}

interface NoticeState {
  tone: 'success' | 'error';
  text: string;
}

function getTemplateLabel(templateId?: string | null): string | null {
  if (!templateId) return null;
  return TEMPLATE_DEFINITIONS.find((t) => t.id === templateId)?.name || templateId;
}

function getLatestResume(snapshot: ProfileSnapshot | undefined): LatestResumeInfo {
  if (!snapshot) {
    return {
      data: null,
      sourceLabel: null,
      fileName: null,
      timestamp: null,
      templateName: null,
    };
  }
  const pub = snapshot.latestPublished;
  const draft = snapshot.latestDraft;
  if (pub && (!draft || pub.publishedAt >= draft.updatedAt)) {
    return {
      data: pub.resumeData,
      sourceLabel: `Published v${pub.version} (${pub.format.toUpperCase()})`,
      fileName: pub.fileName,
      timestamp: pub.publishedAt,
      templateName: getTemplateLabel(pub.templateId),
    };
  }
  if (draft) {
    return {
      data: draft.resumeData,
      sourceLabel: 'Latest Draft',
      fileName: draft.fileName,
      timestamp: draft.updatedAt,
      templateName: getTemplateLabel(draft.selectedTemplate),
    };
  }
  return {
    data: null,
    sourceLabel: null,
    fileName: null,
    timestamp: null,
    templateName: null,
  };
}

function normalizeProjectName(name?: string | null): string {
  return (name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function sectionsDiffer(
  a: ResumeData | null,
  b: ResumeData | null,
  section: CopyableSection
): boolean {
  if (!a || !b) return false;
  return JSON.stringify(a[section] ?? null) !== JSON.stringify(b[section] ?? null);
}

function countMetrics(data: ResumeData | null) {
  if (!data) {
    return {
      summaryWords: 0,
      skillsCount: 0,
      experienceCount: 0,
      bulletCount: 0,
      projectCount: 0,
      educationCount: 0,
      certCount: 0,
      awardsCount: 0,
    };
  }
  const summaryWords = data.summary.text
    ? data.summary.text.trim().split(/\s+/).filter(Boolean).length
    : 0;
  const skillsCount = data.skills.groups.reduce(
    (sum, g) => sum + g.items.length,
    0
  );
  const bulletCount = data.experience.items.reduce(
    (sum, it) => sum + it.bullets.length,
    0
  );
  return {
    summaryWords,
    skillsCount,
    experienceCount: data.experience.items.length,
    bulletCount,
    projectCount: data.projects.items.length,
    educationCount: data.education.items.length,
    certCount: data.certifications.items.length,
    awardsCount: data.awards?.items?.length ?? 0,
  };
}

function SectionActionBar({
  side,
  label,
  isDifferent,
  showDiffBadge,
  canCopy,
  busy,
  copyLabel,
  disabledTitle,
  tooltip,
  onCopy,
}: {
  side: 'left' | 'right';
  label: string;
  isDifferent: boolean;
  showDiffBadge: boolean;
  canCopy: boolean;
  busy: boolean;
  copyLabel: string;
  disabledTitle: string;
  tooltip: string;
  onCopy: () => void;
}) {
  const ArrowIcon = side === 'left' ? ArrowRight : ArrowLeft;
  const button = (
    <button
      type="button"
      onClick={onCopy}
      disabled={!canCopy || busy}
      title={canCopy ? tooltip : disabledTitle}
      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10.5px] font-medium text-slate-700 hover:border-slate-900 hover:bg-slate-900 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 transition-colors shrink-0"
    >
      {side === 'right' && <ArrowIcon className="h-3 w-3" />}
      <span>{copyLabel}</span>
      {side === 'left' && <ArrowIcon className="h-3 w-3" />}
    </button>
  );

  return (
    <div className="flex items-center justify-between gap-2">
      {side === 'right' ? button : (
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {label}
          </h3>
          {showDiffBadge && (
            <span
              className={`rounded px-1.5 py-0.5 text-[9.5px] font-medium ${
                isDifferent
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              {isDifferent ? 'Differs' : 'Same'}
            </span>
          )}
        </div>
      )}
      {side === 'left' ? button : (
        <div className="flex items-center gap-2 min-w-0 justify-end">
          {showDiffBadge && (
            <span
              className={`rounded px-1.5 py-0.5 text-[9.5px] font-medium ${
                isDifferent
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              {isDifferent ? 'Differs' : 'Same'}
            </span>
          )}
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {label}
          </h3>
        </div>
      )}
    </div>
  );
}

function ProfileColumn({
  side,
  profileId,
  otherProfileId,
  snapshot,
  otherSnapshot,
  busyKey,
  openProjectPickerKey,
  onToggleProjectPicker,
  onChangeProfile,
  onCopySection,
  onCopyProject,
}: {
  side: 'left' | 'right';
  profileId: ProfileId;
  otherProfileId: ProfileId;
  snapshot: ProfileSnapshot | undefined;
  otherSnapshot: ProfileSnapshot | undefined;
  busyKey: string | null;
  openProjectPickerKey: string | null;
  onToggleProjectPicker: (key: string | null) => void;
  onChangeProfile: (next: ProfileId) => void;
  onCopySection: (
    sourceProfile: ProfileId,
    targetProfile: ProfileId,
    section: CopyableSection
  ) => void;
  onCopyProject: (
    sourceProfile: ProfileId,
    targetProfile: ProfileId,
    project: ProjectItem,
    sourceIndex: number,
    replaceTargetIndex: number | 'append'
  ) => void;
}) {
  const def = PROFILE_DEFINITIONS[profileId];
  const otherDef = PROFILE_DEFINITIONS[otherProfileId];
  const latest = getLatestResume(snapshot);
  const otherLatest = getLatestResume(otherSnapshot);
  const metrics = countMetrics(latest.data);
  const modelLabel = snapshot
    ? snapshot.settings.mockMode
      ? 'Mock LLM mode'
      : snapshot.settings.model || 'llama3.1'
    : '—';

  const sameProfile = profileId === otherProfileId;
  const canCopy = !sameProfile && Boolean(latest.data) && Boolean(otherLatest.data);
  const showDiffBadge = !sameProfile && Boolean(latest.data) && Boolean(otherLatest.data);
  const disabledTitle = sameProfile
    ? 'Select two different profiles to copy data'
    : `Process or load a resume in ${otherDef.label} first`;
  const arrowChar = side === 'left' ? '→' : '←';

  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden min-w-0">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${def.dotClass}`} />
          <select
            value={profileId}
            onChange={(e) => onChangeProfile(e.target.value as ProfileId)}
            aria-label={`Select ${side} profile to compare`}
            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
          >
            {PROFILE_ORDER.map((pid) => (
              <option key={pid} value={pid}>
                {PROFILE_DEFINITIONS[pid].label}
              </option>
            ))}
          </select>
          <span className="truncate font-mono text-[11px] text-slate-500">
            {modelLabel}
          </span>
        </div>
        <a
          href={buildProfileUrl(profileId)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 shrink-0"
        >
          <span>Open tab</span>
          <ExternalLink className="h-3 w-3 opacity-60" />
        </a>
      </div>

      {!latest.data ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
          <p className="text-sm font-medium text-slate-800">
            No resume in {def.label} yet
          </p>
          <p className="mt-1 max-w-xs text-xs text-slate-500">
            Switch to {def.label} or open it in a new tab, configure its LLM engine, and process a resume to compare here.
          </p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-slate-700">{latest.sourceLabel}</span>
                {latest.templateName && (
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                    Template: {latest.templateName}
                  </span>
                )}
              </div>
              {latest.timestamp && (
                <span>{new Date(latest.timestamp).toLocaleString()}</span>
              )}
            </div>
            {latest.fileName && (
              <p className="truncate text-[11px] font-mono text-slate-500">
                {latest.fileName}
              </p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {[
              { label: 'Summary words', val: metrics.summaryWords },
              { label: 'Skills', val: metrics.skillsCount },
              { label: 'Roles', val: metrics.experienceCount },
              { label: 'Bullets', val: metrics.bulletCount },
              { label: 'Projects', val: metrics.projectCount },
            ].map((m) => (
              <div
                key={m.label}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-center"
              >
                <p className="text-sm font-bold text-slate-900">{m.val}</p>
                <p className="text-[10px] text-slate-500">{m.label}</p>
              </div>
            ))}
          </div>

          <section className="space-y-1.5 border-t border-slate-100 pt-3">
            <SectionActionBar
              side={side}
              label="Candidate"
              isDifferent={sectionsDiffer(latest.data, otherLatest.data, 'contact')}
              showDiffBadge={showDiffBadge}
              canCopy={canCopy}
              busy={busyKey !== null}
              copyLabel="Copy"
              disabledTitle={disabledTitle}
              tooltip={`Overwrite Candidate contact data in ${otherDef.label} (keeps ${otherDef.label}'s photo & template)`}
              onCopy={() => onCopySection(profileId, otherProfileId, 'contact')}
            />
            <p className="text-sm font-bold text-slate-900">
              {latest.data.contact.fullName || 'Untitled'}
            </p>
            {latest.data.contact.headline && (
              <p className="text-xs text-slate-600">{latest.data.contact.headline}</p>
            )}
          </section>

          <section className="space-y-1.5 border-t border-slate-100 pt-3">
            <SectionActionBar
              side={side}
              label="Summary"
              isDifferent={sectionsDiffer(latest.data, otherLatest.data, 'summary')}
              showDiffBadge={showDiffBadge}
              canCopy={canCopy}
              busy={busyKey !== null}
              copyLabel="Copy"
              disabledTitle={disabledTitle}
              tooltip={`Overwrite Summary data in ${otherDef.label}`}
              onCopy={() => onCopySection(profileId, otherProfileId, 'summary')}
            />
            <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-line">
              {latest.data.summary.text || '—'}
            </p>
          </section>

          <section className="space-y-1.5 border-t border-slate-100 pt-3">
            <SectionActionBar
              side={side}
              label={`Skills (${metrics.skillsCount})`}
              isDifferent={sectionsDiffer(latest.data, otherLatest.data, 'skills')}
              showDiffBadge={showDiffBadge}
              canCopy={canCopy}
              busy={busyKey !== null}
              copyLabel="Copy"
              disabledTitle={disabledTitle}
              tooltip={`Overwrite Skills data in ${otherDef.label}`}
              onCopy={() => onCopySection(profileId, otherProfileId, 'skills')}
            />
            {latest.data.skills.groups.length === 0 ? (
              <p className="text-xs text-slate-400">—</p>
            ) : (
              <div className="space-y-1.5">
                {latest.data.skills.groups.map((g, gi) => (
                  <div key={gi} className="text-xs leading-snug text-slate-700">
                    <span className="font-semibold text-slate-900">{g.category}:</span>{' '}
                    {g.items.join(', ')}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-2 border-t border-slate-100 pt-3">
            <SectionActionBar
              side={side}
              label={`Experience (${metrics.experienceCount} roles · ${metrics.bulletCount} bullets)`}
              isDifferent={sectionsDiffer(latest.data, otherLatest.data, 'experience')}
              showDiffBadge={showDiffBadge}
              canCopy={canCopy}
              busy={busyKey !== null}
              copyLabel="Copy"
              disabledTitle={disabledTitle}
              tooltip={`Overwrite Experience data in ${otherDef.label}`}
              onCopy={() => onCopySection(profileId, otherProfileId, 'experience')}
            />
            {latest.data.experience.items.length === 0 ? (
              <p className="text-xs text-slate-400">—</p>
            ) : (
              <div className="space-y-2.5">
                {latest.data.experience.items.map((exp, ei) => (
                  <div
                    key={ei}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-1"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900">
                        {exp.role || 'Role'} {exp.company ? `· ${exp.company}` : ''}
                      </p>
                      {exp.dates && (
                        <span className="text-[10px] text-slate-500 shrink-0">
                          {exp.dates}
                        </span>
                      )}
                    </div>
                    {exp.bullets.length > 0 && (
                      <ul className="list-disc space-y-0.5 pl-4 text-[11px] leading-snug text-slate-700">
                        {exp.bullets.map((b, bi) => (
                          <li key={bi}>{b}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-2 border-t border-slate-100 pt-3">
            <SectionActionBar
              side={side}
              label={`Projects (${metrics.projectCount})`}
              isDifferent={sectionsDiffer(latest.data, otherLatest.data, 'projects')}
              showDiffBadge={showDiffBadge}
              canCopy={canCopy}
              busy={busyKey !== null}
              copyLabel="Overwrite all"
              disabledTitle={disabledTitle}
              tooltip={`Overwrite entire Projects section in ${otherDef.label} with these ${metrics.projectCount} project(s)`}
              onCopy={() => onCopySection(profileId, otherProfileId, 'projects')}
            />
            {latest.data.projects.items.length === 0 ? (
              <p className="text-xs text-slate-400">—</p>
            ) : (
              <div className="space-y-2">
                {latest.data.projects.items.map((proj, pi) => {
                  const otherProjects = otherLatest.data?.projects.items || [];
                  const normalizedName = normalizeProjectName(proj.name);
                  const matchingTargetIdx =
                    normalizedName.length > 0
                      ? otherProjects.findIndex(
                          (op) => normalizeProjectName(op.name) === normalizedName
                        )
                      : -1;
                  const pickerKey = `${side}-${profileId}-${pi}`;
                  const isPickerOpen = openProjectPickerKey === pickerKey;
                  const needsSlotChoice =
                    matchingTargetIdx < 0 && otherProjects.length > 0;
                  const buttonLabel =
                    matchingTargetIdx >= 0
                      ? 'Replace'
                      : otherProjects.length === 0
                        ? 'Add'
                        : 'Copy';
                  const buttonTooltip =
                    matchingTargetIdx >= 0
                      ? `Replace "${otherProjects[matchingTargetIdx].name || `Project ${matchingTargetIdx + 1}`}" in ${otherDef.label}`
                      : otherProjects.length === 0
                        ? `Add this project to ${otherDef.label}`
                        : `Choose whether to add this project or replace an existing one in ${otherDef.label}`;

                  return (
                    <div
                      key={pi}
                      className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-900">
                          {pi + 1}. {proj.name || `Project ${pi + 1}`}
                        </p>
                        <button
                          type="button"
                          disabled={!canCopy || busyKey !== null}
                          title={canCopy ? buttonTooltip : disabledTitle}
                          onClick={() => {
                            if (matchingTargetIdx >= 0) {
                              onCopyProject(
                                profileId,
                                otherProfileId,
                                proj,
                                pi,
                                matchingTargetIdx
                              );
                            } else if (!needsSlotChoice) {
                              onCopyProject(
                                profileId,
                                otherProfileId,
                                proj,
                                pi,
                                'append'
                              );
                            } else {
                              onToggleProjectPicker(isPickerOpen ? null : pickerKey);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10.5px] font-medium text-slate-700 hover:border-slate-900 hover:bg-slate-900 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 transition-colors shrink-0"
                        >
                          {side === 'right' && <span>{arrowChar}</span>}
                          <span>{buttonLabel}</span>
                          {side === 'left' && <span>{arrowChar}</span>}
                        </button>
                      </div>

                      {isPickerOpen && canCopy && (
                        <div className="rounded-md border border-slate-300 bg-white p-2 space-y-1.5 shadow-sm">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[10.5px] font-semibold text-slate-700">
                              Copy to {otherDef.label}:
                            </p>
                            <button
                              type="button"
                              onClick={() => onToggleProjectPicker(null)}
                              className="text-[10px] text-slate-500 hover:text-slate-900"
                            >
                              Cancel
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onCopyProject(
                                profileId,
                                otherProfileId,
                                proj,
                                pi,
                                'append'
                              )
                            }
                            className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1 text-left text-[11px] font-medium text-slate-800 hover:border-slate-900 hover:bg-slate-900 hover:text-white transition-colors"
                          >
                            + Add as new project in {otherDef.label}
                          </button>
                          <div className="space-y-1 pt-0.5">
                            <p className="text-[10px] text-slate-500">
                              Or overwrite an existing project in {otherDef.label}:
                            </p>
                            {otherProjects.map((op, oi) => (
                              <button
                                key={oi}
                                type="button"
                                onClick={() =>
                                  onCopyProject(
                                    profileId,
                                    otherProfileId,
                                    proj,
                                    pi,
                                    oi
                                  )
                                }
                                className="w-full truncate rounded border border-slate-200 px-2 py-1 text-left text-[11px] text-slate-700 hover:border-amber-600 hover:bg-amber-50 hover:text-amber-900 transition-colors"
                              >
                                Replace #{oi + 1}: {op.name || `Project ${oi + 1}`}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {(proj.dates || proj.role || proj.domain) && (
                        <p className="text-[11px] text-slate-500">
                          {[proj.dates, proj.role, proj.domain].filter(Boolean).join(' · ')}
                        </p>
                      )}
                      {proj.techStack.length > 0 && (
                        <p className="text-[10.5px] font-mono text-slate-600">
                          {proj.techStack.join(' · ')}
                        </p>
                      )}
                      {proj.responsibilities.length > 0 && (
                        <div className="space-y-0.5">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                            Responsibilities
                          </p>
                          <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-slate-700">
                            {proj.responsibilities.map((r, ri) => (
                              <li key={ri}>{r}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {proj.outcomes.length > 0 && (
                        <div className="space-y-0.5">
                          {proj.responsibilities.length > 0 && (
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                              Outcomes
                            </p>
                          )}
                          <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-slate-700">
                            {proj.outcomes.map((o, oi) => (
                              <li key={oi}>{o}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="space-y-3 border-t border-slate-100 pt-3">
            <div className="space-y-1.5">
              <SectionActionBar
                side={side}
                label={`Education (${metrics.educationCount})`}
                isDifferent={sectionsDiffer(latest.data, otherLatest.data, 'education')}
                showDiffBadge={showDiffBadge}
                canCopy={canCopy}
                busy={busyKey !== null}
                copyLabel="Copy"
                disabledTitle={disabledTitle}
                tooltip={`Overwrite Education data in ${otherDef.label}`}
                onCopy={() => onCopySection(profileId, otherProfileId, 'education')}
              />
              <ul className="space-y-0.5 text-[11px] text-slate-700">
                {latest.data.education.items.length === 0 ? (
                  <li className="text-slate-400">—</li>
                ) : (
                  latest.data.education.items.map((edu, i) => (
                    <li key={i}>
                      {[edu.degree, edu.institution].filter(Boolean).join(' · ') || '—'}
                    </li>
                  ))
                )}
              </ul>
            </div>

            <div className="space-y-1.5 border-t border-slate-100 pt-2.5">
              <SectionActionBar
                side={side}
                label={`Certifications (${metrics.certCount})`}
                isDifferent={sectionsDiffer(
                  latest.data,
                  otherLatest.data,
                  'certifications'
                )}
                showDiffBadge={showDiffBadge}
                canCopy={canCopy}
                busy={busyKey !== null}
                copyLabel="Copy"
                disabledTitle={disabledTitle}
                tooltip={`Overwrite Certifications data in ${otherDef.label}`}
                onCopy={() =>
                  onCopySection(profileId, otherProfileId, 'certifications')
                }
              />
              <ul className="space-y-0.5 text-[11px] text-slate-700">
                {latest.data.certifications.items.length === 0 ? (
                  <li className="text-slate-400">—</li>
                ) : (
                  latest.data.certifications.items.map((cert, i) => (
                    <li key={i}>{cert.name || '—'}</li>
                  ))
                )}
              </ul>
            </div>

            <div className="space-y-1.5 border-t border-slate-100 pt-2.5">
              <SectionActionBar
                side={side}
                label={`Awards & Recognition (${metrics.awardsCount})`}
                isDifferent={sectionsDiffer(
                  latest.data,
                  otherLatest.data,
                  'awards'
                )}
                showDiffBadge={showDiffBadge}
                canCopy={canCopy}
                busy={busyKey !== null}
                copyLabel="Copy"
                disabledTitle={disabledTitle}
                tooltip={`Overwrite Awards & Recognition data in ${otherDef.label}`}
                onCopy={() =>
                  onCopySection(profileId, otherProfileId, 'awards')
                }
              />
              <ul className="space-y-0.5 text-[11px] text-slate-700">
                {(latest.data.awards?.items || []).length === 0 ? (
                  <li className="text-slate-400">—</li>
                ) : (
                  (latest.data.awards?.items || []).map((award, i) => (
                    <li key={i}>{award.title || '—'}</li>
                  ))
                )}
              </ul>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

const SECTION_LABELS: Record<CopyableSection, string> = {
  contact: 'Candidate',
  summary: 'Summary',
  skills: 'Skills',
  experience: 'Experience',
  projects: 'Projects',
  education: 'Education',
  certifications: 'Certifications',
  awards: 'Awards & Recognition',
};

export function CompareProfilesModal({
  open,
  activeProfile,
  onClose,
  onProfileDataUpdated,
  onProfileDataReverted,
}: CompareProfilesModalProps) {
  const [snapshots, setSnapshots] = useState<Partial<Record<ProfileId, ProfileSnapshot>>>(
    {}
  );
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [leftProfile, setLeftProfile] = useState<ProfileId>('strong');
  const [rightProfile, setRightProfile] = useState<ProfileId>('light');
  const [openProjectPickerKey, setOpenProjectPickerKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [lastUndo, setLastUndo] = useState<UndoEntry | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const results = await Promise.all(
        PROFILE_ORDER.map((pid) => loadProfileSnapshot(pid))
      );
      const next: Partial<Record<ProfileId, ProfileSnapshot>> = {};
      for (const snap of results) {
        next[snap.profileId] = snap;
      }
      setSnapshots(next);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setLeftProfile('strong');
    setRightProfile(activeProfile === 'strong' ? 'light' : activeProfile);
    setOpenProjectPickerKey(null);
    setNotice(null);
    setLastUndo(null);
    refresh();
  }, [open, activeProfile, refresh]);

  const handleCopySection = useCallback(
    async (
      sourceProfile: ProfileId,
      targetProfile: ProfileId,
      section: CopyableSection
    ) => {
      if (sourceProfile === targetProfile) return;
      const sourceSnap = snapshots[sourceProfile];
      const targetSnap = snapshots[targetProfile];
      const sourceData = getLatestResume(sourceSnap).data;
      const targetData = getLatestResume(targetSnap).data;
      if (!sourceData || !targetData || !targetSnap) return;

      const key = `section-${sourceProfile}-${targetProfile}-${section}`;
      setBusyKey(key);
      setOpenProjectPickerKey(null);
      try {
        // Copy only this section's JSON; preserve destination template, layout, photo & other sections.
        const nextResumeData: ResumeData = structuredClone(targetData);
        if (section === 'contact') {
          nextResumeData.contact = structuredClone(sourceData.contact);
        } else if (section === 'summary') {
          nextResumeData.summary = structuredClone(sourceData.summary);
        } else if (section === 'skills') {
          nextResumeData.skills = structuredClone(sourceData.skills);
        } else if (section === 'experience') {
          nextResumeData.experience = structuredClone(sourceData.experience);
        } else if (section === 'projects') {
          nextResumeData.projects = structuredClone(sourceData.projects);
        } else if (section === 'education') {
          nextResumeData.education = structuredClone(sourceData.education);
        } else if (section === 'certifications') {
          nextResumeData.certifications = structuredClone(sourceData.certifications);
        } else if (section === 'awards') {
          nextResumeData.awards = structuredClone(
            sourceData.awards ?? { items: [] }
          );
        }

        const result = await copyResumeDataToProfile(
          targetProfile,
          targetSnap,
          nextResumeData,
          section
        );

        const srcLabel = PROFILE_DEFINITIONS[sourceProfile].label;
        const dstLabel = PROFILE_DEFINITIONS[targetProfile].label;
        const extraDetail =
          section === 'projects'
            ? ` (${sourceData.projects.items.length} project${sourceData.projects.items.length === 1 ? '' : 's'})`
            : '';
        const description = `Copied ${SECTION_LABELS[section]}${extraDetail} from ${srcLabel} to ${dstLabel}. ${dstLabel}'s template and layout were kept unchanged.`;

        setLastUndo({
          profileId: targetProfile,
          targetFileHash: result.targetFileHash,
          previousDraft: result.previousDraft,
          description: `Undid ${SECTION_LABELS[section]} copy into ${dstLabel}.`,
        });
        setNotice({ tone: 'success', text: description });
        onProfileDataUpdated?.(targetProfile, result.updatedRecord, section);
        await refresh();
      } catch (err) {
        setNotice({
          tone: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'Could not copy section data to the destination profile.',
        });
      } finally {
        setBusyKey(null);
      }
    },
    [snapshots, refresh, onProfileDataUpdated]
  );

  const handleCopyProject = useCallback(
    async (
      sourceProfile: ProfileId,
      targetProfile: ProfileId,
      project: ProjectItem,
      _sourceIndex: number,
      replaceTargetIndex: number | 'append'
    ) => {
      if (sourceProfile === targetProfile) return;
      const targetSnap = snapshots[targetProfile];
      const targetData = getLatestResume(targetSnap).data;
      if (!targetData || !targetSnap) return;

      const key = `project-${sourceProfile}-${targetProfile}-${replaceTargetIndex}`;
      setBusyKey(key);
      setOpenProjectPickerKey(null);
      try {
        const nextResumeData: ResumeData = structuredClone(targetData);
        const clonedProject = structuredClone(project);
        const items = [...nextResumeData.projects.items];
        const srcLabel = PROFILE_DEFINITIONS[sourceProfile].label;
        const dstLabel = PROFILE_DEFINITIONS[targetProfile].label;
        const projTitle = project.name || 'Untitled Project';

        let actionSummary: string;
        if (
          replaceTargetIndex !== 'append' &&
          replaceTargetIndex >= 0 &&
          replaceTargetIndex < items.length
        ) {
          const oldName =
            items[replaceTargetIndex].name || `Project ${replaceTargetIndex + 1}`;
          items[replaceTargetIndex] = clonedProject;
          actionSummary = `Replaced "${oldName}" in ${dstLabel} with "${projTitle}" from ${srcLabel}. ${dstLabel}'s template and layout were kept unchanged.`;
        } else {
          items.push(clonedProject);
          actionSummary = `Added "${projTitle}" from ${srcLabel} to ${dstLabel}. ${dstLabel}'s template and layout were kept unchanged.`;
        }

        nextResumeData.projects = { items };

        const result = await copyResumeDataToProfile(
          targetProfile,
          targetSnap,
          nextResumeData,
          'projects'
        );

        setLastUndo({
          profileId: targetProfile,
          targetFileHash: result.targetFileHash,
          previousDraft: result.previousDraft,
          description: `Undid project update in ${dstLabel}.`,
        });
        setNotice({ tone: 'success', text: actionSummary });
        onProfileDataUpdated?.(targetProfile, result.updatedRecord, 'projects');
        await refresh();
      } catch (err) {
        setNotice({
          tone: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'Could not copy project data to the destination profile.',
        });
      } finally {
        setBusyKey(null);
      }
    },
    [snapshots, refresh, onProfileDataUpdated]
  );

  const handleUndo = useCallback(async () => {
    if (!lastUndo) return;
    setBusyKey('undo');
    setOpenProjectPickerKey(null);
    try {
      if (lastUndo.previousDraft) {
        await restoreCachedResume(lastUndo.previousDraft, lastUndo.profileId);
      } else {
        await deleteCachedResume(lastUndo.targetFileHash, lastUndo.profileId);
      }
      onProfileDataReverted?.(
        lastUndo.profileId,
        lastUndo.targetFileHash,
        lastUndo.previousDraft
      );
      setNotice({ tone: 'success', text: lastUndo.description });
      setLastUndo(null);
      await refresh();
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not undo the last copy.',
      });
    } finally {
      setBusyKey(null);
    }
  }, [lastUndo, refresh, onProfileDataReverted]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-profiles-title"
      onClick={onClose}
    >
      <div
        className="flex h-[90vh] w-full max-w-[1400px] flex-col rounded-2xl border border-white/80 bg-white/95 backdrop-blur-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2
              id="compare-profiles-title"
              className="text-base font-semibold text-slate-900"
            >
              Compare &amp; Copy Across Profiles
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Move any section or single project either way (→ or ←). Only resume data is copied — each profile keeps its own template, layout, and photo.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={refresh}
              disabled={loading || busyKey !== null}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close comparison"
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {(notice || leftProfile === rightProfile) && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 border-b px-6 py-2.5 text-xs ${
              notice?.tone === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : notice?.tone === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {notice?.tone === 'success' && (
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              )}
              <span>
                {notice?.text ??
                  'Select two different profiles to copy sections or individual projects between them.'}
              </span>
            </div>
            {notice && (
              <div className="flex items-center gap-2 shrink-0">
                {lastUndo && notice.tone === 'success' && (
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={busyKey !== null}
                    className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-white px-2 py-0.5 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                  >
                    <Undo2 className="h-3 w-3" />
                    <span>Undo</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  aria-label="Dismiss message"
                  className="rounded p-0.5 opacity-60 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        <div className="grid flex-1 min-h-0 gap-4 overflow-y-auto p-4 md:grid-cols-2">
          <ProfileColumn
            side="left"
            profileId={leftProfile}
            otherProfileId={rightProfile}
            snapshot={snapshots[leftProfile]}
            otherSnapshot={snapshots[rightProfile]}
            busyKey={busyKey}
            openProjectPickerKey={openProjectPickerKey}
            onToggleProjectPicker={setOpenProjectPickerKey}
            onChangeProfile={(next) => {
              setLeftProfile(next);
              setOpenProjectPickerKey(null);
            }}
            onCopySection={handleCopySection}
            onCopyProject={handleCopyProject}
          />
          <ProfileColumn
            side="right"
            profileId={rightProfile}
            otherProfileId={leftProfile}
            snapshot={snapshots[rightProfile]}
            otherSnapshot={snapshots[leftProfile]}
            busyKey={busyKey}
            openProjectPickerKey={openProjectPickerKey}
            onToggleProjectPicker={setOpenProjectPickerKey}
            onChangeProfile={(next) => {
              setRightProfile(next);
              setOpenProjectPickerKey(null);
            }}
            onCopySection={handleCopySection}
            onCopyProject={handleCopyProject}
          />
        </div>
      </div>
    </div>
  );
}
