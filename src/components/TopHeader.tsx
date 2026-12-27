import { Columns2, FolderOpen, Settings2 } from 'lucide-react';
import {
  PROFILE_DEFINITIONS,
  PROFILE_ORDER,
  type ProfileId,
} from '@/src/lib/profiles';

interface TopHeaderProps {
  savedCount: number;
  multiProfileEnabled?: boolean;
  activeProfile?: ProfileId;
  disableProfileSwitch?: boolean;
  onSelectProfile?: (profileId: ProfileId) => void;
  onOpenCompare?: () => void;
  onOpenSettings: () => void;
  onOpenSaved: () => void;
  onResetHome: () => void;
}

export function TopHeader({
  savedCount,
  multiProfileEnabled = false,
  activeProfile = 'strong',
  disableProfileSwitch = false,
  onSelectProfile,
  onOpenCompare,
  onOpenSettings,
  onOpenSaved,
  onResetHome,
}: TopHeaderProps) {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-white/70 glass-bar">
      <div className="mx-auto flex h-14 max-w-[1380px] items-center justify-between gap-4 px-6">
        <button
          type="button"
          onClick={onResetHome}
          className="inline-flex items-center gap-2.5 text-base font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0 hover:text-slate-700 transition-colors"
        >
          <img
            src="/assets/aistudio/download_4f48eeb6.jpg"
            alt="Resume Studio icon"
            className="h-7 w-7 rounded-md object-cover shrink-0 shadow-sm"
          />
          <span>Resume Studio</span>
        </button>

        {multiProfileEnabled && (
          <div
            className="hidden sm:flex items-center gap-1 rounded-lg border border-white/80 bg-white/65 p-1 backdrop-blur-md shadow-sm"
            role="group"
            aria-label="Workspace profile"
          >
            {PROFILE_ORDER.map((pid) => {
              const def = PROFILE_DEFINITIONS[pid];
              const isActive = pid === activeProfile;
              return (
                <button
                  key={pid}
                  type="button"
                  disabled={disableProfileSwitch}
                  title={
                    disableProfileSwitch
                      ? 'Wait for LLM processing to finish before switching profiles'
                      : `${def.label} — ${def.shortDesc}`
                  }
                  onClick={() => onSelectProfile?.(pid)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                    isActive
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isActive ? 'bg-white' : def.dotClass
                    }`}
                  />
                  <span>{def.label}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center gap-2 shrink-0">
          {multiProfileEnabled && onOpenCompare && (
            <button
              type="button"
              onClick={onOpenCompare}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/80 bg-white/65 backdrop-blur-md px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-white/90 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 shadow-sm"
            >
              <Columns2 className="h-3.5 w-3.5 text-slate-500" />
              <span>Compare</span>
            </button>
          )}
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

      {multiProfileEnabled && (
        <div className="flex sm:hidden items-center justify-center gap-1 border-t border-white/70 px-4 py-1.5">
          {PROFILE_ORDER.map((pid) => {
            const def = PROFILE_DEFINITIONS[pid];
            const isActive = pid === activeProfile;
            return (
              <button
                key={pid}
                type="button"
                disabled={disableProfileSwitch}
                onClick={() => onSelectProfile?.(pid)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'bg-white/70 text-slate-600'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isActive ? 'bg-white' : def.dotClass
                  }`}
                />
                <span>{def.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </header>
  );
}
