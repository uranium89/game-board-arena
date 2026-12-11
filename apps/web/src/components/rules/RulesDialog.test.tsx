import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18nInstance, createMemoryLocalePersistence } from '../../i18n/index.js';
import { RulesDialog } from './RulesDialog.js';

const RULES = `## How to play
- Mark an **empty** cell
- Complete a line`;

function Harness() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open rules
      </button>
      {open && <RulesDialog gameName="Tic-Tac-Toe" rules={RULES} onClose={() => setOpen(false)} />}
    </>
  );
}

function renderHarness() {
  const { instance } = createI18nInstance({
    persistence: createMemoryLocalePersistence('en'),
  });

  return render(
    <I18nextProvider i18n={instance}>
      <Harness />
    </I18nextProvider>,
  );
}

function openDialog() {
  const trigger = screen.getByRole('button', { name: 'Open rules' });
  trigger.focus();
  fireEvent.click(trigger);
  return {
    trigger,
    dialog: screen.getByRole('dialog', { name: 'Tic-Tac-Toe rules' }),
  };
}

describe('RulesDialog', () => {
  it('opens as an accessible dialog with rendered markdown and initial focus on Close', () => {
    renderHarness();
    const { dialog } = openDialog();

    expect(
      within(dialog).getByRole('heading', { level: 3, name: 'How to play' }),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('list')).toBeInTheDocument();
    expect(within(dialog).getByText('empty')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Close' })).toHaveFocus();
    expect(dialog).toHaveAttribute('aria-modal', 'true');
  });

  it('traps Tab focus inside the dialog', () => {
    renderHarness();
    const { dialog } = openDialog();
    const close = within(dialog).getByRole('button', { name: 'Close' });

    fireEvent.keyDown(close, { key: 'Tab' });
    expect(close).toHaveFocus();

    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(close).toHaveFocus();
  });

  it('closes on Escape and returns focus to the trigger', () => {
    renderHarness();
    const { dialog, trigger } = openDialog();

    fireEvent.keyDown(dialog, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('closes with the Close button and returns focus to the trigger', () => {
    renderHarness();
    const { dialog, trigger } = openDialog();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
