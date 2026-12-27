export type ProfileId = 'light' | 'medium' | 'strong';

export interface ProfileDefinition {
  id: ProfileId;
  label: string;
  shortDesc: string;
  dbName: string;
  badgeClass: string;
  dotClass: string;
}

export const DEFAULT_PROFILE_ID: ProfileId = 'strong';

export const MULTI_PROFILE_STORAGE_KEY = 'resume_studio_multi_profile_enabled';

export const PROFILE_DEFINITIONS: Record<ProfileId, ProfileDefinition> = {
  light: {
    id: 'light',
    label: 'Light',
    shortDesc: 'Smaller-footprint local model workspace',
    dbName: 'LocalResumeStudioDB_light',
    badgeClass: 'border-sky-200 bg-sky-50 text-sky-800',
    dotClass: 'bg-sky-500',
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    shortDesc: 'Mid-size local model workspace',
    dbName: 'LocalResumeStudioDB_medium',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
    dotClass: 'bg-amber-500',
  },
  strong: {
    id: 'strong',
    label: 'Strong',
    shortDesc: 'Primary 13B workspace (default)',
    dbName: 'LocalResumeStudioDB',
    badgeClass: 'border-slate-300 bg-slate-100 text-slate-900',
    dotClass: 'bg-slate-900',
  },
};

export const PROFILE_ORDER: ProfileId[] = ['light', 'medium', 'strong'];

export function isValidProfileId(value: string | null | undefined): value is ProfileId {
  return value === 'light' || value === 'medium' || value === 'strong';
}

export function isMultiProfileEnabled(): boolean {
  try {
    return window.localStorage.getItem(MULTI_PROFILE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setMultiProfileEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(MULTI_PROFILE_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage access errors in restricted browser contexts
  }
}

export function resolveInitialProfile(enabled: boolean): ProfileId {
  if (!enabled) return DEFAULT_PROFILE_ID;
  try {
    const param = new URLSearchParams(window.location.search).get('profile');
    if (isValidProfileId(param)) return param;
  } catch {
    // Fall back to strong default
  }
  return DEFAULT_PROFILE_ID;
}

export function buildProfileUrl(profileId: ProfileId): string {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('profile', profileId);
    return url.toString();
  } catch {
    return `?profile=${profileId}`;
  }
}

export function buildDefaultUrlWithoutProfile(): string {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('profile');
    return url.toString();
  } catch {
    return window.location.pathname || '/';
  }
}
