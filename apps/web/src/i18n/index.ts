export {
  LanguageSwitcher,
  type LanguageOption,
  type LanguageSwitcherProps,
} from './LanguageSwitcher.js';
export {
  applyDocumentLocaleAttributes,
  changeAppLocale,
  createI18nInstance,
  englishResources,
  getAppI18n,
  type InitI18nOptions,
} from './init.js';
export {
  LOCALE_STORAGE_KEY,
  createBrowserLocalePersistence,
  createMemoryLocalePersistence,
  normalizeLocale,
  resolveInitialLocale,
  type LocaleStorage,
  type ResolveInitialLocaleOptions,
  type UserLocalePreferenceAdapter,
} from './persistence.js';
export {
  DEFAULT_LOCALE,
  I18N_NAMESPACES,
  LOCALE_METADATA,
  SUPPORTED_LOCALES,
  isSupportedLocale,
  type I18nNamespace,
  type LocaleCode,
  type LocaleMetadata,
  type SupportedLocale,
} from './types.js';
