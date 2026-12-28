import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Download,
  FileEdit,
  FileJson,
  FileText,
  FolderArchive,
  History,
  LayoutTemplate,
  Loader2,
  Scale,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  TEMPLATE_DEFINITIONS,
  type CachedResumeRecord,
  type PublishedResumeRecord,
} from '@/src/types/resume';
import { computeFileHash, getCachedResume } from '@/src/lib/db';
import { OcrRequiredError, parseResumeFile } from '@/src/lib/parser';
import { SAMPLE_RESUME_FILENAME, SAMPLE_RESUME_TEXT } from '@/src/lib/mockData';
import { PROFILE_DEFINITIONS, type ProfileId } from '@/src/lib/profiles';
import { HowItWorksGuide } from '@/src/components/HowItWorksGuide';
import {
  computeResumeModeMetrics,
  formatDurationCompact,
  type ResumeModeMetrics,
} from '@/src/lib/modeMetrics';
import { ResumeModeComparisonModal } from '@/src/components/ResumeModeComparisonModal';

export interface UploadedPayload {
  fileHash: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  fileBlob: ArrayBuffer;
  pageCount: number;
  extractedText: string;
  usedColumnHeuristic: boolean;
}

interface GroupedResumeEntry {
  key: string;
  title: string;
  fileName: string;
  headline: string | null;
  templateName: string;
  rolesCount: number;
  projectsCount: number;
  lastActivityAt: number;
  draft: CachedResumeRecord | null;
  latestPublished: PublishedResumeRecord | null;
  publishedCount: number;
  draftIsNewer: boolean;
  metrics: ResumeModeMetrics;
}

interface Step1UploadProps {
  savedRecords?: CachedResumeRecord[];
  publishedRecords?: PublishedResumeRecord[];
  activeProfile?: ProfileId;
  multiProfileEnabled?: boolean;
  activeFileHash?: string | null;
  onFreshUpload: (payload: UploadedPayload) => void;
  onLoadCached: (record: CachedResumeRecord) => void;
  onLoadPublished?: (record: PublishedResumeRecord, targetStep: 4 | 5 | 6) => void;
  onDeleteResumeCompletely?: (sourceHash: string) => Promise<void> | void;
  onImportLoadedJson?: (file: File) => Promise<void>;
  onExportLoadedJson?: (source: CachedResumeRecord | PublishedResumeRecord) => void;
  onOpenFolder?: () => void;
}

function formatTimestamp(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getTemplateName(templateId: string): string {
  return TEMPLATE_DEFINITIONS.find((t) => t.id === templateId)?.name ?? templateId;
}

export function Step1Upload({
  savedRecords = [],
  publishedRecords = [],
  activeProfile = 'strong',
  multiProfileEnabled = false,
  activeFileHash = null,
  onFreshUpload,
  onLoadCached,
  onLoadPublished,
  onDeleteResumeCompletely,
  onImportLoadedJson,
  onExportLoadedJson,
  onOpenFolder,
}: Step1UploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'upload' | 'sample'>('upload');
  const [dragActive, setDragActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [compareEntryKey, setCompareEntryKey] = useState<string | null>(null);
  const [cacheHit, setCacheHit] = useState<{
    record: CachedResumeRecord;
    freshPayload: UploadedPayload;
  } | null>(null);

  const groupedResumes = useMemo<GroupedResumeEntry[]>(() => {
    const map = new Map<
      string,
      {
        draft: CachedResumeRecord | null;
        published: PublishedResumeRecord[];
      }
    >();

    for (const draft of savedRecords) {
      const existing = map.get(draft.fileHash);
      if (existing) {
        if (!existing.draft || draft.updatedAt > existing.draft.updatedAt) {
          existing.draft = draft;
        }
      } else {
        map.set(draft.fileHash, { draft, published: [] });
      }
    }

    for (const pub of publishedRecords) {
      const existing = map.get(pub.sourceHash);
      if (existing) {
        existing.published.push(pub);
      } else {
        map.set(pub.sourceHash, { draft: null, published: [pub] });
      }
    }

    const entries: GroupedResumeEntry[] = [];
    for (const [key, bucket] of map.entries()) {
      const sortedPub = [...bucket.published].sort(
        (a, b) => b.publishedAt - a.publishedAt
      );
      const latestPublished = sortedPub[0] ?? null;
      const draft = bucket.draft;
      const draftIsNewer = Boolean(
        draft && (!latestPublished || draft.updatedAt > latestPublished.publishedAt)
      );
      const primary = draftIsNewer ? draft! : latestPublished ?? draft!;
      const isDraftPrimary = primary === draft;

      const title = isDraftPrimary
        ? draft!.resumeData.contact.fullName?.trim() || draft!.fileName
        : latestPublished!.candidateName || latestPublished!.fileName;

      const fileName = isDraftPrimary ? draft!.fileName : latestPublished!.fileName;
      const headline = isDraftPrimary
        ? draft!.resumeData.contact.headline ?? null
        : latestPublished!.headline ?? null;
      const templateId = isDraftPrimary
        ? draft!.selectedTemplate
        : latestPublished!.templateId;
      const resumeData = isDraftPrimary
        ? draft!.resumeData
        : latestPublished!.resumeData;
      const lastActivityAt = Math.max(
        draft?.updatedAt ?? 0,
        latestPublished?.publishedAt ?? 0
      );

      entries.push({
        key,
        title,
        fileName,
        headline,
        templateName: getTemplateName(templateId),
        rolesCount: resumeData.experience.items.length,
        projectsCount: resumeData.projects.items.length,
        lastActivityAt,
        draft,
        latestPublished,
        publishedCount: sortedPub.length,
        draftIsNewer,
        metrics: computeResumeModeMetrics(draft?.hybridMap, draft?.sectionVariants),
      });
    }

    return entries.sort((a, b) => b.lastActivityAt - a.lastActivityAt);
  }, [savedRecords, publishedRecords]);

  const handleFile = async (file: File) => {
    setError(null);
    setOcrError(null);
    setCacheHit(null);
    setLoading(true);

    try {
      const buffer = await file.arrayBuffer();
      const fileHash = await computeFileHash(buffer);
      const parsed = await parseResumeFile(file.name, file.type, buffer);

      const payload: UploadedPayload = {
        fileHash,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        fileSize: file.size,
        fileBlob: buffer,
        pageCount: parsed.pageCount,
        extractedText: parsed.text,
        usedColumnHeuristic: parsed.usedColumnHeuristic,
      };

      const existing = await getCachedResume(fileHash, activeProfile);
      if (existing) {
        setCacheHit({ record: existing, freshPayload: payload });
        setLoading(false);
        return;
      }

      onFreshUpload(payload);
    } catch (err) {
      if (err instanceof OcrRequiredError) {
        setOcrError(err.message);
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Failed to parse file. Please try another PDF or DOCX.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSampleLoad = async () => {
    setError(null);
    setOcrError(null);
    setCacheHit(null);
    setLoading(true);
    try {
      const encoded = new TextEncoder().encode(SAMPLE_RESUME_TEXT);
      const buffer = encoded.buffer.slice(
        encoded.byteOffset,
        encoded.byteOffset + encoded.byteLength
      );
      const fileHash = await computeFileHash(buffer);
      const existing = await getCachedResume(fileHash, activeProfile);
      const payload: UploadedPayload = {
        fileHash,
        fileName: SAMPLE_RESUME_FILENAME,
        mimeType: 'application/pdf',
        fileSize: buffer.byteLength,
        fileBlob: buffer,
        pageCount: 2,
        extractedText: SAMPLE_RESUME_TEXT,
        usedColumnHeuristic: false,
      };
      if (existing) {
        setCacheHit({ record: existing, freshPayload: payload });
      } else {
        onFreshUpload(payload);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmDelete = async (key: string) => {
    if (!onDeleteResumeCompletely) return;
    setDeletingKey(key);
    try {
      await onDeleteResumeCompletely(key);
      if (cacheHit?.record.fileHash === key) {
        setCacheHit(null);
      }
      setConfirmDeleteKey(null);
    } finally {
      setDeletingKey(null);
    }
  };

  const profileDef = PROFILE_DEFINITIONS[activeProfile];

  return (
    <div className="mx-auto max-w-[1380px] px-4 py-8 sm:px-6 lg:py-10">
      <div className="grid items-start gap-6 lg:grid-cols-[330px_minmax(0,1fr)]">
        {/* Left-hand sidebar: all loaded/explored resumes in the current workspace */}
        <aside
          aria-label="Loaded resumes"
          className="order-2 lg:order-1 lg:sticky lg:top-6 rounded-2xl border glass-panel flex flex-col overflow-hidden lg:max-h-[calc(100vh-110px)]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-3.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <FolderArchive className="h-4 w-4 text-slate-700 shrink-0" />
                <h2 className="text-sm font-semibold text-slate-900 truncate">
                  Loaded Resumes
                </h2>
                <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 tabular-nums">
                  {groupedResumes.length}
                </span>
              </div>
              {multiProfileEnabled && (
                <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                  <span className={`h-2 w-2 rounded-full shrink-0 ${profileDef.dotClass}`} />
                  <span>{profileDef.label} workspace</span>
                </p>
              )}
            </div>
            {onOpenFolder && publishedRecords.length > 0 && (
              <button
                type="button"
                onClick={onOpenFolder}
                className="rounded-md border border-slate-200 bg-white/80 px-2 py-1 text-[10.5px] font-medium text-slate-700 hover:bg-white shrink-0 tabular-nums"
              >
                Versions ({publishedRecords.length})
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-200/70">
            {groupedResumes.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <p className="text-xs font-medium text-slate-700">
                  No saved resumes yet
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  Resumes you upload, load from JSON, or try from the sample will stay listed here for quick access.
                </p>
              </div>
            ) : (
              groupedResumes.map((item) => {
                const isConfirming = confirmDeleteKey === item.key;
                const isDeleting = deletingKey === item.key;
                const isActive = Boolean(activeFileHash && activeFileHash === item.key);
                const exportSource =
                  item.draftIsNewer || !item.latestPublished
                    ? item.draft
                    : item.latestPublished;

                return (
                  <div
                    key={item.key}
                    className={`px-4 py-3.5 space-y-2.5 transition-colors ${
                      isActive ? 'bg-slate-900/[0.04]' : 'hover:bg-white/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="truncate text-[13px] font-semibold text-slate-900">
                            {item.title}
                          </h3>
                          {item.latestPublished && (
                            <span className="inline-flex items-center rounded bg-slate-900 px-1.5 py-0.5 text-[9.5px] font-semibold text-white tabular-nums shrink-0">
                              v{item.latestPublished.version}
                            </span>
                          )}
                          {isActive && (
                            <span className="text-[10px] font-medium text-blue-700 shrink-0">
                              Open
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-slate-600">
                          {item.templateName}
                          {item.draft && item.draftIsNewer
                            ? ` · Draft (Step ${item.draft.currentStep})`
                            : item.latestPublished
                              ? ` · Published (${item.latestPublished.format.toUpperCase()})`
                              : ''}
                        </p>
                        <p className="mt-0.5 truncate text-[10.5px] text-slate-500 tabular-nums">
                          {item.rolesCount} {item.rolesCount === 1 ? 'role' : 'roles'} ·{' '}
                          {item.projectsCount} {item.projectsCount === 1 ? 'project' : 'projects'}
                          {item.publishedCount > 1 ? ` · ${item.publishedCount} versions` : ''}
                        </p>
                        <p className="mt-0.5 truncate text-[10.5px] text-slate-400 tabular-nums">
                          {formatTimestamp(item.lastActivityAt)} · {item.fileName}
                        </p>
                        {item.metrics.hasAnyData && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-mono tabular-nums text-slate-600">
                            {item.metrics.phase1DurationMs !== null && (
                              <span>
                                P1 {formatDurationCompact(item.metrics.phase1DurationMs)}
                              </span>
                            )}
                            {item.metrics.lightTotalMs !== null && (
                              <span className="text-emerald-700">
                                L {formatDurationCompact(item.metrics.lightTotalMs)}
                              </span>
                            )}
                            {item.metrics.strongTotalMs !== null && (
                              <span className="text-blue-800">
                                S {formatDurationCompact(item.metrics.strongTotalMs)}
                              </span>
                            )}
                            {item.metrics.hasBothModes && (
                              <span
                                className={`rounded px-1.5 py-0.5 font-sans font-medium ${
                                  item.metrics.diffSectionCount > 0
                                    ? 'bg-amber-100 text-amber-900'
                                    : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                {item.metrics.diffSectionCount > 0
                                  ? `${item.metrics.diffSectionCount} diff${item.metrics.diffSectionCount === 1 ? '' : 's'}`
                                  : 'Same'}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      {onDeleteResumeCompletely && !isConfirming && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(item.key)}
                          title="Delete this resume and all saved versions"
                          aria-label={`Delete ${item.title}`}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700 transition-colors shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {isConfirming ? (
                      <div className="rounded-lg border border-red-200 bg-red-50/90 p-2.5 space-y-2">
                        <p className="text-[11px] leading-snug text-red-900">
                          Permanently delete this resume
                          {item.publishedCount > 0
                            ? ` and all ${item.publishedCount} saved version${item.publishedCount === 1 ? '' : 's'}`
                            : ''}
                          ?
                        </p>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => handleConfirmDelete(item.key)}
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded-md bg-red-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-red-800 disabled:opacity-50"
                          >
                            {isDeleting ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Trash2 className="h-3 w-3" />
                            )}
                            <span>Delete everything</span>
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteKey(null)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.draft && item.draftIsNewer ? (
                          <button
                            type="button"
                            onClick={() => onLoadCached(item.draft!)}
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-slate-800"
                          >
                            <FileEdit className="h-3 w-3" />
                            <span>Continue Editing</span>
                          </button>
                        ) : item.latestPublished && onLoadPublished ? (
                          <>
                            <button
                              type="button"
                              onClick={() => onLoadPublished(item.latestPublished!, 4)}
                              className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-800 hover:bg-slate-50"
                            >
                              <FileEdit className="h-3 w-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onLoadPublished(item.latestPublished!, 5)}
                              className="inline-flex flex-1 items-center justify-center gap-1 rounded-md bg-slate-900 px-2 py-1.5 text-[11px] font-medium text-white hover:bg-slate-800"
                            >
                              <LayoutTemplate className="h-3 w-3" />
                              <span>Remodel</span>
                            </button>
                          </>
                        ) : item.draft ? (
                          <button
                            type="button"
                            onClick={() => onLoadCached(item.draft!)}
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-slate-800"
                          >
                            <FileEdit className="h-3 w-3" />
                            <span>Continue Editing</span>
                          </button>
                        ) : null}

                        {item.metrics.hasAnyData && (
                          <button
                            type="button"
                            onClick={() => setCompareEntryKey(item.key)}
                            title={
                              item.metrics.hasBothModes
                                ? 'Compare Light vs Strong timing and data differences'
                                : 'View Phase 1 & Phase 2 timing metrics'
                            }
                            aria-label={`View metrics for ${item.title}`}
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-medium shrink-0 transition-colors ${
                              item.metrics.hasBothModes
                                ? 'border-blue-200 bg-blue-50 text-blue-900 hover:bg-blue-100'
                                : 'border-slate-200 bg-white/85 text-slate-700 hover:bg-white'
                            }`}
                          >
                            <Scale className="h-3 w-3" />
                            <span>{item.metrics.hasBothModes ? 'Diff' : 'Metrics'}</span>
                          </button>
                        )}

                        {onExportLoadedJson && exportSource && (
                          <button
                            type="button"
                            onClick={() => onExportLoadedJson(exportSource)}
                            title="Download JSON backup"
                            aria-label={`Download JSON for ${item.title}`}
                            className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white/85 p-1.5 text-slate-700 hover:bg-white shrink-0"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Main area: always Upload Resume / Try Sample Resume */}
        <div className="order-1 lg:order-2 min-w-0">
          <div className="text-center lg:pt-2">
            <h1
              className="text-3xl font-semibold tracking-tight text-slate-900"
              style={{ textWrap: 'balance' }}
            >
              Structure and tailor your resume entirely on your machine
            </h1>
            <p className="mx-auto mt-3 max-w-xl text-[15px] leading-relaxed text-slate-600">
              Drop your PDF or Word resume, arrange sections, fill any missing details, choose an executive or standard template, and export cleanly.
            </p>
          </div>

          {/* Single unified box with sliding toggle */}
          <div className="mt-8 rounded-2xl border p-6 glass-panel">
            <div className="mx-auto mb-6 grid w-full max-w-sm grid-cols-2 rounded-xl border border-white/70 bg-slate-200/45 p-1 backdrop-blur-md relative">
              <div
                aria-hidden="true"
                className={`absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-lg bg-white/90 shadow-sm transition-transform duration-200 ease-out ${
                  mode === 'upload' ? 'translate-x-1' : 'translate-x-[calc(100%+4px)]'
                }`}
              />
              <button
                type="button"
                onClick={() => {
                  setMode('upload');
                  setError(null);
                  setOcrError(null);
                }}
                className={`relative z-10 rounded-md py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  mode === 'upload' ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Upload Resume
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('sample');
                  setError(null);
                  setOcrError(null);
                }}
                className={`relative z-10 rounded-md py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  mode === 'sample' ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Try Sample Resume
              </button>
            </div>

            {mode === 'upload' ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleFile(file);
                }}
                onClick={() => !loading && inputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    inputRef.current?.click();
                  }
                }}
                className={`flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed px-6 py-12 text-center transition-colors ${
                  dragActive
                    ? 'border-blue-600 bg-blue-50/60'
                    : 'border-slate-300/90 bg-white/45 hover:border-slate-400 hover:bg-white/65'
                }`}
              >
                <input
                  ref={inputRef}
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFile(file);
                    e.target.value = '';
                  }}
                />

                {loading ? (
                  <>
                    <Loader2 className="h-8 w-8 animate-spin text-slate-700" />
                    <p className="mt-4 text-sm font-medium text-slate-900">
                      Reading document...
                    </p>
                  </>
                ) : (
                  <>
                    <div className="flex h-12 w-12 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700">
                      <Upload className="h-5 w-5" />
                    </div>
                    <p className="mt-4 text-sm font-medium text-slate-900">
                      Drop a PDF or DOCX resume here, or click to browse
                    </p>
                    <p className="mt-1.5 text-xs text-slate-500">
                      Supports searchable PDF (.pdf) and Word (.docx) files
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div className="flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-white/75 bg-white/45 px-8 py-10 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700">
                  <FileText className="h-5 w-5" />
                </div>
                <p className="mt-4 text-base font-semibold text-slate-900">
                  Maya Patel — Principal Platform Engineer
                </p>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-600">
                  Explore section splitting, executive charts, missing-detail questions, and PDF/DOCX export (PowerPoint PPTX is work in progress) with a complete sample resume.
                </p>
                <button
                  type="button"
                  onClick={handleSampleLoad}
                  disabled={loading}
                  className="mt-5 inline-flex items-center gap-2 rounded-md bg-slate-900 px-5 py-2.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors disabled:opacity-50"
                >
                  {loading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ArrowRight className="h-3.5 w-3.5" />
                  )}
                  <span>Preview with Sample Resume</span>
                </button>
              </div>
            )}

            {ocrError && (
              <div className="mt-4 flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4">
                <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700 mt-0.5" />
                <div className="text-sm text-amber-950">
                  <p className="font-semibold">OCR required for this PDF</p>
                  <p className="mt-1 text-xs leading-relaxed text-amber-900">
                    {ocrError} Please run local OCR and upload the searchable PDF or DOCX version.
                  </p>
                </div>
              </div>
            )}

            {error && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-900">
                {error}
              </div>
            )}

            {cacheHit && (
              <div className="mt-4 rounded-lg border border-slate-300 bg-slate-50 p-4">
                <div className="flex items-start gap-3">
                  <History className="h-5 w-5 shrink-0 text-blue-700 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      Previously saved version found
                    </p>
                    <p className="mt-1 text-xs text-slate-600 tabular-nums">
                      {cacheHit.record.fileName} was last updated on{' '}
                      {new Date(cacheHit.record.updatedAt).toLocaleString()} at Step{' '}
                      {cacheHit.record.currentStep}.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onLoadCached(cacheHit.record)}
                        className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors"
                      >
                        Restore Saved Work
                      </button>
                      <button
                        type="button"
                        onClick={() => onFreshUpload(cacheHit.freshPayload)}
                        className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                      >
                        Start Fresh from File
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {onImportLoadedJson && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3.5">
                <input
                  ref={jsonInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setError(null);
                    setLoading(true);
                    try {
                      await onImportLoadedJson(file);
                    } catch (err) {
                      setError(
                        err instanceof Error
                          ? err.message
                          : 'Could not load that resume JSON file.'
                      );
                    } finally {
                      setLoading(false);
                    }
                  }}
                />
                <p className="text-[11px] text-slate-500">
                  Already processed with your LLM? Load your saved resume JSON directly into memory without re-running.
                </p>
                <button
                  type="button"
                  onClick={() => jsonInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 shrink-0"
                >
                  <FileJson className="h-3.5 w-3.5 text-slate-600" />
                  <span>Load Saved Resume JSON</span>
                </button>
              </div>
            )}
          </div>

          <HowItWorksGuide />
        </div>
      </div>

      {(() => {
        const entry = compareEntryKey
          ? groupedResumes.find((g) => g.key === compareEntryKey) ?? null
          : null;
        return (
          <ResumeModeComparisonModal
            open={Boolean(entry)}
            resumeTitle={entry?.title ?? ''}
            fileName={entry?.fileName}
            hybridMap={entry?.draft?.hybridMap}
            sectionVariants={entry?.draft?.sectionVariants}
            activeResumeData={entry?.draft?.resumeData}
            onClose={() => setCompareEntryKey(null)}
          />
        );
      })()}
    </div>
  );
}
