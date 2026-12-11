import {
  AI_DIFFICULTIES,
  DEFAULT_AI_DIFFICULTY,
  type AiDifficulty,
} from '@game-board-arena/game-ai';
import {
  otherPlayer,
  type AnyGameModule,
  type GameResult,
  type PlayerIndex,
} from '@game-board-arena/game-engine';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { ResultDialog } from '../components/match/ResultDialog.js';
import { RulesDialog } from '../components/rules/RulesDialog.js';
import { useBot } from '../games/ai/useBot.js';
import { getCatalogGameModule } from '../games/catalog.js';
import { lastLocalMove } from '../games/localMatch.js';
import { getGameRenderer, type GameRenderer } from '../games/renderers/index.js';
import { useLocalMatch } from '../games/useLocalMatch.js';
import { NotFoundPage } from './NotFoundPage.js';

interface AiSetupProps {
  readonly module: AnyGameModule;
  readonly onStart: (humanSeat: PlayerIndex, difficulty: AiDifficulty) => void;
}

function AiSetup({ module, onStart }: AiSetupProps) {
  const { t } = useTranslation('games');
  const [humanSeat, setHumanSeat] = useState<PlayerIndex>(0);
  const [difficulty, setDifficulty] = useState<AiDifficulty>(DEFAULT_AI_DIFFICULTY);

  return (
    <section aria-labelledby="ai-setup-title" className="mx-auto max-w-2xl space-y-6">
      <header className="space-y-2">
        <h1
          id="ai-setup-title"
          className="font-display text-3xl text-[var(--color-ink)] sm:text-4xl"
        >
          {t('ai.title', { game: module.name })}
        </h1>
        <p className="meta-label">{t('ai.setupLabel')}</p>
        <p className="text-base text-[var(--color-ink-2)]">{t('ai.subtitle')}</p>
      </header>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          onStart(humanSeat, difficulty);
        }}
        className="card space-y-6 p-5"
      >
        <fieldset>
          <legend className="text-base font-bold text-[var(--color-ink)]">{t('ai.side')}</legend>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {([0, 1] as const).map((seat) => (
              <label
                key={seat}
                className="flex cursor-pointer items-start gap-3 rounded-[var(--radius-card)] border-[var(--rule-bar)] border-[var(--color-rule)] bg-[var(--color-paper-3)] p-3 has-[:checked]:border-[var(--color-accent-2)]"
              >
                <input
                  type="radio"
                  name="side"
                  value={seat}
                  checked={humanSeat === seat}
                  onChange={() => setHumanSeat(seat)}
                  className="mt-1"
                />
                <span>
                  <span className="block font-bold text-[var(--color-ink)]">
                    {seat === 0 ? t('ai.sideOne') : t('ai.sideTwo')}
                  </span>
                  <span className="block text-sm text-[var(--color-ink-2)]">
                    {seat === 0 ? t('ai.sideOneHint') : t('ai.sideTwoHint')}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-base font-bold text-[var(--color-ink)]">
            {t('ai.difficulty')}
          </legend>
          <div className="mt-3 grid gap-2">
            {AI_DIFFICULTIES.map((id) => (
              <label
                key={id}
                className="flex cursor-pointer items-start gap-3 rounded-[var(--radius-card)] border-[var(--rule-bar)] border-[var(--color-rule)] bg-[var(--color-paper-3)] p-3 has-[:checked]:border-[var(--color-accent-2)]"
              >
                <input
                  type="radio"
                  name="difficulty"
                  value={id}
                  checked={difficulty === id}
                  onChange={() => setDifficulty(id)}
                  className="mt-1"
                />
                <span>
                  <span className="block font-bold text-[var(--color-ink)]">
                    {t(`ai.difficultyNames.${id}`)}
                  </span>
                  <span className="block text-sm text-[var(--color-ink-2)]">
                    {t(`ai.profileDescriptions.${id}`)}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <button type="submit" className="btn btn-primary">
          {t('ai.start')}
        </button>
      </form>

      <Link to="/" className="btn btn-secondary">
        {t('backToArena')}
      </Link>
    </section>
  );
}

interface AiMatchProps {
  readonly module: AnyGameModule;
  readonly renderer: GameRenderer;
  readonly initialHumanSeat: PlayerIndex;
  readonly difficulty: AiDifficulty;
}

function AiMatch({ module, renderer, initialHumanSeat, difficulty }: AiMatchProps) {
  const { t } = useTranslation('games');
  const { match, move, rematch } = useLocalMatch(module);
  const { requestMove } = useBot();
  const [humanSeat, setHumanSeat] = useState<PlayerIndex>(initialHumanSeat);
  const [announcement, setAnnouncement] = useState('');
  const [urgentAnnouncement, setUrgentAnnouncement] = useState('');
  const [botError, setBotError] = useState('');
  const [rulesOpen, setRulesOpen] = useState(false);
  const [round, setRound] = useState(0);
  const rematchRef = useRef<HTMLButtonElement | null>(null);
  const result = match.result;
  const currentPlayer = result === null ? module.getCurrentPlayer(match.state) : null;
  const botTurn = currentPlayer !== null && currentPlayer !== humanSeat;

  const describeResult = useCallback(
    (value: GameResult): string => {
      if (value.kind === 'draw') {
        return t('draw');
      }
      return value.winner === humanSeat ? t('ai.youWin') : t('ai.botWins');
    },
    [humanSeat, t],
  );

  const resultText = result === null ? '' : describeResult(result);

  useEffect(() => {
    if (result !== null) {
      rematchRef.current?.focus();
    }
  }, [result]);

  useEffect(() => {
    if (result !== null || currentPlayer === null || currentPlayer === humanSeat) {
      return;
    }

    let active = true;
    setAnnouncement(t('ai.botThinking'));
    setBotError('');

    requestMove({
      gameId: module.id,
      state: module.serialize(match.state),
      difficulty,
      seed: `${module.id}:${round}:${match.moves.length}`,
    })
      .then((candidate) => {
        if (!active) {
          return;
        }
        const outcome = move(candidate);
        if (!outcome.accepted) {
          setAnnouncement('');
          setBotError(t('ai.botError'));
          return;
        }
        if (outcome.match.result !== null) {
          setAnnouncement('');
          setUrgentAnnouncement(describeResult(outcome.match.result));
          return;
        }
        setAnnouncement(t('ai.botMoved'));
        setUrgentAnnouncement('');
      })
      .catch((error: unknown) => {
        if (!active || (error instanceof Error && error.name === 'AbortError')) {
          return;
        }
        setAnnouncement('');
        setBotError(t('ai.botError'));
      });

    return () => {
      active = false;
    };
  }, [
    currentPlayer,
    describeResult,
    difficulty,
    humanSeat,
    match.moves.length,
    match.state,
    module,
    move,
    requestMove,
    result,
    round,
    t,
  ]);

  const handleMove = (candidate: unknown) => {
    if (result !== null || module.getCurrentPlayer(match.state) !== humanSeat) {
      return;
    }

    const outcome = move(candidate);
    if (!outcome.accepted) {
      setUrgentAnnouncement(t('illegalMove'));
      return;
    }

    if (outcome.match.result !== null) {
      setAnnouncement('');
      setUrgentAnnouncement(describeResult(outcome.match.result));
      return;
    }

    setAnnouncement(t('ai.youMoved'));
    setUrgentAnnouncement('');
  };

  const handleRematch = () => {
    rematch();
    setHumanSeat(otherPlayer(humanSeat));
    setRound((value) => value + 1);
    setAnnouncement('');
    setUrgentAnnouncement('');
    setBotError('');
    setRulesOpen(false);
  };

  const Renderer = renderer.Component;
  const playerName = humanSeat === 0 ? t('players.one') : t('players.two');

  return (
    <section aria-labelledby="ai-match-title" className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 id="ai-match-title" className="font-display text-3xl text-[var(--color-ink)]">
            {module.name}
          </h1>
          <p className="meta-label mt-1">{t('ai.matchLabel')}</p>
          <p className="mt-1 text-sm text-[var(--color-ink-2)]">
            {t('ai.youAre', { player: playerName })} ·{' '}
            {t('ai.difficultyValue', { name: t(`ai.difficultyNames.${difficulty}`) })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm font-bold text-[var(--color-ink-2)]">
            {result !== null ? resultText : botTurn ? t('ai.botTurn') : t('ai.yourTurn')}
          </p>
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

      {botTurn && (
        <p className="text-sm font-bold text-[var(--color-ink-2)]">{t('ai.botThinking')}</p>
      )}

      {botError !== '' && (
        <p role="alert" className="text-sm font-bold text-[var(--danger)]">
          {botError}
        </p>
      )}

      <Renderer
        state={match.state}
        result={result}
        lastMove={lastLocalMove(match)}
        disabled={result !== null || botTurn}
        onMove={handleMove}
        announcement={announcement}
        urgentAnnouncement={urgentAnnouncement}
      />

      <div className="flex justify-start">
        <Link to="/" className="btn btn-secondary">
          {t('backToArena')}
        </Link>
      </div>

      {result !== null && (
        <ResultDialog
          resultText={resultText}
          onRematch={handleRematch}
          rematchRef={rematchRef}
          rematchLabel={t('ai.rematchSwap')}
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

/**
 * Play-vs-AI route (`/games/:gameId/ai`).
 *
 * The setup screen chooses side and difficulty, then the match reuses the
 * generic local controller while the generic worker hook supplies the bot seat.
 */
export function AiMatchPage() {
  const { gameId = '' } = useParams<{ gameId: string }>();
  const module = getCatalogGameModule(gameId);
  const renderer = module ? getGameRenderer(module.id) : null;
  const [phase, setPhase] = useState<'setup' | 'match'>('setup');
  const [humanSeat, setHumanSeat] = useState<PlayerIndex>(0);
  const [difficulty, setDifficulty] = useState<AiDifficulty>(DEFAULT_AI_DIFFICULTY);

  if (!module || !renderer) {
    return <NotFoundPage />;
  }

  if (phase === 'setup') {
    return (
      <AiSetup
        module={module}
        onStart={(seat, selected) => {
          setHumanSeat(seat);
          setDifficulty(selected);
          setPhase('match');
        }}
      />
    );
  }

  return (
    <AiMatch
      key={`${module.id}-${difficulty}-${humanSeat}`}
      module={module}
      renderer={renderer}
      initialHumanSeat={humanSeat}
      difficulty={difficulty}
    />
  );
}
