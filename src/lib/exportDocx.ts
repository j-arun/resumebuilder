import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import {
  buildHybridChartData,
  computeExperienceBreakdown,
  getRankedSkillYears,
} from '@/src/lib/analytics';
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
  type AccentGroup,
  type ExecutiveSectionStyles,
  type HybridChartSource,
} from '@/src/types/resume';

type DocChild = Paragraph | Table;

function cleanHex(hex: string): string {
  const c = hex.replace('#', '').trim();
  return c.length === 6 ? c.toUpperCase() : '111827';
}

function sanitizeFilename(name: string): string {
  return (
    name
      .trim()
      .replace(/[^a-zA-Z0-9_\- ]+/g, '')
      .replace(/\s+/g, '_') || 'Resume'
  );
}

const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const NO_BORDERS = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
  insideHorizontal: NO_BORDER,
  insideVertical: NO_BORDER,
};

function hasContent(resume: ResumeData, key: SectionKey): boolean {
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

function makeSpacer(afterTwips = 120): Paragraph {
  return new Paragraph({ text: '', spacing: { before: 0, after: afterTwips } });
}

function makeHeadingParagraph(
  label: string,
  palette: AccentGroup,
  font: string,
  compact: boolean,
  execStyles?: ExecutiveSectionStyles,
  pageBreakBefore = false
): Paragraph {
  const primary = cleanHex(palette.value);
  const secondary = cleanHex(palette.isMonochrome ? palette.value : palette.secondary);
  const softBorder = cleanHex(palette.softBorder);
  const headingStyle = execStyles?.headingStyle ?? 'underline';

  return new Paragraph({
    pageBreakBefore,
    keepNext: true,
    spacing: { before: pageBreakBefore ? 0 : compact ? 220 : 280, after: 100 },
    indent: headingStyle === 'rail' ? { left: 100 } : undefined,
    border:
      headingStyle === 'rail'
        ? {
            left: { style: BorderStyle.SINGLE, size: 18, color: secondary, space: 6 },
          }
        : headingStyle === 'clean'
          ? {
              bottom: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
            }
          : {
              bottom: { style: BorderStyle.SINGLE, size: 6, color: primary },
            },
    children: [
      new TextRun({
        text: label.toUpperCase(),
        bold: true,
        font,
        size: 20,
        color: primary,
      }),
    ],
  });
}

function buildSectionBlocks(
  resume: ResumeData,
  key: SectionKey,
  palette: AccentGroup,
  font: string,
  compact: boolean,
  execStyles?: ExecutiveSectionStyles,
  expSpanYears?: number | null,
  pageBreakBefore = false
): DocChild[] {
  const blocks: DocChild[] = [];
  const primary = cleanHex(palette.value);
  const secondary = cleanHex(palette.isMonochrome ? palette.value : palette.secondary);
  const tintBg = cleanHex(palette.tintBg);
  const softBorder = cleanHex(palette.softBorder);

  blocks.push(
    makeHeadingParagraph(
      SECTION_META[key].label,
      palette,
      font,
      compact,
      execStyles,
      pageBreakBefore
    )
  );

  // SUMMARY
  if (key === 'summary' && resume.summary.text) {
    if (execStyles?.summaryStyle === 'card') {
      const facts: string[] = [];
      if (expSpanYears) facts.push(`${expSpanYears} yrs experience`);
      if (resume.experience.items.length > 0)
        facts.push(`${resume.experience.items.length} roles`);
      const keyProjectsCountText =
        resume.keyProjectsDisplay?.trim() ||
        String(resume.projects.items.length);
      if (
        Boolean(resume.keyProjectsDisplay?.trim()) ||
        resume.projects.items.length > 0
      )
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

      blocks.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
            bottom: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
            right: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
            left: { style: BorderStyle.SINGLE, size: 18, color: secondary },
            insideHorizontal: NO_BORDER,
            insideVertical: NO_BORDER,
          },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 100, type: WidthType.PERCENTAGE },
                  shading: { type: ShadingType.CLEAR, color: 'auto', fill: tintBg },
                  margins: { top: 140, bottom: 130, left: 180, right: 160 },
                  children: [
                    new Paragraph({
                      spacing: { after: facts.length > 0 ? 80 : 0 },
                      children: [
                        new TextRun({
                          text: resume.summary.text,
                          font,
                          size: 19,
                          color: '334155',
                        }),
                      ],
                    }),
                    ...(facts.length > 0
                      ? [
                          new Paragraph({
                            border: {
                              top: {
                                style: BorderStyle.SINGLE,
                                size: 4,
                                color: softBorder,
                              },
                            },
                            spacing: { before: 40, after: 0 },
                            children: [
                              new TextRun({
                                text: facts.join('   ·   '),
                                bold: true,
                                font,
                                size: 17,
                                color: primary,
                              }),
                            ],
                          }),
                        ]
                      : []),
                  ],
                }),
              ],
            }),
          ],
        }),
        makeSpacer(120)
      );
      return blocks;
    }

    blocks.push(
      new Paragraph({
        spacing: { after: 120 },
        children: [
          new TextRun({
            text: resume.summary.text,
            font,
            size: 20,
            color: '334155',
          }),
        ],
      })
    );
    return blocks;
  }

  // SKILLS
  if (key === 'skills') {
    if (execStyles?.skillsStyle === 'tiles') {
      const rows: TableRow[] = [];
      for (let i = 0; i < resume.skills.groups.length; i += 2) {
        const pair = resume.skills.groups.slice(i, i + 2);
        const cells = pair.map(
          (group) =>
            new TableCell({
              width: { size: 49, type: WidthType.PERCENTAGE },
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: tintBg },
              margins: { top: 100, bottom: 100, left: 140, right: 120 },
              borders: {
                top: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
                bottom: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
                right: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
                left: { style: BorderStyle.SINGLE, size: 14, color: secondary },
              },
              children: [
                new Paragraph({
                  spacing: { after: 40 },
                  children: [
                    new TextRun({
                      text: group.category.toUpperCase(),
                      bold: true,
                      font,
                      size: 16,
                      color: primary,
                    }),
                  ],
                }),
                new Paragraph({
                  children: [
                    new TextRun({
                      text: group.items.join(' · '),
                      font,
                      size: 18,
                      color: '334155',
                    }),
                  ],
                }),
              ],
            })
        );

        const rowCells: TableCell[] = [cells[0]];
        rowCells.push(
          new TableCell({
            width: { size: 2, type: WidthType.PERCENTAGE },
            borders: NO_BORDERS,
            children: [new Paragraph({ text: '' })],
          })
        );
        rowCells.push(
          cells[1] ??
            new TableCell({
              width: { size: 49, type: WidthType.PERCENTAGE },
              borders: NO_BORDERS,
              children: [new Paragraph({ text: '' })],
            })
        );
        rows.push(new TableRow({ children: rowCells }));
        if (i + 2 < resume.skills.groups.length) {
          rows.push(
            new TableRow({
              children: [
                new TableCell({ borders: NO_BORDERS, children: [makeSpacer(40)] }),
                new TableCell({ borders: NO_BORDERS, children: [new Paragraph({ text: '' })] }),
                new TableCell({ borders: NO_BORDERS, children: [new Paragraph({ text: '' })] }),
              ],
            })
          );
        }
      }

      blocks.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: NO_BORDERS,
          rows,
        }),
        makeSpacer(140)
      );
      return blocks;
    }

    if (execStyles?.skillsStyle === 'bars') {
      const ranked = getRankedSkillYears(resume, 16);
      const metaMap = new Map(ranked.map((s) => [s.name.toLowerCase(), s]));
      const maxYears = Math.max(1, ...ranked.map((s) => s.years));

      for (const group of resume.skills.groups) {
        blocks.push(
          new Paragraph({
            spacing: { after: 40 },
            children: [
              new TextRun({
                text: `${group.category}: `,
                bold: true,
                font,
                size: 19,
                color: '0F172A',
              }),
              new TextRun({
                text: group.items.join(' · '),
                font,
                size: 19,
                color: '334155',
              }),
            ],
          })
        );

        const tracked = group.items
          .map((n) => metaMap.get(n.toLowerCase()) ?? null)
          .filter((x): x is NonNullable<typeof x> => Boolean(x))
          .slice(0, 4);

        if (tracked.length > 0) {
          const barRows = tracked.map((t) => {
            const pct =
              typeof t.pct === 'number' && t.pct > 0
                ? Math.min(100, Math.max(8, Math.round(t.pct)))
                : Math.min(100, Math.max(10, Math.round((t.years / maxYears) * 100)));
            const rest = Math.max(0, 100 - pct);
            const label = t.pct ? `${t.pct}%` : `${t.years}y`;
            return new TableRow({
              children: [
                new TableCell({
                  width: { size: 28, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  margins: { top: 20, bottom: 20, left: 0, right: 60 },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({ text: t.name, font, size: 16, color: '334155' }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  width: { size: 58, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  margins: { top: 55, bottom: 55, left: 0, right: 0 },
                  children: [
                    new Table({
                      width: { size: 100, type: WidthType.PERCENTAGE },
                      borders: NO_BORDERS,
                      rows: [
                        new TableRow({
                          children: [
                            new TableCell({
                              width: { size: pct, type: WidthType.PERCENTAGE },
                              shading: {
                                type: ShadingType.CLEAR,
                                color: 'auto',
                                fill: primary,
                              },
                              borders: NO_BORDERS,
                              margins: { top: 20, bottom: 20, left: 0, right: 0 },
                              children: [new Paragraph({ text: '' })],
                            }),
                            ...(rest > 0
                              ? [
                                  new TableCell({
                                    width: { size: rest, type: WidthType.PERCENTAGE },
                                    shading: {
                                      type: ShadingType.CLEAR,
                                      color: 'auto',
                                      fill: 'E2E8F0',
                                    },
                                    borders: NO_BORDERS,
                                    margins: { top: 20, bottom: 20, left: 0, right: 0 },
                                    children: [new Paragraph({ text: '' })],
                                  }),
                                ]
                              : []),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  width: { size: 14, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  margins: { top: 20, bottom: 20, left: 60, right: 0 },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.RIGHT,
                      children: [
                        new TextRun({
                          text: label,
                          bold: true,
                          font,
                          size: 16,
                          color: secondary,
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            });
          });

          blocks.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: NO_BORDERS,
              rows: barRows,
            }),
            makeSpacer(50)
          );
        }
      }
      blocks.push(makeSpacer(120));
      return blocks;
    }

    for (const group of resume.skills.groups) {
      blocks.push(
        new Paragraph({
          keepLines: true,
          spacing: { after: 60 },
          children: [
            new TextRun({
              text: `${group.category}: `,
              bold: true,
              font,
              size: 19,
              color: '0F172A',
            }),
            new TextRun({
              text: group.items.join(' · '),
              font,
              size: 19,
              color: '334155',
            }),
          ],
        })
      );
    }
    blocks.push(makeSpacer(120));
    return blocks;
  }

  // EXPERIENCE
  if (key === 'experience') {
    for (const item of resume.experience.items) {
      const header = [item.role, item.company].filter(Boolean).join(' — ');
      const meta = [item.location, item.dates].filter(Boolean).join(' · ');
      blocks.push(
        new Paragraph({
          spacing: { before: 110, after: 25 },
          children: [
            new TextRun({
              text: header || 'Experience',
              bold: true,
              font,
              size: 21,
              color: '0F172A',
            }),
            ...(meta
              ? [
                  new TextRun({
                    text: `   ${meta}`,
                    font,
                    size: 18,
                    color: '64748B',
                    italics: true,
                  }),
                ]
              : []),
          ],
        })
      );
      for (const bullet of item.bullets) {
        blocks.push(
          new Paragraph({
            bullet: { level: 0 },
            spacing: { after: 40 },
            children: [
              new TextRun({
                text: bullet,
                font,
                size: 19,
                color: '334155',
              }),
            ],
          })
        );
      }
    }
    blocks.push(makeSpacer(100));
    return blocks;
  }

  // KEY PROJECTS
  if (key === 'projects') {
    const buildProjectCellContent = (
      proj: ResumeData['projects']['items'][number],
      idx: number
    ): DocChild[] => {
      const eyebrow = [
        `PROJECT ${String(idx + 1).padStart(2, '0')}`,
        proj.domain ? `  ·  ${proj.domain.toUpperCase()}` : null,
      ]
        .filter(Boolean)
        .join('');

      const out: DocChild[] = [
        new Paragraph({
          spacing: { after: 25 },
          children: [
            new TextRun({
              text: eyebrow,
              bold: true,
              font,
              size: 14,
              color: secondary,
            }),
          ],
        }),
        new Paragraph({
          spacing: { after: 25 },
          children: [
            new TextRun({
              text: proj.name || `Project ${idx + 1}`,
              bold: true,
              font,
              size: 20,
              color: '0F172A',
            }),
            ...([proj.role, proj.dates].filter(Boolean).length > 0
              ? [
                  new TextRun({
                    text: `   ·  ${[proj.role, proj.dates].filter(Boolean).join(' · ')}`,
                    font,
                    size: 17,
                    color: '64748B',
                  }),
                ]
              : []),
          ],
        }),
      ];

      if (proj.techStack.length > 0) {
        out.push(
          new Paragraph({
            spacing: { after: 40 },
            children: [
              new TextRun({
                text: `Stack: ${proj.techStack.join(' · ')}`,
                font,
                size: 17,
                color: primary,
                italics: true,
              }),
            ],
          })
        );
      }

      for (const r of proj.responsibilities) {
        out.push(
          new Paragraph({
            bullet: { level: 0 },
            spacing: { after: 28 },
            children: [
              new TextRun({ text: r, font, size: 17, color: '334155' }),
            ],
          })
        );
      }

      if (proj.outcomes.length > 0) {
        out.push(
          new Paragraph({ text: '', spacing: { before: 30, after: 0 } }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
              right: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
              left: { style: BorderStyle.SINGLE, size: 14, color: secondary },
              insideHorizontal: NO_BORDER,
              insideVertical: NO_BORDER,
            },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    width: { size: 100, type: WidthType.PERCENTAGE },
                    shading: {
                      type: ShadingType.CLEAR,
                      color: 'auto',
                      fill: 'FFFFFF',
                    },
                    margins: { top: 70, bottom: 60, left: 110, right: 100 },
                    children: [
                      new Paragraph({
                        spacing: { after: 20 },
                        children: [
                          new TextRun({
                            text: 'KEY OUTCOMES',
                            bold: true,
                            font,
                            size: 14,
                            color: primary,
                          }),
                        ],
                      }),
                      ...proj.outcomes.map(
                        (o) =>
                          new Paragraph({
                            bullet: { level: 0 },
                            spacing: { after: 20 },
                            children: [
                              new TextRun({
                                text: o,
                                font,
                                size: 17,
                                color: '0F172A',
                              }),
                            ],
                          })
                      ),
                    ],
                  }),
                ],
              }),
            ],
          })
        );
      }

      return out;
    };

    if (execStyles?.projectsStyle === 'grid') {
      const rows: TableRow[] = [];
      for (let i = 0; i < resume.projects.items.length; i += 2) {
        const pair = resume.projects.items.slice(i, i + 2);
        const cells = pair.map(
          (proj, idx) =>
            new TableCell({
              width: { size: 49, type: WidthType.PERCENTAGE },
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: tintBg },
              margins: { top: 110, bottom: 110, left: 130, right: 120 },
              borders: {
                top: { style: BorderStyle.SINGLE, size: 18, color: primary },
                bottom: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
                left: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
                right: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
              },
              children: buildProjectCellContent(proj, i + idx),
            })
        );
        rows.push(
          new TableRow({
            children: [
              cells[0],
              new TableCell({
                width: { size: 2, type: WidthType.PERCENTAGE },
                borders: NO_BORDERS,
                children: [new Paragraph({ text: '' })],
              }),
              cells[1] ??
                new TableCell({
                  width: { size: 49, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  children: [new Paragraph({ text: '' })],
                }),
            ],
          })
        );
        if (i + 2 < resume.projects.items.length) {
          rows.push(
            new TableRow({
              children: [
                new TableCell({ borders: NO_BORDERS, children: [makeSpacer(60)] }),
                new TableCell({ borders: NO_BORDERS, children: [new Paragraph({ text: '' })] }),
                new TableCell({ borders: NO_BORDERS, children: [new Paragraph({ text: '' })] }),
              ],
            })
          );
        }
      }
      blocks.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: NO_BORDERS,
          rows,
        }),
        makeSpacer(120)
      );
      return blocks;
    }

    resume.projects.items.forEach((proj, idx) => {
      blocks.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
            bottom: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
            right: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
            left: { style: BorderStyle.SINGLE, size: 20, color: secondary },
            insideHorizontal: NO_BORDER,
            insideVertical: NO_BORDER,
          },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 100, type: WidthType.PERCENTAGE },
                  shading: { type: ShadingType.CLEAR, color: 'auto', fill: tintBg },
                  margins: { top: 110, bottom: 110, left: 160, right: 140 },
                  children: buildProjectCellContent(proj, idx),
                }),
              ],
            }),
          ],
        }),
        makeSpacer(90)
      );
    });
    return blocks;
  }

  // EDUCATION
  if (key === 'education') {
    if (execStyles?.credentialsStyle === 'split-grid') {
      const rows: TableRow[] = [];
      for (let i = 0; i < resume.education.items.length; i += 2) {
        const pair = resume.education.items.slice(i, i + 2);
        const cells = pair.map((edu) => {
          const meta = [edu.institution, edu.location, edu.dates]
            .filter(Boolean)
            .join(' · ');
          return new TableCell({
            width: { size: 49, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: tintBg },
            margins: { top: 95, bottom: 95, left: 130, right: 120 },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
              right: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
              left: { style: BorderStyle.SINGLE, size: 14, color: secondary },
            },
            children: [
              new Paragraph({
                spacing: { after: 25 },
                children: [
                  new TextRun({
                    text: edu.degree || edu.institution || 'Education',
                    bold: true,
                    font,
                    size: 19,
                    color: '0F172A',
                  }),
                ],
              }),
              ...(meta
                ? [
                    new Paragraph({
                      spacing: { after: edu.details.length > 0 ? 20 : 0 },
                      children: [
                        new TextRun({
                          text: meta,
                          font,
                          size: 17,
                          color: '475569',
                        }),
                      ],
                    }),
                  ]
                : []),
              ...(edu.details.length > 0
                ? [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: edu.details.join(' · '),
                          font,
                          size: 16,
                          color: '64748B',
                        }),
                      ],
                    }),
                  ]
                : []),
            ],
          });
        });
        rows.push(
          new TableRow({
            children: [
              cells[0],
              new TableCell({
                width: { size: 2, type: WidthType.PERCENTAGE },
                borders: NO_BORDERS,
                children: [new Paragraph({ text: '' })],
              }),
              cells[1] ??
                new TableCell({
                  width: { size: 49, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  children: [new Paragraph({ text: '' })],
                }),
            ],
          })
        );
        if (i + 2 < resume.education.items.length) {
          rows.push(
            new TableRow({
              children: [
                new TableCell({ borders: NO_BORDERS, children: [makeSpacer(40)] }),
                new TableCell({ borders: NO_BORDERS, children: [new Paragraph({ text: '' })] }),
                new TableCell({ borders: NO_BORDERS, children: [new Paragraph({ text: '' })] }),
              ],
            })
          );
        }
      }
      blocks.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: NO_BORDERS,
          rows,
        }),
        makeSpacer(140)
      );
      return blocks;
    }

    for (const edu of resume.education.items) {
      const meta = [edu.institution, edu.location, edu.dates]
        .filter(Boolean)
        .join(' · ');
      if (execStyles?.credentialsStyle === 'rows') {
        blocks.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
              right: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
              left: { style: BorderStyle.SINGLE, size: 14, color: secondary },
              insideHorizontal: NO_BORDER,
              insideVertical: NO_BORDER,
            },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    width: { size: 100, type: WidthType.PERCENTAGE },
                    margins: { top: 80, bottom: 80, left: 130, right: 120 },
                    children: [
                      new Paragraph({
                        spacing: { after: 20 },
                        children: [
                          new TextRun({
                            text: edu.degree || edu.institution || 'Education',
                            bold: true,
                            font,
                            size: 19,
                            color: '0F172A',
                          }),
                        ],
                      }),
                      ...(meta
                        ? [
                            new Paragraph({
                              children: [
                                new TextRun({
                                  text: [
                                    meta,
                                    edu.details.length > 0
                                      ? edu.details.join(' · ')
                                      : null,
                                  ]
                                    .filter(Boolean)
                                    .join(' — '),
                                  font,
                                  size: 17,
                                  color: '475569',
                                }),
                              ],
                            }),
                          ]
                        : []),
                    ],
                  }),
                ],
              }),
            ],
          }),
          makeSpacer(60)
        );
      } else {
        blocks.push(
          new Paragraph({
            spacing: { before: 90, after: 20 },
            children: [
              new TextRun({
                text: edu.degree || edu.institution || 'Education',
                bold: true,
                font,
                size: 20,
                color: '0F172A',
              }),
            ],
          })
        );
        if (meta) {
          blocks.push(
            new Paragraph({
              spacing: { after: 30 },
              children: [
                new TextRun({ text: meta, font, size: 18, color: '64748B' }),
              ],
            })
          );
        }
        if (edu.details.length > 0) {
          blocks.push(
            new Paragraph({
              spacing: { after: 40 },
              children: [
                new TextRun({
                  text: edu.details.join(' · '),
                  font,
                  size: 18,
                  color: '334155',
                  italics: true,
                }),
              ],
            })
          );
        }
      }
    }
    blocks.push(makeSpacer(120));
    return blocks;
  }

  // CERTIFICATIONS
  if (key === 'certifications') {
    if (execStyles?.credentialsStyle === 'split-grid') {
      const rows: TableRow[] = [];
      for (let i = 0; i < resume.certifications.items.length; i += 2) {
        const pair = resume.certifications.items.slice(i, i + 2);
        const cells = pair.map((cert) => {
          const credText = cert.credentialId
            ? `ID: ${cert.credentialId.trim().replace(/^id\s*[:#\-]?\s*/i, '')}`
            : '';
          const sub = [cert.issuer, cert.date, credText].filter(Boolean).join(' · ');
          return new TableCell({
            width: { size: 49, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: tintBg },
            margins: { top: 85, bottom: 85, left: 130, right: 120 },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
              right: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
              left: { style: BorderStyle.SINGLE, size: 14, color: secondary },
            },
            children: [
              new Paragraph({
                spacing: { after: sub ? 20 : 0 },
                children: [
                  new TextRun({
                    text: cert.name || 'Certification',
                    bold: true,
                    font,
                    size: 18,
                    color: '0F172A',
                  }),
                ],
              }),
              ...(sub
                ? [
                    new Paragraph({
                      children: [
                        new TextRun({ text: sub, font, size: 17, color: '475569' }),
                      ],
                    }),
                  ]
                : []),
            ],
          });
        });
        rows.push(
          new TableRow({
            children: [
              cells[0],
              new TableCell({
                width: { size: 2, type: WidthType.PERCENTAGE },
                borders: NO_BORDERS,
                children: [new Paragraph({ text: '' })],
              }),
              cells[1] ??
                new TableCell({
                  width: { size: 49, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  children: [new Paragraph({ text: '' })],
                }),
            ],
          })
        );
      }
      blocks.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: NO_BORDERS,
          rows,
        }),
        makeSpacer(120)
      );
      return blocks;
    }

    for (const cert of resume.certifications.items) {
      const line = [cert.name, cert.issuer, cert.date].filter(Boolean).join(' — ');
      const fullLine = cert.credentialId
        ? `${line} (ID: ${cert.credentialId.trim().replace(/^id\s*[:#\-]?\s*/i, '')})`
        : line;
      blocks.push(
        new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 40 },
          children: [
            new TextRun({ text: fullLine, font, size: 19, color: '334155' }),
          ],
        })
      );
    }
    blocks.push(makeSpacer(120));
    return blocks;
  }

  // AWARDS & RECOGNITION
  if (key === 'awards') {
    const awardItems = resume.awards?.items || [];
    if (execStyles?.credentialsStyle === 'split-grid') {
      const rows: TableRow[] = [];
      for (let i = 0; i < awardItems.length; i += 2) {
        const pair = awardItems.slice(i, i + 2);
        const cells = pair.map((award) => {
          const sub = [award.issuer, award.date].filter(Boolean).join(' · ');
          return new TableCell({
            width: { size: 49, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: tintBg },
            margins: { top: 85, bottom: 85, left: 130, right: 120 },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
              right: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
              left: { style: BorderStyle.SINGLE, size: 14, color: secondary },
            },
            children: [
              new Paragraph({
                spacing: { after: sub || award.details ? 20 : 0 },
                children: [
                  new TextRun({
                    text: award.title || 'Award',
                    bold: true,
                    font,
                    size: 18,
                    color: '0F172A',
                  }),
                ],
              }),
              ...(sub
                ? [
                    new Paragraph({
                      spacing: { after: award.details ? 16 : 0 },
                      children: [
                        new TextRun({ text: sub, font, size: 17, color: '475569' }),
                      ],
                    }),
                  ]
                : []),
              ...(award.details
                ? [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: award.details,
                          font,
                          size: 16,
                          color: '475569',
                        }),
                      ],
                    }),
                  ]
                : []),
            ],
          });
        });
        rows.push(
          new TableRow({
            children: [
              cells[0],
              new TableCell({
                width: { size: 2, type: WidthType.PERCENTAGE },
                borders: NO_BORDERS,
                children: [new Paragraph({ text: '' })],
              }),
              cells[1] ??
                new TableCell({
                  width: { size: 49, type: WidthType.PERCENTAGE },
                  borders: NO_BORDERS,
                  children: [new Paragraph({ text: '' })],
                }),
            ],
          })
        );
      }
      blocks.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: NO_BORDERS,
          rows,
        }),
        makeSpacer(120)
      );
      return blocks;
    }

    for (const award of awardItems) {
      const line = [award.title, award.issuer, award.date].filter(Boolean).join(' — ');
      const fullLine = award.details ? `${line} (${award.details})` : line;
      blocks.push(
        new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 40 },
          children: [
            new TextRun({ text: fullLine, font, size: 19, color: '334155' }),
          ],
        })
      );
    }
    blocks.push(makeSpacer(120));
    return blocks;
  }

  // OTHER
  if (key === 'other') {
    for (const group of resume.other.items) {
      blocks.push(
        new Paragraph({
          spacing: { before: 70, after: 30 },
          children: [
            ...(group.title
              ? [
                  new TextRun({
                    text: `${group.title}: `,
                    bold: true,
                    font,
                    size: 19,
                    color: '0F172A',
                  }),
                ]
              : []),
            new TextRun({
              text: group.items.join(' · '),
              font,
              size: 19,
              color: '334155',
            }),
          ],
        })
      );
    }
    blocks.push(makeSpacer(100));
  }

  return blocks;
}

const TRAILING_AFTER_PROJECTS_DOCX = new Set<SectionKey>([
  'education',
  'skills',
  'certifications',
  'awards',
]);

function estimateSingleProjectCardPts(
  proj: ResumeData['projects']['items'][number],
  compact: boolean,
  isGrid: boolean
): number {
  const charsPerLine = isGrid ? 42 : 84;
  const lineH = compact ? 10.5 : 11.8;
  const wrapLines = (text: string, cpl = charsPerLine) =>
    Math.max(1, Math.ceil(text.length / cpl));

  let h = 38; // padding + eyebrow + title header
  h += wrapLines(proj.name || 'Project') * 12;
  if (proj.techStack.length > 0) {
    h += wrapLines(`Stack: ${proj.techStack.join(' · ')}`) * 10.5 + 4;
  }
  for (const r of proj.responsibilities) {
    h += wrapLines(r) * lineH + 2;
  }
  if (proj.outcomes.length > 0) {
    h += 18;
    for (const o of proj.outcomes) {
      h += wrapLines(o, isGrid ? 38 : 76) * lineH + 2;
    }
  }
  return h + 10;
}

function shouldBreakAfterProjectsDocx(
  resume: ResumeData,
  layout: TemplateLayout,
  execStyles: ExecutiveSectionStyles | undefined,
  hidden: Set<SectionKey>,
  useSeparateProjectsPage: boolean
): boolean {
  if (
    useSeparateProjectsPage ||
    hidden.has('projects') ||
    resume.projects.items.length === 0
  ) {
    return false;
  }
  const usablePagePts = layout.pageSize === 'a4' ? 768 : 720;
  const compact = layout.density === 'compact';
  const isGrid = execStyles?.projectsStyle === 'grid';
  const items = resume.projects.items;

  let projTotalPts = 28; // section heading
  if (isGrid) {
    for (let i = 0; i < items.length; i += 2) {
      const a = estimateSingleProjectCardPts(items[i], compact, true);
      const b = items[i + 1]
        ? estimateSingleProjectCardPts(items[i + 1], compact, true)
        : 0;
      projTotalPts += Math.max(a, b) + 10;
    }
  } else {
    for (const proj of items) {
      projTotalPts += estimateSingleProjectCardPts(proj, compact, false) + 8;
    }
  }

  // Check height on the last page if it wraps onto subsequent pages
  const remainderPts =
    projTotalPts <= usablePagePts
      ? projTotalPts
      : projTotalPts % usablePagePts || usablePagePts;
  return remainderPts > usablePagePts * 0.5;
}

export async function exportResumeToDocx(
  resume: ResumeData,
  templateId: TemplateId,
  layout: TemplateLayout
): Promise<void> {
  const palette = resolveAccentGroup(layout.accentColor);
  const accent = cleanHex(palette.value);
  const secondary = cleanHex(palette.isMonochrome ? palette.value : palette.secondary);
  const tintBg = cleanHex(palette.tintBg);
  const softBorder = cleanHex(palette.softBorder);

  const font =
    templateId === 'classic' || templateId === 'executive'
      ? 'Georgia'
      : 'Calibri';
  const compact = layout.density === 'compact';
  const hidden = new Set(layout.hiddenSections);
  const useSeparateProjectsPage = shouldUseSeparateProjectsPage(
    templateId,
    layout
  );

  const contactItems = [
    resume.contact.email,
    resume.contact.phone,
    resume.contact.location,
    resume.contact.linkedin,
    resume.contact.github,
    resume.contact.website,
    ...resume.contact.otherLinks,
  ]
    .map((s) => (s ?? '').trim())
    .filter(Boolean);

  const pageSize =
    layout.pageSize === 'a4'
      ? { width: 11906, height: 16838 }
      : { width: 12240, height: 15840 };

  let children: DocChild[] = [];

  if (templateId === 'modern') {
    const buildColumnContent = (keys: SectionKey[]): DocChild[] => {
      const col: DocChild[] = [];
      for (const k of keys) {
        if (
          hidden.has(k) ||
          (useSeparateProjectsPage && k === 'projects') ||
          !hasContent(resume, k)
        ) {
          continue;
        }
        col.push(...buildSectionBlocks(resume, k, palette, font, compact));
      }
      return col;
    };

    const sidebarChildren: DocChild[] = [
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: resume.contact.fullName || 'Your Name',
            bold: true,
            font,
            size: 32,
            color: '0F172A',
          }),
        ],
      }),
      ...(resume.contact.headline
        ? [
            new Paragraph({
              spacing: { after: 120 },
              children: [
                new TextRun({
                  text: resume.contact.headline,
                  font,
                  size: 18,
                  color: accent,
                }),
              ],
            }),
          ]
        : []),
      ...contactItems.map(
        (line) =>
          new Paragraph({
            spacing: { after: 40 },
            children: [
              new TextRun({ text: line, font, size: 16, color: '475569' }),
            ],
          })
      ),
      ...buildColumnContent(layout.sidebarOrder),
    ];

    const mainChildren = buildColumnContent(layout.mainOrder);

    children = [
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
          ...NO_BORDERS,
          top: { color: accent, size: 18, style: BorderStyle.SINGLE },
          insideVertical: { color: softBorder, size: 6, style: BorderStyle.SINGLE },
        },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 32, type: WidthType.PERCENTAGE },
                shading: { type: ShadingType.CLEAR, color: 'auto', fill: tintBg },
                margins: { top: 200, bottom: 200, left: 200, right: 200 },
                children: sidebarChildren,
              }),
              new TableCell({
                width: { size: 68, type: WidthType.PERCENTAGE },
                margins: { top: 200, bottom: 200, left: 260, right: 200 },
                children:
                  mainChildren.length > 0
                    ? mainChildren
                    : [new Paragraph({ text: '' })],
              }),
            ],
          }),
        ],
      }),
    ];
  } else if (
    templateId === 'executive-visual' ||
    templateId === 'executive-boardroom' ||
    templateId === 'executive-hybrid'
  ) {
    const isBoardroom =
      templateId === 'executive-boardroom' || templateId === 'executive-hybrid';
    const hybridCfg =
      layout.hybridConfig ?? getDefaultHybridConfigForTemplate(templateId);
    const execStyles =
      layout.sectionStyles ?? getDefaultSectionStylesForTemplate(templateId);

    let photoBytes: Uint8Array | null = null;
    if (resume.photoDataUrl) {
      try {
        const b64 = resume.photoDataUrl.split(',')[1];
        if (b64) {
          const bin = atob(b64);
          photoBytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) photoBytes[i] = bin.charCodeAt(i);
        }
      } catch {
        photoBytes = null;
      }
    }

    const headerLeft: Paragraph[] = [
      new Paragraph({
        spacing: { after: 50 },
        children: [
          new TextRun({
            text: resume.contact.fullName || 'Your Name',
            bold: true,
            font,
            size: 38,
            color: '0F172A',
          }),
        ],
      }),
      ...(resume.contact.headline
        ? [
            new Paragraph({
              spacing: { after: 50 },
              indent: { right: 860 },
              children: [
                new TextRun({
                  text: resume.contact.headline,
                  bold: true,
                  font,
                  size: 21,
                  color: accent,
                }),
              ],
            }),
          ]
        : []),
      ...(contactItems.length > 0
        ? [
            new Paragraph({
              children: [
                new TextRun({
                  text: contactItems.join('  ·  '),
                  font,
                  size: 17,
                  color: '475569',
                }),
              ],
            }),
          ]
        : []),
    ];

    const headerRight: Paragraph[] = photoBytes
      ? [
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [
              new ImageRun({
                type: 'jpg',
                data: photoBytes,
                transformation: { width: 92, height: 92 },
              }),
            ],
          }),
        ]
      : [new Paragraph({ text: '' })];

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
          ...NO_BORDERS,
          top: { color: accent, size: 24, style: BorderStyle.SINGLE },
          bottom: { color: softBorder, size: 6, style: BorderStyle.SINGLE },
        },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: photoBytes ? 78 : 100, type: WidthType.PERCENTAGE },
                margins: { top: 200, bottom: 200, left: 160, right: 160 },
                borders: NO_BORDERS,
                children: headerLeft,
              }),
              ...(photoBytes
                ? [
                    new TableCell({
                      width: { size: 22, type: WidthType.PERCENTAGE },
                      margins: { top: 120, bottom: 120, left: 0, right: 120 },
                      borders: NO_BORDERS,
                      children: headerRight,
                    }),
                  ]
                : []),
            ],
          }),
        ],
      })
    );

    const expBreakdown = computeExperienceBreakdown(
      resume.experience.items,
      layout.accentColor
    );

    // At-a-glance KPI strip on Executive Boardroom & Hybrid (omit Certifications when 0)
    if (isBoardroom) {
      const stripItems: Array<{ label: string; value: string }> = [
        {
          label: 'CAREER SPAN',
          value: expBreakdown ? `${expBreakdown.spanYears} yrs` : '—',
        },
        { label: 'ROLES HELD', value: String(resume.experience.items.length) },
        {
          label: 'KEY PROJECTS',
          value:
            resume.keyProjectsDisplay?.trim() ||
            String(resume.projects.items.length),
        },
      ];
      if (resume.certifications.items.length > 0) {
        stripItems.push({
          label: 'CERTIFICATIONS',
          value: String(resume.certifications.items.length),
        });
      }
      if ((resume.awards?.items?.length ?? 0) > 0) {
        stripItems.push({
          label: 'AWARDS',
          value: String(resume.awards.items.length),
        });
      }
      const pctW = Math.floor(100 / stripItems.length);
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: NO_BORDER,
            bottom: { style: BorderStyle.SINGLE, size: 6, color: softBorder },
            left: NO_BORDER,
            right: NO_BORDER,
            insideVertical: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
            insideHorizontal: NO_BORDER,
          },
          rows: [
            new TableRow({
              children: stripItems.map(
                (m) =>
                  new TableCell({
                    width: { size: pctW, type: WidthType.PERCENTAGE },
                    shading: { type: ShadingType.CLEAR, color: 'auto', fill: tintBg },
                    margins: { top: 100, bottom: 100, left: 140, right: 100 },
                    children: [
                      new Paragraph({
                        spacing: { after: 20 },
                        children: [
                          new TextRun({
                            text: m.label,
                            bold: true,
                            font,
                            size: 14,
                            color: secondary,
                          }),
                        ],
                      }),
                      new Paragraph({
                        children: [
                          new TextRun({
                            text: m.value,
                            bold: true,
                            font,
                            size: 24,
                            color: accent,
                          }),
                        ],
                      }),
                    ],
                  })
              ),
            }),
          ],
        })
      );
    }

    const rankedSkills = getRankedSkillYears(resume, 8);
    if (expBreakdown || rankedSkills.length > 0 || resume.projects.items.length > 0) {
      const buildHybridParas = (source: HybridChartSource): Paragraph[] => {
        const isRoleSource =
          source === 'experience-role' || source === 'experience-timeline';
        const data = buildHybridChartData(
          source,
          resume,
          layout.accentColor,
          isRoleSource ? hybridCfg.focusRole : null
        );
        return [
          new Paragraph({
            spacing: { after: 70 },
            children: [
              new TextRun({
                text: data.title.toUpperCase(),
                bold: true,
                font,
                size: 16,
                color: accent,
              }),
            ],
          }),
          ...(data.items.length > 0
            ? data.items.slice(0, 6).map(
                (it) =>
                  new Paragraph({
                    spacing: { after: 40 },
                    children: [
                      new TextRun({
                        text: '■ ',
                        font,
                        size: 16,
                        color: cleanHex(it.color),
                      }),
                      new TextRun({
                        text: `${it.label}: `,
                        bold: true,
                        font,
                        size: 17,
                        color: '0F172A',
                      }),
                      new TextRun({
                        text: it.displayValue,
                        font,
                        size: 17,
                        color: '475569',
                      }),
                      ...(it.sublabel
                        ? [
                            new TextRun({
                              text: ` — ${it.sublabel}`,
                              font,
                              size: 16,
                              color: '64748B',
                            }),
                          ]
                        : []),
                    ],
                  })
              )
            : [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: 'Add details in Step 5.',
                      font,
                      size: 16,
                      color: '94A3B8',
                    }),
                  ],
                }),
              ]),
        ];
      };

      const leftParas: Paragraph[] = buildHybridParas(hybridCfg.leftSource);
      const rightParas: Paragraph[] = buildHybridParas(hybridCfg.rightSource);

      children.push(
        makeSpacer(100),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
            bottom: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
            left: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
            right: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
            insideVertical: { style: BorderStyle.SINGLE, size: 4, color: softBorder },
            insideHorizontal: NO_BORDER,
          },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  shading: { type: ShadingType.CLEAR, color: 'auto', fill: tintBg },
                  margins: { top: 130, bottom: 130, left: 160, right: 160 },
                  children: leftParas,
                }),
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  shading: { type: ShadingType.CLEAR, color: 'auto', fill: tintBg },
                  margins: { top: 130, bottom: 130, left: 160, right: 160 },
                  children: rightParas,
                }),
              ],
            }),
          ],
        })
      );
    }

    const breakAfterProjects = shouldBreakAfterProjectsDocx(
      resume,
      layout,
      execStyles,
      hidden,
      useSeparateProjectsPage
    );
    let passedProjects = false;
    let didBreakAfterProjects = false;

    for (const key of [...layout.mainOrder, ...layout.sidebarOrder]) {
      if (
        hidden.has(key) ||
        (useSeparateProjectsPage && key === 'projects') ||
        !hasContent(resume, key)
      ) {
        continue;
      }
      const needsPageBreak =
        passedProjects &&
        breakAfterProjects &&
        !didBreakAfterProjects &&
        TRAILING_AFTER_PROJECTS_DOCX.has(key);
      if (needsPageBreak) didBreakAfterProjects = true;

      children.push(
        ...buildSectionBlocks(
          resume,
          key,
          palette,
          font,
          compact,
          execStyles,
          expBreakdown?.spanYears ?? null,
          needsPageBreak
        )
      );
      if (key === 'projects') passedProjects = true;
    }
  } else {
    const align =
      templateId === 'classic' || templateId === 'executive'
        ? AlignmentType.CENTER
        : AlignmentType.LEFT;

    children.push(
      new Paragraph({
        alignment: align,
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: resume.contact.fullName || 'Your Name',
            bold: true,
            font,
            size: templateId === 'executive' ? 40 : 34,
            color: '0F172A',
          }),
        ],
      })
    );

    if (resume.contact.headline) {
      children.push(
        new Paragraph({
          alignment: align,
          spacing: { after: 60 },
          indent:
            align === AlignmentType.CENTER
              ? { left: 860, right: 860 }
              : { right: 1720 },
          children: [
            new TextRun({
              text: resume.contact.headline,
              font,
              size: 21,
              color: accent,
            }),
          ],
        })
      );
    }

    if (contactItems.length > 0) {
      children.push(
        new Paragraph({
          alignment: align,
          spacing: { after: 140 },
          border: {
            bottom: { color: accent, size: 8, style: BorderStyle.SINGLE },
          },
          children: [
            new TextRun({
              text: contactItems.join('  ·  '),
              font,
              size: 18,
              color: '475569',
            }),
          ],
        })
      );
    }

    const breakAfterProjects = shouldBreakAfterProjectsDocx(
      resume,
      layout,
      undefined,
      hidden,
      useSeparateProjectsPage
    );
    let passedProjects = false;
    let didBreakAfterProjects = false;

    for (const key of [...layout.mainOrder, ...layout.sidebarOrder]) {
      if (
        hidden.has(key) ||
        (useSeparateProjectsPage && key === 'projects') ||
        !hasContent(resume, key)
      ) {
        continue;
      }
      const needsPageBreak =
        passedProjects &&
        breakAfterProjects &&
        !didBreakAfterProjects &&
        TRAILING_AFTER_PROJECTS_DOCX.has(key);
      if (needsPageBreak) didBreakAfterProjects = true;

      children.push(
        ...buildSectionBlocks(
          resume,
          key,
          palette,
          font,
          compact,
          undefined,
          undefined,
          needsPageBreak
        )
      );
      if (key === 'projects') passedProjects = true;
    }
  }

  if (
    useSeparateProjectsPage &&
    !hidden.has('projects') &&
    resume.projects.items.length > 0
  ) {
    const execStyles =
      templateId === 'executive-visual' ||
      templateId === 'executive-boardroom' ||
      templateId === 'executive-hybrid'
        ? layout.sectionStyles ?? getDefaultSectionStylesForTemplate(templateId)
        : undefined;
    children.push(
      new Paragraph({
        pageBreakBefore: true,
        spacing: { after: 100 },
        border: {
          bottom: { color: accent, size: 12, style: BorderStyle.SINGLE },
        },
        children: [
          new TextRun({
            text: `KEY PROJECTS PORTFOLIO — ${(resume.contact.fullName || 'RESUME').toUpperCase()}`,
            bold: true,
            font,
            size: 26,
            color: accent,
          }),
        ],
      }),
      ...buildSectionBlocks(resume, 'projects', palette, font, compact, execStyles)
    );
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: pageSize,
            margin:
              templateId === 'modern'
                ? { top: 400, bottom: 400, left: 400, right: 400 }
                : { top: 720, bottom: 720, left: 760, right: 760 },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sanitizeFilename(resume.contact.fullName || 'Resume')}_${templateId}.docx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
