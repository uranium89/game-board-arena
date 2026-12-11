import { render, screen, waitFor } from '@testing-library/react';
import { createElement, useState } from 'react';
import { I18nextProvider, useTranslation } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOCALE,
  LOCALE_STORAGE_KEY,
  LanguageSwitcher,
  SUPPORTED_LOCALES,
  createBrowserLocalePersistence,
  createI18nInstance,
  createMemoryLocalePersistence,
  englishResources,
  isSupportedLocale,
  normalizeLocale,
  resolveInitialLocale,
} from './index.js';

function SampleShellView() {
  const { t } = useTranslation(['shell', 'common']);
  return createElement(
    'div',
    null,
    createElement('h1', null, t('shell:home.title')),
    createElement('p', null, t('shell:home.launchGame', { gameId: 'tic-tac-toe' })),
    createElement('span', null, t('common:actions.backHome')),
  );
}

describe('i18n foundation', () => {
  it('defines typed supported locales with English default', () => {
    expect(DEFAULT_LOCALE).toBe('en');
    expect(SUPPORTED_LOCALES).toEqual(['en']);
    expect(isSupportedLocale('en')).toBe(true);
    expect(isSupportedLocale('fr')).toBe(false);
    expect(normalizeLocale('en-US')).toBe('en');
    expect(normalizeLocale('vi-VN', ['en', 'vi'])).toBe('vi');
    expect(normalizeLocale('de-DE')).toBeNull();
  });

  it('falls back predictably to English for missing keys or unknown locales', () => {
    const { instance } = createI18nInstance({
      resources: {
        en: englishResources,
        vi: {
          shell: {
            home: {
              title: 'Đấu trường Cờ bàn',
            },
          },
        },
      },
      supportedLocales: ['en', 'vi'],
      userPreferredLocale: 'vi',
    });

    expect(instance.t('shell:home.title')).toBe('Đấu trường Cờ bàn');
    expect(instance.t('shell:notFound.title')).toBe('Page not found');
    expect(instance.t('common:actions.backHome')).toBe('Back to Arena');
  });

  it('resolves persisted locale before the app shell renders across reloads', () => {
    window.localStorage.clear();
    const browserPersistence = createBrowserLocalePersistence();
    browserPersistence.setPreferredLocale('vi');
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('vi');

    const firstBoot = resolveInitialLocale({
      persistence: createBrowserLocalePersistence(),
      supportedLocales: ['en', 'vi'],
      navigatorLanguages: ['en-US'],
    });
    expect(firstBoot).toBe('vi');

    const userOverride = resolveInitialLocale({
      userPreferredLocale: 'en',
      persistence: createBrowserLocalePersistence(),
      supportedLocales: ['en', 'vi'],
    });
    expect(userOverride).toBe('en');
  });

  it('switches locale in LanguageSwitcher without full page reload and persists choice', async () => {
    const persistence = createMemoryLocalePersistence('en');
    const { instance } = createI18nInstance({
      resources: {
        en: englishResources,
        vi: {
          common: {
            language: {
              label: 'Ngôn ngữ',
              selectAriaLabel: 'Chọn ngôn ngữ hiển thị',
              names: { en: 'English', vi: 'Tiếng Việt' },
            },
            actions: { backHome: 'Quay lại Đấu trường' },
          },
          shell: {
            home: {
              title: 'Đấu trường Cờ bàn',
              launchGame: 'Mở {{gameId}}',
            },
          },
        },
      },
      supportedLocales: ['en', 'vi'],
      persistence,
    });

    const beforeHref = window.location.href;
    function TestHarness() {
      const [applied, setApplied] = useState('en');
      return createElement(
        I18nextProvider,
        { i18n: instance },
        createElement(LanguageSwitcher, {
          options: [
            { code: 'en', label: 'English' },
            { code: 'vi', label: 'Tiếng Việt' },
          ],
          persistence,
          onLocaleChange: setApplied,
        }),
        createElement('output', { 'data-testid': 'applied-locale' }, applied),
        createElement(SampleShellView),
      );
    }

    render(createElement(TestHarness));
    expect(screen.getByRole('heading', { name: 'Game Board Arena' })).toBeInTheDocument();
    expect(screen.getByText('Open tic-tac-toe')).toBeInTheDocument();

    const select = screen.getByRole('combobox', { name: 'Select display language' });
    // Simulate user changing select value via DOM change event.
    const { fireEvent } = await import('@testing-library/react');
    fireEvent.change(select, { target: { value: 'vi' } });

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Đấu trường Cờ bàn' })).toBeInTheDocument();
    });

    expect(screen.getByText('Mở tic-tac-toe')).toBeInTheDocument();
    expect(screen.getByText('Quay lại Đấu trường')).toBeInTheDocument();
    expect(screen.getByTestId('applied-locale')).toHaveTextContent('vi');
    expect(persistence.getPreferredLocale()).toBe('vi');
    expect(document.documentElement.lang).toBe('vi');
    expect(window.location.href).toBe(beforeHref);
  });
});
