import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  EyeOff,
  Loader2,
  Presentation,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ACCENT_GROUPS,
  type ResumeData,
  type TemplateLayout,
} from '@/src/types/resume';
import {
  SLIDE_TOPICS,
  buildDeckContentModel,
  buildDefaultDeckConfig,
  getTopicDefinition,
  updateSlideCount,
  type DeckContentModel,
  type PptDeckConfig,
  type SlideConfig,
  type SlideDesignId,
  type SlideTopic,
} from '@/src/lib/pptDeck';
import { exportDeckToPptx } from '@/src/lib/exportDeckPptx';

interface PptStudioModalProps {
  open: boolean;
  resumeData: ResumeData;
  layout: TemplateLayout;
  onExported?: (slideCount: number) => Promise<void> | void;
  onClose: () => void;
}

function SlideCanvasView({
  cfg,
  model,
  slideIndex,
  totalSlides,
  compact = false,
}: {
  cfg: SlideConfig;
  model: DeckContentModel;
  slideIndex: number;
  totalSlides: number;
  compact?: boolean;
}) {
  const primary = model.accent.value;
  const secondary = model.accent.secondary;
  const tintBg = model.accent.tintBg;
  const softBorder = model.accent.softBorder;
  const hasPhoto = Boolean(cfg.showPhoto && model.photoDataUrl);

  const px = compact ? 'px-2.5' : 'px-7';
  const py = compact ? 'py-2' : 'py-5';

  return (
    <div
      className="relative flex aspect-[16/9] w-full flex-col overflow-hidden bg-white select-none"
      style={{ color: '#0f172a' }}
    >
      {/* Top dual-accent bar matching PPTX */}
      <div className="flex h-[2%] min-h-[3px] w-full shrink-0">
        <div className="h-full w-[72%]" style={{ backgroundColor: primary }} />
        <div className="h-full w-[28%]" style={{ backgroundColor: secondary }} />
      </div>

      {/* Body */}
      <div className={`flex flex-1 min-h-0 flex-col ${px} ${py} overflow-hidden`}>
        {/* ─── TOPIC 1: SUMMARY & TIMELINE ─── */}
        {cfg.topic === 'summary-timeline' && cfg.designId === 'kpi-banner' && (
          <div className="flex flex-1 min-h-0 flex-col gap-2">
            <div
              className={`-mx-7 -mt-5 flex items-center justify-between gap-3 ${
                compact ? '-mx-2.5 -mt-2 px-2.5 py-2' : 'px-7 py-4'
              }`}
              style={{ backgroundColor: primary }}
            >
              <div className="min-w-0 flex-1">
                <p
                  className={`truncate font-bold text-white ${
                    compact ? 'text-[8px] leading-tight' : 'text-2xl leading-tight'
                  }`}
                >
                  {model.name}
                </p>
                {model.headline && (
                  <p
                    className={`truncate text-slate-200 ${
                      compact ? 'text-[5.5px] mt-0.5' : 'text-xs mt-1'
                    }`}
                  >
                    {model.headline}
                  </p>
                )}
                {!compact && model.contactLine && (
                  <p className="mt-1 truncate text-[10px] text-slate-300">
                    {model.contactLine}
                  </p>
                )}
              </div>
              {hasPhoto && (
                <img
                  src={model.photoDataUrl!}
                  alt=""
                  className={`shrink-0 rounded object-cover object-top ring-1 ring-white/40 ${
                    compact ? 'h-7 w-7' : 'h-16 w-16'
                  }`}
                />
              )}
            </div>

            <div
              className={`grid shrink-0 ${compact ? 'gap-1' : 'gap-2.5'}`}
              style={{
                gridTemplateColumns: `repeat(${Math.max(1, model.kpis.length)}, minmax(0, 1fr))`,
              }}
            >
              {model.kpis.map((k) => (
                <div
                  key={k.label}
                  className={`rounded border ${compact ? 'px-1 py-0.5' : 'px-3 py-2'}`}
                  style={{ backgroundColor: tintBg, borderColor: softBorder }}
                >
                  <p
                    className={`font-bold leading-none ${compact ? 'text-[6.5px]' : 'text-base'}`}
                    style={{ color: primary }}
                  >
                    {k.value}
                  </p>
                  <p
                    className={`font-semibold uppercase text-slate-600 truncate ${
                      compact ? 'text-[4px] mt-0.5' : 'text-[9px] mt-1'
                    }`}
                  >
                    {k.label}
                  </p>
                </div>
              ))}
            </div>

            <div className={`grid flex-1 min-h-0 grid-cols-2 ${compact ? 'gap-1.5' : 'gap-5 pt-1'}`}>
              <p
                className={`overflow-hidden text-slate-700 ${
                  compact ? 'text-[4.5px] leading-tight line-clamp-5' : 'text-[11px] leading-relaxed line-clamp-6'
                }`}
              >
                {model.summaryText || cfg.subtitle}
              </p>
              <div className={`space-y-1 ${compact ? 'space-y-0.5' : 'space-y-2'}`}>
                <p
                  className={`font-bold uppercase tracking-wide ${
                    compact ? 'text-[4.5px]' : 'text-[9px]'
                  }`}
                  style={{ color: secondary }}
                >
                  Experience Mix (Latest First)
                </p>
                {model.roleBars.slice(0, 4).map((rb) => (
                  <div key={rb.label} className="space-y-0.5">
                    <div
                      className={`flex items-center justify-between gap-1 ${
                        compact ? 'text-[4.5px]' : 'text-[10px]'
                      }`}
                    >
                      <span className="truncate font-semibold text-slate-800">{rb.label}</span>
                      <span className="shrink-0 text-slate-500 tabular-nums">{rb.display}</span>
                    </div>
                    <div className={`w-full overflow-hidden rounded-full bg-slate-200 ${compact ? 'h-1' : 'h-2'}`}>
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${rb.pct}%`, backgroundColor: rb.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {cfg.topic === 'summary-timeline' && cfg.designId === 'split-profile' && (
          <div className={`grid flex-1 min-h-0 grid-cols-[36%_1fr] ${compact ? 'gap-1.5' : 'gap-5'}`}>
            <div
              className={`flex flex-col justify-between rounded-lg border min-h-0 overflow-hidden ${
                compact ? 'p-1.5' : 'p-4'
              }`}
              style={{ backgroundColor: tintBg, borderColor: softBorder }}
            >
              <div className="min-h-0 space-y-1.5">
                {hasPhoto && (
                  <img
                    src={model.photoDataUrl!}
                    alt=""
                    className={`rounded-lg object-cover object-top border border-white shadow-xs ${
                      compact ? 'h-8 w-8' : 'h-20 w-20'
                    }`}
                  />
                )}
                <div className="min-w-0">
                  <p
                    className={`font-bold text-slate-900 leading-tight ${
                      compact ? 'text-[6.5px] line-clamp-2' : 'text-lg'
                    }`}
                  >
                    {model.name}
                  </p>
                  {model.headline && (
                    <p
                      className={`font-semibold leading-snug ${
                        compact ? 'text-[4.5px] truncate mt-0.5' : 'text-[10.5px] mt-1 line-clamp-2'
                      }`}
                      style={{ color: primary }}
                    >
                      {model.headline}
                    </p>
                  )}
                </div>
                {!compact && model.contactLine && (
                  <p className="text-[9px] leading-snug text-slate-600 line-clamp-2">
                    {model.contactLine}
                  </p>
                )}
              </div>

              <div className={`grid grid-cols-2 ${compact ? 'gap-0.5 pt-1' : 'gap-2 pt-3 border-t'}`} style={{ borderColor: softBorder }}>
                {model.kpis.slice(0, 4).map((k) => (
                  <div key={k.label} className="min-w-0">
                    <p
                      className={`font-bold leading-none ${compact ? 'text-[5.5px]' : 'text-sm'}`}
                      style={{ color: primary }}
                    >
                      {k.value}
                    </p>
                    <p
                      className={`uppercase font-semibold text-slate-500 truncate ${
                        compact ? 'text-[3.5px]' : 'text-[8px] mt-0.5'
                      }`}
                    >
                      {k.label}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className={`flex flex-1 min-h-0 flex-col justify-between overflow-hidden ${compact ? 'gap-1' : 'gap-3'}`}>
              <div className="min-h-0">
                <p
                  className={`font-bold uppercase tracking-wide ${
                    compact ? 'text-[4.5px] mb-0.5' : 'text-[9px] mb-1.5'
                  }`}
                  style={{ color: primary }}
                >
                  Executive Profile
                </p>
                <p
                  className={`text-slate-700 ${
                    compact ? 'text-[4.5px] leading-tight line-clamp-5' : 'text-[11px] leading-relaxed line-clamp-5'
                  }`}
                >
                  {model.summaryText || cfg.subtitle}
                </p>
              </div>
              <div className={compact ? 'space-y-0.5' : 'space-y-2'}>
                <p
                  className={`font-bold uppercase tracking-wide ${
                    compact ? 'text-[4.5px]' : 'text-[9px]'
                  }`}
                  style={{ color: secondary }}
                >
                  Experience Mix (Latest First)
                </p>
                {model.roleBars.slice(0, 4).map((rb) => (
                  <div key={rb.label} className="space-y-0.5">
                    <div
                      className={`flex items-center justify-between gap-1 ${
                        compact ? 'text-[4.5px]' : 'text-[10px]'
                      }`}
                    >
                      <span className="truncate font-semibold text-slate-900">{rb.label}</span>
                      <span className="shrink-0 text-slate-600 tabular-nums">{rb.display}</span>
                    </div>
                    <div className={`w-full overflow-hidden rounded-full bg-slate-100 ${compact ? 'h-1' : 'h-2'}`}>
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${rb.pct}%`, backgroundColor: rb.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {cfg.topic === 'summary-timeline' &&
          cfg.designId !== 'kpi-banner' &&
          cfg.designId !== 'split-profile' && (
          <div className={`flex flex-1 min-h-0 flex-col ${compact ? 'gap-1.5' : 'gap-3.5'}`}>
            <div
              className={`flex items-start justify-between gap-3 border-b ${
                compact ? 'pb-1' : 'pb-3'
              }`}
              style={{ borderColor: softBorder }}
            >
              <div className="min-w-0 flex-1">
                <p
                  className={`truncate font-bold text-slate-900 ${
                    compact ? 'text-[8.5px] leading-tight' : 'text-2xl leading-tight'
                  }`}
                >
                  {model.name}
                </p>
                {model.headline && (
                  <p
                    className={`truncate font-semibold ${
                      compact ? 'text-[5.5px]' : 'text-xs mt-0.5'
                    }`}
                    style={{ color: primary }}
                  >
                    {model.headline}
                  </p>
                )}
                {!compact && model.contactLine && (
                  <p className="mt-1 truncate text-[10px] text-slate-500">
                    {model.contactLine}
                  </p>
                )}
              </div>
              {hasPhoto && (
                <img
                  src={model.photoDataUrl!}
                  alt=""
                  className={`shrink-0 rounded object-cover object-top border border-slate-200 ${
                    compact ? 'h-7 w-7' : 'h-16 w-16'
                  }`}
                />
              )}
            </div>

            {cfg.designId === 'editorial-arc' ? (
              <div className={`grid flex-1 min-h-0 grid-cols-2 ${compact ? 'gap-2' : 'gap-6'}`}>
                <div className="min-h-0 overflow-hidden">
                  <p
                    className={`font-bold uppercase tracking-wide ${
                      compact ? 'text-[4.5px] mb-0.5' : 'text-[9px] mb-1.5'
                    }`}
                    style={{ color: primary }}
                  >
                    Executive Summary
                  </p>
                  <p
                    className={`text-slate-700 ${
                      compact ? 'text-[4.8px] leading-tight line-clamp-6' : 'text-[11.5px] leading-relaxed line-clamp-8'
                    }`}
                  >
                    {model.summaryText || cfg.subtitle}
                  </p>
                </div>
                <div className="min-h-0 overflow-hidden">
                  <p
                    className={`font-bold uppercase tracking-wide ${
                      compact ? 'text-[4.5px] mb-1' : 'text-[9px] mb-2'
                    }`}
                    style={{ color: secondary }}
                  >
                    Recent Career Arc
                  </p>
                  <div
                    className={`border-l-2 pl-2.5 ${compact ? 'space-y-1 pl-1.5' : 'space-y-3 pl-3.5'}`}
                    style={{ borderColor: softBorder }}
                  >
                    {model.timelines.slice(0, 4).map((t, i) => (
                      <div key={i} className="relative">
                        <span
                          className={`absolute rounded-full ${
                            compact ? '-left-[9px] top-0.5 h-1.5 w-1.5' : '-left-[19px] top-1 h-2.5 w-2.5'
                          }`}
                          style={{ backgroundColor: t.color }}
                        />
                        <p
                          className={`truncate font-semibold text-slate-900 ${
                            compact ? 'text-[5px]' : 'text-[11px]'
                          }`}
                        >
                          {t.label}
                          {t.dates ? ` · ${t.dates}` : ''}
                        </p>
                        {!compact && (
                          <p className="truncate text-[9.5px] text-slate-500">
                            {t.secondary || t.highlight}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div
                  className={`grid shrink-0 ${compact ? 'gap-1' : 'gap-2.5'}`}
                  style={{
                    gridTemplateColumns: `repeat(${Math.max(1, model.kpis.length)}, minmax(0, 1fr))`,
                  }}
                >
                  {model.kpis.map((k) => (
                    <div
                      key={k.label}
                      className={`rounded border ${compact ? 'px-1 py-0.5' : 'px-3 py-1.5'}`}
                      style={{ backgroundColor: tintBg, borderColor: softBorder }}
                    >
                      <p
                        className={`font-bold leading-none ${compact ? 'text-[6.5px]' : 'text-base'}`}
                        style={{ color: primary }}
                      >
                        {k.value}
                      </p>
                      <p
                        className={`font-semibold uppercase text-slate-600 truncate ${
                          compact ? 'text-[4px] mt-0.5' : 'text-[9px] mt-0.5'
                        }`}
                      >
                        {k.label}
                      </p>
                    </div>
                  ))}
                </div>

                <div className={`grid flex-1 min-h-0 grid-cols-2 ${compact ? 'gap-1.5' : 'gap-5'}`}>
                  <div className="min-h-0 overflow-hidden">
                    <p
                      className={`font-bold uppercase tracking-wide ${
                        compact ? 'text-[4.5px] mb-0.5' : 'text-[9px] mb-1.5'
                      }`}
                      style={{ color: primary }}
                    >
                      Career Summary
                    </p>
                    <p
                      className={`text-slate-700 ${
                        compact ? 'text-[4.6px] leading-tight line-clamp-5' : 'text-[11px] leading-relaxed line-clamp-6'
                      }`}
                    >
                      {model.summaryText || cfg.subtitle}
                    </p>
                  </div>
                  <div
                    className={`rounded-lg border min-h-0 overflow-hidden ${
                      compact ? 'p-1.5' : 'p-3.5'
                    }`}
                    style={{ backgroundColor: tintBg, borderColor: softBorder }}
                  >
                    <p
                      className={`font-bold uppercase tracking-wide ${
                        compact ? 'text-[4.5px] mb-1' : 'text-[9px] mb-2'
                      }`}
                      style={{ color: secondary }}
                    >
                      Experience Mix (Latest First)
                    </p>
                    <div className={compact ? 'space-y-0.5' : 'space-y-2'}>
                      {model.roleBars.slice(0, 4).map((rb) => (
                        <div key={rb.label} className="space-y-0.5">
                          <div
                            className={`flex items-center justify-between gap-1 ${
                              compact ? 'text-[4.5px]' : 'text-[10px]'
                            }`}
                          >
                            <span className="truncate font-semibold text-slate-900">
                              {rb.label}
                            </span>
                            <span className="shrink-0 text-slate-600 tabular-nums">
                              {rb.display}
                            </span>
                          </div>
                          <div
                            className={`w-full overflow-hidden rounded-full bg-white ${
                              compact ? 'h-1' : 'h-2'
                            }`}
                          >
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${rb.pct}%`, backgroundColor: rb.color }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* ─── TOPIC 2: CUSTOMERS / ENGAGEMENTS & TIMELINES ─── */}
        {cfg.topic === 'customers-timeline' && (
          <div className={`flex flex-1 min-h-0 flex-col ${compact ? 'gap-1' : 'gap-3'}`}>
            <div>
              <p
                className={`font-bold uppercase tracking-wider ${
                  compact ? 'text-[4.5px]' : 'text-[9px]'
                }`}
                style={{ color: primary }}
              >
                Career &amp; Engagements
              </p>
              <p
                className={`truncate font-bold text-slate-900 ${
                  compact ? 'text-[7.5px] leading-tight' : 'text-xl leading-tight'
                }`}
              >
                {cfg.title}
              </p>
              {!compact && cfg.subtitle && (
                <p className="truncate text-[10.5px] text-slate-500">{cfg.subtitle}</p>
              )}
            </div>

            {cfg.designId === 'gantt-matrix' && (
              <div className={`flex-1 min-h-0 space-y-1.5 ${compact ? 'space-y-0.5' : 'space-y-2.5'}`}>
                <div
                  className={`flex justify-between border-b text-slate-400 font-mono ${
                    compact ? 'text-[4px] pb-0.5 pl-[28%]' : 'text-[9px] pb-1 pl-[28%] pr-[12%]'
                  }`}
                  style={{ borderColor: softBorder }}
                >
                  <span>{model.minYear}</span>
                  <span>{Math.round((model.minYear + model.maxYear) / 2)}</span>
                  <span>{model.maxYear}</span>
                </div>
                {model.timelines.slice(0, 5).map((t, idx) => {
                  const span = Math.max(1, model.maxYear - model.minYear + 1);
                  const leftPct = Math.max(0, ((t.startYear - model.minYear) / span) * 100);
                  const widthPct = Math.max(
                    8,
                    Math.min(100 - leftPct, ((t.endYear - t.startYear + 1) / span) * 100)
                  );
                  return (
                    <div
                      key={idx}
                      className={`grid items-center gap-2 ${
                        compact ? 'grid-cols-[28%_1fr] gap-1' : 'grid-cols-[28%_1fr_12%]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p
                          className={`truncate font-semibold text-slate-900 ${
                            compact ? 'text-[4.8px]' : 'text-[10.5px]'
                          }`}
                        >
                          {t.label}
                        </p>
                        {!compact && (
                          <p className="truncate text-[9px] text-slate-500">{t.secondary}</p>
                        )}
                      </div>
                      <div
                        className={`relative w-full overflow-hidden rounded bg-slate-100 ${
                          compact ? 'h-1.5' : 'h-4'
                        }`}
                      >
                        <div
                          className="absolute top-0 bottom-0 rounded"
                          style={{
                            left: `${leftPct}%`,
                            width: `${widthPct}%`,
                            backgroundColor: t.color,
                          }}
                        />
                      </div>
                      {!compact && (
                        <p className="text-right font-mono text-[9px] text-slate-500 tabular-nums">
                          {t.dates}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {cfg.designId === 'chronology-track' && (
              <div className={`grid flex-1 min-h-0 grid-cols-4 items-center ${compact ? 'gap-1' : 'gap-3'}`}>
                {model.timelines.slice(0, 4).map((t, i) => (
                  <div key={i} className="flex h-full flex-col justify-center gap-1">
                    <p
                      className={`truncate font-bold ${compact ? 'text-[4.5px]' : 'text-[9.5px]'}`}
                      style={{ color: t.color }}
                    >
                      {t.dates}
                    </p>
                    <div className="flex items-center">
                      <span
                        className={`rounded-full shrink-0 ${compact ? 'h-1.5 w-1.5' : 'h-3 w-3'}`}
                        style={{ backgroundColor: t.color }}
                      />
                      <span className="h-0.5 flex-1" style={{ backgroundColor: softBorder }} />
                    </div>
                    <div
                      className={`flex-1 rounded border overflow-hidden ${compact ? 'p-1' : 'p-2.5'}`}
                      style={{ backgroundColor: tintBg, borderColor: softBorder }}
                    >
                      <p
                        className={`font-bold text-slate-900 truncate ${
                          compact ? 'text-[4.8px]' : 'text-[11px]'
                        }`}
                      >
                        {t.label}
                      </p>
                      {!compact && (
                        <>
                          <p
                            className="mt-0.5 truncate text-[9px] font-medium"
                            style={{ color: primary }}
                          >
                            {t.secondary}
                          </p>
                          <p className="mt-1.5 text-[9.5px] leading-snug text-slate-700 line-clamp-5">
                            {t.highlight}
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {cfg.designId === 'table-summary' && (
              <div
                className="flex-1 min-h-0 overflow-hidden rounded border"
                style={{ borderColor: softBorder }}
              >
                <div
                  className={`grid grid-cols-[1.2fr_1fr_0.9fr_1.9fr] font-semibold uppercase text-white ${
                    compact ? 'px-1 py-0.5 text-[4px] gap-1' : 'px-3 py-1.5 text-[9px] gap-2'
                  }`}
                  style={{ backgroundColor: primary }}
                >
                  <span>{cfg.hideOrgNames ? 'Role Focus' : 'Org / Client'}</span>
                  <span>{cfg.hideOrgNames ? 'Scope' : 'Role'}</span>
                  <span>Dates</span>
                  <span>Highlight</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {model.timelines.slice(0, 5).map((t, i) => (
                    <div
                      key={i}
                      className={`grid grid-cols-[1.2fr_1fr_0.9fr_1.9fr] items-center ${
                        compact ? 'px-1 py-0.5 text-[4px] gap-1' : 'px-3 py-2 text-[9.5px] gap-2'
                      }`}
                      style={{ backgroundColor: i % 2 === 0 ? tintBg : '#FFFFFF' }}
                    >
                      <span className="truncate font-semibold text-slate-900">{t.label}</span>
                      <span className="truncate text-slate-600">{t.secondary}</span>
                      <span className="truncate font-mono text-slate-500">{t.dates}</span>
                      <span className="truncate text-slate-700">{t.highlight}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {cfg.designId === 'engagement-cards' && (
              <div className={`grid flex-1 min-h-0 grid-cols-2 ${compact ? 'gap-1' : 'gap-3'}`}>
                {model.timelines.slice(0, 4).map((t, i) => (
                  <div
                    key={i}
                    className={`overflow-hidden rounded border bg-white ${compact ? 'p-1' : 'p-3'}`}
                    style={{
                      borderColor: softBorder,
                      borderTopWidth: compact ? 2 : 3,
                      borderTopColor: t.color,
                    }}
                  >
                    <p
                      className={`font-bold uppercase ${compact ? 'text-[4px]' : 'text-[8.5px]'}`}
                      style={{ color: t.color }}
                    >
                      {t.dates}
                    </p>
                    <p
                      className={`truncate font-bold text-slate-900 ${
                        compact ? 'text-[5px]' : 'text-[12px] mt-0.5'
                      }`}
                    >
                      {t.label}
                    </p>
                    {!compact && (
                      <>
                        <p className="truncate text-[9.5px] text-slate-500">{t.secondary}</p>
                        <p className="mt-1.5 text-[9.5px] leading-snug text-slate-700 line-clamp-2">
                          {t.highlight}
                        </p>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ─── TOPIC 3: KEY PROJECTS ─── */}
        {cfg.topic === 'key-projects' && (
          <div className={`flex flex-1 min-h-0 flex-col ${compact ? 'gap-1' : 'gap-3'}`}>
            <div>
              <p
                className={`font-bold uppercase tracking-wider ${
                  compact ? 'text-[4.5px]' : 'text-[9px]'
                }`}
                style={{ color: primary }}
              >
                Selected Portfolio
              </p>
              <p
                className={`truncate font-bold text-slate-900 ${
                  compact ? 'text-[7.5px] leading-tight' : 'text-xl leading-tight'
                }`}
              >
                {cfg.title}
              </p>
            </div>

            {model.projects.length === 0 ? (
              <div className="flex flex-1 items-center justify-center rounded border border-dashed border-slate-300 text-xs text-slate-500">
                Add Key Projects in Step 4 to populate this slide.
              </div>
            ) : cfg.designId === 'spotlight-columns' ? (
              <div className={`grid flex-1 min-h-0 grid-cols-3 ${compact ? 'gap-1' : 'gap-3'}`}>
                {model.projects.slice(0, 3).map((p, i) => (
                  <div
                    key={i}
                    className={`flex flex-col justify-between overflow-hidden rounded border ${
                      compact ? 'p-1' : 'p-3'
                    }`}
                    style={{
                      backgroundColor: tintBg,
                      borderColor: softBorder,
                      borderTopWidth: compact ? 2 : 3,
                      borderTopColor: i === 0 ? primary : secondary,
                    }}
                  >
                    <div className="min-h-0">
                      <p
                        className={`truncate font-bold uppercase ${
                          compact ? 'text-[4px]' : 'text-[8px]'
                        }`}
                        style={{ color: primary }}
                      >
                        {p.domain || p.dates || `Project ${i + 1}`}
                      </p>
                      <p
                        className={`font-bold text-slate-900 ${
                          compact ? 'text-[5px] truncate' : 'mt-0.5 text-[11.5px] line-clamp-2'
                        }`}
                      >
                        {p.name || `Project ${i + 1}`}
                      </p>
                      {!compact && (
                        <p className="mt-1.5 text-[9.5px] leading-snug text-slate-600 line-clamp-4">
                          {p.responsibilities[0] || ''}
                        </p>
                      )}
                    </div>
                    {!compact && (
                      <div
                        className="mt-2 rounded border bg-white p-2"
                        style={{ borderColor: softBorder }}
                      >
                        <p
                          className="text-[7.5px] font-bold uppercase"
                          style={{ color: secondary }}
                        >
                          Key Outcome
                        </p>
                        <p className="mt-0.5 text-[9px] text-slate-900 line-clamp-2">
                          {p.outcomes[0] || p.techStack.slice(0, 3).join(' · ') || 'Delivered on scope'}
                        </p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : cfg.designId === 'impact-rows' ? (
              <div className={`flex flex-1 min-h-0 flex-col ${compact ? 'gap-1' : 'gap-2'}`}>
                {model.projects.slice(0, 4).map((p, i) => (
                  <div
                    key={i}
                    className={`grid flex-1 items-center rounded border bg-white ${
                      compact ? 'grid-cols-2 px-1 py-0.5 gap-1' : 'grid-cols-[1.15fr_1fr] px-3.5 py-2 gap-4'
                    }`}
                    style={{
                      borderColor: softBorder,
                      borderLeftWidth: compact ? 2 : 4,
                      borderLeftColor: i % 2 === 0 ? primary : secondary,
                    }}
                  >
                    <div className="min-w-0">
                      <p
                        className={`truncate font-bold text-slate-900 ${
                          compact ? 'text-[4.8px]' : 'text-[11px]'
                        }`}
                      >
                        {p.name || `Project ${i + 1}`}
                      </p>
                      {!compact && p.techStack.length > 0 && (
                        <p className="truncate text-[9px] text-slate-500">
                          {p.techStack.slice(0, 5).join(' · ')}
                        </p>
                      )}
                    </div>
                    <p
                      className={`text-slate-800 ${
                        compact ? 'truncate text-[4px]' : 'text-[9.5px] line-clamp-2'
                      }`}
                    >
                      {p.outcomes[0] || p.responsibilities[0] || ''}
                    </p>
                  </div>
                ))}
              </div>
            ) : cfg.designId === 'hero-featured' ? (
              <div className={`flex flex-1 min-h-0 flex-col ${compact ? 'gap-1' : 'gap-2.5'}`}>
                <div
                  className={`grid flex-[1.5] min-h-0 grid-cols-[1.45fr_1fr] rounded border ${
                    compact ? 'gap-1 p-1.5' : 'gap-4 p-3.5'
                  }`}
                  style={{ backgroundColor: tintBg, borderColor: softBorder }}
                >
                  <div className="min-w-0">
                    <p
                      className={`font-bold uppercase ${compact ? 'text-[4px]' : 'text-[8px]'}`}
                      style={{ color: primary }}
                    >
                      Featured Key Project
                    </p>
                    <p
                      className={`font-bold text-slate-900 truncate ${
                        compact ? 'text-[5.5px]' : 'text-sm mt-0.5'
                      }`}
                    >
                      {model.projects[0].name || 'Flagship Project'}
                    </p>
                    {!compact && (
                      <p className="mt-1.5 text-[10px] leading-snug text-slate-700 line-clamp-3">
                        {model.projects[0].responsibilities.slice(0, 2).join(' · ')}
                      </p>
                    )}
                  </div>
                  <div
                    className={`rounded border bg-white ${compact ? 'p-1' : 'p-2.5'}`}
                    style={{ borderColor: softBorder }}
                  >
                    <p
                      className={`font-bold uppercase ${compact ? 'text-[3.8px]' : 'text-[7.5px]'}`}
                      style={{ color: secondary }}
                    >
                      Outcomes
                    </p>
                    {!compact && (
                      <ul className="mt-1 space-y-0.5 text-[9.5px] text-slate-900 list-disc pl-3.5">
                        {model.projects[0].outcomes.slice(0, 3).map((o, k) => (
                          <li key={k} className="line-clamp-1">{o}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
                <div className={`grid flex-1 min-h-0 grid-cols-3 ${compact ? 'gap-1' : 'gap-2.5'}`}>
                  {model.projects.slice(1, 4).map((p, i) => (
                    <div
                      key={i}
                      className={`rounded border bg-white overflow-hidden ${compact ? 'p-1' : 'p-2.5'}`}
                      style={{ borderColor: softBorder }}
                    >
                      <p
                        className={`truncate font-bold text-slate-900 ${
                          compact ? 'text-[4.5px]' : 'text-[10px]'
                        }`}
                      >
                        {p.name || `Project ${i + 2}`}
                      </p>
                      {!compact && (
                        <p className="mt-1 text-[9px] text-slate-600 line-clamp-2">
                          {p.outcomes[0] || p.responsibilities[0] || ''}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className={`grid flex-1 min-h-0 grid-cols-2 ${compact ? 'gap-1' : 'gap-3'}`}>
                {model.projects.slice(0, 4).map((p, i) => (
                  <div
                    key={i}
                    className={`flex flex-col justify-between overflow-hidden rounded border bg-white ${
                      compact ? 'p-1' : 'p-3'
                    }`}
                    style={{
                      borderColor: softBorder,
                      borderTopWidth: compact ? 2 : 3,
                      borderTopColor: i % 2 === 0 ? primary : secondary,
                    }}
                  >
                    <div className="min-w-0">
                      <p
                        className={`truncate font-bold uppercase ${
                          compact ? 'text-[3.8px]' : 'text-[8px]'
                        }`}
                        style={{ color: primary }}
                      >
                        {[p.domain, p.dates].filter(Boolean).join(' · ') || `Key Project ${i + 1}`}
                      </p>
                      <p
                        className={`truncate font-bold text-slate-900 ${
                          compact ? 'text-[4.8px]' : 'text-[11.5px] mt-0.5'
                        }`}
                      >
                        {p.name || `Project ${i + 1}`}
                      </p>
                      {!compact && (
                        <p className="mt-1 text-[9px] text-slate-600 line-clamp-2">
                          {p.responsibilities[0] || ''}
                        </p>
                      )}
                    </div>
                    {!compact && (
                      <div
                        className="mt-1.5 rounded px-2 py-1 text-[9px] font-medium text-slate-900 truncate"
                        style={{ backgroundColor: tintBg }}
                      >
                        {p.outcomes[0] || p.techStack.slice(0, 4).join(' · ') || 'Key outcome'}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ─── TOPIC 4: SKILLS & CAPABILITIES ─── */}
        {cfg.topic === 'skills-capabilities' && (
          <div className={`flex flex-1 min-h-0 flex-col ${compact ? 'gap-1' : 'gap-3'}`}>
            <div>
              <p
                className={`font-bold uppercase tracking-wider ${
                  compact ? 'text-[4.5px]' : 'text-[9px]'
                }`}
                style={{ color: primary }}
              >
                Capabilities
              </p>
              <p
                className={`truncate font-bold text-slate-900 ${
                  compact ? 'text-[7.5px] leading-tight' : 'text-xl leading-tight'
                }`}
              >
                {cfg.title}
              </p>
            </div>

            {cfg.designId === 'proficiency-bars' && model.rankedSkills.length > 0 ? (
              <div className={`flex flex-1 flex-col justify-center ${compact ? 'gap-1' : 'gap-3'}`}>
                {model.rankedSkills.slice(0, 6).map((sk, idx) => (
                  <div key={sk.name} className={`grid items-center ${compact ? 'grid-cols-[30%_1fr] gap-1' : 'grid-cols-[26%_1fr_10%] gap-3'}`}>
                    <span className={`truncate font-semibold text-slate-900 ${compact ? 'text-[4.8px]' : 'text-[11px]'}`}>
                      {sk.name}
                    </span>
                    <div className={`w-full overflow-hidden rounded-full ${compact ? 'h-1.5' : 'h-3.5'}`} style={{ backgroundColor: tintBg }}>
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${sk.pct}%`,
                          backgroundColor: idx % 2 === 0 ? primary : secondary,
                        }}
                      />
                    </div>
                    {!compact && (
                      <span className="text-right font-mono text-[10px] font-semibold text-slate-700">
                        {sk.years} yrs
                      </span>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div
                className={`grid flex-1 min-h-0 ${compact ? 'gap-1' : 'gap-3'}`}
                style={{
                  gridTemplateColumns: `repeat(${
                    cfg.designId === 'matrix-grid'
                      ? 3
                      : cfg.designId === 'pillar-cards'
                        ? Math.min(4, Math.max(1, model.skillGroups.slice(0, 4).length))
                        : 2
                  }, minmax(0, 1fr))`,
                }}
              >
                {model.skillGroups
                  .slice(0, cfg.designId === 'matrix-grid' ? 6 : 4)
                  .map((g, idx) => (
                    <div
                      key={g.category}
                      className={`overflow-hidden rounded border ${compact ? 'p-1' : 'p-3'}`}
                      style={{
                        backgroundColor: cfg.designId === 'capability-tiles' ? tintBg : '#FFFFFF',
                        borderColor: softBorder,
                        borderTopWidth: cfg.designId === 'pillar-cards' ? (compact ? 2 : 4) : 1,
                        borderTopColor: cfg.designId === 'pillar-cards' ? (idx % 2 === 0 ? primary : secondary) : softBorder,
                      }}
                    >
                      <p
                        className={`truncate font-bold uppercase ${
                          compact ? 'text-[4.2px]' : 'text-[9.5px]'
                        }`}
                        style={{ color: primary }}
                      >
                        {g.category}
                      </p>
                      <p
                        className={`text-slate-700 ${
                          compact ? 'text-[4px] line-clamp-3 mt-0.5' : 'mt-1.5 text-[10px] leading-relaxed line-clamp-5'
                        }`}
                      >
                        {g.items.slice(0, 12).join(' · ')}
                      </p>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}

        {/* ─── TOPIC 5: EDUCATION, CREDENTIALS & CLOSING ─── */}
        {cfg.topic === 'recognition-credentials' && (() => {
          const combinedCredentials = [
            ...model.education.map((e) => ({
              badge: 'Education',
              title: e.degree || e.institution || 'Degree',
              meta: [e.institution, e.dates].filter(Boolean).join(' · '),
              tone: primary,
            })),
            ...model.certifications.map((c) => ({
              badge: 'Certification',
              title: c.name || 'Certification',
              meta: [c.issuer, c.date].filter(Boolean).join(' · '),
              tone: secondary,
            })),
            ...model.awards.map((a) => ({
              badge: 'Recognition',
              title: a.title || 'Award',
              meta: [a.issuer, a.date].filter(Boolean).join(' · '),
              tone: secondary,
            })),
          ];

          return (
            <div className={`flex flex-1 min-h-0 flex-col ${compact ? 'gap-1' : 'gap-3'}`}>
              <div>
                <p
                  className={`font-bold uppercase tracking-wider ${
                    compact ? 'text-[4.5px]' : 'text-[9px]'
                  }`}
                  style={{ color: primary }}
                >
                  Background &amp; Contact
                </p>
                <p
                  className={`truncate font-bold text-slate-900 ${
                    compact ? 'text-[7.5px] leading-tight' : 'text-xl leading-tight'
                  }`}
                >
                  {cfg.title}
                </p>
              </div>

              {cfg.designId === 'milestone-strip' ? (
                <div className={`flex flex-1 min-h-0 flex-col justify-center ${compact ? 'gap-1' : 'gap-3'}`}>
                  <div className="flex items-center px-2">
                    <div className="h-0.5 w-full" style={{ backgroundColor: softBorder }} />
                  </div>
                  <div
                    className={`grid flex-1 min-h-0 ${compact ? 'gap-1' : 'gap-3'}`}
                    style={{
                      gridTemplateColumns: `repeat(${Math.min(4, Math.max(1, combinedCredentials.length))}, minmax(0, 1fr))`,
                    }}
                  >
                    {combinedCredentials.slice(0, 4).map((item, i) => (
                      <div
                        key={i}
                        className={`flex flex-col rounded-lg border bg-white overflow-hidden ${compact ? 'p-1' : 'p-3'}`}
                        style={{
                          borderColor: softBorder,
                          borderTopWidth: compact ? 2 : 4,
                          borderTopColor: item.tone,
                        }}
                      >
                        <span
                          className={`font-bold uppercase ${compact ? 'text-[3.8px]' : 'text-[8px]'}`}
                          style={{ color: item.tone }}
                        >
                          {item.badge}
                        </span>
                        <p
                          className={`font-bold text-slate-900 ${
                            compact ? 'text-[4.6px] line-clamp-2 mt-0.5' : 'mt-1.5 text-[11px] leading-snug line-clamp-3'
                          }`}
                        >
                          {item.title}
                        </p>
                        {!compact && item.meta && (
                          <p className="mt-auto pt-2 text-[9px] text-slate-500 line-clamp-2">
                            {item.meta}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : cfg.designId === 'card-gallery' ? (
                <div className={`grid flex-1 min-h-0 grid-cols-3 ${compact ? 'gap-1' : 'gap-2.5'}`}>
                  {combinedCredentials.slice(0, 6).map((item, i) => (
                    <div
                      key={i}
                      className={`rounded-lg border overflow-hidden flex flex-col ${compact ? 'p-1' : 'p-3'}`}
                      style={{
                        backgroundColor: i % 2 === 0 ? tintBg : '#FFFFFF',
                        borderColor: softBorder,
                      }}
                    >
                      <span
                        className={`font-bold uppercase ${compact ? 'text-[3.8px]' : 'text-[7.5px]'}`}
                        style={{ color: item.tone }}
                      >
                        {item.badge}
                      </span>
                      <p
                        className={`font-bold text-slate-900 ${
                          compact ? 'text-[4.5px] line-clamp-2 mt-0.5' : 'mt-1 text-[10.5px] leading-snug line-clamp-2'
                        }`}
                      >
                        {item.title}
                      </p>
                      {!compact && item.meta && (
                        <p className="mt-auto pt-1.5 truncate text-[8.5px] text-slate-500">
                          {item.meta}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div
                  className={`grid flex-1 min-h-0 ${
                    model.certifications.length > 0 || model.awards.length > 0
                      ? 'grid-cols-2'
                      : 'grid-cols-1'
                  } ${compact ? 'gap-1' : 'gap-3.5'}`}
                >
                  <div
                    className={`rounded border overflow-hidden ${compact ? 'p-1.5' : 'p-3.5'}`}
                    style={{ backgroundColor: tintBg, borderColor: softBorder }}
                  >
                    <p
                      className={`font-bold uppercase ${compact ? 'text-[4.2px]' : 'text-[9px]'}`}
                      style={{ color: primary }}
                    >
                      Education
                    </p>
                    <div className={compact ? 'mt-0.5 space-y-0.5' : 'mt-2.5 space-y-2.5'}>
                      {model.education.slice(0, 4).map((e, i) => (
                        <div key={i}>
                          <p className={`truncate font-bold text-slate-900 ${compact ? 'text-[4.8px]' : 'text-[11px]'}`}>
                            {e.degree || e.institution}
                          </p>
                          {!compact && (
                            <p className="truncate text-[9.5px] text-slate-600">
                              {[e.institution, e.dates].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {(model.certifications.length > 0 || model.awards.length > 0) && (
                    <div
                      className={`rounded border bg-white overflow-hidden ${compact ? 'p-1.5' : 'p-3.5'}`}
                      style={{ borderColor: softBorder }}
                    >
                      <p
                        className={`font-bold uppercase ${compact ? 'text-[4.2px]' : 'text-[9px]'}`}
                        style={{ color: secondary }}
                      >
                        {model.certifications.length > 0 && model.awards.length > 0
                          ? 'Certifications & Recognition'
                          : model.certifications.length > 0
                            ? 'Certifications'
                            : 'Recognition'}
                      </p>
                      <div className={compact ? 'mt-0.5 space-y-0.5' : 'mt-2.5 space-y-2'}>
                        {[
                          ...model.certifications.map((c) => ({
                            title: c.name || 'Certification',
                            meta: [c.issuer, c.date].filter(Boolean).join(' · '),
                          })),
                          ...model.awards.map((a) => ({
                            title: a.title || 'Award',
                            meta: [a.issuer, a.date].filter(Boolean).join(' · '),
                          })),
                        ]
                          .slice(0, 5)
                          .map((it, i) => (
                            <div key={i}>
                              <p className={`truncate font-semibold text-slate-900 ${compact ? 'text-[4.8px]' : 'text-[10.5px]'}`}>
                                {it.title}
                              </p>
                              {!compact && it.meta && (
                                <p className="truncate text-[9px] text-slate-500">{it.meta}</p>
                              )}
                            </div>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {cfg.designId === 'compact-closing' && (
                <div
                  className={`rounded flex items-center justify-between text-white ${
                    compact ? 'px-2 py-1' : 'px-4 py-2.5'
                  }`}
                  style={{ backgroundColor: primary }}
                >
                  <span className={`font-bold truncate ${compact ? 'text-[5px]' : 'text-xs'}`}>
                    Connect with {model.name}
                  </span>
                  {!compact && (
                    <span className="truncate text-[10px] text-slate-200 ml-3">
                      {model.contactLine}
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* Footer */}
      {!compact && (
        <div className="flex shrink-0 items-center justify-between border-t border-slate-100 px-7 py-1.5 text-[9.5px] text-slate-400">
          <span className="truncate">{model.name}</span>
          <span className="tabular-nums">
            {slideIndex + 1} / {totalSlides}
          </span>
        </div>
      )}
    </div>
  );
}

export function PptStudioModal({
  open,
  resumeData,
  layout,
  onExported,
  onClose,
}: PptStudioModalProps) {
  const [config, setConfig] = useState<PptDeckConfig>(() =>
    buildDefaultDeckConfig(3, layout.accentColor, Boolean(resumeData.photoDataUrl))
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const carouselRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setConfig((prev) =>
      prev.slides.length >= 2
        ? { ...prev, accentHex: layout.accentColor }
        : buildDefaultDeckConfig(3, layout.accentColor, Boolean(resumeData.photoDataUrl))
    );
    setActiveIndex(0);
    setError(null);
    setSavedMsg(null);
  }, [open, layout.accentColor, resumeData.photoDataUrl]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const safeIndex = Math.min(activeIndex, config.slides.length - 1);
  const activeSlide = config.slides[safeIndex];
  const topicDef = getTopicDefinition(activeSlide.topic);

  const activeModel = useMemo(
    () =>
      buildDeckContentModel(
        resumeData,
        layout,
        config.accentHex,
        activeSlide.hideOrgNames
      ),
    [resumeData, layout, config.accentHex, activeSlide.hideOrgNames]
  );

  if (!open) return null;

  const updateActiveSlide = (patch: Partial<SlideConfig>) => {
    setConfig((prev) => ({
      ...prev,
      slides: prev.slides.map((s, idx) =>
        idx === safeIndex ? { ...s, ...patch } : s
      ),
    }));
  };

  const handleTopicChange = (topic: SlideTopic) => {
    const def = getTopicDefinition(topic);
    updateActiveSlide({
      topic,
      designId: def.designs[0].id,
      title: def.defaultTitle,
      subtitle: def.defaultSubtitle,
    });
  };

  const handleSlideCountChange = (count: 2 | 3 | 4) => {
    setConfig((prev) =>
      updateSlideCount(prev, count, Boolean(resumeData.photoDataUrl))
    );
    setActiveIndex((prev) => Math.min(prev, count - 1));
  };

  const handleMoveSlide = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= config.slides.length) return;
    setConfig((prev) => {
      const next = [...prev.slides];
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, slides: next };
    });
    if (safeIndex === index) {
      setActiveIndex(target);
    } else if (safeIndex === target) {
      setActiveIndex(index);
    }
  };

  const scrollCarousel = (dir: -1 | 1) => {
    carouselRef.current?.scrollBy({ left: dir * 280, behavior: 'smooth' });
  };

  const handleExport = async () => {
    setError(null);
    setSavedMsg(null);
    setExporting(true);
    try {
      await exportDeckToPptx(resumeData, layout, config);
      await onExported?.(config.slides.length);
      setSavedMsg(
        `Exported ${config.slides.length}-slide native PowerPoint (.pptx) directly on your device.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PPTX export failed.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ppt-studio-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[94vh] w-full max-w-[1440px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-2xl"
      >
        {/* Top Wizard Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Presentation className="h-5 w-5 text-slate-900 shrink-0" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="ppt-studio-title"
                  className="text-sm sm:text-base font-semibold text-slate-900 truncate"
                >
                  PPT Studio — Slide Wizard &amp; Canvas
                </h2>
                <span className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                  Instant · 100% local · No LLM needed
                </span>
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                Choose slide count, set what each slide should cover, click any moving design card below, and export editable .pptx.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Slide Count Wizard */}
            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              <span className="pl-2 pr-1 text-[11px] text-slate-500">Slides:</span>
              {([2, 3, 4] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => handleSlideCountChange(n)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                    config.slideCount === n
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>

            {/* Accent Group switcher */}
            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1">
              {ACCENT_GROUPS.map((grp) => {
                const selected = config.accentHex.toLowerCase() === grp.value.toLowerCase();
                return (
                  <button
                    key={grp.id}
                    type="button"
                    title={`Theme: ${grp.label}`}
                    onClick={() => setConfig((prev) => ({ ...prev, accentHex: grp.value }))}
                    className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-medium transition-colors ${
                      selected
                        ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-300'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: grp.value }}
                    />
                    <span className="hidden xl:inline">{grp.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleExport}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {exporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>Export PPTX</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close PPT Studio"
              className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {(savedMsg || error) && (
          <div
            className={`px-5 py-2 text-xs border-b ${
              error
                ? 'border-red-200 bg-red-50 text-red-900'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            {error || savedMsg}
          </div>
        )}

        {/* Main Workspace */}
        <div className="grid flex-1 min-h-0 lg:grid-cols-[290px_minmax(0,1fr)]">
          {/* Left Rail: Slide Selector + Goal Wizard */}
          <aside className="flex flex-col border-r border-slate-200 bg-white overflow-y-auto p-4 space-y-4">
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Your Deck ({config.slides.length} slides)
              </p>
              <div className="space-y-1.5">
                {config.slides.map((s, idx) => {
                  const isActive = idx === safeIndex;
                  const def = getTopicDefinition(s.topic);
                  return (
                    <div
                      key={s.id}
                      className={`flex items-stretch rounded-lg border transition-colors ${
                        isActive
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveIndex(idx)}
                        className="min-w-0 flex-1 px-3 py-2 text-left"
                      >
                        <div className="flex items-center justify-between gap-2 text-[10.5px]">
                          <span className={isActive ? 'text-slate-300 font-semibold' : 'text-slate-500 font-semibold'}>
                            Slide {idx + 1}
                          </span>
                          <span className={isActive ? 'text-slate-300' : 'text-slate-400'}>
                            {def.shortLabel}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs font-medium">{s.title}</p>
                      </button>
                      <div className={`flex flex-col justify-center gap-0.5 border-l px-1 ${isActive ? 'border-slate-700' : 'border-slate-200'}`}>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveSlide(idx, -1)}
                          aria-label={`Move Slide ${idx + 1} up`}
                          className={`rounded p-0.5 disabled:opacity-25 ${isActive ? 'text-slate-300 hover:bg-slate-800 hover:text-white' : 'text-slate-500 hover:bg-white hover:text-slate-900'}`}
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === config.slides.length - 1}
                          onClick={() => handleMoveSlide(idx, 1)}
                          aria-label={`Move Slide ${idx + 1} down`}
                          className={`rounded p-0.5 disabled:opacity-25 ${isActive ? 'text-slate-300 hover:bg-slate-800 hover:text-white' : 'text-slate-500 hover:bg-white hover:text-slate-900'}`}
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-slate-200 pt-4 space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Slide {safeIndex + 1} Goal
              </p>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-700">
                  What should this slide cover?
                </span>
                <select
                  value={activeSlide.topic}
                  onChange={(e) => handleTopicChange(e.target.value as SlideTopic)}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  {SLIDE_TOPICS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-700">
                  Slide Heading
                </span>
                <input
                  type="text"
                  value={activeSlide.title}
                  onChange={(e) => updateActiveSlide({ title: e.target.value })}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-700">
                  Your focus / subtitle note
                </span>
                <textarea
                  rows={2}
                  value={activeSlide.subtitle}
                  onChange={(e) => updateActiveSlide({ subtitle: e.target.value })}
                  placeholder="e.g. Highlight customer timelines & delivery scope"
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none resize-none"
                />
              </label>

              {activeSlide.topic === 'summary-timeline' && resumeData.photoDataUrl && (
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeSlide.showPhoto}
                    onChange={(e) => updateActiveSlide({ showPhoto: e.target.checked })}
                    className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                  />
                  <span>Show portrait photo (natural color)</span>
                </label>
              )}

              {(activeSlide.topic === 'customers-timeline' ||
                activeSlide.topic === 'summary-timeline') && (
                <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeSlide.hideOrgNames}
                    onChange={(e) => updateActiveSlide({ hideOrgNames: e.target.checked })}
                    className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                  />
                  <span className="flex items-center gap-1 leading-snug">
                    <EyeOff className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span>Hide company/client names on timeline</span>
                  </span>
                </label>
              )}
            </div>

            <div className="mt-auto rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600">
              Tip: Customer-facing decks work best at <strong>3 slides</strong> (Summary &amp; Timeline → Customers &amp; Timelines → Key Projects).
            </div>
          </aside>

          {/* Right Area: Live 16:9 Canvas + Moving Design Idea Cards */}
          <div className="flex flex-col min-w-0 min-h-0 overflow-hidden">
            {/* Canvas viewport */}
            <div className="flex flex-1 min-h-0 items-center justify-center overflow-auto p-4 sm:p-6">
              <div className="w-full max-w-[920px] overflow-hidden rounded-xl border border-slate-300 shadow-xl ring-1 ring-slate-900/5">
                <SlideCanvasView
                  cfg={activeSlide}
                  model={activeModel}
                  slideIndex={safeIndex}
                  totalSlides={config.slides.length}
                />
              </div>
            </div>

            {/* Bottom Moving Design-Idea Cards Carousel */}
            <div className="shrink-0 border-t border-slate-200 bg-white px-4 py-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                  <span>
                    Design Ideas for Slide {safeIndex + 1} ({topicDef.shortLabel}) — Click a card to apply
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => scrollCarousel(-1)}
                    aria-label="Scroll design ideas left"
                    className="rounded border border-slate-200 bg-slate-50 p-1 text-slate-600 hover:bg-slate-100"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollCarousel(1)}
                    aria-label="Scroll design ideas right"
                    className="rounded border border-slate-200 bg-slate-50 p-1 text-slate-600 hover:bg-slate-100"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div
                ref={carouselRef}
                className="flex gap-3 overflow-x-auto pb-1 scroll-smooth snap-x"
              >
                {topicDef.designs.map((design) => {
                  const selected = activeSlide.designId === design.id;
                  const previewCfg: SlideConfig = {
                    ...activeSlide,
                    designId: design.id as SlideDesignId,
                  };
                  return (
                    <button
                      key={design.id}
                      type="button"
                      onClick={() => updateActiveSlide({ designId: design.id })}
                      className={`group snap-start shrink-0 w-[225px] rounded-xl border p-1.5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                        selected
                          ? 'border-slate-900 bg-slate-900/[0.03] ring-2 ring-slate-900/15'
                          : 'border-slate-200 bg-slate-50/70 hover:border-slate-400'
                      }`}
                    >
                      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                        <SlideCanvasView
                          cfg={previewCfg}
                          model={activeModel}
                          slideIndex={safeIndex}
                          totalSlides={config.slides.length}
                          compact
                        />
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-1 px-0.5">
                        <span className="truncate text-[11.5px] font-semibold text-slate-900">
                          {design.name}
                        </span>
                        {selected && (
                          <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-slate-900 text-white shrink-0">
                            <Check className="h-2.5 w-2.5" />
                          </span>
                        )}
                      </div>
                      <p className="truncate px-0.5 text-[10px] text-slate-500">
                        {design.caption}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
