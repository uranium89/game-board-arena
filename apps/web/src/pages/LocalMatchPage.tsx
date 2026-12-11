import type { AnyGameModule, PlayerIndex } from '@game-board-arena/game-engine';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { RulesDialog } from '../components/rules/RulesDialog.js';
import { getCatalogGameModule } from '../games/catalog.js';
import { lastLocalMove } from '../games/localMatch.js';
import { getGameRenderer, type GameRendererProps } from '../games/renderers/index.js';
import { useLocalMatch } from '../games/useLocalMatch.js';
import { NotFoundPage } from './NotFoundPage.js';

interface ResultDialogProps {
  readonly resultText: string;
  readonly onRematch: () => void;
  readonly rematchRef: RefObject<HTMLButtonElement | null>;
}

function ResultDialog({ resultText, onRematch, rematchRef }: ResultDialogProps) {
  const { t } = useTranslation('games');

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="match-result-title"
        className="w-full max-w-sm rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xl"
      >
        <h2
          id="match-result-title"
          className="text-xl font-bold tracking-tight text-[var(--text-primary)]"
        >
          {t('resultTitle')}
        </h2>
        <p className="mt-2 text-base text-[var(--text-muted)]">{resultText}</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            ref={rematchRef}
            type="button"
            onClick={onRematch}
            className="inline-flex items-center rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
          >
            {t('rematch')}
          </button>
          <Link
            to="/"
            className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] no-underline hover:border-[var(--accent)]"
          >
            {t('backToArena')}
          </Link>
        </div>
      </div>
    </div>
  );
}

interface LocalMatchProps {
  readonly module: AnyGameModule;
  readonly renderer: NonNullable<ReturnType<typeof getGameRenderer>>;
}

function LocalMatch({ module, renderer }: LocalMatchProps) {
  const { t } = useTranslation('games');
  const { match, move, rematch } = useLocalMatch(module);
  const [announcement, setAnnouncement] = useState('');
  const [urgentAnnouncement, setUrgentAnnouncement] = useState('');
  const [rulesOpen, setRulesOpen] = useState(false);
  const rematchRef = useRef<HTMLButtonElement | null>(null);
  const result = match.result;

  useEffect(() => {
    if (result !== null) {
      rematchRef.current?.focus();
    }
  }, [result]);

  const playerLabel = (player: PlayerIndex): string =>
    player === 0 ? t('players.one') : t('players.two');

  const handleMove = (candidate: unknown) => {
    const mover = module.getCurrentPlayer(match.state);
    const outcome = move(candidate);

    if (!outcome.accepted) {
      setAnnouncement(outcome.reason === 'GAME_OVER' ? t('gameOver') : t('illegalMove'));
      return;
    }

    if (outcome.match.result === null) {
      const nextPlayer = module.getCurrentPlayer(outcome.match.state);
      setAnnouncement(
        t('moveAnnouncement', {
          player: playerLabel(mover),
          next: playerLabel(nextPlayer),
        }),
      );
      setUrgentAnnouncement('');
      return;
    }

    const nextResult = outcome.match.result;
    setAnnouncement('');
    setUrgentAnnouncement(
      nextResult.kind === 'draw'
        ? t('draw')
        : t('winner', { player: playerLabel(nextResult.winner) }),
    );
  };

  const handleRematch = () => {
    rematch();
    setAnnouncement('');
    setUrgentAnnouncement('');
  };

  const currentPlayer = result === null ? module.getCurrentPlayer(match.state) : null;
  const resultText =
    result === null
      ? ''
      : result.kind === 'draw'
        ? t('draw')
        : t('winner', { player: playerLabel(result.winner) });
  const Renderer = renderer.Component;
  const rendererProps: GameRendererProps = {
    state: match.state,
    result,
    lastMove: lastLocalMove(match),
    disabled: result !== null,
    onMove: handleMove,
    announcement,
    urgentAnnouncement,
  };

  return (
    <section aria-labelledby="match-title" className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--text-muted)]">
            {t('localMatch')}
          </p>
          <h1
            id="match-title"
            className="text-2xl font-bold tracking-tight text-[var(--text-primary)]"
          >
            {module.name}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm font-semibold text-[var(--text-muted)]">
            {result === null && currentPlayer !== null
              ? t('turn', { player: playerLabel(currentPlayer) })
              : resultText}
          </p>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setRulesOpen(true)}
            className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
          >
            {t('rules.button')}
          </button>
        </div>
      </header>

      <Renderer {...rendererProps} />

      <div className="flex justify-start">
        <Link
          to="/"
          className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] no-underline hover:border-[var(--accent)]"
        >
          {t('backToArena')}
        </Link>
      </div>

      {result !== null && (
        <ResultDialog resultText={resultText} onRematch={handleRematch} rematchRef={rematchRef} />
      )}

      {rulesOpen && (
        <RulesDialog
          gameName={module.name}
          rules={module.rules}
          onClose={() => setRulesOpen(false)}
        />
      )}
    </section>
  );
}

/**
 * Local hot-seat match route (`/games/:gameId/local`).
 *
 * The page contains no game-specific branches: it resolves the registered
 * module and renderer generically and delegates all rules and board rendering.
 */
export function LocalMatchPage() {
  const { gameId = '' } = useParams<{ gameId: string }>();
  const module = getCatalogGameModule(gameId);
  const renderer = module ? getGameRenderer(module.id) : null;

  if (!module || !renderer) {
    return <NotFoundPage />;
  }

  return <LocalMatch key={module.id} module={module} renderer={renderer} />;
}
