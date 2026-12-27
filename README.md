# Resume Studio

A private, browser-based resume builder wizard that turns an existing PDF or Word resume into structured, role-specific content using your own **local OpenAI-compatible LLM** (Ollama by default). Everything runs client-side in the browser with zero cloud AI dependencies, bundled fonts, IndexedDB storage, smart pagination, executive charts, and vector PDF / Word DOCX exports.

> ⚠️ **Important Notice — PowerPoint (PPTX) Export is Work in Progress**
>
> **PowerPoint presentation (`.pptx`) export is currently a work in progress and is NOT ready for use. Please do not try or rely on the PPTX export feature yet.** Use **PDF export**, **Word (DOCX) export**, **Browser Print**, or **JSON profile backup** instead.

---

## Table of Contents

- [Visual Preview](#visual-preview)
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

## Visual Preview

> *These vector UI previews illustrate the layout and flow of Resume Studio's key screens. You can replace the files under `docs/screenshots/` with live browser PNG screenshots anytime.*

### 1. Home Page — Upload & How It Works Guide
![Resume Studio Home Page — Upload and How It Works Guide](./docs/screenshots/01-home-upload.svg)

### 2. Step 2 — Split & Order Section Blocks
![Step 2 — Split and Order Resume Sections](./docs/screenshots/02-split-and-order.svg)

### 3. Step 4 — Review Content & Missing-Field Gap Checker
![Step 4 — Review Content and Gap Checker](./docs/screenshots/03-review-and-gaps.svg)

### 4. Step 5 & Step 6 — Executive Hybrid Template, Charts & Smart Page Break
![Step 5 and Step 6 — Executive Hybrid Template and Export](./docs/screenshots/04-template-and-export.svg)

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

### Prerequisites

- **For running dev / building**: Node.js 18+ (Node.js 22 recommended) and `npm`.
- **For real AI extraction (optional)**: A local OpenAI-compatible LLM server (such as **Ollama** or **LM Studio**) and preferably a **GPU, NPU, or strong multi-core CPU** with enough RAM/VRAM for your chosen model.
  - *(No GPU/LLM yet? You can still run the entire app immediately using **Mock LLM mode** in Settings.)*

---

### 1. Set Up & Run the Application (Development)

```bash
# Install dependencies
npm install

# Start the local development server
npm run dev
```

Open **`http://localhost:3000`** in your browser.

---

### 2. Build a Production Release (Static Bundle — No Node.js Needed at Runtime)

```bash
# Type-check first (optional)
npm run lint

# Build the static bundle into dist/
npm run build

# Preview the production build locally
npm run preview
```

After `npm run build`, the **`dist/`** folder contains everything needed (`index.html`, JS/CSS bundles, self-hosted fonts, PDF.js worker, and app icon). You can host `dist/` on any static HTTP server (Nginx, Apache, Caddy, GitHub Pages, Cloudflare Pages, S3, or `python3 -m http.server 8080`) **without installing Node.js** on the host machine.

> **Tip:** Do not double-click `index.html` directly over `file://` — modern browsers block ES modules and the PDF.js worker on `file://`. Always serve `dist/` over `http://` (and serving over local `http://` also avoids HTTPS-to-HTTP mixed-content errors when connecting to `http://localhost:11434/v1`).

---

### 3. Install & Run Local LLM Models

#### Option A: Ollama (Recommended Default)

1. Install Ollama from [ollama.com](https://ollama.com).
2. Pull your preferred instruction-tuned model:

```bash
# Recommended 13B model (higher extraction accuracy; ~8–16 GB RAM/VRAM)
ollama pull llama2:13b

# Recommended 8B model (faster on consumer GPUs/laptops; ~6–8 GB RAM/VRAM)
ollama pull llama3.1:8b

# Placeholder — add your other preferred 8B or specialized models:
# ollama pull <your-model-name>
```

3. Verify the installed models:

```bash
ollama list
```

4. Start the Ollama server with browser CORS enabled (required so the web app can call `http://localhost:11434/v1`):

```bash
# macOS / Linux
OLLAMA_ORIGINS="*" ollama serve
```

```powershell
# Windows (PowerShell)
$env:OLLAMA_ORIGINS="*"
ollama serve
```

#### Option B: LM Studio

1. Install LM Studio and download a 13B or 8B instruction-tuned GGUF model.
2. Open the **Local Server** tab, enable **CORS**, and start the server on `http://localhost:1234/v1`.

#### Connect in Resume Studio

Open **Settings** in the top navigation bar:
1. Set **Base URL**: `http://localhost:11434/v1` (Ollama) or `http://localhost:1234/v1` (LM Studio).
2. Enter your model name (e.g., `llama2:13b` or `llama3.1:8b`).
3. Click **Test Connection** to confirm the endpoint and available models.
4. *(Optional)* Leave **API Key** blank for local servers, or enter a Bearer token if your proxy requires one.

---

### 4. Environment Variables for GPU & NPU Acceleration

By default, Ollama automatically uses **NVIDIA CUDA**, **AMD ROCm**, or **Apple Metal** when detected. Set the following environment variables **before starting `ollama serve`** to ensure the model runs on your accelerator instead of falling back to CPU.

#### Common Ollama Performance & CORS Variables

| Variable | Recommended Value | Purpose |
| :--- | :--- | :--- |
| `OLLAMA_ORIGINS` | `"*"` (or your app URL) | Required for browser requests from Resume Studio |
| `OLLAMA_HOST` | `127.0.0.1:11434` | Bind address (use `0.0.0.0:11434` only on a trusted LAN) |
| `OLLAMA_FLASH_ATTENTION` | `1` | Enables Flash Attention for lower VRAM use and faster prompts |
| `OLLAMA_KV_CACHE_TYPE` | `q8_0` | Quantizes KV cache to save VRAM for larger context windows |
| `OLLAMA_NUM_PARALLEL` | `1` | Keeps memory overhead minimal for single-user extraction |
| `OLLAMA_KEEP_ALIVE` | `15m` | Keeps the model loaded in VRAM between section runs |
| `OLLAMA_GPU_OVERHEAD` | `0` | Reserves GPU VRAM headroom in bytes (increase if OOM occurs) |

#### GPU-Specific Variables

- **NVIDIA GPU (CUDA)**

```bash
# Linux / macOS
export OLLAMA_ORIGINS="*"
export OLLAMA_FLASH_ATTENTION=1
export OLLAMA_KV_CACHE_TYPE=q8_0
export CUDA_VISIBLE_DEVICES=0          # Pick GPU index (e.g., 0 or 0,1)
ollama serve
```

```powershell
# Windows (PowerShell)
$env:OLLAMA_ORIGINS="*"
$env:OLLAMA_FLASH_ATTENTION="1"
$env:OLLAMA_KV_CACHE_TYPE="q8_0"
$env:CUDA_VISIBLE_DEVICES="0"
ollama serve
```

- **AMD GPU (ROCm / Vulkan)**

```bash
export OLLAMA_ORIGINS="*"
export ROCR_VISIBLE_DEVICES=0
export HSA_OVERRIDE_GFX_VERSION=10.3.0  # Adjust only if your Radeon card isn't auto-detected
export OLLAMA_VULKAN=1                  # Optional Vulkan backend fallback
ollama serve
```

- **Intel GPU / Integrated Graphics (Vulkan / SYCL)**

```bash
export OLLAMA_ORIGINS="*"
export OLLAMA_VULKAN=1                  # Use Vulkan acceleration on supported Intel GPUs
ollama serve
```

- **Apple Silicon (M1 / M2 / M3 / M4 — Metal)**
  - Metal GPU acceleration is enabled automatically. Just set `OLLAMA_ORIGINS="*"` and optionally `OLLAMA_FLASH_ATTENTION=1`.

#### NPU Acceleration (Intel Core Ultra / AMD Ryzen AI / Qualcomm Snapdragon)

Ollama primarily targets CUDA, ROCm, Metal, and Vulkan GPUs. To run models on a dedicated **NPU** and connect them to Resume Studio, use an NPU-enabled **OpenAI-compatible `/v1` server** and point Resume Studio's Base URL to it:

- **Intel NPU (OpenVINO Model Server / IPEX-LLM)**:
  - Set `OPENVINO_DEVICE=NPU` (or pass `--device NPU` / `SYCL` backend flags depending on your OpenVINO / IPEX-LLM runtime) and expose the OpenAI-compatible `/v1` endpoint.
- **AMD Ryzen AI NPU (Lemonade / Ryzen AI Software)**:
  - Launch with the NPU/hybrid execution provider enabled (e.g., `LEMONADE_DEVICE=npu` or backend flag) and connect Resume Studio to its local `http://localhost:<port>/v1` URL.
- **Qualcomm NPU (QNN / Genie / llama.cpp QNN backend)**:
  - Serve your quantized model through the local OpenAI-compatible server wrapper and enter that URL in Settings.

#### Verify GPU Offloading Is Active

After running one prompt or section extraction, run:

```bash
ollama ps
```

Check the `PROCESSOR` column — you want **`100% GPU`** (or a high GPU split such as `80%/20% GPU/CPU`) rather than `100% CPU`.

---

### 5. Tuning & Fine-Tuning Your Local LLM

#### Option A: Fast Customization via Ollama `Modelfile` (Recommended First Step)

You can tune temperature, context length, GPU layer count, and system instructions specifically for strict JSON resume extraction without retraining weights. Create a file named `Modelfile`:

```dockerfile
FROM llama3.1:8b

PARAMETER temperature 0.1
PARAMETER top_p 0.9
PARAMETER num_ctx 8192
PARAMETER num_gpu 99

SYSTEM """
You are a precise resume-structuring engine.
Always return valid JSON matching the requested schema.
Never invent employers, dates, skills, or metrics that are not present in the source text.
"""
```

Build and run your custom model, then select `resume-studio-llm` in **Settings**:

```bash
ollama create resume-studio-llm -f Modelfile
ollama run resume-studio-llm
```

*(For 13B models, replace `FROM llama3.1:8b` with `FROM llama2:13b` and adjust `num_gpu` if your VRAM is limited.)*

#### Option B: Fine-Tuning Weights with LoRA / QLoRA (Advanced)

If you want a model specifically fine-tuned on your resume extraction style and schemas:

1. **Prepare Training Data (`.jsonl`)**:
   - Create prompt/completion pairs matching the exact section schemas defined in `src/types/resume.ts` (`contact`, `summary`, `skills`, `experience`, `projects`, `education`, `certifications`).
   - Keep raw resume section text as the user message and validated JSON as the assistant message (50–500+ clean examples greatly improve schema reliability).
2. **Fine-Tune with LoRA / QLoRA**:
   - Use **Unsloth** or **Hugging Face `peft` + `trl` (`SFTTrainer`)** on a local CUDA GPU (or dedicated training box) to fine-tune your base Llama 8B / 13B model in 4-bit QLoRA.
3. **Export to GGUF & Quantize**:
   - Merge the LoRA adapter and convert the checkpoint to **GGUF** (e.g., `Q4_K_M` or `Q5_K_M` quantization for a strong quality/VRAM balance) using `llama.cpp` (`convert_hf_to_gguf.py` + `llama-quantize`).
4. **Import into Ollama**:
   - Reference your exported file in a `Modelfile`:

```dockerfile
FROM ./resume-tuned-q4_k_m.gguf
PARAMETER temperature 0.1
PARAMETER num_ctx 8192
```

   - Register it with Ollama:

```bash
ollama create resume-tuned -f Modelfile
```

   - Enter `resume-tuned` as the model name in Resume Studio **Settings**.

---

## Recommended Local Models

Because Resume Studio performs strict JSON extraction and role-specific structuring per section, mid-size instruction-tuned models produce the most reliable results:

- **Llama 13B** (e.g., `llama2:13b` — recommended for higher extraction accuracy)
- **Llama 8B** (e.g., `llama3.1:8b` — faster on consumer GPUs/laptops)
- *(Add your other preferred local model names here)*

---

## Scripts

| Command | Description |
| :--- | :--- |
| `npm install` | Install all dependencies |
| `npm run dev` | Start Vite dev server on port 3000 (`0.0.0.0`) |
| `npm run build` | Build static production bundle into `dist/` |
| `npm run preview` | Preview the production `dist/` build locally |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run clean` | Remove build artifacts |
