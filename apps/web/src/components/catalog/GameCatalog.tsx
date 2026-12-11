import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { CatalogGame } from '../../games/catalog.js';

export interface GameCatalogProps {
  games: readonly CatalogGame[];
}

function initials(name: string): string {
  return name
    .split(/[\s-]+/)
    .map((word) => word.charAt(0))
    .filter((letter) => letter.length > 0)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

interface GameCardProps {
  game: CatalogGame;
  index: number;
}

function GameCard({ game, index }: GameCardProps) {
  const { t } = useTranslation('shell');
  const titleId = `${game.id}-title`;
  const playHref = `/games/${game.id}/local`;
  const playerCount =
    game.minPlayers === game.maxPlayers
      ? t('catalog.players', { count: game.maxPlayers })
      : t('catalog.playerRange', { min: game.minPlayers, max: game.maxPlayers });

  return (
    <article aria-labelledby={titleId} className="card flex flex-col gap-4 p-5">
      <div className="flex min-w-0 items-start gap-4">
        <div aria-hidden="true" className="thumb" data-tone={index % 2 === 0 ? 'one' : 'two'}>
          {initials(game.name)}
        </div>
        <div className="min-w-0">
          <h2 id={titleId} className="font-display text-lg">
            <Link
              to={playHref}
              className="text-[var(--color-ink)] no-underline hover:text-[var(--color-accent-2)]"
            >
              {game.name}
            </Link>
          </h2>
          <p className="mt-1 text-sm text-[var(--color-ink-2)]">{game.description}</p>
          <p className="meta-label mt-2">{playerCount}</p>
        </div>
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-2">
        <Link to={playHref} className="btn btn-primary">
          {t('catalog.playLocal')}
        </Link>
        <Link to={`/games/${game.id}/ai`} className="btn btn-secondary">
          {t('catalog.playAi')}
        </Link>
        <button type="button" disabled className="btn btn-secondary">
          {t('catalog.playOnlineComingSoon')}
        </button>
      </div>
    </article>
  );
}

/**
 * Responsive Arena catalog generated from registered games.
 *
 * Cards stack at 360px and use auto-fit columns that fill the available width
 * without leaving an orphan card. Every interactive control is a native link or button so cards
 * are fully keyboard accessible.
 */
export function GameCatalog({ games }: GameCatalogProps) {
  const { t } = useTranslation('shell');

  if (games.length === 0) {
    return <p className="empty-state">{t('catalog.empty')}</p>;
  }

  return (
    <div className="catalog-grid">
      {games.map((game, index) => (
        <GameCard key={game.id} game={game} index={index} />
      ))}
    </div>
  );
}
