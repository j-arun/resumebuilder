import Dexie, { type Table } from 'dexie';
import {
  DEFAULT_LLM_SETTINGS,
  type CachedResumeRecord,
  type LLMSettings,
  type PublishedFormat,
  type PublishedResumeRecord,
  type RawSectionBlock,
  type ResumeData,
  type TemplateId,
  type TemplateLayout,
} from '@/src/types/resume';

interface SettingsEntry {
  id: 'llm';
  value: LLMSettings;
  updatedAt: number;
}

class ResumeStudioDB extends Dexie {
  resumes!: Table<CachedResumeRecord, string>;
  settings!: Table<SettingsEntry, string>;
  published!: Table<PublishedResumeRecord, string>;

  constructor() {
    super('LocalResumeStudioDB');
    this.version(1).stores({
      resumes: 'fileHash, fileName, updatedAt, createdAt',
      settings: 'id',
    });
    this.version(2).stores({
      resumes: 'fileHash, fileName, updatedAt, createdAt',
      settings: 'id',
      published: 'id, sourceHash, version, publishedAt, candidateName',
    });
  }
}

export const db = new ResumeStudioDB();

export async function computeFileHash(buffer: ArrayBuffer): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    const bytes = new Uint8Array(hashBuffer);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback if Web Crypto is unavailable in an unusual environment
  const view = new Uint8Array(buffer);
  let h1 = 0xdeadbeef ^ view.length;
  let h2 = 0x41c6ce57 ^ view.length;
  for (let i = 0; i < view.length; i++) {
    const ch = view[i];
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0)
    .toString(16)
    .padStart(8, '0')}`;
}

export async function getCachedResume(
  fileHash: string
): Promise<CachedResumeRecord | undefined> {
  return db.resumes.get(fileHash);
}

export async function saveCachedResume(
  record: CachedResumeRecord
): Promise<void> {
  await db.resumes.put({
    ...record,
    updatedAt: Date.now(),
  });
}

export async function listCachedResumes(): Promise<CachedResumeRecord[]> {
  return db.resumes.orderBy('updatedAt').reverse().toArray();
}

export async function deleteCachedResume(fileHash: string): Promise<void> {
  await db.resumes.delete(fileHash);
}

export async function clearAllCachedResumes(): Promise<void> {
  await db.resumes.clear();
}

export async function publishResumeVersion(input: {
  sourceHash: string;
  fileName: string;
  format: PublishedFormat;
  templateId: TemplateId;
  templateLayout: TemplateLayout;
  resumeData: ResumeData;
  rawBlocks: RawSectionBlock[];
  extractedText: string;
  pageCount: number;
}): Promise<PublishedResumeRecord> {
  const existing = await db.published
    .where('sourceHash')
    .equals(input.sourceHash)
    .toArray();
  const maxVersion = existing.reduce((max, r) => Math.max(max, r.version), 0);
  const version = maxVersion + 1;
  const publishedAt = Date.now();
  const record: PublishedResumeRecord = {
    id: `${input.sourceHash}-v${version}-${publishedAt}`,
    sourceHash: input.sourceHash,
    candidateName: input.resumeData.contact.fullName?.trim() || 'Untitled Resume',
    headline: input.resumeData.contact.headline ?? null,
    fileName: input.fileName,
    version,
    format: input.format,
    templateId: input.templateId,
    templateLayout: structuredClone(input.templateLayout),
    resumeData: structuredClone(input.resumeData),
    rawBlocks: structuredClone(input.rawBlocks),
    extractedText: input.extractedText,
    pageCount: input.pageCount,
    publishedAt,
  };
  await db.published.put(record);
  return record;
}

export async function listPublishedResumes(): Promise<PublishedResumeRecord[]> {
  return db.published.orderBy('publishedAt').reverse().toArray();
}

export async function deletePublishedResume(id: string): Promise<void> {
  await db.published.delete(id);
}

export async function clearAllPublishedResumes(): Promise<void> {
  await db.published.clear();
}

export async function loadLLMSettings(): Promise<LLMSettings> {
  try {
    const entry = await db.settings.get('llm');
    if (entry?.value) {
      return {
        ...DEFAULT_LLM_SETTINGS,
        ...entry.value,
      };
    }
  } catch {
    // Fall back to default local Ollama settings
  }
  return { ...DEFAULT_LLM_SETTINGS };
}

export async function saveLLMSettings(settings: LLMSettings): Promise<void> {
  await db.settings.put({
    id: 'llm',
    value: settings,
    updatedAt: Date.now(),
  });
}
