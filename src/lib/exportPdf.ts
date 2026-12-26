import { jsPDF } from 'jspdf';
import type {
  ResumeData,
  SectionKey,
  TemplateId,
  TemplateLayout,
} from '@/src/types/resume';
import { DEFAULT_HYBRID_CONFIG, SECTION_META } from '@/src/types/resume';
import {
  buildHybridChartData,
  computeExperienceBreakdown,
  getRankedSkillYears,
} from '@/src/lib/analytics';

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
  return [c.email, c.phone, c.location, c.linkedin, c.github, c.website, ...c.otherLinks]
    .filter((v): v is string => Boolean(v && v.trim()));
}

function sanitizeFilename(name: string): string {
  return (
    name
      .trim()
      .replace(/[^a-zA-Z0-9_\- ]+/g, '')
      .replace(/\s+/g, '_') || 'Resume'
  );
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
 * Generates a true vector, selectable-text PDF directly in the browser using jsPDF
 * with built-in PDF standard fonts (zero network fetches, zero rasterized images).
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
    layout.density === 'compact' ? 0.92 : layout.density === 'spacious' ? 1.04 : 1;
  const lineGap =
    layout.density === 'compact' ? 12 : layout.density === 'spacious' ? 15 : 13.5;
  const sectionGap =
    layout.density === 'compact' ? 13 : layout.density === 'spacious' ? 20 : 16;

  const isSerif = templateId === 'classic' || templateId === 'executive';
  const baseFont = isSerif ? 'times' : 'helvetica';
  const hidden = new Set(layout.hiddenSections);

  const drawWrapped = (
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    fontSize: number,
    color: [number, number, number],
    fontName: 'times' | 'helvetica' | 'courier',
    fontStyle: 'normal' | 'bold' | 'italic' | 'bolditalic',
    lineHeight: number,
    ensureSpace: (needed: number) => number
  ): number => {
    doc.setFont(fontName, fontStyle);
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(text, maxWidth) as string[];
    let cursor = y;
    for (const line of lines) {
      cursor = ensureSpace(lineHeight);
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
    ensureSpace: (needed: number) => number,
    headingStyle: 'rule' | 'plain' | 'mono' | 'sidebar'
  ): number => {
    let y = ensureSpace(30);
    const titleText =
      templateId === 'technical'
        ? SECTION_META[key].label.toUpperCase()
        : SECTION_META[key].label;

    if (headingStyle === 'rule') {
      doc.setFont(baseFont, 'bold');
      doc.setFontSize(10.5 * fontScale);
      doc.setTextColor(ar, ag, ab);
      doc.text(titleText.toUpperCase(), x, y);
      y += 4;
      doc.setDrawColor(ar, ag, ab);
      doc.setLineWidth(templateId === 'executive' ? 1.2 : 0.7);
      doc.line(x, y, x + width, y);
      y += 12;
    } else if (headingStyle === 'mono') {
      doc.setFont('courier', 'bold');
      doc.setFontSize(9.5 * fontScale);
      doc.setTextColor(ar, ag, ab);
      doc.text(titleText, x, y);
      y += 4;
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.7);
      doc.line(x, y, x + width, y);
      y += 12;
    } else if (headingStyle === 'sidebar') {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.2 * fontScale);
      doc.setTextColor(ar, ag, ab);
      doc.text(titleText.toUpperCase(), x, y);
      y += 4;
      doc.setDrawColor(ar, ag, ab);
      doc.setLineWidth(0.6);
      doc.line(x, y, x + width, y);
      y += 11;
    } else {
      doc.setFont(baseFont, 'bold');
      doc.setFontSize(9.8 * fontScale);
      doc.setTextColor(15, 23, 42);
      doc.text(titleText.toUpperCase(), x, y);
      y += 11;
    }

    if (key === 'summary' && resume.summary.text) {
      y = drawWrapped(
        resume.summary.text,
        x,
        y,
        width,
        9.6 * fontScale,
        [51, 65, 85],
        baseFont,
        'normal',
        lineGap,
        ensureSpace
      );
      return y + sectionGap * 0.65;
    }

    if (key === 'skills') {
      for (const group of resume.skills.groups) {
        y = ensureSpace(lineGap * 1.5);
        if (headingStyle === 'sidebar') {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.7 * fontScale);
          doc.setTextColor(15, 23, 42);
          doc.text(group.category, x, y);
          y += lineGap * 0.9;
          y = drawWrapped(
            group.items.join(', '),
            x,
            y,
            width,
            8.4 * fontScale,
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
          doc.setFontSize(9.2 * fontScale);
          const prefixWidth = doc.getTextWidth(prefix);
          doc.setTextColor(15, 23, 42);
          doc.text(prefix, x, y);
          const remainder = group.items.join(' · ');
          doc.setFont(templateId === 'technical' ? 'courier' : baseFont, 'normal');
          doc.setFontSize((templateId === 'technical' ? 8.3 : 9.1) * fontScale);
          doc.setTextColor(51, 65, 85);
          const wrapped = doc.splitTextToSize(
            remainder,
            Math.max(40, width - prefixWidth)
          ) as string[];
          if (wrapped.length > 0) {
            doc.text(wrapped[0], x + prefixWidth, y);
            y += lineGap * 0.95;
            for (let i = 1; i < wrapped.length; i++) {
              y = ensureSpace(lineGap);
              doc.text(wrapped[i], x + prefixWidth, y);
              y += lineGap * 0.95;
            }
          } else {
            y += lineGap;
          }
          y += 2;
        }
      }
      return y + sectionGap * 0.6;
    }

    if (key === 'experience') {
      for (const item of resume.experience.items) {
        y = ensureSpace(lineGap * 2.5);
        const roleLine = [item.role, item.company].filter(Boolean).join(' — ');
        doc.setFont(baseFont, 'bold');
        doc.setFontSize(10 * fontScale);
        doc.setTextColor(15, 23, 42);
        doc.text(roleLine || 'Role', x, y);

        if (item.dates) {
          doc.setFont(templateId === 'technical' ? 'courier' : baseFont, 'normal');
          doc.setFontSize(8.6 * fontScale);
          doc.setTextColor(100, 116, 139);
          doc.text(item.dates, x + width, y, { align: 'right' });
        }
        y += lineGap * 0.92;

        if (item.location) {
          doc.setFont(baseFont, 'italic');
          doc.setFontSize(8.8 * fontScale);
          doc.setTextColor(100, 116, 139);
          doc.text(item.location, x, y);
          y += lineGap * 0.85;
        }

        for (const bullet of item.bullets) {
          y = ensureSpace(lineGap);
          doc.setFont(baseFont, 'normal');
          doc.setFontSize(9.1 * fontScale);
          doc.setTextColor(ar, ag, ab);
          doc.text('•', x + 2, y);
          y = drawWrapped(
            bullet,
            x + 11,
            y,
            width - 11,
            9.1 * fontScale,
            [51, 65, 85],
            baseFont,
            'normal',
            lineGap * 0.94,
            ensureSpace
          );
        }
        y += 8;
      }
      return y + sectionGap * 0.45;
    }

    if (key === 'projects') {
      for (const proj of resume.projects.items) {
        y = ensureSpace(lineGap * 2.4);
        const titleParts = [proj.name || 'Project'];
        if (proj.domain) titleParts.push(`(${proj.domain})`);
        doc.setFont(baseFont, 'bold');
        doc.setFontSize(9.8 * fontScale);
        doc.setTextColor(15, 23, 42);
        doc.text(titleParts.join(' '), x, y);
        if (proj.role) {
          doc.setFont(templateId === 'technical' ? 'courier' : baseFont, 'normal');
          doc.setFontSize(8.5 * fontScale);
          doc.setTextColor(100, 116, 139);
          doc.text(proj.role, x + width, y, { align: 'right' });
        }
        y += lineGap * 0.9;

        if (proj.techStack.length > 0) {
          y = drawWrapped(
            `Stack: ${proj.techStack.join(', ')}`,
            x,
            y,
            width,
            (templateId === 'technical' ? 8.1 : 8.6) * fontScale,
            [ar, ag, ab],
            templateId === 'technical' ? 'courier' : baseFont,
            'normal',
            lineGap * 0.85,
            ensureSpace
          );
        }

        const lines = [
          ...proj.responsibilities,
          ...proj.outcomes.map((o) => `Outcome: ${o}`),
        ];
        for (const bullet of lines) {
          y = ensureSpace(lineGap);
          doc.setFont(baseFont, 'normal');
          doc.setFontSize(9 * fontScale);
          doc.setTextColor(ar, ag, ab);
          doc.text('•', x + 2, y);
          y = drawWrapped(
            bullet,
            x + 11,
            y,
            width - 11,
            9 * fontScale,
            [51, 65, 85],
            baseFont,
            'normal',
            lineGap * 0.92,
            ensureSpace
          );
        }
        y += 7;
      }
      return y + sectionGap * 0.45;
    }

    if (key === 'education') {
      for (const edu of resume.education.items) {
        y = ensureSpace(lineGap * 2);
        doc.setFont(headingStyle === 'sidebar' ? 'helvetica' : baseFont, 'bold');
        doc.setFontSize((headingStyle === 'sidebar' ? 8.9 : 9.6) * fontScale);
        doc.setTextColor(15, 23, 42);
        y = drawWrapped(
          edu.degree || edu.institution || 'Education',
          x,
          y,
          headingStyle === 'sidebar' ? width : width * 0.72,
          (headingStyle === 'sidebar' ? 8.9 : 9.6) * fontScale,
          [15, 23, 42],
          headingStyle === 'sidebar' ? 'helvetica' : baseFont,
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
            8.4 * fontScale,
            [100, 116, 139],
            headingStyle === 'sidebar' ? 'helvetica' : baseFont,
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
            8.4 * fontScale,
            [51, 65, 85],
            headingStyle === 'sidebar' ? 'helvetica' : baseFont,
            'italic',
            lineGap * 0.88,
            ensureSpace
          );
        }
        y += 5;
      }
      return y + sectionGap * 0.45;
    }

    if (key === 'certifications') {
      for (const cert of resume.certifications.items) {
        y = ensureSpace(lineGap * 1.4);
        const mainText = [cert.name, cert.issuer, cert.date]
          .filter(Boolean)
          .join(' — ');
        y = drawWrapped(
          cert.credentialId ? `${mainText} (ID: ${cert.credentialId})` : mainText,
          x,
          y,
          width,
          (headingStyle === 'sidebar' ? 8.4 : 9) * fontScale,
          [51, 65, 85],
          headingStyle === 'sidebar' ? 'helvetica' : baseFont,
          'normal',
          lineGap * 0.9,
          ensureSpace
        );
        y += 2;
      }
      return y + sectionGap * 0.45;
    }

    if (key === 'other') {
      for (const group of resume.other.items) {
        y = ensureSpace(lineGap * 1.6);
        if (group.title) {
          doc.setFont(baseFont, 'bold');
          doc.setFontSize(9.2 * fontScale);
          doc.setTextColor(15, 23, 42);
          doc.text(group.title, x, y);
          y += lineGap * 0.9;
        }
        y = drawWrapped(
          group.items.join(' · '),
          x,
          y,
          width,
          8.9 * fontScale,
          [51, 65, 85],
          baseFont,
          'normal',
          lineGap * 0.9,
          ensureSpace
        );
        y += 4;
      }
      return y + sectionGap * 0.4;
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

    // Header inside sidebar/main split
    let sideY = 44;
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

    // Contact block in sidebar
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
      sideY += 11;
      for (const line of contactLines) {
        sideY = drawWrapped(
          line,
          20,
          sideY,
          sidebarW - 38,
          8.2 * fontScale,
          [51, 65, 85],
          'helvetica',
          'normal',
          11,
          (needed) => (sideY + needed > pageHeight - bottomMargin ? sideY : sideY)
        );
      }
      sideY += 12;
    }

    const ensureSideSpace = (needed: number) => {
      if (sideY + needed > pageHeight - bottomMargin) {
        return sideY;
      }
      return sideY;
    };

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

    let mainY = 44;
    const ensureMainSpace = (needed: number) => {
      if (mainY + needed > pageHeight - bottomMargin) {
        doc.addPage();
        drawSidebarBg();
        mainY = 40;
      }
      return mainY;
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
    const hybridCfg = layout.hybridConfig ?? DEFAULT_HYBRID_CONFIG;
    const marginX = 40;
    const contentW = pageWidth - marginX * 2;
    const bottomMargin = 38;
    const expBreakdown = computeExperienceBreakdown(
      resume.experience.items,
      layout.accentColor
    );
    const rankedSkills = getRankedSkillYears(resume, 8);
    let y = 0;

    if (isBoardroom) {
      const bannerH = 104;
      doc.setFillColor(ar, ag, ab);
      doc.rect(0, 0, pageWidth, bannerH, 'F');

      const textMaxW = resume.photoDataUrl ? contentW - 88 : contentW;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(22 * fontScale);
      doc.setTextColor(255, 255, 255);
      doc.text(resume.contact.fullName || 'Your Name', marginX, 40);

      if (resume.contact.headline) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10.5 * fontScale);
        doc.setTextColor(226, 232, 240);
        doc.text(resume.contact.headline, marginX, 58);
      }

      const contactLine = getContactLines(resume).join('  ·  ');
      if (contactLine) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2 * fontScale);
        doc.setTextColor(203, 213, 225);
        const cLines = doc.splitTextToSize(contactLine, textMaxW) as string[];
        let cy = 74;
        for (const l of cLines.slice(0, 2)) {
          doc.text(l, marginX, cy);
          cy += 10;
        }
      }

      if (resume.photoDataUrl) {
        try {
          doc.addImage(
            resume.photoDataUrl,
            'JPEG',
            pageWidth - marginX - 68,
            18,
            68,
            68
          );
        } catch {
          // Ignore malformed image data gracefully
        }
      }

      // Metric strip
      const stripY = bannerH;
      doc.setFillColor(248, 250, 252);
      doc.rect(0, stripY, pageWidth, 40, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.7);
      doc.line(0, stripY + 40, pageWidth, stripY + 40);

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
        doc.setFontSize(7);
        doc.setTextColor(100, 116, 139);
        doc.text(label, cx, stripY + 15);
        doc.setFontSize(12);
        doc.setTextColor(15, 23, 42);
        doc.text(val, cx, stripY + 30);
        if (idx > 0) {
          doc.setDrawColor(226, 232, 240);
          doc.line(cx - 8, stripY + 8, cx - 8, stripY + 32);
        }
      });

      y = stripY + 56;
    } else {
      doc.setFillColor(ar, ag, ab);
      doc.rect(0, 0, pageWidth, 6, 'F');

      const textMaxW = resume.photoDataUrl ? contentW - 88 : contentW;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(22 * fontScale);
      doc.setTextColor(15, 23, 42);
      doc.text(resume.contact.fullName || 'Your Name', marginX, 42);

      if (resume.contact.headline) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5 * fontScale);
        doc.setTextColor(ar, ag, ab);
        doc.text(resume.contact.headline, marginX, 58);
      }

      const contactLine = getContactLines(resume).join('  ·  ');
      if (contactLine) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.3 * fontScale);
        doc.setTextColor(71, 85, 105);
        const cLines = doc.splitTextToSize(contactLine, textMaxW) as string[];
        let cy = 74;
        for (const l of cLines.slice(0, 2)) {
          doc.text(l, marginX, cy);
          cy += 11;
        }
      }

      if (resume.photoDataUrl) {
        try {
          doc.addImage(
            resume.photoDataUrl,
            'JPEG',
            pageWidth - marginX - 66,
            20,
            66,
            66
          );
        } catch {
          // Ignore malformed image data gracefully
        }
      }

      doc.setDrawColor(ar, ag, ab);
      doc.setLineWidth(1.4);
      doc.line(marginX, 96, pageWidth - marginX, 96);
      y = 112;
    }

    // Visual Snapshot Box
    const drawHybridColumn = (
      x: number,
      colW: number,
      boxY: number,
      source:
        | 'skills-years'
        | 'skills-pct'
        | 'project-domains'
        | 'experience-company'
        | 'experience-timeline'
        | 'skills-share',
      chartType: 'pie' | 'bar'
    ) => {
      const data = buildHybridChartData(source, resume, layout.accentColor);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      doc.setTextColor(ar, ag, ab);
      doc.text(data.title.toUpperCase(), x, boxY + 16);

      if (source === 'experience-timeline' && expBreakdown) {
        const segs = expBreakdown.segments.slice(0, 5);
        const min = expBreakdown.minYear;
        const max = Math.max(expBreakdown.maxYear + 1, min + 1);
        const span = max - min;
        let by = boxY + 29;
        for (const seg of segs) {
          const [sr, sg, sb] = hexToRgb(seg.color);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.2);
          doc.setTextColor(15, 23, 42);
          const lbl =
            seg.company.length > 22 ? `${seg.company.slice(0, 20)}…` : seg.company;
          doc.text(lbl, x, by);
          doc.setTextColor(100, 116, 139);
          doc.text(`${seg.years} yrs`, x + colW, by, { align: 'right' });
          doc.setFillColor(226, 232, 240);
          doc.rect(x, by + 2.5, colW, 5.5, 'F');
          doc.setFillColor(sr, sg, sb);
          const lx = x + ((seg.startYear - min) / span) * colW;
          const bw = Math.max(
            10,
            ((Math.max(seg.endYear + 1, seg.startYear + 0.5) - seg.startYear) /
              span) *
              colW
          );
          doc.rect(lx, by + 2.5, Math.min(colW - (lx - x), bw), 5.5, 'F');
          by += 17;
        }
        return;
      }

      if (data.items.length === 0) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.4);
        doc.setTextColor(148, 163, 184);
        doc.text('Add details in Step 5 to render this chart.', x, boxY + 38);
        return;
      }

      const items = data.items.slice(0, 6);
      if (chartType === 'pie') {
        // Vector proportional pie/donut legend bar (fully selectable text, zero rasterization)
        const total = items.reduce((acc, it) => acc + Math.max(0, it.value), 0) || 1;
        const barY = boxY + 25;
        let curX = x;
        for (const it of items) {
          const [sr, sg, sb] = hexToRgb(it.color);
          const segW = Math.max(3, (Math.max(0, it.value) / total) * colW);
          const drawW = Math.min(segW, x + colW - curX);
          if (drawW > 0.5) {
            doc.setFillColor(sr, sg, sb);
            doc.rect(curX, barY, drawW, 10, 'F');
          }
          curX += drawW;
        }
        // White inner hairline separators between segments
        doc.setDrawColor(248, 250, 252);
        doc.setLineWidth(0.8);
        let sepX = x;
        for (let i = 0; i < items.length - 1; i++) {
          sepX += Math.max(3, (Math.max(0, items[i].value) / total) * colW);
          if (sepX < x + colW) doc.line(sepX, barY, sepX, barY + 10);
        }

        let ly = boxY + 48;
        for (const it of items) {
          const [sr, sg, sb] = hexToRgb(it.color);
          doc.setFillColor(sr, sg, sb);
          doc.rect(x, ly - 5, 6, 6, 'F');
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.2);
          doc.setTextColor(15, 23, 42);
          const lbl =
            it.label.length > 21 ? `${it.label.slice(0, 19)}…` : it.label;
          doc.text(lbl, x + 9, ly);
          doc.setTextColor(100, 116, 139);
          doc.text(it.displayValue, x + colW, ly, { align: 'right' });
          ly += 12.5;
        }
      } else {
        const isPct = source === 'skills-pct' || source === 'skills-share';
        const maxVal = isPct
          ? 100
          : Math.max(1, ...items.map((it) => it.value));
        let sy = boxY + 29;
        for (const it of items) {
          const barX = x + 68;
          const valW = isPct ? 44 : 30;
          const maxBarW = Math.max(30, colW - 68 - valW);
          const [sr, sg, sb] = hexToRgb(it.color);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.2);
          doc.setTextColor(15, 23, 42);
          const lbl =
            it.label.length > 13 ? `${it.label.slice(0, 11)}…` : it.label;
          doc.text(lbl, x, sy);
          doc.setFillColor(226, 232, 240);
          doc.rect(barX, sy - 5, maxBarW, 6, 'F');
          doc.setFillColor(sr, sg, sb);
          doc.rect(
            barX,
            sy - 5,
            Math.max(4, Math.min(1, it.value / maxVal) * maxBarW),
            6,
            'F'
          );
          doc.setTextColor(71, 85, 105);
          doc.text(it.displayValue, x + colW, sy, { align: 'right' });
          sy += 14.5;
        }
      }
    };

    if (isHybrid || expBreakdown || rankedSkills.length > 0) {
      const boxH = isHybrid ? 128 : 118;
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.7);
      doc.roundedRect(marginX, y, contentW, boxH, 3, 3, 'FD');

      const colW = (contentW - 36) / 2;
      const leftX = marginX + 12;
      const rightX = leftX + colW + 18;

      doc.setDrawColor(226, 232, 240);
      doc.line(leftX + colW + 9, y + 10, leftX + colW + 9, y + boxH - 10);

      if (isHybrid) {
        drawHybridColumn(leftX, colW, y, hybridCfg.leftSource, hybridCfg.leftChartType);
        drawHybridColumn(rightX, colW, y, hybridCfg.rightSource, hybridCfg.rightChartType);
      } else {
        // Left chart: Experience tenure share or career timeline
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(ar, ag, ab);
        doc.text(
          isBoardroom
            ? 'CAREER TENURE TIMELINE'
            : 'RELEVANT EXPERIENCE BREAKDOWN',
          leftX,
          y + 16
        );

        if (expBreakdown) {
          const segs = expBreakdown.segments.slice(0, 5);
          const min = expBreakdown.minYear;
          const max = Math.max(expBreakdown.maxYear + 1, min + 1);
          const span = max - min;
          let by = y + 29;
          for (const seg of segs) {
            const [sr, sg, sb] = hexToRgb(seg.color);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.3);
            doc.setTextColor(15, 23, 42);
            const lbl =
              seg.company.length > 24
                ? `${seg.company.slice(0, 22)}…`
                : seg.company;
            doc.text(lbl, leftX, by);
            doc.setTextColor(100, 116, 139);
            doc.text(
              isBoardroom ? `${seg.years} yrs` : `${seg.years}y · ${seg.pct}%`,
              leftX + colW,
              by,
              { align: 'right' }
            );

            doc.setFillColor(226, 232, 240);
            doc.rect(leftX, by + 2.5, colW, 5.5, 'F');
            doc.setFillColor(sr, sg, sb);
            if (isBoardroom) {
              const lx = leftX + ((seg.startYear - min) / span) * colW;
              const bw = Math.max(
                10,
                ((Math.max(seg.endYear + 1, seg.startYear + 0.5) - seg.startYear) /
                  span) *
                  colW
              );
              doc.rect(lx, by + 2.5, Math.min(colW - (lx - leftX), bw), 5.5, 'F');
            } else {
              const bw = Math.max(8, (seg.pct / 100) * colW);
              doc.rect(leftX, by + 2.5, bw, 5.5, 'F');
            }
            by += 17;
          }
        } else {
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(7.5);
          doc.setTextColor(148, 163, 184);
          doc.text('Add role dates to render tenure chart.', leftX, y + 36);
        }

        // Right chart: Skills by Years horizontal bars
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(ar, ag, ab);
        doc.text('TECHNICAL SKILLS (YEARS)', rightX, y + 16);

        if (rankedSkills.length > 0) {
          const topSkills = rankedSkills.slice(0, 6);
          const maxYrs = Math.max(1, ...topSkills.map((s) => s.years));
          let sy = y + 29;
          for (const sk of topSkills) {
            const barX = rightX + 74;
            const maxBarW = colW - 98;
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.4);
            doc.setTextColor(15, 23, 42);
            const lbl = sk.name.length > 14 ? `${sk.name.slice(0, 12)}…` : sk.name;
            doc.text(lbl, rightX, sy);
            doc.setFillColor(226, 232, 240);
            doc.rect(barX, sy - 5, maxBarW, 6, 'F');
            doc.setFillColor(ar, ag, ab);
            doc.rect(barX, sy - 5, Math.max(6, (sk.years / maxYrs) * maxBarW), 6, 'F');
            doc.setTextColor(71, 85, 105);
            doc.text(`${sk.years}y`, rightX + colW, sy, { align: 'right' });
            sy += 14;
          }
        } else {
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(7.5);
          doc.setTextColor(148, 163, 184);
          doc.text('Add skill years in Step 5 to render bars.', rightX, y + 36);
        }
      }

      y += boxH + 18;
    }

    const ensureSpace = (needed: number) => {
      if (y + needed > pageHeight - bottomMargin) {
        doc.addPage();
        y = 40;
      }
      return y;
    };

    const ordered = [...layout.mainOrder, ...layout.sidebarOrder];
    for (const key of ordered) {
      if (hidden.has(key) || !hasSectionContent(resume, key)) continue;
      y = renderSectionContent(key, marginX, contentW, y, ensureSpace, 'rule');
    }
  } else {
    const marginX = templateId === 'minimal' ? 50 : 44;
    const contentW = pageWidth - marginX * 2;
    const bottomMargin = 40;
    let y = 44;

    if (templateId === 'executive') {
      doc.setFillColor(ar, ag, ab);
      doc.rect(0, 0, pageWidth, 8, 'F');
      y = 48;
    } else if (templateId === 'technical') {
      doc.setFillColor(ar, ag, ab);
      doc.rect(0, 0, pageWidth, 4, 'F');
      y = 44;
    }

    // Contact header
    const alignCenter = templateId === 'classic' || templateId === 'executive';
    const fullName = resume.contact.fullName || 'Your Name';
    doc.setFont(baseFont, 'bold');
    doc.setFontSize((templateId === 'executive' ? 23 : 20) * fontScale);
    doc.setTextColor(15, 23, 42);
    doc.text(
      fullName,
      alignCenter ? pageWidth / 2 : marginX,
      y,
      alignCenter ? { align: 'center' } : undefined
    );
    y += 16;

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
      y += 14;
    }

    const contactLine = getContactLines(resume).join('  ·  ');
    if (contactLine) {
      doc.setFont(templateId === 'technical' ? 'courier' : baseFont, 'normal');
      doc.setFontSize(8.4 * fontScale);
      doc.setTextColor(71, 85, 105);
      const wrapped = doc.splitTextToSize(contactLine, contentW) as string[];
      for (const line of wrapped) {
        doc.text(
          line,
          alignCenter ? pageWidth / 2 : marginX,
          y,
          alignCenter ? { align: 'center' } : undefined
        );
        y += 11;
      }
    }

    y += 4;
    doc.setDrawColor(templateId === 'minimal' ? 226 : ar, templateId === 'minimal' ? 232 : ag, templateId === 'minimal' ? 240 : ab);
    doc.setLineWidth(templateId === 'executive' ? 1.4 : 0.8);
    doc.line(marginX, y, marginX + contentW, y);
    y += 18;

    const ensureSpace = (needed: number) => {
      if (y + needed > pageHeight - bottomMargin) {
        doc.addPage();
        y = 42;
      }
      return y;
    };

    const headingStyle =
      templateId === 'technical'
        ? 'mono'
        : templateId === 'minimal'
          ? 'plain'
          : 'rule';

    const ordered = [...layout.mainOrder, ...layout.sidebarOrder];
    for (const key of ordered) {
      if (hidden.has(key) || !hasSectionContent(resume, key)) continue;
      y = renderSectionContent(key, marginX, contentW, y, ensureSpace, headingStyle);
    }
  }

  const baseName = sanitizeFilename(resume.contact.fullName || 'Resume');
  doc.save(`${baseName}_${templateId}.pdf`);
}
