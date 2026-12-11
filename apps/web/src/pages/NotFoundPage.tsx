import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

export function NotFoundPage() {
  const { t } = useTranslation('shell');

  return (
    <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-sm">
      <p className="text-sm font-semibold text-[var(--accent)]">{t('notFound.code')}</p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
        {t('notFound.title')}
      </h1>
      <p className="mt-2 text-base text-[var(--text-muted)]">{t('notFound.description')}</p>
      <div className="mt-6">
        <Link
          to="/"
          className="inline-flex items-center rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-contrast)] no-underline hover:bg-[var(--accent-hover)]"
        >
          {t('notFound.backToArena')}
        </Link>
      </div>
    </section>
  );
}
