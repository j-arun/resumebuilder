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

interface ProjectsManagerModalProps {
  open: boolean;
  initialTab?: 'manage' | 'paste';
  projects: ProjectItem[];
  onClose: () => void;
  onSaveProjects: (next: ProjectItem[]) => void;
}

const SAMPLE_PASTE_PLACEHOLDER = `Project: Enterprise Billing Migration
Domain: FinTech / Cloud Platform
Role: Principal Architect
Summary: Led zero-downtime migration of 14 legacy billing services to event-driven Kubernetes architecture.
Outcomes: Reduced monthly infrastructure spend by 34% and cut invoice settlement lag from 6h to 4m.
Tech: Go, Kafka, PostgreSQL, Kubernetes, Terraform

Project: Zero-Trust API Gateway
Domain: Security & Compliance
Role: Technical Lead
Summary: Designed centralized mTLS gateway with automated token rotation across 80+ microservices.
Outcomes: Passed SOC 2 Type II audit with zero high-severity findings.
Tech: Envoy, OpenTelemetry, AWS KMS, TypeScript`;

/**
 * Pure local browser-side parser for freeform pasted project lists.
 * Zero external or cloud LLM requests — keeps confidential project details strictly on device.
 */
function parsePastedProjects(raw: string): ProjectItem[] {
  const cleaned = raw.trim();
  if (!cleaned) return [];

  // Split by blank lines when blocks have labels, or by "Project:" headers
  const hasExplicitProjectHeader = /(?:^|\n)\s*(?:project(?:\s+name)?|title)\s*[:\-]/i.test(
    cleaned
  );
  const blocks = hasExplicitProjectHeader
    ? cleaned
        .split(/\n(?=\s*(?:project(?:\s+name)?|title)\s*[:\-])/i)
        .map((b) => b.trim())
        .filter(Boolean)
    : cleaned
        .split(/\n\s*\n+/)
        .map((b) => b.trim())
        .filter(Boolean);

  const results: ProjectItem[] = [];

  for (const block of blocks) {
    const lines = block
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    let name: string | null = null;
    let domain: string | null = null;
    let role: string | null = null;
    const techStack: string[] = [];
    const responsibilities: string[] = [];
    const outcomes: string[] = [];
    let currentField: 'resp' | 'out' | 'tech' | null = null;

    for (const rawLine of lines) {
      const line = rawLine.replace(/^[-*•]\s*/, '').trim();
      if (!line) continue;

      const labelMatch = line.match(/^([A-Za-z][A-Za-z\s/&]{1,28}):\s*(.*)$/);
      if (labelMatch) {
        const key = labelMatch[1].trim().toLowerCase();
        const val = labelMatch[2].trim();

        if (/^(project|project name|title|name)$/.test(key)) {
          name = val || name;
          currentField = null;
          continue;
        }
        if (/^(domain|industry|sector|area|vertical|practice)$/.test(key)) {
          domain = val || domain;
          currentField = null;
          continue;
        }
        if (/^(role|position|capacity)$/.test(key)) {
          role = val || role;
          currentField = null;
          continue;
        }
        if (/^(tech|tech stack|stack|technologies|tools|skills)$/.test(key)) {
          if (val) {
            techStack.push(
              ...val
                .split(/[,;|]/)
                .map((s) => s.trim())
                .filter(Boolean)
            );
          }
          currentField = 'tech';
          continue;
        }
        if (/^(outcome|outcomes|impact|results?|achievements?)$/.test(key)) {
          if (val) outcomes.push(val);
          currentField = 'out';
          continue;
        }
        if (/^(summary|description|overview|responsibilities|scope|details?)$/.test(key)) {
          if (val) responsibilities.push(val);
          currentField = 'resp';
          continue;
        }
      }

      if (currentField === 'out') {
        outcomes.push(line);
      } else if (currentField === 'tech') {
        techStack.push(
          ...line
            .split(/[,;|]/)
            .map((s) => s.trim())
            .filter(Boolean)
        );
      } else if (!name) {
        // First unlabeled line: support "Project Name | Domain | Role" or "Project Name — Domain"
        const pipeParts = line.split('|').map((p) => p.trim()).filter(Boolean);
        if (pipeParts.length >= 2) {
          name = pipeParts[0];
          domain = pipeParts[1] || null;
          if (pipeParts[2]) role = pipeParts[2];
        } else {
          name = line;
        }
        currentField = 'resp';
      } else {
        responsibilities.push(line);
      }
    }

    if (name || responsibilities.length > 0 || outcomes.length > 0) {
      results.push({
        name: name || 'Untitled Project',
        domain,
        role,
        techStack: Array.from(new Set(techStack)),
        responsibilities,
        outcomes,
      });
    }
  }

  return results;
}

function emptyDraft(): ProjectItem {
  return {
    name: '',
    domain: '',
    role: '',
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

  const handleSaveDraft = () => {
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

    if (!cleanName && respList.length === 0) return;

    const item: ProjectItem = {
      name: cleanName || 'Untitled Project',
      domain: (draft.domain ?? '').trim() || null,
      role: (draft.role ?? '').trim() || null,
      techStack: techList,
      responsibilities: respList,
      outcomes: outList,
    };

    const next = [...projects];
    if (editingIndex !== null && editingIndex >= 0 && editingIndex < next.length) {
      next[editingIndex] = item;
    } else {
      next.push(item);
    }
    onSaveProjects(next);
    resetDraft();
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
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border bg-white/88 backdrop-blur-2xl border-white/80 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <FolderKanban className="h-5 w-5 text-slate-800" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Project Portfolio (Page 3)
              </h2>
              <p className="text-xs text-slate-500">
                Manage projects from your resume or paste a separate project list — everything stays local.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close project manager"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-slate-200 bg-slate-50 px-6 pt-2">
          <button
            type="button"
            onClick={() => setTab('manage')}
            className={`inline-flex items-center gap-1.5 rounded-t-md border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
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
            className={`inline-flex items-center gap-1.5 rounded-t-md border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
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
        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'manage' ? (
            <div className="grid gap-6 md:grid-cols-[1.05fr_1fr]">
              {/* Existing list */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Current Projects ({projects.length})
                  </h3>
                  {editingIndex !== null && (
                    <button
                      type="button"
                      onClick={resetDraft}
                      className="text-[11px] font-medium text-blue-700 hover:text-blue-800"
                    >
                      + New project
                    </button>
                  )}
                </div>

                {projects.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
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
                            ? 'border-slate-900 bg-slate-50'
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
                              {[p.domain, p.role].filter(Boolean).join(' · ') ||
                                'Click to add domain, summary & outcomes'}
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

              {/* Add/Edit form */}
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <h3 className="text-xs font-semibold text-slate-900">
                  {editingIndex !== null ? 'Edit Project' : 'Add New Project'}
                </h3>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600">
                    Project Name
                  </label>
                  <input
                    type="text"
                    value={draft.name ?? ''}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    placeholder="e.g. Global Order Routing Engine"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600">
                      Domain
                    </label>
                    <input
                      type="text"
                      value={draft.domain ?? ''}
                      onChange={(e) =>
                        setDraft({ ...draft, domain: e.target.value })
                      }
                      placeholder="e.g. FinTech / Cloud"
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600">
                      Your Role
                    </label>
                    <input
                      type="text"
                      value={draft.role ?? ''}
                      onChange={(e) => setDraft({ ...draft, role: e.target.value })}
                      placeholder="e.g. Lead Architect"
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600">
                    Project Summary / Responsibilities (one per line)
                  </label>
                  <textarea
                    rows={3}
                    value={draftResp}
                    onChange={(e) => setDraftResp(e.target.value)}
                    placeholder="Brief overview of what the project solved and what you owned..."
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600">
                    Key Outcomes / Business Impact (one per line)
                  </label>
                  <textarea
                    rows={2}
                    value={draftOutcomes}
                    onChange={(e) => setDraftOutcomes(e.target.value)}
                    placeholder="e.g. Cut latency by 45%, saved $180k/year"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600">
                    Tech Stack (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={draftTech}
                    onChange={(e) => setDraftTech(e.target.value)}
                    placeholder="e.g. Kubernetes, Go, Kafka, PostgreSQL"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleSaveDraft}
                    disabled={!(draft.name ?? '').trim() && !draftResp.trim()}
                    className="flex-1 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
                  >
                    {editingIndex !== null ? 'Save Changes' : 'Add to Page 3 Portfolio'}
                  </button>
                  {editingIndex !== null && (
                    <button
                      type="button"
                      onClick={resetDraft}
                      className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <p className="text-xs text-slate-600">
                  Paste your separate list of projects below (separated by blank lines or{' '}
                  <span className="font-semibold text-slate-800">Project:</span> headings). Include{' '}
                  <span className="font-semibold text-slate-800">Domain</span>,{' '}
                  <span className="font-semibold text-slate-800">Role</span>,{' '}
                  <span className="font-semibold text-slate-800">Summary</span>,{' '}
                  <span className="font-semibold text-slate-800">Outcomes</span>, and{' '}
                  <span className="font-semibold text-slate-800">Tech</span> labels for best formatting.
                </p>
                <textarea
                  rows={8}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={SAMPLE_PASTE_PLACEHOLDER}
                  className="mt-2.5 w-full rounded-lg border border-slate-300 bg-white p-3 text-xs leading-relaxed text-slate-800 focus:border-slate-900 focus:outline-none"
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

                  <div className="grid gap-2 sm:grid-cols-2">
                    {parsedPreview.map((p, i) => (
                      <div
                        key={`prev-${i}`}
                        className="rounded border border-slate-200 bg-white p-2.5 text-[11px]"
                      >
                        <p className="font-semibold text-slate-900">{p.name}</p>
                        {(p.domain || p.role) && (
                          <p className="text-slate-500">
                            {[p.domain, p.role].filter(Boolean).join(' · ')}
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

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-slate-200 bg-slate-50 px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-slate-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
