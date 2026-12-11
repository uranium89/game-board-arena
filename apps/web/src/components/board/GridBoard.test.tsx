import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GridBoard, type GridBoardCell } from './GridBoard.js';

function makeCells(count: number): GridBoardCell[] {
  return Array.from({ length: count }, (_, index) => ({
    label: `Cell ${index}`,
    content: index % 2 === 0 ? 'X' : 'O',
  }));
}

function cellAt(cells: readonly GridBoardCell[], index: number): GridBoardCell {
  const cell = cells[index];
  if (!cell) {
    throw new Error(`Missing cell ${index}`);
  }
  return cell;
}

function buttons(): HTMLButtonElement[] {
  return screen.getAllByRole<HTMLButtonElement>('button');
}

function buttonAt(index: number): HTMLButtonElement {
  const button = buttons()[index];
  if (!button) {
    throw new Error(`Missing button ${index}`);
  }
  return button;
}

function renderBoard(overrides: Partial<Parameters<typeof GridBoard>[0]> = {}) {
  const onCellActivate = vi.fn();
  const props = {
    label: 'Test board',
    rows: 3,
    columns: 3,
    cells: makeCells(9),
    onCellActivate,
    ...overrides,
  };
  const result = render(<GridBoard {...props} />);

  return { ...result, onCellActivate, props };
}

describe('GridBoard', () => {
  it('renders an accessible grid with the expected rows, columns, and cells', () => {
    renderBoard();

    const grid = screen.getByRole('grid', { name: 'Test board' });
    expect(grid).toHaveAttribute('aria-rowcount', '3');
    expect(grid).toHaveAttribute('aria-colcount', '3');
    expect(screen.getAllByRole('row')).toHaveLength(3);
    expect(screen.getAllByRole('gridcell')).toHaveLength(9);
    expect(buttons()).toHaveLength(9);
  });

  it('uses a roving tabindex with exactly one tabbable cell', () => {
    renderBoard();

    expect(buttonAt(0)).toHaveAttribute('tabindex', '0');
    expect(
      buttons()
        .slice(1)
        .every((button) => button.getAttribute('tabindex') === '-1'),
    ).toBe(true);
  });

  it('moves focus with arrow keys and clamps at the edges', () => {
    renderBoard();
    buttonAt(0).focus();

    fireEvent.keyDown(buttonAt(0), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(buttonAt(1));
    expect(buttonAt(1)).toHaveAttribute('tabindex', '0');
    expect(buttonAt(0)).toHaveAttribute('tabindex', '-1');

    fireEvent.keyDown(buttonAt(1), { key: 'ArrowDown' });
    expect(document.activeElement).toBe(buttonAt(4));

    fireEvent.keyDown(buttonAt(4), { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(buttonAt(3));

    fireEvent.keyDown(buttonAt(3), { key: 'ArrowUp' });
    expect(document.activeElement).toBe(buttonAt(0));

    fireEvent.keyDown(buttonAt(0), { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(buttonAt(0));

    fireEvent.keyDown(buttonAt(0), { key: 'ArrowUp' });
    expect(document.activeElement).toBe(buttonAt(0));
  });

  it('supports Home and End within the current row', () => {
    renderBoard();
    buttonAt(7).focus();

    fireEvent.keyDown(buttonAt(7), { key: 'Home' });
    expect(document.activeElement).toBe(buttonAt(6));

    fireEvent.keyDown(buttonAt(6), { key: 'End' });
    expect(document.activeElement).toBe(buttonAt(8));
  });

  it('activates cells with Enter and Space', () => {
    const { onCellActivate } = renderBoard();

    fireEvent.keyDown(buttonAt(4), { key: 'Enter' });
    expect(onCellActivate).toHaveBeenLastCalledWith(4);

    fireEvent.keyDown(buttonAt(7), { key: ' ' });
    expect(onCellActivate).toHaveBeenLastCalledWith(7);
  });

  it('activates cells with a click', () => {
    const { onCellActivate } = renderBoard();
    fireEvent.click(buttonAt(2));

    expect(onCellActivate).toHaveBeenCalledWith(2);
  });

  it('skips disabled cells during keyboard navigation and activation', () => {
    const cells = makeCells(9);
    cells[1] = { ...cellAt(cells, 1), disabled: true };
    const { onCellActivate } = renderBoard({ cells });

    expect(buttonAt(1)).toBeDisabled();
    buttonAt(0).focus();
    fireEvent.keyDown(buttonAt(0), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(buttonAt(2));

    fireEvent.keyDown(buttonAt(1), { key: 'Enter' });
    expect(onCellActivate).not.toHaveBeenCalled();
  });

  it('disables the whole grid when requested', () => {
    const { onCellActivate } = renderBoard({ disabled: true });

    buttons().forEach((button) => expect(button).toBeDisabled());
    fireEvent.click(buttonAt(0));
    expect(onCellActivate).not.toHaveBeenCalled();
  });

  it('announces moves politely and urgent events assertively', () => {
    const { rerender } = renderBoard({
      announcement: 'Player one moved to row 1, column 2',
      urgentAnnouncement: 'Illegal move',
    });

    expect(screen.getByRole('status')).toHaveTextContent('Player one moved to row 1, column 2');
    expect(screen.getByRole('alert')).toHaveTextContent('Illegal move');

    rerender(
      <GridBoard
        label="Test board"
        rows={3}
        columns={3}
        cells={makeCells(9)}
        announcement="Player two moved"
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Player two moved');
  });

  it('exposes selection, highlight, and last-move state without colour alone', () => {
    const cells = makeCells(9);
    cells[4] = {
      ...cellAt(cells, 4),
      selected: true,
      highlighted: true,
      lastMove: true,
      stateLabels: ['selected', 'last move'],
    };
    renderBoard({ cells });

    const lastMove = screen.getByRole('button', { name: 'Cell 4, selected, last move' });
    expect(lastMove).toHaveAttribute('data-selected', 'true');
    expect(lastMove).toHaveAttribute('data-highlighted', 'true');
    expect(lastMove).toHaveAttribute('data-last-move', 'true');
    expect(screen.getByText('•')).toBeInTheDocument();
    expect(screen.getAllByRole('gridcell')[4]).toHaveAttribute('aria-selected', 'true');
  });

  it('renders 3x3 through 19x19 boards without layout assumptions', () => {
    const { unmount } = renderBoard();
    expect(buttons()).toHaveLength(9);
    expect((screen.getByRole('grid') as HTMLElement).style.maxWidth).toBe('13.5rem');
    unmount();

    renderBoard({ rows: 19, columns: 19, cells: makeCells(361) });
    expect(buttons()).toHaveLength(361);
    const grid = screen.getByRole('grid') as HTMLElement;
    expect(grid.style.gridTemplateColumns).toBe('repeat(19, minmax(0px, 1fr))');
    expect(grid.style.maxWidth).toBe('40rem');
    expect(grid.parentElement).toHaveClass('overflow-x-auto');
  });

  it('rejects mismatched cell counts', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(() => renderBoard({ cells: makeCells(8) })).toThrowError(
      'GridBoard expected 9 cells for a 3×3 grid, received 8',
    );

    consoleError.mockRestore();
  });
});
