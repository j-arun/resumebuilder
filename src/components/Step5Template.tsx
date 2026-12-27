import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Camera,
  ClipboardPaste,
  Eye,
  EyeOff,
  FolderKanban,
  GripVertical,
  Plus,
  RotateCcw,
  ScanSearch,
  Trash2,
} from 'lucide-react';
import {
  ACCENT_GROUPS,
  resolveAccentGroup,
  SECTION_META,
  TEMPLATE_DEFINITIONS,
  getDefaultHybridConfigForTemplate,
  getDefaultSectionStylesForTemplate,
  shouldUseSeparateProjectsPage,
  type ExecutiveHybridConfig,
  type ExecutiveSectionStyles,
  type MissingFieldQuestion,
  type ResumeData,
  type SectionKey,
  type TemplateId,
  type TemplateLayout,
} from '@/src/types/resume';
import {
  computeExperienceBreakdown,
  getDetectedRoleOptions,
  getUniqueSkillsFromResume,
  processProfilePhotoFile,
} from '@/src/lib/analytics';
import { sortProjectsByTimeline } from '@/src/lib/projectParser';
import { ExecutiveDesignWizard } from '@/src/components/ExecutiveDesignWizard';
import { ProjectsManagerModal } from '@/src/components/ProjectsManagerModal';
import { ResumePreviewSheet } from '@/src/components/ResumePreviewSheet';

interface Step5TemplateProps {
  resumeData: ResumeData;
  selectedTemplate: TemplateId;
  layout: TemplateLayout;
  openQuestions: MissingFieldQuestion[];
  skippedGapCount?: number;
  onSelectTemplate: (templateId: TemplateId) => void;
  onChangeLayout: (next: TemplateLayout) => void;
  onUpdateResume: (next: ResumeData) => void;
  onScanProjects?: () => { found: number };
  onResetLayout: () => void;
  onAnswerMissingClick: () => void;
  onBack: () => void;
  onContinue: () => void;
}

export function Step5Template({
  resumeData,
  selectedTemplate,
  layout,
  openQuestions,
  skippedGapCount = 0,
  onSelectTemplate,
  onChangeLayout,
  onUpdateResume,
  onScanProjects,
  onResetLayout,
  onAnswerMissingClick,
  onBack,
  onContinue,
}: Step5TemplateProps) {
  const photoInputRef = useRef<HTMLInputElement>(null);
  const skillsEditorRef = useRef<HTMLDivElement>(null);
  const [draggingKey, setDraggingKey] = useState<SectionKey | null>(null);
  const [overKey, setOverKey] = useState<SectionKey | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillYears, setNewSkillYears] = useState('4');
  const [newSkillPct, setNewSkillPct] = useState('');
  const [projectsModalOpen, setProjectsModalOpen] = useState(false);
  const [projectsModalTab, setProjectsModalTab] = useState<'manage' | 'paste'>('manage');
  const [projectScanMsg, setProjectScanMsg] = useState<string | null>(null);

  const isTwoCol = selectedTemplate === 'modern';
  const activeTplDef = TEMPLATE_DEFINITIONS.find((t) => t.id === selectedTemplate);
  const supportsExecVisual = Boolean(activeTplDef?.supportsPhotoAndCharts);
  const standardTemplates = TEMPLATE_DEFINITIONS.filter((t) => t.category === 'standard');
  const executiveVisualTemplates = TEMPLATE_DEFINITIONS.filter(
    (t) => t.category === 'executive-visual'
  );
  const hiddenSet = new Set(layout.hiddenSections);
  const skillYears = resumeData.skillYears ?? [];
  const hybridCfg: ExecutiveHybridConfig =
    layout.hybridConfig ?? getDefaultHybridConfigForTemplate(selectedTemplate);
  const sectionStyles: ExecutiveSectionStyles =
    layout.sectionStyles ?? getDefaultSectionStylesForTemplate(selectedTemplate);
  const useSeparateProjectsPage = shouldUseSeparateProjectsPage(
    selectedTemplate,
    layout
  );

  const detectedExp = computeExperienceBreakdown(
    resumeData.experience.items,
    layout.accentColor
  );
  const detectedRoles = getDetectedRoleOptions(
    resumeData.experience.items,
    layout.accentColor,
    resumeData.roleGroups
  );
  const detectedDomainsCount = new Set(
    resumeData.projects.items
      .map((p) => (p.domain || '').trim())
      .filter(Boolean)
  ).size;

  const handleChangeHybridConfig = (next: ExecutiveHybridConfig) => {
    onChangeLayout({ ...layout, hybridConfig: next });
  };

  const handleChangeSectionStyles = (next: ExecutiveSectionStyles) => {
    onChangeLayout({ ...layout, sectionStyles: next });
  };

  const handlePhotoSelect = async (file: File) => {
    setPhotoError(null);
    try {
      const dataUrl = await processProfilePhotoFile(file);
      onUpdateResume({ ...resumeData, photoDataUrl: dataUrl });
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Unable to process image.'
      );
    }
  };

  const addSkillYear = () => {
    const clean = newSkillName.trim();
    const yrs = parseFloat(newSkillYears);
    if (!clean || Number.isNaN(yrs) || yrs <= 0) return;
    const rawPct = newSkillPct.trim() ? parseFloat(newSkillPct) : undefined;
    const pct =
      rawPct !== undefined && !Number.isNaN(rawPct)
        ? Math.max(0, Math.min(100, Math.round(rawPct)))
        : undefined;
    const filtered = skillYears.filter(
      (s) => s.name.toLowerCase() !== clean.toLowerCase()
    );
    onUpdateResume({
      ...resumeData,
      skillYears: [
        ...filtered,
        pct !== undefined ? { name: clean, years: yrs, pct } : { name: clean, years: yrs },
      ],
    });
    setNewSkillName('');
    setNewSkillPct('');
  };

  const updateSkillYearValue = (idx: number, raw: string) => {
    const yrs = parseFloat(raw);
    const next = [...skillYears];
    if (!Number.isNaN(yrs) && yrs >= 0) {
      next[idx] = { ...next[idx], years: yrs };
      onUpdateResume({ ...resumeData, skillYears: next });
    }
  };

  const updateSkillPctValue = (idx: number, raw: string) => {
    const next = [...skillYears];
    if (!raw.trim()) {
      const rest = { ...next[idx] };
      delete rest.pct;
      next[idx] = rest;
      onUpdateResume({ ...resumeData, skillYears: next });
      return;
    }
    const pct = parseFloat(raw);
    if (!Number.isNaN(pct)) {
      next[idx] = {
        ...next[idx],
        pct: Math.max(0, Math.min(100, Math.round(pct))),
      };
      onUpdateResume({ ...resumeData, skillYears: next });
    }
  };

  const autoCalcSkillPcts = () => {
    if (skillYears.length === 0) return;
    const maxYrs = Math.max(1, ...skillYears.map((s) => s.years));
    onUpdateResume({
      ...resumeData,
      skillYears: skillYears.map((s) => ({
        ...s,
        pct: Math.round((s.years / maxYrs) * 100),
      })),
    });
  };

  const removeSkillYear = (idx: number) => {
    onUpdateResume({
      ...resumeData,
      skillYears: skillYears.filter((_, i) => i !== idx),
    });
  };

  const seedSkillsFromResume = () => {
    const existingNames = new Set(skillYears.map((s) => s.name.toLowerCase()));
    const candidates = getUniqueSkillsFromResume(resumeData)
      .filter((name) => !existingNames.has(name.toLowerCase()))
      .slice(0, Math.max(0, 8 - skillYears.length));
    if (candidates.length === 0) return;
    onUpdateResume({
      ...resumeData,
      skillYears: [
        ...skillYears,
        ...candidates.map((name) => ({ name, years: 3 })),
      ],
    });
  };

  const moveSection = (
    sourceKey: SectionKey,
    targetZone: 'main' | 'sidebar',
    targetKey?: SectionKey
  ) => {
    if (!isTwoCol) {
      // Unify main + sidebar order on single-column templates so cross-list drags never jump
      const combined = [...layout.mainOrder, ...layout.sidebarOrder].filter(
        (k) => k !== sourceKey
      );
      if (targetKey) {
        const idx = combined.indexOf(targetKey);
        combined.splice(idx >= 0 ? idx : combined.length, 0, sourceKey);
      } else {
        combined.push(sourceKey);
      }
      onChangeLayout({
        ...layout,
        mainOrder: combined,
        sidebarOrder: [],
      });
      return;
    }

    const nextMain = layout.mainOrder.filter((k) => k !== sourceKey);
    const nextSidebar = layout.sidebarOrder.filter((k) => k !== sourceKey);

    if (targetZone === 'sidebar') {
      if (targetKey) {
        const idx = nextSidebar.indexOf(targetKey);
        nextSidebar.splice(idx >= 0 ? idx : nextSidebar.length, 0, sourceKey);
      } else {
        nextSidebar.push(sourceKey);
      }
    } else {
      if (targetKey) {
        const idx = nextMain.indexOf(targetKey);
        nextMain.splice(idx >= 0 ? idx : nextMain.length, 0, sourceKey);
      } else {
        nextMain.push(sourceKey);
      }
    }

    onChangeLayout({
      ...layout,
      mainOrder: nextMain,
      sidebarOrder: nextSidebar,
    });
  };

  const moveSectionStep = (key: SectionKey, direction: 'up' | 'down') => {
    if (key === 'other') return;
    const delta = direction === 'up' ? -1 : 1;
    if (!isTwoCol) {
      const combined = [...layout.mainOrder, ...layout.sidebarOrder].filter(
        (k) => k !== 'other'
      );
      const idx = combined.indexOf(key);
      const target = idx + delta;
      if (idx < 0 || target < 0 || target >= combined.length) return;
      [combined[idx], combined[target]] = [combined[target], combined[idx]];
      onChangeLayout({
        ...layout,
        mainOrder: combined,
        sidebarOrder: [],
      });
      return;
    }

    const inMain = layout.mainOrder.includes(key);
    const list = [...(inMain ? layout.mainOrder : layout.sidebarOrder)];
    const idx = list.indexOf(key);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= list.length) return;
    [list[idx], list[target]] = [list[target], list[idx]];
    onChangeLayout({
      ...layout,
      mainOrder: inMain ? list : layout.mainOrder,
      sidebarOrder: inMain ? layout.sidebarOrder : list,
    });
  };

  const reorderProjects = (fromIndex: number, toIndex: number) => {
    const items = [...resumeData.projects.items];
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= items.length ||
      toIndex >= items.length
    ) {
      return;
    }
    const [moved] = items.splice(fromIndex, 1);
    items.splice(toIndex, 0, moved);
    onUpdateResume({
      ...resumeData,
      projects: {
        ...resumeData.projects,
        items,
      },
    });
  };

  const toggleHidden = (key: SectionKey) => {
    const nextHidden = hiddenSet.has(key)
      ? layout.hiddenSections.filter((k) => k !== key)
      : [...layout.hiddenSections, key];
    onChangeLayout({ ...layout, hiddenSections: nextHidden });
  };

  const renderDraggableList = (
    keys: SectionKey[],
    zone: 'main' | 'sidebar',
    label: string
  ) => (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const src =
          (e.dataTransfer.getData('text/plain') as SectionKey) || draggingKey;
        if (src) moveSection(src, zone);
        setDraggingKey(null);
        setOverKey(null);
      }}
      className="space-y-1.5"
    >
      <p className="text-[11px] font-medium text-slate-500">{label}</p>
      {keys.length === 0 ? (
        <div className="rounded border border-dashed border-slate-300 px-3 py-3 text-center text-[11px] text-slate-400">
          Drop a section here
        </div>
      ) : (
        keys.map((key) => {
          const isHidden = hiddenSet.has(key);
          const isOver = overKey === key;
          return (
            <div
              key={key}
              draggable
              onDragStart={(e) => {
                setDraggingKey(key);
                e.dataTransfer.setData('text/plain', key);
                e.dataTransfer.effectAllowed = 'move';
              }}
              onDragEnd={() => {
                setDraggingKey(null);
                setOverKey(null);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (draggingKey && draggingKey !== key) setOverKey(key);
              }}
              onDragLeave={() => {
                if (overKey === key) setOverKey(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const src =
                  (e.dataTransfer.getData('text/plain') as SectionKey) ||
                  draggingKey;
                if (src && src !== key) moveSection(src, zone, key);
                setDraggingKey(null);
                setOverKey(null);
              }}
              className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-xs transition-all cursor-grab active:cursor-grabbing ${
                isOver
                  ? 'border-blue-600 bg-blue-50'
                  : isHidden
                    ? 'border-slate-200 bg-slate-50 text-slate-400'
                    : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <GripVertical className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span className={isHidden ? 'line-through truncate' : 'truncate'}>
                  {SECTION_META[key].label}
                </span>
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => moveSectionStep(key, 'up')}
                  disabled={keys.indexOf(key) === 0}
                  aria-label={`Move ${SECTION_META[key].label} up`}
                  title={`Move ${SECTION_META[key].label} up`}
                  className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => moveSectionStep(key, 'down')}
                  disabled={keys.indexOf(key) === keys.length - 1}
                  aria-label={`Move ${SECTION_META[key].label} down`}
                  title={`Move ${SECTION_META[key].label} down`}
                  className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
                {isTwoCol && (
                  <button
                    type="button"
                    onClick={() =>
                      moveSection(key, zone === 'main' ? 'sidebar' : 'main')
                    }
                    className="rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                    title={
                      zone === 'main' ? 'Move to sidebar' : 'Move to main column'
                    }
                  >
                    {zone === 'main' ? 'Side' : 'Main'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggleHidden(key)}
                  aria-label={isHidden ? `Show ${key}` : `Hide ${key}`}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                >
                  {isHidden ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
          );
        })
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-[1380px] px-6 py-8">
      <div className="no-print flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Choose template &amp; arrange sections
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Drag sections in the layout panel or directly on the resume page to tailor order and placement.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onBack}
            className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Back
          </button>
          <button
            type="button"
            onClick={onContinue}
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            <span>Proceed to Reviewed Export</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {(openQuestions.length > 0 || skippedGapCount > 0) && (
        <div className="no-print mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
          <div className="flex items-center gap-2.5 text-xs text-amber-950">
            <AlertCircle className="h-4 w-4 text-amber-700 shrink-0" />
            <span className="tabular-nums">
              {openQuestions.length > 0 ? (
                <>
                  <strong>{openQuestions.length}</strong> missing{' '}
                  {openQuestions.length === 1 ? 'detail' : 'details'} detected for your active template sections
                  {skippedGapCount > 0
                    ? ` (${skippedGapCount} more skipped this session)`
                    : ''}
                  .
                </>
              ) : (
                <>
                  <strong>{skippedGapCount}</strong> template{' '}
                  {skippedGapCount === 1 ? 'discrepancy was' : 'discrepancies were'} skipped this session — you will be prompted again before publishing.
                </>
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={onAnswerMissingClick}
            className="rounded-md border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100/50 transition-colors"
          >
            {openQuestions.length > 0
              ? 'Answer missing questions'
              : `Revisit ${skippedGapCount} skipped`}
          </button>
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[310px_1fr] items-start">
        {/* Controls sidebar */}
        <aside className="no-print space-y-6 rounded-2xl border p-5 glass-panel">
          <input
            ref={photoInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handlePhotoSelect(file);
              e.target.value = '';
            }}
          />

          <div className="space-y-4">
            <div>
              <h2 className="text-xs font-semibold text-slate-900">
                Executive Visual ({executiveVisualTemplates.length})
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Customer-interview dossiers with photo &amp; charts
              </p>
              <div className="mt-2 space-y-1.5">
                {executiveVisualTemplates.map((tpl) => {
                  const active = tpl.id === selectedTemplate;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => onSelectTemplate(tpl.id)}
                      className={`w-full rounded-md border px-3 py-2.5 text-left transition-colors ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <p className="text-xs font-semibold">{tpl.name}</p>
                      <p
                        className={`mt-0.5 text-[11px] leading-snug ${
                          active ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {tpl.subtitle}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <h2 className="text-xs font-semibold text-slate-900">
                Standard Templates ({standardTemplates.length})
              </h2>
              <div className="mt-2 space-y-1.5">
                {standardTemplates.map((tpl) => {
                  const active = tpl.id === selectedTemplate;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => onSelectTemplate(tpl.id)}
                      className={`w-full rounded-md border px-3 py-2 text-left transition-colors ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <p className="text-xs font-semibold">{tpl.name}</p>
                      <p
                        className={`mt-0.5 text-[11px] leading-snug ${
                          active ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {tpl.subtitle}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {supportsExecVisual && (
            <div className="border-t border-slate-100 pt-5 space-y-4">
              <div>
                <h2 className="text-xs font-semibold text-slate-900">
                  Executive Portrait (Right Side)
                </h2>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <Camera className="h-3.5 w-3.5 text-slate-500" />
                    <span>{resumeData.photoDataUrl ? 'Replace Photo' : 'Attach Photo'}</span>
                  </button>
                  {resumeData.photoDataUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateResume({ ...resumeData, photoDataUrl: null })
                      }
                      className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-red-50 hover:text-red-700"
                    >
                      Remove
                    </button>
                  )}
                </div>
                {photoError && (
                  <p className="mt-1.5 text-[11px] text-red-700">{photoError}</p>
                )}
              </div>

              <div ref={skillsEditorRef}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold text-slate-900">
                    Skills Chart (Years &amp; %)
                  </h2>
                  <div className="flex items-center gap-2">
                    {skillYears.length > 0 && (
                      <button
                        type="button"
                        onClick={autoCalcSkillPcts}
                        className="text-[11px] font-medium text-slate-600 hover:text-slate-900"
                        title="Fill % weights proportionally from years"
                      >
                        Auto %
                      </button>
                    )}
                    {skillYears.length < 8 && (
                      <button
                        type="button"
                        onClick={seedSkillsFromResume}
                        className="text-[11px] font-medium text-blue-700 hover:text-blue-800"
                      >
                        Import skills
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Set years and optional % weight per skill (e.g. AWS · 5y · 42%).
                </p>

                <div className="mt-2 space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                  {skillYears.map((entry, idx) => (
                    <div
                      key={`${entry.name}-${idx}`}
                      className="flex items-center gap-1 text-xs"
                    >
                      <span className="min-w-0 flex-1 truncate text-slate-800">
                        {entry.name}
                      </span>
                      <input
                        type="number"
                        min={0.5}
                        max={40}
                        step={0.5}
                        value={entry.years}
                        onChange={(e) =>
                          updateSkillYearValue(idx, e.target.value)
                        }
                        aria-label={`${entry.name} years`}
                        className="w-11 rounded border border-slate-200 px-1 py-0.5 text-[11px] text-right tabular-nums focus:border-slate-900 focus:outline-none"
                      />
                      <span className="text-[10px] text-slate-500">y</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={1}
                        value={entry.pct ?? ''}
                        placeholder="—"
                        onChange={(e) =>
                          updateSkillPctValue(idx, e.target.value)
                        }
                        aria-label={`${entry.name} weight percent`}
                        className="w-11 rounded border border-slate-200 px-1 py-0.5 text-[11px] text-right tabular-nums focus:border-slate-900 focus:outline-none"
                      />
                      <span className="text-[10px] text-slate-500">%</span>
                      <button
                        type="button"
                        onClick={() => removeSkillYear(idx)}
                        aria-label={`Remove ${entry.name}`}
                        className="rounded p-0.5 text-slate-400 hover:text-red-700"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="mt-2 flex items-center gap-1">
                  <input
                    type="text"
                    value={newSkillName}
                    onChange={(e) => setNewSkillName(e.target.value)}
                    placeholder="Skill name"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addSkillYear();
                      }
                    }}
                    className="min-w-0 flex-1 rounded border border-slate-200 px-2 py-1 text-xs focus:border-slate-900 focus:outline-none"
                  />
                  <input
                    type="number"
                    min={0.5}
                    max={40}
                    step={0.5}
                    value={newSkillYears}
                    onChange={(e) => setNewSkillYears(e.target.value)}
                    aria-label="New skill years"
                    title="Years"
                    className="w-11 rounded border border-slate-200 px-1 py-1 text-xs text-right tabular-nums focus:border-slate-900 focus:outline-none"
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={newSkillPct}
                    placeholder="%"
                    onChange={(e) => setNewSkillPct(e.target.value)}
                    aria-label="New skill percentage"
                    title="Weight %"
                    className="w-11 rounded border border-slate-200 px-1 py-1 text-xs text-right tabular-nums focus:border-slate-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={addSkillYear}
                    aria-label="Add skill"
                    className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Projects controls inside the resume builder */}
          <div className="border-t border-slate-100 pt-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                <FolderKanban className="h-3.5 w-3.5 text-slate-600" />
                <span>Projects</span>
              </h2>
              <div className="flex items-center gap-2">
                {resumeData.projects.items.length >= 2 && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateResume({
                        ...resumeData,
                        projects: {
                          items: sortProjectsByTimeline(resumeData.projects.items),
                        },
                      })
                    }
                    className="text-[10.5px] font-medium text-blue-700 hover:text-blue-900"
                  >
                    Sort by date
                  </button>
                )}
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {resumeData.projects.items.length}
                  {detectedDomainsCount > 0 ? ` · ${detectedDomainsCount} ${detectedDomainsCount === 1 ? 'domain' : 'domains'}` : ''}
                </span>
              </div>
            </div>
            {resumeData.projects.items.length > 0 && (
              <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5">
                {resumeData.projects.items.map((proj, idx) => (
                  <div
                    key={`${proj.name ?? 'proj'}-${idx}`}
                    className="flex items-center justify-between gap-1.5 rounded border border-slate-200 bg-white/80 px-2 py-1 text-[11px]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setProjectsModalTab('manage');
                        setProjectsModalOpen(true);
                      }}
                      className="min-w-0 flex-1 truncate text-left text-slate-800 hover:text-slate-950"
                      title={proj.name || `Project ${idx + 1}`}
                    >
                      <span className="font-medium">{proj.name || `Project ${idx + 1}`}</span>
                      {(proj.dates || proj.domain) && (
                        <span className="ml-1 text-[10px] text-slate-400">
                          · {[proj.dates, proj.domain].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateResume({
                          ...resumeData,
                          projects: {
                            items: resumeData.projects.items.filter((_, i) => i !== idx),
                          },
                        })
                      }
                      aria-label={`Remove ${proj.name || `project ${idx + 1}`}`}
                      className="rounded p-0.5 text-slate-400 hover:text-red-700 shrink-0"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center gap-1.5">
              {onScanProjects && (
                <button
                  type="button"
                  onClick={() => {
                    const res = onScanProjects();
                    setProjectScanMsg(
                      res.found > 0
                        ? `Found ${res.found} project ${res.found === 1 ? 'entry' : 'entries'} in your document.`
                        : 'No project summary blocks found — use Add / Edit or Paste List.'
                    );
                  }}
                  title="Scan full uploaded resume for Project Summary or labeled project blocks"
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-800 hover:bg-slate-50"
                >
                  <ScanSearch className="h-3 w-3" />
                  <span>Scan Doc</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setProjectsModalTab('manage');
                  setProjectsModalOpen(true);
                }}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-800 hover:bg-slate-50"
              >
                <Plus className="h-3 w-3" />
                <span>Add / Edit</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setProjectsModalTab('paste');
                  setProjectsModalOpen(true);
                }}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-800 hover:bg-slate-50"
              >
                <ClipboardPaste className="h-3 w-3" />
                <span>Paste</span>
              </button>
            </div>
            {projectScanMsg && (
              <p className="text-[10.5px] leading-snug text-slate-600">
                {projectScanMsg}
              </p>
            )}
            <label className="flex items-start gap-2 pt-0.5 text-[11px] leading-snug text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={useSeparateProjectsPage}
                onChange={(e) =>
                  onChangeLayout({
                    ...layout,
                    separateProjectsPage: e.target.checked,
                    layoutVersion: 2,
                  })
                }
                className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              <span>
                Optional: put projects on a separate final page
              </span>
            </label>
          </div>

          <div className="border-t border-slate-100 pt-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-slate-900">
                Section order
              </h2>
              <button
                type="button"
                onClick={onResetLayout}
                className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </div>
            {renderDraggableList(
              layout.mainOrder.filter((k) => k !== 'other'),
              'main',
              isTwoCol ? 'Main column' : 'Page flow (top to bottom)'
            )}
            {isTwoCol &&
              renderDraggableList(
                layout.sidebarOrder.filter((k) => k !== 'other'),
                'sidebar',
                'Left sidebar column'
              )}
          </div>

          <div className="border-t border-slate-100 pt-5 space-y-4">
            <div>
              <p className="text-[11px] font-medium text-slate-600">
                Accent theme (3 curated groups)
              </p>
              <div className="mt-2 grid gap-1.5">
                {ACCENT_GROUPS.map((grp) => {
                  const active =
                    resolveAccentGroup(layout.accentColor).id === grp.id;
                  return (
                    <button
                      key={grp.id}
                      type="button"
                      title={grp.description}
                      aria-label={`Accent ${grp.label}`}
                      onClick={() =>
                        onChangeLayout({ ...layout, accentColor: grp.value })
                      }
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                        active
                          ? 'border-slate-900 bg-slate-900/[0.03] ring-1 ring-slate-900/15'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-[11.5px] font-semibold text-slate-900 leading-tight">
                          {grp.label}
                        </p>
                        <p className="mt-0.5 truncate text-[10px] text-slate-500">
                          {grp.description}
                        </p>
                      </div>
                      <span className="flex shrink-0 items-center gap-1">
                        <span
                          className="h-4 w-4 rounded-full border border-slate-300"
                          style={{ backgroundColor: grp.value }}
                        />
                        <span
                          className="h-4 w-4 rounded-full border border-slate-300"
                          style={{ backgroundColor: grp.secondary }}
                        />
                        <span
                          className="h-4 w-4 rounded-full border border-slate-300"
                          style={{ backgroundColor: grp.tintBg }}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-[11px] font-medium text-slate-600">
                  Page size
                </p>
                <div className="mt-1.5 flex rounded-md bg-slate-100 p-0.5">
                  {(['letter', 'a4'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() =>
                        onChangeLayout({ ...layout, pageSize: sz })
                      }
                      className={`flex-1 rounded py-1 text-[11px] font-medium uppercase ${
                        layout.pageSize === sz
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-medium text-slate-600">
                  Spacing
                </p>
                <select
                  value={layout.density}
                  onChange={(e) =>
                    onChangeLayout({
                      ...layout,
                      density: e.target.value as TemplateLayout['density'],
                    })
                  }
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 focus:border-slate-900 focus:outline-none"
                >
                  <option value="compact">Compact</option>
                  <option value="normal">Normal</option>
                  <option value="spacious">Spacious</option>
                </select>
              </div>
            </div>
          </div>
        </aside>

        {/* Live template preview + Executive Layout Wizard */}
        <div className="print-container overflow-x-auto pb-8">
          {supportsExecVisual && (
            <ExecutiveDesignWizard
              templateId={selectedTemplate}
              accentColor={layout.accentColor}
              hybridConfig={hybridCfg}
              sectionStyles={sectionStyles}
              detectedRoleCount={detectedRoles.length || detectedExp?.segments.length || 0}
              detectedRoles={detectedRoles}
              detectedSkillCount={skillYears.length}
              detectedDomainCount={detectedDomainsCount}
              experienceItems={resumeData.experience.items}
              roleGroups={resumeData.roleGroups ?? []}
              onChangeRoleGroups={(nextGroups) =>
                onUpdateResume({ ...resumeData, roleGroups: nextGroups })
              }
              onChangeHybridConfig={handleChangeHybridConfig}
              onChangeSectionStyles={handleChangeSectionStyles}
              onJumpToSkillsEditor={() =>
                skillsEditorRef.current?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'center',
                })
              }
            />
          )}
          <ResumePreviewSheet
            resumeData={resumeData}
            templateId={selectedTemplate}
            layout={layout}
            interactiveDrag
            onRequestPhotoUpload={
              supportsExecVisual ? () => photoInputRef.current?.click() : undefined
            }
            onRequestManageProjects={() => {
              setProjectsModalTab('paste');
              setProjectsModalOpen(true);
            }}
            onMoveSection={moveSection}
            onMoveSectionStep={moveSectionStep}
            onReorderProjects={reorderProjects}
            onUpdateKeyProjectsDisplay={(value) =>
              onUpdateResume({ ...resumeData, keyProjectsDisplay: value })
            }
            onToggleProjectsPage={(separate) =>
              onChangeLayout({
                ...layout,
                separateProjectsPage: separate,
                layoutVersion: 2,
              })
            }
          />
        </div>
      </div>

      <ProjectsManagerModal
        key={`${projectsModalOpen ? 'open' : 'closed'}-${projectsModalTab}`}
        open={projectsModalOpen}
        initialTab={projectsModalTab}
        projects={resumeData.projects.items}
        onClose={() => setProjectsModalOpen(false)}
        onSaveProjects={(nextProjects) =>
          onUpdateResume({
            ...resumeData,
            projects: { items: nextProjects },
          })
        }
      />
    </div>
  );
}
