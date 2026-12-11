import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { GameCatalog } from '../components/catalog/GameCatalog.js';
import { listCatalogGames } from '../games/catalog.js';

/**
 * Arena landing page.
 *
 * Cards are generated from the game registry, so registering a new module is
 * enough to make it appear here.
 */
export function HomePage() {
  const { t } = useTranslation('shell');
  const games = listCatalogGames();
  const playerCount = games.length === 0 ? 0 : Math.max(...games.map((game) => game.maxPlayers));

  return (
    <section aria-labelledby="arena-title" className="space-y-8">
      <div className="crt-band card relative overflow-hidden p-6 sm:p-10">
        <div className="relative z-10 grid gap-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <div className="min-w-0">
            <h1
              id="arena-title"
              className="font-display rgb-split text-[clamp(2.75rem,9vw,5.5rem)] text-[var(--color-ink)]"
            >
              {t('catalog.title')}
            </h1>
            <p className="mt-3 max-w-xl text-base text-[var(--color-ink-2)]">
              {t('catalog.subtitle')}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link to="/games/tic-tac-toe/local" className="btn btn-primary">
                {t('catalog.heroPlay')}
              </Link>
              <Link to="/games/tic-tac-toe/ai" className="btn btn-secondary">
                {t('catalog.heroAi')}
              </Link>
            </div>
          </div>

          <dl className="flex items-end gap-6 sm:flex-col sm:items-end sm:gap-3">
            <div className="text-right">
              <dt className="meta-label">{t('catalog.gamesLabel')}</dt>
              <dd className="font-figures text-4xl text-[var(--color-accent-2)]">{games.length}</dd>
            </div>
            <div className="text-right">
              <dt className="meta-label">{t('catalog.playersLabel')}</dt>
              <dd className="font-figures text-4xl text-[var(--color-accent)]">{playerCount}</dd>
            </div>
          </dl>
        </div>
      </div>

      <GameCatalog games={games} />
    </section>
  );
}
