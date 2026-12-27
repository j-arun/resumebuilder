import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ClipboardPaste,
  FolderKanban,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { ProjectItem } from '@/src/types/resume';
import { parsePastedProjects, sortProjectsByTimeline } from '@/src/lib/projectParser';

interface ProjectsManagerModalProps {
  open: boolean;
  initialTab?: 'manage' | 'paste';
  projects: ProjectItem[];
  onClose: () => void;
  onSaveProjects: (next: ProjectItem[]) => void;
}

const SAMPLE_PASTE_PLACEHOLDER = `Project: Enterprise Billing Migration
Dates: 2023 – Present
Domain: FinTech / Cloud Platform
Role: Principal Architect
Summary: Led zero-downtime migration of 14 legacy billing services to event-driven Kubernetes architecture.
Outcomes: Reduced monthly infrastructure spend by 34% and cut invoice settlement lag from 6h to 4m.
Tech: Go, Kafka, PostgreSQL, Kubernetes, Terraform

Project: Zero-Trust API Gateway
Dates: 2021 – 2023
Domain: Security & Compliance
Role: Technical Lead
Summary: Designed centralized mTLS gateway with automated token rotation across 80+ microservices.
Outcomes: Passed SOC 2 Type II audit with zero high-severity findings.
Tech: Envoy, OpenTelemetry, AWS KMS, TypeScript`;

function emptyDraft(): ProjectItem {
  return {
    name: '',
    domain: '',
    role: '',
    dates: '',
    techStack: [],
    responsibilities: [],
    outcomes: [],
  };
}

export function ProjectsManagerModal({
  open,
  initialTab = 'manage',
  projects,
  onClose,
  onSaveProjects,
}: ProjectsManagerModalProps) {
  const [tab, setTab] = useState<'manage' | 'paste'>(initialTab);
  const [pasteText, setPasteText] = useState('');
  const [draft, setDraft] = useState<ProjectItem>(emptyDraft());
  const [draftTech, setDraftTech] = useState('');
  const [draftResp, setDraftResp] = useState('');
  const [draftOutcomes, setDraftOutcomes] = useState('');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);

  const parsedPreview = useMemo(() => parsePastedProjects(pasteText), [pasteText]);

  if (!open) return null;

  const resetDraft = () => {
    setDraft(emptyDraft());
    setDraftTech('');
    setDraftResp('');
    setDraftOutcomes('');
    setEditingIndex(null);
  };

  const startEdit = (idx: number) => {
    const item = projects[idx];
    setEditingIndex(idx);
    setDraft({ ...item });
    setDraftTech(item.techStack.join(', '));
    setDraftResp(item.responsibilities.join('\n'));
    setDraftOutcomes(item.outcomes.join('\n'));
    setTab('manage');
  };

  const buildDraftItem = (): ProjectItem | null => {
    const cleanName = (draft.name ?? '').trim();
    const respList = draftResp
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    const outList = draftOutcomes
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    const techList = draftTech
      .split(/[,;|]/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (!cleanName && respList.length === 0) return null;

    return {
      name: cleanName || 'Untitled Project',
      domain: (draft.domain ?? '').trim() || null,
      role: (draft.role ?? '').trim() || null,
      dates: (draft.dates ?? '').trim() || null,
      techStack: techList,
      responsibilities: respList,
      outcomes: outList,
    };
  };

  const handleSaveDraft = () => {
    const item = buildDraftItem();
    if (!item) return;

    const next = [...projects];
    if (editingIndex !== null && editingIndex >= 0 && editingIndex < next.length) {
      next[editingIndex] = item;
    } else {
      next.push(item);
    }
    onSaveProjects(next);
    resetDraft();
  };

  const handleDone = () => {
    if (tab === 'manage' && editingIndex !== null) {
      const item = buildDraftItem();
      if (item && editingIndex >= 0 && editingIndex < projects.length) {
        const next = [...projects];
        next[editingIndex] = item;
        onSaveProjects(next);
      }
    }
    onClose();
  };

  const handleDelete = (idx: number) => {
    onSaveProjects(projects.filter((_, i) => i !== idx));
    if (editingIndex === idx) resetDraft();
  };

  const handleMove = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= projects.length) return;
    const next = [...projects];
    const tmp = next[idx];
    next[idx] = next[target];
    next[target] = tmp;
    onSaveProjects(next);
  };

  const handleImportParsed = (mode: 'append' | 'replace') => {
    if (parsedPreview.length === 0) return;
    const next = mode === 'replace' ? parsedPreview : [...projects, ...parsedPreview];
    onSaveProjects(next);
    setPasteText('');
    setTab('manage');
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-3 sm:p-5 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border bg-white/95 backdrop-blur-2xl border-white/80 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with prominent Done button on top */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-6 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <FolderKanban className="h-5 w-5 shrink-0 text-slate-800" />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900">
                Projects
              </h2>
              <p className="text-xs text-slate-500">
                Manage projects from your resume or paste a separate project list — everything stays local.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDone}
              className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Done
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close project manager"
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-slate-200 bg-slate-50 px-6 pt-2">
          <button
            type="button"
            onClick={() => setTab('manage')}
            className={`inline-flex items-center gap-1.5 rounded-t-md border-b-2 px-3.5 py-2 text-xs font-medium transition-colors ${
              tab === 'manage'
                ? 'border-slate-900 bg-white text-slate-900'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add / Edit Projects ({projects.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('paste')}
            className={`inline-flex items-center gap-1.5 rounded-t-md border-b-2 px-3.5 py-2 text-xs font-medium transition-colors ${
              tab === 'paste'
                ? 'border-slate-900 bg-white text-slate-900'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardPaste className="h-3.5 w-3.5" />
            <span>Paste Separate Project List</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-hidden">
          {tab === 'manage' ? (
            <div className="grid h-full min-h-0 md:grid-cols-[300px_1fr] lg:grid-cols-[320px_1fr]">
              {/* Existing list sidebar */}
              <div className="flex min-h-0 flex-col border-b border-slate-200 bg-slate-50/60 p-4 md:border-b-0 md:border-r overflow-y-auto space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Current Projects ({projects.length})
                  </h3>
                  <div className="flex items-center gap-2">
                    {projects.length >= 2 && (
                      <button
                        type="button"
                        onClick={() => onSaveProjects(sortProjectsByTimeline(projects))}
                        className="text-[11px] font-medium text-slate-700 hover:text-slate-950"
                      >
                        Sort by date
                      </button>
                    )}
                    {editingIndex !== null && (
                      <button
                        type="button"
                        onClick={resetDraft}
                        className="text-[11px] font-medium text-blue-700 hover:text-blue-800"
                      >
                        + New
                      </button>
                    )}
                  </div>
                </div>

                {projects.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-8 text-center">
                    <p className="text-xs font-medium text-slate-700">
                      No projects yet
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Add one on the right or switch to the Paste tab to import a separate list.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {projects.map((p, idx) => (
                      <div
                        key={`${p.name ?? 'proj'}-${idx}`}
                        className={`rounded-lg border p-3 transition-colors ${
                          editingIndex === idx
                            ? 'border-slate-900 bg-white shadow-xs ring-1 ring-slate-900/10'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => startEdit(idx)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <p className="truncate text-xs font-semibold text-slate-900">
                              {p.name || 'Untitled Project'}
                            </p>
                            <p className="mt-0.5 truncate text-[11px] text-slate-500">
                              {[p.dates, p.domain, p.role].filter(Boolean).join(' · ') ||
                                'Click to edit summary & outcomes'}
                            </p>
                          </button>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleMove(idx, -1)}
                              disabled={idx === 0}
                              aria-label="Move project up"
                              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMove(idx, 1)}
                              disabled={idx === projects.length - 1}
                              aria-label="Move project down"
                              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(idx)}
                              aria-label="Delete project"
                              className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Spacious Add/Edit editor */}
              <div className="min-h-0 overflow-y-auto p-6 space-y-5 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {editingIndex !== null
                        ? `Edit Project ${editingIndex + 1} of ${projects.length}`
                        : 'Add New Project'}
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Changes to an edited project are saved when you click Save Changes or Done above.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {editingIndex !== null && (
                      <button
                        type="button"
                        onClick={resetDraft}
                        className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSaveDraft}
                      disabled={!(draft.name ?? '').trim() && !draftResp.trim()}
                      className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
                    >
                      {editingIndex !== null ? 'Save Changes' : 'Add Project'}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Project Name
                  </label>
                  <input
                    type="text"
                    value={draft.name ?? ''}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    placeholder="e.g. Global Order Routing Engine"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Dates / Year
                    </label>
                    <input
                      type="text"
                      value={draft.dates ?? ''}
                      onChange={(e) =>
                        setDraft({ ...draft, dates: e.target.value })
                      }
                      placeholder="e.g. 2022 – 2024"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Domain
                    </label>
                    <input
                      type="text"
                      value={draft.domain ?? ''}
                      onChange={(e) =>
                        setDraft({ ...draft, domain: e.target.value })
                      }
                      placeholder="e.g. FinTech / Cloud"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Your Role
                    </label>
                    <input
                      type="text"
                      value={draft.role ?? ''}
                      onChange={(e) => setDraft({ ...draft, role: e.target.value })}
                      placeholder="e.g. Lead Architect"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Project Summary / Responsibilities{' '}
                    <span className="font-normal text-slate-400">
                      (one bullet per line)
                    </span>
                  </label>
                  <textarea
                    rows={7}
                    value={draftResp}
                    onChange={(e) => setDraftResp(e.target.value)}
                    placeholder="Brief overview of what the project solved and what you owned..."
                    className="mt-1.5 w-full resize-y rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Key Outcomes / Business Impact{' '}
                    <span className="font-normal text-slate-400">
                      (one bullet per line)
                    </span>
                  </label>
                  <textarea
                    rows={5}
                    value={draftOutcomes}
                    onChange={(e) => setDraftOutcomes(e.target.value)}
                    placeholder="e.g. Cut latency by 45%, saved $180k/year"
                    className="mt-1.5 w-full resize-y rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Tech Stack{' '}
                    <span className="font-normal text-slate-400">
                      (comma-separated)
                    </span>
                  </label>
                  <input
                    type="text"
                    value={draftTech}
                    onChange={(e) => setDraftTech(e.target.value)}
                    placeholder="e.g. Kubernetes, Go, Kafka, PostgreSQL"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={handleSaveDraft}
                    disabled={!(draft.name ?? '').trim() && !draftResp.trim()}
                    className="rounded-md bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                  >
                    {editingIndex !== null ? 'Save Changes' : 'Add Project'}
                  </button>
                  {editingIndex !== null && (
                    <button
                      type="button"
                      onClick={resetDraft}
                      className="rounded-md border border-slate-300 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="h-full overflow-y-auto p-6 space-y-4">
              <div>
                <p className="text-xs text-slate-600">
                  Paste your separate list of projects below (separated by blank lines or{' '}
                  <span className="font-semibold text-slate-800">Project:</span> headings). Include{' '}
                  <span className="font-semibold text-slate-800">Dates</span>,{' '}
                  <span className="font-semibold text-slate-800">Domain</span>,{' '}
                  <span className="font-semibold text-slate-800">Role</span>,{' '}
                  <span className="font-semibold text-slate-800">Summary</span>,{' '}
                  <span className="font-semibold text-slate-800">Outcomes</span>, and{' '}
                  <span className="font-semibold text-slate-800">Tech</span> labels for best formatting. Projects with dates are automatically ordered newest first.
                </p>
                <textarea
                  rows={12}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={SAMPLE_PASTE_PLACEHOLDER}
                  className="mt-2.5 w-full resize-y rounded-lg border border-slate-300 bg-white p-3.5 text-sm leading-relaxed text-slate-800 focus:border-slate-900 focus:outline-none"
                />
              </div>

              {parsedPreview.length > 0 && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900">
                      Detected {parsedPreview.length}{' '}
                      {parsedPreview.length === 1 ? 'project' : 'projects'}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleImportParsed('append')}
                        className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        Append to portfolio
                      </button>
                      {projects.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleImportParsed('replace')}
                          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          Replace all
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {parsedPreview.map((p, i) => (
                      <div
                        key={`prev-${i}`}
                        className="rounded border border-slate-200 bg-white p-2.5 text-xs"
                      >
                        <p className="font-semibold text-slate-900">{p.name}</p>
                        {(p.dates || p.domain || p.role) && (
                          <p className="text-slate-500">
                            {[p.dates, p.domain, p.role].filter(Boolean).join(' · ')}
                          </p>
                        )}
                        {p.responsibilities[0] && (
                          <p className="mt-1 line-clamp-2 text-slate-600">
                            {p.responsibilities[0]}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
