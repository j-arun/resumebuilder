import { FolderOpen, Settings2 } from 'lucide-react';

interface TopHeaderProps {
  savedCount: number;
  onOpenSettings: () => void;
  onOpenSaved: () => void;
  onResetHome: () => void;
}

export function TopHeader({
  savedCount,
  onOpenSettings,
  onOpenSaved,
  onResetHome,
}: TopHeaderProps) {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-white/70 glass-bar">
      <div className="mx-auto flex h-14 max-w-[1380px] items-center justify-between gap-8 px-6">
        <button
          type="button"
          onClick={onResetHome}
          className="text-base font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0 hover:text-slate-700 transition-colors"
        >
          Local Resume Studio
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSaved}
            className="inline-flex items-center gap-2 rounded-lg border border-white/80 bg-white/65 backdrop-blur-md px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-white/90 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 shadow-sm"
          >
            <FolderOpen className="h-3.5 w-3.5 text-slate-500" />
            <span>My Folder ({savedCount})</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Settings2 className="h-3.5 w-3.5" />
            <span>Settings</span>
          </button>
        </div>
      </div>
    </header>
  );
}
