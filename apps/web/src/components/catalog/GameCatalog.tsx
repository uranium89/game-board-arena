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
}

function GameCard({ game }: GameCardProps) {
  const { t } = useTranslation('shell');
  const titleId = `${game.id}-title`;
  const playHref = `/games/${game.id}/local`;
  const playerCount =
    game.minPlayers === game.maxPlayers
      ? t('catalog.players', { count: game.maxPlayers })
      : t('catalog.playerRange', { min: game.minPlayers, max: game.maxPlayers });

  return (
    <article
      aria-labelledby={titleId}
      className="flex flex-col gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-sm"
    >
      <div className="flex items-start gap-4">
        <div
          aria-hidden="true"
          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-elevated)] text-xl font-black tracking-tight text-[var(--accent)] ring-1 ring-[var(--border-subtle)]"
        >
          {initials(game.name)}
        </div>
        <div className="min-w-0">
          <h2 id={titleId} className="text-lg font-bold tracking-tight">
            <Link
              to={playHref}
              className="text-[var(--text-primary)] no-underline hover:text-[var(--accent)]"
            >
              {game.name}
            </Link>
          </h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">{game.description}</p>
          <p className="mt-2 text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">
            {playerCount}
          </p>
        </div>
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-2">
        <Link
          to={playHref}
          className="inline-flex items-center rounded-lg bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-[var(--accent-contrast)] no-underline hover:bg-[var(--accent-hover)]"
        >
          {t('catalog.playLocal')}
        </Link>
        <Link
          to={`/games/${game.id}/ai`}
          className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm font-semibold text-[var(--text-primary)] no-underline hover:border-[var(--accent)]"
        >
          {t('catalog.playAi')}
        </Link>
        <button
          type="button"
          disabled
          className="inline-flex cursor-not-allowed items-center rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-sm font-semibold text-[var(--text-muted)] opacity-70"
        >
          {t('catalog.playOnlineComingSoon')}
        </button>
      </div>
    </article>
  );
}

/**
 * Responsive Arena catalog generated from registered games.
 *
 * Cards stack at 360px, form two columns on small screens, and three columns on
 * large screens. Every interactive control is a native link or button so cards
 * are fully keyboard accessible.
 */
export function GameCatalog({ games }: GameCatalogProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {games.map((game) => (
        <GameCard key={game.id} game={game} />
      ))}
    </div>
  );
}
