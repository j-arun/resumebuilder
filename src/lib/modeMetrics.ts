import {
  SECTION_ORDER,
  type HybridResumeMap,
  type ResumeData,
  type SectionKey,
  type SectionRunVariant,
  type SectionVariantsMap,
} from '@/src/types/resume';

export type ModeSectionKey = Exclude<SectionKey, 'other'>;

export const MODE_SECTIONS: ModeSectionKey[] = SECTION_ORDER.filter(
  (k): k is ModeSectionKey => k !== 'other'
);

export function formatDurationCompact(ms: number | null | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '—';
  const totalSec = ms / 1000;
  if (totalSec < 60) {
    return `${totalSec.toFixed(1)}s`;
  }
  const mins = Math.floor(totalSec / 60);
  const remSec = Math.round(totalSec % 60);
  return `${mins}m ${String(remSec).padStart(2, '0')}s`;
}

export function formatDurationDelta(
  lightMs: number | null,
  strongMs: number | null
): string | null {
  if (lightMs === null || strongMs === null) return null;
  const diff = strongMs - lightMs;
  const absFormatted = formatDurationCompact(Math.abs(diff));
  if (Math.abs(diff) < 100) return 'Same time';
  if (diff > 0) {
    const ratio = lightMs >= 500 ? ` (${(strongMs / lightMs).toFixed(1)}×)` : '';
    return `Strong +${absFormatted}${ratio}`;
  }
  const ratio = strongMs >= 500 ? ` (${(lightMs / strongMs).toFixed(1)}×)` : '';
  return `Light +${absFormatted}${ratio}`;
}

export function summarizeVariantShort(key: SectionKey, data: unknown): string {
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
    const words = txt ? txt.split(/\s+/).filter(Boolean).length : 0;
    return `${words} words`;
  }
  if (key === 'skills') {
    const groups = Array.isArray(d.groups)
      ? (d.groups as ResumeData['skills']['groups'])
      : [];
    const total = groups.reduce(
      (s, g) => s + (Array.isArray(g.items) ? g.items.length : 0),
      0
    );
    return `${total} skills (${groups.length} groups)`;
  }
  const items = Array.isArray(d.items) ? d.items : [];
  if (key === 'experience') {
    const bullets = (items as ResumeData['experience']['items']).reduce(
      (s, it) => s + (Array.isArray(it.bullets) ? it.bullets.length : 0),
      0
    );
    return `${items.length} roles · ${bullets} bullets`;
  }
  if (key === 'projects') return `${items.length} projects`;
  if (key === 'education') return `${items.length} entries`;
  if (key === 'certifications') return `${items.length} certs`;
  if (key === 'awards') return `${items.length} awards`;
  return `${items.length} items`;
}

export function getVariantPrimaryCount(key: SectionKey, data: unknown): number {
  if (!data || typeof data !== 'object') return 0;
  const d = data as Record<string, unknown>;
  if (key === 'contact') {
    return Object.values(d).filter((v) =>
      Array.isArray(v) ? v.length > 0 : Boolean(v)
    ).length;
  }
  if (key === 'summary') {
    const txt = typeof d.text === 'string' ? d.text.trim() : '';
    return txt ? txt.split(/\s+/).filter(Boolean).length : 0;
  }
  if (key === 'skills') {
    const groups = Array.isArray(d.groups)
      ? (d.groups as ResumeData['skills']['groups'])
      : [];
    return groups.reduce(
      (s, g) => s + (Array.isArray(g.items) ? g.items.length : 0),
      0
    );
  }
  return Array.isArray(d.items) ? d.items.length : 0;
}

export interface SectionModeMetricRow {
  key: ModeSectionKey;
  light?: SectionRunVariant;
  strong?: SectionRunVariant;
  lightDurationMs: number | null;
  strongDurationMs: number | null;
  timeDeltaLabel: string | null;
  status: 'both-same' | 'both-diff' | 'light-only' | 'strong-only' | 'none';
  lightSummary: string | null;
  strongSummary: string | null;
  countDelta: number | null;
}

export interface ResumeModeMetrics {
  phase1DurationMs: number | null;
  phase1Model: string | null;
  phase1LineCount: number | null;
  lightTotalMs: number | null;
  strongTotalMs: number | null;
  lightSectionCount: number;
  strongSectionCount: number;
  lightModel: string | null;
  strongModel: string | null;
  bothSectionCount: number;
  diffSectionCount: number;
  sameSectionCount: number;
  totalTimeDeltaMs: number | null;
  totalTimeDeltaLabel: string | null;
  hasAnyData: boolean;
  hasBothModes: boolean;
  rows: SectionModeMetricRow[];
}

export function computeResumeModeMetrics(
  hybridMap?: HybridResumeMap | null,
  sectionVariants?: SectionVariantsMap | null
): ResumeModeMetrics {
  const variants = sectionVariants || {};

  let lightTotal = 0;
  let strongTotal = 0;
  let lightCount = 0;
  let strongCount = 0;
  let bothCount = 0;
  let diffCount = 0;
  let sameCount = 0;
  let lightModel: string | null = null;
  let strongModel: string | null = null;

  const rows: SectionModeMetricRow[] = MODE_SECTIONS.map((key) => {
    const entry = variants[key];
    const light = entry?.light;
    const strong = entry?.strong;
    const lightMs = typeof light?.durationMs === 'number' ? light.durationMs : null;
    const strongMs = typeof strong?.durationMs === 'number' ? strong.durationMs : null;

    if (light) {
      lightCount += 1;
      if (lightMs !== null) lightTotal += lightMs;
      if (!lightModel && light.model) lightModel = light.model;
    }
    if (strong) {
      strongCount += 1;
      if (strongMs !== null) strongTotal += strongMs;
      if (!strongModel && strong.model) strongModel = strong.model;
    }

    let status: SectionModeMetricRow['status'] = 'none';
    let countDelta: number | null = null;
    if (light && strong) {
      bothCount += 1;
      const identical = JSON.stringify(light.data) === JSON.stringify(strong.data);
      if (identical) {
        sameCount += 1;
        status = 'both-same';
      } else {
        diffCount += 1;
        status = 'both-diff';
      }
      countDelta =
        getVariantPrimaryCount(key, strong.data) -
        getVariantPrimaryCount(key, light.data);
    } else if (light) {
      status = 'light-only';
    } else if (strong) {
      status = 'strong-only';
    }

    return {
      key,
      light,
      strong,
      lightDurationMs: lightMs,
      strongDurationMs: strongMs,
      timeDeltaLabel: formatDurationDelta(lightMs, strongMs),
      status,
      lightSummary: light ? summarizeVariantShort(key, light.data) : null,
      strongSummary: strong ? summarizeVariantShort(key, strong.data) : null,
      countDelta,
    };
  });

  const phase1DurationMs =
    typeof hybridMap?.durationMs === 'number' ? hybridMap.durationMs : null;
  const lightTotalMs = lightCount > 0 ? lightTotal : null;
  const strongTotalMs = strongCount > 0 ? strongTotal : null;

  // Compute time delta across sections that were run in BOTH modes for apples-to-apples fairness
  let pairedLightMs = 0;
  let pairedStrongMs = 0;
  let hasPaired = false;
  for (const row of rows) {
    if (row.lightDurationMs !== null && row.strongDurationMs !== null) {
      pairedLightMs += row.lightDurationMs;
      pairedStrongMs += row.strongDurationMs;
      hasPaired = true;
    }
  }

  const totalTimeDeltaMs = hasPaired
    ? pairedStrongMs - pairedLightMs
    : lightTotalMs !== null && strongTotalMs !== null
      ? strongTotalMs - lightTotalMs
      : null;

  const totalTimeDeltaLabel = hasPaired
    ? formatDurationDelta(pairedLightMs, pairedStrongMs)
    : formatDurationDelta(lightTotalMs, strongTotalMs);

  const hasBothModes = lightCount > 0 && strongCount > 0;
  const hasAnyData =
    phase1DurationMs !== null || lightCount > 0 || strongCount > 0;

  return {
    phase1DurationMs,
    phase1Model: hybridMap?.modelUsed ?? null,
    phase1LineCount: typeof hybridMap?.lineCount === 'number' ? hybridMap.lineCount : null,
    lightTotalMs,
    strongTotalMs,
    lightSectionCount: lightCount,
    strongSectionCount: strongCount,
    lightModel,
    strongModel,
    bothSectionCount: bothCount,
    diffSectionCount: diffCount,
    sameSectionCount: sameCount,
    totalTimeDeltaMs,
    totalTimeDeltaLabel,
    hasAnyData,
    hasBothModes,
    rows,
  };
}
