import type {
  ExperienceItem,
  ResumeData,
  RoleExperienceGroup,
} from '@/src/types/resume';

export interface ParsedDateRange {
  startYear: number;
  startMonth: number; // 0-11
  endYear: number;
  endMonth: number; // 0-11
  years: number;
  isCurrent: boolean;
}

const MONTH_MAP: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

function parseDateToken(
  token: string,
  isEnd: boolean
): { year: number; month: number; isCurrent: boolean } | null {
  const clean = token.trim().toLowerCase();
  if (!clean) return null;

  if (/present|current|now|ongoing|today/.test(clean)) {
    const now = new Date();
    return {
      year: now.getFullYear(),
      month: now.getMonth(),
      isCurrent: true,
    };
  }

  // MM/YYYY or YYYY-MM
  const slashMatch = clean.match(/\b(\d{1,2})[/\-](\d{4})\b/);
  if (slashMatch) {
    const m = Math.max(0, Math.min(11, parseInt(slashMatch[1], 10) - 1));
    const y = parseInt(slashMatch[2], 10);
    return { year: y, month: m, isCurrent: false };
  }

  const isoMatch = clean.match(/\b(\d{4})[/\-](\d{1,2})\b/);
  if (isoMatch) {
    const y = parseInt(isoMatch[1], 10);
    const m = Math.max(0, Math.min(11, parseInt(isoMatch[2], 10) - 1));
    return { year: y, month: m, isCurrent: false };
  }

  const yearMatch = clean.match(/\b(19\d{2}|20\d{2})\b/);
  if (!yearMatch) return null;
  const year = parseInt(yearMatch[1], 10);

  let month = isEnd ? 11 : 0;
  for (const [key, idx] of Object.entries(MONTH_MAP)) {
    if (new RegExp(`\\b${key}\\b`).test(clean)) {
      month = idx;
      break;
    }
  }

  return { year, month, isCurrent: false };
}

export function parseDateRange(dates: string | null): ParsedDateRange | null {
  if (!dates || !dates.trim()) return null;
  const parts = dates
    .split(/\s*(?:–|—|-|to)\s*/i)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length === 0) return null;

  const start = parseDateToken(parts[0], false);
  if (!start) return null;

  const end =
    parts.length >= 2
      ? parseDateToken(parts[parts.length - 1], true)
      : { year: start.year, month: 11, isCurrent: false };

  if (!end) return null;

  const rawMonths =
    (end.year - start.year) * 12 + (end.month - start.month) + 1;
  if (rawMonths <= 0) return null;

  return {
    startYear: start.year,
    startMonth: start.month,
    endYear: end.year,
    endMonth: end.month,
    years: Math.max(0.25, Math.round((rawMonths / 12) * 10) / 10),
    isCurrent: end.isCurrent,
  };
}

export interface ExperienceSegment {
  label: string;
  company: string;
  role: string;
  dates: string;
  startYear: number;
  endYear: number;
  years: number;
  pct: number;
  color: string;
  isCurrent: boolean;
}

export interface ExperienceBreakdown {
  segments: ExperienceSegment[];
  sumYears: number;
  spanYears: number;
  minYear: number;
  maxYear: number;
}

const CHART_PALETTE = [
  '#0f4c5c',
  '#1d4ed8',
  '#0f766e',
  '#475569',
  '#64748b',
  '#334155',
];

function tintPalette(accent: string): string[] {
  return [accent, ...CHART_PALETTE.filter((c) => c.toLowerCase() !== accent.toLowerCase())];
}

export function computeExperienceBreakdown(
  items: ExperienceItem[],
  accentColor = '#0f4c5c'
): ExperienceBreakdown | null {
  const parsedList: Array<{
    item: ExperienceItem;
    range: ParsedDateRange;
  }> = [];

  for (const item of items) {
    const range = parseDateRange(item.dates);
    if (range) {
      parsedList.push({ item, range });
    }
  }

  if (parsedList.length === 0) return null;

  const palette = tintPalette(accentColor);
  const sumYears = parsedList.reduce((acc, p) => acc + p.range.years, 0);
  const minYear = Math.min(...parsedList.map((p) => p.range.startYear));
  const maxYear = Math.max(...parsedList.map((p) => p.range.endYear));

  // Merge overlapping intervals for true non-double-counted total span
  const intervals = parsedList
    .map((p) => [
      p.range.startYear + p.range.startMonth / 12,
      p.range.endYear + (p.range.endMonth + 1) / 12,
    ])
    .sort((a, b) => a[0] - b[0]);

  let spanYears = 0;
  let [curStart, curEnd] = intervals[0];
  for (let i = 1; i < intervals.length; i++) {
    const [s, e] = intervals[i];
    if (s <= curEnd) {
      curEnd = Math.max(curEnd, e);
    } else {
      spanYears += curEnd - curStart;
      curStart = s;
      curEnd = e;
    }
  }
  spanYears += curEnd - curStart;
  spanYears = Math.max(0.5, Math.round(spanYears * 10) / 10);

  const segments: ExperienceSegment[] = parsedList.map((entry, idx) => ({
    label: entry.item.company || entry.item.role || `Role ${idx + 1}`,
    company: entry.item.company || 'Organization',
    role: entry.item.role || 'Role',
    dates: entry.item.dates || `${entry.range.startYear}–${entry.range.endYear}`,
    startYear: entry.range.startYear,
    endYear: entry.range.endYear,
    years: entry.range.years,
    pct: sumYears > 0 ? Math.round((entry.range.years / sumYears) * 100) : 0,
    color: palette[idx % palette.length],
    isCurrent: entry.range.isCurrent,
  }));

  return {
    segments,
    sumYears: Math.round(sumYears * 10) / 10,
    spanYears,
    minYear,
    maxYear,
  };
}

export interface RoleExperienceSegment {
  role: string;
  key: string;
  years: number;
  pct: number;
  startYear: number;
  endYear: number;
  companies: string[];
  stintCount: number;
  isCurrent: boolean;
  color: string;
  note?: string;
  isCustomGroup?: boolean;
  experienceIndices?: number[];
}

export interface RoleExperienceBreakdown {
  rolesByTenure: RoleExperienceSegment[];
  rolesByTimeline: RoleExperienceSegment[];
  totalRoleYears: number;
  spanYears: number;
  minYear: number;
  maxYear: number;
  hasCustomGroups: boolean;
}

function normalizeRoleKey(raw: string): string {
  return raw
    .trim()
    .replace(/\s*\([^)]*\)\s*$/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function cleanRoleDisplay(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/\s*\((?:contract|remote|hybrid|full[-\s]?time|part[-\s]?time|freelance|consultant)\)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || raw.trim() || 'Role';
}

function mergeIntervalYears(intervals: Array<[number, number]>): number {
  if (intervals.length === 0) return 0;
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  let total = 0;
  let [curS, curE] = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    const [s, e] = sorted[i];
    if (s <= curE) {
      curE = Math.max(curE, e);
    } else {
      total += curE - curS;
      curS = s;
      curE = e;
    }
  }
  total += curE - curS;
  return Math.max(0.25, Math.round(total * 10) / 10);
}

/**
 * Deterministic keyword-based role clustering helper (runs locally, no LLM call).
 * Groups related titles such as Architect, Domain Architect, Principal Technical
 * Architect, and Solution Architect together into a single role-family group.
 */
export function suggestRoleGroups(
  items: ExperienceItem[]
): RoleExperienceGroup[] {
  const rules: Array<{ label: string; pattern: RegExp }> = [
    {
      label: 'Architecture',
      pattern: /\b(architect|architecture)\b/i,
    },
    {
      label: 'Product & Strategy',
      pattern: /\b(product\s+(?:manager|owner|lead|director|head)|strategy|vp\s+product)\b/i,
    },
    {
      label: 'Engineering Leadership',
      pattern: /\b(engineering\s+manager|vp\s+engineering|cto|director\s+of\s+engineering|head\s+of\s+engineering|tech(?:nical)?\s+lead|team\s+lead)\b/i,
    },
    {
      label: 'Software Engineering',
      pattern: /\b(engineer|developer|programmer|sde|swe|devops|sre|full[\s-]?stack|back[\s-]?end|front[\s-]?end)\b/i,
    },
    {
      label: 'Data & Analytics',
      pattern: /\b(data\s+scien|data\s+analyst|bi\s+developer|analytics|machine\s+learning|ml\s+engineer|ai\s+engineer)\b/i,
    },
    {
      label: 'Sales & Marketing',
      pattern: /\b(marketing|sales|account\s+executive|growth|brand|business\s+development)\b/i,
    },
    {
      label: 'Consulting & Delivery',
      pattern: /\b(consultant|delivery\s+manager|program\s+manager|project\s+manager|scrum\s+master|agile\s+coach)\b/i,
    },
    {
      label: 'Management & Operations',
      pattern: /\b(manager|director|head\s+of|vice\s+president|\bvp\b|executive|operations)\b/i,
    },
  ];

  const grouped = new Map<string, number[]>();
  const used = new Set<number>();

  items.forEach((item, idx) => {
    const title = (item.role || '').trim();
    if (!title || !parseDateRange(item.dates)) return;
    const rule = rules.find((r) => r.pattern.test(title));
    if (rule) {
      const list = grouped.get(rule.label) ?? [];
      list.push(idx);
      grouped.set(rule.label, list);
      used.add(idx);
    }
  });

  // Only emit suggested groups that combine >= 1 dated role; leave unmatched roles
  // to create single-role groups only if at least one multi-role cluster was found
  const multiOrAny = Array.from(grouped.entries()).map(([label, indices], i) => ({
    id: `grp-${Date.now()}-${i}-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    label,
    experienceIndices: indices,
    note: '',
  }));

  // Add remaining dated roles as individual editable groups so user sees everything
  items.forEach((item, idx) => {
    if (used.has(idx)) return;
    if (!parseDateRange(item.dates)) return;
    const label = cleanRoleDisplay(item.role || '') || `Role ${idx + 1}`;
    multiOrAny.push({
      id: `grp-${Date.now()}-single-${idx}`,
      label,
      experienceIndices: [idx],
      note: '',
    });
  });

  // Sort suggested groups so the most recent (current / latest-ended) clubbed role comes first
  const scoreGroup = (indices: number[]) => {
    let isCurrent = false;
    let latestEnd = -Infinity;
    let latestStart = -Infinity;
    const intervals: Array<[number, number]> = [];
    for (const idx of indices) {
      const r = parseDateRange(items[idx]?.dates);
      if (!r) continue;
      const start = r.startYear + r.startMonth / 12;
      const end = r.endYear + (r.endMonth + 1) / 12;
      intervals.push([start, end]);
      if (r.isCurrent) isCurrent = true;
      latestEnd = Math.max(latestEnd, end);
      latestStart = Math.max(latestStart, start);
    }
    return {
      isCurrent,
      latestEnd,
      years: mergeIntervalYears(intervals),
      latestStart,
    };
  };

  return multiOrAny
    .map((grp) => ({ grp, score: scoreGroup(grp.experienceIndices) }))
    .sort((a, b) => compareByRecencyThenTenure(a.score, b.score))
    .map(({ grp }) => grp);
}

function compareByRecencyThenTenure(
  a: { isCurrent: boolean; latestEnd: number; years: number; latestStart: number },
  b: { isCurrent: boolean; latestEnd: number; years: number; latestStart: number }
): number {
  if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
  if (Math.abs(b.latestEnd - a.latestEnd) > 0.01) return b.latestEnd - a.latestEnd;
  if (b.years !== a.years) return b.years - a.years;
  return b.latestStart - a.latestStart;
}

/**
 * Aggregates resume experience entries by user-defined role groups (when provided)
 * or by normalized role title, summing non-overlapping tenure cleanly.
 * Organization names are intentionally kept out of the displayed chart labels.
 */
export function computeRoleBreakdown(
  items: ExperienceItem[],
  accentColor = '#0f4c5c',
  roleGroups?: RoleExperienceGroup[]
): RoleExperienceBreakdown | null {
  type Bucket = {
    key: string;
    role: string;
    intervals: Array<[number, number]>;
    startYear: number;
    endYear: number;
    companies: Set<string>;
    stintCount: number;
    isCurrent: boolean;
    note?: string;
    isCustomGroup?: boolean;
    experienceIndices: number[];
  };

  const buckets = new Map<string, Bucket>();
  const allIntervals: Array<[number, number]> = [];
  let minYear = Infinity;
  let maxYear = -Infinity;

  const validCustomGroups = (roleGroups ?? []).filter(
    (g) => g.label.trim().length > 0 && g.experienceIndices.length > 0
  );
  const assignedIndices = new Set<number>();

  // 1. Build buckets for user-clubbed role groups first
  if (validCustomGroups.length > 0) {
    for (const grp of validCustomGroups) {
      const uniqueIndices = Array.from(
        new Set(
          grp.experienceIndices.filter(
            (i) => Number.isInteger(i) && i >= 0 && i < items.length
          )
        )
      );
      if (uniqueIndices.length === 0) continue;

      const intervals: Array<[number, number]> = [];
      let gMin = Infinity;
      let gMax = -Infinity;
      const companies = new Set<string>();
      let stintCount = 0;
      let isCurrent = false;

      for (const idx of uniqueIndices) {
        const item = items[idx];
        const range = parseDateRange(item.dates);
        if (!range) continue;
        assignedIndices.add(idx);
        const interval: [number, number] = [
          range.startYear + range.startMonth / 12,
          range.endYear + (range.endMonth + 1) / 12,
        ];
        intervals.push(interval);
        allIntervals.push(interval);
        gMin = Math.min(gMin, range.startYear);
        gMax = Math.max(gMax, range.endYear);
        minYear = Math.min(minYear, range.startYear);
        maxYear = Math.max(maxYear, range.endYear);
        if (item.company?.trim()) companies.add(item.company.trim());
        stintCount += 1;
        isCurrent = isCurrent || range.isCurrent;
      }

      if (intervals.length === 0) continue;
      const key = `group:${grp.id}`;
      buckets.set(key, {
        key,
        role: grp.label.trim(),
        intervals,
        startYear: gMin,
        endYear: gMax,
        companies,
        stintCount,
        isCurrent,
        note: grp.note?.trim() || undefined,
        isCustomGroup: true,
        experienceIndices: uniqueIndices,
      });
    }
  }

  // 2. Include any remaining ungrouped dated experience entries grouped by exact role
  items.forEach((item, idx) => {
    if (assignedIndices.has(idx)) return;
    const range = parseDateRange(item.dates);
    if (!range) return;

    const displayRole = cleanRoleDisplay(item.role || '');
    const key = normalizeRoleKey(displayRole);
    if (!key) return;

    const interval: [number, number] = [
      range.startYear + range.startMonth / 12,
      range.endYear + (range.endMonth + 1) / 12,
    ];
    allIntervals.push(interval);
    minYear = Math.min(minYear, range.startYear);
    maxYear = Math.max(maxYear, range.endYear);

    const existing = buckets.get(key);
    if (existing) {
      existing.intervals.push(interval);
      existing.startYear = Math.min(existing.startYear, range.startYear);
      existing.endYear = Math.max(existing.endYear, range.endYear);
      if (item.company?.trim()) existing.companies.add(item.company.trim());
      existing.stintCount += 1;
      existing.isCurrent = existing.isCurrent || range.isCurrent;
      existing.experienceIndices.push(idx);
    } else {
      buckets.set(key, {
        key,
        role: displayRole,
        intervals: [interval],
        startYear: range.startYear,
        endYear: range.endYear,
        companies: new Set(item.company?.trim() ? [item.company.trim()] : []),
        stintCount: 1,
        isCurrent: range.isCurrent,
        isCustomGroup: false,
        experienceIndices: [idx],
      });
    }
  });

  if (buckets.size === 0) return null;

  const palette = tintPalette(accentColor);
  const rawEntries = Array.from(buckets.values()).map((b) => ({
    ...b,
    years: mergeIntervalYears(b.intervals),
    latestEnd: Math.max(...b.intervals.map(([, e]) => e)),
    latestStart: Math.max(...b.intervals.map(([s]) => s)),
  }));

  const totalRoleYears =
    Math.round(rawEntries.reduce((acc, e) => acc + e.years, 0) * 10) / 10;
  const spanYears = Math.max(0.5, mergeIntervalYears(allIntervals));

  const sortedByRecency = [...rawEntries].sort(compareByRecencyThenTenure);

  const rolesByTenure: RoleExperienceSegment[] = sortedByRecency.map((entry, idx) => ({
    role: entry.role,
    key: entry.key,
    years: entry.years,
    pct:
      totalRoleYears > 0 ? Math.round((entry.years / totalRoleYears) * 100) : 0,
    startYear: entry.startYear,
    endYear: entry.endYear,
    companies: Array.from(entry.companies),
    stintCount: entry.stintCount,
    isCurrent: entry.isCurrent,
    color: palette[idx % palette.length],
    note: entry.note,
    isCustomGroup: entry.isCustomGroup,
    experienceIndices: entry.experienceIndices,
  }));

  const colorByKey = new Map(rolesByTenure.map((r) => [r.key, r.color]));
  const rolesByTimeline: RoleExperienceSegment[] = sortedByRecency.map((entry) => ({
      role: entry.role,
      key: entry.key,
      years: entry.years,
      pct:
        totalRoleYears > 0 ? Math.round((entry.years / totalRoleYears) * 100) : 0,
      startYear: entry.startYear,
      endYear: entry.endYear,
      companies: Array.from(entry.companies),
      stintCount: entry.stintCount,
      isCurrent: entry.isCurrent,
      color: colorByKey.get(entry.key) ?? palette[0],
      note: entry.note,
      isCustomGroup: entry.isCustomGroup,
      experienceIndices: entry.experienceIndices,
    }));

  return {
    rolesByTenure,
    rolesByTimeline,
    totalRoleYears,
    spanYears,
    minYear,
    maxYear,
    hasCustomGroups: validCustomGroups.length > 0,
  };
}

export interface DetectedRoleOption {
  role: string;
  key: string;
  years: number;
  pct: number;
  companies: string[];
  note?: string;
}

export function getDetectedRoleOptions(
  items: ExperienceItem[],
  accentColor = '#0f4c5c',
  roleGroups?: RoleExperienceGroup[]
): DetectedRoleOption[] {
  const rb = computeRoleBreakdown(items, accentColor, roleGroups);
  if (!rb) return [];
  return rb.rolesByTenure.map((r) => ({
    role: r.role,
    key: r.key,
    years: r.years,
    pct: r.pct,
    companies: r.companies,
    note: r.note,
  }));
}

export function getRankedSkillYears(
  resume: ResumeData,
  limit = 10
): Array<{ name: string; years: number; pct?: number }> {
  const entries = resume.skillYears ?? [];
  return [...entries]
    .filter((e) => e.name.trim().length > 0 && Number.isFinite(e.years) && e.years > 0)
    .sort((a, b) => b.years - a.years)
    .slice(0, limit);
}

export interface ChartDatum {
  label: string;
  value: number;
  displayValue: string;
  color: string;
  sublabel?: string;
}

export function buildHybridChartData(
  source:
    | 'experience-role'
    | 'experience-timeline'
    | 'experience-company'
    | 'skills-years'
    | 'skills-pct'
    | 'project-domains'
    | 'skills-share',
  resume: ResumeData,
  accentColor: string,
  focusRole?: string | null
): { title: string; items: ChartDatum[]; totalLabel?: string; totalValue?: string } {
  const palette = tintPalette(accentColor);
  const exp = computeExperienceBreakdown(resume.experience.items, accentColor);
  const roleExp = computeRoleBreakdown(
    resume.experience.items,
    accentColor,
    resume.roleGroups
  );
  const ranked = getRankedSkillYears(resume, 4);

  if (source === 'skills-years') {
    return {
      title: 'Core Technical Skills (Years)',
      items: ranked.map((s, i) => ({
        label: s.name,
        value: s.years,
        displayValue: `${s.years}y`,
        color: palette[i % palette.length],
      })),
      totalLabel: 'skills',
      totalValue: `${ranked.length}`,
    };
  }

  if (source === 'skills-pct' || source === 'skills-share') {
    const sumYears = ranked.reduce((acc, s) => acc + s.years, 0) || 1;
    const items = ranked.map((s, i) => {
      const pct =
        typeof s.pct === 'number' && s.pct > 0
          ? Math.round(s.pct)
          : Math.round((s.years / sumYears) * 100);
      return {
        label: s.name,
        value: pct,
        displayValue: `${pct}% · ${s.years}y`,
        color: palette[i % palette.length],
      };
    });
    return {
      title:
        source === 'skills-share'
          ? 'Technical Skills Share (%)'
          : 'Core Technical Skills (% Weight)',
      items,
      totalLabel: 'top',
      totalValue: items[0] ? `${items[0].value}%` : '—',
    };
  }

  if (source === 'project-domains') {
    const counts = new Map<string, number>();
    for (const p of resume.projects.items) {
      const d = (p.domain || 'General').trim();
      counts.set(d, (counts.get(d) ?? 0) + 1);
    }
    const items = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([domain, count], i) => ({
        label: domain,
        value: count,
        displayValue: `${count} ${count === 1 ? 'proj' : 'projs'}`,
        color: palette[i % palette.length],
      }));
    return {
      title: 'Project Domains',
      items,
      totalLabel: 'projects',
      totalValue: `${resume.projects.items.length}`,
    };
  }

  // experience-role or experience-timeline (role-specific by default!)
  if (source === 'experience-role' || source === 'experience-timeline') {
    if (!roleExp) {
      return {
        title:
          source === 'experience-timeline'
            ? 'Career Tenure Timeline (by Role)'
            : 'Role-Specific Experience',
        items: [],
      };
    }

    const baseList =
      source === 'experience-timeline'
        ? roleExp.rolesByTimeline
        : roleExp.rolesByTenure;
    let visible = baseList.slice(0, 4);

    // Keep a user-selected focused role/group first in the list
    if (focusRole) {
      const focusKey = normalizeRoleKey(focusRole);
      const found = baseList.find(
        (r) =>
          normalizeRoleKey(r.role) === focusKey || r.key === focusRole
      );
      if (found) {
        visible = [found, ...visible.filter((r) => r.key !== found.key)].slice(0, 4);
      }
    }

    const focusedEntry = focusRole
      ? baseList.find(
          (r) =>
            normalizeRoleKey(r.role) === normalizeRoleKey(focusRole) ||
            r.key === focusRole
        )
      : null;

    return {
      title:
        source === 'experience-timeline'
          ? 'Career Tenure Timeline (by Role)'
          : 'Role-Specific Experience',
      items: visible.map((r) => ({
        label: r.role,
        value: r.years,
        displayValue: `${r.years}y · ${r.pct}%`,
        color: r.color,
        // Intentionally omit organization names here; only show user's short group note if added
        sublabel: r.note || undefined,
      })),
      totalLabel: focusedEntry ? 'selected' : 'total',
      totalValue: focusedEntry
        ? `${focusedEntry.years}y`
        : `${roleExp.spanYears}y`,
    };
  }

  // experience-company (organization-wise option)
  if (!exp) {
    return {
      title: 'Experience (by Organization)',
      items: [],
    };
  }

  return {
    title: 'Experience (by Organization)',
    items: exp.segments.slice(0, 4).map((seg) => ({
      label: seg.company,
      value: seg.years,
      displayValue: `${seg.years}y · ${seg.pct}%`,
      color: seg.color,
    })),
    totalLabel: 'total',
    totalValue: `${exp.spanYears}y`,
  };
}

export function getUniqueSkillsFromResume(resume: ResumeData): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const g of resume.skills.groups) {
    for (const s of g.items) {
      const k = s.trim().toLowerCase();
      if (k && !seen.has(k)) {
        seen.add(k);
        out.push(s.trim());
      }
    }
  }
  return out;
}

/**
 * Resizes and converts an uploaded profile image into a clean JPEG Data URL
 * stored strictly inside local IndexedDB (never uploaded to any server).
 */
export function processProfilePhotoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the image file.'));
    reader.onload = () => {
      const src = reader.result as string;
      const img = new Image();
      img.onerror = () =>
        reject(new Error('Unsupported or corrupted image file.'));
      img.onload = () => {
        const maxDim = 480;
        const size = Math.min(img.width, img.height);
        const sx = (img.width - size) / 2;
        // Bias crop slightly upward so headshots keep eyes/forehead framed cleanly
        const sy = Math.max(0, (img.height - size) * 0.2);

        const canvas = document.createElement('canvas');
        canvas.width = maxDim;
        canvas.height = maxDim;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, maxDim, maxDim);
        ctx.drawImage(img, sx, sy, size, size, 0, 0, maxDim, maxDim);
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}
