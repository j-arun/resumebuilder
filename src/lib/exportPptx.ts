import PptxGenJS from 'pptxgenjs';
import {
  getDefaultHybridConfigForTemplate,
  type HybridChartType,
  type ResumeData,
  type TemplateId,
  type TemplateLayout,
} from '@/src/types/resume';
import {
  buildHybridChartData,
  computeExperienceBreakdown,
  getRankedSkillYears,
} from '@/src/lib/analytics';

function cleanHex(hex: string): string {
  const c = hex.replace('#', '').trim();
  return c.length === 6 ? c.toUpperCase() : '1E293B';
}

function sanitizeFilename(name: string): string {
  return (
    name
      .trim()
      .replace(/[^a-zA-Z0-9_\- ]+/g, '')
      .replace(/\s+/g, '_') || 'Resume'
  );
}

export async function exportResumeToPptx(
  resume: ResumeData,
  layout: TemplateLayout,
  options: { includeExperienceSlide: boolean; templateId?: TemplateId } = {
    includeExperienceSlide: true,
  }
): Promise<void> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.author = resume.contact.fullName || 'Resume Studio';
  pptx.title = `${resume.contact.fullName || 'Candidate'} — Profile & Projects`;

  const accent = cleanHex(layout.accentColor);
  const name = resume.contact.fullName || 'Candidate Profile';
  const headline = resume.contact.headline || '';

  // Slide 1: Profile Slide
  const profileSlide = pptx.addSlide();
  profileSlide.background = { color: 'FFFFFF' };

  // Left vertical accent band
  profileSlide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 0.22,
    h: 5.625,
    fill: { color: accent },
    line: { color: accent, width: 0 },
  });

  const headerW = resume.photoDataUrl ? 7.2 : 8.8;
  profileSlide.addText(name, {
    x: 0.65,
    y: 0.55,
    w: headerW,
    h: 0.65,
    fontFace: 'Calibri',
    fontSize: 32,
    bold: true,
    color: '0F172A',
  });

  if (headline) {
    profileSlide.addText(headline, {
      x: 0.65,
      y: 1.12,
      w: headerW * 0.82,
      h: 0.62,
      fontFace: 'Calibri',
      fontSize: headline.length > 65 ? 13.5 : 15.5,
      color: accent,
      valign: 'top',
      shrinkText: true,
    });
  }

  const contactLine = [
    resume.contact.email,
    resume.contact.phone,
    resume.contact.location,
    resume.contact.linkedin,
    resume.contact.github,
    resume.contact.website,
  ]
    .filter(Boolean)
    .join('  ·  ');

  if (contactLine) {
    profileSlide.addText(contactLine, {
      x: 0.65,
      y: 1.76,
      w: headerW,
      h: 0.28,
      fontFace: 'Calibri',
      fontSize: 10.5,
      color: '64748B',
    });
  }

  if (resume.photoDataUrl) {
    try {
      profileSlide.addImage({
        data: resume.photoDataUrl,
        x: 8.15,
        y: 0.45,
        w: 1.2,
        h: 1.2,
      });
    } catch {
      // Ignore malformed image data gracefully
    }
  }

  // Divider line
  profileSlide.addShape(pptx.ShapeType.line, {
    x: 0.65,
    y: 1.98,
    w: 8.7,
    h: 0,
    line: { color: 'CBD5E1', width: 1 },
  });

  // Optional Executive Visual Charts slide when skills-by-years, projects, or experience dates exist
  const tplId: TemplateId = options.templateId ?? 'executive-hybrid';
  const isAnyExec =
    tplId === 'executive-visual' ||
    tplId === 'executive-boardroom' ||
    tplId === 'executive-hybrid';
  const hybridCfg =
    layout.hybridConfig ?? getDefaultHybridConfigForTemplate(tplId);
  const expBreakdown = computeExperienceBreakdown(
    resume.experience.items,
    layout.accentColor
  );
  const rankedSkills = getRankedSkillYears(resume, 8);
  const leftData = buildHybridChartData(
    hybridCfg.leftSource,
    resume,
    layout.accentColor,
    hybridCfg.leftSource === 'experience-role' ||
      hybridCfg.leftSource === 'experience-timeline'
      ? hybridCfg.focusRole
      : null
  );
  const rightData = buildHybridChartData(
    hybridCfg.rightSource,
    resume,
    layout.accentColor
  );

  const hasChartSlide = isAnyExec
    ? leftData.items.length > 0 || rightData.items.length > 0
    : Boolean(expBreakdown) || rankedSkills.length > 0;

  if (hasChartSlide) {
    const chartSlide = pptx.addSlide();
    chartSlide.background = { color: 'FFFFFF' };
    chartSlide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 10,
      h: 0.1,
      fill: { color: accent },
      line: { color: accent, width: 0 },
    });
    chartSlide.addText('Executive Snapshot — Experience & Skills', {
      x: 0.65,
      y: 0.35,
      w: 8.7,
      h: 0.45,
      fontFace: 'Calibri',
      fontSize: 22,
      bold: true,
      color: '0F172A',
    });

    const drawExecPptxChart = (
      data: typeof leftData,
      chartType: HybridChartType,
      x: number,
      titleX: number,
      w: number
    ) => {
      if (data.items.length === 0) return;
      chartSlide.addText(data.title.toUpperCase(), {
        x: titleX,
        y: 0.95,
        w,
        h: 0.25,
        fontFace: 'Calibri',
        fontSize: 9.5,
        bold: true,
        color: accent,
      });
      const labels = data.items.map((d) => d.label);
      const values = data.items.map((d) => d.value);
      const colors = data.items.map((d) => cleanHex(d.color));

      if (chartType === 'pie' || chartType === 'donut') {
        chartSlide.addChart(
          chartType === 'pie' ? pptx.ChartType.pie : pptx.ChartType.doughnut,
          [{ name: data.title, labels, values }],
          {
            x,
            y: 1.25,
            w,
            h: 3.7,
            showLegend: true,
            legendPos: 'b',
            showPercent: true,
            chartColors: colors,
          }
        );
      } else {
        chartSlide.addChart(
          pptx.ChartType.bar,
          [{ name: data.title, labels, values }],
          {
            x,
            y: 1.25,
            w,
            h: 3.7,
            barDir: 'bar',
            showLegend: false,
            showValue: true,
            chartColors: [accent],
            showValAxisTitle: false,
          }
        );
      }
    };

    if (isAnyExec) {
      drawExecPptxChart(leftData, hybridCfg.leftChartType, 0.55, 0.65, 4.2);
      drawExecPptxChart(rightData, hybridCfg.rightChartType, 5.05, 5.15, 4.35);
      const roleNotes = [
        ...(hybridCfg.leftSource === 'experience-role' ||
        hybridCfg.leftSource === 'experience-timeline'
          ? leftData.items
          : []),
        ...(hybridCfg.rightSource === 'experience-role' ||
        hybridCfg.rightSource === 'experience-timeline'
          ? rightData.items
          : []),
      ]
        .filter((it) => Boolean(it.sublabel && it.sublabel.trim()))
        .map((it) => `${it.label} (${it.displayValue}): ${it.sublabel}`);
      if (roleNotes.length > 0) {
        chartSlide.addText(roleNotes.join('\n'), {
          x: 0.65,
          y: 4.98,
          w: 8.75,
          h: 0.55,
          fontFace: 'Calibri',
          fontSize: 9.5,
          color: '475569',
          valign: 'top',
        });
      }
    } else {
      const hasCustomGroups = Boolean(
        resume.roleGroups && resume.roleGroups.some((g) => g.experienceIndices.length > 0)
      );
      const stdRoleData = hasCustomGroups
        ? buildHybridChartData(
            'experience-role',
            resume,
            layout.accentColor,
            hybridCfg.focusRole
          )
        : null;
      if (stdRoleData && stdRoleData.items.length > 0) {
        chartSlide.addText(
          `${stdRoleData.title.toUpperCase()}${
            stdRoleData.totalValue ? ` (${stdRoleData.totalValue} TOTAL)` : ''
          }`,
          {
            x: 0.65,
            y: 0.95,
            w: 4.1,
            h: 0.25,
            fontFace: 'Calibri',
            fontSize: 9.5,
            bold: true,
            color: accent,
          }
        );
        chartSlide.addChart(
          pptx.ChartType.pie,
          [
            {
              name: 'Years',
              labels: stdRoleData.items.slice(0, 4).map((s) => s.label),
              values: stdRoleData.items.slice(0, 4).map((s) => s.value),
            },
          ],
          {
            x: 0.55,
            y: 1.25,
            w: 4.2,
            h: 3.7,
            showLegend: true,
            legendPos: 'b',
            showPercent: true,
            chartColors: stdRoleData.items
              .slice(0, 4)
              .map((s) => cleanHex(s.color)),
          }
        );
        const stdNotes = stdRoleData.items
          .filter((it) => Boolean(it.sublabel && it.sublabel.trim()))
          .map((it) => `${it.label} (${it.displayValue}): ${it.sublabel}`);
        if (stdNotes.length > 0) {
          chartSlide.addText(stdNotes.join('\n'), {
            x: 0.65,
            y: 4.98,
            w: 8.75,
            h: 0.55,
            fontFace: 'Calibri',
            fontSize: 9.5,
            color: '475569',
            valign: 'top',
          });
        }
      } else if (expBreakdown) {
        chartSlide.addText(
          `EXPERIENCE ALLOCATION (${expBreakdown.spanYears} YRS TOTAL)`,
          {
            x: 0.65,
            y: 0.95,
            w: 4.1,
            h: 0.25,
            fontFace: 'Calibri',
            fontSize: 9.5,
            bold: true,
            color: accent,
          }
        );
        chartSlide.addChart(
          pptx.ChartType.pie,
          [
            {
              name: 'Years',
              labels: expBreakdown.segments.slice(0, 4).map((s) => s.company),
              values: expBreakdown.segments.slice(0, 4).map((s) => s.years),
            },
          ],
          {
            x: 0.55,
            y: 1.25,
            w: 4.2,
            h: 3.7,
            showLegend: true,
            legendPos: 'b',
            showPercent: true,
            chartColors: expBreakdown.segments
              .slice(0, 4)
              .map((s) => cleanHex(s.color)),
          }
        );
      }

      if (rankedSkills.length > 0) {
        chartSlide.addText('TECHNICAL SKILLS (YEARS OF EXPERIENCE)', {
          x: 5.15,
          y: 0.95,
          w: 4.2,
          h: 0.25,
          fontFace: 'Calibri',
          fontSize: 9.5,
          bold: true,
          color: accent,
        });
        chartSlide.addChart(
          pptx.ChartType.bar,
          [
            {
              name: 'Years',
              labels: rankedSkills.map((s) => s.name),
              values: rankedSkills.map((s) => s.years),
            },
          ],
          {
            x: 5.05,
            y: 1.25,
            w: 4.35,
            h: 3.7,
            barDir: 'bar',
            showLegend: false,
            showValue: true,
            chartColors: [accent],
            valAxisTitle: 'Years',
            showValAxisTitle: false,
          }
        );
      }
    }
  }

  // Summary block
  if (resume.summary.text) {
    profileSlide.addText('CAREER PROFILE', {
      x: 0.65,
      y: 2.18,
      w: 5.2,
      h: 0.28,
      fontFace: 'Calibri',
      fontSize: 10,
      bold: true,
      color: accent,
    });
    profileSlide.addText(resume.summary.text, {
      x: 0.65,
      y: 2.48,
      w: 5.2,
      h: 2.05,
      fontFace: 'Calibri',
      fontSize: 12.5,
      color: '334155',
      valign: 'top',
      lineSpacingMultiple: 1.25,
    });
  }

  // Core skills column
  if (resume.skills.groups.length > 0) {
    profileSlide.addText('CORE SKILLS', {
      x: 6.2,
      y: 2.18,
      w: 3.3,
      h: 0.28,
      fontFace: 'Calibri',
      fontSize: 10,
      bold: true,
      color: accent,
    });
    const skillText = resume.skills.groups.slice(0, 6).map((g) => ({
      text: `${g.category}: `,
      options: { bold: true, color: '0F172A', fontSize: 10.5 },
    })).flatMap((header, idx) => [
      header,
      {
        text: `${resume.skills.groups[idx].items.join(', ')}\n`,
        options: { color: '475569', fontSize: 10 },
      },
    ]);
    profileSlide.addText(skillText, {
      x: 6.2,
      y: 2.48,
      w: 3.3,
      h: 2.35,
      fontFace: 'Calibri',
      valign: 'top',
      lineSpacingMultiple: 1.28,
    });
  }

  // Education & Certifications footer strip
  const eduSummary = resume.education.items
    .map((e) => [e.degree, e.institution, e.dates].filter(Boolean).join(' · '))
    .filter(Boolean)
    .join('   |   ');
  if (eduSummary) {
    profileSlide.addText(`Education: ${eduSummary}`, {
      x: 0.65,
      y: 4.95,
      w: 8.8,
      h: 0.35,
      fontFace: 'Calibri',
      fontSize: 10,
      color: '64748B',
    });
  }

  // Optional Slide 2: Experience Overview
  if (options.includeExperienceSlide && resume.experience.items.length > 0) {
    const expSlide = pptx.addSlide();
    expSlide.background = { color: 'F8FAFC' };

    expSlide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 10,
      h: 0.1,
      fill: { color: accent },
      line: { color: accent, width: 0 },
    });

    expSlide.addText('Experience Highlights', {
      x: 0.65,
      y: 0.42,
      w: 8.7,
      h: 0.5,
      fontFace: 'Calibri',
      fontSize: 24,
      bold: true,
      color: '0F172A',
    });

    const roles = resume.experience.items.slice(0, 4);
    let y = 1.15;
    const stepH = Math.min(1.05, 4.0 / Math.max(roles.length, 1));
    for (const item of roles) {
      expSlide.addShape(pptx.ShapeType.rect, {
        x: 0.65,
        y,
        w: 8.7,
        h: stepH - 0.14,
        fill: { color: 'FFFFFF' },
        line: { color: 'E2E8F0', width: 0.75 },
      });
      expSlide.addText(
        [item.role, item.company].filter(Boolean).join(' — ') || 'Role',
        {
          x: 0.85,
          y: y + 0.1,
          w: 5.8,
          h: 0.3,
          fontFace: 'Calibri',
          fontSize: 13,
          bold: true,
          color: '0F172A',
        }
      );
      expSlide.addText([item.dates, item.location].filter(Boolean).join(' · '), {
        x: 6.5,
        y: y + 0.12,
        w: 2.65,
        h: 0.25,
        fontFace: 'Calibri',
        fontSize: 9.5,
        color: '64748B',
        align: 'right',
      });
      if (item.bullets[0]) {
        expSlide.addText(item.bullets[0], {
          x: 0.85,
          y: y + 0.4,
          w: 8.25,
          h: stepH - 0.58,
          fontFace: 'Calibri',
          fontSize: 10.5,
          color: '334155',
          valign: 'top',
        });
      }
      y += stepH;
    }
  }

  // Project slides: 1 slide per project
  resume.projects.items.forEach((proj, idx) => {
    const slide = pptx.addSlide();
    slide.background = { color: 'FFFFFF' };

    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 10,
      h: 0.1,
      fill: { color: accent },
      line: { color: accent, width: 0 },
    });

    slide.addText(
      `KEY PROJECT ${idx + 1}${proj.domain ? `  ·  ${proj.domain.toUpperCase()}` : ''}`,
      {
        x: 0.65,
        y: 0.38,
        w: 8.7,
        h: 0.25,
        fontFace: 'Calibri',
        fontSize: 9.5,
        bold: true,
        color: accent,
      }
    );

    const projectName = proj.name || `Project ${idx + 1}`;
    const titleFontSize = projectName.length > 90 ? 18 : projectName.length > 52 ? 21 : 24;
    slide.addText(projectName, {
      x: 0.65,
      y: 0.6,
      w: 8.7,
      h: 0.72,
      fontFace: 'Calibri',
      fontSize: titleFontSize,
      bold: true,
      color: '0F172A',
      valign: 'top',
      shrinkText: true,
    });

    const metaParts = [
      proj.dates ? `Timeline: ${proj.dates}` : null,
      proj.role ? `Role: ${proj.role}` : null,
      proj.techStack.length > 0 ? `Stack: ${proj.techStack.join(', ')}` : null,
    ].filter(Boolean);

    if (metaParts.length > 0) {
      slide.addText(metaParts.join('   |   '), {
        x: 0.65,
        y: 1.34,
        w: 8.7,
        h: 0.32,
        fontFace: 'Calibri',
        fontSize: 10.5,
        color: '475569',
        valign: 'top',
        shrinkText: true,
      });
    }

    slide.addShape(pptx.ShapeType.line, {
      x: 0.65,
      y: 1.7,
      w: 8.7,
      h: 0,
      line: { color: 'CBD5E1', width: 1 },
    });

    // Left column: Responsibilities
    slide.addText('RESPONSIBILITIES & APPROACH', {
      x: 0.65,
      y: 1.82,
      w: 4.55,
      h: 0.28,
      fontFace: 'Calibri',
      fontSize: 10,
      bold: true,
      color: accent,
    });
    const respText =
      proj.responsibilities.length > 0
        ? proj.responsibilities.map((r) => `• ${r}`).join('\n\n')
        : 'No responsibilities recorded.';
    slide.addText(respText, {
      x: 0.65,
      y: 2.15,
      w: 4.55,
      h: 2.8,
      fontFace: 'Calibri',
      fontSize: 12,
      color: '334155',
      valign: 'top',
      lineSpacingMultiple: 1.2,
    });

    // Right column: Outcomes
    slide.addShape(pptx.ShapeType.rect, {
      x: 5.55,
      y: 1.82,
      w: 3.8,
      h: 3.1,
      fill: { color: 'F8FAFC' },
      line: { color: 'E2E8F0', width: 0.75 },
    });
    slide.addText('KEY OUTCOMES', {
      x: 5.8,
      y: 2.02,
      w: 3.3,
      h: 0.28,
      fontFace: 'Calibri',
      fontSize: 10,
      bold: true,
      color: accent,
    });
    const outText =
      proj.outcomes.length > 0
        ? proj.outcomes.map((o) => `• ${o}`).join('\n\n')
        : 'No measured outcomes recorded.';
    slide.addText(outText, {
      x: 5.8,
      y: 2.35,
      w: 3.3,
      h: 2.35,
      fontFace: 'Calibri',
      fontSize: 12,
      color: '0F172A',
      valign: 'top',
      lineSpacingMultiple: 1.25,
    });

    slide.addText(name, {
      x: 0.65,
      y: 5.15,
      w: 4,
      h: 0.25,
      fontFace: 'Calibri',
      fontSize: 9,
      color: '94A3B8',
    });
  });

  const baseName = sanitizeFilename(name);
  await pptx.writeFile({ fileName: `${baseName}_Portfolio.pptx` });
}
