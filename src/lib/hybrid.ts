import { z } from 'zod';
import {
  SECTION_ORDER,
  type HybridLineRange,
  type HybridNestedSignals,
  type HybridResumeMap,
  type LLMSettings,
  type ModelTier,
  type RawSectionBlock,
  type SectionKey,
} from '@/src/types/resume';
import {
  buildHybridMapSystemPrompt,
  buildHybridMapUserPrompt,
} from '@/src/lib/prompts';
import { callChatCompletionStream, stripJsonFences } from '@/src/lib/llm';
import { combineBlocksForSection } from '@/src/lib/parser';

export type HybridScanStage =
  | 'preparing'
  | 'reading'
  | 'streaming'
  | 'validating'
  | 'done';

export interface HybridScanProgress {
  stage: HybridScanStage;
  lineCount: number;
  charsReceived: number;
}

const LineRangeSchema = z
  .object({
    start: z.number().finite(),
    end: z.number().finite(),
  })
  .transform(({ start, end }) => {
    const a = Math.max(1, Math.round(start));
    const b = Math.max(1, Math.round(end));
    return a <= b ? { start: a, end: b } : { start: b, end: a };
  });

const HybridMapResponseSchema = z.object({
  ranges: z
    .record(z.string(), z.array(LineRangeSchema).optional().default([]))
    .optional()
    .default({}),
  nestedSignals: z
    .object({
      projectsInExperience: z.boolean().optional().default(false),
      awardsInBullets: z.boolean().optional().default(false),
      mixedCertsAwards: z.boolean().optional().default(false),
      scatteredSkills: z.boolean().optional().default(false),
      complexLayout: z.boolean().optional().default(false),
    })
    .optional()
    .default({
      projectsInExperience: false,
      awardsInBullets: false,
      mixedCertsAwards: false,
      scatteredSkills: false,
      complexLayout: false,
    }),
  notes: z
    .array(z.string())
    .optional()
    .default([])
    .transform((items) =>
      items
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 6)
    ),
});

export function numberResumeLines(fullText: string): {
  lines: string[];
  numberedText: string;
} {
  const normalized = (fullText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  const numberedText = lines.map((line, i) => `L${i + 1}: ${line}`).join('\n');
  return { lines, numberedText };
}

function mergeRanges(ranges: HybridLineRange[], maxLine: number): HybridLineRange[] {
  const clamped = ranges
    .map((r) => ({
      start: Math.max(1, Math.min(maxLine, Math.round(r.start))),
      end: Math.max(1, Math.min(maxLine, Math.round(r.end))),
    }))
    .filter((r) => r.start <= r.end)
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const merged: HybridLineRange[] = [];
  for (const r of clamped) {
    const prev = merged[merged.length - 1];
    if (prev && r.start <= prev.end + 1) {
      prev.end = Math.max(prev.end, r.end);
    } else {
      merged.push({ ...r });
    }
  }
  return merged;
}

export function sliceLinesByRanges(
  lines: string[],
  ranges: HybridLineRange[]
): string {
  if (lines.length === 0 || ranges.length === 0) return '';
  const merged = mergeRanges(ranges, lines.length);
  const chunks: string[] = [];
  for (const r of merged) {
    const slice = lines.slice(r.start - 1, r.end).join('\n').trim();
    if (slice) chunks.push(slice);
  }
  return chunks.join('\n\n').trim();
}

export function createEmptyBucketTexts(): Record<SectionKey, string> {
  return SECTION_ORDER.reduce(
    (acc, key) => {
      acc[key] = '';
      return acc;
    },
    {} as Record<SectionKey, string>
  );
}

/**
 * Deterministic Phase 2 recommendation based on nested/structural signals
 * uncovered by Pass 1 and density of Experience + Projects buckets.
 */
export function computeHybridRecommendation(
  nestedSignals: HybridNestedSignals,
  ranges: Partial<Record<SectionKey, HybridLineRange[]>>,
  bucketTexts: Record<SectionKey, string>,
  lineCount: number
): {
  recommendedPhase2: ModelTier;
  recommendedExpProjStrong: boolean;
  recommendationReason: string;
} {
  const signalLabels: string[] = [];
  if (nestedSignals.projectsInExperience) signalLabels.push('nested projects inside Experience');
  if (nestedSignals.awardsInBullets) signalLabels.push('awards buried inside bullets');
  if (nestedSignals.mixedCertsAwards) signalLabels.push('mixed certifications & awards');
  if (nestedSignals.scatteredSkills) signalLabels.push('scattered skills across sections');
  if (nestedSignals.complexLayout) signalLabels.push('complex/non-standard layout');

  const multiRangeCount = SECTION_ORDER.filter(
    (k) => k !== 'other' && (ranges[k]?.length ?? 0) >= 2
  ).length;

  const expProjLength =
    (bucketTexts.experience?.length ?? 0) + (bucketTexts.projects?.length ?? 0);

  const hasExpProjComplexity =
    nestedSignals.projectsInExperience ||
    nestedSignals.awardsInBullets ||
    expProjLength > 4500 ||
    (ranges.experience?.length ?? 0) >= 2 ||
    (ranges.projects?.length ?? 0) >= 2;

  const heavyOverall =
    nestedSignals.complexLayout ||
    signalLabels.length >= 2 ||
    multiRangeCount >= 3 ||
    lineCount >= 260;

  if (heavyOverall) {
    const why =
      signalLabels.length > 0
        ? `Detected ${signalLabels.join(', ')}.`
        : `Large or fragmented structure (${lineCount} lines across multiple ranges).`;
    return {
      recommendedPhase2: 'strong',
      recommendedExpProjStrong: true,
      recommendationReason: `${why} Strong is recommended on Phase 2 (especially Experience & Projects), or run Light first and compare.`,
    };
  }

  if (hasExpProjComplexity) {
    const why =
      signalLabels.length > 0
        ? `Detected ${signalLabels.join(', ')}.`
        : `Dense Experience & Projects blocks (${Math.round(expProjLength / 100) / 10}k chars).`;
    return {
      recommendedPhase2: 'light',
      recommendedExpProjStrong: true,
      recommendationReason: `${why} Light is fast for simple sections — consider enabling "Keep Strong only for Experience & Projects".`,
    };
  }

  return {
    recommendedPhase2: 'light',
    recommendedExpProjStrong: false,
    recommendationReason:
      'Clean, well-separated sections detected. Light (Fast) is sufficient for Phase 2 formatting.',
  };
}

function buildMockHybridMap(
  lines: string[],
  fallbackBlocks: RawSectionBlock[],
  modelUsed: string,
  durationMs: number
): HybridResumeMap {
  const bucketTexts = createEmptyBucketTexts();
  const ranges: Partial<Record<SectionKey, HybridLineRange[]>> = {};

  for (const key of SECTION_ORDER) {
    const combined = combineBlocksForSection(fallbackBlocks, key);
    if (combined.trim()) {
      bucketTexts[key] = combined;
      ranges[key] = [{ start: 1, end: Math.max(1, Math.min(lines.length, 10)) }];
    }
  }

  const fullLower = lines.join('\n').toLowerCase();
  const nestedSignals: HybridNestedSignals = {
    projectsInExperience: /project\s*[:#1]/i.test(fullLower) && /experience/i.test(fullLower),
    awardsInBullets: /spot award|star of the month|employee of the year|appreciation/i.test(fullLower),
    mixedCertsAwards: /certif/i.test(fullLower) && /award|recognition/i.test(fullLower),
    scatteredSkills: (fullLower.match(/technologies|tools|skills/g) || []).length >= 3,
    complexLayout: lines.length > 180,
  };

  const rec = computeHybridRecommendation(
    nestedSignals,
    ranges,
    bucketTexts,
    lines.length
  );

  return {
    version: 1,
    modelUsed,
    scannedAt: Date.now(),
    durationMs,
    lineCount: lines.length,
    ranges,
    bucketTexts,
    nestedSignals,
    notes: ['Mock Pass 1 map built locally from your parsed section blocks.'],
    ...rec,
  };
}

export function resolvePhase2ModelForSection(
  settings: LLMSettings,
  sectionKey: SectionKey,
  phase2Tier: ModelTier,
  keepStrongForExpProj: boolean
): { tier: ModelTier; model: string } {
  const lightModel = settings.model.trim() || 'llama3.1';
  const strongModel = (settings.strongModel || '').trim() || lightModel;

  const useStrong =
    phase2Tier === 'strong' ||
    (keepStrongForExpProj &&
      (sectionKey === 'experience' || sectionKey === 'projects'));

  return useStrong
    ? { tier: 'strong', model: strongModel }
    : { tier: 'light', model: lightModel };
}

export async function runHybridMapScan(
  fullText: string,
  settings: LLMSettings,
  fallbackBlocks: RawSectionBlock[],
  signal?: AbortSignal,
  onProgress?: (progress: HybridScanProgress) => void
): Promise<HybridResumeMap> {
  const startPerf = performance.now();
  const { lines, numberedText } = numberResumeLines(fullText);
  onProgress?.({ stage: 'preparing', lineCount: lines.length, charsReceived: 0 });
  const strongModelName =
    (settings.strongModel || '').trim() || settings.model.trim() || 'llama3.1';

  const waitWithAbort = (ms: number) =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, ms);
      if (signal) {
        if (signal.aborted) {
          clearTimeout(timer);
          const err = new Error('Cancelled by user.');
          err.name = 'AbortError';
          reject(err);
          return;
        }
        signal.addEventListener(
          'abort',
          () => {
            clearTimeout(timer);
            const err = new Error('Cancelled by user.');
            err.name = 'AbortError';
            reject(err);
          },
          { once: true }
        );
      }
    });

  if (settings.mockMode) {
    onProgress?.({ stage: 'reading', lineCount: lines.length, charsReceived: 0 });
    await waitWithAbort(220);
    onProgress?.({ stage: 'streaming', lineCount: lines.length, charsReceived: 180 });
    await waitWithAbort(180);
    onProgress?.({ stage: 'streaming', lineCount: lines.length, charsReceived: 420 });
    await waitWithAbort(140);
    onProgress?.({ stage: 'validating', lineCount: lines.length, charsReceived: 420 });
    await waitWithAbort(100);
    const durationMs = Math.max(1, Math.round(performance.now() - startPerf));
    onProgress?.({ stage: 'done', lineCount: lines.length, charsReceived: 420 });
    return buildMockHybridMap(
      lines,
      fallbackBlocks,
      'mock-strong-mapper-v1',
      durationMs
    );
  }

  const scanSettings: LLMSettings = {
    ...settings,
    model: strongModelName,
  };

  onProgress?.({ stage: 'reading', lineCount: lines.length, charsReceived: 0 });
  let lastChars = 0;
  const rawOutput = await callChatCompletionStream(
    scanSettings,
    buildHybridMapSystemPrompt(strongModelName),
    buildHybridMapUserPrompt(numberedText),
    true,
    (charsReceived) => {
      lastChars = charsReceived;
      onProgress?.({
        stage: 'streaming',
        lineCount: lines.length,
        charsReceived,
      });
    },
    signal
  );

  onProgress?.({
    stage: 'validating',
    lineCount: lines.length,
    charsReceived: lastChars || rawOutput.length,
  });

  let parsed: z.output<typeof HybridMapResponseSchema>;
  try {
    const candidate = JSON.parse(stripJsonFences(rawOutput));
    parsed = HybridMapResponseSchema.parse(candidate);
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Invalid structural map JSON';
    throw new Error(`Pass 1 structural scan returned invalid map JSON: ${detail}`);
  }

  onProgress?.({
    stage: 'done',
    lineCount: lines.length,
    charsReceived: lastChars || rawOutput.length,
  });

  const ranges: Partial<Record<SectionKey, HybridLineRange[]>> = {};
  const bucketTexts = createEmptyBucketTexts();

  for (const key of SECTION_ORDER) {
    const rawRanges = parsed.ranges[key];
    if (Array.isArray(rawRanges) && rawRanges.length > 0) {
      const merged = mergeRanges(rawRanges, lines.length);
      ranges[key] = merged;
      bucketTexts[key] = sliceLinesByRanges(lines, merged);
    }
    // Safety fallback: if Pass 1 left a clear block completely unmapped, preserve heading-split text
    if (!bucketTexts[key]?.trim()) {
      const fallbackText = combineBlocksForSection(fallbackBlocks, key);
      if (fallbackText.trim()) {
        bucketTexts[key] = fallbackText;
      }
    }
  }

  const durationMs = Math.max(1, Math.round(performance.now() - startPerf));
  const rec = computeHybridRecommendation(
    parsed.nestedSignals,
    ranges,
    bucketTexts,
    lines.length
  );

  return {
    version: 1,
    modelUsed: strongModelName,
    scannedAt: Date.now(),
    durationMs,
    lineCount: lines.length,
    ranges,
    bucketTexts,
    nestedSignals: parsed.nestedSignals,
    notes: parsed.notes,
    rawMapResponse: rawOutput,
    ...rec,
  };
}
