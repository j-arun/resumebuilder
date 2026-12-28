import Dexie, { type Table } from 'dexie';
import {
  DEFAULT_LLM_SETTINGS,
  createInitialSectionStatuses,
  normalizeResumeData,
  normalizeSectionStatuses,
  type CachedResumeRecord,
  type LLMSettings,
  type PublishedFormat,
  type PublishedResumeRecord,
  type RawSectionBlock,
  type ResumeData,
  type SectionKey,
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

// ---------------------------------------------------------------------------
// Local Disk JSON Storage Bridge (with seamless IndexedDB fallback)
// ---------------------------------------------------------------------------

export interface StorageStatus {
  persistentDisk: boolean;
  storageDir: string;
}

let cachedDiskStatus: { status: StorageStatus; checkedAt: number } | null = null;
const DISK_PROBE_TTL_MS = 30_000;

export async function getStorageStatus(force = false): Promise<StorageStatus> {
  if (
    !force &&
    cachedDiskStatus &&
    Date.now() - cachedDiskStatus.checkedAt < DISK_PROBE_TTL_MS
  ) {
    return cachedDiskStatus.status;
  }

  try {
    const res = await fetch('/api/storage/status', {
      method: 'GET',
      cache: 'no-store',
    });
    if (res.ok) {
      const json = (await res.json()) as Partial<StorageStatus>;
      if (json?.persistentDisk === true) {
        const status: StorageStatus = {
          persistentDisk: true,
          storageDir:
            typeof json.storageDir === 'string'
              ? json.storageDir
              : 'data/resumes',
        };
        cachedDiskStatus = { status, checkedAt: Date.now() };
        return status;
      }
    }
  } catch {
    // Disk server API not reachable — fall back seamlessly to IndexedDB
  }

  const fallback: StorageStatus = {
    persistentDisk: false,
    storageDir: 'browser-indexeddb',
  };
  cachedDiskStatus = { status: fallback, checkedAt: Date.now() };
  return fallback;
}

function resolveProfile(profileId?: ProfileId): ProfileId {
  return profileId ?? activeProfileId;
}

function stripFileBlobForDisk(
  record: CachedResumeRecord
): Omit<CachedResumeRecord, 'fileBlob'> {
  const { fileBlob: _omit, ...serializable } = record;
  return serializable;
}

function hydrateDiskDraft(
  raw: Record<string, unknown>,
  localBlob?: ArrayBuffer
): CachedResumeRecord {
  return {
    fileHash: String(raw.fileHash || ''),
    fileName: String(raw.fileName || 'resume.pdf'),
    mimeType: String(raw.mimeType || 'application/pdf'),
    fileSize: typeof raw.fileSize === 'number' ? raw.fileSize : 0,
    fileBlob: localBlob ?? new ArrayBuffer(0),
    pageCount: typeof raw.pageCount === 'number' ? raw.pageCount : 1,
    extractedText:
      typeof raw.extractedText === 'string' ? raw.extractedText : '',
    rawBlocks: Array.isArray(raw.rawBlocks)
      ? (raw.rawBlocks as RawSectionBlock[])
      : [],
    resumeData: normalizeResumeData(
      (raw.resumeData as Partial<ResumeData>) || {}
    ),
    editedSections: Array.isArray(raw.editedSections)
      ? (raw.editedSections as SectionKey[])
      : [],
    sectionStatuses: normalizeSectionStatuses(
      raw.sectionStatuses as CachedResumeRecord['sectionStatuses']
    ),
    selectedTemplate:
      (raw.selectedTemplate as TemplateId | undefined) || 'classic',
    templateLayout: raw.templateLayout as TemplateLayout,
    skippedQuestionIds: Array.isArray(raw.skippedQuestionIds)
      ? (raw.skippedQuestionIds as string[])
      : [],
    currentStep: typeof raw.currentStep === 'number' ? raw.currentStep : 2,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
    processingModeUsed:
      raw.processingModeUsed === 'hybrid' ? 'hybrid' : 'light',
    hybridMap: (raw.hybridMap as CachedResumeRecord['hybridMap']) ?? null,
    sectionVariants:
      (raw.sectionVariants as CachedResumeRecord['sectionVariants']) ?? {},
  };
}

function hydrateDiskPublished(raw: Record<string, unknown>): PublishedResumeRecord {
  return {
    ...(raw as unknown as PublishedResumeRecord),
    resumeData: normalizeResumeData(
      (raw.resumeData as Partial<ResumeData>) || {}
    ),
    rawBlocks: Array.isArray(raw.rawBlocks)
      ? (raw.rawBlocks as RawSectionBlock[])
      : [],
  };
}

async function fetchProfileDiskData(profileId: ProfileId): Promise<{
  drafts: Record<string, unknown>[];
  published: Record<string, unknown>[];
} | null> {
  const status = await getStorageStatus();
  if (!status.persistentDisk) return null;
  try {
    const res = await fetch(
      `/api/resumes?profile=${encodeURIComponent(profileId)}`,
      { cache: 'no-store' }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      drafts?: Record<string, unknown>[];
      published?: Record<string, unknown>[];
    };
    return {
      drafts: Array.isArray(json.drafts) ? json.drafts : [],
      published: Array.isArray(json.published) ? json.published : [],
    };
  } catch {
    return null;
  }
}

async function pushDraftToDisk(
  record: CachedResumeRecord,
  profileId: ProfileId
): Promise<void> {
  const status = await getStorageStatus();
  if (!status.persistentDisk) return;
  try {
    await fetch(
      `/api/resumes/${encodeURIComponent(record.fileHash)}?profile=${encodeURIComponent(profileId)}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(stripFileBlobForDisk(record)),
      }
    );
  } catch {
    // IndexedDB already holds a safe local copy
  }
}

export async function computeFileHash(buffer: ArrayBuffer): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    const bytes = new Uint8Array(hashBuffer);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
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
  const pid = resolveProfile(profileId);
  const local = await getDbForProfile(pid).resumes.get(fileHash).catch(() => undefined);
  const status = await getStorageStatus();
  if (status.persistentDisk) {
    try {
      const res = await fetch(
        `/api/resumes/${encodeURIComponent(fileHash)}?profile=${encodeURIComponent(pid)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = (await res.json()) as { draft?: Record<string, unknown> };
        if (json?.draft) {
          return hydrateDiskDraft(json.draft, local?.fileBlob);
        }
      }
    } catch {
      // Fall back to local IndexedDB record
    }
  }
  return local;
}

export async function saveCachedResume(
  record: CachedResumeRecord,
  profileId?: ProfileId
): Promise<void> {
  const pid = resolveProfile(profileId);
  const nextRecord: CachedResumeRecord = {
    ...record,
    updatedAt: record.updatedAt || Date.now(),
  };
  await Promise.all([
    getDbForProfile(pid).resumes.put(nextRecord).catch(() => {}),
    pushDraftToDisk(nextRecord, pid),
  ]);
}

export async function listCachedResumes(
  profileId?: ProfileId
): Promise<CachedResumeRecord[]> {
  const pid = resolveProfile(profileId);
  const localDrafts = await getDbForProfile(pid)
    .resumes.orderBy('updatedAt')
    .reverse()
    .toArray()
    .catch(() => [] as CachedResumeRecord[]);

  const diskData = await fetchProfileDiskData(pid);
  if (!diskData) return localDrafts;

  const localByHash = new Map(localDrafts.map((r) => [r.fileHash, r]));
  const merged = new Map<string, CachedResumeRecord>();

  for (const raw of diskData.drafts) {
    const hash = String(raw.fileHash || '');
    if (!hash) continue;
    const localMatch = localByHash.get(hash);
    const hydrated = hydrateDiskDraft(raw, localMatch?.fileBlob);
    if (localMatch && localMatch.updatedAt > hydrated.updatedAt) {
      merged.set(hash, localMatch);
    } else {
      merged.set(hash, hydrated);
    }
  }

  // Keep any pre-existing IndexedDB-only drafts safe (never silently hide older work)
  for (const local of localDrafts) {
    if (!merged.has(local.fileHash)) {
      merged.set(local.fileHash, local);
    }
  }

  return Array.from(merged.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function deleteCachedResume(
  fileHash: string,
  profileId?: ProfileId
): Promise<void> {
  const pid = resolveProfile(profileId);
  await getDbForProfile(pid).resumes.delete(fileHash).catch(() => {});
  const status = await getStorageStatus();
  if (status.persistentDisk) {
    try {
      await fetch(
        `/api/resumes/${encodeURIComponent(fileHash)}?profile=${encodeURIComponent(pid)}&onlyDraft=true`,
        { method: 'DELETE' }
      );
    } catch {
      // Ignore network hiccup; local record already removed
    }
  }
}

export async function deleteResumeCompletely(
  sourceHash: string,
  profileId?: ProfileId
): Promise<{ deletedPublishedCount: number }> {
  const pid = resolveProfile(profileId);
  const targetDb = getDbForProfile(pid);
  let deletedPublishedCount = 0;
  await targetDb
    .transaction('rw', targetDb.resumes, targetDb.published, async () => {
      await targetDb.resumes.delete(sourceHash);
      deletedPublishedCount = await targetDb.published
        .where('sourceHash')
        .equals(sourceHash)
        .delete();
    })
    .catch(() => {});

  const status = await getStorageStatus();
  if (status.persistentDisk) {
    try {
      const res = await fetch(
        `/api/resumes/${encodeURIComponent(sourceHash)}?profile=${encodeURIComponent(pid)}`,
        { method: 'DELETE' }
      );
      if (res.ok) {
        const json = (await res.json()) as { deletedPublishedCount?: number };
        if (typeof json.deletedPublishedCount === 'number') {
          deletedPublishedCount = Math.max(
            deletedPublishedCount,
            json.deletedPublishedCount
          );
        }
      }
    } catch {
      // Local IndexedDB already cleared
    }
  }
  return { deletedPublishedCount };
}

export async function clearAllCachedResumes(profileId?: ProfileId): Promise<void> {
  const pid = resolveProfile(profileId);
  await getDbForProfile(pid).resumes.clear().catch(() => {});
  const status = await getStorageStatus();
  if (status.persistentDisk) {
    try {
      await fetch(`/api/resumes?profile=${encodeURIComponent(pid)}`, {
        method: 'DELETE',
      });
    } catch {
      // Ignore
    }
  }
}

export async function restoreCachedResume(
  record: CachedResumeRecord,
  profileId?: ProfileId
): Promise<void> {
  const pid = resolveProfile(profileId);
  const cloned = structuredClone(record);
  await Promise.all([
    getDbForProfile(pid).resumes.put(cloned).catch(() => {}),
    pushDraftToDisk(cloned, pid),
  ]);
}

export interface ProfileDataCopyResult {
  updatedRecord: CachedResumeRecord;
  previousDraft: CachedResumeRecord | null;
  targetFileHash: string;
}

export async function copyResumeDataToProfile(
  profileId: ProfileId,
  targetSnapshot: ProfileSnapshot,
  nextResumeData: ResumeData,
  touchedSection?: SectionKey
): Promise<ProfileDataCopyResult> {
  const pub = targetSnapshot.latestPublished;
  const draft = targetSnapshot.latestDraft;
  const usePublishedAsBase = Boolean(
    pub && (!draft || pub.publishedAt >= draft.updatedAt)
  );

  let baseRecord: CachedResumeRecord;
  let previousDraft: CachedResumeRecord | null = null;
  let targetFileHash: string;
  let minTimestamp = Date.now();

  if (usePublishedAsBase && pub) {
    targetFileHash = pub.sourceHash;
    minTimestamp = Math.max(minTimestamp, pub.publishedAt + 1);
    const existingDraftForPub = await getCachedResume(pub.sourceHash, profileId);
    if (existingDraftForPub) {
      previousDraft = structuredClone(existingDraftForPub);
      baseRecord = structuredClone(existingDraftForPub);
    } else {
      baseRecord = {
        fileHash: pub.sourceHash,
        fileName: pub.fileName,
        mimeType: 'application/json',
        fileSize: 0,
        fileBlob: new ArrayBuffer(0),
        pageCount: pub.pageCount,
        extractedText: pub.extractedText,
        rawBlocks: structuredClone(pub.rawBlocks),
        resumeData: structuredClone(pub.resumeData),
        editedSections: [],
        sectionStatuses: createInitialSectionStatuses(),
        selectedTemplate: pub.templateId,
        templateLayout: structuredClone(pub.templateLayout),
        skippedQuestionIds: [],
        currentStep: 4,
        createdAt: pub.publishedAt,
        updatedAt: minTimestamp,
      };
    }
  } else if (draft) {
    targetFileHash = draft.fileHash;
    minTimestamp = Math.max(minTimestamp, draft.updatedAt + 1);
    previousDraft = structuredClone(draft);
    baseRecord = structuredClone(draft);
  } else {
    throw new Error('Destination profile does not have a resume yet.');
  }

  const nextEditedSections = touchedSection
    ? Array.from(new Set([...(baseRecord.editedSections || []), touchedSection]))
    : [...(baseRecord.editedSections || [])];

  const updatedRecord: CachedResumeRecord = {
    ...baseRecord,
    resumeData: structuredClone(nextResumeData),
    editedSections: nextEditedSections,
    updatedAt: minTimestamp,
  };

  await Promise.all([
    getDbForProfile(profileId).resumes.put(updatedRecord).catch(() => {}),
    pushDraftToDisk(updatedRecord, profileId),
  ]);
  return {
    updatedRecord,
    previousDraft,
    targetFileHash,
  };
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
  const pid = resolveProfile(profileId);
  const targetDb = getDbForProfile(pid);
  const existing = await targetDb.published
    .where('sourceHash')
    .equals(input.sourceHash)
    .toArray()
    .catch(() => [] as PublishedResumeRecord[]);

  const maxVersion = existing.reduce((max, r) => Math.max(max, r.version), 0);
  const version = maxVersion + 1;
  const publishedAt = Date.now();
  let record: PublishedResumeRecord = {
    id: `${input.sourceHash}-v${version}-${publishedAt}`,
    sourceHash: input.sourceHash,
    candidateName:
      input.resumeData.contact.fullName?.trim() || 'Untitled Resume',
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

  const status = await getStorageStatus();
  if (status.persistentDisk) {
    try {
      const res = await fetch(
        `/api/published?profile=${encodeURIComponent(pid)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(record),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as { record?: Record<string, unknown> };
        if (json.record) {
          record = hydrateDiskPublished(json.record);
        }
      }
    } catch {
      // Fallback to IndexedDB copy below
    }
  }

  await targetDb.published.put(record).catch(() => {});
  return record;
}

export async function listPublishedResumes(
  profileId?: ProfileId
): Promise<PublishedResumeRecord[]> {
  const pid = resolveProfile(profileId);
  const localPublished = await getDbForProfile(pid)
    .published.orderBy('publishedAt')
    .reverse()
    .toArray()
    .catch(() => [] as PublishedResumeRecord[]);

  const diskData = await fetchProfileDiskData(pid);
  if (!diskData) return localPublished;

  const merged = new Map<string, PublishedResumeRecord>();
  for (const raw of diskData.published) {
    const item = hydrateDiskPublished(raw);
    if (item.id) merged.set(item.id, item);
  }
  for (const local of localPublished) {
    if (!merged.has(local.id)) {
      merged.set(local.id, local);
    }
  }
  return Array.from(merged.values()).sort((a, b) => b.publishedAt - a.publishedAt);
}

export async function deletePublishedResume(
  id: string,
  profileId?: ProfileId
): Promise<void> {
  const pid = resolveProfile(profileId);
  await getDbForProfile(pid).published.delete(id).catch(() => {});
  const status = await getStorageStatus();
  if (status.persistentDisk) {
    try {
      await fetch(
        `/api/published/${encodeURIComponent(id)}?profile=${encodeURIComponent(pid)}`,
        { method: 'DELETE' }
      );
    } catch {
      // Ignore
    }
  }
}

export async function clearAllPublishedResumes(profileId?: ProfileId): Promise<void> {
  const pid = resolveProfile(profileId);
  await getDbForProfile(pid).published.clear().catch(() => {});
  const status = await getStorageStatus();
  if (status.persistentDisk) {
    try {
      await fetch(`/api/published?profile=${encodeURIComponent(pid)}`, {
        method: 'DELETE',
      });
    } catch {
      // Ignore
    }
  }
}

export async function loadLLMSettings(profileId?: ProfileId): Promise<LLMSettings> {
  const pid = resolveProfile(profileId);
  const status = await getStorageStatus();
  if (status.persistentDisk) {
    try {
      const res = await fetch(
        `/api/settings?profile=${encodeURIComponent(pid)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = (await res.json()) as { settings?: Partial<LLMSettings> | null };
        if (json?.settings) {
          return {
            ...DEFAULT_LLM_SETTINGS,
            ...json.settings,
            processingMode:
              json.settings.processingMode === 'hybrid' ? 'hybrid' : 'light',
            strongModel:
              typeof json.settings.strongModel === 'string'
                ? json.settings.strongModel
                : '',
          };
        }
      }
    } catch {
      // Fall back to IndexedDB
    }
  }

  try {
    const entry = await getDbForProfile(pid).settings.get('llm');
    if (entry?.value) {
      return {
        ...DEFAULT_LLM_SETTINGS,
        ...entry.value,
        processingMode:
          entry.value.processingMode === 'hybrid' ? 'hybrid' : 'light',
        strongModel:
          typeof entry.value.strongModel === 'string'
            ? entry.value.strongModel
            : '',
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
  const pid = resolveProfile(profileId);
  const normalized: LLMSettings = {
    ...DEFAULT_LLM_SETTINGS,
    ...settings,
    processingMode: settings.processingMode === 'hybrid' ? 'hybrid' : 'light',
    strongModel: (settings.strongModel || '').trim(),
  };

  await getDbForProfile(pid)
    .settings.put({
      id: 'llm',
      value: normalized,
      updatedAt: Date.now(),
    })
    .catch(() => {});

  const status = await getStorageStatus();
  if (status.persistentDisk) {
    try {
      await fetch(`/api/settings?profile=${encodeURIComponent(pid)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(normalized),
      });
    } catch {
      // IndexedDB already saved
    }
  }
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
