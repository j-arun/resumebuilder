import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import * as mammoth from 'mammoth';
import type { RawSectionBlock, SectionKey } from '@/src/types/resume';

// Bundle the pdf.js worker locally — zero external CDN fetches
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export class OcrRequiredError extends Error {
  pageCount: number;
  extractedChars: number;

  constructor(pageCount: number, extractedChars: number) {
    super(
      `This PDF (${pageCount} ${pageCount === 1 ? 'page' : 'pages'}) has no extractable text (${extractedChars} characters found). It appears to be scanned or image-based and needs OCR before it can be parsed.`
    );
    this.name = 'OcrRequiredError';
    this.pageCount = pageCount;
    this.extractedChars = extractedChars;
  }
}

interface PositionedTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function itemsToOrderedLines(
  items: PositionedTextItem[],
  pageWidth: number
): string[] {
  const cleaned = items.filter((item) => item.str.trim().length > 0);
  if (cleaned.length === 0) return [];

  // Detect clear two-column PDF layouts by checking if items cluster cleanly
  // on the left (< 42%) and right (> 46%) with minimal overlap across the gap
  const midpoint = pageWidth * 0.44;
  const leftItems = cleaned.filter((i) => i.x + i.width <= midpoint + 12);
  const rightItems = cleaned.filter((i) => i.x >= midpoint - 8);
  const spanningItems = cleaned.filter(
    (i) => i.x < midpoint - 8 && i.x + i.width > midpoint + 12
  );

  const isTwoColumn =
    leftItems.length >= 8 &&
    rightItems.length >= 8 &&
    spanningItems.length <= Math.max(4, cleaned.length * 0.12);

  const buildLines = (group: PositionedTextItem[]): string[] => {
    const sorted = [...group].sort((a, b) => {
      const yDiff = b.y - a.y;
      if (Math.abs(yDiff) > 3.5) return yDiff;
      return a.x - b.x;
    });

    const lines: PositionedTextItem[][] = [];
    for (const item of sorted) {
      const current = lines[lines.length - 1];
      if (!current) {
        lines.push([item]);
        continue;
      }
      const prevY = current[0].y;
      if (Math.abs(item.y - prevY) <= 4.0) {
        current.push(item);
      } else {
        lines.push([item]);
      }
    }

    return lines
      .map((line) => {
        line.sort((a, b) => a.x - b.x);
        let out = '';
        for (let i = 0; i < line.length; i++) {
          const item = line[i];
          if (i > 0) {
            const prev = line[i - 1];
            const gap = item.x - (prev.x + prev.width);
            if (gap > 2.2 && !out.endsWith(' ') && !item.str.startsWith(' ')) {
              out += ' ';
            }
          }
          out += item.str;
        }
        return out.replace(/[ \t]+/g, ' ').trim();
      })
      .filter(Boolean);
  };

  if (isTwoColumn) {
    // Keep header spanning lines above the two columns first
    const headerLines = buildLines(
      spanningItems.filter((item) => item.y > 0)
    );
    const maxColumnY = Math.max(
      ...leftItems.map((i) => i.y),
      ...rightItems.map((i) => i.y)
    );
    const trueHeader = spanningItems.filter((i) => i.y >= maxColumnY - 6);
    const footerSpan = spanningItems.filter((i) => i.y < maxColumnY - 6);
    if (trueHeader.length > 0 && footerSpan.length === 0) {
      return [
        ...buildLines(trueHeader),
        ...buildLines(leftItems),
        ...buildLines(rightItems),
      ];
    }
    if (headerLines.length > 0) {
      return [
        ...headerLines,
        ...buildLines(leftItems),
        ...buildLines(rightItems),
      ];
    }
    return [...buildLines(leftItems), ...buildLines(rightItems)];
  }

  return buildLines(cleaned);
}

export interface ParsedDocument {
  text: string;
  pageCount: number;
  usedColumnHeuristic: boolean;
}

export async function parsePdfBuffer(
  buffer: ArrayBuffer
): Promise<ParsedDocument> {
  // Clone bytes because pdf.js transfers/detaches the underlying ArrayBuffer
  const data = new Uint8Array(buffer.slice(0));
  const loadingTask = pdfjsLib.getDocument({ data });
  const pdf = await loadingTask.promise;

  const pageTexts: string[] = [];
  let totalChars = 0;
  let usedColumnHeuristic = false;

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();

    const items: PositionedTextItem[] = [];
    for (const raw of content.items) {
      if ('str' in raw && typeof raw.str === 'string') {
        const tx = raw.transform || [1, 0, 0, 1, 0, 0];
        items.push({
          str: raw.str,
          x: tx[4] ?? 0,
          y: tx[5] ?? 0,
          width: raw.width ?? 0,
          height: raw.height ?? 10,
        });
      }
    }

    const lines = itemsToOrderedLines(items, viewport.width);
    const midpoint = viewport.width * 0.44;
    const leftCount = items.filter(
      (i) => i.str.trim() && i.x + i.width <= midpoint + 12
    ).length;
    const rightCount = items.filter(
      (i) => i.str.trim() && i.x >= midpoint - 8
    ).length;
    if (leftCount >= 8 && rightCount >= 8) {
      usedColumnHeuristic = true;
    }

    const pageStr = lines.join('\n').trim();
    totalChars += pageStr.replace(/\s+/g, '').length;
    if (pageStr) {
      pageTexts.push(pageStr);
    }
  }

  if (totalChars < 30) {
    throw new OcrRequiredError(pdf.numPages, totalChars);
  }

  return {
    text: pageTexts.join('\n\n'),
    pageCount: pdf.numPages,
    usedColumnHeuristic,
  };
}

export async function parseDocxBuffer(
  buffer: ArrayBuffer
): Promise<ParsedDocument> {
  const cloned = buffer.slice(0);
  const result = await mammoth.extractRawText({ arrayBuffer: cloned });
  const text = (result.value || '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (text.replace(/\s+/g, '').length < 15) {
    throw new Error(
      'This DOCX file appears to be empty or contains only images with no readable text.'
    );
  }

  return {
    text,
    pageCount: Math.max(1, Math.ceil(text.length / 2800)),
    usedColumnHeuristic: false,
  };
}

export async function parseResumeFile(
  fileName: string,
  mimeType: string,
  buffer: ArrayBuffer
): Promise<ParsedDocument> {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf') || mimeType === 'application/pdf') {
    return parsePdfBuffer(buffer);
  }
  if (
    lower.endsWith('.docx') ||
    mimeType ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return parseDocxBuffer(buffer);
  }
  throw new Error(
    'Unsupported file format. Please upload a PDF (.pdf) or Word (.docx) file.'
  );
}

const HEADING_PATTERNS: Array<{ key: SectionKey; regex: RegExp }> = [
  {
    key: 'contact',
    regex: /^(contact|contact information|personal details|personal info|header)$/i,
  },
  {
    key: 'summary',
    regex:
      /^(summary|professional summary|career summary|profile|career profile|executive summary|about|about me|objective|career objective)$/i,
  },
  {
    key: 'skills',
    regex:
      /^(skills|technical skills|core skills|core competencies|competencies|technologies|tech stack|tools & technologies|tools|areas of expertise|expertise|skill set)$/i,
  },
  {
    key: 'experience',
    regex:
      /^(experience|work experience|professional experience|employment|employment history|career history|work history|relevant experience)$/i,
  },
  {
    key: 'projects',
    regex:
      /^(?:selected\s+)?(?:project(?:\s+summary|\s+summaries|\s+experience|\s+overview|\s+highlights|\s+details|\s+portfolio|\s+history|\s+work|\s+list(?:ing)?|\s+profile|\s+accomplishments|\s+deliverables)?|projects(?:\s+summary|\s+experience|\s+overview|\s+highlights|\s+details|\s+portfolio|\s*&\s*initiatives|\s+and\s+initiatives)?|selected\s+projects|key\s+projects|major\s+projects|notable\s+projects|personal\s+projects|academic\s+projects|relevant\s+projects|professional\s+projects|client\s+projects|enterprise\s+projects|technical\s+projects|significant\s+projects|delivery\s+projects|featured\s+projects|recent\s+projects|selected\s+project\s+portfolio|portfolio|open\s+source|case\s+studies|key\s+initiatives|initiatives|key\s+assignments|assignments|key\s+engagements|client\s+engagements|engagements|implementations)$/i,
  },
  {
    key: 'education',
    regex:
      /^(education|academic background|academics|academic credentials|qualifications|degrees)$/i,
  },
  {
    key: 'certifications',
    regex:
      /^(?:certifications|certificates|licenses|licenses\s*(?:&|and)\s*certifications|credentials|accreditations|training\s*(?:&|and)\s*certifications|courses\s*(?:&|and)\s*certifications|certifications\s*(?:&|and)\s*awards|awards\s*(?:&|and)\s*certifications)$/i,
  },
  {
    key: 'awards',
    regex:
      /^(?:awards|awards\s*(?:&|and)\s*recognition|awards\s*(?:&|and)\s*recognitions|recognition|recognitions|honors|honours|honors\s*(?:&|and)\s*awards|honours\s*(?:&|and)\s*awards|honors\s*(?:&|and)\s*recognition|achievements\s*(?:&|and)\s*awards|awards\s*(?:&|and)\s*achievements|accolades|commendations)$/i,
  },
  {
    key: 'other',
    regex:
      /^(other|additional|additional information|publications|volunteering|volunteer experience|languages|interests|activities|affiliations|references)$/i,
  },
];

function matchHeading(line: string): SectionKey | null {
  const cleaned = line
    .trim()
    .replace(/^[\d.\-*•]+\s*/, '')
    .replace(/\s*\([^)]{1,24}\)\s*$/, '')
    .replace(/[:\-–—_]+$/, '')
    .trim();

  if (!cleaned || cleaned.length > 56) return null;
  if (cleaned.split(/\s+/).length > 6) return null;
  // Avoid matching sentences ending in periods or containing emails/numbers
  if (cleaned.includes('@') || cleaned.includes('.com') || /,\s*\d{4}/.test(cleaned)) {
    return null;
  }

  for (const pattern of HEADING_PATTERNS) {
    if (pattern.regex.test(cleaned)) {
      return pattern.key;
    }
  }
  return null;
}

let blockCounter = 1;
export function createBlockId(): string {
  blockCounter += 1;
  return `blk_${Date.now()}_${blockCounter}`;
}

/**
 * Splits raw extracted text deterministically into movable section blocks
 * while keeping 100% of the original wording intact.
 */
export function splitIntoSectionBlocks(rawText: string): RawSectionBlock[] {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const blocks: RawSectionBlock[] = [];

  let currentKey: SectionKey = 'contact';
  let currentHeading = 'Header / Contact';
  let buffer: string[] = [];

  const flush = () => {
    const text = buffer.join('\n').trim();
    if (text.length > 0) {
      blocks.push({
        id: createBlockId(),
        sectionKey: currentKey,
        heading: currentHeading,
        text,
        order: blocks.length,
      });
    }
    buffer = [];
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    const matched = matchHeading(trimmed);
    if (matched) {
      flush();
      currentKey = matched;
      currentHeading = trimmed.replace(/[:\-–—_]+$/, '').trim();
    } else {
      buffer.push(rawLine);
    }
  }
  flush();

  if (blocks.length === 0 && rawText.trim().length > 0) {
    return [
      {
        id: createBlockId(),
        sectionKey: 'other',
        heading: 'Unstructured Resume Content',
        text: rawText.trim(),
        order: 0,
      },
    ];
  }

  return blocks.map((b, idx) => ({ ...b, order: idx }));
}

export function combineBlocksForSection(
  blocks: RawSectionBlock[],
  sectionKey: SectionKey
): string {
  return blocks
    .filter((b) => b.sectionKey === sectionKey)
    .sort((a, b) => a.order - b.order)
    .map((b) => b.text.trim())
    .filter(Boolean)
    .join('\n\n');
}
