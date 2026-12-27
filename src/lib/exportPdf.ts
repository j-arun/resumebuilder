import { jsPDF } from 'jspdf';
import type {
  ResumeData,
  SectionKey,
  TemplateId,
  TemplateLayout,
} from '@/src/types/resume';
import {
  SECTION_META,
  getDefaultHybridConfigForTemplate,
  getDefaultSectionStylesForTemplate,
  resolveAccentGroup,
  shouldUseSeparateProjectsPage,
  type ExecutiveSectionStyles,
  type HybridChartSource,
  type HybridChartType,
} from '@/src/types/resume';
import {
  buildHybridChartData,
  computeExperienceBreakdown,
  computeRoleBreakdown,
  getRankedSkillYears,
} from '@/src/lib/analytics';

/**
 * Wraps a resume headline/role subtitle across multiple full lines without
 * truncating or adding ellipsis (capped gently at maxLines only for safety).
 */
function wrapHeadlineLines(
  doc: jsPDF,
  text: string,
  fullLineWidth: number,
  ratio = 0.96,
  maxLines = 4
): string[] {
  const maxW = Math.max(80, fullLineWidth * ratio);
  const rawLines = doc.splitTextToSize(text.trim(), maxW) as string[];
  return rawLines.slice(0, maxLines);
}

type EnsureSpaceFn = (currentY: number, needed: number) => number;
type HeadingStyle = 'rule' | 'plain' | 'mono' | 'sidebar' | 'clean' | 'rail';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r, g, b];
    }
  }
  return [30, 41, 59];
}

/**
 * Draws crisp, infinite-resolution vector icons matching the canvas Lucide icons
 * (works natively in free Adobe Acrobat Reader, Preview, Chrome, and Edge).
 */
function drawPdfIcon(
  doc: jsPDF,
  key: SectionKey,
  x: number,
  y: number,
  size: number,
  rgb: [number, number, number]
): void {
  const px = (u: number) => x + (u / 24) * size;
  const py = (v: number) => y + (v / 24) * size;
  const sw = Math.max(0.55, size * 0.082);

  doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
  doc.setLineWidth(sw);
  doc.setLineCap('round');
  doc.setLineJoin('round');

  if (key === 'projects') {
    // Lucide FolderKanban: crisp folder silhouette + 3 kanban columns inside
    const s = size / 24;
    doc.lines(
      [
        [18 * s, 0],
        [2 * s, 2 * s],
        [0, 11 * s],
        [-2 * s, 2 * s],
        [-16 * s, 0],
        [-2 * s, -2 * s],
        [0, -13 * s],
        [2 * s, -2 * s],
        [6 * s, 0],
        [2 * s, 2 * s],
      ],
      px(2),
      py(5),
      [1, 1],
      'S',
      false
    );
    // Clean inner divider/bars matching kanban motif
    doc.line(px(8), py(11), px(8), py(16.5));
    doc.line(px(12), py(11), px(12), py(14));
    doc.line(px(16), py(11), px(16), py(16.5));
  } else if (key === 'education') {
    // Lucide GraduationCap: mortarboard diamond + lower cap band + tassel
    const s = size / 24;
    doc.lines(
      [
        [10 * s, -4.5 * s],
        [10 * s, 4.5 * s],
        [-10 * s, 4.5 * s],
        [-10 * s, -4.5 * s],
      ],
      px(2),
      py(9.5),
      [1, 1],
      'S',
      true
    );
    // Lower head band
    doc.lines(
      [
        [0, 4.5 * s],
        [6 * s, 2.5 * s],
        [6 * s, -2.5 * s],
        [0, -4.5 * s],
      ],
      px(6),
      py(12.2),
      [1, 1],
      'S',
      false
    );
    // Tassel
    doc.line(px(22), py(9.5), px(22), py(16));
  } else if (key === 'skills') {
    // Lucide Cpu: chip outline + inner core + side pins
    doc.roundedRect(px(5.5), py(5.5), (13 / 24) * size, (13 / 24) * size, (2 / 24) * size, (2 / 24) * size, 'S');
    doc.roundedRect(px(9), py(9), (6 / 24) * size, (6 / 24) * size, (0.8 / 24) * size, (0.8 / 24) * size, 'S');
    // Top & bottom pins
    doc.line(px(9.5), py(2), px(9.5), py(5.5));
    doc.line(px(14.5), py(2), px(14.5), py(5.5));
    doc.line(px(9.5), py(18.5), px(9.5), py(22));
    doc.line(px(14.5), py(18.5), px(14.5), py(22));
    // Left & right pins
    doc.line(px(2), py(9.5), px(5.5), py(9.5));
    doc.line(px(2), py(14.5), px(5.5), py(14.5));
    doc.line(px(18.5), py(9.5), px(22), py(9.5));
    doc.line(px(18.5), py(14.5), px(22), py(14.5));
  } else if (key === 'experience') {
    // Lucide Briefcase: body + top handle + center latch line
    doc.roundedRect(px(2.5), py(7), (19 / 24) * size, (13.5 / 24) * size, (2 / 24) * size, (2 / 24) * size, 'S');
    doc.roundedRect(px(8.5), py(3.5), (7 / 24) * size, (3.5 / 24) * size, (1 / 24) * size, (1 / 24) * size, 'S');
    doc.line(px(2.5), py(12.5), px(21.5), py(12.5));
    doc.line(px(12), py(11.3), px(12), py(13.8));
  } else if (key === 'certifications') {
    // Lucide Award: medal circle + two bottom ribbons
    doc.circle(px(12), py(8.5), (5.5 / 24) * size, 'S');
    doc.line(px(9), py(13.2), px(7.2), py(21.5));
    doc.line(px(7.2), py(21.5), px(12), py(18.8));
    doc.line(px(12), py(18.8), px(16.8), py(21.5));
    doc.line(px(16.8), py(21.5), px(15), py(13.2));
  } else if (key === 'awards') {
    // Lucide Trophy: cup body + stem + base + side handles
    doc.roundedRect(px(7), py(3.5), (10 / 24) * size, (10 / 24) * size, (2.2 / 24) * size, (2.2 / 24) * size, 'S');
    doc.line(px(7), py(5.5), px(4), py(5.5));
    doc.line(px(4), py(5.5), px(4.5), py(9.5));
    doc.line(px(4.5), py(9.5), px(7), py(10.5));
    doc.line(px(17), py(5.5), px(20), py(5.5));
    doc.line(px(20), py(5.5), px(19.5), py(9.5));
    doc.line(px(19.5), py(9.5), px(17), py(10.5));
    doc.line(px(12), py(13.5), px(12), py(19.5));
    doc.line(px(8), py(20.5), px(16), py(20.5));
  } else if (key === 'other') {
    // Lucide Layers: three stacked chevrons
    const s = size / 24;
    doc.lines(
      [
        [9.5 * s, -4.5 * s],
        [9.5 * s, 4.5 * s],
        [-9.5 * s, 4.5 * s],
        [-9.5 * s, -4.5 * s],
      ],
      px(2.5),
      py(7.5),
      [1, 1],
      'S',
      true
    );
    doc.lines([[9.5 * s, 4.5 * s], [9.5 * s, -4.5 * s]], px(2.5), py(12), [1, 1], 'S', false);
    doc.lines([[9.5 * s, 4.5 * s], [9.5 * s, -4.5 * s]], px(2.5), py(16.5), [1, 1], 'S', false);
  } else {
    // Lucide FileText (summary/contact)
    doc.roundedRect(px(4.5), py(2.5), (15 / 24) * size, (19 / 24) * size, (1.8 / 24) * size, (1.8 / 24) * size, 'S');
    doc.line(px(8.5), py(8.5), px(15.5), py(8.5));
    doc.line(px(8.5), py(12.5), px(15.5), py(12.5));
    doc.line(px(8.5), py(16.5), px(13), py(16.5));
  }

  doc.setLineCap('butt');
  doc.setLineJoin('miter');
}

function getContactLines(resume: ResumeData): string[] {
  const c = resume.contact;
  return [
    c.email,
    c.phone,
    c.location,
    c.linkedin,
    c.github,
    c.website,
    ...c.otherLinks,
  ].filter((v): v is string => Boolean(v && v.trim()));
}

function getSecondaryContactLines(resume: ResumeData): string[] {
  const c = resume.contact;
  return [
    c.location,
    c.linkedin,
    c.github,
    c.website,
    ...c.otherLinks,
  ].filter((v): v is string => Boolean(v && v.trim()));
}

function mixWithWhite(
  rgb: [number, number, number],
  whiteRatio: number
): [number, number, number] {
  return [
    Math.round(rgb[0] + (255 - rgb[0]) * whiteRatio),
    Math.round(rgb[1] + (255 - rgb[1]) * whiteRatio),
    Math.round(rgb[2] + (255 - rgb[2]) * whiteRatio),
  ];
}

function sanitizeFilename(name: string): string {
  return (
    name
      .trim()
      .replace(/[^a-zA-Z0-9_\- ]+/g, '')
      .replace(/\s+/g, '_') || 'Resume'
  );
}

function formatCredentialId(raw: string): string {
  const cleaned = raw.trim().replace(/^id\s*[:#\-]?\s*/i, '');
  return cleaned ? `ID: ${cleaned}` : '';
}

function hasSectionContent(resume: ResumeData, key: SectionKey): boolean {
  switch (key) {
    case 'summary':
      return Boolean(resume.summary.text?.trim());
    case 'skills':
      return resume.skills.groups.length > 0;
    case 'experience':
      return resume.experience.items.length > 0;
    case 'projects':
      return resume.projects.items.length > 0;
    case 'education':
      return resume.education.items.length > 0;
    case 'certifications':
      return resume.certifications.items.length > 0;
    case 'awards':
      return (resume.awards?.items?.length ?? 0) > 0;
    case 'other':
      return resume.other.items.length > 0;
    default:
      return false;
  }
}

/**
 * Draws a crisp, true vector filled pie wedge (or donut sector) using triangle fan segments.
 * Pure jsPDF vector paths — zero rasterization, razor-sharp at any zoom.
 */
function drawVectorPieChart(
  doc: jsPDF,
  cx: number,
  cy: number,
  radius: number,
  items: Array<{ value: number; color: string }>,
  donut: boolean,
  centerBg: [number, number, number],
  totalLabel?: string,
  totalValue?: string
): void {
  const total = items.reduce((acc, it) => acc + Math.max(0, it.value), 0) || 1;
  let angle = -Math.PI / 2;

  for (const item of items) {
    const val = Math.max(0, item.value);
    if (val <= 0) continue;
    const sweep = (val / total) * Math.PI * 2;
    const endAngle = angle + sweep;
    const steps = Math.max(4, Math.ceil((sweep / (Math.PI * 2)) * 72));
    const [r, g, b] = hexToRgb(item.color);

    doc.setFillColor(r, g, b);
    doc.setDrawColor(r, g, b);
    doc.setLineWidth(0.35);

    for (let i = 0; i < steps; i++) {
      const a1 = angle + (sweep * i) / steps;
      const a2 = angle + (sweep * (i + 1)) / steps;
      const x1 = cx + radius * Math.cos(a1);
      const y1 = cy + radius * Math.sin(a1);
      const x2 = cx + radius * Math.cos(a2);
      const y2 = cy + radius * Math.sin(a2);
      doc.triangle(cx, cy, x1, y1, x2, y2, 'FD');
    }

    angle = endAngle;
  }

  // Thin white separators between slices for clean contrast
  if (items.length > 1) {
    doc.setDrawColor(centerBg[0], centerBg[1], centerBg[2]);
    doc.setLineWidth(1.2);
    let sepAngle = -Math.PI / 2;
    for (const item of items) {
      const val = Math.max(0, item.value);
      if (val <= 0) continue;
      doc.line(
        cx,
        cy,
        cx + (radius + 0.5) * Math.cos(sepAngle),
        cy + (radius + 0.5) * Math.sin(sepAngle)
      );
      sepAngle += (val / total) * Math.PI * 2;
    }
  }

  // Punch clean center hole for donut mode
  if (donut) {
    doc.setFillColor(centerBg[0], centerBg[1], centerBg[2]);
    doc.circle(cx, cy, radius * 0.58, 'F');
    if (totalValue) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(totalValue, cx, totalLabel ? cy + 1 : cy + 3, {
        align: 'center',
      });
      if (totalLabel) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5.5);
        doc.setTextColor(100, 116, 139);
        doc.text(totalLabel.toUpperCase(), cx, cy + 8, { align: 'center' });
      }
    }
  }
}

/**
 * Generates a true vector, selectable-text PDF directly in the browser using jsPDF
 * with built-in PDF standard fonts (zero network fetches, zero paid APIs).
 */
export function exportResumeToPdf(
  resume: ResumeData,
  templateId: TemplateId,
  layout: TemplateLayout
): void {
  const format = layout.pageSize === 'a4' ? 'a4' : 'letter';
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const accentGroup = resolveAccentGroup(layout.accentColor);
  const [ar, ag, ab] = hexToRgb(accentGroup.value);
  const [sr, sg, sb] = hexToRgb(accentGroup.secondary);
  const [tr, tg, tb] = hexToRgb(accentGroup.tintBg);
  const [br, bg, bb] = hexToRgb(accentGroup.softBorder);

  const fontScale =
    layout.density === 'compact'
      ? 0.92
      : layout.density === 'spacious'
        ? 1.04
        : 1;
  const lineGap =
    layout.density === 'compact' ? 12 : layout.density === 'spacious' ? 15 : 13.2;
  const sectionGap =
    layout.density === 'compact' ? 14 : layout.density === 'spacious' ? 22 : 17;

  const isSerif = templateId === 'classic' || templateId === 'executive';
  const baseFont: 'times' | 'helvetica' = isSerif ? 'times' : 'helvetica';
  const hidden = new Set(layout.hiddenSections);
  const useSeparateProjectsPage = shouldUseSeparateProjectsPage(
    templateId,
    layout
  );
  const keyProjectsCountText =
    resume.keyProjectsDisplay?.trim() || String(resume.projects.items.length);
  const hasKeyProjectsMetric =
    Boolean(resume.keyProjectsDisplay?.trim()) ||
    resume.projects.items.length > 0;

  const drawWrapped = (
    text: string,
    x: number,
    startY: number,
    maxWidth: number,
    fontSize: number,
    color: [number, number, number],
    fontName: 'times' | 'helvetica' | 'courier',
    fontStyle: 'normal' | 'bold' | 'italic' | 'bolditalic',
    lineHeight: number,
    ensureSpace: EnsureSpaceFn
  ): number => {
    doc.setFont(fontName, fontStyle);
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(text, Math.max(30, maxWidth)) as string[];
    let cursor = startY;
    for (const line of lines) {
      cursor = ensureSpace(cursor, lineHeight);
      // Re-apply font & color in case a page break occurred
      doc.setFont(fontName, fontStyle);
      doc.setFontSize(fontSize);
      doc.setTextColor(color[0], color[1], color[2]);
      doc.text(line, x, cursor);
      cursor += lineHeight;
    }
    return cursor;
  };

  const renderSectionContent = (
    key: SectionKey,
    x: number,
    width: number,
    startY: number,
    ensureSpace: EnsureSpaceFn,
    headingStyle: HeadingStyle,
    execStyles?: ExecutiveSectionStyles,
    expSpanYears?: number | null
  ): number => {
    let y = ensureSpace(startY, 34);
    const titleText =
      templateId === 'technical'
        ? SECTION_META[key].label.toUpperCase()
        : SECTION_META[key].label;

    const showIcons = execStyles ? execStyles.showIcons !== false : true;
    const iconRgb: [number, number, number] = accentGroup.isMonochrome ? [ar, ag, ab] : [sr, sg, sb];

    if (headingStyle === 'rule') {
      doc.setFont(baseFont, 'bold');
      doc.setFontSize(10 * fontScale);
      doc.setTextColor(ar, ag, ab);
      if (showIcons) {
        drawPdfIcon(doc, key, x, y - 7.8, 8.8, iconRgb);
      }
      doc.text(titleText.toUpperCase(), showIcons ? x + 12 : x, y);
      y += 4;
      doc.setDrawColor(ar, ag, ab);
      doc.setLineWidth(templateId === 'executive' ? 1.1 : 0.65);
      doc.line(x, y, x + width, y);
      y += 14;
    } else if (headingStyle === 'mono') {
      doc.setFont('courier', 'bold');
      doc.setFontSize(9.5 * fontScale);
      doc.setTextColor(ar, ag, ab);
      if (showIcons) {
        drawPdfIcon(doc, key, x, y - 7.6, 8.4, iconRgb);
      }
      doc.text(titleText, showIcons ? x + 11.5 : x, y);
      y += 4;
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.6);
      doc.line(x, y, x + width, y);
      y += 14;
    } else if (headingStyle === 'sidebar') {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9 * fontScale);
      doc.setTextColor(ar, ag, ab);
      if (showIcons) {
        drawPdfIcon(doc, key, x, y - 7.2, 8.0, [ar, ag, ab]);
      }
      doc.text(titleText.toUpperCase(), showIcons ? x + 11 : x, y);
      y += 4;
      doc.setDrawColor(ar, ag, ab);
      doc.setLineWidth(0.55);
      doc.line(x, y, x + width, y);
      y += 13;
    } else if (headingStyle === 'clean') {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.8 * fontScale);
      doc.setTextColor(ar, ag, ab);
      if (showIcons) {
        drawPdfIcon(doc, key, x, y - 7.7, 8.8, iconRgb);
      }
      doc.text(titleText.toUpperCase(), showIcons ? x + 12 : x, y);
      y += 4;
      doc.setDrawColor(br, bg, bb);
      doc.setLineWidth(0.55);
      doc.line(x, y, x + width, y);
      y += 13;
    } else if (headingStyle === 'rail') {
      doc.setFillColor(iconRgb[0], iconRgb[1], iconRgb[2]);
      doc.rect(x, y - 8, 2.5, 10.5, 'F');
      if (showIcons) {
        drawPdfIcon(doc, key, x + 6.5, y - 7.7, 8.6, iconRgb);
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.8 * fontScale);
      doc.setTextColor(ar, ag, ab);
      doc.text(titleText.toUpperCase(), showIcons ? x + 18.5 : x + 7, y);
      y += 14;
    } else {
      if (showIcons) {
        drawPdfIcon(doc, key, x, y - 7.5, 8.4, iconRgb);
      }
      doc.setFont(baseFont, 'bold');
      doc.setFontSize(9.6 * fontScale);
      doc.setTextColor(15, 23, 42);
      doc.text(titleText.toUpperCase(), showIcons ? x + 11.5 : x, y);
      y += 14;
    }

    // SUMMARY
    if (key === 'summary' && resume.summary.text) {
      if (execStyles?.summaryStyle === 'card') {
        const innerPad = 11;
        const innerW = width - innerPad * 2;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.1 * fontScale);
        const lines = doc.splitTextToSize(resume.summary.text, innerW) as string[];
        const hasFacts =
          Boolean(expSpanYears) ||
          resume.experience.items.length > 0 ||
          hasKeyProjectsMetric ||
          resume.certifications.items.length > 0 ||
          (resume.awards?.items?.length ?? 0) > 0 ||
          resume.skills.groups.length > 0;
        const boxH =
          innerPad * 2 +
          lines.length * lineGap +
          (hasFacts ? 18 : -2);

        y = ensureSpace(y, boxH + 6);
        const boxTop = y - 6;
        doc.setFillColor(tr, tg, tb);
        doc.setDrawColor(br, bg, bb);
        doc.setLineWidth(0.7);
        doc.roundedRect(x, boxTop, width, boxH, 3, 3, 'FD');
        doc.setFillColor(
          accentGroup.isMonochrome ? ar : sr,
          accentGroup.isMonochrome ? ag : sg,
          accentGroup.isMonochrome ? ab : sb
        );
        doc.rect(x, boxTop, 3, boxH, 'F');

        let ty = boxTop + innerPad + 6;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.1 * fontScale);
        doc.setTextColor(51, 65, 85);
        for (const line of lines) {
          doc.text(line, x + innerPad, ty);
          ty += lineGap;
        }

        if (hasFacts) {
          const dividerY = ty - 2;
          doc.setDrawColor(226, 232, 240);
          doc.setLineWidth(0.6);
          doc.line(x + innerPad, dividerY, x + width - innerPad, dividerY);

          const facts: string[] = [];
          if (expSpanYears) facts.push(`${expSpanYears} yrs experience`);
          if (resume.experience.items.length > 0)
            facts.push(`${resume.experience.items.length} roles`);
          if (hasKeyProjectsMetric)
            facts.push(
              `${keyProjectsCountText} ${
                keyProjectsCountText === '1' ? 'key project' : 'key projects'
              }`
            );
          if (resume.certifications.items.length > 0)
            facts.push(
              `${resume.certifications.items.length} ${
                resume.certifications.items.length === 1
                  ? 'certification'
                  : 'certifications'
              }`
            );
          if ((resume.awards?.items?.length ?? 0) > 0)
            facts.push(
              `${resume.awards.items.length} ${
                resume.awards.items.length === 1 ? 'award' : 'awards'
              }`
            );
          if (resume.skills.groups.length > 0)
            facts.push(`${resume.skills.groups.length} skill domains`);

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8 * fontScale);
          doc.setTextColor(71, 85, 105);
          doc.text(facts.join('   ·   '), x + innerPad, dividerY + 12);
        }

        return boxTop + boxH + sectionGap;
      }

      if (execStyles?.summaryStyle === 'split' && resume.skills.groups.length > 0) {
        const leftW = width * 0.64;
        const rightX = x + leftW + 18;
        const rightW = width - leftW - 18;
        const topY = y;

        const leftEnd = drawWrapped(
          resume.summary.text,
          x,
          topY,
          leftW,
          9.2 * fontScale,
          [51, 65, 85],
          'helvetica',
          'normal',
          lineGap,
          ensureSpace
        );

        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.7);
        doc.line(x + leftW + 9, topY - 7, x + leftW + 9, Math.max(leftEnd - 4, topY + 34));

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5 * fontScale);
        doc.setTextColor(ar, ag, ab);
        doc.text('CORE FOCUS', rightX, topY);
        let ry = topY + 12;
        for (const g of resume.skills.groups.slice(0, 3)) {
          doc.setFillColor(ar, ag, ab);
          doc.circle(rightX + 2.5, ry - 2.5, 1.8, 'F');
          ry = drawWrapped(
            g.category,
            rightX + 8,
            ry,
            rightW - 8,
            8.4 * fontScale,
            [51, 65, 85],
            'helvetica',
            'normal',
            lineGap * 0.9,
            ensureSpace
          );
        }

        return Math.max(leftEnd, ry) + sectionGap * 0.85;
      }

      y = drawWrapped(
        resume.summary.text,
        x,
        y,
        width,
        9.4 * fontScale,
        [51, 65, 85],
        baseFont,
        'normal',
        lineGap,
        ensureSpace
      );
      return y + sectionGap * 0.7;
    }

    // SKILLS
    if (key === 'skills') {
      if (execStyles?.skillsStyle === 'tiles') {
        const colGap = 10;
        const tileW = (width - colGap) / 2;
        for (let i = 0; i < resume.skills.groups.length; i += 2) {
          const pair = resume.skills.groups.slice(i, i + 2);
          const heights = pair.map((g) => {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.4 * fontScale);
            const wrapped = doc.splitTextToSize(
              g.items.join(' · '),
              tileW - 18
            ) as string[];
            return 24 + wrapped.length * (lineGap * 0.86);
          });
          const rowH = Math.max(...heights, 36);
          y = ensureSpace(y, rowH + 8);
          pair.forEach((g, idx) => {
            const tx = x + idx * (tileW + colGap);
            doc.setFillColor(tr, tg, tb);
            doc.setDrawColor(br, bg, bb);
            doc.setLineWidth(0.65);
            doc.roundedRect(tx, y - 6, tileW, rowH, 2.5, 2.5, 'FD');
            doc.setFillColor(
              accentGroup.isMonochrome ? ar : sr,
              accentGroup.isMonochrome ? ag : sg,
              accentGroup.isMonochrome ? ab : sb
            );
            doc.rect(tx, y - 5.5, 2.4, rowH - 1, 'F');

            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.6 * fontScale);
            doc.setTextColor(ar, ag, ab);
            doc.text(g.category.toUpperCase(), tx + 9, y + 6);

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.4 * fontScale);
            doc.setTextColor(51, 65, 85);
            const wrapped = doc.splitTextToSize(
              g.items.join(' · '),
              tileW - 18
            ) as string[];
            let ty = y + 19;
            for (const line of wrapped) {
              doc.text(line, tx + 9, ty);
              ty += lineGap * 0.86;
            }
          });
          y += rowH + 7;
        }
        return y + sectionGap * 1.15;
      }

      if (execStyles?.skillsStyle === 'bars') {
        const rankedAll = getRankedSkillYears(resume, 16);
        const skillMetaMap = new Map(
          rankedAll.map((s) => [s.name.toLowerCase(), s])
        );
        const maxSkillYears = Math.max(1, ...rankedAll.map((s) => s.years));
        const colGap = 14;
        const barColW = (width - colGap) / 2;

        for (const group of resume.skills.groups) {
          const tracked = group.items
            .map((name) => skillMetaMap.get(name.toLowerCase()) ?? null)
            .filter((item): item is NonNullable<typeof item> => Boolean(item))
            .slice(0, 4);
          const barRows = Math.ceil(tracked.length / 2);
          const estH = lineGap * 1.4 + barRows * 12;
          y = ensureSpace(y, estH);

          // Group category + items line
          const prefix = `${group.category}: `;
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.9 * fontScale);
          const prefixW = doc.getTextWidth(prefix);
          doc.setTextColor(15, 23, 42);
          doc.text(prefix, x, y);

          const remainder = group.items.join(' · ');
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.7 * fontScale);
          doc.setTextColor(51, 65, 85);
          if (width - prefixW < 85) {
            y += lineGap * 0.92;
            y = drawWrapped(
              remainder,
              x,
              y,
              width,
              8.7 * fontScale,
              [51, 65, 85],
              'helvetica',
              'normal',
              lineGap * 0.9,
              ensureSpace
            );
          } else {
            const firstLines = doc.splitTextToSize(remainder, width - prefixW) as string[];
            doc.text(firstLines[0] || '', x + prefixW, y);
            y += lineGap * 0.92;
            if (firstLines.length > 1) {
              const rest = firstLines.slice(1).join(' ');
              y = drawWrapped(
                rest,
                x,
                y,
                width,
                8.7 * fontScale,
                [51, 65, 85],
                'helvetica',
                'normal',
                lineGap * 0.9,
                ensureSpace
              );
            }
          }

          // 2-column horizontal proficiency bars for tracked skills
          if (tracked.length > 0) {
            y += 2;
            for (let r = 0; r < tracked.length; r += 2) {
              y = ensureSpace(y, 13);
              const pair = tracked.slice(r, r + 2);
              pair.forEach((t, idx) => {
                const bx = x + idx * (barColW + colGap);
                const labelW = Math.min(110, Math.max(68, barColW * 0.44));
                const valW = 28;
                const trackX = bx + labelW + 4;
                const trackW = Math.max(36, barColW - labelW - valW - 8);
                const widthPct =
                  typeof t.pct === 'number' && t.pct > 0
                    ? Math.min(100, Math.max(8, t.pct))
                    : Math.min(
                        100,
                        Math.max(10, Math.round((t.years / maxSkillYears) * 100))
                      );

                doc.setFont('helvetica', 'normal');
                doc.setFontSize(7.4 * fontScale);
                doc.setTextColor(51, 65, 85);
                let shortName = t.name;
                while (shortName.length > 4 && doc.getTextWidth(shortName) > labelW) {
                  shortName = `${shortName.slice(0, -2).trimEnd()}…`;
                }
                doc.text(shortName, bx, y + 1);

                // Bar track
                doc.setFillColor(226, 232, 240);
                doc.roundedRect(trackX, y - 3.6, trackW, 4.6, 1.2, 1.2, 'F');
                // Bar fill
                doc.setFillColor(ar, ag, ab);
                doc.roundedRect(
                  trackX,
                  y - 3.6,
                  Math.max(4, (trackW * widthPct) / 100),
                  4.6,
                  1.2,
                  1.2,
                  'F'
                );

                // Right value label
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(7.4 * fontScale);
                doc.setTextColor(
                  accentGroup.isMonochrome ? 75 : sr,
                  accentGroup.isMonochrome ? 85 : sg,
                  accentGroup.isMonochrome ? 99 : sb
                );
                doc.text(
                  t.pct ? `${t.pct}%` : `${t.years}y`,
                  bx + barColW,
                  y + 1,
                  { align: 'right' }
                );
              });
              y += 11.5;
            }
          }
          y += 4;
        }
        return y + sectionGap * 1.15;
      }

      for (const group of resume.skills.groups) {
        y = ensureSpace(y, lineGap * 1.5);
        if (headingStyle === 'sidebar') {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.6 * fontScale);
          doc.setTextColor(15, 23, 42);
          doc.text(group.category, x, y);
          y += lineGap * 0.9;
          y = drawWrapped(
            group.items.join(', '),
            x,
            y,
            width,
            8.3 * fontScale,
            [51, 65, 85],
            'helvetica',
            'normal',
            lineGap * 0.9,
            ensureSpace
          );
          y += 5;
        } else {
          const prefix = `${group.category}: `;
          doc.setFont(baseFont, 'bold');
          doc.setFontSize(9 * fontScale);
          const prefixWidth = doc.getTextWidth(prefix);
          doc.setTextColor(15, 23, 42);
          doc.text(prefix, x, y);

          const remainder = group.items.join(' · ');
          const bodyFont = templateId === 'technical' ? 'courier' : baseFont;
          const bodySize = (templateId === 'technical' ? 8.2 : 9) * fontScale;
          doc.setFont(bodyFont, 'normal');
          doc.setFontSize(bodySize);
          doc.setTextColor(51, 65, 85);

          const availFirst = width - prefixWidth;
          if (availFirst < 90) {
            y += lineGap * 0.95;
            y = drawWrapped(
              remainder,
              x,
              y,
              width,
              bodySize,
              [51, 65, 85],
              bodyFont,
              'normal',
              lineGap * 0.95,
              ensureSpace
            );
          } else {
            const wrapped = doc.splitTextToSize(remainder, availFirst) as string[];
            if (wrapped.length > 0) {
              doc.text(wrapped[0], x + prefixWidth, y);
              y += lineGap * 0.95;
              for (let i = 1; i < wrapped.length; i++) {
                y = ensureSpace(y, lineGap * 0.95);
                doc.setFont(bodyFont, 'normal');
                doc.setFontSize(bodySize);
                doc.setTextColor(51, 65, 85);
                doc.text(wrapped[i], x + prefixWidth, y);
                y += lineGap * 0.95;
              }
            } else {
              y += lineGap;
            }
          }
          y += 2.5;
        }
      }
      return y + sectionGap * 1.05;
    }

    // EXPERIENCE
    if (key === 'experience') {
      const isTimeline = execStyles?.experienceStyle === 'timeline';
      const isCards = execStyles?.experienceStyle === 'cards';
      const items = resume.experience.items;

      for (let idx = 0; idx < items.length; idx++) {
        const item = items[idx];

        if (isCards) {
          const innerPad = 10;
          const innerW = width - innerPad * 2;
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.9 * fontScale);
          const bulletHeights = item.bullets.map((b) => {
            const lines = doc.splitTextToSize(b, innerW - 10) as string[];
            return lines.length * (lineGap * 0.93);
          });
          const headerH = item.location ? 28 : 18;
          const cardH =
            innerPad * 2 +
            headerH +
            bulletHeights.reduce((a, b) => a + b, 0) +
            Math.max(0, item.bullets.length - 1) * 1.5;

          y = ensureSpace(y, Math.min(cardH + 8, 120));
          const cardTop = y - 6;
          doc.setFillColor(255, 255, 255);
          doc.setDrawColor(226, 232, 240);
          doc.setLineWidth(0.7);
          doc.roundedRect(x, cardTop, width, cardH, 3, 3, 'FD');

          let cy = cardTop + innerPad + 6;
          const roleLine = [item.role, item.company].filter(Boolean).join(' · ');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9.6 * fontScale);
          doc.setTextColor(15, 23, 42);
          doc.text(roleLine || 'Role', x + innerPad, cy);

          if (item.dates) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.4 * fontScale);
            doc.setTextColor(ar, ag, ab);
            doc.text(item.dates, x + width - innerPad, cy, { align: 'right' });
          }
          cy += lineGap * 0.88;

          if (item.location) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.2 * fontScale);
            doc.setTextColor(100, 116, 139);
            doc.text(item.location, x + innerPad, cy);
            cy += lineGap * 0.78;
          }

          doc.setDrawColor(241, 245, 249);
          doc.setLineWidth(0.6);
          doc.line(x + innerPad, cy - 3, x + width - innerPad, cy - 3);
          cy += 6;

          for (const bullet of item.bullets) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.9 * fontScale);
            doc.setTextColor(ar, ag, ab);
            doc.text('•', x + innerPad + 1, cy);
            cy = drawWrapped(
              bullet,
              x + innerPad + 10,
              cy,
              innerW - 10,
              8.9 * fontScale,
              [51, 65, 85],
              'helvetica',
              'normal',
              lineGap * 0.93,
              ensureSpace
            );
            cy += 1.5;
          }

          y = Math.max(cardTop + cardH + 9, cy + 6);
          continue;
        }

        // Standard List or Vertical Timeline
        y = ensureSpace(y, lineGap * 2.8);
        const itemStartY = y;
        const leftPad = isTimeline ? 14 : 0;
        const contentW = width - leftPad;

        const roleLine = [item.role, item.company].filter(Boolean).join(' — ');
        doc.setFont(baseFont, 'bold');
        doc.setFontSize(9.8 * fontScale);
        doc.setTextColor(15, 23, 42);
        const dateW = item.dates ? doc.getTextWidth(item.dates) + 14 : 0;
        const roleLines = doc.splitTextToSize(
          roleLine || 'Role',
          Math.max(80, contentW - dateW)
        ) as string[];
        doc.text(roleLines[0], x + leftPad, y);

        if (item.dates) {
          doc.setFont(templateId === 'technical' ? 'courier' : baseFont, 'normal');
          doc.setFontSize(8.4 * fontScale);
          doc.setTextColor(100, 116, 139);
          doc.text(item.dates, x + width, y, { align: 'right' });
        }
        y += lineGap * 0.92;

        if (roleLines.length > 1) {
          for (let ri = 1; ri < roleLines.length; ri++) {
            y = ensureSpace(y, lineGap * 0.9);
            doc.setFont(baseFont, 'bold');
            doc.setFontSize(9.8 * fontScale);
            doc.setTextColor(15, 23, 42);
            doc.text(roleLines[ri], x + leftPad, y);
            y += lineGap * 0.9;
          }
        }

        if (item.location) {
          doc.setFont(baseFont, execStyles ? 'normal' : 'italic');
          doc.setFontSize(8.4 * fontScale);
          doc.setTextColor(100, 116, 139);
          doc.text(item.location, x + leftPad, y);
          y += lineGap * 0.85;
        }

        y += 2;
        for (const bullet of item.bullets) {
          y = ensureSpace(y, lineGap);
          doc.setFont(baseFont, 'normal');
          doc.setFontSize(9 * fontScale);
          doc.setTextColor(ar, ag, ab);
          doc.text('•', x + leftPad + 2, y);
          y = drawWrapped(
            bullet,
            x + leftPad + 11,
            y,
            contentW - 11,
            9 * fontScale,
            [51, 65, 85],
            baseFont,
            'normal',
            lineGap * 0.94,
            ensureSpace
          );
          y += 1.5;
        }

        if (isTimeline) {
          const dotX = x + 4;
          if (idx < items.length - 1 && y > itemStartY) {
            doc.setDrawColor(203, 213, 225);
            doc.setLineWidth(0.8);
            doc.line(dotX, itemStartY + 1, dotX, y + 6);
          }
          doc.setFillColor(
            idx === 0 ? ar : 148,
            idx === 0 ? ag : 163,
            idx === 0 ? ab : 184
          );
          doc.circle(dotX, itemStartY - 3, 2.8, 'F');
        }

        y += 8;
      }
      return y + sectionGap * 0.95;
    }

    // PROJECTS
    if (key === 'projects') {
      const isCaseStudy = execStyles?.projectsStyle === 'case-study';
      const isGrid = execStyles?.projectsStyle === 'grid';
      const projList = resume.projects.items;

      if (isGrid) {
        const colGap = 10;
        const cardW = (width - colGap) / 2;
        const pad = 9;
        const innerW = cardW - pad * 2;
        const bulletIndent = 8.5;

        const measureGridCard = (proj: (typeof projList)[number], idx: number) => {
          const eyebrow = `PROJECT ${String(idx + 1).padStart(2, '0')}`;
          const domainMaxW = innerW * 0.52;
          let domainLines: string[] = [];
          if (proj.domain) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(6.1 * fontScale);
            domainLines = doc.splitTextToSize(proj.domain.toUpperCase(), domainMaxW - 6) as string[];
          }
          const topH = Math.max(10, domainLines.length * 7.8 + 4);

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.8 * fontScale);
          const titleLines = doc.splitTextToSize(proj.name || `Project ${idx + 1}`, innerW) as string[];

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.6 * fontScale);
          const roleMeta = [proj.role, proj.dates].filter(Boolean).join(' · ');
          const roleLines = roleMeta ? (doc.splitTextToSize(roleMeta, innerW) as string[]) : [];

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.2 * fontScale);
          const stackLines =
            proj.techStack.length > 0
              ? (doc.splitTextToSize(proj.techStack.join(' · '), innerW) as string[])
              : [];

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.7 * fontScale);
          const respItems = proj.responsibilities.map(
            (r) => doc.splitTextToSize(r, Math.max(40, innerW - bulletIndent)) as string[]
          );
          const respLinesCount = respItems.reduce((acc, ls) => acc + ls.length, 0);

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.4 * fontScale);
          const outItems = proj.outcomes.map(
            (o) => doc.splitTextToSize(o, Math.max(40, innerW - 10 - bulletIndent)) as string[]
          );
          const outLinesCount = outItems.reduce((acc, ls) => acc + ls.length, 0);

          const outBoxH =
            outItems.length > 0
              ? 14 + outLinesCount * 9.5 + Math.max(0, outItems.length - 1) * 1.2
              : 0;

          const totalH =
            pad +
            topH +
            3 +
            titleLines.length * 10.6 +
            (roleLines.length > 0 ? roleLines.length * 9.4 + 1 : 0) +
            (stackLines.length > 0 ? stackLines.length * 9.2 + 2 : 0) +
            (respItems.length > 0
              ? 3 + respLinesCount * 9.8 + Math.max(0, respItems.length - 1) * 1.2
              : 0) +
            (outBoxH > 0 ? 5 + outBoxH : 0) +
            pad;

          return {
            eyebrow,
            domainLines,
            topH,
            titleLines,
            roleLines,
            stackLines,
            respItems,
            outItems,
            outBoxH,
            totalH,
          };
        };

        for (let i = 0; i < projList.length; i += 2) {
          const pair = projList.slice(i, i + 2);
          const measured = pair.map((p, idx) => measureGridCard(p, i + idx));
          const rowH = Math.max(...measured.map((m) => m.totalH), 64);

          y = ensureSpace(y, Math.min(rowH + 10, pageHeight - 96));
          const rowTop = y - 6;

          pair.forEach((_, idx) => {
            const cx = x + idx * (cardW + colGap);
            const m = measured[idx];

            // Card fill, soft hairline border, rounded corners, accent top bar
            doc.setFillColor(tr, tg, tb);
            doc.setDrawColor(226, 232, 240);
            doc.setLineWidth(0.5);
            doc.roundedRect(cx, rowTop, cardW, rowH, 4, 4, 'FD');
            doc.setFillColor(ar, ag, ab);
            doc.rect(cx + 0.5, rowTop + 0.4, cardW - 1, 2.2, 'F');

            // Eyebrow icon + label & right domain badge
            if (showIcons) {
              drawPdfIcon(doc, 'projects', cx + pad, rowTop + pad - 1.2, 7.6, iconRgb);
            }
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(6.6 * fontScale);
            doc.setTextColor(ar, ag, ab);
            doc.text(m.eyebrow, cx + pad + (showIcons ? 10 : 0), rowTop + pad + 5);

            if (m.domainLines.length > 0) {
              const widestDom = m.domainLines.reduce(
                (maxW, l) => Math.max(maxW, doc.getTextWidth(l)),
                0
              );
              const badgeW = Math.min(innerW * 0.56, widestDom + 8);
              const badgeH = m.domainLines.length * 7.8 + 4;
              const bx = cx + cardW - pad - badgeW;
              const by = rowTop + pad - 1;
              doc.setFillColor(255, 255, 255);
              doc.setDrawColor(br, bg, bb);
              doc.setLineWidth(0.5);
              doc.roundedRect(bx, by, badgeW, badgeH, 1.5, 1.5, 'FD');
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(6.1 * fontScale);
              doc.setTextColor(
                accentGroup.isMonochrome ? ar : sr,
                accentGroup.isMonochrome ? ag : sg,
                accentGroup.isMonochrome ? ab : sb
              );
              let dly = by + 7.2;
              for (const dl of m.domainLines) {
                doc.text(dl, bx + badgeW / 2, dly, { align: 'center' });
                dly += 7.8;
              }
            }

            let cy = rowTop + pad + m.topH + 6;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.8 * fontScale);
            doc.setTextColor(15, 23, 42);
            for (const tl of m.titleLines) {
              doc.text(tl, cx + pad, cy);
              cy += 10.6;
            }

            if (m.roleLines.length > 0) {
              doc.setFont('helvetica', 'normal');
              doc.setFontSize(7.6 * fontScale);
              doc.setTextColor(71, 85, 105);
              for (const rl of m.roleLines) {
                doc.text(rl, cx + pad, cy);
                cy += 9.4;
              }
              cy += 1;
            }

            if (m.stackLines.length > 0) {
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(7.2 * fontScale);
              doc.setTextColor(ar, ag, ab);
              for (const sl of m.stackLines) {
                doc.text(sl, cx + pad, cy);
                cy += 9.2;
              }
              cy += 2;
            }

            if (m.respItems.length > 0) {
              cy += 2;
              for (const itemLines of m.respItems) {
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(7.7 * fontScale);
                doc.setTextColor(
                  accentGroup.isMonochrome ? ar : sr,
                  accentGroup.isMonochrome ? ag : sg,
                  accentGroup.isMonochrome ? ab : sb
                );
                doc.text('•', cx + pad + 0.5, cy);
                doc.setTextColor(51, 65, 85);
                for (const line of itemLines) {
                  doc.text(line, cx + pad + bulletIndent, cy);
                  cy += 9.8;
                }
                cy += 1.2;
              }
            }

            if (m.outItems.length > 0) {
              const boxTop = cy - 2;
              doc.setFillColor(255, 255, 255);
              doc.setDrawColor(br, bg, bb);
              doc.setLineWidth(0.5);
              doc.roundedRect(cx + pad, boxTop, innerW, m.outBoxH, 2, 2, 'FD');
              doc.setFillColor(
                accentGroup.isMonochrome ? ar : sr,
                accentGroup.isMonochrome ? ag : sg,
                accentGroup.isMonochrome ? ab : sb
              );
              doc.rect(cx + pad, boxTop + 0.5, 2, m.outBoxH - 1, 'F');

              doc.setFont('helvetica', 'bold');
              doc.setFontSize(6.5 * fontScale);
              doc.setTextColor(ar, ag, ab);
              doc.text('KEY OUTCOMES', cx + pad + 6, boxTop + 9);

              let oy = boxTop + 17.5;
              for (const itemLines of m.outItems) {
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(7.4 * fontScale);
                doc.setTextColor(
                  accentGroup.isMonochrome ? ar : sr,
                  accentGroup.isMonochrome ? ag : sg,
                  accentGroup.isMonochrome ? ab : sb
                );
                doc.text('•', cx + pad + 6, oy);
                doc.setTextColor(30, 41, 59);
                for (const ol of itemLines) {
                  doc.text(ol, cx + pad + 6 + bulletIndent, oy);
                  oy += 9.5;
                }
                oy += 1.2;
              }
            }
          });

          y = rowTop + rowH + 15;
        }
        return y + sectionGap * 1.0;
      }

      for (let pIdx = 0; pIdx < projList.length; pIdx++) {
        const proj = projList[pIdx];
        const projNumLabel = `PROJECT ${String(pIdx + 1).padStart(2, '0')}`;
        const projFont = templateId === 'technical' ? 'courier' : baseFont;

        if (isCaseStudy) {
          const innerPad = 10;
          const bulletIndent = 9;
          const hasOutcomes = proj.outcomes.length > 0;
          const colGap = 14;
          const leftColW = hasOutcomes
            ? (width - innerPad * 2 - colGap) * 0.6
            : width - innerPad * 2;
          const rightColX = x + innerPad + leftColW + colGap;
          const rightColW = width - innerPad * 2 - leftColW - colGap;

          // Measure wrapped role/dates (capped width) & title (all lines!)
          const roleMeta = [proj.role, proj.dates].filter(Boolean).join(' · ');
          const maxRoleW = roleMeta ? Math.min((width - innerPad * 2) * 0.36, 150) : 0;
          let roleLines: string[] = [];
          let roleReserveW = 0;
          if (roleMeta) {
            doc.setFont(projFont, 'normal');
            doc.setFontSize(8.0 * fontScale);
            roleLines = doc.splitTextToSize(roleMeta, maxRoleW) as string[];
            const widestRole = roleLines.reduce(
              (m, l) => Math.max(m, doc.getTextWidth(l)),
              0
            );
            roleReserveW = Math.min(maxRoleW, widestRole) + 12;
          }

          const titleMaxW = Math.max(80, width - innerPad * 2 - roleReserveW);
          const eyebrowText = [
            projNumLabel,
            proj.domain ? `·  ${proj.domain.toUpperCase()}` : null,
          ]
            .filter(Boolean)
            .join('  ');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.0 * fontScale);
          const eyebrowLines = doc.splitTextToSize(eyebrowText, titleMaxW) as string[];

          doc.setFont(baseFont, 'bold');
          doc.setFontSize(9.4 * fontScale);
          const titleLines = doc.splitTextToSize(
            proj.name || `Project ${pIdx + 1}`,
            titleMaxW
          ) as string[];

          const eyebrowLH = 9.5;
          const titleLH = 12.0;
          const roleLH = 10.5;
          const leftHdrH = eyebrowLines.length * eyebrowLH + titleLines.length * titleLH;
          const rightHdrH = roleLines.length * roleLH;
          const headerH = Math.max(leftHdrH, rightHdrH) + 14;

          doc.setFont(projFont, 'bold');
          doc.setFontSize(8.0 * fontScale);
          const stackLines =
            proj.techStack.length > 0
              ? (doc.splitTextToSize(
                  `Stack: ${proj.techStack.join(' · ')}`,
                  leftColW
                ) as string[])
              : [];

          doc.setFont(baseFont, 'normal');
          doc.setFontSize(8.4 * fontScale);
          const respItems = proj.responsibilities.map(
            (r) => doc.splitTextToSize(r, Math.max(40, leftColW - bulletIndent)) as string[]
          );
          const respLineCount = respItems.reduce((acc, ls) => acc + ls.length, 0);

          doc.setFont(baseFont, 'normal');
          doc.setFontSize(8.1 * fontScale);
          const outItems = proj.outcomes.map(
            (o) => doc.splitTextToSize(o, Math.max(40, rightColW - 14 - bulletIndent)) as string[]
          );
          const outLineCount = outItems.reduce((acc, ls) => acc + ls.length, 0);

          const leftH =
            (stackLines.length > 0 ? stackLines.length * 10.5 + 4 : 0) +
            respLineCount * 11.2 +
            Math.max(0, respItems.length - 1) * 1.5;
          const rightH = hasOutcomes
            ? 20 + outLineCount * 11.0 + Math.max(0, outItems.length - 1) * 1.5
            : 0;
          const bodyH = Math.max(leftH, rightH, 18) + innerPad * 2;
          const totalH = headerH + bodyH;

          y = ensureSpace(y, Math.min(totalH + 10, pageHeight - 96));
          const cardTop = y - 6;

          // Soft card surface & accent stripe (matches airy canvas cards)
          doc.setFillColor(255, 255, 255);
          doc.setDrawColor(226, 232, 240);
          doc.setLineWidth(0.55);
          doc.roundedRect(x, cardTop, width, totalH, 4, 4, 'FD');

          doc.setFillColor(tr, tg, tb);
          doc.roundedRect(x + 0.4, cardTop + 0.4, width - 0.8, headerH, 3.6, 3.6, 'F');
          doc.setDrawColor(226, 232, 240);
          doc.setLineWidth(0.4);
          doc.line(x + 3, cardTop + headerH, x + width - 0.5, cardTop + headerH);

          doc.setFillColor(iconRgb[0], iconRgb[1], iconRgb[2]);
          doc.rect(x, cardTop + 1.5, 2.6, totalH - 3, 'F');

          // Eyebrow icon & wrapped project heading
          let hy = cardTop + 11.8;
          if (showIcons) {
            drawPdfIcon(doc, 'projects', x + innerPad, hy - 6.3, 7.6, iconRgb);
          }
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.0 * fontScale);
          doc.setTextColor(ar, ag, ab);
          eyebrowLines.forEach((el, eIdx) => {
            doc.text(el, x + innerPad + (showIcons && eIdx === 0 ? 10 : 0), hy);
            hy += eyebrowLH;
          });

          doc.setFont(baseFont, 'bold');
          doc.setFontSize(9.4 * fontScale);
          doc.setTextColor(15, 23, 42);
          for (const tl of titleLines) {
            doc.text(tl, x + innerPad, hy);
            hy += titleLH;
          }

          // Wrapped role (right-aligned)
          if (roleLines.length > 0) {
            let ry = cardTop + 12;
            doc.setFont(projFont, 'normal');
            doc.setFontSize(8.0 * fontScale);
            doc.setTextColor(71, 85, 105);
            for (const rl of roleLines) {
              doc.text(rl, x + width - innerPad, ry, { align: 'right' });
              ry += roleLH;
            }
          }

          let ly = cardTop + headerH + innerPad + 2;
          if (stackLines.length > 0) {
            doc.setFont(projFont, 'bold');
            doc.setFontSize(8.0 * fontScale);
            doc.setTextColor(ar, ag, ab);
            for (const sl of stackLines) {
              doc.text(sl, x + innerPad, ly);
              ly += 10.5;
            }
            ly += 3;
          }

          // Responsibilities with hanging-indent bullets
          for (const itemLines of respItems) {
            doc.setFont(baseFont, 'normal');
            doc.setFontSize(8.4 * fontScale);
            doc.setTextColor(
              accentGroup.isMonochrome ? ar : sr,
              accentGroup.isMonochrome ? ag : sg,
              accentGroup.isMonochrome ? ab : sb
            );
            doc.text('•', x + innerPad + 1, ly);
            doc.setTextColor(51, 65, 85);
            for (const rl of itemLines) {
              doc.text(rl, x + innerPad + bulletIndent, ly);
              ly += 11.2;
            }
            ly += 1.5;
          }

          // Outcomes callout box with hanging-indent bullets
          if (hasOutcomes) {
            const boxY = cardTop + headerH + innerPad - 2;
            const boxH = Math.max(24, rightH);
            doc.setFillColor(tr, tg, tb);
            doc.setDrawColor(br, bg, bb);
            doc.roundedRect(rightColX, boxY, rightColW, boxH, 2.5, 2.5, 'FD');
            doc.setFillColor(
              accentGroup.isMonochrome ? ar : sr,
              accentGroup.isMonochrome ? ag : sg,
              accentGroup.isMonochrome ? ab : sb
            );
            doc.rect(rightColX, boxY + 1, 2.2, boxH - 2, 'F');

            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.1 * fontScale);
            doc.setTextColor(ar, ag, ab);
            doc.text('KEY OUTCOMES', rightColX + 7, boxY + 11);

            let oy = boxY + 21.5;
            for (const itemLines of outItems) {
              doc.setFont(baseFont, 'normal');
              doc.setFontSize(8.1 * fontScale);
              doc.setTextColor(
                accentGroup.isMonochrome ? ar : sr,
                accentGroup.isMonochrome ? ag : sg,
                accentGroup.isMonochrome ? ab : sb
              );
              doc.text('•', rightColX + 7, oy);
              doc.setTextColor(30, 41, 59);
              for (const ol of itemLines) {
                doc.text(ol, rightColX + 7 + bulletIndent, oy);
                oy += 11.0;
              }
              oy += 1.5;
            }
          }

          y = cardTop + totalH + 16;
          continue;
        }

        // Distinct project card depiction for Classic / Modern / Executive / Technical / Grid
        const padX = 10;
        const padY = 8;
        const bulletIndent = 9.5;
        const innerW = width - padX * 2;

        // Reserve capped width for role/dates & wrap it safely
        const roleMeta = [proj.role, proj.dates].filter(Boolean).join(' · ');
        const maxRoleW = roleMeta ? Math.min(innerW * 0.36, 145) : 0;
        let roleLines: string[] = [];
        let roleReserveW = 0;
        if (roleMeta) {
          doc.setFont(projFont, 'normal');
          doc.setFontSize(8.0 * fontScale);
          roleLines = doc.splitTextToSize(roleMeta, maxRoleW) as string[];
          const widestRole = roleLines.reduce(
            (m, l) => Math.max(m, doc.getTextWidth(l)),
            0
          );
          roleReserveW = Math.min(maxRoleW, widestRole) + 12;
        }

        const titleMaxW = Math.max(80, innerW - roleReserveW);
        const eyebrowText = [
          projNumLabel,
          proj.domain ? `·  ${proj.domain.toUpperCase()}` : null,
        ]
          .filter(Boolean)
          .join('  ');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.9 * fontScale);
        const eyebrowLines = doc.splitTextToSize(eyebrowText, titleMaxW) as string[];

        doc.setFont(baseFont, 'bold');
        doc.setFontSize(9.6 * fontScale);
        const projTitleLines = doc.splitTextToSize(
          proj.name || `Project ${pIdx + 1}`,
          titleMaxW
        ) as string[];

        doc.setFont(projFont, 'normal');
        doc.setFontSize((templateId === 'technical' ? 8.0 : 8.3) * fontScale);
        const stackLines =
          proj.techStack.length > 0
            ? (doc.splitTextToSize(
                `Stack: ${proj.techStack.join(' · ')}`,
                innerW
              ) as string[])
            : [];

        const bodyLH = Math.max(10.8, lineGap * 0.9);
        doc.setFont(baseFont, 'normal');
        doc.setFontSize(8.7 * fontScale);
        const respItems = proj.responsibilities.map(
          (r) => doc.splitTextToSize(r, Math.max(40, innerW - bulletIndent)) as string[]
        );
        const respLineCount = respItems.reduce((acc, ls) => acc + ls.length, 0);

        doc.setFont(baseFont, 'normal');
        doc.setFontSize(8.5 * fontScale);
        const outItems = proj.outcomes.map(
          (o) => doc.splitTextToSize(o, Math.max(40, innerW - 14 - bulletIndent)) as string[]
        );
        const outLineCount = outItems.reduce((acc, ls) => acc + ls.length, 0);

        const eyebrowLH = 9.2;
        const titleLH = 12.2;
        const roleLH = 10.5;
        const hdrBlockH = Math.max(
          eyebrowLines.length * eyebrowLH + projTitleLines.length * titleLH,
          roleLines.length * roleLH
        );
        const stackBlockH = stackLines.length > 0 ? stackLines.length * 10.4 + 3 : 0;
        const respBlockH =
          respLineCount > 0 ? respLineCount * bodyLH + Math.max(0, respItems.length - 1) * 1.5 + 3 : 0;
        const outBoxH =
          outLineCount > 0 ? 15 + outLineCount * bodyLH + Math.max(0, outItems.length - 1) * 1.2 : 0;
        const cardH =
          padY +
          hdrBlockH +
          (stackBlockH > 0 ? 2 + stackBlockH : 0) +
          (respBlockH > 0 ? 3 + respBlockH : 0) +
          (outBoxH > 0 ? 4 + outBoxH : 0) +
          padY;

        y = ensureSpace(y, Math.min(cardH + 8, pageHeight - 96));
        const cardTop = y - 6;

        // Soft card surface, subtle hairline border, and accent bar
        doc.setFillColor(tr, tg, tb);
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.5);
        doc.roundedRect(x, cardTop, width, cardH, 3.5, 3.5, 'FD');

        doc.setFillColor(iconRgb[0], iconRgb[1], iconRgb[2]);
        doc.rect(x, cardTop + 1.2, 2.5, cardH - 2.4, 'F');

        // Eyebrow icon & ALL wrapped lines of project heading
        let cy = cardTop + padY + 6;
        if (showIcons) {
          drawPdfIcon(doc, 'projects', x + padX, cy - 6.2, 7.6, iconRgb);
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.9 * fontScale);
        doc.setTextColor(ar, ag, ab);
        eyebrowLines.forEach((el, eIdx) => {
          doc.text(el, x + padX + (showIcons && eIdx === 0 ? 10 : 0), cy);
          cy += eyebrowLH;
        });

        doc.setFont(baseFont, 'bold');
        doc.setFontSize(9.6 * fontScale);
        doc.setTextColor(15, 23, 42);
        for (const tl of projTitleLines) {
          doc.text(tl, x + padX, cy);
          cy += titleLH;
        }

        if (roleLines.length > 0) {
          let ry = cardTop + padY + 6.5;
          doc.setFont(projFont, 'normal');
          doc.setFontSize(8.0 * fontScale);
          doc.setTextColor(100, 116, 139);
          for (const rl of roleLines) {
            doc.text(rl, x + width - padX, ry, { align: 'right' });
            ry += roleLH;
          }
        }

        cy = cardTop + padY + hdrBlockH + 4;

        if (stackLines.length > 0) {
          doc.setFont(projFont, 'normal');
          doc.setFontSize((templateId === 'technical' ? 8.0 : 8.3) * fontScale);
          doc.setTextColor(ar, ag, ab);
          for (const sl of stackLines) {
            doc.text(sl, x + padX, cy);
            cy += 10.4;
          }
          cy += 3;
        }

        if (respItems.length > 0) {
          cy += 2;
          for (const itemLines of respItems) {
            doc.setFont(baseFont, 'normal');
            doc.setFontSize(8.7 * fontScale);
            doc.setTextColor(ar, ag, ab);
            doc.text('•', x + padX + 1, cy);
            doc.setTextColor(51, 65, 85);
            for (const line of itemLines) {
              doc.text(line, x + padX + bulletIndent, cy);
              cy += bodyLH;
            }
            cy += 1.5;
          }
        }

        if (outItems.length > 0) {
          const boxTop = cy - 4;
          doc.setFillColor(255, 255, 255);
          doc.rect(x + padX, boxTop, innerW, outBoxH, 'F');
          doc.setFillColor(ar, ag, ab);
          doc.rect(x + padX, boxTop, 1.8, outBoxH, 'F');

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(6.9 * fontScale);
          doc.setTextColor(ar, ag, ab);
          doc.text('KEY OUTCOMES', x + padX + 7, boxTop + 9.5);

          let oy = boxTop + 19.5;
          for (const itemLines of outItems) {
            doc.setFont(baseFont, 'normal');
            doc.setFontSize(8.5 * fontScale);
            doc.setTextColor(ar, ag, ab);
            doc.text('•', x + padX + 7, oy);
            doc.setTextColor(15, 23, 42);
            for (const line of itemLines) {
              doc.text(line, x + padX + 7 + bulletIndent, oy);
              oy += bodyLH;
            }
            oy += 1.2;
          }
        }

        y = cardTop + cardH + 15;
      }
      return y + sectionGap * 0.95;
    }

    // EDUCATION
    if (key === 'education') {
      const isSplitGrid = execStyles?.credentialsStyle === 'split-grid';
      const isRows = execStyles?.credentialsStyle === 'rows';

      if (isSplitGrid) {
        const colGap = 10;
        const cardW = (width - colGap) / 2;
        const pad = 9;
        for (let i = 0; i < resume.education.items.length; i += 2) {
          const pair = resume.education.items.slice(i, i + 2);
          const measured = pair.map((edu) => {
            const eduInnerW = cardW - pad * 2 - (showIcons ? 14 : 4);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.8 * fontScale);
            const degLines = doc.splitTextToSize(
              edu.degree || edu.institution || 'Education',
              eduInnerW
            ) as string[];
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.9 * fontScale);
            const sub = [edu.institution, edu.location, edu.dates]
              .filter(Boolean)
              .join(' · ');
            const subLines = sub
              ? (doc.splitTextToSize(sub, eduInnerW) as string[])
              : [];
            const detLines =
              edu.details.length > 0
                ? (doc.splitTextToSize(
                    edu.details.join(' · '),
                    eduInnerW
                  ) as string[])
                : [];
            const h =
              pad * 2 +
              degLines.length * 10.6 +
              subLines.length * 9.8 +
              detLines.length * 9.5 +
              2;
            return { degLines, subLines, detLines, h };
          });
          const rowH = Math.max(...measured.map((m) => m.h), 38);
          y = ensureSpace(y, rowH + 8);
          const rowTop = y - 6;

          pair.forEach((_, idx) => {
            const cx = x + idx * (cardW + colGap);
            const m = measured[idx];
            doc.setFillColor(tr, tg, tb);
            doc.setDrawColor(br, bg, bb);
            doc.setLineWidth(0.6);
            doc.roundedRect(cx, rowTop, cardW, rowH, 2.5, 2.5, 'FD');
            doc.setFillColor(
              accentGroup.isMonochrome ? ar : sr,
              accentGroup.isMonochrome ? ag : sg,
              accentGroup.isMonochrome ? ab : sb
            );
            doc.rect(cx, rowTop + 0.5, 2.4, rowH - 1, 'F');

            let ty = rowTop + pad + 6;
            const eduPadLeft = showIcons ? pad + 13 : pad + 3;
            if (showIcons) {
              drawPdfIcon(doc, 'education', cx + pad + 2, ty - 6.4, 8.2, iconRgb);
            }
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.8 * fontScale);
            doc.setTextColor(15, 23, 42);
            for (const dl of m.degLines) {
              doc.text(dl, cx + eduPadLeft, ty);
              ty += 10.6;
            }
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.9 * fontScale);
            doc.setTextColor(71, 85, 105);
            for (const sl of m.subLines) {
              doc.text(sl, cx + eduPadLeft, ty);
              ty += 9.8;
            }
            doc.setTextColor(100, 116, 139);
            for (const det of m.detLines) {
              doc.text(det, cx + eduPadLeft, ty);
              ty += 9.5;
            }
          });
          y = rowTop + rowH + 8;
        }
        return y + sectionGap * 1.15;
      }

      for (const edu of resume.education.items) {
        if (isRows) {
          const rowH = edu.details.length > 0 ? 34 : 26;
          y = ensureSpace(y, rowH + 6);
          const rowTop = y - 6;
          doc.setFillColor(255, 255, 255);
          doc.setDrawColor(br, bg, bb);
          doc.setLineWidth(0.6);
          doc.roundedRect(x, rowTop, width, rowH, 2.5, 2.5, 'FD');
          doc.setFillColor(
            accentGroup.isMonochrome ? ar : sr,
            accentGroup.isMonochrome ? ag : sg,
            accentGroup.isMonochrome ? ab : sb
          );
          doc.rect(x, rowTop + 0.5, 2.2, rowH - 1, 'F');

          if (showIcons) {
            drawPdfIcon(doc, 'education', x + 9, rowTop + 6.3, 8.2, iconRgb);
          }
          const eduRowTextX = showIcons ? x + 20.5 : x + 10;
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9 * fontScale);
          doc.setTextColor(15, 23, 42);
          doc.text(edu.degree || edu.institution || 'Education', eduRowTextX, rowTop + 12.5);

          if (edu.dates) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.2 * fontScale);
            doc.setTextColor(100, 116, 139);
            doc.text(edu.dates, x + width - 10, rowTop + 12.5, { align: 'right' });
          }

          const sub = [
            edu.institution,
            edu.location,
            edu.details.length > 0 ? edu.details.join(', ') : null,
          ]
            .filter(Boolean)
            .join(' · ');
          if (sub) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.1 * fontScale);
            doc.setTextColor(100, 116, 139);
            const subLine = doc.splitTextToSize(sub, width - (showIcons ? 31 : 20)) as string[];
            doc.text(subLine[0], eduRowTextX, rowTop + 24);
          }

          y = rowTop + rowH + 7;
          continue;
        }

        y = ensureSpace(y, lineGap * 2);
        const fontChoice = headingStyle === 'sidebar' ? 'helvetica' : baseFont;
        y = drawWrapped(
          edu.degree || edu.institution || 'Education',
          x,
          y,
          headingStyle === 'sidebar' ? width : width * 0.78,
          (headingStyle === 'sidebar' ? 8.8 : 9.4) * fontScale,
          [15, 23, 42],
          fontChoice,
          'bold',
          lineGap * 0.92,
          ensureSpace
        );
        const sub = [edu.institution, edu.location, edu.dates]
          .filter(Boolean)
          .join(' · ');
        if (sub) {
          y = drawWrapped(
            sub,
            x,
            y,
            width,
            8.3 * fontScale,
            [100, 116, 139],
            fontChoice,
            'normal',
            lineGap * 0.88,
            ensureSpace
          );
        }
        if (edu.details.length > 0) {
          y = drawWrapped(
            edu.details.join(' · '),
            x,
            y,
            width,
            8.3 * fontScale,
            [51, 65, 85],
            fontChoice,
            execStyles ? 'normal' : 'italic',
            lineGap * 0.88,
            ensureSpace
          );
        }
        y += 6;
      }
      return y + sectionGap * 1.1;
    }

    // CERTIFICATIONS
    if (key === 'certifications') {
      const isSplitGrid = execStyles?.credentialsStyle === 'split-grid';
      const isRows = execStyles?.credentialsStyle === 'rows';

      if (isSplitGrid) {
        const colGap = 10;
        const cardW = (width - colGap) / 2;
        const pad = 9;
        for (let i = 0; i < resume.certifications.items.length; i += 2) {
          const pair = resume.certifications.items.slice(i, i + 2);
          const measured = pair.map((cert) => {
            const credText = cert.credentialId
              ? formatCredentialId(cert.credentialId)
              : '';
            const certInnerW = cardW - pad * 2 - (showIcons ? 14 : 4);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5 * fontScale);
            const nameLines = doc.splitTextToSize(
              cert.name || 'Certification',
              certInnerW
            ) as string[];
            const sub = [cert.issuer, cert.date, credText]
              .filter(Boolean)
              .join(' · ');
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.8 * fontScale);
            const subLines = sub
              ? (doc.splitTextToSize(sub, certInnerW) as string[])
              : [];
            const h = pad * 2 + nameLines.length * 10.2 + subLines.length * 9.5 + 2;
            return { nameLines, subLines, h };
          });
          const rowH = Math.max(...measured.map((m) => m.h), 32);
          y = ensureSpace(y, rowH + 8);
          const rowTop = y - 6;

          pair.forEach((_, idx) => {
            const cx = x + idx * (cardW + colGap);
            const m = measured[idx];
            doc.setFillColor(tr, tg, tb);
            doc.setDrawColor(br, bg, bb);
            doc.setLineWidth(0.6);
            doc.roundedRect(cx, rowTop, cardW, rowH, 2.5, 2.5, 'FD');
            doc.setFillColor(
              accentGroup.isMonochrome ? ar : sr,
              accentGroup.isMonochrome ? ag : sg,
              accentGroup.isMonochrome ? ab : sb
            );
            doc.rect(cx, rowTop + 0.5, 2.4, rowH - 1, 'F');

            let ty = rowTop + pad + 6;
            const certPadLeft = showIcons ? pad + 13 : pad + 3;
            if (showIcons) {
              drawPdfIcon(doc, 'certifications', cx + pad + 2, ty - 6.4, 8.2, iconRgb);
            }
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5 * fontScale);
            doc.setTextColor(15, 23, 42);
            for (const nl of m.nameLines) {
              doc.text(nl, cx + certPadLeft, ty);
              ty += 10.2;
            }
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.8 * fontScale);
            doc.setTextColor(71, 85, 105);
            for (const sl of m.subLines) {
              doc.text(sl, cx + certPadLeft, ty);
              ty += 9.5;
            }
          });
          y = rowTop + rowH + 8;
        }
        return y + sectionGap * 1.05;
      }

      for (const cert of resume.certifications.items) {
        const credText = cert.credentialId
          ? formatCredentialId(cert.credentialId)
          : '';
        if (isRows) {
          const rowH = 22;
          y = ensureSpace(y, rowH + 5);
          const rowTop = y - 6;
          doc.setFillColor(255, 255, 255);
          doc.setDrawColor(br, bg, bb);
          doc.setLineWidth(0.6);
          doc.roundedRect(x, rowTop, width, rowH, 2.5, 2.5, 'FD');
          doc.setFillColor(
            accentGroup.isMonochrome ? ar : sr,
            accentGroup.isMonochrome ? ag : sg,
            accentGroup.isMonochrome ? ab : sb
          );
          doc.rect(x, rowTop + 0.5, 2.2, rowH - 1, 'F');

          const mainLabel = [cert.name || 'Certification', cert.issuer]
            .filter(Boolean)
            .join(' · ');
          const rightLabel = [cert.date, credText].filter(Boolean).join(' · ');

          if (showIcons) {
            drawPdfIcon(doc, 'certifications', x + 9, rowTop + 7.2, 8.0, iconRgb);
          }
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.6 * fontScale);
          doc.setTextColor(15, 23, 42);
          doc.text(mainLabel, showIcons ? x + 20 : x + 10, rowTop + 14);

          if (rightLabel) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8 * fontScale);
            doc.setTextColor(100, 116, 139);
            doc.text(rightLabel, x + width - 10, rowTop + 14, { align: 'right' });
          }

          y = rowTop + rowH + 6;
          continue;
        }

        y = ensureSpace(y, lineGap * 1.4);
        const mainText = [cert.name, cert.issuer, cert.date]
          .filter(Boolean)
          .join(' — ');
        y = drawWrapped(
          credText ? `${mainText} (${credText})` : mainText,
          x,
          y,
          width,
          (headingStyle === 'sidebar' ? 8.3 : 8.9) * fontScale,
          [51, 65, 85],
          headingStyle === 'sidebar' ? 'helvetica' : baseFont,
          'normal',
          lineGap * 0.9,
          ensureSpace
        );
        y += 2.5;
      }
      return y + sectionGap * 1.05;
    }

    // AWARDS & RECOGNITION
    if (key === 'awards') {
      const awardItems = resume.awards?.items || [];
      const isSplitGrid = execStyles?.credentialsStyle === 'split-grid';
      const isRows = execStyles?.credentialsStyle === 'rows';

      if (isSplitGrid) {
        const colGap = 10;
        const cardW = (width - colGap) / 2;
        const pad = 9;
        for (let i = 0; i < awardItems.length; i += 2) {
          const pair = awardItems.slice(i, i + 2);
          const measured = pair.map((award) => {
            const innerW = cardW - pad * 2 - (showIcons ? 14 : 4);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5 * fontScale);
            const titleLines = doc.splitTextToSize(
              award.title || 'Award',
              innerW
            ) as string[];
            const sub = [award.issuer, award.date].filter(Boolean).join(' · ');
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.8 * fontScale);
            const subLines = sub
              ? (doc.splitTextToSize(sub, innerW) as string[])
              : [];
            const detailLines = award.details
              ? (doc.splitTextToSize(award.details, innerW) as string[])
              : [];
            const h =
              pad * 2 +
              titleLines.length * 10.2 +
              subLines.length * 9.5 +
              detailLines.length * 9.5 +
              2;
            return { titleLines, subLines, detailLines, h };
          });
          const rowH = Math.max(...measured.map((m) => m.h), 32);
          y = ensureSpace(y, rowH + 8);
          const rowTop = y - 6;

          pair.forEach((_, idx) => {
            const cx = x + idx * (cardW + colGap);
            const m = measured[idx];
            doc.setFillColor(tr, tg, tb);
            doc.setDrawColor(br, bg, bb);
            doc.setLineWidth(0.6);
            doc.roundedRect(cx, rowTop, cardW, rowH, 2.5, 2.5, 'FD');
            doc.setFillColor(
              accentGroup.isMonochrome ? ar : sr,
              accentGroup.isMonochrome ? ag : sg,
              accentGroup.isMonochrome ? ab : sb
            );
            doc.rect(cx, rowTop + 0.5, 2.4, rowH - 1, 'F');

            let ty = rowTop + pad + 6;
            const padLeft = showIcons ? pad + 13 : pad + 3;
            if (showIcons) {
              drawPdfIcon(doc, 'awards', cx + pad + 2, ty - 6.4, 8.2, iconRgb);
            }
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5 * fontScale);
            doc.setTextColor(15, 23, 42);
            for (const nl of m.titleLines) {
              doc.text(nl, cx + padLeft, ty);
              ty += 10.2;
            }
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.8 * fontScale);
            doc.setTextColor(71, 85, 105);
            for (const sl of m.subLines) {
              doc.text(sl, cx + padLeft, ty);
              ty += 9.5;
            }
            doc.setTextColor(71, 85, 105);
            for (const dl of m.detailLines) {
              doc.text(dl, cx + padLeft, ty);
              ty += 9.5;
            }
          });
          y = rowTop + rowH + 8;
        }
        return y + sectionGap * 1.05;
      }

      for (const award of awardItems) {
        if (isRows) {
          const rightLabel = award.date || '';
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8 * fontScale);
          const rightW = rightLabel ? doc.getTextWidth(rightLabel) + 12 : 0;
          const textX = showIcons ? x + 20 : x + 10;
          const availW = Math.max(80, width - (textX - x) - rightW - 10);
          const mainLabel = [award.title || 'Award', award.issuer]
            .filter(Boolean)
            .join(' · ');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.6 * fontScale);
          const mainLines = doc.splitTextToSize(mainLabel, availW) as string[];
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.8 * fontScale);
          const detailLines = award.details
            ? (doc.splitTextToSize(award.details, availW) as string[])
            : [];
          const rowH = Math.max(
            22,
            10 + mainLines.length * 10 + detailLines.length * 9.5
          );
          y = ensureSpace(y, rowH + 5);
          const rowTop = y - 6;
          doc.setFillColor(255, 255, 255);
          doc.setDrawColor(br, bg, bb);
          doc.setLineWidth(0.6);
          doc.roundedRect(x, rowTop, width, rowH, 2.5, 2.5, 'FD');
          doc.setFillColor(
            accentGroup.isMonochrome ? ar : sr,
            accentGroup.isMonochrome ? ag : sg,
            accentGroup.isMonochrome ? ab : sb
          );
          doc.rect(x, rowTop + 0.5, 2.2, rowH - 1, 'F');

          if (showIcons) {
            drawPdfIcon(doc, 'awards', x + 9, rowTop + 7.2, 8.0, iconRgb);
          }
          let ty = rowTop + 13.5;
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.6 * fontScale);
          doc.setTextColor(15, 23, 42);
          for (const ml of mainLines) {
            doc.text(ml, textX, ty);
            ty += 10;
          }
          if (detailLines.length > 0) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.8 * fontScale);
            doc.setTextColor(71, 85, 105);
            for (const dl of detailLines) {
              doc.text(dl, textX, ty);
              ty += 9.5;
            }
          }
          if (rightLabel) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8 * fontScale);
            doc.setTextColor(100, 116, 139);
            doc.text(rightLabel, x + width - 10, rowTop + 13.5, {
              align: 'right',
            });
          }
          y = rowTop + rowH + 6;
          continue;
        }

        y = ensureSpace(y, lineGap * 1.4);
        const mainText = [award.title, award.issuer, award.date]
          .filter(Boolean)
          .join(' — ');
        y = drawWrapped(
          award.details ? `${mainText} (${award.details})` : mainText,
          x,
          y,
          width,
          (headingStyle === 'sidebar' ? 8.3 : 8.9) * fontScale,
          [51, 65, 85],
          baseFont,
          'normal',
          lineGap * 0.9,
          ensureSpace
        );
        y += 3;
      }
      return y + sectionGap * 1.05;
    }

    // OTHER
    if (key === 'other') {
      for (const group of resume.other.items) {
        y = ensureSpace(y, lineGap * 1.8);
        if (group.title) {
          doc.setFont(baseFont, 'bold');
          doc.setFontSize(9 * fontScale);
          doc.setTextColor(15, 23, 42);
          doc.text(group.title, x, y);
          y += lineGap * 0.9;
        }
        y = drawWrapped(
          group.items.join(' · '),
          x,
          y,
          width,
          8.8 * fontScale,
          [51, 65, 85],
          baseFont,
          'normal',
          lineGap * 0.9,
          ensureSpace
        );
        y += 5;
      }
      return y + sectionGap * 0.35;
    }

    return y;
  };

  // Sections that stay grouped on a fresh page after a tall Projects section (> 50% of page)
  const TRAILING_AFTER_PROJECTS = new Set<SectionKey>([
    'education',
    'skills',
    'certifications',
    'awards',
  ]);

  const estimateSkillsHeight = (
    width: number,
    execStyles?: ExecutiveSectionStyles
  ): number => {
    const groups = resume.skills.groups;
    if (groups.length === 0) return 0;
    let h = 30; // section heading + spacing
    if (execStyles?.skillsStyle === 'tiles') {
      const colGap = 10;
      const tileW = (width - colGap) / 2;
      for (let i = 0; i < groups.length; i += 2) {
        const pair = groups.slice(i, i + 2);
        const heights = pair.map((g) => {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.4 * fontScale);
          const wrapped = doc.splitTextToSize(
            g.items.join(' · '),
            tileW - 18
          ) as string[];
          return 24 + wrapped.length * (lineGap * 0.86);
        });
        h += Math.max(...heights, 36) + 7;
      }
      return h + 8;
    }
    if (execStyles?.skillsStyle === 'bars') {
      const rankedAll = getRankedSkillYears(resume, 16);
      const skillMetaMap = new Map(
        rankedAll.map((s) => [s.name.toLowerCase(), s])
      );
      for (const group of groups) {
        const trackedCount = group.items
          .filter((name) => skillMetaMap.has(name.toLowerCase()))
          .slice(0, 4).length;
        const barRows = Math.ceil(trackedCount / 2);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.7 * fontScale);
        const lines = doc.splitTextToSize(
          `${group.category}: ${group.items.join(' · ')}`,
          width
        ) as string[];
        h += Math.max(1, lines.length) * (lineGap * 0.92) + barRows * 11.5 + 8;
      }
      return h + 8;
    }
    const bodyFont = templateId === 'technical' ? 'courier' : baseFont;
    const bodySize = (templateId === 'technical' ? 8.2 : 9) * fontScale;
    for (const group of groups) {
      doc.setFont(bodyFont, 'normal');
      doc.setFontSize(bodySize);
      const lines = doc.splitTextToSize(
        `${group.category}: ${group.items.join(' · ')}`,
        width
      ) as string[];
      h += Math.max(1, lines.length) * (lineGap * 0.95) + 4;
    }
    return h + 8;
  };

  if (templateId === 'modern') {
    const sidebarW = pageWidth * 0.31;
    const mainX = sidebarW + 24;
    const mainW = pageWidth - mainX - 36;
    const bottomMargin = 38;

    const drawSidebarBg = () => {
      doc.setFillColor(241, 245, 249);
      doc.rect(0, 0, sidebarW, pageHeight, 'F');
      doc.setFillColor(ar, ag, ab);
      doc.rect(0, 0, pageWidth, 6, 'F');
    };

    drawSidebarBg();

    // Header inside sidebar
    let sideY = 32;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18 * fontScale);
    doc.setTextColor(15, 23, 42);
    const nameLines = doc.splitTextToSize(
      resume.contact.fullName || 'Your Name',
      sidebarW - 34
    ) as string[];
    for (const line of nameLines) {
      doc.text(line, 20, sideY);
      sideY += 20;
    }
    if (resume.contact.headline) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5 * fontScale);
      doc.setTextColor(ar, ag, ab);
      const hlLines = wrapHeadlineLines(
        doc,
        resume.contact.headline,
        sidebarW - 34,
        0.98,
        4
      );
      for (const line of hlLines) {
        doc.text(line, 20, sideY);
        sideY += 12;
      }
    }
    sideY += 10;

    // Sidebar never triggers page breaks by itself; just advances cleanly
    const ensureSideSpace: EnsureSpaceFn = (curY) => curY;

    const emailVal = resume.contact.email?.trim() || '';
    const phoneVal = resume.contact.phone?.trim() || '';
    const secondarySide = getSecondaryContactLines(resume);
    const contactLines = getContactLines(resume);
    if (contactLines.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9 * fontScale);
      doc.setTextColor(ar, ag, ab);
      doc.text('CONTACT', 20, sideY);
      sideY += 4;
      doc.setDrawColor(ar, ag, ab);
      doc.setLineWidth(0.6);
      doc.line(20, sideY, sidebarW - 18, sideY);
      sideY += 10;

      const badgeW = sidebarW - 38;
      const borderRgb = mixWithWhite([ar, ag, ab], 0.65);
      for (const primaryVal of [emailVal, phoneVal]) {
        if (!primaryVal) continue;
        const pLines = doc.splitTextToSize(primaryVal, badgeW - 10) as string[];
        const boxH = pLines.length * 10 + 7;
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(borderRgb[0], borderRgb[1], borderRgb[2]);
        doc.setLineWidth(0.6);
        doc.roundedRect(20, sideY - 6, badgeW, boxH, 2.5, 2.5, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8 * fontScale);
        doc.setTextColor(15, 23, 42);
        let py = sideY + 3.5;
        for (const pl of pLines) {
          doc.text(pl, 25, py);
          py += 10;
        }
        sideY += boxH + 4;
      }

      for (const line of secondarySide) {
        sideY = drawWrapped(
          line,
          20,
          sideY + 1,
          badgeW,
          8 * fontScale,
          [71, 85, 105],
          'helvetica',
          'normal',
          11,
          ensureSideSpace
        );
      }
      sideY += 10;
    }

    for (const key of layout.sidebarOrder) {
      if (hidden.has(key) || !hasSectionContent(resume, key)) continue;
      sideY = renderSectionContent(
        key,
        20,
        sidebarW - 38,
        sideY,
        ensureSideSpace,
        'sidebar'
      );
    }

    let mainY = 32;
    const ensureMainSpace: EnsureSpaceFn = (curY, needed) => {
      if (curY + needed > pageHeight - bottomMargin) {
        doc.addPage();
        drawSidebarBg();
        return 42;
      }
      return curY;
    };

    for (const key of layout.mainOrder) {
      if (hidden.has(key) || !hasSectionContent(resume, key)) continue;
      mainY = renderSectionContent(
        key,
        mainX,
        mainW,
        mainY,
        ensureMainSpace,
        'rule'
      );
    }
  } else if (
    templateId === 'executive-visual' ||
    templateId === 'executive-boardroom' ||
    templateId === 'executive-hybrid'
  ) {
    const isHybrid = templateId === 'executive-hybrid';
    const isBoardroom = templateId === 'executive-boardroom' || isHybrid;
    const hybridCfg =
      layout.hybridConfig ?? getDefaultHybridConfigForTemplate(templateId);
    const execStyles =
      layout.sectionStyles ?? getDefaultSectionStylesForTemplate(templateId);
    const marginX = 28;
    const contentW = pageWidth - marginX * 2;
    const bottomMargin = 38;
    const expBreakdown = computeExperienceBreakdown(
      resume.experience.items,
      layout.accentColor
    );
    const roleBreakdown = computeRoleBreakdown(
      resume.experience.items,
      layout.accentColor,
      resume.roleGroups
    );
    const focusRole = hybridCfg.focusRole ?? null;
    const rankedSkills = getRankedSkillYears(resume, 8);
    let y = 0;

    const drawHeaderContacts = (
      startX: number,
      startY: number,
      maxW: number,
      dark: boolean,
      alignCenter = false,
      fontName: 'times' | 'helvetica' | 'courier' = 'helvetica'
    ): number => {
      const emailVal = resume.contact.email?.trim() || '';
      const phoneVal = resume.contact.phone?.trim() || '';
      const primaryItems = [emailVal, phoneVal].filter(Boolean);
      const secondaryLine = getSecondaryContactLines(resume).join('  ·  ');
      let cy = startY;

      if (primaryItems.length > 0) {
        doc.setFont(fontName, 'bold');
        doc.setFontSize(8.2 * fontScale);
        const padX = 6;
        const gapX = 6;
        const pillH = 13.5;

        const pills = primaryItems.map((text) => ({
          text,
          w: doc.getTextWidth(text) + padX * 2,
        }));
        const totalW =
          pills.reduce((sum, p) => sum + p.w, 0) + gapX * (pills.length - 1);

        let px = alignCenter ? startX + Math.max(0, (maxW - totalW) / 2) : startX;
        const fillRgb: [number, number, number] = dark
          ? mixWithWhite([ar, ag, ab], 0.16)
          : [tr, tg, tb];
        const borderRgb: [number, number, number] = dark
          ? mixWithWhite([ar, ag, ab], 0.34)
          : [br, bg, bb];

        for (const p of pills) {
          if (px !== startX && px + p.w > startX + maxW) {
            cy += pillH + 3;
            px = startX;
          }
          doc.setFillColor(fillRgb[0], fillRgb[1], fillRgb[2]);
          doc.setDrawColor(borderRgb[0], borderRgb[1], borderRgb[2]);
          doc.setLineWidth(0.6);
          doc.roundedRect(px, cy - 9.2, p.w, pillH, 2.5, 2.5, 'FD');
          doc.setTextColor(dark ? 255 : 15, dark ? 255 : 23, dark ? 255 : 42);
          doc.text(p.text, px + padX, cy + 0.3);
          px += p.w + gapX;
        }
        cy += 13;
      }

      if (secondaryLine) {
        doc.setFont(fontName, 'normal');
        doc.setFontSize(7.9 * fontScale);
        if (dark) {
          doc.setTextColor(219, 228, 239);
        } else {
          doc.setTextColor(71, 85, 105);
        }
        const cLines = doc.splitTextToSize(secondaryLine, maxW) as string[];
        for (const l of cLines.slice(0, 2)) {
          doc.text(
            l,
            alignCenter ? startX + maxW / 2 : startX,
            cy,
            alignCenter ? { align: 'center' } : undefined
          );
          cy += 10;
        }
      }

      return cy;
    };

    const drawHeaderPhoto = (topY: number, bandH: number) => {
      if (!resume.photoDataUrl) return;
      try {
        const size = Math.min(68, Math.max(54, bandH - 18));
        const px = pageWidth - marginX - size;
        const py = topY + (bandH - size) / 2;
        const imgFormat = resume.photoDataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
        doc.addImage(resume.photoDataUrl, imgFormat, px, py, size, size);
      } catch {
        // Ignore malformed image data gracefully
      }
    };

    // Unified clean white executive masthead with crisp top accent bar
    doc.setFillColor(ar, ag, ab);
    doc.rect(0, 0, pageWidth, 5, 'F');

    const textMaxW = resume.photoDataUrl
      ? Math.min(contentW * 0.64, pageWidth - marginX - 110)
      : contentW;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22 * fontScale);
    doc.setTextColor(15, 23, 42);
    doc.text(resume.contact.fullName || 'Your Name', marginX, 30);

    let extraLineH = 0;
    if (resume.contact.headline) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5 * fontScale);
      doc.setTextColor(ar, ag, ab);
      const hlLines = wrapHeadlineLines(doc, resume.contact.headline, textMaxW, 0.98, 4);
      let hly = 46;
      for (const hl of hlLines) {
        doc.text(hl, marginX, hly);
        hly += 13;
      }
      if (hlLines.length > 1) extraLineH = (hlLines.length - 1) * 13;
    }

    const contactBottom = drawHeaderContacts(
      marginX,
      62 + extraLineH,
      textMaxW,
      false,
      false,
      'helvetica'
    );

    const ruleY = Math.max(contactBottom + 2, 84 + extraLineH);
    drawHeaderPhoto(5, ruleY - 5);

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.8);
    doc.line(0, ruleY, pageWidth, ruleY);

    if (isBoardroom) {
      // Fact-derived metric strip directly under clean masthead
      const stripY = ruleY;
      doc.setFillColor(tr, tg, tb);
      doc.rect(0, stripY, pageWidth, 36, 'F');
      doc.setDrawColor(br, bg, bb);
      doc.setLineWidth(0.7);
      doc.line(0, stripY + 36, pageWidth, stripY + 36);

      const metrics: Array<[string, string]> = [
        ['CAREER SPAN', expBreakdown ? `${expBreakdown.spanYears} yrs` : '—'],
        ['ROLES HELD', String(resume.experience.items.length)],
        ['KEY PROJECTS', keyProjectsCountText],
      ];
      if (resume.certifications.items.length > 0) {
        metrics.push([
          'CERTIFICATIONS',
          String(resume.certifications.items.length),
        ]);
      }
      if ((resume.awards?.items?.length ?? 0) > 0) {
        metrics.push(['AWARDS', String(resume.awards.items.length)]);
      }
      const cellW = contentW / metrics.length;
      metrics.forEach(([label, val], idx) => {
        const cx = marginX + idx * cellW;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.8);
        if (accentGroup.isMonochrome) {
          doc.setTextColor(75, 85, 99);
        } else {
          doc.setTextColor(sr, sg, sb);
        }
        doc.text(label, cx, stripY + 13);
        doc.setFontSize(11.5);
        doc.setTextColor(ar, ag, ab);
        doc.text(val, cx, stripY + 27);
        if (idx > 0) {
          doc.setDrawColor(br, bg, bb);
          doc.line(cx - 8, stripY + 7, cx - 8, stripY + 29);
        }
      });

      y = stripY + 48;
    } else {
      y = ruleY + 14;
    }

    // Visual Snapshot Box with true vector Timeline, Bar, solid Pie, and Donut charts
    // Pass measureOnly=true to compute exact height so wrapped full role names never overflow.
    const drawHybridColumn = (
      x: number,
      colW: number,
      boxY: number,
      source: HybridChartSource,
      chartType: HybridChartType,
      activeFocusRole?: string | null,
      measureOnly = false
    ): number => {
      const isRoleSource =
        source === 'experience-role' || source === 'experience-timeline';
      const data = buildHybridChartData(
        source,
        resume,
        layout.accentColor,
        isRoleSource ? activeFocusRole : null
      );
      const focusNorm =
        isRoleSource && activeFocusRole
          ? activeFocusRole.trim().toLowerCase()
          : '';

      if (!measureOnly) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.4);
        doc.setTextColor(ar, ag, ab);
        doc.text(data.title.toUpperCase(), x, boxY + 15);
      }

      if (chartType === 'timeline' && (roleBreakdown || expBreakdown)) {
        type PdfRow = {
          primary: string;
          secondary: string;
          startYear: number;
          endYear: number;
          years: number;
          color: string;
          isCurrent: boolean;
          dimmed: boolean;
        };

        let segs: PdfRow[] = [];
        let min = 2020;
        let max = 2025;

        if (isRoleSource && roleBreakdown) {
          let list = roleBreakdown.rolesByTimeline.slice(0, 4);
          if (focusNorm) {
            const found = roleBreakdown.rolesByTimeline.find(
              (r) =>
                r.role.trim().toLowerCase() === focusNorm || r.key === focusNorm
            );
            if (found) {
              list = [found, ...list.filter((r) => r.key !== found.key)].slice(0, 4);
            }
          }
          segs = list.map((r) => ({
            primary: r.role,
            secondary: '',
            startYear: r.startYear,
            endYear: r.endYear,
            years: r.years,
            color: r.color,
            isCurrent: r.isCurrent,
            dimmed:
              Boolean(focusNorm) &&
              r.role.trim().toLowerCase() !== focusNorm &&
              r.key !== focusNorm,
          }));
          min = roleBreakdown.minYear;
          max = Math.max(roleBreakdown.maxYear + 1, min + 1);
        } else if (expBreakdown) {
          segs = expBreakdown.segments.slice(0, 4).map((seg) => ({
            primary: seg.company,
            secondary: seg.role && seg.role !== 'Role' ? seg.role : '',
            startYear: seg.startYear,
            endYear: seg.endYear,
            years: seg.years,
            color: seg.color,
            isCurrent: seg.isCurrent,
            dimmed: false,
          }));
          min = expBreakdown.minYear;
          max = Math.max(expBreakdown.maxYear + 1, min + 1);
        }

        const span = max - min;
        const rowTop = boxY + 26;

        // Pre-wrap full role/company names so nothing is ever truncated
        const laidOut = segs.map((seg) => {
          const yrsText = seg.years === 1 ? '1 yr' : `${seg.years} yrs`;
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(6.8);
          const yrsW = doc.getTextWidth(yrsText);
          const fullLabel = seg.secondary
            ? `${seg.primary} · ${seg.secondary}`
            : seg.primary;
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.1);
          const labelLines = doc.splitTextToSize(
            fullLabel,
            Math.max(52, colW - yrsW - 8)
          ) as string[];
          const labelH = Math.max(1, labelLines.length) * 8.4;
          return { seg, yrsText, labelLines, labelH, rowAdvance: labelH + 11.5 };
        });

        const totalRowsH = laidOut.reduce((acc, r) => acc + r.rowAdvance, 0);
        const axisY = rowTop + totalRowsH + 1;
        const colHeight = axisY - boxY + 14;
        if (measureOnly) return colHeight;

        // Vertical year gridlines
        const tickCount = Math.min(4, Math.max(2, span));
        const ticks: number[] = [];
        for (let i = 0; i <= tickCount; i++) {
          const yr = Math.round(min + (span * i) / tickCount);
          if (!ticks.includes(yr)) ticks.push(yr);
        }
        if (!ticks.includes(max)) ticks.push(max);

        for (const yr of ticks) {
          const tx = x + ((yr - min) / span) * colW;
          doc.setDrawColor(226, 232, 240);
          doc.setLineWidth(0.5);
          doc.line(tx, rowTop - 4, tx, axisY);
        }

        let by = rowTop;
        for (const { seg, yrsText, labelLines, labelH, rowAdvance } of laidOut) {
          const rawRgb = hexToRgb(seg.color);
          const [sr, sg, sb] = seg.dimmed
            ? mixWithWhite(rawRgb, 0.65)
            : rawRgb;
          const textRgb: [number, number, number] = seg.dimmed
            ? [148, 163, 184]
            : [15, 23, 42];
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.1);
          doc.setTextColor(textRgb[0], textRgb[1], textRgb[2]);
          labelLines.forEach((line, lIdx) => {
            doc.text(line, x, by + 3 + lIdx * 8.4);
          });

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(6.8);
          doc.setTextColor(seg.dimmed ? 148 : 51, seg.dimmed ? 163 : 65, seg.dimmed ? 184 : 85);
          doc.text(yrsText, x + colW, by + 3, { align: 'right' });

          // Rounded track placed cleanly beneath wrapped role label
          const barY = by + labelH - 2.6;
          const barH = 6;
          doc.setFillColor(238, 242, 246);
          doc.roundedRect(x, barY, colW, barH, 2, 2, 'F');

          // Rounded colored tenure bar
          const lx = x + ((seg.startYear - min) / span) * colW;
          const bw = Math.max(
            14,
            ((Math.max(seg.endYear + 1, seg.startYear + 0.5) - seg.startYear) /
              span) *
              colW
          );
          const clampedW = Math.min(colW, bw);
          const clampedX = lx + clampedW > x + colW ? x + colW - clampedW : lx;
          doc.setFillColor(sr, sg, sb);
          doc.roundedRect(clampedX, barY, clampedW, barH, 2, 2, 'F');

          if (seg.isCurrent) {
            doc.setFillColor(255, 255, 255);
            doc.circle(clampedX + clampedW - 3.2, barY + barH / 2, 1.3, 'F');
          }

          by += rowAdvance;
        }

        // Bottom axis line + tick labels
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.7);
        doc.line(x, axisY, x + colW, axisY);

        ticks.forEach((yr, idx) => {
          const tx = x + ((yr - min) / span) * colW;
          doc.setDrawColor(148, 163, 184);
          doc.setLineWidth(0.6);
          doc.line(tx, axisY, tx, axisY + 2.2);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(6.4);
          doc.setTextColor(100, 116, 139);
          const align =
            idx === 0 ? 'left' : idx === ticks.length - 1 ? 'right' : 'center';
          doc.text(String(yr), tx, axisY + 8.5, { align });
        });
        return colHeight;
      }

      if (data.items.length === 0) {
        if (!measureOnly) {
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(7.4);
          doc.setTextColor(148, 163, 184);
          doc.text('Add details in Step 5 to render this chart.', x, boxY + 38);
        }
        return 70;
      }

      const items = data.items.slice(0, 4).map((it) => {
        if (focusNorm && it.label.trim().toLowerCase() !== focusNorm) {
          const softened = mixWithWhite(hexToRgb(it.color), 0.65);
          return {
            ...it,
            color: `#${softened.map((v) => v.toString(16).padStart(2, '0')).join('')}`,
            _dimmed: true,
          };
        }
        return { ...it, _dimmed: false };
      });
      if (chartType === 'pie' || chartType === 'donut') {
        const pieR = 29;
        const pieCx = x + pieR + 2;
        const legX = pieCx + pieR + 10;
        const legW = Math.max(64, x + colW - legX);

        const laidOut = items.map((it) => {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.1);
          const valW = doc.getTextWidth(it.displayValue);
          const lblLines = doc.splitTextToSize(
            it.label,
            Math.max(42, legW - 8 - valW - 6)
          ) as string[];
          const rowH = Math.max(13, lblLines.length * 8.4 + 4.5);
          return { it, lblLines, rowH };
        });
        const totalLegH = laidOut.reduce((acc, r) => acc + r.rowH, 0);
        const bodyH = Math.max(pieR * 2 + 12, totalLegH + 6);
        const colHeight = 28 + bodyH;
        if (measureOnly) return colHeight;

        const pieCy = boxY + 26 + bodyH / 2;
        drawVectorPieChart(
          doc,
          pieCx,
          pieCy,
          pieR,
          items,
          chartType === 'donut',
          [248, 250, 252],
          data.totalLabel,
          data.totalValue
        );

        let ly = boxY + 28 + Math.max(4, (bodyH - totalLegH) / 2) + 5;
        for (const { it, lblLines, rowH } of laidOut) {
          const [sr, sg, sb] = hexToRgb(it.color);
          doc.setFillColor(sr, sg, sb);
          doc.circle(legX + 2.8, ly - 2.3, 2.3, 'F');
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.1);
          doc.setTextColor(it._dimmed ? 148 : 15, it._dimmed ? 163 : 23, it._dimmed ? 184 : 42);
          lblLines.forEach((line, lIdx) => {
            doc.text(line, legX + 8, ly + lIdx * 8.4);
          });
          doc.setTextColor(it._dimmed ? 186 : 100, it._dimmed ? 196 : 116, it._dimmed ? 208 : 139);
          doc.text(it.displayValue, legX + legW, ly, { align: 'right' });
          ly += rowH;
        }
        return colHeight;
      } else {
        const isPct = source === 'skills-pct' || source === 'skills-share';
        const maxVal = isPct ? 100 : Math.max(1, ...items.map((it) => it.value));

        const laidOut = items.map((it) => {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.1);
          const valW = doc.getTextWidth(it.displayValue);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.1);
          const lblLines = doc.splitTextToSize(
            it.label,
            Math.max(60, colW - valW - 8)
          ) as string[];
          const labelH = Math.max(1, lblLines.length) * 8.4;
          return { it, lblLines, labelH, rowAdvance: labelH + 11.5 };
        });

        const totalRowsH = laidOut.reduce((acc, r) => acc + r.rowAdvance, 0);
        const colHeight = 32 + totalRowsH;
        if (measureOnly) return colHeight;

        let sy = boxY + 29;
        for (const { it, lblLines, labelH, rowAdvance } of laidOut) {
          const [sr, sg, sb] = hexToRgb(it.color);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.1);
          doc.setTextColor(it._dimmed ? 148 : 15, it._dimmed ? 163 : 23, it._dimmed ? 184 : 42);
          lblLines.forEach((line, lIdx) => {
            doc.text(line, x, sy + lIdx * 8.4);
          });
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7);
          doc.setTextColor(it._dimmed ? 160 : 71, it._dimmed ? 174 : 85, it._dimmed ? 192 : 105);
          doc.text(it.displayValue, x + colW, sy, { align: 'right' });

          const barY = sy + labelH - 5.2;
          doc.setFillColor(238, 242, 246);
          doc.roundedRect(x, barY, colW, 6, 2, 2, 'F');
          doc.setFillColor(sr, sg, sb);
          doc.roundedRect(
            x,
            barY,
            Math.max(4, Math.min(1, it.value / maxVal) * colW),
            6,
            2,
            2,
            'F'
          );
          sy += rowAdvance;
        }
        return colHeight;
      }
    };

    if (
      roleBreakdown ||
      expBreakdown ||
      rankedSkills.length > 0 ||
      resume.projects.items.length > 0
    ) {
      const isLeftRole =
        hybridCfg.leftSource === 'experience-role' ||
        hybridCfg.leftSource === 'experience-timeline';
      const isRightRole =
        hybridCfg.rightSource === 'experience-role' ||
        hybridCfg.rightSource === 'experience-timeline';
      const roleNotes = [
        ...(isLeftRole
          ? buildHybridChartData(
              hybridCfg.leftSource,
              resume,
              layout.accentColor,
              focusRole
            ).items
          : []),
        ...(isRightRole
          ? buildHybridChartData(
              hybridCfg.rightSource,
              resume,
              layout.accentColor,
              null
            ).items
          : []),
      ].filter((it) => Boolean(it.sublabel && it.sublabel.trim()));

      const boxPadX = 10;
      const colGap = 14;
      const colW = (contentW - boxPadX * 2 - colGap) / 2;
      const leftX = marginX + boxPadX;
      const rightX = leftX + colW + colGap;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.4);
      const noteTextW = contentW - boxPadX * 2 - 12;
      const wrappedNotes = roleNotes.map((it) => {
        const line = `${it.label} (${it.displayValue}): ${it.sublabel}`;
        return {
          color: it.color,
          lines: doc.splitTextToSize(line, noteTextW) as string[],
        };
      });
      const notesTotalH = wrappedNotes.reduce(
        (acc, n) => acc + n.lines.length * 9.5 + 3,
        0
      );

      const leftH = drawHybridColumn(
        leftX,
        colW,
        y,
        hybridCfg.leftSource,
        hybridCfg.leftChartType,
        focusRole,
        true
      );
      const rightH = drawHybridColumn(
        rightX,
        colW,
        y,
        hybridCfg.rightSource,
        hybridCfg.rightChartType,
        null,
        true
      );
      const baseChartH = Math.max(118, leftH, rightH);
      const boxH =
        wrappedNotes.length > 0 ? baseChartH + 10 + notesTotalH + 4 : baseChartH;

      doc.setFillColor(tr, tg, tb);
      doc.setDrawColor(br, bg, bb);
      doc.setLineWidth(0.7);
      doc.roundedRect(marginX, y, contentW, boxH, 3, 3, 'FD');

      doc.setDrawColor(br, bg, bb);
      doc.line(
        leftX + colW + colGap / 2,
        y + 10,
        leftX + colW + colGap / 2,
        y + baseChartH - 8
      );

      drawHybridColumn(
        leftX,
        colW,
        y,
        hybridCfg.leftSource,
        hybridCfg.leftChartType,
        focusRole,
        false
      );
      drawHybridColumn(
        rightX,
        colW,
        y,
        hybridCfg.rightSource,
        hybridCfg.rightChartType,
        null,
        false
      );

      if (wrappedNotes.length > 0) {
        const sepY = y + baseChartH - 2;
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.5);
        doc.line(marginX + boxPadX, sepY, marginX + contentW - boxPadX, sepY);

        let ny = sepY + 11;
        for (const n of wrappedNotes) {
          const [nr, ng, nb] = hexToRgb(n.color);
          doc.setFillColor(nr, ng, nb);
          doc.roundedRect(marginX + boxPadX, ny - 5.2, 4.5, 4.5, 0.8, 0.8, 'F');
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.4);
          doc.setTextColor(51, 65, 85);
          doc.text(n.lines, marginX + boxPadX + 9, ny);
          ny += n.lines.length * 9.5 + 3;
        }
      }

      y += boxH + 22;
    }

    const ensureSpace: EnsureSpaceFn = (curY, needed) => {
      if (curY + needed > pageHeight - bottomMargin) {
        doc.addPage();
        return 42;
      }
      return curY;
    };

    const execHeadingStyle: HeadingStyle =
      execStyles.headingStyle === 'clean'
        ? 'clean'
        : execStyles.headingStyle === 'rail'
          ? 'rail'
          : 'rule';

    const topMargin = 42;
    const usablePageH = pageHeight - bottomMargin - topMargin;
    let projectsOverflowedHalfPage = false;
    let didBreakAfterProjects = false;

    const ordered = [...layout.mainOrder, ...layout.sidebarOrder];
    for (const key of ordered) {
      if (
        hidden.has(key) ||
        (useSeparateProjectsPage && key === 'projects') ||
        !hasSectionContent(resume, key)
      ) {
        continue;
      }

      if (
        projectsOverflowedHalfPage &&
        !didBreakAfterProjects &&
        TRAILING_AFTER_PROJECTS.has(key)
      ) {
        if (y > topMargin + 8) {
          doc.addPage();
          y = topMargin;
        }
        didBreakAfterProjects = true;
      } else if (key === 'skills' && y > topMargin + 8) {
        const estSkillsH = estimateSkillsHeight(contentW, execStyles);
        if (estSkillsH <= usablePageH && y + estSkillsH > pageHeight - bottomMargin) {
          doc.addPage();
          y = topMargin;
        }
      }

      const startPage = doc.getNumberOfPages();
      const startY = y;
      y = renderSectionContent(
        key,
        marginX,
        contentW,
        y,
        ensureSpace,
        execHeadingStyle,
        execStyles,
        expBreakdown?.spanYears ?? null
      );

      if (key === 'projects') {
        const endPage = doc.getNumberOfPages();
        const projHeightOnCurrentPage =
          endPage === startPage ? y - startY : y - topMargin;
        if (projHeightOnCurrentPage > usablePageH * 0.5) {
          projectsOverflowedHalfPage = true;
        }
      }
    }
  } else {
    const marginX = templateId === 'minimal' ? 46 : 42;
    const contentW = pageWidth - marginX * 2;
    const bottomMargin = 38;
    let y = 32;

    if (templateId === 'executive') {
      doc.setFillColor(ar, ag, ab);
      doc.rect(0, 0, pageWidth, 6, 'F');
      y = 36;
    } else if (templateId === 'technical') {
      doc.setFillColor(ar, ag, ab);
      doc.rect(0, 0, pageWidth, 4, 'F');
      y = 32;
    }

    const alignCenter = templateId === 'classic' || templateId === 'executive';
    const fullName = resume.contact.fullName || 'Your Name';
    doc.setFont(baseFont, 'bold');
    doc.setFontSize((templateId === 'executive' ? 22 : 20) * fontScale);
    doc.setTextColor(15, 23, 42);
    doc.text(
      fullName,
      alignCenter ? pageWidth / 2 : marginX,
      y,
      alignCenter ? { align: 'center' } : undefined
    );
    y += 15;

    if (resume.contact.headline) {
      doc.setFont(templateId === 'technical' ? 'courier' : baseFont, 'normal');
      doc.setFontSize(10.5 * fontScale);
      doc.setTextColor(ar, ag, ab);
      const hlLines = wrapHeadlineLines(
        doc,
        resume.contact.headline,
        contentW,
        0.96,
        4
      );
      for (const hl of hlLines) {
        doc.text(
          hl,
          alignCenter ? pageWidth / 2 : marginX,
          y,
          alignCenter ? { align: 'center' } : undefined
        );
        y += 13.5;
      }
      y += 2;
    }

    const cFont: 'times' | 'helvetica' | 'courier' =
      templateId === 'technical' ? 'courier' : baseFont;
    const emailVal = resume.contact.email?.trim() || '';
    const phoneVal = resume.contact.phone?.trim() || '';
    const primaryItems = [emailVal, phoneVal].filter(Boolean);
    const secondaryLine = getSecondaryContactLines(resume).join('  ·  ');

    if (primaryItems.length > 0) {
      doc.setFont(cFont, 'bold');
      doc.setFontSize(8.2 * fontScale);
      const padX = 6;
      const gapX = 6;
      const pillH = 13.5;
      const pills = primaryItems.map((text) => ({
        text,
        w: doc.getTextWidth(text) + padX * 2,
      }));
      const totalW =
        pills.reduce((sum, p) => sum + p.w, 0) + gapX * (pills.length - 1);
      let px = alignCenter ? marginX + Math.max(0, (contentW - totalW) / 2) : marginX;
      const fillRgb = mixWithWhite([ar, ag, ab], 0.92);
      const borderRgb = mixWithWhite([ar, ag, ab], 0.72);

      for (const p of pills) {
        if (px !== marginX && px + p.w > marginX + contentW) {
          y += pillH + 3;
          px = marginX;
        }
        doc.setFillColor(fillRgb[0], fillRgb[1], fillRgb[2]);
        doc.setDrawColor(borderRgb[0], borderRgb[1], borderRgb[2]);
        doc.setLineWidth(0.6);
        doc.roundedRect(px, y - 9.2, p.w, pillH, 2.5, 2.5, 'FD');
        doc.setTextColor(15, 23, 42);
        doc.text(p.text, px + padX, y + 0.3);
        px += p.w + gapX;
      }
      y += 13;
    }

    if (secondaryLine) {
      doc.setFont(cFont, 'normal');
      doc.setFontSize(8.1 * fontScale);
      doc.setTextColor(71, 85, 105);
      const wrapped = doc.splitTextToSize(secondaryLine, contentW) as string[];
      for (const line of wrapped) {
        doc.text(
          line,
          alignCenter ? pageWidth / 2 : marginX,
          y,
          alignCenter ? { align: 'center' } : undefined
        );
        y += 10.5;
      }
    }

    y += 3;
    doc.setDrawColor(
      templateId === 'minimal' ? 226 : ar,
      templateId === 'minimal' ? 232 : ag,
      templateId === 'minimal' ? 240 : ab
    );
    doc.setLineWidth(templateId === 'executive' ? 1.4 : 0.8);
    doc.line(marginX, y, marginX + contentW, y);
    y += 18;

    const ensureSpace: EnsureSpaceFn = (curY, needed) => {
      if (curY + needed > pageHeight - bottomMargin) {
        doc.addPage();
        return 42;
      }
      return curY;
    };

    const headingStyle: HeadingStyle =
      templateId === 'technical'
        ? 'mono'
        : templateId === 'minimal'
          ? 'plain'
          : 'rule';

    const topMargin = 42;
    const usablePageH = pageHeight - bottomMargin - topMargin;
    let projectsOverflowedHalfPage = false;
    let didBreakAfterProjects = false;

    const ordered = [...layout.mainOrder, ...layout.sidebarOrder];
    for (const key of ordered) {
      if (
        hidden.has(key) ||
        (useSeparateProjectsPage && key === 'projects') ||
        !hasSectionContent(resume, key)
      ) {
        continue;
      }

      if (
        projectsOverflowedHalfPage &&
        !didBreakAfterProjects &&
        TRAILING_AFTER_PROJECTS.has(key)
      ) {
        if (y > topMargin + 8) {
          doc.addPage();
          y = topMargin;
        }
        didBreakAfterProjects = true;
      } else if (key === 'skills' && y > topMargin + 8) {
        const estSkillsH = estimateSkillsHeight(contentW);
        if (estSkillsH <= usablePageH && y + estSkillsH > pageHeight - bottomMargin) {
          doc.addPage();
          y = topMargin;
        }
      }

      const startPage = doc.getNumberOfPages();
      const startY = y;
      y = renderSectionContent(
        key,
        marginX,
        contentW,
        y,
        ensureSpace,
        headingStyle
      );

      if (key === 'projects') {
        const endPage = doc.getNumberOfPages();
        const projHeightOnCurrentPage =
          endPage === startPage ? y - startY : y - topMargin;
        if (projHeightOnCurrentPage > usablePageH * 0.5) {
          projectsOverflowedHalfPage = true;
        }
      }
    }
  }

  // Dedicated Project Portfolio page (Page 3)
  if (
    useSeparateProjectsPage &&
    !hidden.has('projects') &&
    resume.projects.items.length > 0
  ) {
    const projects = resume.projects.items;
    const pMarginX = 40;
    const pContentW = pageWidth - pMarginX * 2;
    const pBottom = 38;

    const domainCounts = new Map<string, number>();
    for (const p of projects) {
      const d = (p.domain || '').trim();
      if (d) domainCounts.set(d, (domainCounts.get(d) ?? 0) + 1);
    }
    const domainEntries = Array.from(domainCounts.entries()).sort(
      (a, b) => b[1] - a[1]
    );

    const drawPortfolioHeader = (): number => {
      const pHeadlineMaxW = pContentW - 92;
      let pHlLines: string[] = [];
      if (resume.contact.headline) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.8);
        pHlLines = wrapHeadlineLines(
          doc,
          resume.contact.headline,
          pHeadlineMaxW,
          0.96,
          3
        );
      }
      const hdrH = 66 + Math.max(0, pHlLines.length - 1) * 11;
      doc.setFillColor(ar, ag, ab);
      doc.rect(0, 0, pageWidth, hdrH, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(219, 228, 239);
      doc.text('KEY PROJECTS PORTFOLIO', pMarginX, 20);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16.5);
      doc.setTextColor(255, 255, 255);
      doc.text(resume.contact.fullName || 'Your Name', pMarginX, 39);

      if (pHlLines.length > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.8);
        doc.setTextColor(226, 232, 240);
        let pHy = 53;
        for (const hl of pHlLines) {
          doc.text(hl, pMarginX, pHy);
          pHy += 11;
        }
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(15);
      doc.setTextColor(255, 255, 255);
      doc.text(String(projects.length), pageWidth - pMarginX, 36, {
        align: 'right',
      });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(219, 228, 239);
      const countLbl = `${projects.length === 1 ? 'PROJECT' : 'PROJECTS'}${
        domainEntries.length > 0
          ? ` · ${domainEntries.length} ${
              domainEntries.length === 1 ? 'DOMAIN' : 'DOMAINS'
            }`
          : ''
      }`;
      doc.text(countLbl, pageWidth - pMarginX, 49, { align: 'right' });

      return hdrH;
    };

    doc.addPage();
    let py = drawPortfolioHeader();

    if (domainEntries.length > 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(0, py, pageWidth, 26, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.7);
      doc.line(0, py + 26, pageWidth, py + 26);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      const domLabel = 'DOMAINS COVERED:  ';
      doc.text(domLabel, pMarginX, py + 15.5);
      const domStr = domainEntries.map(([d, c]) => `${d} (${c})`).join('   ·   ');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(30, 41, 59);
      const domX = pMarginX + doc.getTextWidth(domLabel) + 4;
      doc.text(domStr, domX, py + 15.5, { maxWidth: pageWidth - pMarginX - domX });

      py += 40;
    } else {
      py += 18;
    }

    for (let idx = 0; idx < projects.length; idx++) {
      const proj = projects[idx];
      const pad = 12;
      const bulletIndent = 9.5;
      const innerW = pContentW - pad * 2;
      const projNumLabel = `PROJECT ${String(idx + 1).padStart(2, '0')}`;

      // Measure optional domain badge (capped width + wrapped if long)
      let domainLines: string[] = [];
      let badgeW = 0;
      let badgeH = 0;
      let badgeReserveW = 0;
      if (proj.domain) {
        const maxBadgeTextW = Math.min(innerW * 0.36 - 12, 160);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.9);
        domainLines = doc.splitTextToSize(
          proj.domain.toUpperCase(),
          Math.max(40, maxBadgeTextW)
        ) as string[];
        const widestDom = domainLines.reduce(
          (m, l) => Math.max(m, doc.getTextWidth(l)),
          0
        );
        badgeW = widestDom + 12;
        badgeH = domainLines.length * 8.5 + 6;
        badgeReserveW = badgeW + 12;
      }

      // Wrap project heading & role across 2-3+ lines cleanly inside remaining width
      const titleMaxW = Math.max(100, innerW - badgeReserveW);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.2);
      const nameLines = doc.splitTextToSize(
        proj.name || `Project ${idx + 1}`,
        titleMaxW
      ) as string[];

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      const roleMeta = [proj.role, proj.dates].filter(Boolean).join(' · ');
      const roleLines = roleMeta
        ? (doc.splitTextToSize(roleMeta, titleMaxW) as string[])
        : [];

      const eyebrowLH = 9.5;
      const nameLH = 13.0;
      const roleLH = 10.8;
      const leftHdrH =
        eyebrowLH +
        nameLines.length * nameLH +
        (roleLines.length > 0 ? 1 + roleLines.length * roleLH : 0);
      const headerH = Math.max(leftHdrH, badgeH) + 15;

      // Wrap responsibilities & outcomes with TRUE hanging-indent bullet width
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.6);
      const respLinesList = proj.responsibilities.map(
        (r) => doc.splitTextToSize(r, Math.max(60, innerW - bulletIndent)) as string[]
      );
      const respLinesCount = respLinesList.reduce((acc, ls) => acc + ls.length, 0);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      const outLinesList = proj.outcomes.map(
        (o) => doc.splitTextToSize(o, Math.max(60, innerW - 14 - bulletIndent)) as string[]
      );
      const outLinesCount = outLinesList.reduce((acc, ls) => acc + ls.length, 0);

      const techStr = proj.techStack.length
        ? `Technologies:  ${proj.techStack.join('  ·  ')}`
        : '';
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      const techLines = techStr
        ? (doc.splitTextToSize(techStr, innerW) as string[])
        : [];

      const respLH = 11.6;
      const outLH = 11.5;
      const respSectionH =
        respLinesCount > 0
          ? 12 + respLinesCount * respLH + Math.max(0, respLinesList.length - 1) * 2
          : 0;
      const outBoxH =
        outLinesCount > 0
          ? 16 + outLinesCount * outLH + Math.max(0, outLinesList.length - 1) * 2
          : 0;
      const techSectionH = techLines.length > 0 ? techLines.length * 10.6 : 0;

      const bodyH =
        10 +
        (respSectionH > 0 ? respSectionH + 6 : 0) +
        (outBoxH > 0 ? outBoxH + 8 : 0) +
        (techSectionH > 0 ? techSectionH + 2 : 0) +
        8;
      const cardH = headerH + bodyH;

      if (py + cardH > pageHeight - pBottom) {
        doc.addPage();
        py = drawPortfolioHeader() + 18;
      }

      // Soft card outline + left accent bar
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.55);
      doc.roundedRect(pMarginX, py, pContentW, cardH, 4, 4, 'FD');

      // Soft card header strip
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(pMarginX + 0.4, py + 0.4, pContentW - 0.8, headerH, 3.6, 3.6, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.4);
      doc.line(pMarginX + 3, py + headerH, pMarginX + pContentW - 0.5, py + headerH);

      // Left accent bar spanning full card height
      doc.setFillColor(ar, ag, ab);
      doc.rect(pMarginX, py + 1.5, 2.8, cardH - 3, 'F');

      // Eyebrow icon + label
      let hy = py + 12.2;
      drawPdfIcon(doc, 'projects', pMarginX + pad, hy - 6.4, 8.0, [ar, ag, ab]);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.0);
      doc.setTextColor(ar, ag, ab);
      doc.text(projNumLabel, pMarginX + pad + 10.5, hy);
      hy += eyebrowLH;

      // ALL wrapped lines of project heading
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.2);
      doc.setTextColor(15, 23, 42);
      for (const nLine of nameLines) {
        doc.text(nLine, pMarginX + pad, hy);
        hy += nameLH;
      }

      // ALL wrapped lines of role
      if (roleLines.length > 0) {
        hy += 0.5;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2);
        doc.setTextColor(71, 85, 105);
        for (const rLine of roleLines) {
          doc.text(rLine, pMarginX + pad, hy);
          hy += roleLH;
        }
      }

      // Optional wrapped domain badge
      if (domainLines.length > 0) {
        const dX = pMarginX + pContentW - pad - badgeW;
        const dY = py + 8;
        const tagFill = mixWithWhite([ar, ag, ab], 0.92);
        const tagBorder = mixWithWhite([ar, ag, ab], 0.72);
        doc.setFillColor(tagFill[0], tagFill[1], tagFill[2]);
        doc.setDrawColor(tagBorder[0], tagBorder[1], tagBorder[2]);
        doc.setLineWidth(0.6);
        doc.roundedRect(dX, dY, badgeW, badgeH, 2, 2, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.9);
        doc.setTextColor(ar, ag, ab);
        let dy = dY + 8.5;
        for (const dLine of domainLines) {
          doc.text(dLine, dX + badgeW - 6, dy, { align: 'right' });
          dy += 8.5;
        }
      }

      let cy = py + headerH + 13;

      if (respLinesCount > 0) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.1);
        doc.setTextColor(100, 116, 139);
        doc.text('PROJECT SUMMARY & SCOPE', pMarginX + pad, cy);
        cy += 11.5;

        for (const lines of respLinesList) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.6);
          doc.setTextColor(ar, ag, ab);
          doc.text('•', pMarginX + pad + 1.5, cy);
          doc.setTextColor(51, 65, 85);
          for (const line of lines) {
            doc.text(line, pMarginX + pad + bulletIndent, cy);
            cy += respLH;
          }
          cy += 2;
        }
        cy += 4;
      }

      if (outLinesCount > 0) {
        const outTop = cy - 6;
        doc.setFillColor(248, 250, 252);
        doc.rect(pMarginX + pad, outTop, innerW, outBoxH, 'F');
        doc.setFillColor(ar, ag, ab);
        doc.rect(pMarginX + pad, outTop, 2.2, outBoxH, 'F');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.1);
        doc.setTextColor(ar, ag, ab);
        doc.text('KEY OUTCOMES', pMarginX + pad + 8, outTop + 10.5);

        let oy = outTop + 21.5;
        for (const lines of outLinesList) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.5);
          doc.setTextColor(ar, ag, ab);
          doc.text('•', pMarginX + pad + 8, oy);
          doc.setTextColor(15, 23, 42);
          for (const line of lines) {
            doc.text(line, pMarginX + pad + 8 + bulletIndent, oy);
            oy += outLH;
          }
          oy += 2;
        }
        cy = outTop + outBoxH + 10;
      }

      if (techLines.length > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(71, 85, 105);
        for (const tl of techLines) {
          doc.text(tl, pMarginX + pad, cy);
          cy += 10.6;
        }
      }

      py += cardH + 18;
    }
  }

  const baseName = sanitizeFilename(resume.contact.fullName || 'Resume');
  doc.save(`${baseName}_${templateId}.pdf`);
}
