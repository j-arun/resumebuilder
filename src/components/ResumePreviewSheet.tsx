import { useState } from 'react';
import { GripVertical } from 'lucide-react';
import {
  SECTION_META,
  type ResumeData,
  type SectionKey,
  type TemplateId,
  type TemplateLayout,
} from '@/src/types/resume';

interface ResumePreviewSheetProps {
  resumeData: ResumeData;
  templateId: TemplateId;
  layout: TemplateLayout;
  interactiveDrag?: boolean;
  onMoveSection?: (
    sourceKey: SectionKey,
    targetZone: 'main' | 'sidebar',
    targetKey?: SectionKey
  ) => void;
}

function getContactItems(resume: ResumeData): string[] {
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

function sectionHasData(resume: ResumeData, key: SectionKey): boolean {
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

export function ResumePreviewSheet({
  resumeData,
  templateId,
  layout,
  interactiveDrag = false,
  onMoveSection,
}: ResumePreviewSheetProps) {
  const [draggingKey, setDraggingKey] = useState<SectionKey | null>(null);
  const [dragOverKey, setDragOverKey] = useState<SectionKey | null>(null);
  const [dragOverZone, setDragOverZone] = useState<'main' | 'sidebar' | null>(null);

  const hidden = new Set(layout.hiddenSections);
  const accent = layout.accentColor || '#1e293b';
  const contactItems = getContactItems(resumeData);

  const isSerif = templateId === 'classic' || templateId === 'executive';
  const isTechnical = templateId === 'technical';
  const isMinimal = templateId === 'minimal';
  const isExecutive = templateId === 'executive';
  const isModern = templateId === 'modern';

  const densityCls =
    layout.density === 'compact'
      ? { gap: 'space-y-3.5', pad: 'p-7', text: 'text-[11px] leading-[1.45]' }
      : layout.density === 'spacious'
        ? { gap: 'space-y-6', pad: 'p-11', text: 'text-[12.5px] leading-[1.6]' }
        : { gap: 'space-y-4.5', pad: 'p-9', text: 'text-[11.5px] leading-[1.52]' };

  const renderSectionBody = (key: SectionKey, inSidebar: boolean) => {
    if (key === 'summary') {
      return (
        <p className={`${densityCls.text} text-slate-700`}>
          {resumeData.summary.text}
        </p>
      );
    }

    if (key === 'skills') {
      return (
        <div className={inSidebar ? 'space-y-2.5' : 'space-y-1.5'}>
          {resumeData.skills.groups.map((group, i) => (
            <div
              key={i}
              className={
                inSidebar
                  ? 'text-[11px] leading-snug'
                  : 'text-[11.5px] leading-snug'
              }
            >
              <span className="font-semibold text-slate-900">
                {group.category}
                {inSidebar ? '' : ': '}
              </span>
              {inSidebar ? (
                <p className="mt-0.5 text-slate-600">{group.items.join(', ')}</p>
              ) : (
                <span
                  className={`${
                    isTechnical ? 'font-mono text-[10.5px]' : ''
                  } text-slate-700`}
                >
                  {group.items.join(' · ')}
                </span>
              )}
            </div>
          ))}
        </div>
      );
    }

    if (key === 'experience') {
      return (
        <div className="space-y-3.5">
          {resumeData.experience.items.map((item, i) => (
            <div key={i}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-[12px] font-semibold text-slate-900">
                  {item.role || 'Role'}
                  {item.company ? ` — ${item.company}` : ''}
                </p>
                {item.dates && (
                  <span
                    className={`text-[10.5px] text-slate-500 tabular-nums shrink-0 ${
                      isTechnical ? 'font-mono' : ''
                    }`}
                  >
                    {item.dates}
                  </span>
                )}
              </div>
              {item.location && (
                <p className="text-[10.5px] italic text-slate-500">
                  {item.location}
                </p>
              )}
              {item.bullets.length > 0 && (
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-700">
                  {item.bullets.map((b, bi) => (
                    <li key={bi} className={densityCls.text}>
                      {b}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      );
    }

    if (key === 'projects') {
      return (
        <div className="space-y-3">
          {resumeData.projects.items.map((proj, i) => (
            <div key={i}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-[12px] font-semibold text-slate-900">
                  {proj.name || 'Project'}
                  {proj.domain && (
                    <span className="ml-1.5 text-[10.5px] font-normal text-slate-500">
                      ({proj.domain})
                    </span>
                  )}
                </p>
                {proj.role && (
                  <span
                    className={`text-[10.5px] text-slate-500 shrink-0 ${
                      isTechnical ? 'font-mono' : ''
                    }`}
                  >
                    {proj.role}
                  </span>
                )}
              </div>
              {proj.techStack.length > 0 && (
                <p
                  className={`mt-0.5 text-[10.5px] ${
                    isTechnical ? 'font-mono' : ''
                  }`}
                  style={{ color: accent }}
                >
                  {proj.techStack.join(' · ')}
                </p>
              )}
              {(proj.responsibilities.length > 0 || proj.outcomes.length > 0) && (
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-700">
                  {proj.responsibilities.map((r, ri) => (
                    <li key={`r-${ri}`} className={densityCls.text}>
                      {r}
                    </li>
                  ))}
                  {proj.outcomes.map((o, oi) => (
                    <li key={`o-${oi}`} className={densityCls.text}>
                      <span className="font-medium text-slate-900">
                        Outcome:{' '}
                      </span>
                      {o}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      );
    }

    if (key === 'education') {
      return (
        <div className="space-y-2.5">
          {resumeData.education.items.map((edu, i) => (
            <div key={i}>
              <p className="text-[11.5px] font-semibold text-slate-900">
                {edu.degree || edu.institution || 'Education'}
              </p>
              <p className="text-[10.5px] text-slate-600">
                {[edu.institution, edu.location, edu.dates]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {edu.details.length > 0 && (
                <p className="text-[10.5px] italic text-slate-500">
                  {edu.details.join(' · ')}
                </p>
              )}
            </div>
          ))}
        </div>
      );
    }

    if (key === 'certifications') {
      return (
        <ul className="space-y-1.5 text-[11px] text-slate-700">
          {resumeData.certifications.items.map((cert, i) => (
            <li key={i}>
              <span className="font-medium text-slate-900">
                {cert.name || 'Certification'}
              </span>
              {(cert.issuer || cert.date) && (
                <span className="text-slate-600">
                  {' '}
                  — {[cert.issuer, cert.date].filter(Boolean).join(', ')}
                </span>
              )}
              {cert.credentialId && (
                <span className="font-mono text-[10px] text-slate-500">
                  {' '}
                  ({cert.credentialId})
                </span>
              )}
            </li>
          ))}
        </ul>
      );
    }

    if (key === 'other') {
      return (
        <div className="space-y-2">
          {resumeData.other.items.map((group, i) => (
            <div key={i} className="text-[11px] text-slate-700">
              {group.title && (
                <span className="font-semibold text-slate-900">
                  {group.title}:{' '}
                </span>
              )}
              <span>{group.items.join(' · ')}</span>
            </div>
          ))}
        </div>
      );
    }

    return null;
  };

  const renderSectionBlock = (
    key: SectionKey,
    zone: 'main' | 'sidebar'
  ) => {
    if (hidden.has(key) || !sectionHasData(resumeData, key)) return null;
    const isBeingDragged = draggingKey === key;
    const isOver = dragOverKey === key;

    return (
      <div
        key={key}
        draggable={interactiveDrag}
        onDragStart={(e) => {
          if (!interactiveDrag) return;
          setDraggingKey(key);
          e.dataTransfer.setData('text/plain', key);
          e.dataTransfer.effectAllowed = 'move';
        }}
        onDragEnd={() => {
          setDraggingKey(null);
          setDragOverKey(null);
          setDragOverZone(null);
        }}
        onDragOver={(e) => {
          if (!interactiveDrag) return;
          e.preventDefault();
          e.stopPropagation();
          if (draggingKey && draggingKey !== key) {
            setDragOverKey(key);
          }
        }}
        onDragLeave={() => {
          if (dragOverKey === key) setDragOverKey(null);
        }}
        onDrop={(e) => {
          if (!interactiveDrag) return;
          e.preventDefault();
          e.stopPropagation();
          const sourceKey =
            (e.dataTransfer.getData('text/plain') as SectionKey) || draggingKey;
          if (sourceKey && sourceKey !== key && onMoveSection) {
            onMoveSection(sourceKey, zone, key);
          }
          setDraggingKey(null);
          setDragOverKey(null);
          setDragOverZone(null);
        }}
        className={`group relative rounded transition-all ${
          interactiveDrag
            ? 'hover:outline hover:outline-1 hover:outline-dashed hover:outline-slate-300 hover:bg-slate-50/40 cursor-grab active:cursor-grabbing -mx-1.5 px-1.5 py-0.5'
            : ''
        } ${isBeingDragged ? 'opacity-45' : ''} ${
          isOver ? 'outline-2 outline-dashed outline-blue-600 bg-blue-50/30' : ''
        }`}
      >
        {interactiveDrag && (
          <span
            title="Drag section to reorder"
            className="no-print absolute -left-4 top-0.5 hidden group-hover:flex h-4 w-4 items-center justify-center text-slate-400"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </span>
        )}
        <h3
          className={`mb-2 text-[11px] font-bold tracking-[0.08em] uppercase ${
            isTechnical ? 'font-mono' : ''
          } ${
            isMinimal
              ? 'text-slate-900'
              : 'border-b pb-1'
          }`}
          style={
            isMinimal
              ? undefined
              : {
                  color: accent,
                  borderColor: isTechnical ? '#cbd5e1' : accent,
                  borderBottomWidth: isExecutive ? '1.5px' : '1px',
                }
          }
        >
          {SECTION_META[key].label}
        </h3>
        {renderSectionBody(key, zone === 'sidebar')}
      </div>
    );
  };

  const pageWidthClass =
    layout.pageSize === 'a4' ? 'max-w-[794px]' : 'max-w-[816px]';

  return (
    <article
      className={`print-only-sheet mx-auto w-full ${pageWidthClass} bg-white text-slate-900 border border-slate-200 resume-paper-shadow ${
        isSerif ? 'font-serif' : 'font-sans'
      } overflow-hidden`}
    >
      {/* Top accent strip for Executive / Modern / Technical */}
      {(isExecutive || isModern || isTechnical) && (
        <div
          className={isExecutive ? 'h-2' : isModern ? 'h-1.5' : 'h-1'}
          style={{ backgroundColor: accent }}
        />
      )}

      {isModern ? (
        <div className="grid min-h-[960px] grid-cols-[248px_1fr]">
          {/* Modern Sidebar */}
          <aside
            onDragOver={(e) => {
              if (!interactiveDrag) return;
              e.preventDefault();
              setDragOverZone('sidebar');
            }}
            onDragLeave={() => setDragOverZone(null)}
            onDrop={(e) => {
              if (!interactiveDrag) return;
              e.preventDefault();
              const sourceKey =
                (e.dataTransfer.getData('text/plain') as SectionKey) ||
                draggingKey;
              if (sourceKey && onMoveSection) {
                onMoveSection(sourceKey, 'sidebar');
              }
              setDraggingKey(null);
              setDragOverZone(null);
            }}
            className={`bg-slate-100/90 p-6 space-y-5 border-r border-slate-200/70 ${
              dragOverZone === 'sidebar' ? 'drag-over-ring' : ''
            }`}
          >
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 leading-tight">
                {resumeData.contact.fullName || 'Your Name'}
              </h1>
              {resumeData.contact.headline && (
                <p className="mt-1 text-xs font-medium" style={{ color: accent }}>
                  {resumeData.contact.headline}
                </p>
              )}
            </div>

            {contactItems.length > 0 && (
              <div>
                <h3
                  className="mb-1.5 border-b pb-1 text-[10px] font-bold tracking-[0.08em] uppercase"
                  style={{ color: accent, borderColor: accent }}
                >
                  Contact
                </h3>
                <ul className="space-y-1 text-[10.5px] text-slate-700 break-words">
                  {contactItems.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-5">
              {layout.sidebarOrder.map((key) =>
                renderSectionBlock(key, 'sidebar')
              )}
            </div>
          </aside>

          {/* Modern Main Column */}
          <main
            onDragOver={(e) => {
              if (!interactiveDrag) return;
              e.preventDefault();
              setDragOverZone('main');
            }}
            onDragLeave={() => setDragOverZone(null)}
            onDrop={(e) => {
              if (!interactiveDrag) return;
              e.preventDefault();
              const sourceKey =
                (e.dataTransfer.getData('text/plain') as SectionKey) ||
                draggingKey;
              if (sourceKey && onMoveSection) {
                onMoveSection(sourceKey, 'main');
              }
              setDraggingKey(null);
              setDragOverZone(null);
            }}
            className={`p-8 ${densityCls.gap} ${
              dragOverZone === 'main' ? 'drag-over-ring' : ''
            }`}
          >
            {layout.mainOrder.map((key) => renderSectionBlock(key, 'main'))}
          </main>
        </div>
      ) : (
        <div className={`min-h-[960px] ${densityCls.pad}`}>
          <header
            className={`pb-4 mb-5 border-b ${
              templateId === 'classic' || isExecutive ? 'text-center' : 'text-left'
            }`}
            style={{
              borderColor: isMinimal ? '#e2e8f0' : accent,
              borderBottomWidth: isExecutive ? '2px' : '1px',
            }}
          >
            <h1
              className={`font-bold tracking-tight text-slate-900 ${
                isExecutive ? 'text-3xl' : 'text-2xl'
              }`}
            >
              {resumeData.contact.fullName || 'Your Name'}
            </h1>
            {resumeData.contact.headline && (
              <p
                className={`mt-1 text-sm ${isTechnical ? 'font-mono text-xs' : ''}`}
                style={{ color: accent }}
              >
                {resumeData.contact.headline}
              </p>
            )}
            {contactItems.length > 0 && (
              <p
                className={`mt-2 text-[11px] text-slate-600 ${
                  isTechnical ? 'font-mono text-[10px]' : ''
                }`}
              >
                {contactItems.join(' · ')}
              </p>
            )}
          </header>

          <div className={densityCls.gap}>
            {[...layout.mainOrder, ...layout.sidebarOrder].map((key) =>
              renderSectionBlock(key, 'main')
            )}
          </div>
        </div>
      )}
    </article>
  );
}
