import type { RoomVisibility } from '@game-board-arena/protocol';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getCatalogGameModule, toCatalogGame, type CatalogGame } from '../games/catalog.js';
import { useOnlineSession, type OnlineSession } from '../games/online/useOnlineSession.js';
import { NotFoundPage } from './NotFoundPage.js';

type ClockChoice = 'none' | 'per-move' | 'total';

function clockConfig(choice: ClockChoice) {
  if (choice === 'per-move') {
    return { timeControl: { mode: 'per-move' as const, seconds: 30 } };
  }
  if (choice === 'total') {
    return { timeControl: { mode: 'total' as const, seconds: 300 } };
  }
  return {};
}

interface LobbyHeaderProps {
  readonly game: CatalogGame;
}

function LobbyHeader({ game }: LobbyHeaderProps) {
  const { t } = useTranslation('games');
  return (
    <header className="space-y-2">
      <h1 className="font-display text-3xl text-[var(--color-ink)] sm:text-4xl">
        {t('online.title', { game: game.name })}
      </h1>
      <p className="meta-label">{t('online.lobbyLabel')}</p>
      <p className="max-w-2xl text-base text-[var(--color-ink-2)]">{t('online.subtitle')}</p>
    </header>
  );
}

interface ConnectionBannerProps {
  readonly session: OnlineSession;
}

function ConnectionBanner({ session }: ConnectionBannerProps) {
  const { t } = useTranslation('games');
  if (session.status === 'open') {
    return (
      <p role="status" className="text-sm font-bold text-[var(--color-ink-2)]">
        {session.identity
          ? t('online.connectedAs', { player: session.identity.displayName })
          : t('online.connected')}
      </p>
    );
  }

  return (
    <div role="alert" className="card flex flex-wrap items-center gap-3 p-4">
      <p className="text-sm font-bold text-[var(--color-ink)]">
        {session.status === 'connecting' ? t('online.connecting') : t('online.disconnected')}
      </p>
      {session.status === 'closed' && (
        <button type="button" className="btn btn-secondary" onClick={session.retry}>
          {t('online.retry')}
        </button>
      )}
    </div>
  );
}

interface CreateRoomFormProps {
  readonly session: OnlineSession;
}

function CreateRoomForm({ session }: CreateRoomFormProps) {
  const { t } = useTranslation('games');
  const [visibility, setVisibility] = useState<RoomVisibility>('public');
  const [clock, setClock] = useState<ClockChoice>('none');

  return (
    <form
      className="card space-y-4 p-5"
      onSubmit={(event) => {
        event.preventDefault();
        session.createRoom(visibility, clockConfig(clock));
      }}
    >
      <h2 className="font-display text-xl text-[var(--color-ink)]">{t('online.createTitle')}</h2>

      <fieldset>
        <legend className="text-sm font-bold text-[var(--color-ink)]">
          {t('online.visibility')}
        </legend>
        <div className="mt-2 flex flex-wrap gap-4">
          {(['public', 'private'] as const).map((value) => (
            <label key={value} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="visibility"
                value={value}
                checked={visibility === value}
                onChange={() => setVisibility(value)}
              />
              {t(value === 'public' ? 'online.public' : 'online.private')}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="block text-sm font-bold text-[var(--color-ink)]">
        {t('online.timeControl')}
        <select
          value={clock}
          onChange={(event) => setClock(event.target.value as ClockChoice)}
          className="mt-1 block w-full rounded border border-[var(--color-rule)] bg-[var(--color-paper-3)] p-2 text-[var(--color-ink)]"
        >
          <option value="none">{t('online.noClock')}</option>
          <option value="per-move">{t('online.perMove', { seconds: 30 })}</option>
          <option value="total">{t('online.total', { seconds: 300 })}</option>
        </select>
      </label>

      <button type="submit" className="btn btn-primary" disabled={session.status !== 'open'}>
        {t('online.create')}
      </button>
    </form>
  );
}

interface JoinRoomFormProps {
  readonly session: OnlineSession;
}

function JoinRoomForm({ session }: JoinRoomFormProps) {
  const { t } = useTranslation('games');
  const [code, setCode] = useState('');

  return (
    <form
      className="card space-y-3 p-5"
      onSubmit={(event) => {
        event.preventDefault();
        const normalized = code.trim().toUpperCase();
        if (normalized.length === 6) {
          session.joinRoom(normalized);
        }
      }}
    >
      <h2 className="font-display text-xl text-[var(--color-ink)]">{t('online.joinTitle')}</h2>
      <label className="block text-sm font-bold text-[var(--color-ink)]">
        {t('online.codeLabel')}
        <input
          value={code}
          onChange={(event) => setCode(event.target.value.toUpperCase())}
          placeholder={t('online.codePlaceholder')}
          maxLength={6}
          autoComplete="off"
          className="mt-1 block w-full rounded border border-[var(--color-rule)] bg-[var(--color-paper-3)] p-2 font-mono text-lg tracking-[0.3em] text-[var(--color-ink)]"
        />
      </label>
      <button
        type="submit"
        className="btn btn-secondary"
        disabled={session.status !== 'open' || code.trim().length !== 6}
      >
        {t('online.join')}
      </button>
    </form>
  );
}

interface QuickMatchPanelProps {
  readonly game: CatalogGame;
  readonly session: OnlineSession;
}

function QuickMatchPanel({ game, session }: QuickMatchPanelProps) {
  const { t } = useTranslation('games');

  if (session.queue) {
    return (
      <section aria-labelledby="quick-match-title" className="card space-y-3 p-5">
        <h2 id="quick-match-title" className="font-display text-xl text-[var(--color-ink)]">
          {t('online.quickMatch')}
        </h2>
        <p role="status" className="text-sm font-bold text-[var(--color-ink-2)]">
          {t('online.queuePosition', { position: session.queue.position })}
        </p>
        <button type="button" className="btn btn-secondary" onClick={session.cancelQueue}>
          {t('online.cancelQueue')}
        </button>
      </section>
    );
  }

  if (session.queueFallback) {
    return (
      <section aria-labelledby="quick-match-title" className="card space-y-3 p-5">
        <h2 id="quick-match-title" className="font-display text-xl text-[var(--color-ink)]">
          {t('online.quickMatch')}
        </h2>
        <p role="status" className="text-sm text-[var(--color-ink-2)]">
          {t('online.queueFallback')}
        </p>
        <div className="flex flex-wrap gap-3">
          <Link to={`/games/${game.id}/ai`} className="btn btn-primary">
            {t('online.playAi')}
          </Link>
          <button type="button" className="btn btn-secondary" onClick={session.quickMatch}>
            {t('online.quickMatch')}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="quick-match-title"
      className="card flex flex-wrap items-center justify-between gap-3 p-5"
    >
      <div>
        <h2 id="quick-match-title" className="font-display text-xl text-[var(--color-ink)]">
          {t('online.quickMatch')}
        </h2>
        <p className="text-sm text-[var(--color-ink-2)]">{t('online.queueHint')}</p>
      </div>
      <button
        type="button"
        className="btn btn-primary"
        disabled={session.status !== 'open'}
        onClick={session.quickMatch}
      >
        {t('online.quickMatch')}
      </button>
    </section>
  );
}

interface PublicRoomsProps {
  readonly session: OnlineSession;
}

function PublicRooms({ session }: PublicRoomsProps) {
  const { t } = useTranslation('games');

  return (
    <section aria-labelledby="public-rooms-title" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="public-rooms-title" className="font-display text-xl text-[var(--color-ink)]">
          {t('online.roomsTitle')}
        </h2>
        <button type="button" className="btn btn-secondary" onClick={session.listRooms}>
          {t('online.refresh')}
        </button>
      </div>

      {!session.roomsLoaded && session.status === 'open' && (
        <p role="status" className="meta-label">
          {t('online.roomsLoading')}
        </p>
      )}
      {session.roomsLoaded && session.rooms.length === 0 && (
        <p className="empty-state">{t('online.roomsEmpty')}</p>
      )}
      {session.rooms.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {session.rooms.map((room) => (
            <li
              key={room.code}
              className="card flex flex-wrap items-center justify-between gap-3 p-4"
            >
              <div className="min-w-0">
                <p className="font-mono text-lg tracking-[0.2em] text-[var(--color-ink)]">
                  {room.code}
                </p>
                <p className="meta-label">
                  {t('online.roomPlayers', { count: room.players.length })} ·{' '}
                  {room.players[0]?.displayName ?? t('online.host')}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => session.joinRoom(room.code)}
              >
                {t('online.join')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

interface RoomPanelProps {
  readonly game: CatalogGame;
  readonly session: OnlineSession;
}

function RoomPanel({ game, session }: RoomPanelProps) {
  const { t } = useTranslation('games');
  const [copied, setCopied] = useState(false);
  const room = session.room;
  if (!room) {
    return null;
  }

  const identity = session.identity;
  const me = room.players.find((player) => player.playerId === identity?.playerId);
  const isHost = room.hostId === identity?.playerId;
  const inviteUrl =
    typeof window === 'undefined'
      ? ''
      : `${window.location.origin}/games/${game.id}/online/${room.code}`;

  const copyInvite = () => {
    if (!navigator.clipboard) {
      return;
    }
    void navigator.clipboard
      .writeText(inviteUrl)
      .then(() => setCopied(true))
      .catch(() => setCopied(false));
  };

  return (
    <section aria-labelledby="room-title" className="space-y-5">
      <div className="card space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="room-title" className="font-display text-2xl text-[var(--color-ink)]">
              {t('online.roomTitle', { code: room.code })}
            </h2>
            <p className="meta-label">
              {room.visibility === 'public' ? t('online.public') : t('online.private')} ·{' '}
              {room.status === 'playing'
                ? t('online.matchStarted')
                : room.status === 'ready'
                  ? t('online.ready')
                  : t('online.waiting')}
            </p>
          </div>
          <span className="font-mono text-2xl tracking-[0.3em] text-[var(--color-accent-2)]">
            {room.code}
          </span>
        </div>

        <ul className="grid gap-2 sm:grid-cols-2">
          {room.players.map((player) => (
            <li
              key={player.playerId}
              className="rounded-[var(--radius-card)] border border-[var(--color-rule)] bg-[var(--color-paper-3)] p-3"
            >
              <p className="font-bold text-[var(--color-ink)]">
                {player.displayName}
                {player.playerId === identity?.playerId ? ` · ${t('online.you')}` : ''}
              </p>
              <p className="meta-label">
                {t('online.playerSeat', { seat: player.seat + 1 })} ·{' '}
                {player.ready ? t('online.ready') : t('online.notReady')} ·{' '}
                {player.connected ? t('online.online') : t('online.offline')}
              </p>
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 text-sm font-bold text-[var(--color-ink)]">
            {t('online.inviteLabel')}
            <input
              readOnly
              value={inviteUrl}
              className="mt-1 block w-full rounded border border-[var(--color-rule)] bg-[var(--color-paper-3)] p-2 text-sm text-[var(--color-ink-2)]"
            />
          </label>
          <button type="button" className="btn btn-secondary" onClick={copyInvite}>
            {copied ? t('online.copied') : t('online.copy')}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {me && room.status !== 'playing' && room.status !== 'finished' && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => session.setReady(!me.ready)}
            >
              {me.ready ? t('online.unreadyToggle') : t('online.readyToggle')}
            </button>
          )}
          {isHost && room.status === 'ready' && (
            <button type="button" className="btn btn-primary" onClick={session.startMatch}>
              {t('online.start')}
            </button>
          )}
          {room.status === 'playing' && (
            <Link to={`/games/${game.id}/online/${room.code}`} className="btn btn-primary">
              {t('online.openMatch')}
            </Link>
          )}
          <button type="button" className="btn btn-secondary" onClick={session.leaveRoom}>
            {t('online.leave')}
          </button>
        </div>
        {!isHost && room.status !== 'playing' && (
          <p className="text-sm text-[var(--color-ink-2)]">{t('online.waitingHost')}</p>
        )}
      </div>
    </section>
  );
}

export interface OnlineLobbyViewProps {
  readonly game: CatalogGame;
  readonly session: OnlineSession;
}

/** Presentational lobby, exported for focused state and interaction tests. */
export function OnlineLobbyView({ game, session }: OnlineLobbyViewProps) {
  const { t } = useTranslation('games');
  const navigate = useNavigate();

  useEffect(() => {
    if (session.matchedCode) {
      navigate(`/games/${game.id}/online/${session.matchedCode}`);
    }
  }, [game.id, navigate, session.matchedCode]);

  return (
    <section aria-labelledby="online-lobby-title" className="space-y-6">
      <div id="online-lobby-title">
        <LobbyHeader game={game} />
      </div>
      <ConnectionBanner session={session} />

      {session.error && (
        <div role="alert" className="card p-4">
          <p className="text-sm font-bold text-[var(--danger)]">{session.error}</p>
        </div>
      )}

      {session.room ? (
        <RoomPanel game={game} session={session} />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <CreateRoomForm session={session} />
            <JoinRoomForm session={session} />
          </div>
          <QuickMatchPanel game={game} session={session} />
          <PublicRooms session={session} />
        </>
      )}

      <Link to={`/games/${game.id}`} className="btn btn-secondary">
        {t('backToArena')}
      </Link>
    </section>
  );
}

/** Online lobby route (`/games/:gameId/online`). */
export function OnlineLobbyPage() {
  const { gameId = '' } = useParams<{ gameId: string }>();
  const module = getCatalogGameModule(gameId);
  const session = useOnlineSession({ gameId });

  if (!module) {
    return <NotFoundPage />;
  }

  return <OnlineLobbyView game={toCatalogGame(module)} session={session} />;
}
