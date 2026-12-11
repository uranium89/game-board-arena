import { createInstance, type i18n as I18nInstance, type Resource } from 'i18next';
import { initReactI18next } from 'react-i18next';
import commonEn from './locales/en/common.json';
import gamesEn from './locales/en/games.json';
import shellEn from './locales/en/shell.json';
import {
  createBrowserLocalePersistence,
  normalizeLocale,
  resolveInitialLocale,
  type UserLocalePreferenceAdapter,
} from './persistence.js';
import {
  DEFAULT_LOCALE,
  I18N_NAMESPACES,
  LOCALE_METADATA,
  SUPPORTED_LOCALES,
  isSupportedLocale,
} from './types.js';

export const englishResources = {
  common: commonEn,
  shell: shellEn,
  games: gamesEn,
} as const;

export interface InitI18nOptions {
  resources?: Resource;
  supportedLocales?: readonly string[];
  fallbackLocale?: string;
  userPreferredLocale?: string | null;
  persistence?: UserLocalePreferenceAdapter;
  navigatorLanguages?: readonly string[];
  instance?: I18nInstance;
}

export function applyDocumentLocaleAttributes(locale: string): void {
  if (typeof document === 'undefined') {
    return;
  }
  document.documentElement.lang = locale;
  const dir = isSupportedLocale(locale) ? LOCALE_METADATA[locale].dir : 'ltr';
  document.documentElement.dir = dir;
}

export function createI18nInstance(options: InitI18nOptions = {}): {
  instance: I18nInstance;
  initialLocale: string;
  persistence: UserLocalePreferenceAdapter;
} {
  const resources: Resource = options.resources ?? {
    [DEFAULT_LOCALE]: englishResources,
  };
  const supportedLocales = options.supportedLocales ?? Object.keys(resources);
  const fallbackLocale = options.fallbackLocale ?? DEFAULT_LOCALE;
  const persistence = options.persistence ?? createBrowserLocalePersistence();

  const initialLocale = resolveInitialLocale({
    userPreferredLocale: options.userPreferredLocale,
    persistence,
    navigatorLanguages: options.navigatorLanguages,
    supportedLocales: supportedLocales.length > 0 ? supportedLocales : SUPPORTED_LOCALES,
    fallbackLocale,
  });

  const instance = options.instance ?? createInstance();
  void instance.use(initReactI18next).init({
    resources,
    lng: initialLocale,
    fallbackLng: fallbackLocale,
    ns: [...I18N_NAMESPACES],
    defaultNS: 'common',
    fallbackNS: 'common',
    returnEmptyString: false,
    returnNull: false,
    initAsync: false,
    interpolation: {
      escapeValue: false,
    },
  });

  applyDocumentLocaleAttributes(instance.resolvedLanguage ?? initialLocale);

  return { instance, initialLocale, persistence };
}

export async function changeAppLocale(
  instance: I18nInstance,
  nextLocale: string,
  persistence: UserLocalePreferenceAdapter = createBrowserLocalePersistence(),
  supportedLocales: readonly string[] = SUPPORTED_LOCALES,
): Promise<string> {
  const normalized = normalizeLocale(nextLocale, supportedLocales) ?? DEFAULT_LOCALE;
  await instance.changeLanguage(normalized);
  persistence.setPreferredLocale(normalized);
  applyDocumentLocaleAttributes(normalized);
  return normalized;
}

let appI18nSingleton: ReturnType<typeof createI18nInstance> | null = null;

export function getAppI18n(options?: InitI18nOptions): ReturnType<typeof createI18nInstance> {
  if (!appI18nSingleton || options) {
    appI18nSingleton = createI18nInstance(options);
  }
  return appI18nSingleton;
}
