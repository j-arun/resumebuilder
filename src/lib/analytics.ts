import type { ExperienceItem, ResumeData } from '@/src/types/resume';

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
}

export function buildHybridChartData(
  source:
    | 'skills-years'
    | 'skills-pct'
    | 'project-domains'
    | 'experience-company'
    | 'experience-timeline'
    | 'skills-share',
  resume: ResumeData,
  accentColor: string
): { title: string; items: ChartDatum[]; totalLabel?: string; totalValue?: string } {
  const palette = tintPalette(accentColor);
  const exp = computeExperienceBreakdown(resume.experience.items, accentColor);
  const ranked = getRankedSkillYears(resume, 4);

  if (source === 'skills-years') {
    const sum = ranked.reduce((acc, s) => acc + s.years, 0);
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

  // experience-company or experience-timeline
  if (!exp) {
    return {
      title: 'Relevant Experience Breakdown',
      items: [],
    };
  }

  return {
    title:
      source === 'experience-timeline'
        ? 'Career Tenure Timeline'
        : 'Relevant Experience Breakdown',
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
