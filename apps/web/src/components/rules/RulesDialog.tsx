import { useEffect, useRef, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Markdown } from './Markdown.js';

export interface RulesDialogProps {
  /** Display name of the game. */
  readonly gameName: string;
  /** Markdown rules text from the game module. */
  readonly rules: string;
  /** Called when the user closes the dialog. */
  readonly onClose: () => void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessible rules dialog.
 *
 * Focus moves to the Close button on open, Tab is trapped inside the dialog,
 * Escape closes it, and focus returns to the element that opened it.
 */
export function RulesDialog({ gameName, rules, onClose }: RulesDialogProps) {
  const { t } = useTranslation('games');
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    return () => {
      trigger?.focus();
    };
  }, []);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== 'Tab') {
      return;
    }

    const elements = dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
    if (!elements || elements.length === 0) {
      return;
    }
    const focusable = Array.from(elements);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) {
      return;
    }

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onKeyDown={handleKeyDown}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rules-dialog-title"
        className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4">
          <h2
            id="rules-dialog-title"
            className="text-xl font-bold tracking-tight text-[var(--text-primary)]"
          >
            {t('rules.title', { game: gameName })}
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="inline-flex shrink-0 items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
          >
            {t('rules.close')}
          </button>
        </div>
        <div className="mt-4">
          <Markdown source={rules} />
        </div>
      </div>
    </div>
  );
}
