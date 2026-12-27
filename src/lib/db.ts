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
import {
  DEFAULT_PROFILE_ID,
  PROFILE_DEFINITIONS,
  type ProfileId,
} from '@/src/lib/profiles';

interface SettingsEntry {
  id: 'llm';
  value: LLMSettings;
  updatedAt: number;
}

class ResumeStudioDB extends Dexie {
  resumes!: Table<CachedResumeRecord, string>;
  settings!: Table<SettingsEntry, string>;
  published!: Table<PublishedResumeRecord, string>;

  constructor(dbName: string) {
    super(dbName);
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

const dbInstances = new Map<ProfileId, ResumeStudioDB>();
let activeProfileId: ProfileId = DEFAULT_PROFILE_ID;

export function getActiveProfileId(): ProfileId {
  return activeProfileId;
}

export function setActiveProfileId(profileId: ProfileId): void {
  activeProfileId = profileId;
}

export function getDbForProfile(
  profileId: ProfileId = activeProfileId
): ResumeStudioDB {
  let instance = dbInstances.get(profileId);
  if (!instance) {
    instance = new ResumeStudioDB(PROFILE_DEFINITIONS[profileId].dbName);
    dbInstances.set(profileId, instance);
  }
  return instance;
}

export const db = getDbForProfile(DEFAULT_PROFILE_ID);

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
  fileHash: string,
  profileId?: ProfileId
): Promise<CachedResumeRecord | undefined> {
  return getDbForProfile(profileId).resumes.get(fileHash);
}

export async function saveCachedResume(
  record: CachedResumeRecord,
  profileId?: ProfileId
): Promise<void> {
  await getDbForProfile(profileId).resumes.put({
    ...record,
    updatedAt: Date.now(),
  });
}

export async function listCachedResumes(
  profileId?: ProfileId
): Promise<CachedResumeRecord[]> {
  return getDbForProfile(profileId).resumes.orderBy('updatedAt').reverse().toArray();
}

export async function deleteCachedResume(
  fileHash: string,
  profileId?: ProfileId
): Promise<void> {
  await getDbForProfile(profileId).resumes.delete(fileHash);
}

export async function clearAllCachedResumes(profileId?: ProfileId): Promise<void> {
  await getDbForProfile(profileId).resumes.clear();
}

export async function publishResumeVersion(
  input: {
    sourceHash: string;
    fileName: string;
    format: PublishedFormat;
    templateId: TemplateId;
    templateLayout: TemplateLayout;
    resumeData: ResumeData;
    rawBlocks: RawSectionBlock[];
    extractedText: string;
    pageCount: number;
  },
  profileId?: ProfileId
): Promise<PublishedResumeRecord> {
  const targetDb = getDbForProfile(profileId);
  const existing = await targetDb.published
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
  await targetDb.published.put(record);
  return record;
}

export async function listPublishedResumes(
  profileId?: ProfileId
): Promise<PublishedResumeRecord[]> {
  return getDbForProfile(profileId)
    .published.orderBy('publishedAt')
    .reverse()
    .toArray();
}

export async function deletePublishedResume(
  id: string,
  profileId?: ProfileId
): Promise<void> {
  await getDbForProfile(profileId).published.delete(id);
}

export async function clearAllPublishedResumes(profileId?: ProfileId): Promise<void> {
  await getDbForProfile(profileId).published.clear();
}

export async function loadLLMSettings(profileId?: ProfileId): Promise<LLMSettings> {
  try {
    const entry = await getDbForProfile(profileId).settings.get('llm');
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

export async function saveLLMSettings(
  settings: LLMSettings,
  profileId?: ProfileId
): Promise<void> {
  await getDbForProfile(profileId).settings.put({
    id: 'llm',
    value: settings,
    updatedAt: Date.now(),
  });
}

export interface ProfileSnapshot {
  profileId: ProfileId;
  settings: LLMSettings;
  draftCount: number;
  publishedCount: number;
  latestDraft: CachedResumeRecord | null;
  latestPublished: PublishedResumeRecord | null;
}

export async function loadProfileSnapshot(
  profileId: ProfileId
): Promise<ProfileSnapshot> {
  try {
    const [settings, drafts, published] = await Promise.all([
      loadLLMSettings(profileId),
      listCachedResumes(profileId),
      listPublishedResumes(profileId),
    ]);
    return {
      profileId,
      settings,
      draftCount: drafts.length,
      publishedCount: published.length,
      latestDraft: drafts[0] ?? null,
      latestPublished: published[0] ?? null,
    };
  } catch {
    return {
      profileId,
      settings: { ...DEFAULT_LLM_SETTINGS },
      draftCount: 0,
      publishedCount: 0,
      latestDraft: null,
      latestPublished: null,
    };
  }
}
