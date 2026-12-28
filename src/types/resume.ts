import { z } from 'zod';

export type SectionKey =
  | 'contact'
  | 'summary'
  | 'skills'
  | 'experience'
  | 'projects'
  | 'education'
  | 'certifications'
  | 'awards'
  | 'other';

export const SECTION_ORDER: SectionKey[] = [
  'contact',
  'summary',
  'skills',
  'experience',
  'projects',
  'education',
  'certifications',
  'awards',
  'other',
];

export const SECTION_META: Record<
  SectionKey,
  { label: string; shortLabel: string; description: string }
> = {
  contact: {
    label: 'Contact',
    shortLabel: 'Contact',
    description: 'Name, headline, email, phone, location, and links',
  },
  summary: {
    label: 'Summary',
    shortLabel: 'Summary',
    description: '3–4 line career profile grounded in the resume text',
  },
  skills: {
    label: 'Skills',
    shortLabel: 'Skills',
    description: 'Deduplicated skills organized into clear groups',
  },
  experience: {
    label: 'Experience',
    shortLabel: 'Experience',
    description: 'Roles with company, dates, location, and 3–5 action bullets',
  },
  projects: {
    label: 'Key Projects',
    shortLabel: 'Key Projects',
    description: 'Curated role-relevant projects (name, domain, role, stack, outcomes)',
  },
  education: {
    label: 'Education',
    shortLabel: 'Education',
    description: 'Degrees, institutions, dates, locations, and honors',
  },
  certifications: {
    label: 'Certifications',
    shortLabel: 'Certifications',
    description: 'Formal certifications, licenses, issuers, dates, and credential IDs',
  },
  awards: {
    label: 'Awards & Recognition',
    shortLabel: 'Awards',
    description: 'Awards, honors, commendations, issuers, dates, and details',
  },
  other: {
    label: 'Other',
    shortLabel: 'Other',
    description: 'Awards, publications, volunteering, languages, and extras',
  },
};

const nullableStr = z
  .string()
  .nullable()
  .optional()
  .transform((v) => {
    if (v === undefined || v === null) return null;
    const trimmed = v.trim();
    return trimmed.length === 0 ? null : trimmed;
  });

const strList = z
  .array(z.string())
  .optional()
  .default([])
  .transform((arr) =>
    arr
      .map((s) => s.trim())
      .filter((s) => s.length > 0)
  );

export const ContactSchema = z.object({
  fullName: nullableStr,
  headline: nullableStr,
  email: nullableStr,
  phone: nullableStr,
  location: nullableStr,
  linkedin: nullableStr,
  github: nullableStr,
  website: nullableStr,
  otherLinks: strList,
});

export const SummarySchema = z.object({
  text: nullableStr,
});

export const SkillGroupSchema = z.object({
  category: z.string().min(1),
  items: strList,
});

export const SkillsSchema = z.object({
  groups: z.array(SkillGroupSchema).default([]),
});

export const ExperienceItemSchema = z.object({
  company: nullableStr,
  role: nullableStr,
  dates: nullableStr,
  location: nullableStr,
  bullets: strList,
});

export const ExperienceSchema = z.object({
  items: z.array(ExperienceItemSchema).default([]),
});

export const ProjectItemSchema = z.object({
  name: nullableStr,
  domain: nullableStr,
  role: nullableStr,
  dates: nullableStr,
  techStack: strList,
  responsibilities: strList,
  outcomes: strList,
});

export const ProjectsSchema = z.object({
  items: z.array(ProjectItemSchema).default([]),
});

export const EducationItemSchema = z.object({
  institution: nullableStr,
  degree: nullableStr,
  dates: nullableStr,
  location: nullableStr,
  details: strList,
});

export const EducationSchema = z.object({
  items: z.array(EducationItemSchema).default([]),
});

export const CertificationItemSchema = z.object({
  name: nullableStr,
  issuer: nullableStr,
  date: nullableStr,
  credentialId: nullableStr,
});

export const CertificationsSchema = z.object({
  items: z.array(CertificationItemSchema).default([]),
});

export const AwardItemSchema = z.object({
  title: nullableStr,
  issuer: nullableStr,
  date: nullableStr,
  details: nullableStr,
});

export const AwardsSchema = z.object({
  items: z.array(AwardItemSchema).default([]),
});

export const OtherItemSchema = z.object({
  title: nullableStr,
  items: strList,
});

export const OtherSchema = z.object({
  items: z.array(OtherItemSchema).default([]),
});

export const SECTION_SCHEMAS: Record<SectionKey, z.ZodTypeAny> = {
  contact: ContactSchema,
  summary: SummarySchema,
  skills: SkillsSchema,
  experience: ExperienceSchema,
  projects: ProjectsSchema,
  education: EducationSchema,
  certifications: CertificationsSchema,
  awards: AwardsSchema,
  other: OtherSchema,
};

export type ContactData = z.output<typeof ContactSchema>;
export type SummaryData = z.output<typeof SummarySchema>;
export type SkillGroup = z.output<typeof SkillGroupSchema>;
export type SkillsData = z.output<typeof SkillsSchema>;
export type ExperienceItem = z.output<typeof ExperienceItemSchema>;
export type ExperienceData = z.output<typeof ExperienceSchema>;
export type ProjectItem = z.output<typeof ProjectSchemaType>;
const ProjectSchemaType = ProjectItemSchema;
export type ProjectsData = z.output<typeof ProjectsSchema>;
export type EducationItem = z.output<typeof EducationItemSchema>;
export type EducationData = z.output<typeof EducationSchema>;
export type CertificationItem = z.output<typeof CertificationItemSchema>;
export type CertificationsData = z.output<typeof CertificationsSchema>;
export type AwardItem = z.output<typeof AwardItemSchema>;
export type AwardsData = z.output<typeof AwardsSchema>;
export type OtherItem = z.output<typeof OtherItemSchema>;
export type OtherData = z.output<typeof OtherSchema>;

export interface RoleExperienceGroup {
  id: string;
  label: string;
  experienceIndices: number[];
  roleTitles?: string[];
  note?: string;
}

export interface ResumeData {
  contact: ContactData;
  summary: SummaryData;
  skills: SkillsData;
  experience: ExperienceData;
  projects: ProjectsData;
  education: EducationData;
  certifications: CertificationsData;
  awards: AwardsData;
  other: OtherData;
  photoDataUrl?: string | null;
  skillYears?: SkillExperienceEntry[];
  roleGroups?: RoleExperienceGroup[];
  keyProjectsDisplay?: string | null;
}

export interface SkillExperienceEntry {
  name: string;
  years: number;
  pct?: number;
}

export function createEmptyResumeData(): ResumeData {
  return {
    contact: {
      fullName: null,
      headline: null,
      email: null,
      phone: null,
      location: null,
      linkedin: null,
      github: null,
      website: null,
      otherLinks: [],
    },
    summary: { text: null },
    skills: { groups: [] },
    experience: { items: [] },
    projects: { items: [] },
    education: { items: [] },
    certifications: { items: [] },
    awards: { items: [] },
    other: { items: [] },
  };
}

/**
 * Safely hydrates older saved resumes (from IndexedDB or imported JSON)
 * that predate newer sections such as `awards`.
 */
export function normalizeResumeData(
  raw: Partial<ResumeData> | ResumeData
): ResumeData {
  const empty = createEmptyResumeData();
  return {
    ...empty,
    ...raw,
    contact: { ...empty.contact, ...(raw.contact ?? {}) },
    summary: { ...empty.summary, ...(raw.summary ?? {}) },
    skills: {
      groups: Array.isArray(raw.skills?.groups) ? raw.skills.groups : [],
    },
    experience: {
      items: Array.isArray(raw.experience?.items) ? raw.experience.items : [],
    },
    projects: {
      items: Array.isArray(raw.projects?.items)
        ? raw.projects.items.map((p) => ({ ...p, dates: p?.dates ?? null }))
        : [],
    },
    education: {
      items: Array.isArray(raw.education?.items) ? raw.education.items : [],
    },
    certifications: {
      items: Array.isArray(raw.certifications?.items)
        ? raw.certifications.items
        : [],
    },
    awards: {
      items: Array.isArray(raw.awards?.items) ? raw.awards.items : [],
    },
    other: {
      items: Array.isArray(raw.other?.items) ? raw.other.items : [],
    },
  };
}

export function normalizeSectionStatuses(
  raw?: Partial<Record<SectionKey, SectionProcessState>> | null
): Record<SectionKey, SectionProcessState> {
  const base = createInitialSectionStatuses();
  if (!raw) return base;
  for (const key of SECTION_ORDER) {
    if (raw[key]) {
      const merged = { ...base[key], ...raw[key] };
      if (merged.status === 'running' || merged.status === 'retrying') {
        merged.status = 'idle';
        merged.startedAt = undefined;
        if (!merged.error) {
          merged.error = 'Previous run was interrupted — ready to re-run.';
        }
      }
      base[key] = merged;
    }
  }
  return base;
}

export interface RawSectionBlock {
  id: string;
  sectionKey: SectionKey;
  heading: string;
  text: string;
  order: number;
}

export type SectionRunStatus = 'idle' | 'running' | 'retrying' | 'done' | 'error';

export interface SectionProcessState {
  status: SectionRunStatus;
  attempts: number;
  error: string | null;
  rawResponse: string | null;
  updatedAt: number | null;
  startedAt?: number | null;
  durationMs?: number | null;
}

export function createInitialSectionStatuses(): Record<SectionKey, SectionProcessState> {
  return SECTION_ORDER.reduce(
    (acc, key) => {
      acc[key] = {
        status: 'idle',
        attempts: 0,
        error: null,
        rawResponse: null,
        updatedAt: null,
        startedAt: null,
        durationMs: null,
      };
      return acc;
    },
    {} as Record<SectionKey, SectionProcessState>
  );
}

export type TemplateId =
  | 'classic'
  | 'modern'
  | 'executive'
  | 'technical'
  | 'minimal'
  | 'executive-visual'
  | 'executive-boardroom'
  | 'executive-hybrid';

export type TemplateCategory = 'standard' | 'executive-visual';

export interface TemplateDefinition {
  id: TemplateId;
  category: TemplateCategory;
  name: string;
  subtitle: string;
  twoColumn: boolean;
  supportsPhotoAndCharts: boolean;
  defaultAccent: string;
  defaultMainOrder: SectionKey[];
  defaultSidebarOrder: SectionKey[];
}

export const BODY_SECTIONS: SectionKey[] = [
  'summary',
  'skills',
  'experience',
  'projects',
  'education',
  'certifications',
  'awards',
  'other',
];

export const TEMPLATE_DEFINITIONS: TemplateDefinition[] = [
  {
    id: 'classic',
    category: 'standard',
    name: 'Classic',
    subtitle: 'ATS-friendly single column with editorial serif typography',
    twoColumn: false,
    supportsPhotoAndCharts: false,
    defaultAccent: '#111827',
    defaultMainOrder: [
      'summary',
      'experience',
      'projects',
      'education',
      'skills',
      'certifications',
      'awards',
    ],
    defaultSidebarOrder: [],
  },
  {
    id: 'modern',
    category: 'standard',
    name: 'Modern',
    subtitle: 'Two-column layout with tinted sidebar for skills and details',
    twoColumn: true,
    supportsPhotoAndCharts: false,
    defaultAccent: '#1e3a8a',
    defaultMainOrder: ['summary', 'experience', 'projects'],
    defaultSidebarOrder: ['skills', 'education', 'certifications', 'awards'],
  },
  {
    id: 'executive',
    category: 'standard',
    name: 'Executive',
    subtitle: 'Commanding serif masthead with balanced rules and wide measure',
    twoColumn: false,
    supportsPhotoAndCharts: false,
    defaultAccent: '#0f4c5c',
    defaultMainOrder: [
      'summary',
      'experience',
      'projects',
      'education',
      'certifications',
      'awards',
      'skills',
    ],
    defaultSidebarOrder: [],
  },
  {
    id: 'technical',
    category: 'standard',
    name: 'Technical',
    subtitle: 'Skills-first layout with crisp monospace metadata and stack lines',
    twoColumn: false,
    supportsPhotoAndCharts: false,
    defaultAccent: '#0f4c5c',
    defaultMainOrder: [
      'summary',
      'skills',
      'projects',
      'experience',
      'education',
      'certifications',
      'awards',
    ],
    defaultSidebarOrder: [],
  },
  {
    id: 'minimal',
    category: 'standard',
    name: 'Minimal',
    subtitle: 'Clean Swiss spacing with restrained hairline hierarchy',
    twoColumn: false,
    supportsPhotoAndCharts: false,
    defaultAccent: '#111827',
    defaultMainOrder: [
      'summary',
      'experience',
      'skills',
      'projects',
      'education',
      'certifications',
      'awards',
    ],
    defaultSidebarOrder: [],
  },
  {
    id: 'executive-visual',
    category: 'executive-visual',
    name: 'Executive Brief',
    subtitle: 'Right-hand portrait, experience donut chart & skills-by-years bars',
    twoColumn: false,
    supportsPhotoAndCharts: true,
    defaultAccent: '#0f4c5c',
    defaultMainOrder: [
      'summary',
      'experience',
      'projects',
      'skills',
      'education',
      'certifications',
      'awards',
    ],
    defaultSidebarOrder: [],
  },
  {
    id: 'executive-boardroom',
    category: 'executive-visual',
    name: 'Executive Boardroom',
    subtitle: 'White masthead dossier with photo, metrics strip, career timeline & charts',
    twoColumn: false,
    supportsPhotoAndCharts: true,
    defaultAccent: '#111827',
    defaultMainOrder: [
      'summary',
      'experience',
      'projects',
      'education',
      'certifications',
      'awards',
      'skills',
    ],
    defaultSidebarOrder: [],
  },
  {
    id: 'executive-hybrid',
    category: 'executive-visual',
    name: 'Executive Hybrid',
    subtitle: 'White masthead with photo, left experience timeline & right skills chart',
    twoColumn: false,
    supportsPhotoAndCharts: true,
    defaultAccent: '#0f4c5c',
    defaultMainOrder: [
      'summary',
      'experience',
      'projects',
      'education',
      'certifications',
      'awards',
      'skills',
    ],
    defaultSidebarOrder: [],
  },
];

export type HybridChartSource =
  | 'experience-role'
  | 'experience-timeline'
  | 'experience-company'
  | 'skills-pct'
  | 'skills-years'
  | 'skills-share'
  | 'project-domains';

export type HybridLeftSource = HybridChartSource;
export type HybridRightSource = HybridChartSource;
export type HybridChartType = 'pie' | 'donut' | 'bar' | 'timeline';

export interface ExecutiveHybridConfig {
  leftSource: HybridChartSource;
  leftChartType: HybridChartType;
  rightSource: HybridChartSource;
  rightChartType: HybridChartType;
  focusRole?: string | null;
}

export const DEFAULT_HYBRID_CONFIG: ExecutiveHybridConfig = {
  leftSource: 'experience-role',
  leftChartType: 'timeline',
  rightSource: 'skills-pct',
  rightChartType: 'pie',
  focusRole: null,
};

export type HeadingDecorationStyle = 'clean' | 'underline' | 'rail';
export type SummaryDisplayStyle = 'clean' | 'card' | 'split';
export type ExperienceDisplayStyle = 'classic' | 'timeline' | 'cards';
export type ProjectsDisplayStyle = 'classic' | 'grid' | 'case-study';
export type SkillsDisplayStyle = 'grouped' | 'bars' | 'tiles';
export type CredentialsDisplayStyle = 'classic' | 'split-grid' | 'rows';

export interface ExecutiveSectionStyles {
  showIcons: boolean;
  headingStyle: HeadingDecorationStyle;
  summaryStyle: SummaryDisplayStyle;
  experienceStyle: ExperienceDisplayStyle;
  projectsStyle: ProjectsDisplayStyle;
  skillsStyle: SkillsDisplayStyle;
  credentialsStyle: CredentialsDisplayStyle;
}

export const DEFAULT_EXECUTIVE_SECTION_STYLES: ExecutiveSectionStyles = {
  showIcons: true,
  headingStyle: 'clean',
  summaryStyle: 'card',
  experienceStyle: 'classic',
  projectsStyle: 'classic',
  skillsStyle: 'grouped',
  credentialsStyle: 'classic',
};

export function getDefaultHybridConfigForTemplate(
  templateId: TemplateId
): ExecutiveHybridConfig {
  if (templateId === 'executive-visual') {
    return {
      leftSource: 'experience-role',
      leftChartType: 'donut',
      rightSource: 'skills-years',
      rightChartType: 'bar',
      focusRole: null,
    };
  }
  if (templateId === 'executive-boardroom') {
    return {
      leftSource: 'experience-timeline',
      leftChartType: 'timeline',
      rightSource: 'skills-years',
      rightChartType: 'bar',
      focusRole: null,
    };
  }
  return { ...DEFAULT_HYBRID_CONFIG };
}

export function getDefaultSectionStylesForTemplate(
  templateId: TemplateId
): ExecutiveSectionStyles {
  if (templateId === 'executive-visual') {
    return {
      showIcons: true,
      headingStyle: 'clean',
      summaryStyle: 'clean',
      experienceStyle: 'classic',
      projectsStyle: 'classic',
      skillsStyle: 'grouped',
      credentialsStyle: 'classic',
    };
  }
  if (templateId === 'executive-boardroom') {
    return {
      showIcons: true,
      headingStyle: 'clean',
      summaryStyle: 'card',
      experienceStyle: 'timeline',
      projectsStyle: 'grid',
      skillsStyle: 'tiles',
      credentialsStyle: 'split-grid',
    };
  }
  return {
    showIcons: true,
    headingStyle: 'clean',
    summaryStyle: 'card',
    experienceStyle: 'timeline',
    projectsStyle: 'case-study',
    skillsStyle: 'bars',
    credentialsStyle: 'rows',
  };
}

export interface TemplateLayout {
  mainOrder: SectionKey[];
  sidebarOrder: SectionKey[];
  hiddenSections: SectionKey[];
  accentColor: string;
  pageSize: 'letter' | 'a4';
  density: 'compact' | 'normal' | 'spacious';
  hybridConfig?: ExecutiveHybridConfig;
  sectionStyles?: ExecutiveSectionStyles;
  separateProjectsPage?: boolean;
  layoutVersion?: number;
}

export function shouldUseSeparateProjectsPage(
  _templateId: TemplateId,
  layout: TemplateLayout
): boolean {
  return layout.separateProjectsPage === true;
}

export function getDefaultLayoutForTemplate(templateId: TemplateId): TemplateLayout {
  const def =
    TEMPLATE_DEFINITIONS.find((t) => t.id === templateId) ||
    TEMPLATE_DEFINITIONS[0];
  return {
    mainOrder: [...def.defaultMainOrder],
    sidebarOrder: [...def.defaultSidebarOrder],
    hiddenSections: ['other'],
    accentColor: def.defaultAccent,
    pageSize: 'letter',
    density: 'normal',
    hybridConfig: getDefaultHybridConfigForTemplate(templateId),
    sectionStyles: getDefaultSectionStylesForTemplate(templateId),
    separateProjectsPage: false,
    layoutVersion: 2,
  };
}

export function normalizeTemplateLayout(
  templateId: TemplateId,
  layout?: TemplateLayout | null
): TemplateLayout {
  if (!layout) return getDefaultLayoutForTemplate(templateId);
  const ensureAwardsInOrder = (base: TemplateLayout): TemplateLayout => {
    const hasAwards =
      base.mainOrder.includes('awards') ||
      base.sidebarOrder.includes('awards') ||
      (base.hiddenSections || []).includes('awards');
    if (hasAwards) return base;
    const mainOrder = [...base.mainOrder];
    const sidebarOrder = [...base.sidebarOrder];
    const certMainIdx = mainOrder.indexOf('certifications');
    const certSideIdx = sidebarOrder.indexOf('certifications');
    if (certMainIdx >= 0) {
      mainOrder.splice(certMainIdx + 1, 0, 'awards');
    } else if (certSideIdx >= 0) {
      sidebarOrder.splice(certSideIdx + 1, 0, 'awards');
    } else {
      mainOrder.push('awards');
    }
    return { ...base, mainOrder, sidebarOrder };
  };

  if ((layout.layoutVersion ?? 1) >= 2) {
    return ensureAwardsInOrder(layout);
  }
  const mainOrder = layout.mainOrder.filter((k) => k !== 'other');
  const sidebarOrder = layout.sidebarOrder.filter((k) => k !== 'other');
  const hiddenSet = new Set<SectionKey>(layout.hiddenSections || []);
  hiddenSet.add('other');
  // Ensure projects is present in main flow when bringing it back inside the builder
  if (!mainOrder.includes('projects') && !sidebarOrder.includes('projects')) {
    const expIdx = mainOrder.indexOf('experience');
    if (expIdx >= 0) {
      mainOrder.splice(expIdx + 1, 0, 'projects');
    } else {
      mainOrder.push('projects');
    }
  }
  return ensureAwardsInOrder({
    ...layout,
    mainOrder,
    sidebarOrder,
    hiddenSections: Array.from(hiddenSet),
    separateProjectsPage: false,
    layoutVersion: 2,
  });
}

export type ProcessingMode = 'light' | 'hybrid';
export type ModelTier = 'light' | 'strong';

export interface HybridLineRange {
  start: number;
  end: number;
}

export interface HybridNestedSignals {
  projectsInExperience: boolean;
  awardsInBullets: boolean;
  mixedCertsAwards: boolean;
  scatteredSkills: boolean;
  complexLayout: boolean;
}

export interface HybridResumeMap {
  version: number;
  modelUsed: string;
  scannedAt: number;
  durationMs: number;
  lineCount: number;
  ranges: Partial<Record<SectionKey, HybridLineRange[]>>;
  bucketTexts: Record<SectionKey, string>;
  nestedSignals: HybridNestedSignals;
  notes: string[];
  recommendedPhase2: ModelTier;
  recommendedExpProjStrong: boolean;
  recommendationReason: string;
  rawMapResponse?: string;
}

export interface SectionRunVariant {
  model: string;
  tier: ModelTier;
  data: unknown;
  rawResponse?: string;
  ranAt: number;
  durationMs: number;
}

export type SectionVariantsMap = Partial<
  Record<SectionKey, { light?: SectionRunVariant; strong?: SectionRunVariant }>
>;

export interface LLMSettings {
  baseUrl: string;
  model: string;
  apiKey: string;
  mockMode: boolean;
  processingMode?: ProcessingMode;
  strongModel?: string;
}

export const DEFAULT_LLM_SETTINGS: LLMSettings = {
  baseUrl: 'http://localhost:11434/v1',
  model: 'llama3.1',
  apiKey: '',
  mockMode: false,
  processingMode: 'light',
  strongModel: '',
};

export interface MissingFieldQuestion {
  id: string;
  sectionKey: SectionKey;
  label: string;
  prompt: string;
  inputType: 'text' | 'textarea' | 'list';
  placeholder: string;
  target:
    | { kind: 'contact'; field: keyof Omit<ContactData, 'otherLinks'> }
    | { kind: 'summary' }
    | { kind: 'experience'; index: number; field: 'company' | 'role' | 'dates' | 'location' | 'bullets' }
    | { kind: 'projects'; index: number; field: 'name' | 'domain' | 'role' | 'dates' | 'techStack' | 'responsibilities' | 'outcomes' }
    | { kind: 'education'; index: number; field: 'institution' | 'degree' | 'dates' }
    | { kind: 'skills_empty' }
    | { kind: 'projects_empty' };
}

export interface CachedResumeRecord {
  fileHash: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  fileBlob: ArrayBuffer;
  pageCount: number;
  extractedText: string;
  rawBlocks: RawSectionBlock[];
  resumeData: ResumeData;
  editedSections: SectionKey[];
  sectionStatuses: Record<SectionKey, SectionProcessState>;
  selectedTemplate: TemplateId;
  templateLayout: TemplateLayout;
  skippedQuestionIds: string[];
  currentStep: number;
  createdAt: number;
  updatedAt: number;
  processingModeUsed?: ProcessingMode;
  hybridMap?: HybridResumeMap | null;
  sectionVariants?: SectionVariantsMap;
}

export type PublishedFormat = 'pdf' | 'docx' | 'pptx' | 'print' | 'json';

export interface PublishedResumeRecord {
  id: string;
  sourceHash: string;
  candidateName: string;
  headline: string | null;
  fileName: string;
  version: number;
  format: PublishedFormat;
  templateId: TemplateId;
  templateLayout: TemplateLayout;
  resumeData: ResumeData;
  rawBlocks: RawSectionBlock[];
  extractedText: string;
  pageCount: number;
  publishedAt: number;
}

export interface AccentGroup {
  id: 'bw' | 'teal' | 'indigo';
  label: string;
  description: string;
  value: string;
  secondary: string;
  tintBg: string;
  softBorder: string;
  isMonochrome: boolean;
  chartPalette: string[];
}

export const ACCENT_GROUPS: AccentGroup[] = [
  {
    id: 'bw',
    label: 'Classic B&W',
    description: 'Plain black & white executive style (photo stays in natural color)',
    value: '#111827',
    secondary: '#374151',
    tintBg: '#f3f4f6',
    softBorder: '#d1d5db',
    isMonochrome: true,
    chartPalette: ['#111827', '#374151', '#6b7280', '#9ca3af', '#4b5563', '#d1d5db'],
  },
  {
    id: 'teal',
    label: 'Teal & Amber',
    description: 'Ocean teal sections with warm amber & slate colorful accents',
    value: '#0f4c5c',
    secondary: '#d97706',
    tintBg: '#f0fdfa',
    softBorder: '#99f6e4',
    isMonochrome: false,
    chartPalette: ['#0f4c5c', '#0d9488', '#d97706', '#2563eb', '#475569', '#14b8a6'],
  },
  {
    id: 'indigo',
    label: 'Indigo & Burgundy',
    description: 'Royal indigo sections with rich burgundy & teal colorful accents',
    value: '#1e3a8a',
    secondary: '#9f1239',
    tintBg: '#eff6ff',
    softBorder: '#bfdbfe',
    isMonochrome: false,
    chartPalette: ['#1e3a8a', '#9f1239', '#0f766e', '#b45309', '#4f46e5', '#64748b'],
  },
];

export const ACCENT_SWATCHES = ACCENT_GROUPS.map((g) => ({
  label: g.label,
  value: g.value,
}));

export function resolveAccentGroup(hex?: string | null): AccentGroup {
  const norm = (hex || '').trim().toLowerCase();
  if (
    norm === '#111827' ||
    norm === '#0f172a' ||
    norm === '#1e293b' ||
    norm === '#334155' ||
    norm === '#000000' ||
    norm === '#1f2937'
  ) {
    return ACCENT_GROUPS[0];
  }
  if (
    norm === '#1e3a8a' ||
    norm === '#1d4ed8' ||
    norm === '#7f1d1d' ||
    norm === '#9f1239'
  ) {
    return ACCENT_GROUPS[2];
  }
  return ACCENT_GROUPS[1];
}
