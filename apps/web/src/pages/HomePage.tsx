import { useTranslation } from 'react-i18next';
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

  return (
    <section aria-labelledby="arena-title">
      <div className="mb-6">
        <h1
          id="arena-title"
          className="text-2xl font-bold tracking-tight text-[var(--text-primary)]"
        >
          {t('catalog.title')}
        </h1>
        <p className="mt-2 max-w-2xl text-base text-[var(--text-muted)]">{t('catalog.subtitle')}</p>
      </div>

      <GameCatalog games={games} />
    </section>
  );
}
