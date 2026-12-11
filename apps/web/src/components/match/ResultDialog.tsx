import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { RefObject } from 'react';

/** Props for the shared end-of-match dialog. */
export interface ResultDialogProps {
  /** Localized result sentence, for example "Player one wins!". */
  readonly resultText: string;
  /** Starts a new match. */
  readonly onRematch: () => void;
  /** Ref focused when the dialog opens. */
  readonly rematchRef: RefObject<HTMLButtonElement | null>;
  /** Optional rematch label override, such as "Rematch (swap sides)". */
  readonly rematchLabel?: string;
}

/** Accessible modal shown when a match ends. */
export function ResultDialog({
  resultText,
  onRematch,
  rematchRef,
  rematchLabel,
}: ResultDialogProps) {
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
            {rematchLabel ?? t('rematch')}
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
