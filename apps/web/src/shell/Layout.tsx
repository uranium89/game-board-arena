import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router-dom';
import { LanguageSwitcher } from '../i18n/index.js';

export function Layout() {
  const { t } = useTranslation('shell');
  const currentYear = new Date().getFullYear();

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a href="#main-content" className="skip-link">
        {t('skipToContent')}
      </a>

      <header className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div className="flex flex-col">
            <Link
              to="/"
              className="text-lg font-bold tracking-tight text-[var(--text-primary)] no-underline hover:text-[var(--accent)]"
            >
              {t('header.brand')}
            </Link>
            <span className="text-xs text-[var(--text-muted)]">{t('header.tagline')}</span>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <nav aria-label={t('nav.ariaLabel')} className="flex items-center gap-4 text-sm">
              <Link
                to="/"
                className="font-medium text-[var(--text-primary)] hover:text-[var(--accent)]"
              >
                {t('nav.home')}
              </Link>
              <Link
                to="/games/tic-tac-toe/local"
                className="font-medium text-[var(--text-primary)] hover:text-[var(--accent)]"
              >
                {t('nav.sampleGame')}
              </Link>
            </nav>

            <LanguageSwitcher className="flex items-center gap-2 text-sm text-[var(--text-muted)]" />
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <Outlet />
      </main>

      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-[var(--text-muted)]">
          <span>{t('footer.copyright', { year: currentYear })}</span>
          <span>{t('footer.tagline')}</span>
        </div>
      </footer>
    </div>
  );
}
