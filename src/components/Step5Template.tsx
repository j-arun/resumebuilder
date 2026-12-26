import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  GripVertical,
  RotateCcw,
} from 'lucide-react';
import {
  ACCENT_SWATCHES,
  SECTION_META,
  TEMPLATE_DEFINITIONS,
  type MissingFieldQuestion,
  type ResumeData,
  type SectionKey,
  type TemplateId,
  type TemplateLayout,
} from '@/src/types/resume';
import { ResumePreviewSheet } from '@/src/components/ResumePreviewSheet';

interface Step5TemplateProps {
  resumeData: ResumeData;
  selectedTemplate: TemplateId;
  layout: TemplateLayout;
  openQuestions: MissingFieldQuestion[];
  onSelectTemplate: (templateId: TemplateId) => void;
  onChangeLayout: (next: TemplateLayout) => void;
  onResetLayout: () => void;
  onAnswerMissingClick: () => void;
  onBack: () => void;
  onContinue: () => void;
}

export function Step5Template({
  resumeData,
  selectedTemplate,
  layout,
  openQuestions,
  onSelectTemplate,
  onChangeLayout,
  onResetLayout,
  onAnswerMissingClick,
  onBack,
  onContinue,
}: Step5TemplateProps) {
  const [draggingKey, setDraggingKey] = useState<SectionKey | null>(null);
  const [overKey, setOverKey] = useState<SectionKey | null>(null);
  const isTwoCol = selectedTemplate === 'modern';
  const hiddenSet = new Set(layout.hiddenSections);

  const moveSection = (
    sourceKey: SectionKey,
    targetZone: 'main' | 'sidebar',
    targetKey?: SectionKey
  ) => {
    const nextMain = layout.mainOrder.filter((k) => k !== sourceKey);
    const nextSidebar = layout.sidebarOrder.filter((k) => k !== sourceKey);

    if (targetZone === 'sidebar' && isTwoCol) {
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

  const toggleHidden = (key: SectionKey) => {
    const nextHidden = hiddenSet.has(key)
      ? layout.hiddenSections.filter((k) => k !== key)
      : [...layout.hiddenSections, key];
    onChangeLayout({ ...layout, hiddenSections: nextHidden });
  };

  const renderDraggableList = (
    keys: SectionKey[],
    zone: 'main' | 'sidebar',
    label: string
  ) => (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const src =
          (e.dataTransfer.getData('text/plain') as SectionKey) || draggingKey;
        if (src) moveSection(src, zone);
        setDraggingKey(null);
        setOverKey(null);
      }}
      className="space-y-1.5"
    >
      <p className="text-[11px] font-medium text-slate-500">{label}</p>
      {keys.length === 0 ? (
        <div className="rounded border border-dashed border-slate-300 px-3 py-3 text-center text-[11px] text-slate-400">
          Drop a section here
        </div>
      ) : (
        keys.map((key) => {
          const isHidden = hiddenSet.has(key);
          const isOver = overKey === key;
          return (
            <div
              key={key}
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
                e.stopPropagation();
                if (draggingKey && draggingKey !== key) setOverKey(key);
              }}
              onDragLeave={() => {
                if (overKey === key) setOverKey(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const src =
                  (e.dataTransfer.getData('text/plain') as SectionKey) ||
                  draggingKey;
                if (src && src !== key) moveSection(src, zone, key);
                setDraggingKey(null);
                setOverKey(null);
              }}
              className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-xs transition-all cursor-grab active:cursor-grabbing ${
                isOver
                  ? 'border-blue-600 bg-blue-50'
                  : isHidden
                    ? 'border-slate-200 bg-slate-50 text-slate-400'
                    : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <GripVertical className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span className={isHidden ? 'line-through truncate' : 'truncate'}>
                  {SECTION_META[key].label}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {isTwoCol && (
                  <button
                    type="button"
                    onClick={() =>
                      moveSection(key, zone === 'main' ? 'sidebar' : 'main')
                    }
                    className="rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                    title={
                      zone === 'main' ? 'Move to sidebar' : 'Move to main column'
                    }
                  >
                    {zone === 'main' ? 'Side' : 'Main'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggleHidden(key)}
                  aria-label={isHidden ? `Show ${key}` : `Hide ${key}`}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                >
                  {isHidden ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
          );
        })
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-[1380px] px-6 py-8">
      <div className="no-print flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Choose template &amp; arrange sections
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Drag sections in the layout panel or directly on the resume page to tailor order and placement.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onBack}
            className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Back
          </button>
          <button
            type="button"
            onClick={onContinue}
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            <span>Proceed to Reviewed Export</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {openQuestions.length > 0 && (
        <div className="no-print mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
          <div className="flex items-center gap-2.5 text-xs text-amber-950">
            <AlertCircle className="h-4 w-4 text-amber-700 shrink-0" />
            <span>
              <strong className="tabular-nums">{openQuestions.length}</strong>{' '}
              missing {openQuestions.length === 1 ? 'detail' : 'details'} detected for your active template sections.
            </span>
          </div>
          <button
            type="button"
            onClick={onAnswerMissingClick}
            className="rounded-md border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100/50 transition-colors"
          >
            Answer missing questions
          </button>
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[310px_1fr] items-start">
        {/* Controls sidebar */}
        <aside className="no-print space-y-6 rounded-lg border border-slate-200 bg-white p-5">
          <div>
            <h2 className="text-xs font-semibold text-slate-900">
              Templates (5)
            </h2>
            <div className="mt-2.5 space-y-1.5">
              {TEMPLATE_DEFINITIONS.map((tpl) => {
                const active = tpl.id === selectedTemplate;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onSelectTemplate(tpl.id)}
                    className={`w-full rounded-md border px-3 py-2.5 text-left transition-colors ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <p className="text-xs font-semibold">{tpl.name}</p>
                    <p
                      className={`mt-0.5 text-[11px] leading-snug ${
                        active ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {tpl.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-slate-900">
                Section order
              </h2>
              <button
                type="button"
                onClick={onResetLayout}
                className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </div>
            {renderDraggableList(
              layout.mainOrder,
              'main',
              isTwoCol ? 'Main column' : 'Page flow (top to bottom)'
            )}
            {isTwoCol &&
              renderDraggableList(
                layout.sidebarOrder,
                'sidebar',
                'Left sidebar column'
              )}
          </div>

          <div className="border-t border-slate-100 pt-5 space-y-4">
            <div>
              <p className="text-[11px] font-medium text-slate-600">
                Accent color
              </p>
              <div className="mt-2 flex items-center gap-2">
                {ACCENT_SWATCHES.map((sw) => (
                  <button
                    key={sw.value}
                    type="button"
                    title={sw.label}
                    aria-label={`Accent ${sw.label}`}
                    onClick={() =>
                      onChangeLayout({ ...layout, accentColor: sw.value })
                    }
                    className={`h-6 w-6 rounded-full border-2 transition-transform ${
                      layout.accentColor === sw.value
                        ? 'border-slate-900 scale-110'
                        : 'border-white ring-1 ring-slate-300 hover:scale-105'
                    }`}
                    style={{ backgroundColor: sw.value }}
                  />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-[11px] font-medium text-slate-600">
                  Page size
                </p>
                <div className="mt-1.5 flex rounded-md bg-slate-100 p-0.5">
                  {(['letter', 'a4'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() =>
                        onChangeLayout({ ...layout, pageSize: sz })
                      }
                      className={`flex-1 rounded py-1 text-[11px] font-medium uppercase ${
                        layout.pageSize === sz
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-medium text-slate-600">
                  Spacing
                </p>
                <select
                  value={layout.density}
                  onChange={(e) =>
                    onChangeLayout({
                      ...layout,
                      density: e.target.value as TemplateLayout['density'],
                    })
                  }
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 focus:border-slate-900 focus:outline-none"
                >
                  <option value="compact">Compact</option>
                  <option value="normal">Normal</option>
                  <option value="spacious">Spacious</option>
                </select>
              </div>
            </div>
          </div>
        </aside>

        {/* Live template preview */}
        <div className="print-container overflow-x-auto pb-8">
          <ResumePreviewSheet
            resumeData={resumeData}
            templateId={selectedTemplate}
            layout={layout}
            interactiveDrag
            onMoveSection={moveSection}
          />
        </div>
      </div>
    </div>
  );
}
