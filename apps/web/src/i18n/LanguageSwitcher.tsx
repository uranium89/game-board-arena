import { useId, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { changeAppLocale } from './init.js';
import { createBrowserLocalePersistence, type UserLocalePreferenceAdapter } from './persistence.js';
import { LOCALE_METADATA, SUPPORTED_LOCALES, isSupportedLocale } from './types.js';

export interface LanguageOption {
  code: string;
  label?: string;
}

export interface LanguageSwitcherProps {
  options?: readonly LanguageOption[];
  persistence?: UserLocalePreferenceAdapter;
  onLocaleChange?: (locale: string) => void;
  className?: string;
}

const DEFAULT_OPTIONS: readonly LanguageOption[] = SUPPORTED_LOCALES.map((code) => ({
  code,
  label: LOCALE_METADATA[code].nativeName,
}));

export function LanguageSwitcher({
  options = DEFAULT_OPTIONS,
  persistence,
  onLocaleChange,
  className,
}: LanguageSwitcherProps) {
  const { i18n, t } = useTranslation('common');
  const selectId = useId();
  const activePersistence = persistence ?? createBrowserLocalePersistence();
  const supportedCodes = options.map((opt) => opt.code);
  const currentLocale = i18n.resolvedLanguage ?? i18n.language;

  const handleChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const nextLocale = event.target.value;
    void changeAppLocale(i18n, nextLocale, activePersistence, supportedCodes).then((applied) => {
      onLocaleChange?.(applied);
    });
  };

  return (
    <div className={className}>
      <label htmlFor={selectId}>{t('language.label')}</label>
      <select
        id={selectId}
        aria-label={t('language.selectAriaLabel')}
        value={currentLocale}
        onChange={handleChange}
      >
        {options.map((option) => {
          const fallbackLabel =
            option.label ??
            (isSupportedLocale(option.code)
              ? LOCALE_METADATA[option.code].nativeName
              : option.code);
          const displayLabel = isSupportedLocale(option.code)
            ? t(`language.names.${option.code}`, { defaultValue: fallbackLabel })
            : fallbackLabel;
          return (
            <option key={option.code} value={option.code}>
              {displayLabel}
            </option>
          );
        })}
      </select>
    </div>
  );
}
