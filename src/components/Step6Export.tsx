import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  CheckCircle2,
  Download,
  FileDown,
  FileJson,
  FolderArchive,
  GripVertical,
  Loader2,
  Presentation,
  Printer,
  Sparkles,
} from 'lucide-react';
import {
  SECTION_META,
  TEMPLATE_DEFINITIONS,
  shouldUseSeparateProjectsPage,
  type PublishedFormat,
  type PublishedResumeRecord,
  type ResumeData,
  type SectionKey,
  type TemplateId,
  type TemplateLayout,
} from '@/src/types/resume';
import { ResumePreviewSheet } from '@/src/components/ResumePreviewSheet';
import { exportResumeToPdf } from '@/src/lib/exportPdf';
import { exportResumeToDocx } from '@/src/lib/exportDocx';
import { exportResumeToPptx } from '@/src/lib/exportPptx';
import { PptStudioModal } from '@/src/components/PptStudioModal';

interface Step6ExportProps {
  resumeData: ResumeData;
  selectedTemplate: TemplateId;
  layout: TemplateLayout;
  openGapCount: number;
  skippedGapCount?: number;
  latestPublishedVersion: number | null;
  totalPublishedCount: number;
  onPublishVersion: (format: PublishedFormat) => Promise<PublishedResumeRecord | null>;
  onOpenFolder: () => void;
  onReviewGaps: () => void;
  onBack: () => void;
  onChangeLayout?: (next: TemplateLayout) => void;
  onUpdateResume?: (next: ResumeData) => void;
}

export function Step6Export({
  resumeData,
  selectedTemplate,
  layout,
  openGapCount,
  skippedGapCount = 0,
  latestPublishedVersion,
  totalPublishedCount,
  onPublishVersion,
  onOpenFolder,
  onReviewGaps,
  onBack,
  onChangeLayout,
  onUpdateResume,
}: Step6ExportProps) {
  const [exporting, setExporting] = useState<'pdf' | 'docx' | 'pptx' | 'print' | 'save' | null>(
    null
  );
  const [includeExpSlide, setIncludeExpSlide] = useState(true);
  const [draggingKey, setDraggingKey] = useState<SectionKey | null>(null);
  const [overKey, setOverKey] = useState<SectionKey | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pptStudioOpen, setPptStudioOpen] = useState(false);

  const isTwoCol = selectedTemplate === 'modern';
  const useSeparateProjectsPage = shouldUseSeparateProjectsPage(
    selectedTemplate,
    layout
  );

  const moveSection = (
    sourceKey: SectionKey,
    targetZone: 'main' | 'sidebar',
    targetKey?: SectionKey
  ) => {
    if (!onChangeLayout) return;
    if (!isTwoCol) {
      const combined = [...layout.mainOrder, ...layout.sidebarOrder].filter(
        (k) => k !== sourceKey
      );
      if (targetKey) {
        const idx = combined.indexOf(targetKey);
        combined.splice(idx >= 0 ? idx : combined.length, 0, sourceKey);
      } else {
        combined.push(sourceKey);
      }
      onChangeLayout({
        ...layout,
        mainOrder: combined,
        sidebarOrder: [],
      });
      return;
    }

    const nextMain = layout.mainOrder.filter((k) => k !== sourceKey);
    const nextSidebar = layout.sidebarOrder.filter((k) => k !== sourceKey);
    if (targetZone === 'sidebar') {
      if (targetKey) {
        const idx = nextSidebar.indexOf(targetKey);
        nextSidebar.splice(idx >= 0 ? idx : nextSidebar.length, 0, sourceKey);
      } else {
        nextSidebar.push(sourceKey);
      }
    } else {
      if (targetKey) {
        const idx = nextMain.indexOf(targetKey);
        nextMain.splice(idx >= 0 ? idx : nextMain.length, 0, sourceKey);
      } else {
        nextMain.push(sourceKey);
      }
    }
    onChangeLayout({
      ...layout,
      mainOrder: nextMain,
      sidebarOrder: nextSidebar,
    });
  };

  const moveSectionStep = (key: SectionKey, direction: 'up' | 'down') => {
    if (!onChangeLayout || key === 'other') return;
    const delta = direction === 'up' ? -1 : 1;
    if (!isTwoCol) {
      const combined = [...layout.mainOrder, ...layout.sidebarOrder].filter(
        (k) => k !== 'other'
      );
      const idx = combined.indexOf(key);
      const target = idx + delta;
      if (idx < 0 || target < 0 || target >= combined.length) return;
      [combined[idx], combined[target]] = [combined[target], combined[idx]];
      onChangeLayout({
        ...layout,
        mainOrder: combined,
        sidebarOrder: [],
      });
      return;
    }

    const inMain = layout.mainOrder.includes(key);
    const list = [...(inMain ? layout.mainOrder : layout.sidebarOrder)];
    const idx = list.indexOf(key);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= list.length) return;
    [list[idx], list[target]] = [list[target], list[idx]];
    onChangeLayout({
      ...layout,
      mainOrder: inMain ? list : layout.mainOrder,
      sidebarOrder: inMain ? layout.sidebarOrder : list,
    });
  };

  const handleToggleProjectsPage = (separate: boolean) => {
    if (!onChangeLayout) return;
    onChangeLayout({
      ...layout,
      separateProjectsPage: separate,
      layoutVersion: 2,
    });
  };

  const reorderProjects = (fromIndex: number, toIndex: number) => {
    if (!onUpdateResume) return;
    const items = [...resumeData.projects.items];
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= items.length ||
      toIndex >= items.length
    ) {
      return;
    }
    const [moved] = items.splice(fromIndex, 1);
    items.splice(toIndex, 0, moved);
    onUpdateResume({
      ...resumeData,
      projects: {
        ...resumeData.projects,
        items,
      },
    });
  };

  const orderedSections: Array<{
    key: Exclude<SectionKey, 'other'>;
    zone: 'main' | 'sidebar';
  }> = isTwoCol
    ? [
        ...layout.mainOrder
          .filter((k) => k !== 'other')
          .map((key) => ({ key, zone: 'main' as const })),
        ...layout.sidebarOrder
          .filter((k) => k !== 'other')
          .map((key) => ({ key, zone: 'sidebar' as const })),
      ]
    : [...layout.mainOrder, ...layout.sidebarOrder]
        .filter((k) => k !== 'other')
        .map((key) => ({ key, zone: 'main' as const }));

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
          {(openGapCount > 0 || skippedGapCount > 0) && (
            <button
              type="button"
              onClick={onReviewGaps}
              className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 hover:bg-amber-100 tabular-nums"
            >
              {openGapCount > 0
                ? `Review ${openGapCount} open ${openGapCount === 1 ? 'gap' : 'gaps'}`
                : `Revisit ${skippedGapCount} skipped ${skippedGapCount === 1 ? 'gap' : 'gaps'}`}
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
                Selectable, ATS-friendly vector PDF with section icons and spaced project cards (free in Acrobat Reader). Use <strong>Print / Save Exact View</strong> for identical canvas webfonts.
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
                Build a custom 2–4 slide executive deck with live moving design cards and export native PowerPoint locally — zero LLM or cloud APIs needed.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPptStudioOpen(true)}
              disabled={exporting !== null}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Open PPT Studio (Canvas)</span>
            </button>
            <label className="flex items-center gap-2 pt-1 text-[11px] text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={includeExpSlide}
                onChange={(e) => setIncludeExpSlide(e.target.checked)}
                className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              <span>Quick export: include Experience slide</span>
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
              <span>Quick Export PPTX ({1 + (includeExpSlide && resumeData.experience.items.length > 0 ? 1 : 0) + projectCount} slides)</span>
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

          {/* Move Sections / Projects Card */}
          {onChangeLayout && (
            <div className="rounded-2xl border p-5 space-y-3 glass-panel">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Arrange Sections
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Drag sections in the preview or use the arrows below to move Projects (or any section) before exporting.
                </p>
              </div>
              <div className="space-y-1.5">
                {orderedSections.map(({ key, zone }) => {
                  const zoneList =
                    zone === 'sidebar'
                      ? layout.sidebarOrder.filter((k) => k !== 'other')
                      : (isTwoCol
                          ? layout.mainOrder
                          : [...layout.mainOrder, ...layout.sidebarOrder]
                        ).filter((k) => k !== 'other');
                  const zIdx = zoneList.indexOf(key);
                  const isOver = overKey === key;
                  return (
                    <div
                      key={`${zone}-${key}`}
                      draggable
                      onDragStart={(e) => {
                        setDraggingKey(key);
                        e.dataTransfer.setData('text/plain', key);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggingKey(null);
                        setOverKey(null);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (draggingKey && draggingKey !== key) setOverKey(key);
                      }}
                      onDragLeave={() => {
                        if (overKey === key) setOverKey(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const src =
                          (e.dataTransfer.getData('text/plain') as SectionKey) ||
                          draggingKey;
                        if (src && src !== key) moveSection(src, zone, key);
                        setDraggingKey(null);
                        setOverKey(null);
                      }}
                      className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs transition-all cursor-grab active:cursor-grabbing ${
                        isOver
                          ? 'border-blue-600 bg-blue-50'
                          : key === 'projects'
                            ? 'border-slate-300 bg-white font-medium text-slate-900'
                            : 'border-slate-200 bg-white/80 text-slate-700'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <GripVertical className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{SECTION_META[key].label}</span>
                      </span>
                      <span className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveSectionStep(key, 'up')}
                          disabled={zIdx === 0}
                          aria-label={`Move ${SECTION_META[key].label} up`}
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSectionStep(key, 'down')}
                          disabled={zIdx === zoneList.length - 1}
                          aria-label={`Move ${SECTION_META[key].label} down`}
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        {isTwoCol && (
                          <button
                            type="button"
                            onClick={() =>
                              moveSection(key, zone === 'main' ? 'sidebar' : 'main')
                            }
                            className="rounded px-1 py-0.5 text-[10px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            {zone === 'main' ? 'Side' : 'Main'}
                          </button>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
              <label className="flex items-start gap-2 pt-1 text-[11px] leading-snug text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useSeparateProjectsPage}
                  onChange={(e) => handleToggleProjectsPage(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                />
                <span>Put Key Projects on a separate final page</span>
              </label>
            </div>
          )}

          {/* JSON Backup */}
          <button
            type="button"
            onClick={handleJsonBackup}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/80 bg-white/55 backdrop-blur-md px-4 py-2.5 text-xs font-medium text-slate-600 hover:bg-white/80 hover:text-slate-900 shadow-sm transition-colors"
          >
            <FileJson className="h-3.5 w-3.5" />
            <span>Export Structured JSON (incl. Role Groups)</span>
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

        {/* Final reviewed resume (interactive drag & section move before export) */}
        <div className="print-container overflow-x-auto pb-10">
          <ResumePreviewSheet
            resumeData={resumeData}
            templateId={selectedTemplate}
            layout={layout}
            interactiveDrag={Boolean(onChangeLayout || onUpdateResume)}
            onMoveSection={onChangeLayout ? moveSection : undefined}
            onMoveSectionStep={onChangeLayout ? moveSectionStep : undefined}
            onReorderProjects={onUpdateResume ? reorderProjects : undefined}
            onUpdateKeyProjectsDisplay={
              onUpdateResume
                ? (value) =>
                    onUpdateResume({ ...resumeData, keyProjectsDisplay: value })
                : undefined
            }
            onToggleProjectsPage={
              onChangeLayout ? handleToggleProjectsPage : undefined
            }
          />
        </div>
      </div>

      <PptStudioModal
        open={pptStudioOpen}
        resumeData={resumeData}
        layout={layout}
        onExported={async (slideCount) => {
          const savedMsg = await saveVersionSafe('pptx');
          setFeedback(
            savedMsg
              ? `Custom PPTX deck exported (${slideCount} slides). ${savedMsg}`
              : `Custom PPTX deck exported (${slideCount} slides).`
          );
        }}
        onClose={() => setPptStudioOpen(false)}
      />
    </div>
  );
}
