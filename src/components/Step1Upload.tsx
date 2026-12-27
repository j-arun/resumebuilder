import { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Download,
  FileEdit,
  FileJson,
  FilePlus2,
  FileText,
  FolderArchive,
  History,
  LayoutTemplate,
  Loader2,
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
import { HowItWorksGuide } from '@/src/components/HowItWorksGuide';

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

interface Step1UploadProps {
  latestPublished?: PublishedResumeRecord | null;
  latestDraft?: CachedResumeRecord | null;
  publishedCount?: number;
  onFreshUpload: (payload: UploadedPayload) => void;
  onLoadCached: (record: CachedResumeRecord) => void;
  onLoadPublished?: (record: PublishedResumeRecord, targetStep: 4 | 5 | 6) => void;
  onImportLoadedJson?: (file: File) => Promise<void>;
  onExportLoadedJson?: (source: CachedResumeRecord | PublishedResumeRecord) => void;
  onOpenFolder?: () => void;
}

export function Step1Upload({
  latestPublished = null,
  latestDraft = null,
  publishedCount = 0,
  onFreshUpload,
  onLoadCached,
  onLoadPublished,
  onImportLoadedJson,
  onExportLoadedJson,
  onOpenFolder,
}: Step1UploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const uploadBoxRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<'upload' | 'sample'>('upload');
  const [dragActive, setDragActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cacheHit, setCacheHit] = useState<{
    record: CachedResumeRecord;
    freshPayload: UploadedPayload;
  } | null>(null);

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

      const existing = await getCachedResume(fileHash);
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
      const existing = await getCachedResume(fileHash);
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

  return (
    <div className="mx-auto max-w-4xl px-6 py-14">
      <div className="text-center">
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

      {/* Opening choice: edit current/published resume vs work on a new one */}
      {(latestPublished || latestDraft) && (
        <section className="mt-8 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border p-5 glass-panel flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <FolderArchive className="h-3.5 w-3.5 text-slate-700" />
                  <span>
                    {latestPublished ? 'Loaded Resume (Published)' : 'Loaded Resume (Saved)'}
                  </span>
                </span>
                {latestPublished && (
                  <span className="inline-flex items-center rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                    v{latestPublished.version}
                  </span>
                )}
              </div>

              {latestPublished ? (
                <div>
                  <h2 className="text-base font-semibold text-slate-900 truncate">
                    {latestPublished.candidateName}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {TEMPLATE_DEFINITIONS.find((t) => t.id === latestPublished.templateId)
                      ?.name ?? latestPublished.templateId}
                    {latestPublished.headline ? ` · ${latestPublished.headline}` : ''}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                    {latestPublished.resumeData.experience.items.length} roles ·{' '}
                    {latestPublished.resumeData.projects.items.length} key projects
                    {(latestPublished.resumeData.roleGroups?.length ?? 0) > 0
                      ? ` · ${latestPublished.resumeData.roleGroups!.length} role groups`
                      : ''}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                    Saved in memory {new Date(latestPublished.publishedAt).toLocaleString()} — no LLM re-run needed
                  </p>
                </div>
              ) : latestDraft ? (
                <div>
                  <h2 className="text-base font-semibold text-slate-900 truncate">
                    {latestDraft.resumeData.contact.fullName || latestDraft.fileName}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {TEMPLATE_DEFINITIONS.find((t) => t.id === latestDraft.selectedTemplate)
                      ?.name ?? latestDraft.selectedTemplate}{' '}
                    · Step {latestDraft.currentStep}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                    {latestDraft.resumeData.experience.items.length} roles ·{' '}
                    {latestDraft.resumeData.projects.items.length} key projects
                    {(latestDraft.resumeData.roleGroups?.length ?? 0) > 0
                      ? ` · ${latestDraft.resumeData.roleGroups!.length} role groups`
                      : ''}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                    Saved in memory {new Date(latestDraft.updatedAt).toLocaleString()} — no LLM re-run needed
                  </p>
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {latestPublished && onLoadPublished ? (
                <>
                  <button
                    type="button"
                    onClick={() => onLoadPublished(latestPublished, 4)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <FileEdit className="h-3.5 w-3.5" />
                    <span>Edit Content</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onLoadPublished(latestPublished, 5)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    <LayoutTemplate className="h-3.5 w-3.5" />
                    <span>Remodel</span>
                  </button>
                </>
              ) : latestDraft ? (
                <button
                  type="button"
                  onClick={() => onLoadCached(latestDraft)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <FileEdit className="h-3.5 w-3.5" />
                  <span>Continue Editing</span>
                </button>
              ) : null}
              {onExportLoadedJson && (latestPublished || latestDraft) && (
                <button
                  type="button"
                  onClick={() => onExportLoadedJson((latestPublished || latestDraft)!)}
                  title="Save loaded resume JSON backup"
                  className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-200 bg-white/80 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Save JSON</span>
                </button>
              )}
              {onOpenFolder && (
                <button
                  type="button"
                  onClick={onOpenFolder}
                  className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-200 bg-white/70 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-white tabular-nums"
                >
                  <span>Folder ({publishedCount})</span>
                </button>
              )}
            </div>
          </div>

          <div className="rounded-2xl border p-5 glass-panel flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <FilePlus2 className="h-3.5 w-3.5 text-slate-700" />
                <span>Start Fresh</span>
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Work on a new resume
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Upload a new PDF or DOCX resume, or preview the sample executive profile below without overwriting your saved versions.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setMode('upload');
                uploadBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Upload or Try Sample Below</span>
            </button>
          </div>
        </section>
      )}

      {/* Single unified box with sliding toggle */}
      <div
        ref={uploadBoxRef}
        className={`${latestPublished || latestDraft ? 'mt-6' : 'mt-9'} rounded-2xl border p-6 glass-panel`}
      >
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
            className={`flex min-h-[250px] flex-col items-center justify-center rounded-xl border border-dashed px-6 py-12 text-center transition-colors ${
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
          <div className="flex min-h-[250px] flex-col items-center justify-center rounded-xl border border-white/75 bg-white/45 px-8 py-10 text-center">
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
  );
}
