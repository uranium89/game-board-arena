import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';

export function GamePage() {
  const { gameId = '' } = useParams<{ gameId: string }>();
  const { t } = useTranslation('shell');

  return (
    <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-sm">
      <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
        {t('game.title', { gameId })}
      </h1>
      <p className="mt-2 text-base text-[var(--text-muted)]">{t('game.description', { gameId })}</p>
      <div className="mt-6">
        <Link
          to="/"
          className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] no-underline hover:border-[var(--accent)]"
        >
          {t('game.backToArena')}
        </Link>
      </div>
    </section>
  );
}
