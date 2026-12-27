# Resume Studio

A private, browser-based resume builder wizard that turns an existing PDF or Word resume into structured, role-specific content using your own **local OpenAI-compatible LLM** (Ollama by default). Everything runs client-side in the browser with zero cloud AI dependencies, bundled fonts, IndexedDB storage, smart pagination, executive charts, and vector PDF / Word DOCX exports.

> ⚠️ **Important Notice — PowerPoint (PPTX) Export is Work in Progress**
>
> **PowerPoint presentation (`.pptx`) export is currently a work in progress and is NOT ready for use. Please do not try or rely on the PPTX export feature yet.** Use **PDF export**, **Word (DOCX) export**, **Browser Print**, or **JSON profile backup** instead.

---

## Table of Contents

- [Core Features](#core-features)
- [How the 6-Step Wizard Works](#how-the-6-step-wizard-works)
- [Smart Pagination (Projects / Education / Skills)](#smart-pagination-projects--education--skills)
- [Templates & Executive Visual Design](#templates--executive-visual-design)
- [Private Local LLM Integration](#private-local-llm-integration)
- [How It Is Implemented](#how-it-is-implemented)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Recommended Local Models](#recommended-local-models)
- [Scripts](#scripts)

---

## Core Features

- **100% Private & Client-Side**: Resume parsing, storage, validation, chart rendering, and PDF/DOCX generation run directly in the browser. No resume data is sent to any cloud AI service.
- **File Parsing with Two-Column Support**: Extracts text from **PDF (`.pdf`)** using `pdfjs-dist` with a locally bundled worker (including a two-column layout heuristic and scanned/image PDF OCR warning) and **Word (`.docx`)** using `mammoth`.
- **SHA-256 Caching & Version History**: Uploaded files are hashed with SHA-256 (Web Crypto API with a deterministic fallback) and persisted in **IndexedDB** via `dexie` — keeping both working drafts and immutable published versions in **My Folder**.
- **JSON Profile Backup & Restore**: Save/load complete structured resume profiles (`.json`) via `src/lib/loadedResumeJson.ts`.
- **Local LLM Processing with Schema Validation**: Connects to any OpenAI-compatible `/v1` endpoint (Ollama, LM Studio, etc.), validates every section output against strict **Zod** schemas, strips markdown JSON fences, automatically retries once with the exact validation error on mismatch, and deduplicates skills case-insensitively.
- **Mock LLM Mode**: Built-in deterministic mock mode in Settings so you can test the entire 6-step workflow even without a running local model.
- **Missing-Field Gap Checker & Pre-Publish Gate**: Automatically detects missing contact info, summary, core skills, project fields, dates, etc. Prompts you before publishing so gaps aren't accidentally exported.
- **Project Scanner & Portfolio Manager**: Extracts projects from resume text or pasted lists (`src/lib/projectParser.ts`) and lets you keep projects inline **or** move them to a dedicated **Page 3: Key Projects Portfolio** appendix.
- **Role Groups & Visual Analytics**: Group job titles into career tracks (`RoleGroupsWizard.tsx`) and render interactive/exportable charts (`ExecutiveCharts.tsx`) including Career Tenure Timelines, Role Breakdowns, Skill Years/Percentages, and Project Domains as **timeline, bar, pie, or donut** charts.
- **Smart Pagination Across Preview, Print, PDF & DOCX**: Automatically moves Education, Skills, and accompanying Certifications to a fresh page when the Projects section occupies more than half of the current page.
- **Branded UI & Bundled Fonts**: Custom Resume Studio icon used across the header and browser tab favicon, with self-hosted fonts (`Plus Jakarta Sans`, `Source Serif 4`, and `IBM Plex Mono`) — zero external font CDN calls.

---

## How the 6-Step Wizard Works

1. **Upload (`Step1Upload.tsx`)**
   - Upload a `.pdf` or `.docx` resume, import a previously saved `.json` profile, or load a draft/published version from **My Folder**.
   - Files are parsed locally and hashed for automatic draft caching.
2. **Split & Order (`Step2Split.tsx`)**
   - Raw text is deterministically split into labeled section blocks (`contact`, `summary`, `skills`, `experience`, `projects`, `education`, `certifications`, `other`).
   - Reorder, edit, merge, or reassign blocks via drag-and-drop while keeping the original wording intact.
3. **Process (`Step3Process.tsx`)**
   - Processes each section individually against your configured local LLM endpoint (or Mock Mode).
   - Tracks status per section, supports reprocessing individual sections, and validates output strictly with Zod.
4. **Review & Gaps (`Step4Review.tsx`)**
   - Full editor for every extracted field across all sections.
   - Dedicated **Gaps** tab lists missing or incomplete fields detected by `src/lib/gapCheck.ts` with inline forms to fix them.
5. **Template (`Step5Template.tsx`)**
   - Pick from **8 templates**, customize accent colors, page size (**Letter / A4**), density (**compact / normal / spacious**), drag-and-drop section order, and toggle the optional dedicated **Page 3 Projects Portfolio**.
   - On Executive Visual templates, customize chart sources/types, upload a portrait photo, configure **Role Groups**, and choose display styles for headings, summary, experience, projects, skills, and credentials.
6. **Export (`Step6Export.tsx`)**
   - **PDF Export** *(Ready)*: True vector, selectable-text PDF generated with `jsPDF` including vector pie/donut/bar/timeline charts and smart page breaks.
   - **Word DOCX Export** *(Ready)*: Editable `.docx` generated with `docx`, respecting styling, accent colors, section order, and page-break rules.
   - **Browser Print / Save as PDF** *(Ready)*: Print-optimized CSS rules (`@media print`) matching the live preview sheet.
   - **JSON Profile Export** *(Ready)*: Download the structured resume state for backup or re-importing later.
   - **Save Published Version** *(Ready)*: Snapshots the current resume into **My Folder** (versioned per source document in IndexedDB).
   - **PowerPoint PPTX Export** *(🚧 Work in Progress — DO NOT USE)*: Currently incomplete and not recommended.

---

## Smart Pagination (Projects / Education / Skills)

To prevent the **Skills** section from splitting awkwardly halfway across a page boundary without context:

- On all **single-column templates** (when Projects are rendered inline rather than on the dedicated Page 3 appendix), the layout checks how much vertical space **Projects** occupies on the page where it ends.
- **If Projects takes up more than 50% (half) of the current page**, the trailing sections (**Education**, **Skills**, and accompanying **Certifications**) are automatically moved together onto a **fresh page**.
- Additionally, if Projects takes up ≤ 50% of the page, the layout keeps **Skills** together as a single block whenever it fits on one page so it does not split mid-section.
- **Consistent across outputs**:
  - **Live Preview & Browser Print** (`src/components/ResumePreviewSheet.tsx`): Measures actual DOM layout with `ResizeObserver` relative to the Letter/A4 page height, displays a subtle non-printing dashed page-break marker in preview, and applies `print:break-before-page` when printing.
  - **PDF Export** (`src/lib/exportPdf.ts`): Uses the exact `jsPDF` cursor position `y`, page index, and `estimateSkillsHeight()` to insert `doc.addPage()` cleanly.
  - **DOCX Export** (`src/lib/exportDocx.ts`): Estimates project card heights (`shouldBreakAfterProjectsDocx()`) and applies `pageBreakBefore: true` plus `keepNext` on headings and `keepLines` on skill paragraphs.

*(Two-column **Modern** template is unaffected because Education and Skills sit in the left sidebar.)*

---

## Templates & Executive Visual Design

| Category | Template | Description |
| :--- | :--- | :--- |
| Standard | **Classic** | ATS-friendly single-column serif layout |
| Standard | **Modern** | Two-column layout with tinted sidebar for skills & credentials |
| Standard | **Executive** | Commanding serif masthead with balanced rules |
| Standard | **Technical** | Skills-first layout with monospace metadata |
| Standard | **Minimal** | Clean Swiss typography and restrained hairline hierarchy |
| Executive Visual | **Executive Brief** | White masthead, optional portrait photo, dual visual charts |
| Executive Visual | **Executive Boardroom** | Executive masthead, KPI metrics strip, timeline & bar charts, structured cards |
| Executive Visual | **Executive Hybrid** | Executive masthead, KPI strip, configurable left/right timeline, bar, pie, or donut charts |

All three Executive Visual templates support the **Executive Design Wizard** (`ExecutiveDesignWizard.tsx`) to toggle section icons, heading style (`clean`, `underline`, `rail`), summary style (`clean`, `card`, `split`), experience style (`classic`, `timeline`, `cards`), projects style (`classic`, `grid`, `case-study`), skills style (`grouped`, `bars`, `tiles`), and credentials style (`classic`, `split-grid`, `rows`).

---

## Private Local LLM Integration

Configured in the **Settings** modal (`SettingsModal.tsx`), persisted in IndexedDB:

- **Default Endpoint**: `http://localhost:11434/v1` (Ollama)
- **LM Studio Endpoint**: `http://localhost:1234/v1`
- **API Key**: Optional (sent as `Authorization: Bearer <key>` if provided)
- **Connection Test**: Calls `GET {baseUrl}/models` to confirm reachability and list available models
- **Chat Completions**: Calls `POST {baseUrl}/chat/completions` with `temperature: 0.1` and `response_format: { type: "json_object" }` (automatically falls back if an endpoint rejects `response_format`)
- **Retry & Safety**: Validates JSON output with Zod (`SECTION_SCHEMAS`). If validation fails, retries once with the exact error message. Empty source sections return empty valid schemas instead of hallucinating.
- **Mock LLM Mode**: Toggle on inside Settings to explore and demo the app without connecting a local model.

---

## How It Is Implemented

| Area | Implementation |
| :--- | :--- |
| **Document Extraction** | `src/lib/parser.ts` uses `pdfjs-dist` with a locally bundled worker (`?url`) and Y/X clustering to reconstruct lines and detect two-column layouts, plus `mammoth.extractRawText()` for DOCX. |
| **Section Splitting** | Deterministic regex heading matching (`HEADING_PATTERNS`) groups lines into movable `RawSectionBlock[]` items. |
| **LLM Prompts & Validation** | `src/lib/prompts.ts` builds strict per-section extraction prompts; `src/lib/llm.ts` runs completions, strips JSON fences, validates with Zod (`src/types/resume.ts`), retries once on error, and deduplicates skills. |
| **Persistence** | `src/lib/db.ts` defines a `Dexie` IndexedDB database (`LocalResumeStudioDB`) with three tables: `resumes` (debounced working drafts), `published` (versioned snapshots), and `settings` (LLM config). |
| **Gap Checking** | `src/lib/gapCheck.ts` inspects `ResumeData` and active `TemplateLayout` to produce actionable `MissingFieldQuestion[]` entries and apply answers directly to the structured data. |
| **Analytics & Charts** | `src/lib/analytics.ts` parses date ranges, computes experience/tenure segments, suggests role groups, aggregates ranked skill years/percentages, and handles profile photo resizing/encoding. Rendered in SVG/React (`ExecutiveCharts.tsx`) and drawn as pure vector paths in PDF (`exportPdf.ts`). |
| **Project Parsing** | `src/lib/projectParser.ts` scans full resume text or pasted lists to extract project titles, domains, roles, responsibilities, outcomes, and tech stacks. |
| **Export Engines** | `src/lib/exportPdf.ts` (`jsPDF` pure vector rendering), `src/lib/exportDocx.ts` (`docx` OOXML generation), `window.print()` with `@media print` CSS in `src/index.css`. *(WIP: `src/lib/exportPptx.ts` using `pptxgenjs` — do not use yet.)* |
| **Styling** | Tailwind CSS v4 (`@import "tailwindcss";` in `src/index.css`) with frosted glass header/panels and self-hosted `@fontsource` fonts imported in `src/main.tsx`. |

---

## Tech Stack

- **Framework**: React 19, TypeScript, Vite
- **Styling**: Tailwind CSS v4, Lucide React icons
- **Fonts**: `@fontsource/plus-jakarta-sans`, `@fontsource/source-serif-4`, `@fontsource/ibm-plex-mono`
- **Validation**: Zod
- **Browser Storage**: Dexie (IndexedDB)
- **Parsing**: `pdfjs-dist`, `mammoth`
- **Export**: `jspdf` (PDF), `docx` (Word), `pptxgenjs` *(PPTX — WIP)*

---

## Project Structure

```text
├── index.html                          # Entry HTML, title, favicon & meta tags
├── metadata.json                       # App metadata
├── package.json                        # Dependencies & npm scripts
├── public/assets/aistudio/             # App icon & static assets
└── src/
    ├── main.tsx                        # App bootstrap & bundled @fontsource fonts
    ├── index.css                       # Tailwind v4 theme, glass UI & @media print rules
    ├── App.tsx                         # Main wizard state, debounced IndexedDB persistence
    ├── types/
    │   └── resume.ts                   # Zod schemas, template definitions & layout defaults
    ├── components/
    │   ├── TopHeader.tsx               # App icon + title header, My Folder & Settings buttons
    │   ├── WizardStepper.tsx           # 6-step navigation bar
    │   ├── Step1Upload.tsx             # PDF/DOCX/JSON upload & draft resume
    │   ├── Step2Split.tsx              # Drag-and-drop raw block organizer
    │   ├── Step3Process.tsx            # Local LLM section processing console
    │   ├── Step4Review.tsx             # Structured editor & gap resolution tabs
    │   ├── Step5Template.tsx           # Template picker, layout & visual controls
    │   ├── Step6Export.tsx             # Export actions & publish version controls
    │   ├── ResumePreviewSheet.tsx      # Live resume sheet, print view & smart page break
    │   ├── ExecutiveCharts.tsx         # Timeline, bar, pie, donut charts & photo frame
    │   ├── ExecutiveDesignWizard.tsx   # Per-section visual style customization modal
    │   ├── RoleGroupsWizard.tsx        # Career track grouping modal
    │   ├── ProjectsManagerModal.tsx    # Scan/paste/edit key projects modal
    │   ├── PrePublishGapModal.tsx      # Missing-field confirmation gate before export
    │   ├── SavedResumesDrawer.tsx      # My Folder (drafts & published versions)
    │   └── SettingsModal.tsx           # Local LLM endpoint, model, API key & Mock Mode
    └── lib/
        ├── analytics.ts                # Date parsing, tenure/role/skill analytics, photos
        ├── db.ts                       # Dexie IndexedDB wrapper & SHA-256 hashing
        ├── exportDocx.ts               # Word DOCX exporter + smart page-break heuristic
        ├── exportPdf.ts                # Vector PDF exporter + exact half-page break rule
        ├── exportPptx.ts               # PowerPoint PPTX exporter (⚠️ WORK IN PROGRESS)
        ├── gapCheck.ts                 # Missing-field detection & answer application
        ├── llm.ts                      # OpenAI-compatible fetch client, retry & dedupe
        ├── loadedResumeJson.ts         # JSON backup export/import validation
        ├── mockData.ts                 # Deterministic data for Mock LLM mode
        ├── parser.ts                   # PDF (pdf.js) & DOCX (mammoth) text extraction
        ├── projectParser.ts            # Project extraction from resume/pasted text
        └── prompts.ts                  # System & section-specific LLM prompts
```

---

## Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Run the Development Server

```bash
npm run dev
```

The app runs at `http://localhost:3000`.

### 3. Connect Your Local LLM (Optional)

To use a real local model with **Ollama**:

```bash
# Allow browser requests from the app origin
OLLAMA_ORIGINS="*" ollama serve
```

Then open **Settings** inside Resume Studio:
1. Base URL: `http://localhost:11434/v1` (or `http://localhost:1234/v1` for LM Studio)
2. Enter your installed model name and click **Test Connection**.
3. If you don't have a local LLM running yet (or are accessing a hosted preview that cannot reach `localhost`), enable **Mock LLM mode** in Settings to test the full wizard.

---

## Recommended Local Models

Because Resume Studio performs strict JSON extraction and role-specific structuring per section, mid-size instruction-tuned models produce the most reliable results:

- **Llama 13B** (recommended)
- *(Add your preferred 8B or other local model names here)*

---

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite dev server on port 3000 (`0.0.0.0`) |
| `npm run build` | Build production bundle into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run clean` | Remove build artifacts |
