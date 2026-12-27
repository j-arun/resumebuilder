import { useState } from 'react';
import {
  Award,
  BarChart3,
  Briefcase,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Cpu,
  FileText,
  FolderKanban,
  PieChart,
} from 'lucide-react';
import type {
  CredentialsDisplayStyle,
  ExecutiveHybridConfig,
  ExecutiveSectionStyles,
  ExperienceDisplayStyle,
  ExperienceItem,
  HeadingDecorationStyle,
  HybridChartSource,
  HybridChartType,
  ProjectsDisplayStyle,
  RoleExperienceGroup,
  SkillsDisplayStyle,
  SummaryDisplayStyle,
  TemplateId,
} from '@/src/types/resume';
import {
  getDefaultHybridConfigForTemplate,
  getDefaultSectionStylesForTemplate,
} from '@/src/types/resume';
import type { DetectedRoleOption } from '@/src/lib/analytics';
import { RoleGroupsWizard } from '@/src/components/RoleGroupsWizard';

type WizardTabId =
  | 'charts'
  | 'summary'
  | 'experience'
  | 'projects'
  | 'skills'
  | 'credentials';

const WIZARD_TABS: Array<{
  id: WizardTabId;
  label: string;
  icon: typeof BarChart3;
}> = [
  { id: 'charts', label: 'Charts', icon: PieChart },
  { id: 'summary', label: 'Summary', icon: FileText },
  { id: 'experience', label: 'Experience', icon: Briefcase },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'skills', label: 'Skills', icon: Cpu },
  { id: 'credentials', label: 'Education & Certs', icon: Award },
];

const CHART_SOURCES: Array<{ value: HybridChartSource; label: string }> = [
  { value: 'experience-role', label: 'Role-Specific Experience (by Role)' },
  { value: 'experience-timeline', label: 'Career Tenure Timeline (by Role)' },
  { value: 'experience-company', label: 'Experience (by Organization)' },
  { value: 'skills-pct', label: 'Core Technical Skills (% Weight)' },
  { value: 'skills-years', label: 'Core Technical Skills (Years)' },
  { value: 'skills-share', label: 'Technical Skills Share (%)' },
  { value: 'project-domains', label: 'Project Domains' },
];

const CHART_TYPES: Array<{ value: HybridChartType; label: string }> = [
  { value: 'timeline', label: 'Timeline' },
  { value: 'bar', label: 'Bar' },
  { value: 'pie', label: 'Pie' },
  { value: 'donut', label: 'Donut' },
];

interface ExecutiveDesignWizardProps {
  templateId: TemplateId;
  accentColor: string;
  hybridConfig: ExecutiveHybridConfig;
  sectionStyles: ExecutiveSectionStyles;
  detectedRoleCount: number;
  detectedRoles: DetectedRoleOption[];
  detectedSkillCount: number;
  detectedDomainCount: number;
  experienceItems?: ExperienceItem[];
  roleGroups?: RoleExperienceGroup[];
  onChangeRoleGroups?: (next: RoleExperienceGroup[]) => void;
  onChangeHybridConfig: (next: ExecutiveHybridConfig) => void;
  onChangeSectionStyles: (next: ExecutiveSectionStyles) => void;
  onJumpToSkillsEditor?: () => void;
}

export function ExecutiveDesignWizard({
  templateId,
  accentColor,
  hybridConfig,
  sectionStyles,
  detectedRoleCount,
  detectedRoles,
  detectedSkillCount,
  detectedDomainCount,
  experienceItems = [],
  roleGroups = [],
  onChangeRoleGroups,
  onChangeHybridConfig,
  onChangeSectionStyles,
  onJumpToSkillsEditor,
}: ExecutiveDesignWizardProps) {
  const [activeTab, setActiveTab] = useState<WizardTabId>('charts');
  const [expanded, setExpanded] = useState(true);

  const tabIdx = WIZARD_TABS.findIndex((t) => t.id === activeTab);

  const updateHybrid = (patch: Partial<ExecutiveHybridConfig>) => {
    onChangeHybridConfig({ ...hybridConfig, ...patch });
  };

  const updateStyles = (patch: Partial<ExecutiveSectionStyles>) => {
    onChangeSectionStyles({ ...sectionStyles, ...patch });
  };

  const handleResetDefaults = () => {
    onChangeHybridConfig(getDefaultHybridConfigForTemplate(templateId));
    onChangeSectionStyles(getDefaultSectionStylesForTemplate(templateId));
  };

  const OptionCard = ({
    selected,
    title,
    caption,
    onClick,
    children,
  }: {
    selected: boolean;
    title: string;
    caption: string;
    onClick: () => void;
    children: React.ReactNode;
  }) => (
    <button
      type="button"
      onClick={onClick}
      className={`group flex flex-col rounded-lg border p-3 text-left transition-all ${
        selected
          ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900'
          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
      }`}
    >
      <div className="mb-2.5 h-[62px] w-full overflow-hidden rounded border border-slate-200/80 bg-white p-2">
        {children}
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-900">{title}</span>
        {selected && (
          <span
            className="h-2 w-2 rounded-full shrink-0"
            style={{ backgroundColor: accentColor }}
          />
        )}
      </div>
      <span className="mt-0.5 text-[11px] leading-snug text-slate-500">
        {caption}
      </span>
    </button>
  );

  return (
    <section className="no-print mb-5 rounded-2xl border glass-panel overflow-hidden">
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/70 px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-xs font-semibold text-slate-900">
            Executive Layout Wizard
          </h2>
          <p className="text-[11px] text-slate-500 tabular-nums">
            Step {tabIdx + 1} of {WIZARD_TABS.length} · Found {detectedRoleCount}{' '}
            dated roles, {detectedSkillCount} tracked skills, and{' '}
            {detectedDomainCount} project domains
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="rounded-md px-2.5 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            Reset defaults
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
          >
            <span>{expanded ? 'Hide wizard' : 'Customize sections'}</span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-4 space-y-4">
          {/* Wizard Stepper Tabs */}
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/70 bg-slate-200/45 p-1 backdrop-blur-md">
            {WIZARD_TABS.map((tab, idx) => {
              const Icon = tab.icon;
              const isActive = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex flex-1 min-w-[96px] items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {idx + 1}. {tab.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Step 1: Charts */}
          {activeTab === 'charts' && (
            <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900">
                    Left visual chart
                  </span>
                  <span className="text-[10.5px] text-slate-500">
                    Default: Role-Specific
                  </span>
                </div>
                <select
                  value={hybridConfig.leftSource}
                  onChange={(e) =>
                    updateHybrid({
                      leftSource: e.target.value as HybridChartSource,
                    })
                  }
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none"
                >
                  {CHART_SOURCES.map((src) => (
                    <option key={src.value} value={src.value}>
                      {src.label}
                    </option>
                  ))}
                </select>
                {(hybridConfig.leftSource === 'experience-role' ||
                  hybridConfig.leftSource === 'experience-timeline') &&
                  detectedRoles.length > 0 && (
                    <div className="space-y-1">
                      <label className="block text-[10.5px] font-medium text-slate-600">
                        Career role focus (detected from resume / groups)
                      </label>
                      <select
                        value={hybridConfig.focusRole || ''}
                        onChange={(e) =>
                          updateHybrid({
                            focusRole: e.target.value || null,
                          })
                        }
                        className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none"
                      >
                        <option value="">
                          All role groups ({detectedRoles.length})
                        </option>
                        {detectedRoles.map((r) => (
                          <option key={r.key} value={r.role}>
                            {r.role} — {r.years === 1 ? '1 yr' : `${r.years} yrs`} ({r.pct}%)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                <div className="grid grid-cols-4 gap-1 rounded-md bg-slate-200/70 p-0.5">
                  {CHART_TYPES.map((ct) => (
                    <button
                      key={ct.value}
                      type="button"
                      onClick={() => updateHybrid({ leftChartType: ct.value })}
                      className={`rounded py-1 text-[11px] font-medium transition-colors ${
                        hybridConfig.leftChartType === ct.value
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {ct.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900">
                    Right visual chart
                  </span>
                  <span className="text-[10.5px] text-slate-500">
                    Default: Skills Pie
                  </span>
                </div>
                <select
                  value={hybridConfig.rightSource}
                  onChange={(e) =>
                    updateHybrid({
                      rightSource: e.target.value as HybridChartSource,
                    })
                  }
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none"
                >
                  {CHART_SOURCES.map((src) => (
                    <option key={src.value} value={src.value}>
                      {src.label}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-4 gap-1 rounded-md bg-slate-200/70 p-0.5">
                  {CHART_TYPES.map((ct) => (
                    <button
                      key={ct.value}
                      type="button"
                      onClick={() => updateHybrid({ rightChartType: ct.value })}
                      className={`rounded py-1 text-[11px] font-medium transition-colors ${
                        hybridConfig.rightChartType === ct.value
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {ct.label}
                    </button>
                  ))}
                </div>
                {onJumpToSkillsEditor && (
                  <button
                    type="button"
                    onClick={onJumpToSkillsEditor}
                    className="text-[11px] font-medium text-blue-700 hover:text-blue-800"
                  >
                    Edit skill years &amp; % weights in left panel →
                  </button>
                )}
              </div>
            </div>

            {onChangeRoleGroups &&
              (hybridConfig.leftSource === 'experience-role' ||
                hybridConfig.leftSource === 'experience-timeline' ||
                hybridConfig.rightSource === 'experience-role' ||
                hybridConfig.rightSource === 'experience-timeline') && (
                <RoleGroupsWizard
                  experienceItems={experienceItems}
                  roleGroups={roleGroups}
                  accentColor={accentColor}
                  onChangeRoleGroups={onChangeRoleGroups}
                />
              )}
            </div>
          )}

          {/* Step 2: Summary */}
          {activeTab === 'summary' && (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50/60 px-3 py-2">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-[11px] font-medium text-slate-700">
                    Section headings (consistent across resume):
                  </span>
                  <div className="flex rounded-md bg-slate-200/70 p-0.5">
                    {(
                      [
                        { id: 'clean', label: 'No underline' },
                        { id: 'rail', label: 'Accent bar' },
                        { id: 'underline', label: 'Hairline' },
                      ] as Array<{ id: HeadingDecorationStyle; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateStyles({ headingStyle: opt.id })}
                        className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          sectionStyles.headingStyle === opt.id
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sectionStyles.showIcons}
                    onChange={(e) =>
                      updateStyles({ showIcons: e.target.checked })
                    }
                    className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                  />
                  <span>Show section icons</span>
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <OptionCard
                  selected={sectionStyles.summaryStyle === 'clean'}
                  title="Clean Editorial"
                  caption="Open narrative paragraph with no box or underline"
                  onClick={() =>
                    updateStyles({ summaryStyle: 'clean' as SummaryDisplayStyle })
                  }
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1">
                      <span
                        className="h-2 w-2 rounded-sm"
                        style={{ backgroundColor: accentColor }}
                      />
                      <span className="h-1.5 w-14 rounded-sm bg-slate-800" />
                    </div>
                    <div className="space-y-1">
                      <div className="h-1.5 w-full rounded-sm bg-slate-200" />
                      <div className="h-1.5 w-[92%] rounded-sm bg-slate-200" />
                      <div className="h-1.5 w-[78%] rounded-sm bg-slate-200" />
                    </div>
                  </div>
                </OptionCard>

                <OptionCard
                  selected={sectionStyles.summaryStyle === 'card'}
                  title="Grouped Brief Card"
                  caption="Soft framed summary block with quick profile facts"
                  onClick={() =>
                    updateStyles({ summaryStyle: 'card' as SummaryDisplayStyle })
                  }
                >
                  <div className="h-full rounded border border-slate-200 bg-slate-50 p-1.5 flex flex-col justify-between">
                    <div className="space-y-1">
                      <div className="h-1.5 w-full rounded-sm bg-slate-300" />
                      <div className="h-1.5 w-[84%] rounded-sm bg-slate-300" />
                    </div>
                    <div className="flex gap-2 pt-1 border-t border-slate-200">
                      <span className="h-1.5 w-10 rounded-sm bg-slate-400" />
                      <span className="h-1.5 w-10 rounded-sm bg-slate-400" />
                    </div>
                  </div>
                </OptionCard>

                <OptionCard
                  selected={sectionStyles.summaryStyle === 'split'}
                  title="Split Highlights"
                  caption="Summary left with key strengths grouped on the right"
                  onClick={() =>
                    updateStyles({ summaryStyle: 'split' as SummaryDisplayStyle })
                  }
                >
                  <div className="grid h-full grid-cols-[1.5fr_1fr] gap-2">
                    <div className="space-y-1.5 pt-0.5">
                      <div className="h-1.5 w-full rounded-sm bg-slate-300" />
                      <div className="h-1.5 w-[88%] rounded-sm bg-slate-200" />
                      <div className="h-1.5 w-[75%] rounded-sm bg-slate-200" />
                    </div>
                    <div className="border-l border-slate-200 pl-2 space-y-1.5 pt-0.5">
                      <div className="h-1.5 w-full rounded-sm bg-slate-400" />
                      <div className="h-1.5 w-[85%] rounded-sm bg-slate-300" />
                      <div className="h-1.5 w-[70%] rounded-sm bg-slate-300" />
                    </div>
                  </div>
                </OptionCard>
              </div>
            </div>
          )}

          {/* Step 3: Experience */}
          {activeTab === 'experience' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <OptionCard
                selected={sectionStyles.experienceStyle === 'classic'}
                title="Standard List"
                caption="Clean role titles, dates right-aligned, crisp bullets"
                onClick={() =>
                  updateStyles({
                    experienceStyle: 'classic' as ExperienceDisplayStyle,
                  })
                }
              >
                <div className="space-y-2">
                  <div className="space-y-1">
                    <div className="flex justify-between">
                      <span className="h-1.5 w-20 rounded-sm bg-slate-800" />
                      <span className="h-1.5 w-10 rounded-sm bg-slate-300" />
                    </div>
                    <div className="h-1 w-[90%] rounded-sm bg-slate-200" />
                    <div className="h-1 w-[75%] rounded-sm bg-slate-200" />
                  </div>
                  <div className="flex justify-between pt-0.5">
                    <span className="h-1.5 w-16 rounded-sm bg-slate-700" />
                    <span className="h-1.5 w-9 rounded-sm bg-slate-300" />
                  </div>
                </div>
              </OptionCard>

              <OptionCard
                selected={sectionStyles.experienceStyle === 'timeline'}
                title="Vertical Timeline"
                caption="Connected career milestone nodes with clear tenure dates"
                onClick={() =>
                  updateStyles({
                    experienceStyle: 'timeline' as ExperienceDisplayStyle,
                  })
                }
              >
                <div className="relative pl-3 space-y-2">
                  <span className="absolute left-[4px] top-1 bottom-1 w-px bg-slate-300" />
                  {[0, 1].map((i) => (
                    <div key={i} className="relative space-y-1">
                      <span
                        className="absolute -left-[11px] top-0.5 h-2 w-2 rounded-full"
                        style={{ backgroundColor: i === 0 ? accentColor : '#94a3b8' }}
                      />
                      <div className="flex justify-between">
                        <span className="h-1.5 w-20 rounded-sm bg-slate-800" />
                        <span className="h-1.5 w-8 rounded-sm bg-slate-300" />
                      </div>
                      <div className="h-1 w-[86%] rounded-sm bg-slate-200" />
                    </div>
                  ))}
                </div>
              </OptionCard>

              <OptionCard
                selected={sectionStyles.experienceStyle === 'cards'}
                title="Role Cards"
                caption="Structured executive cards separating each company"
                onClick={() =>
                  updateStyles({
                    experienceStyle: 'cards' as ExperienceDisplayStyle,
                  })
                }
              >
                <div className="space-y-1.5">
                  {[0, 1].map((i) => (
                    <div
                      key={i}
                      className="rounded border border-slate-200 bg-slate-50 px-1.5 py-1 space-y-1"
                    >
                      <div className="flex justify-between">
                        <span className="h-1.5 w-16 rounded-sm bg-slate-800" />
                        <span className="h-1.5 w-8 rounded-sm bg-slate-300" />
                      </div>
                      <div className="h-1 w-[88%] rounded-sm bg-slate-300" />
                    </div>
                  ))}
                </div>
              </OptionCard>
            </div>
          )}

          {/* Step 4: Projects */}
          {activeTab === 'projects' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <OptionCard
                selected={sectionStyles.projectsStyle === 'classic'}
                title="Standard List"
                caption="Single-column entries with stack and outcome bullets"
                onClick={() =>
                  updateStyles({
                    projectsStyle: 'classic' as ProjectsDisplayStyle,
                  })
                }
              >
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="h-1.5 w-24 rounded-sm bg-slate-800" />
                    <span className="h-1.5 w-10 rounded-sm bg-slate-300" />
                  </div>
                  <div
                    className="h-1 w-20 rounded-sm opacity-70"
                    style={{ backgroundColor: accentColor }}
                  />
                  <div className="h-1 w-full rounded-sm bg-slate-200" />
                  <div className="h-1 w-[80%] rounded-sm bg-slate-200" />
                </div>
              </OptionCard>

              <OptionCard
                selected={sectionStyles.projectsStyle === 'grid'}
                title="Two-Column Cards"
                caption="Balanced executive showcase cards side by side"
                onClick={() =>
                  updateStyles({
                    projectsStyle: 'grid' as ProjectsDisplayStyle,
                  })
                }
              >
                <div className="grid h-full grid-cols-2 gap-1.5">
                  {[0, 1].map((i) => (
                    <div
                      key={i}
                      className="rounded border border-slate-200 bg-slate-50 p-1.5 space-y-1"
                    >
                      <div className="h-1.5 w-12 rounded-sm bg-slate-800" />
                      <div className="h-1 w-full rounded-sm bg-slate-200" />
                      <div className="h-1 w-[75%] rounded-sm bg-slate-200" />
                    </div>
                  ))}
                </div>
              </OptionCard>

              <OptionCard
                selected={sectionStyles.projectsStyle === 'case-study'}
                title="Case-Study Strip"
                caption="Approach on the left, measurable outcomes highlighted right"
                onClick={() =>
                  updateStyles({
                    projectsStyle: 'case-study' as ProjectsDisplayStyle,
                  })
                }
              >
                <div className="rounded border border-slate-200 p-1.5 h-full flex flex-col justify-between">
                  <div className="h-1.5 w-20 rounded-sm bg-slate-800" />
                  <div className="grid grid-cols-[1.3fr_1fr] gap-1.5 pt-1">
                    <div className="space-y-1">
                      <div className="h-1 w-full rounded-sm bg-slate-200" />
                      <div className="h-1 w-[80%] rounded-sm bg-slate-200" />
                    </div>
                    <div className="rounded bg-slate-100 p-1 space-y-1">
                      <div
                        className="h-1 w-full rounded-sm opacity-80"
                        style={{ backgroundColor: accentColor }}
                      />
                      <div className="h-1 w-3/4 rounded-sm bg-slate-300" />
                    </div>
                  </div>
                </div>
              </OptionCard>
            </div>
          )}

          {/* Step 5: Skills */}
          {activeTab === 'skills' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <OptionCard
                selected={sectionStyles.skillsStyle === 'grouped'}
                title="Grouped Matrix"
                caption="Clean category rows separated by crisp middle dots"
                onClick={() =>
                  updateStyles({ skillsStyle: 'grouped' as SkillsDisplayStyle })
                }
              >
                <div className="space-y-2 pt-0.5">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="flex items-center gap-1.5">
                      <span className="h-1.5 w-12 rounded-sm bg-slate-800 shrink-0" />
                      <span className="h-1.5 flex-1 rounded-sm bg-slate-200" />
                    </div>
                  ))}
                </div>
              </OptionCard>

              <OptionCard
                selected={sectionStyles.skillsStyle === 'bars'}
                title="Visual Bars"
                caption="Categories with inline experience & weight bars"
                onClick={() =>
                  updateStyles({ skillsStyle: 'bars' as SkillsDisplayStyle })
                }
              >
                <div className="space-y-2 pt-0.5">
                  {[85, 65, 48].map((w, i) => (
                    <div key={i} className="flex items-center gap-1.5">
                      <span className="h-1.5 w-10 rounded-sm bg-slate-700 shrink-0" />
                      <div className="h-2 flex-1 rounded-sm bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-sm"
                          style={{ width: `${w}%`, backgroundColor: accentColor }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </OptionCard>

              <OptionCard
                selected={sectionStyles.skillsStyle === 'tiles'}
                title="Category Tiles"
                caption="Structured multi-column grid tiles for quick scanning"
                onClick={() =>
                  updateStyles({ skillsStyle: 'tiles' as SkillsDisplayStyle })
                }
              >
                <div className="grid h-full grid-cols-2 gap-1.5">
                  {[0, 1].map((i) => (
                    <div
                      key={i}
                      className="rounded border border-slate-200 bg-slate-50 p-1.5 space-y-1"
                    >
                      <span
                        className="block h-1.5 w-10 rounded-sm"
                        style={{ backgroundColor: accentColor }}
                      />
                      <span className="block h-1 w-full rounded-sm bg-slate-300" />
                      <span className="block h-1 w-[70%] rounded-sm bg-slate-200" />
                    </div>
                  ))}
                </div>
              </OptionCard>
            </div>
          )}

          {/* Step 6: Education & Certifications */}
          {activeTab === 'credentials' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <OptionCard
                selected={sectionStyles.credentialsStyle === 'classic'}
                title="Clean List"
                caption="Simple stacked degrees and certifications"
                onClick={() =>
                  updateStyles({
                    credentialsStyle: 'classic' as CredentialsDisplayStyle,
                  })
                }
              >
                <div className="space-y-2 pt-0.5">
                  {[0, 1].map((i) => (
                    <div key={i} className="space-y-1">
                      <span className="block h-1.5 w-24 rounded-sm bg-slate-800" />
                      <span className="block h-1 w-20 rounded-sm bg-slate-300" />
                    </div>
                  ))}
                </div>
              </OptionCard>

              <OptionCard
                selected={sectionStyles.credentialsStyle === 'split-grid'}
                title="Two-Column Cards"
                caption="Framed cards with crisp degree & award icons"
                onClick={() =>
                  updateStyles({
                    credentialsStyle: 'split-grid' as CredentialsDisplayStyle,
                  })
                }
              >
                <div className="grid h-full grid-cols-2 gap-1.5">
                  {[0, 1].map((i) => (
                    <div
                      key={i}
                      className="rounded border border-slate-200 bg-slate-50 p-1.5 space-y-1"
                    >
                      <div className="flex items-center gap-1">
                        <span
                          className="h-2 w-2 rounded-sm shrink-0"
                          style={{ backgroundColor: accentColor }}
                        />
                        <span className="h-1.5 flex-1 rounded-sm bg-slate-800" />
                      </div>
                      <span className="block h-1 w-3/4 rounded-sm bg-slate-300" />
                    </div>
                  ))}
                </div>
              </OptionCard>

              <OptionCard
                selected={sectionStyles.credentialsStyle === 'rows'}
                title="Icon Rows"
                caption="Bordered compact strips with dates aligned right"
                onClick={() =>
                  updateStyles({
                    credentialsStyle: 'rows' as CredentialsDisplayStyle,
                  })
                }
              >
                <div className="space-y-1.5 pt-0.5">
                  {[0, 1].map((i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-1.5 rounded border border-slate-200 px-1.5 py-1"
                    >
                      <div className="flex items-center gap-1">
                        <span
                          className="h-2 w-2 rounded-sm"
                          style={{ backgroundColor: accentColor }}
                        />
                        <span className="h-1.5 w-16 rounded-sm bg-slate-800" />
                      </div>
                      <span className="h-1.5 w-7 rounded-sm bg-slate-300" />
                    </div>
                  ))}
                </div>
              </OptionCard>
            </div>
          )}

          {/* Bottom step navigation */}
          <div className="flex items-center justify-between border-t border-slate-100 pt-3">
            <button
              type="button"
              disabled={tabIdx <= 0}
              onClick={() => setActiveTab(WIZARD_TABS[Math.max(0, tabIdx - 1)].id)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              disabled={tabIdx >= WIZARD_TABS.length - 1}
              onClick={() =>
                setActiveTab(
                  WIZARD_TABS[Math.min(WIZARD_TABS.length - 1, tabIdx + 1)].id
                )
              }
              className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-1 text-[11px] font-medium text-white hover:bg-slate-800 disabled:opacity-40"
            >
              <span>Next section</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
