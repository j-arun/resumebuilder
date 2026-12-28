import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_ROOT = path.resolve(__dirname, 'data');
const RESUMES_ROOT = path.resolve(DATA_ROOT, 'resumes');
const SETTINGS_ROOT = path.resolve(DATA_ROOT, 'settings');

const ALLOWED_PROFILES = new Set(['light', 'medium', 'strong']);
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

interface HttpError extends Error {
  status?: number;
}

function makeHttpError(status: number, message: string): HttpError {
  const err: HttpError = new Error(message);
  err.status = status;
  return err;
}

function validateProfile(raw: unknown): string {
  const profile = typeof raw === 'string' && raw.trim() ? raw.trim() : 'strong';
  if (!ALLOWED_PROFILES.has(profile)) {
    throw makeHttpError(400, 'Invalid profile identifier.');
  }
  return profile;
}

function validateSafeId(raw: unknown, label: string): string {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!SAFE_ID_RE.test(value)) {
    throw makeHttpError(400, `Invalid ${label}.`);
  }
  return value;
}

function resolveSafePath(baseDir: string, ...segments: string[]): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, ...segments);
  if (
    resolvedTarget !== resolvedBase &&
    !resolvedTarget.startsWith(resolvedBase + path.sep)
  ) {
    throw makeHttpError(400, 'Invalid storage path.');
  }
  return resolvedTarget;
}

async function ensureDir(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}

async function writeJsonAtomic(filePath: string, data: unknown): Promise<void> {
  const dir = path.dirname(filePath);
  await ensureDir(dir);
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random()
    .toString(36)
    .slice(2, 8)}.tmp`;
  const serialized = JSON.stringify(data, null, 2);
  try {
    await fs.writeFile(tmpPath, serialized, 'utf8');
    await fs.rename(tmpPath, filePath);
  } catch (err) {
    await fs.unlink(tmpPath).catch(() => {});
    throw err;
  }
}

async function readJsonSafe<T>(filePath: string): Promise<T | null> {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') return null;
    if (err instanceof SyntaxError) return null;
    throw err;
  }
}

async function unlinkIfExists(filePath: string): Promise<void> {
  try {
    await fs.unlink(filePath);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== 'ENOENT') throw err;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

interface StoredSourceFile {
  fileHash: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  pageCount: number;
  extractedText: string;
  rawBlocks: unknown[];
}

interface StoredMetaFile {
  fileHash: string;
  processingModeUsed?: string;
  selectedTemplate: string;
  templateLayout: Record<string, unknown>;
  sectionStatuses: Record<string, unknown>;
  editedSections: string[];
  skippedQuestionIds: string[];
  currentStep: number;
  createdAt: number;
  updatedAt: number;
  sectionVariants?: Record<string, unknown>;
}

interface StoredPublishedRecord {
  id: string;
  sourceHash: string;
  version: number;
  publishedAt: number;
  [key: string]: unknown;
}

async function readDraftFromFolder(
  folderPath: string,
  expectedHash: string
): Promise<Record<string, unknown> | null> {
  const [source, resumeData, meta, hybridMap] = await Promise.all([
    readJsonSafe<StoredSourceFile>(resolveSafePath(folderPath, 'source.json')),
    readJsonSafe<Record<string, unknown>>(resolveSafePath(folderPath, 'resume.json')),
    readJsonSafe<StoredMetaFile>(resolveSafePath(folderPath, 'meta.json')),
    readJsonSafe<Record<string, unknown>>(resolveSafePath(folderPath, 'hybrid-map.json')),
  ]);

  if (!source && !meta && !resumeData) {
    return null;
  }

  return {
    fileHash: source?.fileHash ?? meta?.fileHash ?? expectedHash,
    fileName: source?.fileName ?? 'resume.pdf',
    mimeType: source?.mimeType ?? 'application/pdf',
    fileSize: typeof source?.fileSize === 'number' ? source.fileSize : 0,
    pageCount: typeof source?.pageCount === 'number' ? source.pageCount : 1,
    extractedText: typeof source?.extractedText === 'string' ? source.extractedText : '',
    rawBlocks: Array.isArray(source?.rawBlocks) ? source.rawBlocks : [],
    resumeData: resumeData ?? {},
    editedSections: Array.isArray(meta?.editedSections) ? meta.editedSections : [],
    sectionStatuses: isPlainObject(meta?.sectionStatuses) ? meta.sectionStatuses : {},
    selectedTemplate:
      typeof meta?.selectedTemplate === 'string' ? meta.selectedTemplate : 'classic',
    templateLayout: isPlainObject(meta?.templateLayout) ? meta.templateLayout : undefined,
    skippedQuestionIds: Array.isArray(meta?.skippedQuestionIds)
      ? meta.skippedQuestionIds
      : [],
    currentStep: typeof meta?.currentStep === 'number' ? meta.currentStep : 2,
    createdAt: typeof meta?.createdAt === 'number' ? meta.createdAt : Date.now(),
    updatedAt: typeof meta?.updatedAt === 'number' ? meta.updatedAt : Date.now(),
    processingModeUsed:
      meta?.processingModeUsed === 'hybrid' ? 'hybrid' : 'light',
    sectionVariants: isPlainObject(meta?.sectionVariants)
      ? meta.sectionVariants
      : {},
    hybridMap: hybridMap ?? null,
  };
}

async function listProfileFolders(profile: string): Promise<string[]> {
  const profileDir = resolveSafePath(RESUMES_ROOT, profile);
  try {
    const entries = await fs.readdir(profileDir, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory() && SAFE_ID_RE.test(entry.name))
      .map((entry) => entry.name);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') return [];
    throw err;
  }
}

async function removeFolderIfEmpty(folderPath: string): Promise<void> {
  try {
    const entries = await fs.readdir(folderPath);
    if (entries.length === 0) {
      await fs.rmdir(folderPath);
    }
  } catch {
    // Ignore cleanup errors
  }
}

async function startServer(): Promise<void> {
  await Promise.all([ensureDir(RESUMES_ROOT), ensureDir(SETTINGS_ROOT)]);

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '15mb' }));

  const asyncRoute =
    (handler: (req: Request, res: Response) => Promise<void>) =>
    (req: Request, res: Response, next: NextFunction) => {
      handler(req, res).catch(next);
    };

  // Storage health / capability probe
  app.get(
    '/api/storage/status',
    asyncRoute(async (_req, res) => {
      await ensureDir(RESUMES_ROOT);
      res.json({
        persistentDisk: true,
        storageDir: 'data/resumes',
        profileCount: ALLOWED_PROFILES.size,
      });
    })
  );

  // Per-profile LLM settings stored at data/settings/<profile>.json
  app.get(
    '/api/settings',
    asyncRoute(async (req, res) => {
      const profile = validateProfile(req.query.profile);
      const filePath = resolveSafePath(SETTINGS_ROOT, `${profile}.json`);
      const settings = await readJsonSafe<Record<string, unknown>>(filePath);
      res.json({ settings });
    })
  );

  app.put(
    '/api/settings',
    asyncRoute(async (req, res) => {
      const profile = validateProfile(req.query.profile);
      if (!isPlainObject(req.body)) {
        throw makeHttpError(400, 'Settings payload must be a JSON object.');
      }
      const cleaned = {
        baseUrl:
          typeof req.body.baseUrl === 'string' && req.body.baseUrl.trim()
            ? req.body.baseUrl.trim()
            : 'http://localhost:11434/v1',
        model:
          typeof req.body.model === 'string' ? req.body.model.trim() : 'llama3.1',
        apiKey: typeof req.body.apiKey === 'string' ? req.body.apiKey : '',
        mockMode: Boolean(req.body.mockMode),
        processingMode:
          req.body.processingMode === 'hybrid' ? 'hybrid' : 'light',
        strongModel:
          typeof req.body.strongModel === 'string'
            ? req.body.strongModel.trim()
            : '',
        updatedAt: Date.now(),
      };
      const filePath = resolveSafePath(SETTINGS_ROOT, `${profile}.json`);
      await writeJsonAtomic(filePath, cleaned);
      res.json({ ok: true, settings: cleaned });
    })
  );

  // List all drafts & published versions for a profile
  app.get(
    '/api/resumes',
    asyncRoute(async (req, res) => {
      const profile = validateProfile(req.query.profile);
      const folders = await listProfileFolders(profile);
      const drafts: Record<string, unknown>[] = [];
      const published: StoredPublishedRecord[] = [];

      for (const fileHash of folders) {
        const folderPath = resolveSafePath(RESUMES_ROOT, profile, fileHash);
        const draft = await readDraftFromFolder(folderPath, fileHash);
        if (draft) drafts.push(draft);

        const pubList = await readJsonSafe<StoredPublishedRecord[]>(
          resolveSafePath(folderPath, 'published.json')
        );
        if (Array.isArray(pubList)) {
          for (const item of pubList) {
            if (isPlainObject(item) && typeof item.id === 'string') {
              published.push(item as StoredPublishedRecord);
            }
          }
        }
      }

      drafts.sort(
        (a, b) => Number(b.updatedAt ?? 0) - Number(a.updatedAt ?? 0)
      );
      published.sort(
        (a, b) => Number(b.publishedAt ?? 0) - Number(a.publishedAt ?? 0)
      );

      res.json({ drafts, published });
    })
  );

  // Read single draft package
  app.get(
    '/api/resumes/:fileHash',
    asyncRoute(async (req, res) => {
      const profile = validateProfile(req.query.profile);
      const fileHash = validateSafeId(req.params.fileHash, 'fileHash');
      const folderPath = resolveSafePath(RESUMES_ROOT, profile, fileHash);
      const draft = await readDraftFromFolder(folderPath, fileHash);
      if (!draft) {
        throw makeHttpError(404, 'Resume not found on disk.');
      }
      res.json({ draft });
    })
  );

  // Save/update full resume JSON package atomically
  app.put(
    '/api/resumes/:fileHash',
    asyncRoute(async (req, res) => {
      const profile = validateProfile(req.query.profile);
      const fileHash = validateSafeId(req.params.fileHash, 'fileHash');
      if (!isPlainObject(req.body)) {
        throw makeHttpError(400, 'Resume payload must be a JSON object.');
      }

      const folderPath = resolveSafePath(RESUMES_ROOT, profile, fileHash);
      await ensureDir(folderPath);

      const source: StoredSourceFile = {
        fileHash,
        fileName:
          typeof req.body.fileName === 'string' && req.body.fileName.trim()
            ? req.body.fileName.trim()
            : 'resume.pdf',
        mimeType:
          typeof req.body.mimeType === 'string'
            ? req.body.mimeType
            : 'application/pdf',
        fileSize:
          typeof req.body.fileSize === 'number' && Number.isFinite(req.body.fileSize)
            ? req.body.fileSize
            : 0,
        pageCount:
          typeof req.body.pageCount === 'number' && Number.isFinite(req.body.pageCount)
            ? Math.max(1, Math.round(req.body.pageCount))
            : 1,
        extractedText:
          typeof req.body.extractedText === 'string' ? req.body.extractedText : '',
        rawBlocks: Array.isArray(req.body.rawBlocks) ? req.body.rawBlocks : [],
      };

      const resumeData = isPlainObject(req.body.resumeData)
        ? req.body.resumeData
        : {};

      const now = Date.now();
      const meta: StoredMetaFile = {
        fileHash,
        processingModeUsed:
          req.body.processingModeUsed === 'hybrid' ? 'hybrid' : 'light',
        selectedTemplate:
          typeof req.body.selectedTemplate === 'string'
            ? req.body.selectedTemplate
            : 'classic',
        templateLayout: isPlainObject(req.body.templateLayout)
          ? req.body.templateLayout
          : {},
        sectionStatuses: isPlainObject(req.body.sectionStatuses)
          ? req.body.sectionStatuses
          : {},
        editedSections: Array.isArray(req.body.editedSections)
          ? req.body.editedSections.filter((s): s is string => typeof s === 'string')
          : [],
        skippedQuestionIds: Array.isArray(req.body.skippedQuestionIds)
          ? req.body.skippedQuestionIds.filter(
              (s): s is string => typeof s === 'string'
            )
          : [],
        currentStep:
          typeof req.body.currentStep === 'number'
            ? Math.max(1, Math.min(6, Math.round(req.body.currentStep)))
            : 2,
        createdAt:
          typeof req.body.createdAt === 'number' && Number.isFinite(req.body.createdAt)
            ? req.body.createdAt
            : now,
        updatedAt:
          typeof req.body.updatedAt === 'number' && Number.isFinite(req.body.updatedAt)
            ? req.body.updatedAt
            : now,
        sectionVariants: isPlainObject(req.body.sectionVariants)
          ? req.body.sectionVariants
          : {},
      };

      const writes: Promise<void>[] = [
        writeJsonAtomic(resolveSafePath(folderPath, 'source.json'), source),
        writeJsonAtomic(resolveSafePath(folderPath, 'resume.json'), resumeData),
        writeJsonAtomic(resolveSafePath(folderPath, 'meta.json'), meta),
      ];

      if (isPlainObject(req.body.hybridMap)) {
        writes.push(
          writeJsonAtomic(
            resolveSafePath(folderPath, 'hybrid-map.json'),
            req.body.hybridMap
          )
        );
      } else if (req.body.hybridMap === null && req.body.clearHybridMap === true) {
        writes.push(unlinkIfExists(resolveSafePath(folderPath, 'hybrid-map.json')));
      }

      await Promise.all(writes);
      res.json({ ok: true, fileHash, updatedAt: meta.updatedAt });
    })
  );

  // Delete a single resume completely (or draft files only when onlyDraft=true)
  app.delete(
    '/api/resumes/:fileHash',
    asyncRoute(async (req, res) => {
      const profile = validateProfile(req.query.profile);
      const fileHash = validateSafeId(req.params.fileHash, 'fileHash');
      const onlyDraft = req.query.onlyDraft === 'true';
      const folderPath = resolveSafePath(RESUMES_ROOT, profile, fileHash);

      let deletedPublishedCount = 0;
      const pubFile = resolveSafePath(folderPath, 'published.json');

      if (onlyDraft) {
        await Promise.all([
          unlinkIfExists(resolveSafePath(folderPath, 'source.json')),
          unlinkIfExists(resolveSafePath(folderPath, 'resume.json')),
          unlinkIfExists(resolveSafePath(folderPath, 'meta.json')),
          unlinkIfExists(resolveSafePath(folderPath, 'hybrid-map.json')),
        ]);
        await removeFolderIfEmpty(folderPath);
      } else {
        const existingPub = await readJsonSafe<StoredPublishedRecord[]>(pubFile);
        deletedPublishedCount = Array.isArray(existingPub) ? existingPub.length : 0;
        await fs.rm(folderPath, { recursive: true, force: true });
      }

      res.json({ ok: true, deletedPublishedCount });
    })
  );

  // Clear all draft files for a profile (preserves published.json snapshots)
  app.delete(
    '/api/resumes',
    asyncRoute(async (req, res) => {
      const profile = validateProfile(req.query.profile);
      const folders = await listProfileFolders(profile);
      for (const fileHash of folders) {
        const folderPath = resolveSafePath(RESUMES_ROOT, profile, fileHash);
        await Promise.all([
          unlinkIfExists(resolveSafePath(folderPath, 'source.json')),
          unlinkIfExists(resolveSafePath(folderPath, 'resume.json')),
          unlinkIfExists(resolveSafePath(folderPath, 'meta.json')),
          unlinkIfExists(resolveSafePath(folderPath, 'hybrid-map.json')),
        ]);
        await removeFolderIfEmpty(folderPath);
      }
      res.json({ ok: true });
    })
  );

  // Append a published version snapshot inside the source resume folder
  app.post(
    '/api/published',
    asyncRoute(async (req, res) => {
      const profile = validateProfile(req.query.profile);
      if (!isPlainObject(req.body)) {
        throw makeHttpError(400, 'Published payload must be a JSON object.');
      }
      const sourceHash = validateSafeId(req.body.sourceHash, 'sourceHash');
      const folderPath = resolveSafePath(RESUMES_ROOT, profile, sourceHash);
      await ensureDir(folderPath);

      const pubFile = resolveSafePath(folderPath, 'published.json');
      const existing = (await readJsonSafe<StoredPublishedRecord[]>(pubFile)) ?? [];
      const list = Array.isArray(existing) ? existing : [];
      const maxVersion = list.reduce(
        (max, item) =>
          Math.max(max, typeof item?.version === 'number' ? item.version : 0),
        0
      );
      const version =
        typeof req.body.version === 'number' && req.body.version > maxVersion
          ? Math.round(req.body.version)
          : maxVersion + 1;
      const publishedAt =
        typeof req.body.publishedAt === 'number'
          ? req.body.publishedAt
          : Date.now();
      const id =
        typeof req.body.id === 'string' && SAFE_ID_RE.test(req.body.id)
          ? req.body.id
          : `${sourceHash}-v${version}-${publishedAt}`;

      const record: StoredPublishedRecord = {
        ...req.body,
        id,
        sourceHash,
        version,
        publishedAt,
      };
      list.push(record);
      await writeJsonAtomic(pubFile, list);
      res.json({ ok: true, record });
    })
  );

  // Delete a single published snapshot by id
  app.delete(
    '/api/published/:id',
    asyncRoute(async (req, res) => {
      const profile = validateProfile(req.query.profile);
      const targetId = validateSafeId(req.params.id, 'published id');
      const folders = await listProfileFolders(profile);

      for (const fileHash of folders) {
        const folderPath = resolveSafePath(RESUMES_ROOT, profile, fileHash);
        const pubFile = resolveSafePath(folderPath, 'published.json');
        const list = await readJsonSafe<StoredPublishedRecord[]>(pubFile);
        if (!Array.isArray(list)) continue;
        const filtered = list.filter((item) => item?.id !== targetId);
        if (filtered.length !== list.length) {
          if (filtered.length === 0) {
            await unlinkIfExists(pubFile);
            await removeFolderIfEmpty(folderPath);
          } else {
            await writeJsonAtomic(pubFile, filtered);
          }
          break;
        }
      }

      res.json({ ok: true });
    })
  );

  // Clear all published snapshots for a profile
  app.delete(
    '/api/published',
    asyncRoute(async (req, res) => {
      const profile = validateProfile(req.query.profile);
      const folders = await listProfileFolders(profile);
      for (const fileHash of folders) {
        const folderPath = resolveSafePath(RESUMES_ROOT, profile, fileHash);
        await unlinkIfExists(resolveSafePath(folderPath, 'published.json'));
        await removeFolderIfEmpty(folderPath);
      }
      res.json({ ok: true });
    })
  );

  // JSON error handler for API routes (never leak stack traces or disk paths)
  app.use('/api', (err: HttpError, _req: Request, res: Response, _next: NextFunction) => {
    const status =
      typeof err?.status === 'number' && err.status >= 400 && err.status < 600
        ? err.status
        : 500;
    const message =
      status < 500
        ? err.message
        : 'Local storage request failed. Please try again.';
    res.status(status).json({ error: message });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(resolveSafePath(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(
      `Local Resume Studio running at http://localhost:${port} (disk store: data/resumes)`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start Local Resume Studio server:', err);
  process.exit(1);
});
