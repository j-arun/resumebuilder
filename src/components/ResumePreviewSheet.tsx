import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  Briefcase,
  Cpu,
  FileText,
  FolderKanban,
  GraduationCap,
  GripVertical,
  Layers,
  Mail,
  Pencil,
  Phone,
  Trophy,
} from 'lucide-react';
import {
  SECTION_META,
  getDefaultHybridConfigForTemplate,
  getDefaultSectionStylesForTemplate,
  resolveAccentGroup,
  shouldUseSeparateProjectsPage,
  type HybridChartSource,
  type HybridChartType,
  type ResumeData,
  type SectionKey,
  type TemplateId,
  type TemplateLayout,
} from '@/src/types/resume';
import {
  buildHybridChartData,
  computeExperienceBreakdown,
  computeRoleBreakdown,
  getRankedSkillYears,
} from '@/src/lib/analytics';
import {
  CareerTimelineChart,
  GenericBarChart,
  GenericPieChart,
  GenericSolidPieChart,
  ProfilePhotoFrame,
} from '@/src/components/ExecutiveCharts';

const SECTION_ICONS: Record<SectionKey, typeof FileText> = {
  contact: FileText,
  summary: FileText,
  skills: Cpu,
  experience: Briefcase,
  projects: FolderKanban,
  education: GraduationCap,
  certifications: Award,
  awards: Trophy,
  other: Layers,
};

interface ResumePreviewSheetProps {
  resumeData: ResumeData;
  templateId: TemplateId;
  layout: TemplateLayout;
  interactiveDrag?: boolean;
  onRequestPhotoUpload?: () => void;
  onRequestManageProjects?: () => void;
  onMoveSection?: (
    sourceKey: SectionKey,
    targetZone: 'main' | 'sidebar',
    targetKey?: SectionKey
  ) => void;
  onMoveSectionStep?: (key: SectionKey, direction: 'up' | 'down') => void;
  onToggleProjectsPage?: (separate: boolean) => void;
  onReorderProjects?: (fromIndex: number, toIndex: number) => void;
  onUpdateKeyProjectsDisplay?: (value: string | null) => void;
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

function getSecondaryContactItems(resume: ResumeData): string[] {
  const c = resume.contact;
  return [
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
    case 'awards':
      return (resume.awards?.items?.length ?? 0) > 0;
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
  onRequestPhotoUpload,
  onRequestManageProjects,
  onMoveSection,
  onMoveSectionStep,
  onToggleProjectsPage,
  onReorderProjects,
  onUpdateKeyProjectsDisplay,
}: ResumePreviewSheetProps) {
  const [draggingKey, setDraggingKey] = useState<SectionKey | null>(null);
  const [dragOverKey, setDragOverKey] = useState<SectionKey | null>(null);
  const [dragOverZone, setDragOverZone] = useState<'main' | 'sidebar' | null>(null);
  const [draggingProjectIdx, setDraggingProjectIdx] = useState<number | null>(null);
  const [dragOverProjectIdx, setDragOverProjectIdx] = useState<number | null>(null);
  const [editingKeyProjects, setEditingKeyProjects] = useState(false);
  const [keyProjectsDraft, setKeyProjectsDraft] = useState('');

  const keyProjectsCountText =
    resumeData.keyProjectsDisplay?.trim() ||
    String(resumeData.projects.items.length);
  const hasKeyProjectsMetric =
    Boolean(resumeData.keyProjectsDisplay?.trim()) ||
    resumeData.projects.items.length > 0;

  const commitKeyProjectsDraft = () => {
    const trimmed = keyProjectsDraft.trim();
    setEditingKeyProjects(false);
    if (!onUpdateKeyProjectsDisplay) return;
    onUpdateKeyProjectsDisplay(trimmed.length > 0 ? trimmed : null);
  };

  const canReorderProjects =
    interactiveDrag &&
    Boolean(onReorderProjects) &&
    resumeData.projects.items.length > 1;

  const getProjectDragProps = (idx: number) => ({
    draggable: canReorderProjects,
    onDragStart: (e: React.DragEvent<HTMLElement>) => {
      if (!canReorderProjects) return;
      e.stopPropagation();
      setDraggingProjectIdx(idx);
      setDraggingKey(null);
      setDragOverKey(null);
      setDragOverZone(null);
      e.dataTransfer.setData('application/x-project-index', String(idx));
      e.dataTransfer.effectAllowed = 'move';
    },
    onDragOver: (e: React.DragEvent<HTMLElement>) => {
      if (!canReorderProjects) return;
      if (
        draggingProjectIdx === null &&
        !e.dataTransfer.types.includes('application/x-project-index')
      ) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      if (draggingProjectIdx !== idx) {
        setDragOverProjectIdx(idx);
      }
    },
    onDragLeave: (e: React.DragEvent<HTMLElement>) => {
      e.stopPropagation();
      if (dragOverProjectIdx === idx) setDragOverProjectIdx(null);
    },
    onDrop: (e: React.DragEvent<HTMLElement>) => {
      if (!canReorderProjects) return;
      const raw = e.dataTransfer.getData('application/x-project-index');
      const fromIdx = raw !== '' ? Number(raw) : draggingProjectIdx;
      if (fromIdx === null || Number.isNaN(fromIdx)) return;
      e.preventDefault();
      e.stopPropagation();
      if (fromIdx !== idx && onReorderProjects) {
        onReorderProjects(fromIdx, idx);
      }
      setDraggingProjectIdx(null);
      setDragOverProjectIdx(null);
    },
    onDragEnd: (e: React.DragEvent<HTMLElement>) => {
      e.stopPropagation();
      setDraggingProjectIdx(null);
      setDragOverProjectIdx(null);
    },
  });

  const getProjectDragClass = (idx: number) => {
    if (!canReorderProjects) return '';
    const isDragging = draggingProjectIdx === idx;
    const isOver = dragOverProjectIdx === idx && draggingProjectIdx !== idx;
    return `cursor-grab active:cursor-grabbing transition-all ${
      isDragging ? 'opacity-45 scale-[0.99]' : ''
    } ${isOver ? 'ring-2 ring-blue-500 ring-offset-1' : ''}`;
  };

  const renderProjectMoveControls = (idx: number, total: number) => {
    if (!canReorderProjects || !onReorderProjects) return null;
    return (
      <div
        className="no-print inline-flex items-center gap-0.5 rounded border border-slate-200 bg-white/95 px-1 py-0.5 shadow-sm opacity-80 group-hover/proj:opacity-100 transition-opacity shrink-0"
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <span
          title="Drag to reorder project"
          className="inline-flex h-4 w-4 items-center justify-center text-slate-400 cursor-grab active:cursor-grabbing"
        >
          <GripVertical className="h-3 w-3" />
        </span>
        <button
          type="button"
          disabled={idx === 0}
          onClick={(e) => {
            e.stopPropagation();
            if (idx > 0) onReorderProjects(idx, idx - 1);
          }}
          title="Move project up"
          aria-label={`Move project ${idx + 1} up`}
          className="inline-flex h-4 w-4 items-center justify-center rounded text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <ArrowUp className="h-3 w-3" />
        </button>
        <button
          type="button"
          disabled={idx === total - 1}
          onClick={(e) => {
            e.stopPropagation();
            if (idx < total - 1) onReorderProjects(idx, idx + 1);
          }}
          title="Move project down"
          aria-label={`Move project ${idx + 1} down`}
          className="inline-flex h-4 w-4 items-center justify-center rounded text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <ArrowDown className="h-3 w-3" />
        </button>
      </div>
    );
  };

  const hidden = new Set(layout.hiddenSections);
  const accentGroup = resolveAccentGroup(layout.accentColor);
  const accent = accentGroup.value;
  const secondaryAccent = accentGroup.secondary;
  const contactItems = getContactItems(resumeData);
  const emailText = resumeData.contact.email?.trim() || '';
  const phoneText = resumeData.contact.phone?.trim() || '';
  const secondaryContactItems = getSecondaryContactItems(resumeData);

  const renderHighlightedContacts = (
    variant: 'dark' | 'light',
    align: 'left' | 'center' = 'left',
    mono = false
  ) => {
    const hasPrimary = Boolean(emailText || phoneText);
    const hasSecondary = secondaryContactItems.length > 0;
    if (!hasPrimary && !hasSecondary) return null;

    const justify = align === 'center' ? 'justify-center' : 'justify-start';
    const fontCls = mono ? 'font-mono text-[10px]' : 'text-[10.5px]';

    return (
      <div className={`mt-2.5 flex flex-col gap-1.5 ${align === 'center' ? 'items-center' : 'items-start'}`}>
        {hasPrimary && (
          <div className={`flex flex-wrap items-center gap-2 ${justify}`}>
            {emailText && (
              <span
                className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 font-semibold tracking-tight ${fontCls} ${
                  variant === 'dark'
                    ? 'border border-white/30 bg-white/15 text-white'
                    : 'border text-slate-900'
                }`}
                style={
                  variant === 'light'
                    ? {
                        backgroundColor: accentGroup.tintBg,
                        borderColor: accentGroup.softBorder,
                      }
                    : undefined
                }
              >
                <Mail
                  className="h-3 w-3 shrink-0"
                  style={
                    variant === 'light'
                      ? { color: accentGroup.isMonochrome ? accent : secondaryAccent }
                      : undefined
                  }
                />
                <span>{emailText}</span>
              </span>
            )}
            {phoneText && (
              <span
                className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 font-semibold tabular-nums tracking-tight ${fontCls} ${
                  variant === 'dark'
                    ? 'border border-white/30 bg-white/15 text-white'
                    : 'border text-slate-900'
                }`}
                style={
                  variant === 'light'
                    ? {
                        backgroundColor: accentGroup.tintBg,
                        borderColor: accentGroup.softBorder,
                      }
                    : undefined
                }
              >
                <Phone
                  className="h-3 w-3 shrink-0"
                  style={
                    variant === 'light'
                      ? { color: accentGroup.isMonochrome ? accent : secondaryAccent }
                      : undefined
                  }
                />
                <span>{phoneText}</span>
              </span>
            )}
          </div>
        )}
        {hasSecondary && (
          <p
            className={`leading-relaxed tabular-nums ${
              mono ? 'font-mono text-[9.5px]' : 'text-[10.5px]'
            } ${variant === 'dark' ? 'text-white/75' : 'text-slate-600'}`}
          >
            {secondaryContactItems.join('  ·  ')}
          </p>
        )}
      </div>
    );
  };

  const isSerif = templateId === 'classic' || templateId === 'executive';
  const isTechnical = templateId === 'technical';
  const isMinimal = templateId === 'minimal';
  const isExecutive = templateId === 'executive';
  const isModern = templateId === 'modern';
  const isExecVisual = templateId === 'executive-visual';
  const isExecBoardroom = templateId === 'executive-boardroom';
  const isExecHybrid = templateId === 'executive-hybrid';
  const isAnyExecVisual = isExecVisual || isExecBoardroom || isExecHybrid;

  const chartCfg =
    layout.hybridConfig ?? getDefaultHybridConfigForTemplate(templateId);
  const styles =
    layout.sectionStyles ?? getDefaultSectionStylesForTemplate(templateId);
  const useSeparateProjectsPage = shouldUseSeparateProjectsPage(
    templateId,
    layout
  );

  const sheetRef = useRef<HTMLElement | null>(null);
  const [breakBeforeKey, setBreakBeforeKey] = useState<SectionKey | null>(null);

  useEffect(() => {
    if (isModern || useSeparateProjectsPage) {
      setBreakBeforeKey(null);
      return;
    }
    const sheet = sheetRef.current;
    if (!sheet) return;

    const TRAILING_KEYS = new Set<SectionKey>([
      'education',
      'skills',
      'certifications',
      'awards',
    ]);
    const usablePagePx = layout.pageSize === 'a4' ? 1024 : 960;

    const measure = () => {
      const ordered = [...layout.mainOrder, ...layout.sidebarOrder].filter(
        (k) => k !== 'other' && !hidden.has(k) && sectionHasData(resumeData, k)
      );
      const projIdx = ordered.indexOf('projects');
      if (projIdx < 0) {
        setBreakBeforeKey(null);
        return;
      }
      const nextTrailing = ordered
        .slice(projIdx + 1)
        .find((k) => TRAILING_KEYS.has(k));
      if (!nextTrailing) {
        setBreakBeforeKey(null);
        return;
      }

      const projEl = sheet.querySelector<HTMLElement>(
        '[data-section-key="projects"]'
      );
      if (!projEl) {
        setBreakBeforeKey(null);
        return;
      }

      const sheetRect = sheet.getBoundingClientRect();
      const scale = sheet.offsetWidth > 0 ? sheetRect.width / sheet.offsetWidth : 1;
      const projRect = projEl.getBoundingClientRect();
      const projTop = Math.max(0, (projRect.top - sheetRect.top) / scale);
      const projH = projRect.height / scale;

      const startPage = Math.floor(projTop / usablePagePx);
      const endPage = Math.floor((projTop + projH) / usablePagePx);
      const projHeightOnLastPage =
        endPage === startPage
          ? projH
          : projTop + projH - endPage * usablePagePx;

      setBreakBeforeKey(
        projHeightOnLastPage > usablePagePx * 0.5 ? nextTrailing : null
      );
    };

    const raf = requestAnimationFrame(measure);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure);
      observer.observe(sheet);
    }
    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
    };
  }, [
    isModern,
    useSeparateProjectsPage,
    layout.pageSize,
    layout.density,
    layout.mainOrder,
    layout.sidebarOrder,
    layout.hiddenSections,
    layout.sectionStyles,
    templateId,
    resumeData.projects,
    resumeData.education,
    resumeData.skills,
    resumeData.certifications,
    resumeData.awards,
  ]);

  const expBreakdown = isAnyExecVisual
    ? computeExperienceBreakdown(resumeData.experience.items, accent)
    : null;
  const roleBreakdown = isAnyExecVisual
    ? computeRoleBreakdown(
        resumeData.experience.items,
        accent,
        resumeData.roleGroups
      )
    : null;
  const focusRole = chartCfg.focusRole ?? null;
  const rankedSkillYears = isAnyExecVisual
    ? getRankedSkillYears(resumeData, 8)
    : [];
  const leftChartData = isAnyExecVisual
    ? buildHybridChartData(chartCfg.leftSource, resumeData, accent, focusRole)
    : null;
  const rightChartData = isAnyExecVisual
    ? buildHybridChartData(chartCfg.rightSource, resumeData, accent)
    : null;

  const skillMetaMap = new Map(
    rankedSkillYears.map((s) => [s.name.toLowerCase(), s])
  );
  const maxSkillYears = Math.max(1, ...rankedSkillYears.map((s) => s.years));

  const densityCls =
    layout.density === 'compact'
      ? { gap: 'space-y-3.5', pad: 'p-6', padX: 'px-6', padL: 'pl-6', padB: 'pb-6', text: 'text-[11px] leading-[1.45]' }
      : layout.density === 'spacious'
        ? { gap: 'space-y-6', pad: 'p-9', padX: 'px-9', padL: 'pl-9', padB: 'pb-9', text: 'text-[12.5px] leading-[1.6]' }
        : { gap: 'space-y-4.5', pad: 'p-7', padX: 'px-7', padL: 'pl-7', padB: 'pb-7', text: 'text-[11.5px] leading-[1.52]' };

  const renderExecChart = (
    source: HybridChartSource,
    chartType: HybridChartType,
    data: NonNullable<typeof leftChartData>,
    emptyText: string,
    activeFocusRole?: string | null
  ) => {
    const isRoleSource =
      source === 'experience-role' || source === 'experience-timeline';
    const focusLabel = isRoleSource ? activeFocusRole : null;

    if (chartType === 'timeline' && isRoleSource && roleBreakdown) {
      return (
        <CareerTimelineChart
          roleBreakdown={roleBreakdown}
          mode="role"
          focusRole={activeFocusRole}
        />
      );
    }
    if (chartType === 'timeline' && expBreakdown && source === 'experience-company') {
      return <CareerTimelineChart breakdown={expBreakdown} mode="company" />;
    }
    if (chartType === 'pie') {
      return (
        <GenericSolidPieChart
          items={data.items}
          emptyText={emptyText}
          focusLabel={focusLabel}
        />
      );
    }
    if (chartType === 'donut') {
      return (
        <GenericPieChart
          items={data.items}
          totalLabel={data.totalLabel}
          totalValue={data.totalValue}
          emptyText={emptyText}
          focusLabel={focusLabel}
        />
      );
    }
    return (
      <GenericBarChart
        items={data.items}
        emptyText={emptyText}
        focusLabel={focusLabel}
      />
    );
  };

  const renderSectionBody = (key: SectionKey, inSidebar: boolean) => {
    if (key === 'summary') {
      if (isAnyExecVisual && styles.summaryStyle === 'card') {
        return (
          <div
            className="rounded-md border p-4"
            style={{
              backgroundColor: accentGroup.tintBg,
              borderColor: accentGroup.softBorder,
              borderLeftWidth: '3px',
              borderLeftColor: accentGroup.isMonochrome ? accent : secondaryAccent,
            }}
          >
            <p className={`${densityCls.text} text-slate-700`}>
              {resumeData.summary.text}
            </p>
            {(expBreakdown ||
              resumeData.experience.items.length > 0 ||
              hasKeyProjectsMetric ||
              resumeData.certifications.items.length > 0 ||
              (resumeData.awards?.items?.length ?? 0) > 0 ||
              resumeData.skills.groups.length > 0) && (
              <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 border-t border-slate-200/90 pt-2.5 text-[10.5px] text-slate-600 tabular-nums">
                {expBreakdown && (
                  <span>
                    <strong className="font-semibold text-slate-900">
                      {expBreakdown.spanYears} yrs
                    </strong>{' '}
                    experience
                  </span>
                )}
                {resumeData.experience.items.length > 0 && (
                  <span>
                    <strong className="font-semibold text-slate-900">
                      {resumeData.experience.items.length}
                    </strong>{' '}
                    roles
                  </span>
                )}
                {hasKeyProjectsMetric && (
                  <span className="inline-flex items-center gap-1">
                    {editingKeyProjects && onUpdateKeyProjectsDisplay ? (
                      <input
                        type="text"
                        autoFocus
                        value={keyProjectsDraft}
                        onChange={(e) => setKeyProjectsDraft(e.target.value)}
                        onBlur={commitKeyProjectsDraft}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitKeyProjectsDraft();
                          if (e.key === 'Escape') setEditingKeyProjects(false);
                        }}
                        placeholder={String(resumeData.projects.items.length)}
                        className="w-12 rounded border border-slate-300 bg-white px-1 py-0 text-[10.5px] font-semibold text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                      />
                    ) : onUpdateKeyProjectsDisplay ? (
                      <button
                        type="button"
                        onClick={() => {
                          setKeyProjectsDraft(
                            resumeData.keyProjectsDisplay?.trim() ||
                              String(resumeData.projects.items.length)
                          );
                          setEditingKeyProjects(true);
                        }}
                        title="Click to edit Key Projects count manually (clear to auto-count)"
                        className="group/kp inline-flex items-center gap-0.5 rounded px-0.5 hover:bg-slate-200/60"
                      >
                        <strong className="font-semibold text-slate-900">
                          {keyProjectsCountText}
                        </strong>
                        <Pencil className="no-print h-2.5 w-2.5 text-slate-400 opacity-0 group-hover/kp:opacity-100 transition-opacity" />
                      </button>
                    ) : (
                      <strong className="font-semibold text-slate-900">
                        {keyProjectsCountText}
                      </strong>
                    )}{' '}
                    {keyProjectsCountText === '1'
                      ? 'key project'
                      : 'key projects'}
                  </span>
                )}
                {resumeData.certifications.items.length > 0 && (
                  <span>
                    <strong className="font-semibold text-slate-900">
                      {resumeData.certifications.items.length}
                    </strong>{' '}
                    {resumeData.certifications.items.length === 1
                      ? 'certification'
                      : 'certifications'}
                  </span>
                )}
                {(resumeData.awards?.items?.length ?? 0) > 0 && (
                  <span>
                    <strong className="font-semibold text-slate-900">
                      {resumeData.awards.items.length}
                    </strong>{' '}
                    {resumeData.awards.items.length === 1 ? 'award' : 'awards'}
                  </span>
                )}
                {resumeData.skills.groups.length > 0 && (
                  <span>
                    <strong className="font-semibold text-slate-900">
                      {resumeData.skills.groups.length}
                    </strong>{' '}
                    skill domains
                  </span>
                )}
              </div>
            )}
          </div>
        );
      }

      if (isAnyExecVisual && styles.summaryStyle === 'split') {
        const highlights = resumeData.skills.groups
          .slice(0, 3)
          .map((g) => g.category);
        return (
          <div className="grid gap-4 sm:grid-cols-[1.65fr_1fr] items-start">
            <p className={`${densityCls.text} text-slate-700`}>
              {resumeData.summary.text}
            </p>
            {highlights.length > 0 && (
              <div className="border-t border-slate-200 pt-2.5 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4 space-y-1.5">
                <p
                  className="text-[9.5px] font-semibold uppercase tracking-wider"
                  style={{ color: accent }}
                >
                  Core Focus
                </p>
                <ul className="space-y-1 text-[10.5px] text-slate-700">
                  {highlights.map((h, i) => (
                    <li key={i} className="flex items-center gap-1.5">
                      <span
                        className="h-1.5 w-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: accent }}
                      />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        );
      }

      return (
        <p className={`${densityCls.text} text-slate-700`}>
          {resumeData.summary.text}
        </p>
      );
    }

    if (key === 'skills') {
      if (isAnyExecVisual && styles.skillsStyle === 'tiles') {
        return (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {resumeData.skills.groups.map((group, i) => (
              <div
                key={i}
                className="rounded-md border px-3 py-2.5"
                style={{
                  backgroundColor: accentGroup.tintBg,
                  borderColor: accentGroup.softBorder,
                  borderLeftWidth: '2.5px',
                  borderLeftColor: accentGroup.isMonochrome ? accent : secondaryAccent,
                }}
              >
                <p
                  className="text-[10.5px] font-semibold uppercase tracking-wide"
                  style={{ color: accent }}
                >
                  {group.category}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-700">
                  {group.items.join(' · ')}
                </p>
              </div>
            ))}
          </div>
        );
      }

      if (isAnyExecVisual && styles.skillsStyle === 'bars') {
        return (
          <div className="space-y-2.5">
            {resumeData.skills.groups.map((group, i) => {
              const tracked = group.items
                .map((name) => skillMetaMap.get(name.toLowerCase()) ?? null)
                .filter((x): x is NonNullable<typeof x> => Boolean(x));

              return (
                <div key={i} className="space-y-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 text-[11.5px] leading-snug">
                    <span className="font-semibold text-slate-900">
                      {group.category}:
                    </span>
                    <span className="text-slate-700">
                      {group.items.join(' · ')}
                    </span>
                  </div>
                  {tracked.length > 0 && (
                    <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2 pt-0.5">
                      {tracked.slice(0, 4).map((t) => {
                        const widthPct =
                          typeof t.pct === 'number' && t.pct > 0
                            ? Math.min(100, Math.max(8, t.pct))
                            : Math.min(
                                100,
                                Math.max(10, Math.round((t.years / maxSkillYears) * 100))
                              );
                        return (
                          <div
                            key={t.name}
                            className="grid grid-cols-[84px_1fr_52px] items-center gap-2 text-[10px]"
                          >
                            <span className="truncate text-slate-700">
                              {t.name}
                            </span>
                            <div className="h-1.5 overflow-hidden rounded-sm bg-slate-100">
                              <div
                                className="h-full rounded-sm"
                                style={{
                                  width: `${widthPct}%`,
                                  backgroundColor: accent,
                                }}
                              />
                            </div>
                            <span className="text-right text-slate-500 tabular-nums">
                              {t.pct ? `${t.pct}%` : `${t.years}y`}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      }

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
      if (isAnyExecVisual && styles.experienceStyle === 'timeline') {
        return (
          <div className="relative space-y-4 pl-5">
            <span
              className="pointer-events-none absolute left-[6px] top-1.5 bottom-1.5 w-px bg-slate-200"
              aria-hidden="true"
            />
            {resumeData.experience.items.map((item, i) => (
              <div key={i} className="relative">
                <span
                  className="absolute -left-[18px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white ring-1 ring-slate-300"
                  style={{
                    backgroundColor: i === 0 ? accent : '#94a3b8',
                  }}
                />
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-[12px] font-semibold text-slate-900">
                    {item.role || 'Role'}
                    {item.company ? ` — ${item.company}` : ''}
                  </p>
                  {item.dates && (
                    <span className="text-[10.5px] font-medium text-slate-500 tabular-nums shrink-0">
                      {item.dates}
                    </span>
                  )}
                </div>
                {item.location && (
                  <p className="text-[10.5px] text-slate-500">{item.location}</p>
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

      if (isAnyExecVisual && styles.experienceStyle === 'cards') {
        return (
          <div className="space-y-3">
            {resumeData.experience.items.map((item, i) => (
              <div
                key={i}
                className="rounded-md border border-slate-200 bg-white p-3.5"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-2">
                  <div className="min-w-0">
                    <p className="text-[12px] font-semibold text-slate-900">
                      {item.role || 'Role'}
                      {item.company ? (
                        <span className="font-medium text-slate-600">
                          {' '}
                          · {item.company}
                        </span>
                      ) : null}
                    </p>
                    {item.location && (
                      <p className="text-[10.5px] text-slate-500">
                        {item.location}
                      </p>
                    )}
                  </div>
                  {item.dates && (
                    <span
                      className="text-[10.5px] font-medium tabular-nums shrink-0"
                      style={{ color: accent }}
                    >
                      {item.dates}
                    </span>
                  )}
                </div>
                {item.bullets.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-700">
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
                <p
                  className={`text-[10.5px] text-slate-500 ${
                    isAnyExecVisual ? '' : 'italic'
                  }`}
                >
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
      if (isAnyExecVisual && styles.projectsStyle === 'grid') {
        return (
          <div className="grid gap-3 sm:grid-cols-2">
            {resumeData.projects.items.map((proj, i) => (
              <div
                key={i}
                {...getProjectDragProps(i)}
                className={`group/proj flex flex-col rounded-md border border-t-[3px] p-3.5 break-inside-avoid ${getProjectDragClass(i)}`}
                style={{
                  backgroundColor: accentGroup.tintBg,
                  borderColor: accentGroup.softBorder,
                  borderTopColor: accent,
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-[0.12em] shrink-0"
                    style={{ color: accent }}
                  >
                    {styles.showIcons && (
                      <FolderKanban
                        className="h-3 w-3 shrink-0"
                        style={{
                          color: accentGroup.isMonochrome ? accent : secondaryAccent,
                        }}
                      />
                    )}
                    Project {String(i + 1).padStart(2, '0')}
                  </span>
                  <div className="flex items-center gap-1.5 min-w-0 justify-end">
                    {proj.domain && (
                      <span
                        className="rounded border bg-white px-1.5 py-0.5 text-right text-[8.5px] font-semibold uppercase tracking-wide leading-tight break-words"
                        style={{
                          color: accentGroup.isMonochrome ? accent : secondaryAccent,
                          borderColor: accentGroup.softBorder,
                        }}
                      >
                        {proj.domain}
                      </span>
                    )}
                    {renderProjectMoveControls(i, resumeData.projects.items.length)}
                  </div>
                </div>
                <p className="mt-1.5 text-[11.5px] font-bold leading-snug text-slate-900 break-words">
                  {proj.name || `Project ${i + 1}`}
                </p>
                {(proj.role || proj.dates) && (
                  <p className="mt-0.5 text-[10px] font-medium leading-snug text-slate-600 break-words">
                    {[proj.role, proj.dates].filter(Boolean).join(' · ')}
                  </p>
                )}
                {proj.techStack.length > 0 && (
                  <p
                    className="mt-1.5 text-[9.5px] font-medium leading-snug break-words"
                    style={{ color: accent }}
                  >
                    {proj.techStack.join(' · ')}
                  </p>
                )}
                {proj.responsibilities.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-[10.5px] leading-snug text-slate-700 break-words">
                    {proj.responsibilities.map((r, ri) => (
                      <li key={`r-${ri}`}>{r}</li>
                    ))}
                  </ul>
                )}
                {proj.outcomes.length > 0 && (
                  <div
                    className="mt-2 rounded-r border-l-2 bg-white/90 py-1.5 pl-2.5 pr-2"
                    style={{ borderColor: accent }}
                  >
                    <p
                      className="text-[8.5px] font-semibold uppercase tracking-wider"
                      style={{ color: accent }}
                    >
                      Key Outcomes
                    </p>
                    <ul className="mt-0.5 list-disc space-y-0.5 pl-3.5 text-[10px] leading-snug text-slate-800 break-words">
                      {proj.outcomes.map((o, oi) => (
                        <li key={`o-${oi}`}>{o}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))}
          </div>
        );
      }

      if (isAnyExecVisual && styles.projectsStyle === 'case-study') {
        return (
          <div className="space-y-3">
            {resumeData.projects.items.map((proj, i) => (
              <div
                key={i}
                {...getProjectDragProps(i)}
                className={`group/proj rounded-md border border-l-[3px] bg-white overflow-hidden break-inside-avoid ${getProjectDragClass(i)}`}
                style={{
                  borderColor: accentGroup.softBorder,
                  borderLeftColor: accentGroup.isMonochrome ? accent : secondaryAccent,
                }}
              >
                <div
                  className="flex items-start justify-between gap-3 border-b px-3.5 py-2.5"
                  style={{
                    backgroundColor: accentGroup.tintBg,
                    borderColor: accentGroup.softBorder,
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span
                        className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-[0.12em]"
                        style={{ color: accent }}
                      >
                        {styles.showIcons && (
                          <FolderKanban
                            className="h-3 w-3 shrink-0"
                            style={{ color: accent }}
                          />
                        )}
                        Project {String(i + 1).padStart(2, '0')}
                      </span>
                      {proj.domain && (
                        <span
                          className="rounded border px-1.5 py-0.5 text-[8.5px] font-semibold uppercase tracking-wide leading-tight break-words"
                          style={{
                            color: accent,
                            borderColor: `${accent}35`,
                            backgroundColor: `${accent}0d`,
                          }}
                        >
                          {proj.domain}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11.5px] font-bold leading-snug text-slate-900 break-words">
                      {proj.name || `Project ${i + 1}`}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1 max-w-[42%] shrink-0">
                    {renderProjectMoveControls(i, resumeData.projects.items.length)}
                    {(proj.role || proj.dates) && (
                      <span className="text-right text-[10px] font-medium leading-snug text-slate-600 break-words">
                        {[proj.role, proj.dates].filter(Boolean).join(' · ')}
                      </span>
                    )}
                  </div>
                </div>
                <div
                  className={`grid gap-3 p-3.5 ${
                    proj.outcomes.length > 0 ? 'sm:grid-cols-[1.45fr_1fr]' : ''
                  }`}
                >
                  <div className="min-w-0 space-y-1.5">
                    {proj.techStack.length > 0 && (
                      <p
                        className="text-[10px] font-medium leading-snug break-words"
                        style={{ color: accent }}
                      >
                        {proj.techStack.join(' · ')}
                      </p>
                    )}
                    {proj.responsibilities.length > 0 && (
                      <ul className="list-disc space-y-1 pl-4 text-[11px] leading-snug text-slate-700 break-words">
                        {proj.responsibilities.map((r, ri) => (
                          <li key={ri}>{r}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  {proj.outcomes.length > 0 && (
                    <div
                      className="min-w-0 rounded-r border border-slate-100 border-l-2 bg-slate-50 p-2.5 space-y-1"
                      style={{ borderLeftColor: accent }}
                    >
                      <p
                        className="text-[9.5px] font-semibold uppercase tracking-wider"
                        style={{ color: accent }}
                      >
                        Key Outcomes
                      </p>
                      <ul className="list-disc space-y-1 pl-4 text-[10.5px] leading-snug text-slate-800 break-words">
                        {proj.outcomes.map((o, oi) => (
                          <li key={oi}>{o}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        );
      }

      return (
        <div className="space-y-3">
          {resumeData.projects.items.map((proj, i) => (
            <div
              key={i}
              {...getProjectDragProps(i)}
              className={`group/proj rounded-md border border-slate-200/90 border-l-[3px] bg-slate-50/55 px-3.5 py-2.5 break-inside-avoid ${getProjectDragClass(i)}`}
              style={{ borderLeftColor: accent }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span
                      className={`text-[9px] font-bold uppercase tracking-[0.12em] ${
                        isTechnical ? 'font-mono' : ''
                      }`}
                      style={{ color: accent }}
                    >
                      Project {String(i + 1).padStart(2, '0')}
                    </span>
                    {proj.domain && (
                      <span
                        className="rounded border px-1.5 py-0.5 text-[8.5px] font-semibold uppercase tracking-wide leading-tight break-words"
                        style={{
                          color: accent,
                          borderColor: `${accent}35`,
                          backgroundColor: `${accent}0d`,
                        }}
                      >
                        {proj.domain}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[12px] font-bold leading-snug text-slate-900 break-words">
                    {proj.name || `Project ${i + 1}`}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1 max-w-[42%] shrink-0">
                  {renderProjectMoveControls(i, resumeData.projects.items.length)}
                  {(proj.role || proj.dates) && (
                    <span
                      className={`text-right text-[10.5px] font-medium leading-snug text-slate-600 break-words ${
                        isTechnical ? 'font-mono' : ''
                      }`}
                    >
                      {[proj.role, proj.dates].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </div>
              </div>
              {proj.techStack.length > 0 && (
                <p
                  className={`mt-1 text-[10px] font-medium leading-snug break-words ${
                    isTechnical ? 'font-mono' : ''
                  }`}
                  style={{ color: accent }}
                >
                  Stack: {proj.techStack.join(' · ')}
                </p>
              )}
              {proj.responsibilities.length > 0 && (
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-700 break-words">
                  {proj.responsibilities.map((r, ri) => (
                    <li key={`r-${ri}`} className={densityCls.text}>
                      {r}
                    </li>
                  ))}
                </ul>
              )}
              {proj.outcomes.length > 0 && (
                <div
                  className="mt-2 rounded-r border-l-2 bg-white/85 py-1.5 pl-2.5 pr-2"
                  style={{ borderColor: accent }}
                >
                  <p
                    className="text-[9px] font-semibold uppercase tracking-wider"
                    style={{ color: accent }}
                  >
                    Key Outcomes
                  </p>
                  <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-slate-800 break-words">
                    {proj.outcomes.map((o, oi) => (
                      <li key={`o-${oi}`} className={densityCls.text}>
                        {o}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ))}
        </div>
      );
    }

    if (key === 'education') {
      if (isAnyExecVisual && styles.credentialsStyle === 'split-grid') {
        return (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {resumeData.education.items.map((edu, i) => (
              <div
                key={i}
                className="flex items-start gap-2.5 rounded-md border p-3"
                style={{
                  backgroundColor: accentGroup.tintBg,
                  borderColor: accentGroup.softBorder,
                  borderLeftWidth: '2.5px',
                  borderLeftColor: accentGroup.isMonochrome ? accent : secondaryAccent,
                }}
              >
                {styles.showIcons && (
                  <GraduationCap
                    className="mt-0.5 h-4 w-4 shrink-0"
                    style={{
                      color: accentGroup.isMonochrome ? accent : secondaryAccent,
                    }}
                  />
                )}
                <div className="min-w-0">
                  <p className="text-[11.5px] font-semibold text-slate-900">
                    {edu.degree || edu.institution || 'Education'}
                  </p>
                  <p className="mt-0.5 text-[10.5px] text-slate-600 tabular-nums">
                    {[edu.institution, edu.location, edu.dates]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {edu.details.length > 0 && (
                    <p className="mt-0.5 text-[10.5px] text-slate-500">
                      {edu.details.join(' · ')}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        );
      }

      if (isAnyExecVisual && styles.credentialsStyle === 'rows') {
        return (
          <div className="space-y-2">
            {resumeData.education.items.map((edu, i) => (
              <div
                key={i}
                className="flex items-start justify-between gap-3 rounded-md border border-slate-200 px-3 py-2"
              >
                <div className="flex items-start gap-2 min-w-0">
                  {styles.showIcons && (
                    <GraduationCap
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      style={{ color: accent }}
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-[11.5px] font-semibold text-slate-900">
                      {edu.degree || edu.institution || 'Education'}
                    </p>
                    <p className="text-[10.5px] text-slate-600">
                      {[edu.institution, edu.location].filter(Boolean).join(' · ')}
                      {edu.details.length > 0 ? ` — ${edu.details.join(', ')}` : ''}
                    </p>
                  </div>
                </div>
                {edu.dates && (
                  <span className="text-[10.5px] text-slate-500 tabular-nums shrink-0">
                    {edu.dates}
                  </span>
                )}
              </div>
            ))}
          </div>
        );
      }

      return (
        <div className="space-y-2.5">
          {resumeData.education.items.map((edu, i) => (
            <div key={i}>
              <p className="text-[11.5px] font-semibold text-slate-900">
                {edu.degree || edu.institution || 'Education'}
              </p>
              <p className="text-[10.5px] text-slate-600 tabular-nums">
                {[edu.institution, edu.location, edu.dates]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {edu.details.length > 0 && (
                <p
                  className={`text-[10.5px] text-slate-500 ${
                    isAnyExecVisual ? '' : 'italic'
                  }`}
                >
                  {edu.details.join(' · ')}
                </p>
              )}
            </div>
          ))}
        </div>
      );
    }

    if (key === 'certifications') {
      if (isAnyExecVisual && styles.credentialsStyle === 'split-grid') {
        return (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {resumeData.certifications.items.map((cert, i) => (
              <div
                key={i}
                className="flex items-start gap-2.5 rounded-md border border-slate-200 bg-slate-50/55 p-3"
              >
                {styles.showIcons && (
                  <Award
                    className="mt-0.5 h-4 w-4 shrink-0"
                    style={{ color: accent }}
                  />
                )}
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-900">
                    {cert.name || 'Certification'}
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-600 tabular-nums">
                    {[cert.issuer, cert.date].filter(Boolean).join(' · ')}
                    {cert.credentialId ? ` · ID: ${cert.credentialId}` : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>
        );
      }

      if (isAnyExecVisual && styles.credentialsStyle === 'rows') {
        return (
          <div className="space-y-1.5">
            {resumeData.certifications.items.map((cert, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-3 rounded-md border border-slate-200 px-3 py-2 text-[11px]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {styles.showIcons && (
                    <Award
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: accent }}
                    />
                  )}
                  <span className="truncate font-semibold text-slate-900">
                    {cert.name || 'Certification'}
                  </span>
                  {cert.issuer && (
                    <span className="truncate text-slate-500">
                      · {cert.issuer}
                    </span>
                  )}
                </div>
                <span className="text-[10.5px] text-slate-500 tabular-nums shrink-0">
                  {cert.date || cert.credentialId || ''}
                </span>
              </div>
            ))}
          </div>
        );
      }

      return (
        <ul className="space-y-1.5 text-[11px] text-slate-700">
          {resumeData.certifications.items.map((cert, i) => (
            <li key={i}>
              <span className="font-medium text-slate-900">
                {cert.name || 'Certification'}
              </span>
              {(cert.issuer || cert.date) && (
                <span className="text-slate-600 tabular-nums">
                  {' '}
                  — {[cert.issuer, cert.date].filter(Boolean).join(', ')}
                </span>
              )}
              {cert.credentialId && (
                <span
                  className={`text-[10px] text-slate-500 tabular-nums ${
                    isAnyExecVisual ? '' : 'font-mono'
                  }`}
                >
                  {' '}
                  ({cert.credentialId})
                </span>
              )}
            </li>
          ))}
        </ul>
      );
    }

    if (key === 'awards') {
      const awardItems = resumeData.awards?.items || [];
      if (isAnyExecVisual && styles.credentialsStyle === 'split-grid') {
        return (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {awardItems.map((award, i) => (
              <div
                key={i}
                className="flex items-start gap-2.5 rounded-md border border-slate-200 bg-slate-50/55 p-3"
              >
                {styles.showIcons && (
                  <Trophy
                    className="mt-0.5 h-4 w-4 shrink-0"
                    style={{ color: accent }}
                  />
                )}
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-900">
                    {award.title || 'Award'}
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-600 tabular-nums">
                    {[award.issuer, award.date].filter(Boolean).join(' · ')}
                  </p>
                  {award.details && (
                    <p className="mt-0.5 text-[10px] leading-snug text-slate-600">
                      {award.details}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        );
      }

      if (isAnyExecVisual && styles.credentialsStyle === 'rows') {
        return (
          <div className="space-y-1.5">
            {awardItems.map((award, i) => (
              <div
                key={i}
                className="flex items-start justify-between gap-3 rounded-md border border-slate-200 px-3 py-2 text-[11px]"
              >
                <div className="flex items-start gap-2 min-w-0">
                  {styles.showIcons && (
                    <Trophy
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      style={{ color: accent }}
                    />
                  )}
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-900">
                      {award.title || 'Award'}
                    </span>
                    {award.issuer && (
                      <span className="text-slate-500"> · {award.issuer}</span>
                    )}
                    {award.details && (
                      <p className="mt-0.5 text-[10px] leading-snug text-slate-600">
                        {award.details}
                      </p>
                    )}
                  </div>
                </div>
                {award.date && (
                  <span className="text-[10.5px] text-slate-500 tabular-nums shrink-0">
                    {award.date}
                  </span>
                )}
              </div>
            ))}
          </div>
        );
      }

      return (
        <ul className="space-y-1.5 text-[11px] text-slate-700">
          {awardItems.map((award, i) => (
            <li key={i}>
              <span className="font-medium text-slate-900">
                {award.title || 'Award'}
              </span>
              {(award.issuer || award.date) && (
                <span className="text-slate-600 tabular-nums">
                  {' '}
                  — {[award.issuer, award.date].filter(Boolean).join(', ')}
                </span>
              )}
              {award.details && (
                <span className="block text-[10.5px] text-slate-600">
                  {award.details}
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

  const renderSectionHeading = (key: SectionKey) => {
    const Icon = SECTION_ICONS[key];
    const showInlineManageProjects =
      key === 'projects' &&
      !useSeparateProjectsPage &&
      interactiveDrag &&
      Boolean(onRequestManageProjects);
    const showProjectsPageToggle =
      key === 'projects' &&
      !useSeparateProjectsPage &&
      interactiveDrag &&
      Boolean(onToggleProjectsPage);
    const showStepButtons = interactiveDrag && Boolean(onMoveSectionStep);

    const renderHeadingControls = () => {
      if (!showInlineManageProjects && !showProjectsPageToggle && !showStepButtons) {
        return null;
      }
      return (
        <div
          className={`no-print flex items-center gap-1 normal-case tracking-normal shrink-0 ${
            key === 'projects'
              ? 'opacity-100'
              : 'opacity-0 group-hover:opacity-100 transition-opacity'
          }`}
        >
          {showStepButtons && onMoveSectionStep && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveSectionStep(key, 'up');
                }}
                title={`Move ${SECTION_META[key].label} up`}
                aria-label={`Move ${SECTION_META[key].label} up`}
                className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
              >
                <ArrowUp className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveSectionStep(key, 'down');
                }}
                title={`Move ${SECTION_META[key].label} down`}
                aria-label={`Move ${SECTION_META[key].label} down`}
                className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
              >
                <ArrowDown className="h-3 w-3" />
              </button>
            </>
          )}
          {showProjectsPageToggle && onToggleProjectsPage && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleProjectsPage(true);
              }}
              className="rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              Separate page
            </button>
          )}
          {showInlineManageProjects && (
            <button
              type="button"
              onClick={onRequestManageProjects}
              className="rounded px-1.5 py-0.5 text-[10px] font-medium text-blue-700 hover:bg-blue-50 hover:text-blue-800"
            >
              Add / Edit
            </button>
          )}
        </div>
      );
    };

    if (isAnyExecVisual) {
      const headingStyle = styles.headingStyle;
      return (
        <div
          className={`mb-2.5 flex items-center justify-between gap-2 ${
            headingStyle === 'underline'
              ? 'border-b pb-1.5'
              : headingStyle === 'rail'
                ? 'pl-2.5 border-l-2'
                : ''
          }`}
          style={{
            borderColor:
              headingStyle === 'underline'
                ? accentGroup.softBorder
                : accentGroup.isMonochrome
                  ? accent
                  : secondaryAccent,
          }}
        >
          <h3
            className="flex items-center gap-2 text-[11px] font-bold tracking-[0.07em] uppercase"
            style={{ color: accent }}
          >
            {styles.showIcons && (
              <Icon
                className="h-3.5 w-3.5 shrink-0"
                style={{
                  color: accentGroup.isMonochrome ? accent : secondaryAccent,
                }}
              />
            )}
            <span>{SECTION_META[key].label}</span>
          </h3>
          {renderHeadingControls()}
        </div>
      );
    }

    return (
      <div
        className={`mb-2 flex items-center justify-between gap-2 ${
          isMinimal ? '' : 'border-b pb-1'
        }`}
        style={
          isMinimal
            ? undefined
            : {
                borderColor: isTechnical ? '#cbd5e1' : accent,
                borderBottomWidth: isExecutive ? '1.5px' : '1px',
              }
        }
      >
        <h3
          className={`text-[11px] font-bold tracking-[0.08em] uppercase ${
            isTechnical ? 'font-mono' : ''
          } ${isMinimal ? 'text-slate-900' : ''}`}
          style={isMinimal ? undefined : { color: accent }}
        >
          {SECTION_META[key].label}
        </h3>
        {renderHeadingControls()}
      </div>
    );
  };

  const renderSectionBlock = (
    key: SectionKey,
    zone: 'main' | 'sidebar'
  ) => {
    if (
      key === 'other' ||
      hidden.has(key) ||
      (useSeparateProjectsPage && key === 'projects') ||
      !sectionHasData(resumeData, key)
    ) {
      return null;
    }
    const isBeingDragged = draggingKey === key;
    const isOver = dragOverKey === key;
    const isFreshPageStart = zone === 'main' && breakBeforeKey === key;

    return (
      <div
        key={key}
        data-section-key={key}
        draggable={interactiveDrag && Boolean(onMoveSection)}
        onDragStart={(e) => {
          if (!interactiveDrag || !onMoveSection) return;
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
          if (!interactiveDrag || !onMoveSection) return;
          if (e.dataTransfer.types.includes('application/x-project-index')) return;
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
          if (!interactiveDrag || !onMoveSection) return;
          if (e.dataTransfer.types.includes('application/x-project-index')) return;
          e.preventDefault();
          e.stopPropagation();
          const sourceKey =
            (e.dataTransfer.getData('text/plain') as SectionKey) || draggingKey;
          if (sourceKey && sourceKey !== key) {
            onMoveSection(sourceKey, zone, key);
          }
          setDraggingKey(null);
          setDragOverKey(null);
          setDragOverZone(null);
        }}
        className={`group relative rounded transition-all ${
          isFreshPageStart ? 'print:break-before-page print:pt-10' : ''
        } ${key === 'skills' ? 'break-inside-avoid' : ''} ${
          interactiveDrag && onMoveSection
            ? 'hover:outline hover:outline-1 hover:outline-dashed hover:outline-slate-300 hover:bg-slate-50/40 cursor-grab active:cursor-grabbing -mx-1.5 px-1.5 py-0.5'
            : ''
        } ${isBeingDragged ? 'opacity-45' : ''} ${
          isOver ? 'outline-2 outline-dashed outline-blue-600 bg-blue-50/30' : ''
        }`}
      >
        {isFreshPageStart && (
          <div className="no-print mb-3 flex items-center gap-2 pt-1 text-[9.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
            <span className="h-px flex-1 border-t border-dashed border-slate-300" />
            <span>Fresh page break · Projects exceeds half page</span>
            <span className="h-px flex-1 border-t border-dashed border-slate-300" />
          </div>
        )}
        {interactiveDrag && (
          <span
            title="Drag section to reorder"
            className="no-print absolute -left-4 top-0.5 hidden group-hover:flex h-4 w-4 items-center justify-center text-slate-400"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </span>
        )}
        {renderSectionHeading(key)}
        {renderSectionBody(key, zone === 'sidebar')}
      </div>
    );
  };

  const renderExecChartsBox = () => {
    if (!leftChartData || !rightChartData) return null;
    const isLeftRole =
      chartCfg.leftSource === 'experience-role' ||
      chartCfg.leftSource === 'experience-timeline';
    const isRightRole =
      chartCfg.rightSource === 'experience-role' ||
      chartCfg.rightSource === 'experience-timeline';
    const roleNotes = [
      ...(isLeftRole ? leftChartData.items : []),
      ...(isRightRole ? rightChartData.items : []),
    ].filter((it) => Boolean(it.sublabel && it.sublabel.trim()));

    return (
      <div
        className="break-inside-avoid rounded-md border p-3.5 space-y-3"
        style={{
          backgroundColor: accentGroup.tintBg,
          borderColor: accentGroup.softBorder,
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2 print:grid-cols-2">
          <div className="min-w-0">
            <h3
              className="mb-2 text-[10px] font-bold uppercase tracking-[0.08em]"
              style={{ color: accent }}
            >
              {leftChartData.title}
            </h3>
            {renderExecChart(
              chartCfg.leftSource,
              chartCfg.leftChartType,
              leftChartData,
              'Add role titles and dates in Experience to render this chart.',
              focusRole
            )}
          </div>

          <div className="min-w-0 sm:border-l sm:border-slate-200 sm:pl-4 print:border-l print:border-slate-200 print:pl-4">
            <h3
              className="mb-2.5 text-[10px] font-bold uppercase tracking-[0.08em]"
              style={{ color: accent }}
            >
              {rightChartData.title}
            </h3>
            {renderExecChart(
              chartCfg.rightSource,
              chartCfg.rightChartType,
              rightChartData,
              'Add skill years & % weights in the left panel to render this chart.',
              null
            )}
          </div>
        </div>

        {roleNotes.length > 0 && (
          <div className="border-t border-slate-200/90 pt-2.5 space-y-1.5">
            {roleNotes.map((item, idx) => (
              <div
                key={`role-note-${idx}-${item.label}`}
                className="flex items-start gap-2 text-[10px] leading-snug text-slate-700"
              >
                <span
                  className="mt-1 h-2 w-2 shrink-0 rounded-[2px]"
                  style={{ backgroundColor: item.color }}
                />
                <p className="min-w-0 flex-1">
                  <strong className="font-semibold text-slate-900">
                    {item.label} ({item.displayValue}):
                  </strong>{' '}
                  {item.sublabel}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const pageWidthClass =
    layout.pageSize === 'a4' ? 'max-w-[794px]' : 'max-w-[816px]';

  return (
    <>
    <article
      ref={sheetRef}
      className={`print-only-sheet mx-auto w-full ${pageWidthClass} bg-white text-slate-900 border border-slate-200 resume-paper-shadow ${
        isSerif ? 'font-serif' : 'font-sans'
      } overflow-hidden print:overflow-visible`}
    >
      {/* Top accent strip for Executive / Modern / Technical */}
      {(isExecutive || isModern || isTechnical || isAnyExecVisual) && (
        <div
          className={
            isExecutive || isAnyExecVisual
              ? 'h-2'
              : isModern
                ? 'h-1.5'
                : 'h-1'
          }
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
                <p
                  className="mt-1 max-w-full text-xs font-medium leading-snug break-words"
                  style={{ color: accent }}
                >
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
                <ul className="space-y-1.5 text-[10.5px] text-slate-700 break-words">
                  {emailText && (
                    <li
                      className="flex items-center gap-1.5 rounded border bg-white px-2 py-1 font-semibold text-slate-900"
                      style={{ borderColor: `${accent}40` }}
                    >
                      <Mail className="h-3 w-3 shrink-0" style={{ color: accent }} />
                      <span className="min-w-0 break-all">{emailText}</span>
                    </li>
                  )}
                  {phoneText && (
                    <li
                      className="flex items-center gap-1.5 rounded border bg-white px-2 py-1 font-semibold text-slate-900 tabular-nums"
                      style={{ borderColor: `${accent}40` }}
                    >
                      <Phone className="h-3 w-3 shrink-0" style={{ color: accent }} />
                      <span>{phoneText}</span>
                    </li>
                  )}
                  {secondaryContactItems.map((line, i) => (
                    <li key={i} className="px-0.5 text-slate-600">
                      {line}
                    </li>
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
      ) : isExecHybrid || isExecBoardroom ? (
        <div className="min-h-[960px]">
          {/* Clean executive masthead (matches Executive Brief) with right-hand portrait */}
          <header
            className={`flex items-center justify-between gap-6 ${densityCls.padX} pt-5 pb-4 bg-white border-b`}
            style={{ borderColor: '#e2e8f0' }}
          >
            <div className="min-w-0 flex-1 flex flex-col justify-center">
              <h1 className="text-3xl font-bold leading-tight tracking-tight text-slate-900">
                {resumeData.contact.fullName || 'Your Name'}
              </h1>
              {resumeData.contact.headline && (
                <p
                  className="mt-0.5 max-w-full text-sm font-semibold leading-snug break-words"
                  style={{ color: accent }}
                >
                  {resumeData.contact.headline}
                </p>
              )}
              {renderHighlightedContacts('light', 'left')}
            </div>
            <ProfilePhotoFrame
              photoDataUrl={resumeData.photoDataUrl}
              fullName={resumeData.contact.fullName}
              accentColor={accent}
              size="lg"
              interactiveUpload={Boolean(onRequestPhotoUpload)}
              onUploadClick={onRequestPhotoUpload}
            />
          </header>

          {/* Fact-derived at-a-glance interview strip (omit Certifications when 0) */}
          {(() => {
            const bannerMetrics = [
              {
                label: 'Career Span',
                value: expBreakdown ? `${expBreakdown.spanYears} yrs` : '—',
                editable: false,
              },
              {
                label: 'Roles Held',
                value: String(resumeData.experience.items.length),
                editable: false,
              },
              {
                label: 'Key Projects',
                value: keyProjectsCountText,
                editable: true,
              },
              ...(resumeData.certifications.items.length > 0
                ? [
                    {
                      label: 'Certifications',
                      value: String(resumeData.certifications.items.length),
                      editable: false,
                    },
                  ]
                : []),
              ...((resumeData.awards?.items?.length ?? 0) > 0
                ? [
                    {
                      label: 'Awards',
                      value: String(resumeData.awards.items.length),
                      editable: false,
                    },
                  ]
                : []),
            ];
            return (
              <div
                className={`grid ${
                  bannerMetrics.length >= 5
                    ? 'grid-cols-5'
                    : bannerMetrics.length === 4
                      ? 'grid-cols-4'
                      : 'grid-cols-3'
                } border-b divide-x`}
                style={{
                  backgroundColor: accentGroup.tintBg,
                  borderColor: accentGroup.softBorder,
                }}
              >
                {bannerMetrics.map((m, idx) => (
                  <div
                    key={m.label}
                    className="px-5 py-3"
                    style={
                      idx > 0 ? { borderColor: accentGroup.softBorder } : undefined
                    }
                  >
                    <p
                      className="text-[9.5px] font-medium uppercase tracking-wider flex items-center gap-1"
                      style={{
                        color: accentGroup.isMonochrome ? '#4b5563' : secondaryAccent,
                      }}
                    >
                      <span>{m.label}</span>
                      {m.editable && onUpdateKeyProjectsDisplay && !editingKeyProjects && (
                        <button
                          type="button"
                          onClick={() => {
                            setKeyProjectsDraft(
                              resumeData.keyProjectsDisplay?.trim() ||
                                String(resumeData.projects.items.length)
                            );
                            setEditingKeyProjects(true);
                          }}
                          title="Edit Key Projects count manually (clear to auto-count)"
                          aria-label="Edit Key Projects count"
                          className="no-print inline-flex items-center rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                        >
                          <Pencil className="h-2.5 w-2.5" />
                        </button>
                      )}
                    </p>
                    {m.editable && editingKeyProjects && onUpdateKeyProjectsDisplay ? (
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <input
                          type="text"
                          autoFocus
                          value={keyProjectsDraft}
                          onChange={(e) => setKeyProjectsDraft(e.target.value)}
                          onBlur={commitKeyProjectsDraft}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitKeyProjectsDraft();
                            if (e.key === 'Escape') setEditingKeyProjects(false);
                          }}
                          placeholder={String(resumeData.projects.items.length)}
                          className="w-20 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-sm font-bold tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                        <span className="no-print text-[9px] text-slate-500">
                          Enter to save
                        </span>
                      </div>
                    ) : m.editable && onUpdateKeyProjectsDisplay ? (
                      <button
                        type="button"
                        onClick={() => {
                          setKeyProjectsDraft(
                            resumeData.keyProjectsDisplay?.trim() ||
                              String(resumeData.projects.items.length)
                          );
                          setEditingKeyProjects(true);
                        }}
                        title="Click to edit Key Projects count manually (clear to auto-count)"
                        className="mt-0.5 block text-left text-base font-bold tabular-nums rounded px-1 -ml-1 hover:bg-slate-200/60"
                        style={{ color: accent }}
                      >
                        {m.value}
                      </button>
                    ) : (
                      <p
                        className="mt-0.5 text-base font-bold tabular-nums"
                        style={{ color: accent }}
                      >
                        {m.value}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            );
          })()}

          <div className={`${densityCls.pad} pt-5 ${densityCls.gap}`}>
            {renderExecChartsBox()}
            {[...layout.mainOrder, ...layout.sidebarOrder].map((key) =>
              renderSectionBlock(key, 'main')
            )}
          </div>
        </div>
      ) : isExecVisual ? (
        <div className="min-h-[960px]">
          {/* Executive Brief masthead with right-hand portrait */}
          <header
            className={`flex items-center justify-between gap-6 ${densityCls.padX} pt-5 pb-4 border-b`}
            style={{ borderColor: '#e2e8f0' }}
          >
            <div className="min-w-0 flex-1 flex flex-col justify-center">
              <h1 className="text-3xl font-bold leading-tight tracking-tight text-slate-900">
                {resumeData.contact.fullName || 'Your Name'}
              </h1>
              {resumeData.contact.headline && (
                <p
                  className="mt-0.5 max-w-full text-sm font-semibold leading-snug break-words"
                  style={{ color: accent }}
                >
                  {resumeData.contact.headline}
                </p>
              )}
              {renderHighlightedContacts('light', 'left')}
            </div>
            <ProfilePhotoFrame
              photoDataUrl={resumeData.photoDataUrl}
              fullName={resumeData.contact.fullName}
              accentColor={accent}
              size="lg"
              interactiveUpload={Boolean(onRequestPhotoUpload)}
              onUploadClick={onRequestPhotoUpload}
            />
          </header>

          <div className={`${densityCls.padX} ${densityCls.padB} pt-5`}>
            <div className="mb-5">{renderExecChartsBox()}</div>

            <div className={densityCls.gap}>
              {[...layout.mainOrder, ...layout.sidebarOrder].map((key) =>
                renderSectionBlock(key, 'main')
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className={`min-h-[960px] ${densityCls.pad} pt-6`}>
          <header
            className={`pb-3.5 mb-4.5 border-b ${
              templateId === 'classic' || isExecutive ? 'text-center' : 'text-left'
            }`}
            style={{
              borderColor: isMinimal ? '#e2e8f0' : accent,
              borderBottomWidth: isExecutive ? '2px' : '1px',
            }}
          >
            <h1
              className={`font-bold leading-tight tracking-tight text-slate-900 ${
                isExecutive ? 'text-[28px]' : 'text-2xl'
              }`}
            >
              {resumeData.contact.fullName || 'Your Name'}
            </h1>
            {resumeData.contact.headline && (
              <p
                className={`mt-0.5 max-w-[96%] leading-snug break-words ${
                  templateId === 'classic' || isExecutive ? 'mx-auto' : ''
                } text-sm ${isTechnical ? 'font-mono text-xs' : ''}`}
                style={{ color: accent }}
              >
                {resumeData.contact.headline}
              </p>
            )}
            {renderHighlightedContacts(
              'light',
              templateId === 'classic' || isExecutive ? 'center' : 'left',
              isTechnical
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

    {/* Dedicated Page 3: Project Portfolio */}
    {useSeparateProjectsPage &&
      !hidden.has('projects') &&
      (resumeData.projects.items.length > 0 || interactiveDrag) && (() => {
        const projects = resumeData.projects.items;
        const domainCounts = new Map<string, number>();
        for (const p of projects) {
          const d = (p.domain || '').trim();
          if (d) domainCounts.set(d, (domainCounts.get(d) ?? 0) + 1);
        }
        const domainEntries = Array.from(domainCounts.entries()).sort(
          (a, b) => b[1] - a[1]
        );

        return (
          <div className="mt-6 print:mt-0 print:break-before-page">
            <div className="no-print mx-auto mb-2 flex max-w-[816px] items-center justify-between gap-3 px-1 text-[11px] font-medium text-slate-500">
              <span>PAGE 3 · PROJECT PORTFOLIO APPENDIX</span>
              <div className="flex items-center gap-3">
                {interactiveDrag && onToggleProjectsPage && (
                  <button
                    type="button"
                    onClick={() => onToggleProjectsPage(false)}
                    className="text-slate-600 hover:text-slate-900"
                  >
                    Move back inline (reorderable)
                  </button>
                )}
                {onRequestManageProjects && (
                  <button
                    type="button"
                    onClick={onRequestManageProjects}
                    className="text-blue-700 hover:text-blue-800"
                  >
                    Add or paste projects
                  </button>
                )}
              </div>
            </div>

            <article
              className={`print-only-sheet mx-auto w-full ${pageWidthClass} bg-white text-slate-900 border border-slate-200 resume-paper-shadow ${
                isSerif ? 'font-serif' : 'font-sans'
              } overflow-hidden print:overflow-visible`}
            >
              {/* Matching compact portfolio header */}
              <header
                className="flex items-center justify-between gap-4 px-9 py-4 text-white"
                style={{ backgroundColor: accent }}
              >
                <div>
                  <p className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-white/75">
                    Key Projects Portfolio
                  </p>
                  <h2 className="mt-0.5 text-xl font-bold tracking-tight text-white">
                    {resumeData.contact.fullName || 'Your Name'}
                  </h2>
                  {resumeData.contact.headline && (
                    <p className="mt-0.5 max-w-full text-[11px] leading-snug text-white/80 break-words">
                      {resumeData.contact.headline}
                    </p>
                  )}
                </div>
                <div className="text-right text-[11px] text-white/85 tabular-nums shrink-0">
                  <p className="text-lg font-bold leading-none text-white">
                    {projects.length}
                  </p>
                  <p className="mt-0.5 text-[9.5px] uppercase tracking-wider text-white/70">
                    {projects.length === 1 ? 'Project' : 'Projects'}
                    {domainEntries.length > 0
                      ? ` · ${domainEntries.length} ${
                          domainEntries.length === 1 ? 'Domain' : 'Domains'
                        }`
                      : ''}
                  </p>
                </div>
              </header>

              {/* Domain breakdown strip */}
              {domainEntries.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-b border-slate-200 bg-slate-50/90 px-9 py-2.5 text-[10.5px]">
                  <span className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-500">
                    Domains Covered:
                  </span>
                  {domainEntries.map(([domain, count]) => (
                    <span
                      key={domain}
                      className="inline-flex items-center gap-1.5 text-slate-800"
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: accent }}
                      />
                      <span className="font-medium">{domain}</span>
                      <span className="text-slate-500 tabular-nums">
                        ({count})
                      </span>
                    </span>
                  ))}
                </div>
              )}

              <div className={`${densityCls.pad} pt-6 space-y-4`}>
                {projects.length === 0 ? (
                  <div className="no-print rounded-lg border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
                    <FolderKanban className="mx-auto h-6 w-6 text-slate-400" />
                    <p className="mt-2 text-sm font-semibold text-slate-800">
                      Add projects for Page 3
                    </p>
                    <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                      Bring in projects from your resume or paste a separate list with domains, summaries, outcomes, and tech stack.
                    </p>
                    {onRequestManageProjects && (
                      <button
                        type="button"
                        onClick={onRequestManageProjects}
                        className="mt-4 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        Add or paste project list
                      </button>
                    )}
                  </div>
                ) : (
                  projects.map((proj, idx) => (
                    <section
                      key={`${proj.name ?? 'portfolio'}-${idx}`}
                      {...getProjectDragProps(idx)}
                      className={`group/proj break-inside-avoid rounded-md border border-slate-200 border-l-[3px] bg-white overflow-hidden ${getProjectDragClass(idx)}`}
                      style={{ borderLeftColor: accent }}
                    >
                      <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-slate-50/85 px-4 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p
                            className="text-[9px] font-bold uppercase tracking-[0.12em]"
                            style={{ color: accent }}
                          >
                            Project {String(idx + 1).padStart(2, '0')}
                          </p>
                          <h3 className="mt-0.5 text-[13px] font-bold leading-snug text-slate-900 break-words">
                            {proj.name || `Project ${idx + 1}`}
                          </h3>
                          {(proj.role || proj.dates) && (
                            <p className="mt-0.5 text-[10.5px] font-medium leading-snug text-slate-600 break-words">
                              {[proj.role, proj.dates].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-col items-end gap-1 max-w-[42%] shrink-0">
                          {renderProjectMoveControls(idx, projects.length)}
                          {proj.domain && (
                            <span
                              className="rounded border px-2 py-0.5 text-right text-[9px] font-semibold uppercase tracking-wide leading-tight break-words"
                              style={{
                                color: accent,
                                borderColor: `${accent}40`,
                                backgroundColor: `${accent}0d`,
                              }}
                            >
                              {proj.domain}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="px-4 py-3 space-y-2.5">
                        {proj.responsibilities.length > 0 && (
                          <div>
                            <p className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-500">
                              Project Summary &amp; Scope
                            </p>
                            <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-slate-700 break-words">
                              {proj.responsibilities.map((r, i) => (
                                <li key={i}>{r}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {proj.outcomes.length > 0 && (
                          <div
                            className="rounded-r border-l-2 bg-slate-50/80 pl-3 pr-2.5 py-2"
                            style={{ borderColor: accent }}
                          >
                            <p
                              className="text-[9.5px] font-semibold uppercase tracking-wider"
                              style={{ color: accent }}
                            >
                              Key Outcomes
                            </p>
                            <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-slate-800 break-words">
                              {proj.outcomes.map((o, i) => (
                                <li key={i}>{o}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {proj.techStack.length > 0 && (
                          <p className="pt-0.5 text-[10.5px] leading-snug text-slate-600 break-words">
                            <span className="font-semibold text-slate-800">
                              Technologies:{' '}
                            </span>
                            {proj.techStack.join('  ·  ')}
                          </p>
                        )}
                      </div>
                    </section>
                  ))
                )}
              </div>
            </article>
          </div>
        );
      })()}
  </>
  );
}
