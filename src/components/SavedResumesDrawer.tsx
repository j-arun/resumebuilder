import { useState } from 'react';
import {
  FileEdit,
  FolderArchive,
  LayoutTemplate,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CachedResumeRecord,
  PublishedResumeRecord,
} from '@/src/types/resume';
import { TEMPLATE_DEFINITIONS } from '@/src/types/resume';

interface SavedResumesDrawerProps {
  open: boolean;
  initialTab?: 'published' | 'drafts';
  records: CachedResumeRecord[];
  publishedRecords: PublishedResumeRecord[];
  activeFileHash: string | null;
  onClose: () => void;
  onLoad: (record: CachedResumeRecord) => void;
  onDelete: (fileHash: string) => void;
  onClearAll: () => void;
  onLoadPublished: (record: PublishedResumeRecord, targetStep: 4 | 5 | 6) => void;
  onDeletePublished: (id: string) => void;
  onClearPublished: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SavedResumesDrawer({
  open,
  initialTab = 'published',
  records,
  publishedRecords,
  activeFileHash,
  onClose,
  onLoad,
  onDelete,
  onClearAll,
  onLoadPublished,
  onDeletePublished,
  onClearPublished,
}: SavedResumesDrawerProps) {
  const [tab, setTab] = useState<'published' | 'drafts'>(initialTab);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Personal resume folder"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-white/75 bg-white/90 backdrop-blur-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <FolderArchive className="h-5 w-5 text-slate-800 shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Personal Resume Folder
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Published versions and working drafts stored privately on this device.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close personal folder"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Folder Tabs */}
        <div className="flex gap-1 border-b border-slate-200/80 bg-slate-100/60 px-5 pt-2">
          <button
            type="button"
            onClick={() => setTab('published')}
            className={`rounded-t-md border-b-2 px-3 py-2 text-xs font-medium transition-colors tabular-nums ${
              tab === 'published'
                ? 'border-slate-900 bg-white text-slate-900'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Published ({publishedRecords.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('drafts')}
            className={`rounded-t-md border-b-2 px-3 py-2 text-xs font-medium transition-colors tabular-nums ${
              tab === 'drafts'
                ? 'border-slate-900 bg-white text-slate-900'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Drafts ({records.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-200/70">
          {tab === 'published' ? (
            publishedRecords.length === 0 ? (
              <div className="px-6 py-16 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No published resumes yet
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  When you export a resume (PDF, Print, DOCX, or PPTX), a versioned copy (v1, v2, …) is automatically saved here so you can reopen, edit, or remodel it anytime.
                </p>
              </div>
            ) : (
              publishedRecords.map((pub) => {
                const tplName =
                  TEMPLATE_DEFINITIONS.find((t) => t.id === pub.templateId)
                    ?.name ?? pub.templateId;
                return (
                  <div
                    key={pub.id}
                    className="px-5 py-4 hover:bg-slate-50/75 transition-colors space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                            v{pub.version}
                          </span>
                          <span className="truncate text-sm font-semibold text-slate-900">
                            {pub.candidateName}
                          </span>
                          <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase text-slate-600">
                            {pub.format}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-600">
                          {tplName}
                          {pub.headline ? ` · ${pub.headline}` : ''}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                          {formatDate(pub.publishedAt)} · {pub.fileName}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeletePublished(pub.id)}
                        aria-label={`Delete version ${pub.version}`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700 transition-colors shrink-0"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onLoadPublished(pub, 4);
                          onClose();
                        }}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-800 hover:bg-slate-50"
                      >
                        <FileEdit className="h-3 w-3" />
                        <span>Edit Content</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onLoadPublished(pub, 5);
                          onClose();
                        }}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-slate-800"
                      >
                        <LayoutTemplate className="h-3 w-3" />
                        <span>Remodel</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )
          ) : records.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <p className="text-sm font-medium text-slate-700">
                No working drafts yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Uploaded PDF/DOCX files, extracted text, edits, and chosen templates are saved here automatically while you work.
              </p>
            </div>
          ) : (
            records.map((rec) => {
              const isCurrent = rec.fileHash === activeFileHash;
              const tplName =
                TEMPLATE_DEFINITIONS.find((t) => t.id === rec.selectedTemplate)
                  ?.name ?? rec.selectedTemplate;
              return (
                <div
                  key={rec.fileHash}
                  className={`px-5 py-4 transition-colors ${
                    isCurrent ? 'bg-slate-50/90' : 'hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        onLoad(rec);
                        onClose();
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-sm font-medium text-slate-900">
                        {rec.fileName}
                        {isCurrent && (
                          <span className="ml-2 text-[11px] font-normal text-blue-700">
                            · Current
                          </span>
                        )}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 tabular-nums">
                        {rec.resumeData.contact.fullName || 'Unnamed candidate'} ·{' '}
                        {tplName} · Step {rec.currentStep}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                        {formatBytes(rec.fileSize)} · {formatDate(rec.updatedAt)}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(rec.fileHash)}
                      aria-label={`Delete ${rec.fileName}`}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700 transition-colors shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {tab === 'published' && publishedRecords.length > 0 && (
          <div className="border-t border-slate-200/80 px-5 py-3.5 flex items-center justify-between">
            <span className="text-xs text-slate-500 tabular-nums">
              {publishedRecords.length} saved{' '}
              {publishedRecords.length === 1 ? 'version' : 'versions'}
            </span>
            <button
              type="button"
              onClick={onClearPublished}
              className="text-xs font-medium text-red-700 hover:text-red-800"
            >
              Clear published
            </button>
          </div>
        )}

        {tab === 'drafts' && records.length > 0 && (
          <div className="border-t border-slate-200/80 px-5 py-3.5 flex items-center justify-between">
            <span className="text-xs text-slate-500 tabular-nums">
              {records.length} {records.length === 1 ? 'draft' : 'drafts'} stored locally
            </span>
            <button
              type="button"
              onClick={onClearAll}
              className="text-xs font-medium text-red-700 hover:text-red-800"
            >
              Clear all drafts
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
