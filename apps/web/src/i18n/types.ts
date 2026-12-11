export const SUPPORTED_LOCALES = ['en'] as const;

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export type LocaleCode = SupportedLocale | (string & {});

export const DEFAULT_LOCALE: SupportedLocale = 'en';

export const I18N_NAMESPACES = ['common', 'shell', 'games'] as const;

export type I18nNamespace = (typeof I18N_NAMESPACES)[number];

export interface LocaleMetadata {
  code: SupportedLocale;
  nativeName: string;
  dir: 'ltr' | 'rtl';
}

export const LOCALE_METADATA: Record<SupportedLocale, LocaleMetadata> = {
  en: {
    code: 'en',
    nativeName: 'English',
    dir: 'ltr',
  },
};

export function isSupportedLocale(
  value: string,
  supported: readonly string[] = SUPPORTED_LOCALES,
): value is SupportedLocale {
  return supported.includes(value);
}
