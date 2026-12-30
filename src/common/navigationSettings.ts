export type NavigationPosition = 'left' | 'right';

export interface NavigationSettings {
    position: NavigationPosition;
}

export const defaultNavigationSettings: NavigationSettings = {position: 'right'};
const storageKey = 'forbidden-tools.navigation-settings';

/** Preserve the previous portrait preference when upgrading to one shared position. */
export function parseNavigationSettings(value: unknown): NavigationSettings {
    const settings = value as (Partial<NavigationSettings> & {portrait?: unknown}) | undefined;
    const position = settings?.position;
    const portrait = settings?.portrait;
    if (position === 'left' || position === 'right') return {position};
    if (portrait === 'left' || portrait === 'right') return {position: portrait};
    return {...defaultNavigationSettings};
}

export function loadNavigationSettings(): NavigationSettings {
    try { return parseNavigationSettings(JSON.parse(localStorage.getItem(storageKey) ?? 'null')); }
    catch { return {...defaultNavigationSettings}; }
}

export function saveNavigationSettings(settings: NavigationSettings): void {
    try { localStorage.setItem(storageKey, JSON.stringify(settings)); }
    catch { /* The active session still works if browser storage is unavailable. */ }
}
