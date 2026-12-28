import {
  resolveAccentGroup,
  type AccentGroup,
  type ResumeData,
  type TemplateLayout,
} from '@/src/types/resume';
import {
  buildHybridChartData,
  computeExperienceBreakdown,
  getRankedSkillYears,
  parseDateRange,
} from '@/src/lib/analytics';

export type SlideTopic =
  | 'summary-timeline'
  | 'customers-timeline'
  | 'key-projects'
  | 'skills-capabilities'
  | 'recognition-credentials';

export type SlideDesignId =
  // summary-timeline
  | 'hero-timeline'
  | 'split-profile'
  | 'editorial-arc'
  | 'kpi-banner'
  // customers-timeline
  | 'gantt-matrix'
  | 'engagement-cards'
  | 'chronology-track'
  | 'table-summary'
  // key-projects
  | 'project-grid'
  | 'spotlight-columns'
  | 'impact-rows'
  | 'hero-featured'
  // skills-capabilities
  | 'capability-tiles'
  | 'proficiency-bars'
  | 'matrix-grid'
  | 'pillar-cards'
  // recognition-credentials
  | 'split-credentials'
  | 'milestone-strip'
  | 'card-gallery'
  | 'compact-closing';

export interface SlideConfig {
  id: string;
  topic: SlideTopic;
  designId: SlideDesignId;
  title: string;
  subtitle: string;
  showPhoto: boolean;
  hideOrgNames: boolean;
}

export interface PptDeckConfig {
  slideCount: 2 | 3 | 4;
  accentHex: string;
  slides: SlideConfig[];
}

export interface TopicDefinition {
  id: SlideTopic;
  label: string;
  shortLabel: string;
  defaultTitle: string;
  defaultSubtitle: string;
  designs: Array<{
    id: SlideDesignId;
    name: string;
    caption: string;
  }>;
}

export const SLIDE_TOPICS: TopicDefinition[] = [
  {
    id: 'summary-timeline',
    label: 'Executive Summary & Timeline',
    shortLabel: 'Summary',
    defaultTitle: 'Executive Profile & Career Timeline',
    defaultSubtitle: 'Latest role focus, career span, and key milestones',
    designs: [
      { id: 'hero-timeline', name: 'Hero + Timeline', caption: 'Masthead, KPI strip & horizontal tenure bars' },
      { id: 'split-profile', name: 'Split Profile', caption: 'Left story + right role-group snapshot & photo' },
      { id: 'editorial-arc', name: 'Editorial Arc', caption: 'Clean white story + vertical milestone column' },
      { id: 'kpi-banner', name: 'Accent Banner', caption: 'Bold accent top bar + metric tiles & span' },
    ],
  },
  {
    id: 'customers-timeline',
    label: 'Customers / Engagements & Timelines',
    shortLabel: 'Timelines',
    defaultTitle: 'Experience & Engagement Timeline',
    defaultSubtitle: 'Recency-first roles, engagements, and tenure windows',
    designs: [
      { id: 'gantt-matrix', name: 'Timeline Bars', caption: 'Proportional horizontal duration bars across years' },
      { id: 'engagement-cards', name: '2×2 Cards', caption: 'Clean cards with period badge & key impact' },
      { id: 'chronology-track', name: 'Chronology Track', caption: 'Left-to-right connected milestone timeline' },
      { id: 'table-summary', name: 'Executive Table', caption: 'Compact structured rows with dates & scope' },
    ],
  },
  {
    id: 'key-projects',
    label: 'Key Projects & Outcomes',
    shortLabel: 'Key Projects',
    defaultTitle: 'Key Projects & Business Outcomes',
    defaultSubtitle: 'Selected high-impact initiatives relevant to this role',
    designs: [
      { id: 'project-grid', name: '2×2 Impact Grid', caption: 'Four project cards with highlighted outcomes' },
      { id: 'spotlight-columns', name: '3-Col Case Study', caption: 'Side-by-side executive project spotlights' },
      { id: 'impact-rows', name: 'Structured Rows', caption: 'Wide rows with stack pills & key results' },
      { id: 'hero-featured', name: 'Hero + Strip', caption: 'One flagship project featured + supporting strip' },
    ],
  },
  {
    id: 'skills-capabilities',
    label: 'Core Skills & Capabilities',
    shortLabel: 'Capabilities',
    defaultTitle: 'Core Capabilities & Technical Depth',
    defaultSubtitle: 'Grouped competencies and years of hands-on experience',
    designs: [
      { id: 'capability-tiles', name: 'Grouped Tiles', caption: '2-column capability cards with chips' },
      { id: 'proficiency-bars', name: 'Experience Bars', caption: 'Ranked horizontal bars by years + groups' },
      { id: 'matrix-grid', name: '3-Col Matrix', caption: 'Clean balanced competency columns' },
      { id: 'pillar-cards', name: '4-Pillar Deck', caption: 'Bold accent-topped strategic pillars' },
    ],
  },
  {
    id: 'recognition-credentials',
    label: 'Education, Credentials & Closing',
    shortLabel: 'Closing',
    defaultTitle: 'Education, Credentials & Contact',
    defaultSubtitle: 'Academic background, recognitions, and direct contact',
    designs: [
      { id: 'split-credentials', name: 'Split View', caption: 'Education left, credentials & honors right' },
      { id: 'milestone-strip', name: 'Card Strip', caption: 'Horizontal strip of degrees & recognitions' },
      { id: 'card-gallery', name: 'Gallery', caption: 'Balanced cards across credentials & awards' },
      { id: 'compact-closing', name: 'Closing Slide', caption: 'Executive contact card + concise credentials' },
    ],
  },
];

export function getTopicDefinition(topic: SlideTopic): TopicDefinition {
  return SLIDE_TOPICS.find((t) => t.id === topic) ?? SLIDE_TOPICS[0];
}

export function buildDefaultDeckConfig(
  slideCount: 2 | 3 | 4,
  accentHex: string,
  hasPhoto: boolean
): PptDeckConfig {
  const defaultOrder: SlideTopic[] = [
    'summary-timeline',
    'customers-timeline',
    'key-projects',
    'skills-capabilities',
  ];
  const slides: SlideConfig[] = defaultOrder.slice(0, slideCount).map((topic, idx) => {
    const def = getTopicDefinition(topic);
    return {
      id: `slide-${idx + 1}`,
      topic,
      designId: def.designs[0].id,
      title: def.defaultTitle,
      subtitle: def.defaultSubtitle,
      showPhoto: idx === 0 && hasPhoto,
      hideOrgNames: false,
    };
  });
  return {
    slideCount,
    accentHex,
    slides,
  };
}

export function updateSlideCount(
  current: PptDeckConfig,
  nextCount: 2 | 3 | 4,
  hasPhoto: boolean
): PptDeckConfig {
  if (nextCount === current.slides.length) {
    return { ...current, slideCount: nextCount };
  }
  if (nextCount < current.slides.length) {
    return {
      ...current,
      slideCount: nextCount,
      slides: current.slides.slice(0, nextCount),
    };
  }
  const unusedTopics = SLIDE_TOPICS.map((t) => t.id).filter(
    (tid) => !current.slides.some((s) => s.topic === tid)
  );
  const nextSlides = [...current.slides];
  while (nextSlides.length < nextCount) {
    const fallbackTopic =
      unusedTopics.shift() ??
      SLIDE_TOPICS[nextSlides.length % SLIDE_TOPICS.length].id;
    const def = getTopicDefinition(fallbackTopic);
    nextSlides.push({
      id: `slide-${nextSlides.length + 1}`,
      topic: fallbackTopic,
      designId: def.designs[0].id,
      title: def.defaultTitle,
      subtitle: def.defaultSubtitle,
      showPhoto: nextSlides.length === 0 && hasPhoto,
      hideOrgNames: false,
    });
  }
  return {
    ...current,
    slideCount: nextCount,
    slides: nextSlides,
  };
}

export interface DeckTimelineEntry {
  label: string;
  secondary: string;
  dates: string;
  startYear: number;
  endYear: number;
  years: number;
  highlight: string;
  color: string;
  isCurrent: boolean;
}

export interface DeckKpiMetric {
  label: string;
  value: string;
}

export interface DeckContentModel {
  accent: AccentGroup;
  name: string;
  headline: string;
  contactLine: string;
  summaryText: string;
  photoDataUrl?: string | null;
  totalYearsLabel: string;
  kpis: DeckKpiMetric[];
  minYear: number;
  maxYear: number;
  roleBars: Array<{ label: string; years: number; display: string; pct: number; color: string; note?: string }>;
  timelines: DeckTimelineEntry[];
  projects: ResumeData['projects']['items'];
  skillGroups: ResumeData['skills']['groups'];
  rankedSkills: Array<{ name: string; years: number; pct: number }>;
  education: ResumeData['education']['items'];
  certifications: ResumeData['certifications']['items'];
  awards: ResumeData['awards']['items'];
}

export function buildDeckContentModel(
  resume: ResumeData,
  layout: TemplateLayout,
  accentHexOverride?: string,
  hideOrgNames = false
): DeckContentModel {
  const accentHex = accentHexOverride || layout.accentColor;
  const accent = resolveAccentGroup(accentHex);
  const palette = accent.chartPalette;

  const expBreakdown = computeExperienceBreakdown(resume.experience.items, accentHex);
  const focusRole = layout.hybridConfig?.focusRole ?? null;
  const roleChart = buildHybridChartData('experience-role', resume, accentHex, focusRole);

  const parsedChartTotal =
    typeof roleChart.totalValue === 'number'
      ? roleChart.totalValue
      : Number.parseFloat(String(roleChart.totalValue ?? ''));
  const totalYearsNum =
    expBreakdown?.spanYears ??
    (Number.isFinite(parsedChartTotal) && parsedChartTotal > 0 ? parsedChartTotal : 0);
  const totalYearsLabel = totalYearsNum > 0 ? `${totalYearsNum}+ yrs` : '—';

  const skillCount = resume.skills.groups.reduce((s, g) => s + g.items.length, 0);
  const certCount = resume.certifications.items.length;

  // Never display Certifications: 0
  const kpis: DeckKpiMetric[] = [
    ...(totalYearsNum > 0 ? [{ label: 'Experience', value: `${totalYearsNum}+ yrs` }] : []),
    { label: 'Key Projects', value: String(resume.projects.items.length) },
    { label: 'Core Skills', value: String(skillCount) },
    ...(certCount > 0 ? [{ label: 'Certifications', value: String(certCount) }] : []),
  ];

  // Role-group tenure bars (recency-first from buildHybridChartData)
  const roleSource =
    roleChart.items.length > 0
      ? roleChart.items
      : (expBreakdown?.segments ?? []).slice(0, 5).map((seg, i) => ({
          label: hideOrgNames ? seg.role || 'Leadership Role' : seg.company || seg.role,
          value: seg.years,
          displayValue: `${seg.years} yrs`,
          color: palette[i % palette.length],
          sublabel: '',
        }));
  const maxRoleVal = Math.max(1, ...roleSource.map((r) => r.value));
  const roleBars = roleSource.slice(0, 5).map((r, i) => ({
    label: r.label,
    years: r.value,
    display: r.displayValue,
    pct: Math.max(14, Math.round((r.value / maxRoleVal) * 100)),
    color: palette[i % palette.length],
    note: r.sublabel || undefined,
  }));

  // Chronological timeline entries (recency-first)
  const rawTimelines: DeckTimelineEntry[] = resume.experience.items.map((item, idx) => {
    const parsed = parseDateRange(item.dates);
    const startYear = parsed?.startYear ?? new Date().getFullYear() - idx - 1;
    const endYear = parsed?.endYear ?? startYear + 1;
    const years = parsed?.years ?? 1;
    const companyText = item.company?.trim() || '';
    const roleText = item.role?.trim() || 'Key Role';
    const label = hideOrgNames ? roleText : companyText || roleText;
    const secondary = hideOrgNames
      ? item.location?.trim() || 'Engagement'
      : companyText && roleText
        ? roleText
        : item.location?.trim() || '';
    return {
      label,
      secondary,
      dates: item.dates?.trim() || `${startYear} – ${endYear}`,
      startYear,
      endYear,
      years,
      highlight: item.bullets[0]?.trim() || '',
      color: palette[idx % palette.length],
      isCurrent: Boolean(parsed?.isCurrent),
    };
  });

  rawTimelines.sort((a, b) => {
    if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
    if (b.endYear !== a.endYear) return b.endYear - a.endYear;
    if (b.years !== a.years) return b.years - a.years;
    return b.startYear - a.startYear;
  });

  const minYear =
    rawTimelines.length > 0
      ? Math.min(...rawTimelines.map((t) => t.startYear))
      : new Date().getFullYear() - 5;
  const maxYear =
    rawTimelines.length > 0
      ? Math.max(...rawTimelines.map((t) => t.endYear))
      : new Date().getFullYear();

  const rankedRaw = getRankedSkillYears(resume, 7);
  const maxSkillYears = Math.max(1, ...rankedRaw.map((s) => s.years));
  const rankedSkills = rankedRaw.map((s) => ({
    name: s.name,
    years: s.years,
    pct: Math.max(18, Math.round((s.years / maxSkillYears) * 100)),
  }));

  const contactLine = [
    resume.contact.email,
    resume.contact.phone,
    resume.contact.location,
    resume.contact.linkedin,
    resume.contact.website,
  ]
    .filter(Boolean)
    .join('  ·  ');

  return {
    accent,
    name: resume.contact.fullName?.trim() || 'Candidate Profile',
    headline: resume.contact.headline?.trim() || '',
    contactLine,
    summaryText: resume.summary.text?.trim() || '',
    photoDataUrl: resume.photoDataUrl,
    totalYearsLabel,
    kpis: kpis.slice(0, 4),
    minYear,
    maxYear: Math.max(maxYear, minYear + 1),
    roleBars,
    timelines: rawTimelines,
    projects: resume.projects.items,
    skillGroups: resume.skills.groups,
    rankedSkills,
    education: resume.education.items,
    certifications: resume.certifications.items,
    awards: resume.awards?.items ?? [],
  };
}
