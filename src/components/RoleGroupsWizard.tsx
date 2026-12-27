import { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Layers,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  ExperienceItem,
  RoleExperienceGroup,
} from '@/src/types/resume';
import {
  computeRoleBreakdown,
  parseDateRange,
  suggestRoleGroups,
} from '@/src/lib/analytics';

interface RoleGroupsWizardProps {
  experienceItems: ExperienceItem[];
  roleGroups: RoleExperienceGroup[];
  accentColor: string;
  onChangeRoleGroups: (next: RoleExperienceGroup[]) => void;
}

function buildRoleTitles(
  indices: number[],
  items: ExperienceItem[]
): string[] {
  return indices
    .map((i) => (items[i]?.role || '').trim())
    .filter(Boolean);
}

function resolveImportedRoleGroups(
  parsed: unknown,
  items: ExperienceItem[]
): RoleExperienceGroup[] | null {
  const rawList = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { roleGroups?: unknown }).roleGroups)
      ? (parsed as { roleGroups: unknown[] }).roleGroups
      : null;

  if (!rawList) return null;

  const resolved: RoleExperienceGroup[] = [];
  rawList.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const obj = entry as Partial<RoleExperienceGroup>;
    const label = typeof obj.label === 'string' ? obj.label.trim() : '';
    if (!label) return;

    const validIndices = Array.isArray(obj.experienceIndices)
      ? obj.experienceIndices.filter(
          (i): i is number =>
            typeof i === 'number' && Number.isInteger(i) && i >= 0 && i < items.length
        )
      : [];

    // Fall back to matching role titles if indices shifted or are empty
    let matchedIndices = Array.from(new Set(validIndices));
    if (matchedIndices.length === 0 && Array.isArray(obj.roleTitles)) {
      const wanted = new Set(
        obj.roleTitles
          .filter((t): t is string => typeof t === 'string')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean)
      );
      matchedIndices = items
        .map((it, i) => ((it.role || '').trim().toLowerCase() && wanted.has((it.role || '').trim().toLowerCase()) ? i : -1))
        .filter((i) => i >= 0);
    }

    resolved.push({
      id:
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim()
          : `grp-${Date.now()}-${idx}`,
      label,
      experienceIndices: matchedIndices,
      roleTitles: buildRoleTitles(matchedIndices, items),
      note: typeof obj.note === 'string' ? obj.note : '',
    });
  });

  return resolved;
}

export function RoleGroupsWizard({
  experienceItems,
  roleGroups,
  accentColor,
  onChangeRoleGroups,
}: RoleGroupsWizardProps) {
  const importInputRef = useRef<HTMLInputElement>(null);
  const [newGroupName, setNewGroupName] = useState('');
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [ioStatus, setIoStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const datedEntries = useMemo(
    () =>
      experienceItems
        .map((item, idx) => ({
          idx,
          item,
          range: parseDateRange(item.dates),
        }))
        .filter((e): e is { idx: number; item: ExperienceItem; range: NonNullable<ReturnType<typeof parseDateRange>> } =>
          Boolean(e.range)
        ),
    [experienceItems]
  );

  const breakdown = useMemo(
    () => computeRoleBreakdown(experienceItems, accentColor, roleGroups),
    [experienceItems, accentColor, roleGroups]
  );

  const metricsByGroupId = useMemo(() => {
    const map = new Map<
      string,
      {
        years: number;
        pct: number;
        startYear: number;
        endYear: number;
        isCurrent: boolean;
        order: number;
      }
    >();
    if (!breakdown) return map;
    breakdown.rolesByTenure.forEach((seg, idx) => {
      if (seg.key.startsWith('group:')) {
        map.set(seg.key.slice('group:'.length), {
          years: seg.years,
          pct: seg.pct,
          startYear: seg.startYear,
          endYear: seg.endYear,
          isCurrent: seg.isCurrent,
          order: idx,
        });
      }
    });
    return map;
  }, [breakdown]);

  // Display groups with the most recent dated role group first; keep empty draft groups at the bottom
  const orderedRoleGroups = useMemo(() => {
    return roleGroups
      .map((grp, idx) => ({ grp, idx, metrics: metricsByGroupId.get(grp.id) }))
      .sort((a, b) => {
        if (a.metrics && b.metrics) return a.metrics.order - b.metrics.order;
        if (a.metrics) return -1;
        if (b.metrics) return 1;
        return a.idx - b.idx;
      })
      .map(({ grp }) => grp);
  }, [roleGroups, metricsByGroupId]);

  const assignmentMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const grp of roleGroups) {
      for (const idx of grp.experienceIndices) {
        map.set(idx, grp.id);
      }
    }
    return map;
  }, [roleGroups]);

  const ungroupedCount = datedEntries.filter(
    (e) => !assignmentMap.has(e.idx)
  ).length;

  const commitGroups = (next: RoleExperienceGroup[]) => {
    const enriched = next.map((g) => ({
      ...g,
      roleTitles: buildRoleTitles(g.experienceIndices, experienceItems),
    }));
    onChangeRoleGroups(enriched);
  };

  const createGroup = () => {
    const label = newGroupName.trim();
    if (!label) return;
    const id = `grp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    commitGroups([
      ...roleGroups,
      { id, label, experienceIndices: [], roleTitles: [], note: '' },
    ]);
    setActiveGroupId(id);
    setNewGroupName('');
    setIoStatus(null);
  };

  const assignEntryToGroup = (expIdx: number, targetGroupId: string | null) => {
    const next = roleGroups.map((g) => {
      const cleaned = g.experienceIndices.filter((i) => i !== expIdx);
      if (targetGroupId && g.id === targetGroupId) {
        return { ...g, experienceIndices: [...cleaned, expIdx] };
      }
      return { ...g, experienceIndices: cleaned };
    });
    commitGroups(next);
    setIoStatus(null);
  };

  const updateGroup = (
    groupId: string,
    patch: Partial<Pick<RoleExperienceGroup, 'label' | 'note'>>
  ) => {
    commitGroups(
      roleGroups.map((g) => (g.id === groupId ? { ...g, ...patch } : g))
    );
  };

  const deleteGroup = (groupId: string) => {
    commitGroups(roleGroups.filter((g) => g.id !== groupId));
    if (activeGroupId === groupId) setActiveGroupId(null);
    setIoStatus(null);
  };

  const handleAutoGroup = () => {
    const suggested = suggestRoleGroups(experienceItems);
    if (suggested.length > 0) {
      commitGroups(suggested);
      setActiveGroupId(suggested[0].id);
      setIoStatus({
        kind: 'ok',
        text: `Created ${suggested.length} role groups and saved them to your resume JSON.`,
      });
    }
  };

  const handleExportGroupsJson = () => {
    if (roleGroups.length === 0) return;
    const payload = {
      version: 1,
      savedAt: new Date().toISOString(),
      roleGroups: roleGroups.map((g) => ({
        ...g,
        roleTitles: buildRoleTitles(g.experienceIndices, experienceItems),
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'role_experience_groups.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setIoStatus({
      kind: 'ok',
      text: 'Saved role groups JSON file. You can re-import it anytime.',
    });
  };

  const handleImportGroupsJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const imported = resolveImportedRoleGroups(parsed, experienceItems);
      if (!imported || imported.length === 0) {
        setIoStatus({
          kind: 'err',
          text: 'No valid role groups found in that JSON file.',
        });
        return;
      }
      commitGroups(imported);
      setActiveGroupId(imported[0].id);
      setIoStatus({
        kind: 'ok',
        text: `Loaded ${imported.length} role ${imported.length === 1 ? 'group' : 'groups'} from JSON.`,
      });
    } catch {
      setIoStatus({
        kind: 'err',
        text: 'Could not read that JSON file. Choose a role groups or structured resume JSON file.',
      });
    }
  };

  if (datedEntries.length === 0) {
    return null;
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3.5 shadow-xs">
      <input
        ref={importInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImportGroupsJson(f);
          e.target.value = '';
        }}
      />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white"
            style={{ backgroundColor: accentColor }}
          >
            <Layers className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-slate-900">
              Role-Specific Experience Grouping Wizard
            </h3>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
              Club related titles together (e.g. Architect, Domain Architect, Principal Technical Architect, Solution Architect) to compute combined years and add a short write-up. Organization names are excluded from the chart.
            </p>
            <p className="mt-1 inline-flex items-center gap-1 text-[10.5px] font-medium text-emerald-700">
              <CheckCircle2 className="h-3 w-3 shrink-0" />
              <span>
                One-time setup: saved automatically in local memory &amp; resume JSON, applied across all templates and PDF/DOCX/PPTX exports.
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleAutoGroup}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-800 hover:bg-slate-100"
          >
            <Sparkles className="h-3 w-3 text-slate-700" />
            <span>Auto-group similar roles</span>
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-3 w-3" />
            <span>Load JSON</span>
          </button>
          {roleGroups.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleExportGroupsJson}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3 w-3" />
                <span>Save JSON</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeRoleGroups([]);
                  setActiveGroupId(null);
                  setIoStatus(null);
                }}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </>
          )}
        </div>
      </div>

      {ioStatus && (
        <div
          className={`rounded-md border px-3 py-1.5 text-[11px] ${
            ioStatus.kind === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {ioStatus.text}
        </div>
      )}

      {/* Add new group bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2">
        <input
          type="text"
          value={newGroupName}
          onChange={(e) => setNewGroupName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              createGroup();
            }
          }}
          placeholder="New role group name (e.g. Architecture, Engineering Leadership)…"
          className="min-w-[200px] flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
        />
        <button
          type="button"
          disabled={!newGroupName.trim()}
          onClick={createGroup}
          className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Group</span>
        </button>
      </div>

      {/* Two-pane mapping box */}
      <div className="grid gap-3 lg:grid-cols-[1fr_1.2fr]">
        {/* Left: Experience entries listed in the profile */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/40 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-800">
              Profile experience entries ({datedEntries.length})
            </span>
            <span className="text-[10.5px] text-slate-500 tabular-nums">
              {ungroupedCount === 0
                ? 'All grouped'
                : `${ungroupedCount} ungrouped`}
            </span>
          </div>
          <p className="text-[10px] text-slate-400">
            Company tags appear only here to help you match stints — they are not shown in the role chart.
          </p>

          <div className="max-h-[260px] space-y-1.5 overflow-y-auto pr-0.5">
            {datedEntries.map(({ idx, item, range }) => {
              const assignedId = assignmentMap.get(idx) ?? '';
              const inActive =
                Boolean(activeGroupId) && assignedId === activeGroupId;
              return (
                <div
                  key={`exp-pick-${idx}`}
                  className={`rounded-md border px-2.5 py-2 transition-colors ${
                    inActive
                      ? 'border-slate-900 bg-slate-900/[0.03]'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11.5px] font-semibold text-slate-900">
                        {item.role || 'Untitled Role'}
                      </p>
                      <p className="mt-0.5 text-[10.5px] text-slate-500 tabular-nums">
                        {range.years === 1 ? '1 yr' : `${range.years} yrs`} ·{' '}
                        {range.startYear}–
                        {range.isCurrent ? 'Present' : range.endYear}
                        {item.company ? ` (${item.company})` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <select
                      aria-label={`Assign ${item.role || 'role'} to group`}
                      value={assignedId}
                      onChange={(e) =>
                        assignEntryToGroup(idx, e.target.value || null)
                      }
                      className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-medium text-slate-700 focus:border-slate-900 focus:outline-none"
                    >
                      <option value="">Ungrouped (show individually)</option>
                      {roleGroups.map((g) => (
                        <option key={g.id} value={g.id}>
                          Group: {g.label || 'Untitled Group'}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Formed role-specific groups */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/40 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-800">
              Role-specific groups ({roleGroups.length})
            </span>
            {breakdown && (
              <span className="text-[10.5px] font-medium text-slate-600 tabular-nums">
                Total span: {breakdown.spanYears}y
              </span>
            )}
          </div>

          {roleGroups.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-slate-300 bg-white/70 px-4 py-8 text-center">
              <p className="text-xs font-medium text-slate-700">
                No role groups created yet
              </p>
              <p className="mt-1 max-w-xs text-[11px] text-slate-500">
                Add a group above (like <strong>Architecture</strong>) or click{' '}
                <strong>Auto-group similar roles</strong> to combine related titles and calculate total years.
              </p>
            </div>
          ) : (
            <div className="max-h-[290px] space-y-2.5 overflow-y-auto pr-0.5">
              {orderedRoleGroups.map((grp, cardIdx) => {
                const metrics = metricsByGroupId.get(grp.id);
                const isLatest = Boolean(metrics) && cardIdx === 0;
                const isFocused = activeGroupId === grp.id;
                return (
                  <div
                    key={grp.id}
                    onClick={() => setActiveGroupId(grp.id)}
                    className={`rounded-lg border bg-white p-3 space-y-2 transition-colors ${
                      isFocused
                        ? 'border-slate-900 ring-1 ring-slate-900/15'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={grp.label}
                        onChange={(e) =>
                          updateGroup(grp.id, { label: e.target.value })
                        }
                        placeholder="Group name"
                        className="min-w-0 flex-1 rounded border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                      {isLatest && (
                        <span className="shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 text-[9.5px] font-semibold text-emerald-700 border border-emerald-200">
                          Latest
                        </span>
                      )}
                      <span
                        className="shrink-0 rounded px-2 py-1 text-[10.5px] font-semibold text-white tabular-nums"
                        style={{
                          backgroundColor: metrics ? accentColor : '#94a3b8',
                        }}
                      >
                        {metrics
                          ? `${metrics.years}y · ${metrics.pct}%`
                          : '0y'}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteGroup(grp.id);
                        }}
                        aria-label={`Delete group ${grp.label}`}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* Clubbed role chips */}
                    <div className="flex flex-wrap gap-1">
                      {grp.experienceIndices.length === 0 ? (
                        <span className="text-[10.5px] italic text-slate-400">
                          Assign roles from the left list to calculate years.
                        </span>
                      ) : (
                        grp.experienceIndices.map((expIdx) => {
                          const entry = experienceItems[expIdx];
                          const r = entry ? parseDateRange(entry.dates) : null;
                          if (!entry) return null;
                          return (
                            <span
                              key={`${grp.id}-${expIdx}`}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10.5px] text-slate-700"
                            >
                              <span className="max-w-[170px] truncate font-medium">
                                {entry.role || 'Untitled Role'}
                              </span>
                              {r && (
                                <span className="text-[9.5px] text-slate-500 tabular-nums">
                                  ({r.years}y)
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  assignEntryToGroup(expIdx, null);
                                }}
                                aria-label={`Remove ${entry.role || 'role'} from ${grp.label}`}
                                className="rounded text-slate-400 hover:text-red-700"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          );
                        })
                      )}
                    </div>

                    {/* Optional short write-up */}
                    <div>
                      <label className="mb-1 block text-[10px] font-medium text-slate-500">
                        Short write-up / focus summary (shown under role chart)
                      </label>
                      <textarea
                        rows={2}
                        value={grp.note ?? ''}
                        onChange={(e) =>
                          updateGroup(grp.id, { note: e.target.value })
                        }
                        placeholder="e.g. End-to-end solution, domain, and enterprise architecture across cloud modernization programs."
                        className="w-full resize-y rounded border border-slate-200 px-2 py-1.5 text-[11px] leading-snug text-slate-800 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
