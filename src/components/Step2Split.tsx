import { useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  GripVertical,
  Merge,
  Plus,
  Scissors,
  Trash2,
} from 'lucide-react';
import {
  SECTION_META,
  SECTION_ORDER,
  type RawSectionBlock,
  type SectionKey,
} from '@/src/types/resume';
import { createBlockId } from '@/src/lib/parser';

interface Step2SplitProps {
  fileName: string;
  pageCount: number;
  usedColumnHeuristic: boolean;
  blocks: RawSectionBlock[];
  onChangeBlocks: (next: RawSectionBlock[]) => void;
  onContinue: () => void;
  onBack: () => void;
}

export function Step2Split({
  fileName,
  pageCount,
  usedColumnHeuristic,
  blocks,
  onChangeBlocks,
  onContinue,
  onBack,
}: Step2SplitProps) {
  const [draggedBlockId, setDraggedBlockId] = useState<string | null>(null);
  const [dropTargetBlockId, setDropTargetBlockId] = useState<string | null>(null);
  const [dropTargetSection, setDropTargetSection] = useState<SectionKey | null>(null);
  const [activeFilter, setActiveFilter] = useState<SectionKey | 'all'>('all');

  const ordered = [...blocks].sort((a, b) => a.order - b.order);
  const visible =
    activeFilter === 'all'
      ? ordered
      : ordered.filter((b) => b.sectionKey === activeFilter);

  const reindex = (list: RawSectionBlock[]): RawSectionBlock[] =>
    list.map((b, idx) => ({ ...b, order: idx }));

  const moveBlockBefore = (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;
    const copy = [...ordered];
    const fromIdx = copy.findIndex((b) => b.id === sourceId);
    const toIdx = copy.findIndex((b) => b.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [item] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, item);
    onChangeBlocks(reindex(copy));
  };

  const assignSection = (blockId: string, sectionKey: SectionKey) => {
    onChangeBlocks(
      reindex(
        ordered.map((b) =>
          b.id === blockId
            ? {
                ...b,
                sectionKey,
                heading: SECTION_META[sectionKey].label,
              }
            : b
        )
      )
    );
  };

  const moveStep = (blockId: string, delta: -1 | 1) => {
    const idx = ordered.findIndex((b) => b.id === blockId);
    const nextIdx = idx + delta;
    if (idx === -1 || nextIdx < 0 || nextIdx >= ordered.length) return;
    const copy = [...ordered];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    onChangeBlocks(reindex(copy));
  };

  const updateText = (blockId: string, text: string) => {
    onChangeBlocks(ordered.map((b) => (b.id === blockId ? { ...b, text } : b)));
  };

  const updateHeading = (blockId: string, heading: string) => {
    onChangeBlocks(
      ordered.map((b) => (b.id === blockId ? { ...b, heading } : b))
    );
  };

  const splitBlock = (blockId: string) => {
    const idx = ordered.findIndex((b) => b.id === blockId);
    if (idx === -1) return;
    const target = ordered[idx];
    const chunks = target.text
      .split(/\n{2,}/)
      .map((c) => c.trim())
      .filter(Boolean);
    if (chunks.length < 2) return;
    const replacement: RawSectionBlock[] = chunks.map((chunk, i) => ({
      id: i === 0 ? target.id : createBlockId(),
      sectionKey: target.sectionKey,
      heading: i === 0 ? target.heading : `${target.heading} (part ${i + 1})`,
      text: chunk,
      order: idx + i,
    }));
    const copy = [...ordered];
    copy.splice(idx, 1, ...replacement);
    onChangeBlocks(reindex(copy));
  };

  const mergeWithNext = (blockId: string) => {
    const idx = ordered.findIndex((b) => b.id === blockId);
    if (idx === -1 || idx >= ordered.length - 1) return;
    const current = ordered[idx];
    const next = ordered[idx + 1];
    const merged: RawSectionBlock = {
      ...current,
      text: `${current.text.trim()}\n\n${next.text.trim()}`,
    };
    const copy = [...ordered];
    copy.splice(idx, 2, merged);
    onChangeBlocks(reindex(copy));
  };

  const deleteBlock = (blockId: string) => {
    onChangeBlocks(reindex(ordered.filter((b) => b.id !== blockId)));
  };

  const addBlock = (sectionKey: SectionKey = 'other') => {
    const next: RawSectionBlock = {
      id: createBlockId(),
      sectionKey,
      heading: SECTION_META[sectionKey].label,
      text: '',
      order: ordered.length,
    };
    onChangeBlocks(reindex([...ordered, next]));
  };

  const countBySection = (key: SectionKey) =>
    ordered.filter((b) => b.sectionKey === key).length;

  return (
    <div className="mx-auto max-w-[1380px] px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Split &amp; reorder sections
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {fileName} · {pageCount} {pageCount === 1 ? 'page' : 'pages'}
            {usedColumnHeuristic ? ' · Two-column reading order applied' : ''} · Drag cards to reorder or drop onto any section bucket on the left. Original wording is preserved verbatim.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onBack}
            className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Back
          </button>
          <button
            type="button"
            onClick={onContinue}
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors"
          >
            <span>Process with Local LLM</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[260px_1fr]">
        {/* Drop targets & filter sidebar */}
        <aside className="space-y-1">
          <p className="px-2.5 pb-2 text-xs font-medium text-slate-500">
            Section buckets (drop to reassign)
          </p>
          <button
            type="button"
            onClick={() => setActiveFilter('all')}
            className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-xs font-medium transition-colors ${
              activeFilter === 'all'
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-200/70'
            }`}
          >
            <span>All blocks</span>
            <span className="tabular-nums opacity-75">{ordered.length}</span>
          </button>

          {SECTION_ORDER.map((key) => {
            const count = countBySection(key);
            const isOver = dropTargetSection === key;
            return (
              <div
                key={key}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropTargetSection(key);
                }}
                onDragLeave={() => setDropTargetSection(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDropTargetSection(null);
                  const id = e.dataTransfer.getData('text/plain') || draggedBlockId;
                  if (id) {
                    assignSection(id, key);
                  }
                  setDraggedBlockId(null);
                }}
                className={`rounded-md transition-all ${
                  isOver ? 'drag-over-ring' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveFilter(key)}
                  className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-xs transition-colors ${
                    activeFilter === key
                      ? 'bg-slate-200 font-semibold text-slate-900'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{SECTION_META[key].label}</span>
                  <span
                    className={`tabular-nums ${
                      count === 0 ? 'text-slate-400' : 'text-slate-600 font-medium'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              </div>
            );
          })}

          <div className="pt-4">
            <button
              type="button"
              onClick={() =>
                addBlock(activeFilter === 'all' ? 'other' : activeFilter)
              }
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add text block</span>
            </button>
          </div>
        </aside>

        {/* Draggable section blocks */}
        <div className="space-y-3">
          {visible.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
              <p className="text-sm font-medium text-slate-700">
                No blocks assigned to{' '}
                {activeFilter === 'all'
                  ? 'this resume'
                  : SECTION_META[activeFilter].label}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Drag a block onto this bucket on the left, reassign using a block&apos;s dropdown, or add a new block.
              </p>
            </div>
          ) : (
            visible.map((block) => {
              const globalIdx = ordered.findIndex((b) => b.id === block.id);
              const isDropHere = dropTargetBlockId === block.id;
              const canSplit = block.text.split(/\n{2,}/).filter((c) => c.trim()).length > 1;
              const canMerge = globalIdx < ordered.length - 1;

              return (
                <div
                  key={block.id}
                  draggable
                  onDragStart={(e) => {
                    setDraggedBlockId(block.id);
                    e.dataTransfer.setData('text/plain', block.id);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragEnd={() => {
                    setDraggedBlockId(null);
                    setDropTargetBlockId(null);
                    setDropTargetSection(null);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (draggedBlockId && draggedBlockId !== block.id) {
                      setDropTargetBlockId(block.id);
                    }
                  }}
                  onDragLeave={() => {
                    if (dropTargetBlockId === block.id) {
                      setDropTargetBlockId(null);
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const id =
                      e.dataTransfer.getData('text/plain') || draggedBlockId;
                    if (id && id !== block.id) {
                      moveBlockBefore(id, block.id);
                    }
                    setDropTargetBlockId(null);
                    setDraggedBlockId(null);
                  }}
                  className={`rounded-lg border bg-white transition-all ${
                    draggedBlockId === block.id
                      ? 'opacity-60 border-blue-400'
                      : isDropHere
                        ? 'border-blue-600 ring-2 ring-blue-100'
                        : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3.5 py-2.5">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span
                        title="Drag to reorder or drop onto a section bucket"
                        className="cursor-grab text-slate-400 hover:text-slate-700 active:cursor-grabbing shrink-0"
                      >
                        <GripVertical className="h-4 w-4" />
                      </span>
                      <select
                        value={block.sectionKey}
                        onChange={(e) =>
                          assignSection(block.id, e.target.value as SectionKey)
                        }
                        aria-label="Target section"
                        className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none"
                      >
                        {SECTION_ORDER.map((k) => (
                          <option key={k} value={k}>
                            {SECTION_META[k].label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={block.heading}
                        onChange={(e) => updateHeading(block.id, e.target.value)}
                        aria-label="Block heading"
                        className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-xs text-slate-600 hover:border-slate-200 focus:border-slate-400 focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveStep(block.id, -1)}
                        disabled={globalIdx === 0}
                        title="Move up"
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveStep(block.id, 1)}
                        disabled={globalIdx === ordered.length - 1}
                        title="Move down"
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => splitBlock(block.id)}
                        disabled={!canSplit}
                        title="Split at blank lines"
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
                      >
                        <Scissors className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => mergeWithNext(block.id)}
                        disabled={!canMerge}
                        title="Merge with next block"
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
                      >
                        <Merge className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteBlock(block.id)}
                        title="Delete block"
                        className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="p-3.5">
                    <textarea
                      value={block.text}
                      onChange={(e) => updateText(block.id, e.target.value)}
                      rows={Math.min(14, Math.max(3, block.text.split('\n').length + 1))}
                      className="w-full resize-y rounded-md border border-slate-200 bg-slate-50/40 px-3 py-2 font-mono text-xs leading-relaxed text-slate-800 focus:border-slate-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
