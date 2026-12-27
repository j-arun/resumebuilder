import { useCallback, useEffect, useState } from 'react';
import {
  ExternalLink,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import type { ResumeData } from '@/src/types/resume';
import {
  loadProfileSnapshot,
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
}

function getLatestResume(snapshot: ProfileSnapshot | undefined): {
  data: ResumeData | null;
  sourceLabel: string | null;
  fileName: string | null;
  timestamp: number | null;
} {
  if (!snapshot) {
    return { data: null, sourceLabel: null, fileName: null, timestamp: null };
  }
  const pub = snapshot.latestPublished;
  const draft = snapshot.latestDraft;
  if (pub && (!draft || pub.publishedAt >= draft.updatedAt)) {
    return {
      data: pub.resumeData,
      sourceLabel: `Published v${pub.version} (${pub.format.toUpperCase()})`,
      fileName: pub.fileName,
      timestamp: pub.publishedAt,
    };
  }
  if (draft) {
    return {
      data: draft.resumeData,
      sourceLabel: 'Latest Draft',
      fileName: draft.fileName,
      timestamp: draft.updatedAt,
    };
  }
  return { data: null, sourceLabel: null, fileName: null, timestamp: null };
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
  };
}

function ProfileColumn({
  profileId,
  snapshot,
  onChangeProfile,
}: {
  profileId: ProfileId;
  snapshot: ProfileSnapshot | undefined;
  onChangeProfile: (next: ProfileId) => void;
}) {
  const def = PROFILE_DEFINITIONS[profileId];
  const latest = getLatestResume(snapshot);
  const metrics = countMetrics(latest.data);
  const modelLabel = snapshot
    ? snapshot.settings.mockMode
      ? 'Mock LLM mode'
      : snapshot.settings.model || 'llama3.1'
    : '—';

  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden min-w-0">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${def.dotClass}`} />
          <select
            value={profileId}
            onChange={(e) => onChangeProfile(e.target.value as ProfileId)}
            aria-label="Select profile to compare"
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
              <span className="font-medium text-slate-700">{latest.sourceLabel}</span>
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

          <section className="space-y-1">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Candidate
            </h3>
            <p className="text-sm font-bold text-slate-900">
              {latest.data.contact.fullName || 'Untitled'}
            </p>
            {latest.data.contact.headline && (
              <p className="text-xs text-slate-600">{latest.data.contact.headline}</p>
            )}
          </section>

          <section className="space-y-1">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Summary
            </h3>
            <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-line">
              {latest.data.summary.text || '—'}
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Skills ({metrics.skillsCount})
            </h3>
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

          <section className="space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Experience ({metrics.experienceCount} roles · {metrics.bulletCount} bullets)
            </h3>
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

          <section className="space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Projects ({metrics.projectCount})
            </h3>
            {latest.data.projects.items.length === 0 ? (
              <p className="text-xs text-slate-400">—</p>
            ) : (
              <div className="space-y-2">
                {latest.data.projects.items.map((proj, pi) => (
                  <div
                    key={pi}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-1"
                  >
                    <p className="text-xs font-semibold text-slate-900">
                      {pi + 1}. {proj.name || `Project ${pi + 1}`}
                    </p>
                    {(proj.role || proj.domain) && (
                      <p className="text-[11px] text-slate-500">
                        {[proj.role, proj.domain].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    {proj.techStack.length > 0 && (
                      <p className="text-[10.5px] font-mono text-slate-600">
                        {proj.techStack.join(' · ')}
                      </p>
                    )}
                    {proj.outcomes.length > 0 && (
                      <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-slate-700">
                        {proj.outcomes.map((o, oi) => (
                          <li key={oi}>{o}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Education ({metrics.educationCount})
              </h3>
              <ul className="mt-1 space-y-0.5 text-[11px] text-slate-700">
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
            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Certifications ({metrics.certCount})
              </h3>
              <ul className="mt-1 space-y-0.5 text-[11px] text-slate-700">
                {latest.data.certifications.items.length === 0 ? (
                  <li className="text-slate-400">—</li>
                ) : (
                  latest.data.certifications.items.map((cert, i) => (
                    <li key={i}>{cert.name || '—'}</li>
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

export function CompareProfilesModal({
  open,
  activeProfile,
  onClose,
}: CompareProfilesModalProps) {
  const [snapshots, setSnapshots] = useState<Partial<Record<ProfileId, ProfileSnapshot>>>(
    {}
  );
  const [loading, setLoading] = useState(false);
  const [leftProfile, setLeftProfile] = useState<ProfileId>('strong');
  const [rightProfile, setRightProfile] = useState<ProfileId>('light');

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
    refresh();
  }, [open, activeProfile, refresh]);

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
              Compare Profiles Side by Side
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Read-only comparison of the latest processed or published resume across Light, Medium, and Strong workspaces.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={refresh}
              disabled={loading}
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

        <div className="grid flex-1 min-h-0 gap-4 overflow-y-auto p-4 md:grid-cols-2">
          <ProfileColumn
            profileId={leftProfile}
            snapshot={snapshots[leftProfile]}
            onChangeProfile={setLeftProfile}
          />
          <ProfileColumn
            profileId={rightProfile}
            snapshot={snapshots[rightProfile]}
            onChangeProfile={setRightProfile}
          />
        </div>
      </div>
    </div>
  );
}
