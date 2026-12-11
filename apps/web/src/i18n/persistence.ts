import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from './types.js';

export const LOCALE_STORAGE_KEY = 'gba.locale';

export interface LocaleStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface UserLocalePreferenceAdapter {
  getPreferredLocale(): string | null;
  setPreferredLocale(locale: string): void;
}

export interface ResolveInitialLocaleOptions {
  userPreferredLocale?: string | null;
  persistence?: UserLocalePreferenceAdapter;
  navigatorLanguages?: readonly string[];
  supportedLocales?: readonly string[];
  fallbackLocale?: string;
}

export function createBrowserLocalePersistence(
  storage?: LocaleStorage,
): UserLocalePreferenceAdapter {
  const getStorage = (): LocaleStorage | null => {
    if (storage) {
      return storage;
    }
    if (typeof window === 'undefined') {
      return null;
    }
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  };

  return {
    getPreferredLocale(): string | null {
      try {
        return getStorage()?.getItem(LOCALE_STORAGE_KEY) ?? null;
      } catch {
        return null;
      }
    },
    setPreferredLocale(locale: string): void {
      try {
        getStorage()?.setItem(LOCALE_STORAGE_KEY, locale);
      } catch {
        // Ignore storage write errors in restricted browser environments.
      }
    },
  };
}

export function createMemoryLocalePersistence(
  initialLocale: string | null = null,
): UserLocalePreferenceAdapter {
  let current = initialLocale;
  return {
    getPreferredLocale(): string | null {
      return current;
    },
    setPreferredLocale(locale: string): void {
      current = locale;
    },
  };
}

export function normalizeLocale(
  rawLocale: string | null | undefined,
  supportedLocales: readonly string[] = SUPPORTED_LOCALES,
): string | null {
  if (!rawLocale) {
    return null;
  }

  const trimmed = rawLocale.trim();
  if (!trimmed) {
    return null;
  }

  const normalizedMap = new Map<string, string>();
  for (const supported of supportedLocales) {
    normalizedMap.set(supported.toLowerCase(), supported);
  }

  const exact = normalizedMap.get(trimmed.toLowerCase());
  if (exact) {
    return exact;
  }

  const primarySubtag = trimmed.split(/[-_]/)[0]?.toLowerCase();
  if (primarySubtag) {
    return normalizedMap.get(primarySubtag) ?? null;
  }

  return null;
}

function getNavigatorLanguages(): readonly string[] {
  if (typeof navigator === 'undefined') {
    return [];
  }
  if (Array.isArray(navigator.languages) && navigator.languages.length > 0) {
    return navigator.languages;
  }
  return navigator.language ? [navigator.language] : [];
}

export function resolveInitialLocale(options: ResolveInitialLocaleOptions = {}): string {
  const supportedLocales = options.supportedLocales ?? SUPPORTED_LOCALES;
  const fallbackLocale = options.fallbackLocale ?? DEFAULT_LOCALE;

  const fromUser = normalizeLocale(options.userPreferredLocale, supportedLocales);
  if (fromUser) {
    return fromUser;
  }

  const fromPersistence = normalizeLocale(
    options.persistence?.getPreferredLocale(),
    supportedLocales,
  );
  if (fromPersistence) {
    return fromPersistence;
  }

  const browserLanguages = options.navigatorLanguages ?? getNavigatorLanguages();
  for (const candidate of browserLanguages) {
    const matched = normalizeLocale(candidate, supportedLocales);
    if (matched) {
      return matched;
    }
  }

  return fallbackLocale;
}
