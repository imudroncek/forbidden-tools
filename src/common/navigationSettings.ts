export type PortraitPosition = 'left' | 'right';
export type LandscapePosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export interface NavigationSettings {
    portrait: PortraitPosition;
    landscape: LandscapePosition;
}

export const defaultNavigationSettings: NavigationSettings = {portrait: 'right', landscape: 'top-left'};
const storageKey = 'forbidden-tools.navigation-settings';

/** Validate stored values independently, so a missing or invalid preference uses the old layout. */
export function parseNavigationSettings(value: unknown): NavigationSettings {
    const settings = value as Partial<NavigationSettings> | undefined;
    const portrait = settings?.portrait;
    const landscape = settings?.landscape;
    return {
        portrait: portrait === 'left' || portrait === 'right' ? portrait : defaultNavigationSettings.portrait,
        landscape: landscape === 'top-left' || landscape === 'top-right' || landscape === 'bottom-left' || landscape === 'bottom-right'
            ? landscape : defaultNavigationSettings.landscape
    };
}

export function loadNavigationSettings(): NavigationSettings {
    try { return parseNavigationSettings(JSON.parse(localStorage.getItem(storageKey) ?? 'null')); }
    catch { return {...defaultNavigationSettings}; }
}

export function saveNavigationSettings(settings: NavigationSettings): void {
    try { localStorage.setItem(storageKey, JSON.stringify(settings)); }
    catch { /* The active session still works if browser storage is unavailable. */ }
}
