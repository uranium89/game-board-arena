import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

export function HomePage() {
  const { t } = useTranslation('shell');

  return (
    <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-sm">
      <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
        {t('home.title')}
      </h1>
      <p className="mt-2 text-base text-[var(--text-muted)]">{t('home.subtitle')}</p>
      <div className="mt-6">
        <Link
          to="/games/tic-tac-toe"
          className="inline-flex items-center rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-contrast)] no-underline hover:bg-[var(--accent-hover)]"
        >
          {t('home.launchGame', { gameId: 'tic-tac-toe' })}
        </Link>
      </div>
    </section>
  );
}
