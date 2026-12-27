import { useMemo, useState } from 'react';
import {
  Layers,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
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

export function RoleGroupsWizard({
  experienceItems,
  roleGroups,
  accentColor,
  onChangeRoleGroups,
}: RoleGroupsWizardProps) {
  const [newGroupName, setNewGroupName] = useState('');
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);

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
    const map = new Map<string, { years: number; pct: number; startYear: number; endYear: number }>();
    if (!breakdown) return map;
    for (const seg of breakdown.rolesByTenure) {
      if (seg.key.startsWith('group:')) {
        map.set(seg.key.slice('group:'.length), {
          years: seg.years,
          pct: seg.pct,
          startYear: seg.startYear,
          endYear: seg.endYear,
        });
      }
    }
    return map;
  }, [breakdown]);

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

  const createGroup = () => {
    const label = newGroupName.trim();
    if (!label) return;
    const id = `grp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const next: RoleExperienceGroup[] = [
      ...roleGroups,
      { id, label, experienceIndices: [], note: '' },
    ];
    onChangeRoleGroups(next);
    setActiveGroupId(id);
    setNewGroupName('');
  };

  const assignEntryToGroup = (expIdx: number, targetGroupId: string | null) => {
    const next = roleGroups.map((g) => {
      const cleaned = g.experienceIndices.filter((i) => i !== expIdx);
      if (targetGroupId && g.id === targetGroupId) {
        return { ...g, experienceIndices: [...cleaned, expIdx] };
      }
      return { ...g, experienceIndices: cleaned };
    });
    onChangeRoleGroups(next);
  };

  const updateGroup = (
    groupId: string,
    patch: Partial<Pick<RoleExperienceGroup, 'label' | 'note'>>
  ) => {
    onChangeRoleGroups(
      roleGroups.map((g) => (g.id === groupId ? { ...g, ...patch } : g))
    );
  };

  const deleteGroup = (groupId: string) => {
    onChangeRoleGroups(roleGroups.filter((g) => g.id !== groupId));
    if (activeGroupId === groupId) setActiveGroupId(null);
  };

  const handleAutoGroup = () => {
    const suggested = suggestRoleGroups(experienceItems);
    if (suggested.length > 0) {
      onChangeRoleGroups(suggested);
      setActiveGroupId(suggested[0].id);
    }
  };

  if (datedEntries.length === 0) {
    return null;
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3.5 shadow-xs">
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
          {roleGroups.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onChangeRoleGroups([]);
                setActiveGroupId(null);
              }}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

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
              {roleGroups.map((grp) => {
                const metrics = metricsByGroupId.get(grp.id);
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
