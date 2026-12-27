import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Cpu,
  Database,
  FileText,
  Layers,
  LayoutTemplate,
  Sparkles,
} from 'lucide-react';

const WIZARD_GUIDE_STEPS = [
  {
    step: '01',
    title: 'Upload',
    desc: 'Drop a searchable PDF (.pdf) or Word (.docx) resume, try the sample profile, or load a saved JSON backup. Parsed locally with SHA-256 draft caching.',
  },
  {
    step: '02',
    title: 'Split & Order',
    desc: 'Raw text is deterministically split into section blocks (Contact, Summary, Skills, Experience, Projects, Education, Certifications). Drag to reorder or edit before processing.',
  },
  {
    step: '03',
    title: 'Process',
    desc: 'Each section runs through your private local OpenAI-compatible LLM (or Mock Mode) with strict Zod JSON validation, automatic retry on mismatch, and skill deduplication.',
  },
  {
    step: '04',
    title: 'Review & Gaps',
    desc: 'Edit every structured field and resolve missing details flagged by the built-in gap checker before moving to design or publishing.',
  },
  {
    step: '05',
    title: 'Template',
    desc: 'Choose from 8 Standard & Executive Visual templates, customize accent colors, density, Letter/A4 page size, role groups, visual charts, portrait photo, and Page 3 Projects appendix.',
  },
  {
    step: '06',
    title: 'Export',
    desc: 'Download a vector PDF, editable Word DOCX, browser Print-to-PDF, or JSON backup—or save versioned snapshots to My Folder. (PPTX is currently WIP.)',
  },
];

const IMPLEMENTATION_ROWS = [
  {
    area: 'Document Parsing',
    detail:
      'pdfjs-dist with a locally bundled worker, two-column layout heuristic, and OCR check for scanned PDFs; mammoth for DOCX extraction.',
  },
  {
    area: 'Section Splitting',
    detail:
      'Deterministic regex heading detection groups text into movable blocks while keeping original wording intact.',
  },
  {
    area: 'Local LLM & Validation',
    detail:
      'OpenAI-compatible /v1 fetch client (Ollama default, LM Studio supported) with JSON fence stripping, Zod schema validation, 1 auto-retry, and case-insensitive skill deduplication.',
  },
  {
    area: 'Browser Persistence',
    detail:
      'IndexedDB via Dexie (LocalResumeStudioDB) stores debounced working drafts, versioned published snapshots, and LLM settings locally.',
  },
  {
    area: 'Smart Pagination',
    detail:
      'On single-column templates, if inline Projects occupies more than half of its ending page, Education, Skills, and accompanying Certifications move together onto a fresh page (preview, print, PDF, and DOCX). Skills also stays grouped when it fits on one page.',
  },
  {
    area: 'Analytics & Charts',
    detail:
      'Date-range parsing builds career tenure timelines, role breakdowns, ranked skill years/percentages, and project domain charts in SVG (preview) and pure vector paths (PDF).',
  },
];

const TEMPLATE_ROWS = [
  { category: 'Standard', name: 'Classic', desc: 'ATS-friendly single-column serif layout' },
  { category: 'Standard', name: 'Modern', desc: 'Two-column layout with tinted sidebar for skills & credentials' },
  { category: 'Standard', name: 'Executive', desc: 'Commanding serif masthead with balanced rules' },
  { category: 'Standard', name: 'Technical', desc: 'Skills-first layout with monospace metadata' },
  { category: 'Standard', name: 'Minimal', desc: 'Clean Swiss typography with hairline hierarchy' },
  { category: 'Executive Visual', name: 'Executive Brief', desc: 'White masthead, optional photo & dual charts' },
  { category: 'Executive Visual', name: 'Executive Boardroom', desc: 'Masthead, KPI strip, timeline & bar charts, cards' },
  { category: 'Executive Visual', name: 'Executive Hybrid', desc: 'Masthead, KPI strip, configurable timeline/bar/pie/donut charts' },
];

export function HowItWorksGuide() {
  const [expanded, setExpanded] = useState(false);

  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="mt-10 rounded-2xl border p-6 glass-panel space-y-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <BookOpen className="h-3.5 w-3.5 text-slate-700" />
            <span>How It Works</span>
          </p>
          <h2
            id="how-it-works-heading"
            className="mt-1 text-lg font-semibold tracking-tight text-slate-900"
          >
            6-step private resume builder powered by your local LLM
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600">
            Everything runs directly in your browser—zero cloud AI, bundled fonts, IndexedDB storage, smart page breaks, and selectable-text PDF &amp; Word exports.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors shrink-0"
        >
          <span>{expanded ? 'Hide Full Guide' : 'Read Full README Guide'}</span>
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5 text-slate-500" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
          )}
        </button>
      </div>

      {/* Explicit PPTX WIP Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50/90 px-4 py-3 text-xs text-amber-950">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <p className="leading-relaxed">
          <strong className="font-semibold">Work in Progress — PowerPoint (PPTX) Export:</strong>{' '}
          PowerPoint presentation export is currently under development and{' '}
          <strong>not ready for use</strong>. Please use <strong>PDF export</strong>,{' '}
          <strong>Word (DOCX) export</strong>, <strong>Browser Print</strong>, or{' '}
          <strong>JSON backup</strong> instead.
        </p>
      </div>

      {/* 6-Step Grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {WIZARD_GUIDE_STEPS.map((item) => (
          <div
            key={item.step}
            className="rounded-xl border border-white/80 bg-white/60 p-4 shadow-sm"
          >
            <div className="flex items-center gap-2">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-slate-900 text-[10px] font-semibold text-white tabular-nums">
                {item.step}
              </span>
              <h3 className="text-xs font-semibold text-slate-900">{item.title}</h3>
            </div>
            <p className="mt-2 text-[11.5px] leading-relaxed text-slate-600">
              {item.desc}
            </p>
          </div>
        ))}
      </div>

      {/* Key Capabilities Row */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 border-t border-slate-200/70 pt-5">
        <div className="flex items-start gap-2.5">
          <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-slate-700" />
          <div>
            <p className="text-xs font-semibold text-slate-900">Private Local LLM</p>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
              Ollama &amp; LM Studio ready. Toggle Mock LLM mode in Settings to test offline.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <Layers className="mt-0.5 h-4 w-4 shrink-0 text-slate-700" />
          <div>
            <p className="text-xs font-semibold text-slate-900">Smart Page Breaks</p>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
              Moves Education &amp; Skills to a fresh page if Projects fills over half a page.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <LayoutTemplate className="mt-0.5 h-4 w-4 shrink-0 text-slate-700" />
          <div>
            <p className="text-xs font-semibold text-slate-900">8 Templates + Charts</p>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
              Standard &amp; Executive Visual layouts with timeline, bar, pie, and donut charts.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <Database className="mt-0.5 h-4 w-4 shrink-0 text-slate-700" />
          <div>
            <p className="text-xs font-semibold text-slate-900">Local Drafts &amp; Versions</p>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
              Saved in IndexedDB with SHA-256 deduplication and JSON backup/restore.
            </p>
          </div>
        </div>
      </div>

      {/* Expandable Full README Reference */}
      {expanded && (
        <div className="space-y-6 border-t border-slate-200/80 pt-6 text-xs text-slate-700">
          {/* Local LLM Setup */}
          <div className="space-y-2.5">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <Sparkles className="h-4 w-4 text-slate-700" />
              <span>Local LLM Setup &amp; Recommended Models</span>
            </h3>
            <p className="leading-relaxed text-slate-600">
              To run real extraction locally with <strong>Ollama</strong>, start it with browser CORS enabled, then open <strong>Settings</strong> in the top bar:
            </p>
            <pre className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-900 px-4 py-3 font-mono text-[11px] leading-relaxed text-slate-100">
              <code>OLLAMA_ORIGINS=&quot;*&quot; ollama serve</code>
            </pre>
            <ul className="list-disc space-y-1 pl-5 text-[11.5px] leading-relaxed text-slate-600">
              <li>
                Default Ollama Base URL: <span className="font-mono text-slate-900">http://localhost:11434/v1</span>
              </li>
              <li>
                LM Studio Base URL: <span className="font-mono text-slate-900">http://localhost:1234/v1</span>
              </li>
              <li>
                Optional API key is sent as a Bearer header; click <strong>Test Connection</strong> to fetch installed models.
              </li>
              <li>
                <strong>Recommended models:</strong> Llama 13B (recommended) — add your preferred 8B or other local models in Settings.
              </li>
              <li>
                Using a hosted preview that cannot reach <span className="font-mono">localhost</span>? Turn on <strong>Mock LLM mode</strong> in Settings to explore the entire workflow.
              </li>
            </ul>
          </div>

          {/* Smart Pagination */}
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Smart Pagination Rules (Projects, Education &amp; Skills)
            </h3>
            <ul className="list-disc space-y-1 pl-5 text-[11.5px] leading-relaxed text-slate-600">
              <li>
                On single-column templates (when Projects are inline rather than on Page 3), if the <strong>Projects</strong> section takes up <strong>more than 50% (half)</strong> of its ending page, <strong>Education</strong>, <strong>Skills</strong>, and accompanying <strong>Certifications</strong> move together onto a fresh page.
              </li>
              <li>
                If Projects takes half a page or less, sections flow naturally, and <strong>Skills</strong> stays grouped together whenever it fits on one page so it never splits awkwardly in half.
              </li>
              <li>
                Applied consistently across the <strong>live preview</strong> (subtle dashed marker), <strong>browser print</strong>, <strong>PDF export</strong>, and <strong>DOCX export</strong>. The two-column Modern template keeps Education and Skills in the sidebar.
              </li>
            </ul>
          </div>

          {/* Templates Table */}
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Available Templates (8)
            </h3>
            <div className="overflow-x-auto rounded-lg border border-slate-200/80 bg-white/70">
              <table className="w-full text-left text-[11.5px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[10.5px] uppercase tracking-wider text-slate-500">
                    <th className="px-3.5 py-2 font-semibold">Category</th>
                    <th className="px-3.5 py-2 font-semibold">Template</th>
                    <th className="px-3.5 py-2 font-semibold">Layout</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {TEMPLATE_ROWS.map((row) => (
                    <tr key={row.name}>
                      <td className="px-3.5 py-2 text-slate-500 whitespace-nowrap">
                        {row.category}
                      </td>
                      <td className="px-3.5 py-2 font-semibold text-slate-900 whitespace-nowrap">
                        {row.name}
                      </td>
                      <td className="px-3.5 py-2 text-slate-600">{row.desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-slate-500">
              Executive Visual templates include the Executive Design Wizard for toggling icons, heading styles (clean, underline, rail), summary cards, experience timelines/cards, project grids/case studies, skill bars/tiles, and credential grids/rows.
            </p>
          </div>

          {/* How It Is Implemented */}
          <div className="space-y-2">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <FileText className="h-4 w-4 text-slate-700" />
              <span>How It Is Implemented</span>
            </h3>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {IMPLEMENTATION_ROWS.map((item) => (
                <div
                  key={item.area}
                  className="rounded-lg border border-slate-200/80 bg-white/65 p-3"
                >
                  <p className="text-[11.5px] font-semibold text-slate-900">
                    {item.area}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Export Status */}
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">Export Formats</h3>
            <div className="flex flex-wrap gap-2 text-[11px]">
              <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-medium text-emerald-800">
                PDF (Vector, Ready)
              </span>
              <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-medium text-emerald-800">
                Word DOCX (Editable, Ready)
              </span>
              <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-medium text-emerald-800">
                Browser Print (Ready)
              </span>
              <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-medium text-emerald-800">
                JSON Backup (Ready)
              </span>
              <span className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 font-semibold text-amber-900">
                PowerPoint PPTX (Work in Progress — Do Not Use)
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
