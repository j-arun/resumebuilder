import { useState } from 'react';
import {
  BookmarkPlus,
  CheckCircle2,
  Download,
  FileDown,
  FileJson,
  FolderArchive,
  Loader2,
  Presentation,
  Printer,
} from 'lucide-react';
import {
  TEMPLATE_DEFINITIONS,
  type PublishedFormat,
  type PublishedResumeRecord,
  type ResumeData,
  type TemplateId,
  type TemplateLayout,
} from '@/src/types/resume';
import { ResumePreviewSheet } from '@/src/components/ResumePreviewSheet';
import { exportResumeToPdf } from '@/src/lib/exportPdf';
import { exportResumeToDocx } from '@/src/lib/exportDocx';
import { exportResumeToPptx } from '@/src/lib/exportPptx';

interface Step6ExportProps {
  resumeData: ResumeData;
  selectedTemplate: TemplateId;
  layout: TemplateLayout;
  openGapCount: number;
  latestPublishedVersion: number | null;
  totalPublishedCount: number;
  onPublishVersion: (format: PublishedFormat) => Promise<PublishedResumeRecord | null>;
  onOpenFolder: () => void;
  onReviewGaps: () => void;
  onBack: () => void;
}

export function Step6Export({
  resumeData,
  selectedTemplate,
  layout,
  openGapCount,
  latestPublishedVersion,
  totalPublishedCount,
  onPublishVersion,
  onOpenFolder,
  onReviewGaps,
  onBack,
}: Step6ExportProps) {
  const [exporting, setExporting] = useState<'pdf' | 'docx' | 'pptx' | 'print' | 'save' | null>(
    null
  );
  const [includeExpSlide, setIncludeExpSlide] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const tplName =
    TEMPLATE_DEFINITIONS.find((t) => t.id === selectedTemplate)?.name ??
    selectedTemplate;

  const saveVersionSafe = async (format: PublishedFormat): Promise<string> => {
    try {
      const saved = await onPublishVersion(format);
      return saved ? `Saved as v${saved.version} in your Personal Folder.` : '';
    } catch {
      return '';
    }
  };

  const handlePdf = async () => {
    setError(null);
    setFeedback(null);
    setExporting('pdf');
    try {
      exportResumeToPdf(resumeData, selectedTemplate, layout);
      const savedMsg = await saveVersionSafe('pdf');
      setFeedback(
        savedMsg
          ? `PDF downloaded. ${savedMsg}`
          : 'PDF generated with selectable vector text.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setExporting(null);
    }
  };

  const handlePrint = async () => {
    setError(null);
    setFeedback(null);
    setExporting('print');
    try {
      const savedMsg = await saveVersionSafe('print');
      if (savedMsg) {
        setFeedback(`Print view opened. ${savedMsg}`);
      }
      window.print();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open print view.');
    } finally {
      setExporting(null);
    }
  };

  const handleDocx = async () => {
    setError(null);
    setFeedback(null);
    setExporting('docx');
    try {
      await exportResumeToDocx(resumeData, selectedTemplate, layout);
      const savedMsg = await saveVersionSafe('docx');
      setFeedback(
        savedMsg
          ? `DOCX downloaded. ${savedMsg}`
          : 'DOCX document downloaded successfully.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'DOCX export failed.');
    } finally {
      setExporting(null);
    }
  };

  const handlePptx = async () => {
    setError(null);
    setFeedback(null);
    setExporting('pptx');
    try {
      await exportResumeToPptx(resumeData, layout, {
        includeExperienceSlide: includeExpSlide,
        templateId: selectedTemplate,
      });
      const slideCount =
        1 +
        (includeExpSlide && resumeData.experience.items.length > 0 ? 1 : 0) +
        resumeData.projects.items.length;
      const savedMsg = await saveVersionSafe('pptx');
      setFeedback(
        savedMsg
          ? `PPTX deck downloaded (${slideCount} slides). ${savedMsg}`
          : `PPTX deck downloaded (${slideCount} slides).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PPTX export failed.');
    } finally {
      setExporting(null);
    }
  };

  const handleJsonBackup = async () => {
    setError(null);
    setFeedback(null);
    const blob = new Blob([JSON.stringify(resumeData, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const base = (resumeData.contact.fullName || 'Resume')
      .replace(/[^a-zA-Z0-9_\- ]+/g, '')
      .replace(/\s+/g, '_');
    a.download = `${base}_structured.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    const savedMsg = await saveVersionSafe('json');
    setFeedback(
      savedMsg
        ? `Structured JSON saved. ${savedMsg}`
        : 'Structured JSON backup saved locally.'
    );
  };

  const handleManualSnapshot = async () => {
    setError(null);
    setFeedback(null);
    setExporting('save');
    try {
      const saved = await onPublishVersion('pdf');
      if (saved) {
        setFeedback(`Saved as v${saved.version} in your Personal Folder.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save version.');
    } finally {
      setExporting(null);
    }
  };

  const projectCount = resumeData.projects.items.length;

  return (
    <div className="mx-auto max-w-[1380px] px-6 py-8">
      <div className="no-print flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Reviewed resume &amp; export
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Template: {tplName} · {layout.pageSize.toUpperCase()} · Every export automatically saves a versioned copy in your Personal Folder on this device.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {openGapCount > 0 && (
            <button
              type="button"
              onClick={onReviewGaps}
              className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 hover:bg-amber-100 tabular-nums"
            >
              Review {openGapCount} open {openGapCount === 1 ? 'gap' : 'gaps'}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenFolder}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/80 bg-white/75 backdrop-blur-md px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-white shadow-sm tabular-nums"
          >
            <FolderArchive className="h-3.5 w-3.5" />
            <span>Published Folder ({totalPublishedCount})</span>
          </button>
          <button
            type="button"
            onClick={onBack}
            className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Back to Template
          </button>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[330px_1fr] items-start">
        <aside className="no-print space-y-4">
          {/* PDF Card */}
          <div className="rounded-2xl border p-5 space-y-3 glass-panel">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                PDF (Selectable Text)
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Vector text PDF matching your chosen template, accent color, and dragged section order. ATS parsers can read every word.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handlePdf}
                disabled={exporting !== null}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {exporting === 'pdf' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>Download PDF</span>
              </button>
              <button
                type="button"
                onClick={handlePrint}
                disabled={exporting !== null}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {exporting === 'print' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Printer className="h-3.5 w-3.5" />
                )}
                <span>Print / Save Exact View</span>
              </button>
            </div>
          </div>

          {/* DOCX Card */}
          <div className="rounded-2xl border p-5 space-y-3 glass-panel">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Word Document (.docx)
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Editable DOCX built via the docx library honoring section order, accent rules, and Modern two-column table layout.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDocx}
              disabled={exporting !== null}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              {exporting === 'docx' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileDown className="h-3.5 w-3.5" />
              )}
              <span>Download DOCX</span>
            </button>
          </div>

          {/* PPTX Card */}
          <div className="rounded-2xl border p-5 space-y-3 glass-panel">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Slide Deck (.pptx)
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 tabular-nums">
                Profile slide{includeExpSlide && resumeData.experience.items.length > 0 ? ' + experience overview' : ''} + {projectCount} project {projectCount === 1 ? 'slide' : 'slides'} via pptxgenjs.
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={includeExpSlide}
                onChange={(e) => setIncludeExpSlide(e.target.checked)}
                className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              <span>Include Experience overview slide</span>
            </label>
            <button
              type="button"
              onClick={handlePptx}
              disabled={exporting !== null}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              {exporting === 'pptx' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Presentation className="h-3.5 w-3.5" />
              )}
              <span>Download PPTX</span>
            </button>
          </div>

          {/* Personal Folder Version Card */}
          <div className="rounded-2xl border p-5 space-y-3 glass-panel">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Personal Published Folder
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 tabular-nums">
                  {latestPublishedVersion
                    ? `Latest saved version for this resume: v${latestPublishedVersion}. Pull out any version later to edit or remodel.`
                    : 'Exporting saves v1 automatically in your private local folder so you can edit or remodel anytime.'}
                </p>
              </div>
              {latestPublishedVersion && (
                <span className="shrink-0 rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                  v{latestPublishedVersion}
                </span>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handleManualSnapshot}
                disabled={exporting !== null}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                {exporting === 'save' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <BookmarkPlus className="h-3.5 w-3.5" />
                )}
                <span>Save Version to Folder</span>
              </button>
              <button
                type="button"
                onClick={onOpenFolder}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-slate-200 bg-white/60 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-white tabular-nums"
              >
                <FolderArchive className="h-3.5 w-3.5" />
                <span>Open Published Folder ({totalPublishedCount})</span>
              </button>
            </div>
          </div>

          {/* JSON Backup */}
          <button
            type="button"
            onClick={handleJsonBackup}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/80 bg-white/55 backdrop-blur-md px-4 py-2.5 text-xs font-medium text-slate-600 hover:bg-white/80 hover:text-slate-900 shadow-sm transition-colors"
          >
            <FileJson className="h-3.5 w-3.5" />
            <span>Export Structured JSON</span>
          </button>

          {feedback && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3 py-2.5 text-xs text-emerald-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{feedback}</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50/90 px-3 py-2.5 text-xs text-red-900">
              {error}
            </div>
          )}
        </aside>

        {/* Final reviewed resume */}
        <div className="print-container overflow-x-auto pb-10">
          <ResumePreviewSheet
            resumeData={resumeData}
            templateId={selectedTemplate}
            layout={layout}
          />
        </div>
      </div>
    </div>
  );
}
