import {
  createEmptyResumeData,
  createInitialSectionStatuses,
  getDefaultLayoutForTemplate,
  normalizeSectionStatuses,
  normalizeTemplateLayout,
  type CachedResumeRecord,
  type RawSectionBlock,
  type ResumeData,
  type SectionKey,
  type SectionProcessState,
  type TemplateId,
  type TemplateLayout,
} from '@/src/types/resume';

interface LoadedResumeEnvelope {
  format: 'resume-studio-loaded-v1';
  savedAt: string;
  fileName: string;
  pageCount: number;
  extractedText: string;
  rawBlocks: RawSectionBlock[];
  resumeData: ResumeData;
  editedSections: SectionKey[];
  sectionStatuses: Record<SectionKey, SectionProcessState>;
  selectedTemplate: TemplateId;
  templateLayout: TemplateLayout;
}

function slugFileName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'resume'
  );
}

export function exportLoadedResumeJson(input: {
  fileName: string;
  pageCount: number;
  extractedText: string;
  rawBlocks: RawSectionBlock[];
  resumeData: ResumeData;
  editedSections: SectionKey[];
  sectionStatuses: Record<SectionKey, SectionProcessState>;
  selectedTemplate: TemplateId;
  templateLayout: TemplateLayout;
}): void {
  const payload: LoadedResumeEnvelope = {
    format: 'resume-studio-loaded-v1',
    savedAt: new Date().toISOString(),
    fileName: input.fileName || 'loaded_resume',
    pageCount: input.pageCount || 1,
    extractedText: input.extractedText || '',
    rawBlocks: input.rawBlocks || [],
    resumeData: input.resumeData,
    editedSections: input.editedSections || [],
    sectionStatuses: input.sectionStatuses,
    selectedTemplate: input.selectedTemplate,
    templateLayout: input.templateLayout,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const base = slugFileName(
    input.resumeData.contact.fullName || input.fileName || 'profile'
  );
  a.download = `loaded_resume_${base}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function parseLoadedResumeJson(
  file: File
): Promise<CachedResumeRecord> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Partial<LoadedResumeEnvelope> &
    Partial<ResumeData>;

  const hasEnvelope =
    parsed &&
    typeof parsed === 'object' &&
    Boolean(parsed.resumeData) &&
    typeof parsed.resumeData === 'object';

  const baseEmpty = createEmptyResumeData();
  const rawResume = (hasEnvelope ? parsed.resumeData : parsed) as Partial<ResumeData>;

  if (!rawResume || typeof rawResume !== 'object' || !('contact' in rawResume)) {
    throw new Error(
      'This JSON file does not contain a saved Resume Studio profile.'
    );
  }

  const resumeData: ResumeData = {
    contact: { ...baseEmpty.contact, ...(rawResume.contact ?? {}) },
    summary: { ...baseEmpty.summary, ...(rawResume.summary ?? {}) },
    skills: {
      groups: Array.isArray(rawResume.skills?.groups)
        ? rawResume.skills.groups
        : [],
    },
    experience: {
      items: Array.isArray(rawResume.experience?.items)
        ? rawResume.experience.items
        : [],
    },
    projects: {
      items: Array.isArray(rawResume.projects?.items)
        ? rawResume.projects.items.map((p) => ({
            ...p,
            dates: p?.dates ?? null,
          }))
        : [],
    },
    education: {
      items: Array.isArray(rawResume.education?.items)
        ? rawResume.education.items
        : [],
    },
    certifications: {
      items: Array.isArray(rawResume.certifications?.items)
        ? rawResume.certifications.items
        : [],
    },
    awards: {
      items: Array.isArray(rawResume.awards?.items) ? rawResume.awards.items : [],
    },
    other: {
      items: Array.isArray(rawResume.other?.items) ? rawResume.other.items : [],
    },
    roleGroups: Array.isArray(rawResume.roleGroups) ? rawResume.roleGroups : [],
    skillYears: Array.isArray(rawResume.skillYears) ? rawResume.skillYears : [],
    photoDataUrl:
      typeof rawResume.photoDataUrl === 'string'
        ? rawResume.photoDataUrl
        : rawResume.photoDataUrl === null
          ? null
          : undefined,
    keyProjectsDisplay:
      typeof rawResume.keyProjectsDisplay === 'string'
        ? rawResume.keyProjectsDisplay.trim() || null
        : rawResume.keyProjectsDisplay === null
          ? null
          : undefined,
  };

  const selectedTemplate: TemplateId =
    hasEnvelope && parsed.selectedTemplate
      ? parsed.selectedTemplate
      : 'executive-hybrid';
  const templateLayout = normalizeTemplateLayout(
    selectedTemplate,
    hasEnvelope && parsed.templateLayout
      ? parsed.templateLayout
      : getDefaultLayoutForTemplate(selectedTemplate)
  );

  const now = Date.now();
  const safeName = slugFileName(
    resumeData.contact.fullName || file.name.replace(/\.json$/i, '')
  );
  const fileHash = `loaded-json-${safeName}-${now}`;

  return {
    fileHash,
    fileName: hasEnvelope && parsed.fileName ? parsed.fileName : file.name,
    mimeType: 'application/json',
    fileSize: file.size,
    // Non-null empty buffer so IndexedDB auto-save continues persisting future edits seamlessly
    fileBlob: new ArrayBuffer(0),
    pageCount:
      hasEnvelope && typeof parsed.pageCount === 'number'
        ? parsed.pageCount
        : 1,
    extractedText:
      hasEnvelope && typeof parsed.extractedText === 'string'
        ? parsed.extractedText
        : '',
    rawBlocks:
      hasEnvelope && Array.isArray(parsed.rawBlocks) ? parsed.rawBlocks : [],
    resumeData,
    editedSections:
      hasEnvelope && Array.isArray(parsed.editedSections)
        ? parsed.editedSections
        : [],
    sectionStatuses: normalizeSectionStatuses(
      hasEnvelope ? parsed.sectionStatuses : null
    ),
    selectedTemplate,
    templateLayout,
    skippedQuestionIds: [],
    currentStep: 4,
    createdAt: now,
    updatedAt: now,
  };
}
