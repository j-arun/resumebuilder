import { useRef, useState } from 'react';
import {
  AlertTriangle,
  FileText,
  History,
  Loader2,
  Upload,
} from 'lucide-react';
import type { CachedResumeRecord, LLMSettings } from '@/src/types/resume';
import { computeFileHash, getCachedResume } from '@/src/lib/db';
import { OcrRequiredError, parseResumeFile } from '@/src/lib/parser';
import { SAMPLE_RESUME_FILENAME, SAMPLE_RESUME_TEXT } from '@/src/lib/mockData';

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
  settings: LLMSettings;
  onToggleMockMode: (enabled: boolean) => void;
  onOpenSettings: () => void;
  onFreshUpload: (payload: UploadedPayload) => void;
  onLoadCached: (record: CachedResumeRecord) => void;
}

export function Step1Upload({
  settings,
  onToggleMockMode,
  onOpenSettings,
  onFreshUpload,
  onLoadCached,
}: Step1UploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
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
    <div className="mx-auto max-w-4xl px-6 py-12">
      <div className="max-w-2xl">
        <h1
          className="text-3xl font-semibold tracking-tight text-slate-900"
          style={{ textWrap: 'balance' }}
        >
          Structure and tailor your resume entirely on your machine
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-slate-600">
          Upload a PDF or Word document. Text is extracted locally in the browser, split into draggable sections, processed one section at a time with your local Ollama endpoint, reviewed for missing facts, and exported to PDF, DOCX, or PPTX.
        </p>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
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
            className={`flex min-h-[260px] flex-col items-center justify-center rounded-lg border border-dashed px-6 py-12 text-center transition-colors ${
              dragActive
                ? 'border-blue-600 bg-blue-50/60'
                : 'border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50/50'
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
                  Reading document locally...
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Extracting text and computing SHA-256 cache key in memory.
                </p>
              </>
            ) : (
              <>
                <div className="flex h-12 w-12 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-700">
                  <Upload className="h-5 w-5" />
                </div>
                <p className="mt-4 text-sm font-medium text-slate-900">
                  Drop a PDF or DOCX resume here, or click to browse
                </p>
                <p className="mt-1.5 text-xs text-slate-500">
                  Parsed client-side with pdf.js and mammoth · Nothing is uploaded to any server
                </p>
              </>
            )}
          </div>

          {ocrError && (
            <div className="mt-4 flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700 mt-0.5" />
              <div className="text-sm text-amber-950">
                <p className="font-semibold">OCR required for this PDF</p>
                <p className="mt-1 text-xs leading-relaxed text-amber-900">
                  {ocrError} Please run local OCR (for example with Tesseract or OCRmyPDF) and upload the searchable PDF or DOCX version.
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
            <div className="mt-4 rounded-lg border border-slate-300 bg-white p-4">
              <div className="flex items-start gap-3">
                <History className="h-5 w-5 shrink-0 text-blue-700 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900">
                    Cached resume found in IndexedDB
                  </p>
                  <p className="mt-1 text-xs text-slate-600 tabular-nums">
                    {cacheHit.record.fileName} (hash{' '}
                    <span className="font-mono">
                      {cacheHit.record.fileHash.slice(0, 10)}
                    </span>
                    ) was last edited on{' '}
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
        </div>

        <aside className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5">
          <div className="space-y-5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Processing Endpoint
              </h2>
              <p className="mt-1 font-mono text-xs text-slate-600 break-all">
                {settings.mockMode ? 'Mock LLM (local dummy data)' : settings.baseUrl}
              </p>
              {!settings.mockMode && (
                <p className="mt-0.5 text-xs text-slate-500">
                  Model: <span className="font-mono text-slate-700">{settings.model}</span>
                </p>
              )}
              <button
                type="button"
                onClick={onOpenSettings}
                className="mt-2.5 text-xs font-medium text-blue-700 hover:text-blue-800"
              >
                Configure endpoint or model
              </button>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-800">
                  Mock LLM mode
                </span>
                <label className="relative inline-flex cursor-pointer items-center shrink-0">
                  <input
                    type="checkbox"
                    checked={settings.mockMode}
                    onChange={(e) => onToggleMockMode(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="h-5 w-9 rounded-full bg-slate-300 peer-checked:bg-slate-900 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4" />
                </label>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
                Enable to walk through every step immediately with deterministic dummy output before connecting Ollama.
              </p>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <h3 className="text-xs font-medium text-slate-800">
                Quick sample
              </h3>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                Load a sample principal engineer resume to test drag-and-drop section splitting, gap questions, and template exports.
              </p>
              <button
                type="button"
                onClick={handleSampleLoad}
                disabled={loading}
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors"
              >
                <FileText className="h-3.5 w-3.5 text-slate-500" />
                <span>Load Sample Resume</span>
              </button>
            </div>
          </div>

          <p className="mt-6 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
            Zero cloud AI · Bundled fonts · Saved locally in IndexedDB
          </p>
        </aside>
      </div>
    </div>
  );
}
