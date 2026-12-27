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
  shouldUseSeparateProjectsPage,
  type HybridChartSource,
} from '@/src/types/resume';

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
    case 'other':
      return resume.other.items.length > 0;
    default:
      return false;
  }
}

function buildSectionParagraphs(
  resume: ResumeData,
  key: SectionKey,
  accent: string,
  font: string,
  compact: boolean,
  noUnderline = false
): Paragraph[] {
  const paras: Paragraph[] = [];
  const headingText = SECTION_META[key].label.toUpperCase();

  paras.push(
    new Paragraph({
      spacing: { before: compact ? 180 : 240, after: 80 },
      border: noUnderline
        ? undefined
        : {
            bottom: {
              color: accent,
              size: 6,
              style: BorderStyle.SINGLE,
            },
          },
      children: [
        new TextRun({
          text: headingText,
          bold: true,
          font,
          size: 20,
          color: accent,
        }),
      ],
    })
  );

  if (key === 'summary' && resume.summary.text) {
    paras.push(
      new Paragraph({
        spacing: { after: 100 },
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
  }

  if (key === 'skills') {
    for (const group of resume.skills.groups) {
      paras.push(
        new Paragraph({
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
  }

  if (key === 'experience') {
    for (const item of resume.experience.items) {
      const header = [item.role, item.company].filter(Boolean).join(' — ');
      const meta = [item.location, item.dates].filter(Boolean).join(' · ');
      paras.push(
        new Paragraph({
          spacing: { before: 110, after: 20 },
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
        paras.push(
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
  }

  if (key === 'projects') {
    resume.projects.items.forEach((proj, idx) => {
      const cardBorder = {
        left: { style: BorderStyle.SINGLE, size: 18, color: accent, space: 10 },
      };
      const shading = {
        fill: 'F8FAFC',
        type: ShadingType.CLEAR,
        color: 'auto',
      };
      const eyebrow = [
        `PROJECT ${String(idx + 1).padStart(2, '0')}`,
        proj.domain ? `  ·  ${proj.domain.toUpperCase()}` : null,
      ]
        .filter(Boolean)
        .join('');

      paras.push(
        new Paragraph({
          border: cardBorder,
          shading,
          spacing: { before: 120, after: 15 },
          indent: { left: 160, right: 80 },
          children: [
            new TextRun({
              text: eyebrow,
              bold: true,
              font,
              size: 14,
              color: accent,
            }),
          ],
        })
      );

      paras.push(
        new Paragraph({
          border: cardBorder,
          shading,
          spacing: { after: 20 },
          indent: { left: 160, right: 80 },
          children: [
            new TextRun({
              text: proj.name || `Project ${idx + 1}`,
              bold: true,
              font,
              size: 21,
              color: '0F172A',
            }),
            ...(proj.role
              ? [
                  new TextRun({
                    text: `   ·  ${proj.role}`,
                    font,
                    size: 17,
                    color: '64748B',
                  }),
                ]
              : []),
          ],
        })
      );

      if (proj.techStack.length > 0) {
        paras.push(
          new Paragraph({
            border: cardBorder,
            shading,
            spacing: { after: 35 },
            indent: { left: 160, right: 80 },
            children: [
              new TextRun({
                text: `Stack: ${proj.techStack.join(' · ')}`,
                font,
                size: 17,
                color: accent,
                italics: true,
              }),
            ],
          })
        );
      }

      for (const r of proj.responsibilities) {
        paras.push(
          new Paragraph({
            bullet: { level: 0 },
            border: cardBorder,
            shading,
            spacing: { after: 30 },
            indent: { left: 360, hanging: 180, right: 80 },
            children: [
              new TextRun({ text: r, font, size: 18, color: '334155' }),
            ],
          })
        );
      }

      if (proj.outcomes.length > 0) {
        paras.push(
          new Paragraph({
            border: cardBorder,
            shading,
            spacing: { before: 40, after: 15 },
            indent: { left: 160, right: 80 },
            children: [
              new TextRun({
                text: 'KEY OUTCOMES',
                bold: true,
                font,
                size: 14,
                color: accent,
              }),
            ],
          })
        );
        for (const o of proj.outcomes) {
          paras.push(
            new Paragraph({
              bullet: { level: 0 },
              border: cardBorder,
              shading,
              spacing: { after: 30 },
              indent: { left: 360, hanging: 180, right: 80 },
              children: [
                new TextRun({ text: o, font, size: 18, color: '0F172A' }),
              ],
            })
          );
        }
      }
    });
  }

  if (key === 'education') {
    for (const edu of resume.education.items) {
      paras.push(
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
      const meta = [edu.institution, edu.location, edu.dates]
        .filter(Boolean)
        .join(' · ');
      if (meta) {
        paras.push(
          new Paragraph({
            spacing: { after: 30 },
            children: [
              new TextRun({
                text: meta,
                font,
                size: 18,
                color: '64748B',
              }),
            ],
          })
        );
      }
      if (edu.details.length > 0) {
        paras.push(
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

  if (key === 'certifications') {
    for (const cert of resume.certifications.items) {
      const line = [cert.name, cert.issuer, cert.date].filter(Boolean).join(' — ');
      paras.push(
        new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 40 },
          children: [
            new TextRun({
              text: cert.credentialId
                ? `${line} (ID: ${cert.credentialId.trim().replace(/^id\s*[:#\-]?\s*/i, '')})`
                : line,
              font,
              size: 19,
              color: '334155',
            }),
          ],
        })
      );
    }
  }

  if (key === 'other') {
    for (const group of resume.other.items) {
      paras.push(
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
  }

  return paras;
}

export async function exportResumeToDocx(
  resume: ResumeData,
  templateId: TemplateId,
  layout: TemplateLayout
): Promise<void> {
  const accent = cleanHex(layout.accentColor);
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
  ].filter((v): v is string => Boolean(v && v.trim()));

  const pageSize =
    layout.pageSize === 'a4'
      ? { width: 11906, height: 16838 }
      : { width: 12240, height: 15840 };

  let children: Array<Paragraph | Table> = [];

  if (templateId === 'modern') {
    const noBorders = {
      top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    };

    const sideParas: Paragraph[] = [
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: resume.contact.fullName || 'Your Name',
            bold: true,
            font,
            size: 30,
            color: '0F172A',
          }),
        ],
      }),
      ...(resume.contact.headline
        ? [
            new Paragraph({
              spacing: { after: 120 },
              indent: { right: 520 },
              children: [
                new TextRun({
                  text: resume.contact.headline,
                  font,
                  size: 19,
                  color: accent,
                }),
              ],
            }),
          ]
        : []),
      ...contactItems.map(
        (line) =>
          new Paragraph({
            spacing: { after: 35 },
            children: [
              new TextRun({ text: line, font, size: 17, color: '475569' }),
            ],
          })
      ),
    ];

    for (const key of layout.sidebarOrder) {
      if (hidden.has(key) || !hasContent(resume, key)) continue;
      sideParas.push(...buildSectionParagraphs(resume, key, accent, font, true));
    }

    const mainParas: Paragraph[] = [];
    for (const key of layout.mainOrder) {
      if (hidden.has(key) || !hasContent(resume, key)) continue;
      mainParas.push(
        ...buildSectionParagraphs(resume, key, accent, font, compact)
      );
    }

    children = [
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
          ...noBorders,
          insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
          insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 33, type: WidthType.PERCENTAGE },
                shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F5F9' },
                margins: { top: 240, bottom: 240, left: 220, right: 200 },
                borders: noBorders,
                children: sideParas,
              }),
              new TableCell({
                width: { size: 67, type: WidthType.PERCENTAGE },
                margins: { top: 240, bottom: 240, left: 280, right: 180 },
                borders: noBorders,
                children:
                  mainParas.length > 0
                    ? mainParas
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
    const isHybrid = templateId === 'executive-hybrid';
    const isBoardroom = templateId === 'executive-boardroom' || isHybrid;
    const hybridCfg =
      layout.hybridConfig ?? getDefaultHybridConfigForTemplate(templateId);
    const execStyles =
      layout.sectionStyles ?? getDefaultSectionStylesForTemplate(templateId);
    const noBorders = {
      top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    };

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
            color: isBoardroom ? 'FFFFFF' : '0F172A',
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
                  font,
                  size: 21,
                  color: isBoardroom ? 'E2E8F0' : accent,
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
                  color: isBoardroom ? 'CBD5E1' : '475569',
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
          ...noBorders,
          bottom: { color: accent, size: 12, style: BorderStyle.SINGLE },
          insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
          insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: photoBytes ? 78 : 100, type: WidthType.PERCENTAGE },
                shading: isBoardroom
                  ? { type: ShadingType.CLEAR, color: 'auto', fill: accent }
                  : undefined,
                margins: { top: 200, bottom: 200, left: 200, right: 160 },
                borders: noBorders,
                children: headerLeft,
              }),
              ...(photoBytes
                ? [
                    new TableCell({
                      width: { size: 22, type: WidthType.PERCENTAGE },
                      shading: isBoardroom
                        ? { type: ShadingType.CLEAR, color: 'auto', fill: accent }
                        : undefined,
                      margins: { top: 0, bottom: 0, left: 0, right: 0 },
                      borders: noBorders,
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
            spacing: { after: 60 },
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
                    spacing: { after: 30 },
                    children: [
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
        new Paragraph({ text: '', spacing: { before: 100 } }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
            bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
            left: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
            right: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
            insideVertical: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
            insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
          },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F8FAFC' },
                  margins: { top: 120, bottom: 120, left: 160, right: 160 },
                  children: leftParas,
                }),
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F8FAFC' },
                  margins: { top: 120, bottom: 120, left: 160, right: 160 },
                  children: rightParas,
                }),
              ],
            }),
          ],
        })
      );
    }

    const noUnderline = execStyles.headingStyle !== 'underline';
    for (const key of [...layout.mainOrder, ...layout.sidebarOrder]) {
      if (
        hidden.has(key) ||
        (useSeparateProjectsPage && key === 'projects') ||
        !hasContent(resume, key)
      ) {
        continue;
      }
      children.push(
        ...buildSectionParagraphs(resume, key, accent, font, compact, noUnderline)
      );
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
          spacing: { after: 120 },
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

    for (const key of [...layout.mainOrder, ...layout.sidebarOrder]) {
      if (
        hidden.has(key) ||
        (useSeparateProjectsPage && key === 'projects') ||
        !hasContent(resume, key)
      ) {
        continue;
      }
      children.push(
        ...buildSectionParagraphs(resume, key, accent, font, compact)
      );
    }
  }

  if (
    useSeparateProjectsPage &&
    !hidden.has('projects') &&
    resume.projects.items.length > 0
  ) {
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
      ...buildSectionParagraphs(resume, 'projects', accent, font, compact, true)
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
