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
    <div className="dialog-backdrop">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="match-result-title"
        className="dialog-panel"
      >
        <h2 id="match-result-title" className="font-display text-xl text-[var(--color-ink)]">
          {t('resultTitle')}
        </h2>
        <p className="mt-2 text-base text-[var(--color-ink-2)]">{resultText}</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button ref={rematchRef} type="button" onClick={onRematch} className="btn btn-primary">
            {rematchLabel ?? t('rematch')}
          </button>
          <Link to="/" className="btn btn-secondary">
            {t('backToArena')}
          </Link>
        </div>
      </div>
    </div>
  );
}
