import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router-dom';
import { LanguageSwitcher } from '../i18n/index.js';

export function Layout() {
  const { t } = useTranslation('shell');
  const currentYear = new Date().getFullYear();

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-paper)] text-[var(--color-ink)]">
      <a href="#main-content" className="skip-link">
        {t('skipToContent')}
      </a>

      <header className="crt-band border-b-[var(--rule-bar)] border-[var(--color-rule)] bg-[var(--color-paper-2)]">
        <div className="relative z-10 mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div className="flex min-w-0 flex-col">
            <Link
              to="/"
              className="font-display rgb-split text-xl text-[var(--color-ink)] no-underline hover:text-[var(--color-accent-2)] sm:text-2xl"
            >
              {t('header.brand')}
            </Link>
            <span className="meta-label">{t('header.tagline')}</span>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <nav aria-label={t('nav.ariaLabel')} className="flex items-center gap-4 text-sm">
              <Link to="/" className="nav-link">
                {t('nav.home')}
              </Link>
              <Link to="/games/tic-tac-toe/local" className="nav-link">
                {t('nav.sampleGame')}
              </Link>
            </nav>

            <LanguageSwitcher className="flex items-center gap-2 text-sm text-[var(--color-muted)]" />
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <Outlet />
      </main>

      <footer className="border-t-[var(--rule-bar)] border-[var(--color-rule)] bg-[var(--color-paper-2)]">
        <div className="mx-auto max-w-6xl px-4 py-8">
          <p className="font-display text-2xl text-[var(--color-ink)]">{t('header.brand')}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[var(--color-ink-2)]">
            <span>{t('footer.copyright', { year: currentYear })}</span>
            <span>{t('footer.tagline')}</span>
            <Link to="/" className="nav-link text-sm">
              {t('nav.home')}
            </Link>
            <Link to="/games/tic-tac-toe/local" className="nav-link text-sm">
              {t('nav.sampleGame')}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
