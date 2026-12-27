import type { ProjectItem } from '@/src/types/resume';
import { parseDateRange } from '@/src/lib/analytics';

const INLINE_DATE_PATTERN =
  /((?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+)?(?:19|20)\d{2}(?:\s*(?:–|—|-|to)\s*(?:present|current|now|ongoing|(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+)?(?:19|20)\d{2}))?|\d{1,2}\/\d{4}\s*(?:–|—|-|to)\s*(?:present|current|now|ongoing|\d{1,2}\/\d{4}))/i;

function extractInlineDates(text: string): { cleaned: string; dates: string | null } {
  const parenMatch = text.match(
    /\(\s*((?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+)?(?:19|20)\d{2}(?:\s*(?:–|—|-|to)\s*(?:present|current|now|ongoing|(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+)?(?:19|20)\d{2}))?|\d{1,2}\/\d{4}\s*(?:–|—|-|to)\s*(?:present|current|now|ongoing|\d{1,2}\/\d{4}))\s*\)/i
  );
  if (parenMatch) {
    return {
      cleaned: text.replace(parenMatch[0], '').replace(/\s{2,}/g, ' ').trim(),
      dates: parenMatch[1].trim(),
    };
  }
  const trailingMatch = text.match(
    /\s*[|,\-–—]\s*((?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+)?(?:19|20)\d{2}(?:\s*(?:–|—|-|to)\s*(?:present|current|now|ongoing|(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+)?(?:19|20)\d{2}))?|\d{1,2}\/\d{4}\s*(?:–|—|-|to)\s*(?:present|current|now|ongoing|\d{1,2}\/\d{4}))\s*$/i
  );
  if (trailingMatch) {
    return {
      cleaned: text.slice(0, trailingMatch.index).trim(),
      dates: trailingMatch[1].trim(),
    };
  }
  return { cleaned: text, dates: null };
}

/**
 * Orders projects chronologically (most recent first) using parsed project dates.
 * Undated projects keep their relative original order after dated projects.
 */
export function sortProjectsByTimeline(projects: ProjectItem[]): ProjectItem[] {
  const indexed = projects.map((item, idx) => {
    const range = parseDateRange(item.dates ?? null);
    const endScore = range ? (range.isCurrent ? 999999 : range.endYear * 12 + range.endMonth) : -1;
    const startScore = range ? range.startYear * 12 + range.startMonth : -1;
    return { item, idx, hasDate: Boolean(range), endScore, startScore };
  });

  const datedCount = indexed.filter((x) => x.hasDate).length;
  if (datedCount < 2) return projects;

  indexed.sort((a, b) => {
    if (a.hasDate !== b.hasDate) return a.hasDate ? -1 : 1;
    if (a.endScore !== b.endScore) return b.endScore - a.endScore;
    if (a.startScore !== b.startScore) return b.startScore - a.startScore;
    return a.idx - b.idx;
  });

  return indexed.map((x) => x.item);
}

/**
 * Pure local browser-side parser for freeform pasted or extracted project blocks.
 * Zero external or cloud LLM requests — keeps confidential project details strictly on device.
 */
export function parsePastedProjects(raw: string): ProjectItem[] {
  const cleaned = raw.trim();
  if (!cleaned) return [];

  const headerPattern =
    /(?:^|\n)\s*(?:[-*•]\s*)?(?:project(?:\s*(?:name|title|#\s*\d+|\d+))?|client\s+project|key\s+project|initiative|engagement|title)\s*[:\-–—]/i;
  const hasExplicitProjectHeader = headerPattern.test(cleaned);

  const blocks = hasExplicitProjectHeader
    ? cleaned
        .split(
          /\n(?=\s*(?:[-*•]\s*)?(?:project(?:\s*(?:name|title|#\s*\d+|\d+))?|client\s+project|key\s+project|initiative|engagement|title)\s*[:\-–—])/i
        )
        .map((b) => b.trim())
        .filter(Boolean)
    : cleaned
        .split(/\n\s*\n+/)
        .map((b) => b.trim())
        .filter(Boolean);

  const results: ProjectItem[] = [];

  for (const block of blocks) {
    const lines = block
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    let name: string | null = null;
    let domain: string | null = null;
    let role: string | null = null;
    let dates: string | null = null;
    const techStack: string[] = [];
    const responsibilities: string[] = [];
    const outcomes: string[] = [];
    let currentField: 'resp' | 'out' | 'tech' | null = null;

    for (const rawLine of lines) {
      const line = rawLine.replace(/^[-*•]\s*/, '').trim();
      if (!line) continue;

      const labelMatch = line.match(/^([A-Za-z][A-Za-z0-9\s/&#]{0,30})\s*[:\-–—]\s*(.*)$/);
      if (labelMatch) {
        const key = labelMatch[1].trim().toLowerCase();
        const val = labelMatch[2].trim();

        if (/^(project(?:\s*(?:name|title|#\s*\d+|\d+))?|client\s+project|key\s+project|initiative|engagement|title|name)$/.test(key)) {
          if (val) {
            const pipeParts = val.split('|').map((p) => p.trim()).filter(Boolean);
            const firstPart = extractInlineDates(pipeParts[0] || val);
            name = firstPart.cleaned || pipeParts[0] || val;
            if (!dates && firstPart.dates) dates = firstPart.dates;
            for (const part of pipeParts.slice(1)) {
              if (!dates && new RegExp(`^${INLINE_DATE_PATTERN.source}$`, 'i').test(part)) {
                dates = part;
              } else if (!domain) {
                domain = part;
              } else if (!role) {
                role = part;
              }
            }
          }
          currentField = 'resp';
          continue;
        }
        if (/^(dates?|years?|period|duration|timeline|timeframe|tenure|when)$/.test(key)) {
          dates = val || dates;
          currentField = null;
          continue;
        }
        if (/^(domain|industry|sector|area|vertical|practice|client|customer|account)$/.test(key)) {
          domain = val || domain;
          currentField = null;
          continue;
        }
        if (/^(role|position|capacity|designation)$/.test(key)) {
          role = val || role;
          currentField = null;
          continue;
        }
        if (/^(tech|tech stack|stack|technologies|tools|skills|environment|platform|platforms)$/.test(key)) {
          if (val) {
            techStack.push(
              ...val
                .split(/[,;|]/)
                .map((s) => s.trim())
                .filter(Boolean)
            );
          }
          currentField = 'tech';
          continue;
        }
        if (/^(outcome|outcomes|impact|results?|achievements?|deliverables?)$/.test(key)) {
          if (val) outcomes.push(val);
          currentField = 'out';
          continue;
        }
        if (/^(project\s+summary|summary|description|overview|responsibilities|scope|details?|objective|solution|contribution)$/.test(key)) {
          if (val) responsibilities.push(val);
          currentField = 'resp';
          continue;
        }
      }

      if (currentField === 'out') {
        outcomes.push(line);
      } else if (currentField === 'tech') {
        techStack.push(
          ...line
            .split(/[,;|]/)
            .map((s) => s.trim())
            .filter(Boolean)
        );
      } else if (!name) {
        const pipeParts = line.split('|').map((p) => p.trim()).filter(Boolean);
        if (pipeParts.length >= 2) {
          const firstPart = extractInlineDates(pipeParts[0]);
          name = firstPart.cleaned || pipeParts[0];
          if (!dates && firstPart.dates) dates = firstPart.dates;
          for (const part of pipeParts.slice(1)) {
            if (!dates && new RegExp(`^${INLINE_DATE_PATTERN.source}$`, 'i').test(part)) {
              dates = part;
            } else if (!domain) {
              domain = part;
            } else if (!role) {
              role = part;
            }
          }
        } else {
          const parsedHeader = extractInlineDates(line);
          name = parsedHeader.cleaned || line;
          if (!dates && parsedHeader.dates) dates = parsedHeader.dates;
        }
        currentField = 'resp';
      } else {
        responsibilities.push(line);
      }
    }

    if (name || responsibilities.length > 0 || outcomes.length > 0) {
      results.push({
        name: name || 'Untitled Project',
        domain,
        role,
        dates,
        techStack: Array.from(new Set(techStack)),
        responsibilities,
        outcomes,
      });
    }
  }

  return sortProjectsByTimeline(results);
}

const PROJECT_HEADING_REGEX =
  /^(?:selected\s+)?(?:project(?:\s+summary|\s+summaries|\s+experience|\s+overview|\s+highlights|\s+details|\s+portfolio|\s+history|\s+work|\s+list(?:ing)?|\s+profile|\s+accomplishments|\s+deliverables)?|projects(?:\s+summary|\s+experience|\s+overview|\s+highlights|\s+details|\s+portfolio|\s*&\s*initiatives|\s+and\s+initiatives)?|selected\s+projects|key\s+projects|major\s+projects|notable\s+projects|personal\s+projects|academic\s+projects|relevant\s+projects|professional\s+projects|client\s+projects|enterprise\s+projects|technical\s+projects|significant\s+projects|delivery\s+projects|featured\s+projects|recent\s+projects|selected\s+project\s+portfolio|project\s+portfolio|portfolio|open\s+source|case\s+studies|key\s+initiatives|initiatives|key\s+assignments|assignments|key\s+engagements|client\s+engagements|engagements|implementations)$/i;

const NON_PROJECT_HEADING_REGEX =
  /^(contact|contact information|personal details|summary|professional summary|career summary|executive summary|profile|about|objective|skills|technical skills|core skills|core competencies|technologies|tech stack|experience|work experience|professional experience|employment|employment history|career history|work history|education|academic background|academics|qualifications|certifications|certificates|licenses|credentials|accreditations|awards|awards\s*(?:&|and)\s*recognition|recognition|recognitions|honors|honours|accolades|publications|languages|interests|volunteering|references|other|additional information)$/i;

function cleanHeadingCandidate(line: string): string {
  return line
    .trim()
    .replace(/^[\d.\-*•]+\s*/, '')
    .replace(/\s*\([^)]{1,24}\)\s*$/, '')
    .replace(/[:\-–—_]+$/, '')
    .trim();
}

/**
 * Scans the entire resume text for project sections (including "Project Summary",
 * "Project Experience", "Key Initiatives", etc.) and explicit inline labeled
 * project blocks ("Project:", "Project Name:", "Project Summary:", etc.).
 */
export function scanTextForProjects(fullText: string): {
  projects: ProjectItem[];
  rawSnippet: string;
} {
  const normalized = (fullText || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return { projects: [], rawSnippet: '' };
  }

  const lines = normalized.split('\n');
  const capturedChunks: string[] = [];

  // Pass 1: capture any sections under project-like headings anywhere in the document
  let inProjectSection = false;
  let sectionBuffer: string[] = [];
  const flushSection = () => {
    const joined = sectionBuffer.join('\n').trim();
    if (joined.length > 0) capturedChunks.push(joined);
    sectionBuffer = [];
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    const cleaned = cleanHeadingCandidate(trimmed);
    const isShortHeading =
      cleaned.length > 0 &&
      cleaned.length <= 56 &&
      cleaned.split(/\s+/).length <= 6 &&
      !cleaned.includes('@') &&
      !cleaned.includes('.com');

    if (isShortHeading && PROJECT_HEADING_REGEX.test(cleaned)) {
      flushSection();
      inProjectSection = true;
      continue;
    }

    if (
      inProjectSection &&
      isShortHeading &&
      NON_PROJECT_HEADING_REGEX.test(cleaned)
    ) {
      flushSection();
      inProjectSection = false;
      continue;
    }

    if (inProjectSection) {
      sectionBuffer.push(rawLine);
    }
  }
  flushSection();

  // Pass 2: if no project heading sections were found, scan for inline labeled project blocks
  if (capturedChunks.length === 0) {
    const inlineStartRegex =
      /^\s*(?:[-*•]\s*)?(?:project(?:\s*(?:name|title|summary|#\s*\d+|\d+))?|client\s+project|key\s+project|initiative|engagement)\s*[:\-–—]\s*\S+/i;
    const inlineAttrRegex =
      /^\s*(?:[-*•]\s*)?(?:dates?|years?|period|duration|timeline|timeframe|tenure|domain|industry|sector|client|customer|role|position|summary|description|overview|responsibilities|scope|details?|outcomes?|impact|results?|achievements?|tech(?:\s+stack)?|stack|technologies|tools|environment|platform)\s*[:\-–—]/i;

    let collecting = false;
    let buf: string[] = [];
    const flushInline = () => {
      const joined = buf.join('\n').trim();
      if (joined.length > 0) capturedChunks.push(joined);
      buf = [];
    };

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      const cleaned = cleanHeadingCandidate(trimmed);

      if (inlineStartRegex.test(rawLine)) {
        flushInline();
        collecting = true;
        buf.push(rawLine);
        continue;
      }

      if (collecting) {
        if (!trimmed) {
          flushInline();
          collecting = false;
          continue;
        }
        if (
          cleaned.length <= 48 &&
          NON_PROJECT_HEADING_REGEX.test(cleaned)
        ) {
          flushInline();
          collecting = false;
          continue;
        }
        if (
          inlineAttrRegex.test(rawLine) ||
          /^[-*•]\s+/.test(trimmed) ||
          buf.length < 8
        ) {
          buf.push(rawLine);
        } else {
          flushInline();
          collecting = false;
        }
      }
    }
    flushInline();
  }

  const rawSnippet = capturedChunks.join('\n\n').trim();
  if (!rawSnippet) {
    return { projects: [], rawSnippet: '' };
  }

  const projects = parsePastedProjects(rawSnippet).filter(
    (p) =>
      Boolean(p.name && p.name !== 'Untitled Project') ||
      p.responsibilities.length > 0 ||
      p.outcomes.length > 0
  );

  return { projects, rawSnippet };
}
