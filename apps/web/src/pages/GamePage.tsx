import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';

export function GamePage() {
  const { gameId = '' } = useParams<{ gameId: string }>();
  const { t } = useTranslation('shell');

  return (
    <section className="card p-6 sm:p-8">
      <h1 className="font-display text-3xl text-[var(--color-ink)]">
        {t('game.title', { gameId })}
      </h1>
      <p className="mt-2 max-w-2xl text-base text-[var(--color-ink-2)]">
        {t('game.description', { gameId })}
      </p>
      <div className="mt-6">
        <Link to="/" className="btn btn-primary">
          {t('game.backToArena')}
        </Link>
      </div>
    </section>
  );
}
