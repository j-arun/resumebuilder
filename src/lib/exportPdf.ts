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
  shouldUseSeparateProjectsPage,
  type ExecutiveSectionStyles,
  type HybridChartSource,
  type HybridChartType,
} from '@/src/types/resume';
import {
  buildHybridChartData,
  computeExperienceBreakdown,
  getRankedSkillYears,
} from '@/src/lib/analytics';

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
  const [ar, ag, ab] = hexToRgb(layout.accentColor);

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

    if (headingStyle === 'rule') {
      doc.setFont(baseFont, 'bold');
      doc.setFontSize(10 * fontScale);
      doc.setTextColor(ar, ag, ab);
      doc.text(titleText.toUpperCase(), x, y);
      y += 4;
      doc.setDrawColor(ar, ag, ab);
      doc.setLineWidth(templateId === 'executive' ? 1.2 : 0.7);
      doc.line(x, y, x + width, y);
      y += 14;
    } else if (headingStyle === 'mono') {
      doc.setFont('courier', 'bold');
      doc.setFontSize(9.5 * fontScale);
      doc.setTextColor(ar, ag, ab);
      doc.text(titleText, x, y);
      y += 4;
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.7);
      doc.line(x, y, x + width, y);
      y += 14;
    } else if (headingStyle === 'sidebar') {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9 * fontScale);
      doc.setTextColor(ar, ag, ab);
      doc.text(titleText.toUpperCase(), x, y);
      y += 4;
      doc.setDrawColor(ar, ag, ab);
      doc.setLineWidth(0.6);
      doc.line(x, y, x + width, y);
      y += 13;
    } else if (headingStyle === 'clean') {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.8 * fontScale);
      doc.setTextColor(ar, ag, ab);
      doc.text(titleText.toUpperCase(), x, y);
      y += 13;
    } else if (headingStyle === 'rail') {
      doc.setFillColor(ar, ag, ab);
      doc.rect(x, y - 8, 2.5, 10, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.8 * fontScale);
      doc.setTextColor(ar, ag, ab);
      doc.text(titleText.toUpperCase(), x + 7, y);
      y += 13;
    } else {
      doc.setFont(baseFont, 'bold');
      doc.setFontSize(9.6 * fontScale);
      doc.setTextColor(15, 23, 42);
      doc.text(titleText.toUpperCase(), x, y);
      y += 13;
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
          resume.projects.items.length > 0 ||
          resume.skills.groups.length > 0;
        const boxH =
          innerPad * 2 +
          lines.length * lineGap +
          (hasFacts ? 18 : -2);

        y = ensureSpace(y, boxH + 6);
        const boxTop = y - 6;
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.7);
        doc.roundedRect(x, boxTop, width, boxH, 3, 3, 'FD');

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
          if (resume.projects.items.length > 0)
            facts.push(`${resume.projects.items.length} projects`);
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
            doc.setFillColor(248, 250, 252);
            doc.setDrawColor(226, 232, 240);
            doc.setLineWidth(0.6);
            doc.roundedRect(tx, y - 6, tileW, rowH, 2.5, 2.5, 'FD');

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
        return y + sectionGap * 0.5;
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
      return y + sectionGap * 0.55;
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
      return y + sectionGap * 0.4;
    }

    // PROJECTS
    if (key === 'projects') {
      const isCaseStudy = execStyles?.projectsStyle === 'case-study';

      for (const proj of resume.projects.items) {
        if (isCaseStudy) {
          const innerPad = 10;
          const leftColW = (width - innerPad * 2 - 14) * 0.6;
          const rightColX = x + innerPad + leftColW + 14;
          const rightColW = width - innerPad * 2 - leftColW - 14;

          const stackLines =
            proj.techStack.length > 0
              ? (doc.splitTextToSize(
                  proj.techStack.join(' · '),
                  leftColW
                ) as string[])
              : [];
          const respLines = proj.responsibilities.flatMap((r) => {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.4 * fontScale);
            return doc.splitTextToSize(`• ${r}`, leftColW) as string[];
          });
          const outLines = proj.outcomes.flatMap((o) => {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.2 * fontScale);
            return doc.splitTextToSize(`• ${o}`, rightColW - 12) as string[];
          });

          const leftH =
            (stackLines.length > 0 ? stackLines.length * 10.5 + 4 : 0) +
            respLines.length * 11.2;
          const rightH =
            proj.outcomes.length > 0 ? 18 + outLines.length * 11 : 0;
          const bodyH = Math.max(leftH, rightH, 24) + innerPad * 2;
          const headerH = 22;
          const totalH = headerH + bodyH;

          y = ensureSpace(y, Math.min(totalH + 8, 120));
          const cardTop = y - 6;

          doc.setFillColor(255, 255, 255);
          doc.setDrawColor(226, 232, 240);
          doc.setLineWidth(0.7);
          doc.roundedRect(x, cardTop, width, totalH, 3, 3, 'FD');

          doc.setFillColor(248, 250, 252);
          doc.rect(x + 0.5, cardTop + 0.5, width - 1, headerH, 'F');
          doc.setDrawColor(226, 232, 240);
          doc.line(x, cardTop + headerH, x + width, cardTop + headerH);

          const titleLabel = [proj.name || 'Project', proj.domain ? `· ${proj.domain}` : null]
            .filter(Boolean)
            .join(' ');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9.2 * fontScale);
          doc.setTextColor(15, 23, 42);
          doc.text(titleLabel, x + innerPad, cardTop + 14.5);

          if (proj.role) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.2 * fontScale);
            doc.setTextColor(100, 116, 139);
            doc.text(proj.role, x + width - innerPad, cardTop + 14.5, {
              align: 'right',
            });
          }

          let ly = cardTop + headerH + innerPad + 4;
          if (stackLines.length > 0) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8 * fontScale);
            doc.setTextColor(ar, ag, ab);
            for (const sl of stackLines) {
              doc.text(sl, x + innerPad, ly);
              ly += 10.5;
            }
            ly += 3;
          }

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.4 * fontScale);
          doc.setTextColor(51, 65, 85);
          for (const rl of respLines) {
            doc.text(rl, x + innerPad, ly);
            ly += 11.2;
          }

          if (proj.outcomes.length > 0) {
            const boxY = cardTop + headerH + innerPad - 2;
            const boxH = Math.max(24, rightH);
            doc.setFillColor(248, 250, 252);
            doc.setDrawColor(226, 232, 240);
            doc.roundedRect(rightColX, boxY, rightColW, boxH, 2.5, 2.5, 'FD');

            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.2 * fontScale);
            doc.setTextColor(ar, ag, ab);
            doc.text('KEY OUTCOMES', rightColX + 7, boxY + 11);

            let oy = boxY + 22;
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.1 * fontScale);
            doc.setTextColor(30, 41, 59);
            for (const ol of outLines) {
              doc.text(ol, rightColX + 7, oy);
              oy += 11;
            }
          }

          y = cardTop + totalH + 10;
          continue;
        }

        // Classic / Grid fallback
        y = ensureSpace(y, lineGap * 2.4);
        const titleParts = [proj.name || 'Project'];
        if (proj.domain) titleParts.push(`(${proj.domain})`);
        doc.setFont(baseFont, 'bold');
        doc.setFontSize(9.6 * fontScale);
        doc.setTextColor(15, 23, 42);
        const roleW = proj.role ? doc.getTextWidth(proj.role) + 12 : 0;
        const projTitleLines = doc.splitTextToSize(
          titleParts.join(' '),
          Math.max(80, width - roleW)
        ) as string[];
        doc.text(projTitleLines[0], x, y);
        if (proj.role) {
          doc.setFont(templateId === 'technical' ? 'courier' : baseFont, 'normal');
          doc.setFontSize(8.4 * fontScale);
          doc.setTextColor(100, 116, 139);
          doc.text(proj.role, x + width, y, { align: 'right' });
        }
        y += lineGap * 0.9;

        if (proj.techStack.length > 0) {
          y = drawWrapped(
            `Stack: ${proj.techStack.join(' · ')}`,
            x,
            y,
            width,
            (templateId === 'technical' ? 8.1 : 8.5) * fontScale,
            [ar, ag, ab],
            templateId === 'technical' ? 'courier' : baseFont,
            'normal',
            lineGap * 0.86,
            ensureSpace
          );
        }

        const lines = [
          ...proj.responsibilities,
          ...proj.outcomes.map((o) => `Outcome: ${o}`),
        ];
        for (const bullet of lines) {
          y = ensureSpace(y, lineGap);
          doc.setFont(baseFont, 'normal');
          doc.setFontSize(8.9 * fontScale);
          doc.setTextColor(ar, ag, ab);
          doc.text('•', x + 2, y);
          y = drawWrapped(
            bullet,
            x + 11,
            y,
            width - 11,
            8.9 * fontScale,
            [51, 65, 85],
            baseFont,
            'normal',
            lineGap * 0.92,
            ensureSpace
          );
        }
        y += 8;
      }
      return y + sectionGap * 0.4;
    }

    // EDUCATION
    if (key === 'education') {
      const isRows = execStyles?.credentialsStyle === 'rows';
      for (const edu of resume.education.items) {
        if (isRows) {
          const rowH = edu.details.length > 0 ? 34 : 26;
          y = ensureSpace(y, rowH + 6);
          const rowTop = y - 6;
          doc.setFillColor(255, 255, 255);
          doc.setDrawColor(226, 232, 240);
          doc.setLineWidth(0.6);
          doc.roundedRect(x, rowTop, width, rowH, 2.5, 2.5, 'FD');

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9 * fontScale);
          doc.setTextColor(15, 23, 42);
          doc.text(edu.degree || edu.institution || 'Education', x + 10, rowTop + 12.5);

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
            const subLine = doc.splitTextToSize(sub, width - 20) as string[];
            doc.text(subLine[0], x + 10, rowTop + 24);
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
      return y + sectionGap * 0.4;
    }

    // CERTIFICATIONS
    if (key === 'certifications') {
      const isRows = execStyles?.credentialsStyle === 'rows';
      for (const cert of resume.certifications.items) {
        const credText = cert.credentialId
          ? formatCredentialId(cert.credentialId)
          : '';
        if (isRows) {
          const rowH = 22;
          y = ensureSpace(y, rowH + 5);
          const rowTop = y - 6;
          doc.setFillColor(255, 255, 255);
          doc.setDrawColor(226, 232, 240);
          doc.setLineWidth(0.6);
          doc.roundedRect(x, rowTop, width, rowH, 2.5, 2.5, 'FD');

          const mainLabel = [cert.name || 'Certification', cert.issuer]
            .filter(Boolean)
            .join(' · ');
          const rightLabel = [cert.date, credText].filter(Boolean).join(' · ');

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.6 * fontScale);
          doc.setTextColor(15, 23, 42);
          doc.text(mainLabel, x + 10, rowTop + 14);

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
      return y + sectionGap * 0.4;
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
      const hlLines = doc.splitTextToSize(
        resume.contact.headline,
        sidebarW - 34
      ) as string[];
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
    const marginX = 40;
    const contentW = pageWidth - marginX * 2;
    const bottomMargin = 38;
    const expBreakdown = computeExperienceBreakdown(
      resume.experience.items,
      layout.accentColor
    );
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
        const fillRgb = dark
          ? mixWithWhite([ar, ag, ab], 0.16)
          : mixWithWhite([ar, ag, ab], 0.92);
        const borderRgb = dark
          ? mixWithWhite([ar, ag, ab], 0.34)
          : mixWithWhite([ar, ag, ab], 0.72);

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

    const drawFlushRightPhoto = (topY: number, bandH: number, maxWidth: number) => {
      if (!resume.photoDataUrl) return;
      try {
        const props = doc.getImageProperties(resume.photoDataUrl);
        const aspect = props.width && props.height ? props.width / props.height : 1;
        let drawH = bandH;
        let drawW = drawH * aspect;
        if (drawW > maxWidth) {
          drawW = maxWidth;
          drawH = drawW / aspect;
        }
        const drawY = topY + (bandH - drawH) / 2;
        const imgFormat = resume.photoDataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
        doc.addImage(
          resume.photoDataUrl,
          imgFormat,
          pageWidth - drawW,
          drawY,
          drawW,
          drawH
        );
      } catch {
        // Ignore malformed image data gracefully
      }
    };

    if (isBoardroom) {
      const bannerH = 92;
      doc.setFillColor(ar, ag, ab);
      doc.rect(0, 0, pageWidth, bannerH, 'F');

      const textMaxW = resume.photoDataUrl ? Math.min(contentW * 0.64, pageWidth - marginX - 110) : contentW;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(22 * fontScale);
      doc.setTextColor(255, 255, 255);
      doc.text(resume.contact.fullName || 'Your Name', marginX, 29);

      if (resume.contact.headline) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10.5 * fontScale);
        doc.setTextColor(226, 232, 240);
        doc.text(resume.contact.headline, marginX, 45);
      }

      drawHeaderContacts(marginX, 62, textMaxW, true, false, 'helvetica');

      drawFlushRightPhoto(0, bannerH, pageWidth - marginX - textMaxW - 12);

      // Metric strip
      const stripY = bannerH;
      doc.setFillColor(248, 250, 252);
      doc.rect(0, stripY, pageWidth, 36, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.7);
      doc.line(0, stripY + 36, pageWidth, stripY + 36);

      const metrics = [
        ['CAREER SPAN', expBreakdown ? `${expBreakdown.spanYears} yrs` : '—'],
        ['ROLES HELD', String(resume.experience.items.length)],
        ['KEY PROJECTS', String(resume.projects.items.length)],
        ['CERTIFICATIONS', String(resume.certifications.items.length)],
      ];
      const cellW = contentW / 4;
      metrics.forEach(([label, val], idx) => {
        const cx = marginX + idx * cellW;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.8);
        doc.setTextColor(100, 116, 139);
        doc.text(label, cx, stripY + 13);
        doc.setFontSize(11.5);
        doc.setTextColor(15, 23, 42);
        doc.text(val, cx, stripY + 27);
        if (idx > 0) {
          doc.setDrawColor(226, 232, 240);
          doc.line(cx - 8, stripY + 7, cx - 8, stripY + 29);
        }
      });

      y = stripY + 48;
    } else {
      doc.setFillColor(ar, ag, ab);
      doc.rect(0, 0, pageWidth, 5, 'F');

      const textMaxW = resume.photoDataUrl ? Math.min(contentW * 0.64, pageWidth - marginX - 110) : contentW;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(22 * fontScale);
      doc.setTextColor(15, 23, 42);
      doc.text(resume.contact.fullName || 'Your Name', marginX, 30);

      if (resume.contact.headline) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5 * fontScale);
        doc.setTextColor(ar, ag, ab);
        doc.text(resume.contact.headline, marginX, 46);
      }

      const contactBottom = drawHeaderContacts(
        marginX,
        62,
        textMaxW,
        false,
        false,
        'helvetica'
      );

      const ruleY = Math.max(contactBottom + 2, 84);
      drawFlushRightPhoto(5, ruleY - 5, pageWidth - marginX - textMaxW - 12);

      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.8);
      doc.line(0, ruleY, pageWidth, ruleY);
      y = ruleY + 14;
    }

    // Visual Snapshot Box with true vector Timeline, Bar, solid Pie, and Donut charts
    const drawHybridColumn = (
      x: number,
      colW: number,
      boxY: number,
      source: HybridChartSource,
      chartType: HybridChartType
    ) => {
      const data = buildHybridChartData(source, resume, layout.accentColor);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      doc.setTextColor(ar, ag, ab);
      doc.text(data.title.toUpperCase(), x, boxY + 16);

      if (chartType === 'timeline' && expBreakdown) {
        const segs = expBreakdown.segments.slice(0, 4);
        const min = expBreakdown.minYear;
        const max = Math.max(expBreakdown.maxYear + 1, min + 1);
        const span = max - min;
        const rowTop = boxY + 26;
        const rowStep = 19.5;
        const axisY = rowTop + segs.length * rowStep + 2;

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
        for (const seg of segs) {
          const [sr, sg, sb] = hexToRgb(seg.color);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.1);
          doc.setTextColor(15, 23, 42);
          const compLbl =
            seg.company.length > 20 ? `${seg.company.slice(0, 18)}…` : seg.company;
          doc.text(compLbl, x, by + 3);
          const compW = doc.getTextWidth(compLbl);

          const yrsText = seg.years === 1 ? '1 yr' : `${seg.years} yrs`;
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(6.8);
          const yrsW = doc.getTextWidth(yrsText);

          if (seg.role && seg.role !== 'Role') {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(6.5);
            doc.setTextColor(100, 116, 139);
            const availW = colW - compW - yrsW - 10;
            if (availW > 30) {
              let rLbl = ` · ${seg.role}`;
              while (rLbl.length > 6 && doc.getTextWidth(rLbl) > availW) {
                rLbl = `${rLbl.slice(0, -2)}…`;
              }
              doc.text(rLbl, x + compW, by + 3);
            }
          }

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(6.8);
          doc.setTextColor(51, 65, 85);
          doc.text(yrsText, x + colW, by + 3, { align: 'right' });

          // Rounded track
          const barY = by + 5.5;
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

          by += rowStep;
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
        return;
      }

      if (data.items.length === 0) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.4);
        doc.setTextColor(148, 163, 184);
        doc.text('Add details in Step 5 to render this chart.', x, boxY + 38);
        return;
      }

      const items = data.items.slice(0, 4);
      if (chartType === 'pie' || chartType === 'donut') {
        const pieR = 35;
        const pieCx = x + pieR + 2;
        const pieCy = boxY + 67;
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

        const legX = pieCx + pieR + 12;
        const legW = x + colW - legX;
        let ly = boxY + 42 + Math.max(0, (4 - items.length) * 8);
        for (const it of items) {
          const [sr, sg, sb] = hexToRgb(it.color);
          doc.setFillColor(sr, sg, sb);
          doc.circle(legX + 3, ly - 2.3, 2.5, 'F');
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.2);
          doc.setTextColor(15, 23, 42);
          const lbl =
            it.label.length > 14 ? `${it.label.slice(0, 12)}…` : it.label;
          doc.text(lbl, legX + 8.5, ly);
          doc.setTextColor(100, 116, 139);
          doc.text(it.displayValue, legX + legW, ly, { align: 'right' });
          ly += 15.5;
        }
      } else {
        const isPct = source === 'skills-pct' || source === 'skills-share';
        const maxVal = isPct ? 100 : Math.max(1, ...items.map((it) => it.value));
        let sy = boxY + 38;
        for (const it of items) {
          const barX = x + 68;
          const valW = isPct ? 44 : 30;
          const maxBarW = Math.max(30, colW - 68 - valW);
          const [sr, sg, sb] = hexToRgb(it.color);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.3);
          doc.setTextColor(15, 23, 42);
          const lbl =
            it.label.length > 13 ? `${it.label.slice(0, 11)}…` : it.label;
          doc.text(lbl, x, sy);
          doc.setFillColor(238, 242, 246);
          doc.roundedRect(barX, sy - 5, maxBarW, 6.5, 2, 2, 'F');
          doc.setFillColor(sr, sg, sb);
          doc.roundedRect(
            barX,
            sy - 5,
            Math.max(4, Math.min(1, it.value / maxVal) * maxBarW),
            6.5,
            2,
            2,
            'F'
          );
          doc.setTextColor(71, 85, 105);
          doc.text(it.displayValue, x + colW, sy, { align: 'right' });
          sy += 18;
        }
      }
    };

    if (
      expBreakdown ||
      rankedSkills.length > 0 ||
      resume.projects.items.length > 0
    ) {
      const boxH = 124;
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.7);
      doc.roundedRect(marginX, y, contentW, boxH, 3, 3, 'FD');

      const colW = (contentW - 36) / 2;
      const leftX = marginX + 12;
      const rightX = leftX + colW + 18;

      doc.setDrawColor(226, 232, 240);
      doc.line(leftX + colW + 9, y + 10, leftX + colW + 9, y + boxH - 10);

      drawHybridColumn(
        leftX,
        colW,
        y,
        hybridCfg.leftSource,
        hybridCfg.leftChartType
      );
      drawHybridColumn(
        rightX,
        colW,
        y,
        hybridCfg.rightSource,
        hybridCfg.rightChartType
      );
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

    const ordered = [...layout.mainOrder, ...layout.sidebarOrder];
    for (const key of ordered) {
      if (
        hidden.has(key) ||
        (useSeparateProjectsPage && key === 'projects') ||
        !hasSectionContent(resume, key)
      ) {
        continue;
      }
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
      doc.text(
        resume.contact.headline,
        alignCenter ? pageWidth / 2 : marginX,
        y,
        alignCenter ? { align: 'center' } : undefined
      );
      y += 15;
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

    const ordered = [...layout.mainOrder, ...layout.sidebarOrder];
    for (const key of ordered) {
      if (
        hidden.has(key) ||
        (useSeparateProjectsPage && key === 'projects') ||
        !hasSectionContent(resume, key)
      ) {
        continue;
      }
      y = renderSectionContent(
        key,
        marginX,
        contentW,
        y,
        ensureSpace,
        headingStyle
      );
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
      const hdrH = 66;
      doc.setFillColor(ar, ag, ab);
      doc.rect(0, 0, pageWidth, hdrH, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(219, 228, 239);
      doc.text('SELECTED PROJECT PORTFOLIO', pMarginX, 20);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16.5);
      doc.setTextColor(255, 255, 255);
      doc.text(resume.contact.fullName || 'Your Name', pMarginX, 39);

      if (resume.contact.headline) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.8);
        doc.setTextColor(226, 232, 240);
        doc.text(resume.contact.headline, pMarginX, 53);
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
      const pad = 11;
      const innerW = pContentW - pad * 2;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      const respLinesList = proj.responsibilities.map(
        (r) => doc.splitTextToSize(`•  ${r}`, innerW) as string[]
      );
      const respLinesCount = respLinesList.reduce((acc, ls) => acc + ls.length, 0);

      const outLinesList = proj.outcomes.map(
        (o) => doc.splitTextToSize(o, innerW - 12) as string[]
      );
      const outLinesCount = outLinesList.reduce((acc, ls) => acc + ls.length, 0);

      const techStr = proj.techStack.length
        ? `Technologies:  ${proj.techStack.join('  ·  ')}`
        : '';
      const techLines = techStr
        ? (doc.splitTextToSize(techStr, innerW) as string[])
        : [];

      const headerH = proj.role ? 33 : 24;
      const bodyH =
        (respLinesCount > 0 ? 15 + respLinesCount * 11.5 : 0) +
        (outLinesCount > 0 ? 20 + outLinesCount * 11.5 : 0) +
        (techLines.length > 0 ? 9 + techLines.length * 10.5 : 0) +
        14;
      const cardH = headerH + bodyH;

      if (py + cardH > pageHeight - pBottom) {
        doc.addPage();
        py = drawPortfolioHeader() + 18;
      }

      // Card outline
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.8);
      doc.roundedRect(pMarginX, py, pContentW, cardH, 3, 3, 'FD');

      // Card header strip
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(pMarginX + 0.4, py + 0.4, pContentW - 0.8, headerH, 2.5, 2.5, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.6);
      doc.line(pMarginX, py + headerH, pMarginX + pContentW, py + headerH);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text(proj.name || `Project ${idx + 1}`, pMarginX + pad, py + 15);

      if (proj.role) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2);
        doc.setTextColor(71, 85, 105);
        doc.text(proj.role, pMarginX + pad, py + 26.5);
      }

      if (proj.domain) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.1);
        const dText = proj.domain.toUpperCase();
        const dW = doc.getTextWidth(dText) + 12;
        const dX = pMarginX + pContentW - pad - dW;
        const tagFill = mixWithWhite([ar, ag, ab], 0.92);
        const tagBorder = mixWithWhite([ar, ag, ab], 0.72);
        doc.setFillColor(tagFill[0], tagFill[1], tagFill[2]);
        doc.setDrawColor(tagBorder[0], tagBorder[1], tagBorder[2]);
        doc.setLineWidth(0.6);
        doc.roundedRect(dX, py + 7.5, dW, 13, 2, 2, 'FD');
        doc.setTextColor(ar, ag, ab);
        doc.text(dText, dX + 6, py + 16.3);
      }

      let cy = py + headerH + 14;

      if (respLinesCount > 0) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.1);
        doc.setTextColor(100, 116, 139);
        doc.text('PROJECT SUMMARY & SCOPE', pMarginX + pad, cy);
        cy += 11.5;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.6);
        doc.setTextColor(51, 65, 85);
        for (const lines of respLinesList) {
          for (const line of lines) {
            doc.text(line, pMarginX + pad, cy);
            cy += 11.5;
          }
        }
        cy += 3;
      }

      if (outLinesCount > 0) {
        const outBoxH = 14 + outLinesCount * 11.5;
        const outTop = cy - 6;
        doc.setFillColor(248, 250, 252);
        doc.rect(pMarginX + pad, outTop, innerW, outBoxH, 'F');
        doc.setFillColor(ar, ag, ab);
        doc.rect(pMarginX + pad, outTop, 2.2, outBoxH, 'F');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.1);
        doc.setTextColor(ar, ag, ab);
        doc.text('KEY OUTCOMES', pMarginX + pad + 8, outTop + 10.5);

        let oy = outTop + 21;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(15, 23, 42);
        for (const lines of outLinesList) {
          for (const line of lines) {
            doc.text(line, pMarginX + pad + 8, oy);
            oy += 11.5;
          }
        }
        cy = outTop + outBoxH + 10;
      }

      if (techLines.length > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(71, 85, 105);
        for (const tl of techLines) {
          doc.text(tl, pMarginX + pad, cy);
          cy += 10.5;
        }
      }

      py += cardH + 14;
    }
  }

  const baseName = sanitizeFilename(resume.contact.fullName || 'Resume');
  doc.save(`${baseName}_${templateId}.pdf`);
}
