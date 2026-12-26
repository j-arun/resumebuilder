import { Trash2, X } from 'lucide-react';
import type { CachedResumeRecord } from '@/src/types/resume';
import { TEMPLATE_DEFINITIONS } from '@/src/types/resume';

interface SavedResumesDrawerProps {
  open: boolean;
  records: CachedResumeRecord[];
  activeFileHash: string | null;
  onClose: () => void;
  onLoad: (record: CachedResumeRecord) => void;
  onDelete: (fileHash: string) => void;
  onClearAll: () => void;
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
  records,
  activeFileHash,
  onClose,
  onLoad,
  onDelete,
  onClearAll,
}: SavedResumesDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Saved resumes"
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Saved in IndexedDB
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Cached locally by SHA-256 file hash — never leaves this browser.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved resumes"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {records.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <p className="text-sm font-medium text-slate-700">
                No cached resumes yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Uploaded PDF/DOCX files, extracted text, edits, and chosen templates are saved here automatically.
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
                    isCurrent ? 'bg-slate-50' : 'hover:bg-slate-50/70'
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
                        {formatBytes(rec.fileSize)} · {formatDate(rec.updatedAt)} ·{' '}
                        <span className="font-mono">
                          {rec.fileHash.slice(0, 8)}
                        </span>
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

        {records.length > 0 && (
          <div className="border-t border-slate-200 px-5 py-3.5 flex items-center justify-between">
            <span className="text-xs text-slate-500 tabular-nums">
              {records.length} {records.length === 1 ? 'resume' : 'resumes'} stored locally
            </span>
            <button
              type="button"
              onClick={onClearAll}
              className="text-xs font-medium text-red-700 hover:text-red-800"
            >
              Clear all cache
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
