import type { AnyGameModule } from '@game-board-arena/game-engine';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { ResultDialog } from '../components/match/ResultDialog.js';
import { RulesDialog } from '../components/rules/RulesDialog.js';
import { getCatalogGameModule, toCatalogGame, type CatalogGame } from '../games/catalog.js';
import { useOnlineSession, type OnlineSession } from '../games/online/useOnlineSession.js';
import { getGameRenderer, type GameRenderer } from '../games/renderers/index.js';
import { NotFoundPage } from './NotFoundPage.js';

export interface OnlineMatchViewProps {
  readonly game: CatalogGame;
  readonly module: AnyGameModule;
  readonly renderer: GameRenderer;
  readonly session: OnlineSession;
}

function ConnectionAlert({ session }: { readonly session: OnlineSession }) {
  const { t } = useTranslation('games');
  if (session.status === 'open') {
    return null;
  }
  return (
    <div role="alert" className="card flex flex-wrap items-center gap-3 p-4">
      <p className="text-sm font-bold text-[var(--color-ink)]">
        {session.status === 'connecting' ? t('online.connecting') : t('online.connectionLost')}
      </p>
      {session.status === 'closed' && (
        <button type="button" className="btn btn-secondary" onClick={session.retry}>
          {t('online.retry')}
        </button>
      )}
    </div>
  );
}

/** Presentational online match, exported for focused rendering and interaction tests. */
export function OnlineMatchView({ game, module, renderer, session }: OnlineMatchViewProps) {
  const { t } = useTranslation('games');
  const [rulesOpen, setRulesOpen] = useState(false);
  const rematchRef = useRef<HTMLButtonElement | null>(null);
  const match = session.match;
  const room = session.room;
  const identity = session.identity;
  const mySeat =
    match?.seats.find((seat) => seat.playerId === identity?.playerId)?.seat ?? session.seat;
  const currentPlayer = match && match.result === null ? match.currentPlayer : null;
  const myTurn = currentPlayer !== null && mySeat !== null && currentPlayer === mySeat;
  const opponent = match?.seats.find((seat) => seat.playerId !== identity?.playerId) ?? null;
  const opponentConnected =
    room?.players.find((player) => player.playerId === opponent?.playerId)?.connected ?? true;
  const result = match?.result ?? null;
  const resultText =
    result === null
      ? ''
      : result.kind === 'draw'
        ? t('draw')
        : t('winner', {
            player:
              match?.seats.find((seat) => seat.seat === result.winner)?.displayName ??
              t('players.two'),
          });
  const rejectionText = session.rejection ? t(`online.rejections.${session.rejection}`) : '';
  const announcement =
    session.pendingPly !== null
      ? t('online.pendingMove')
      : myTurn
        ? t('online.yourTurn')
        : opponent
          ? t('online.opponentTurn', { player: opponent.displayName })
          : '';
  const urgentAnnouncement = rejectionText || resultText;
  const Renderer = renderer.Component;
  const disabled = !match || result !== null || !myTurn || session.pendingPly !== null;

  useEffect(() => {
    if (result !== null) {
      rematchRef.current?.focus();
    }
  }, [result]);

  return (
    <section aria-labelledby="online-match-title" className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 id="online-match-title" className="font-display text-3xl text-[var(--color-ink)]">
            {module.name}
          </h1>
          <p className="meta-label mt-1">
            {t('online.matchLabel')}
            {match ? ` · ${t('online.roomTitle', { code: match.code })}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {match && result === null && (
            <p role="status" className="text-sm font-bold text-[var(--color-ink-2)]">
              {myTurn
                ? t('online.yourTurn')
                : t('online.opponentTurn', { player: opponent?.displayName ?? '' })}
            </p>
          )}
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setRulesOpen(true)}
            className="btn btn-secondary"
          >
            {t('rules.button')}
          </button>
        </div>
      </header>

      <ConnectionAlert session={session} />

      {session.error && (
        <p role="alert" className="text-sm font-bold text-[var(--danger)]">
          {session.error}
        </p>
      )}
      {rejectionText && (
        <p role="alert" className="text-sm font-bold text-[var(--danger)]">
          {rejectionText}
        </p>
      )}
      {!opponentConnected && opponent && (
        <p role="status" className="text-sm font-bold text-[var(--color-ink-2)]">
          {t('online.opponentDisconnected', { player: opponent.displayName })}
        </p>
      )}

      {!match ? (
        <div className="card space-y-4 p-5">
          <p className="text-base text-[var(--color-ink-2)]">{t('online.waitingForMatch')}</p>
          {room && (
            <p className="font-mono text-2xl tracking-[0.3em] text-[var(--color-accent-2)]">
              {room.code}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Link to={`/games/${game.id}/online`} className="btn btn-secondary">
              {t('online.backToLobby')}
            </Link>
            <button type="button" className="btn btn-secondary" onClick={session.leaveRoom}>
              {t('online.leaveMatch')}
            </button>
          </div>
        </div>
      ) : (
        <>
          {room && room.players.length > 0 && (
            <ul aria-label={t('online.playersLabel')} className="flex flex-wrap gap-2">
              {room.players.map((player) => (
                <li
                  key={player.playerId}
                  className="rounded border border-[var(--color-rule)] bg-[var(--color-paper-3)] px-3 py-1 text-sm"
                >
                  <span className="font-bold text-[var(--color-ink)]">{player.displayName}</span>
                  <span className="meta-label ml-2">
                    {player.connected ? t('online.online') : t('online.offline')}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <Renderer
            state={match.state}
            result={result}
            lastMove={session.lastMove}
            disabled={disabled}
            onMove={session.move}
            announcement={announcement}
            urgentAnnouncement={urgentAnnouncement}
          />

          <div className="flex flex-wrap gap-3">
            <Link to={`/games/${game.id}/online`} className="btn btn-secondary">
              {t('online.backToLobby')}
            </Link>
            <button type="button" className="btn btn-secondary" onClick={session.leaveRoom}>
              {t('online.leaveMatch')}
            </button>
          </div>
        </>
      )}

      {result !== null && (
        <ResultDialog
          resultText={resultText}
          onRematch={session.rematch}
          rematchRef={rematchRef}
          rematchLabel={t('online.rematch')}
        />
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

/** Online match route (`/games/:gameId/online/:code`). */
export function OnlineMatchPage() {
  const { gameId = '', code = '' } = useParams<{ gameId: string; code: string }>();
  const module = getCatalogGameModule(gameId);
  const renderer = module ? getGameRenderer(module.id) : null;
  const session = useOnlineSession({ gameId, initialCode: code.toUpperCase() });

  if (!module || !renderer) {
    return <NotFoundPage />;
  }

  return (
    <OnlineMatchView
      game={toCatalogGame(module)}
      module={module}
      renderer={renderer}
      session={session}
    />
  );
}
