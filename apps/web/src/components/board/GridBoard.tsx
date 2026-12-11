import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

/** Optional player tone used to style a cell without relying on colour alone. */
export type GridCellTone = 'neutral' | 'one' | 'two';

/**
 * One cell in a {@link GridBoard}.
 *
 * `label` is the accessible name of the cell (for example "Row 2, column 3,
 * empty"). Renderers should translate labels and pass any state words through
 * `stateLabels` so assistive technology announces selection and move state.
 */
export interface GridBoardCell {
  /** Accessible name for the cell. */
  readonly label: string;
  /** Visible cell content such as `X`, `O`, or a disc. */
  readonly content?: ReactNode;
  /** Marks the cell as selected and adds a visible selection ring. */
  readonly selected?: boolean;
  /** Marks the cell as a suggested/valid target with a dashed border. */
  readonly highlighted?: boolean;
  /** Marks the most recent move and renders a visible dot marker. */
  readonly lastMove?: boolean;
  /** Disables activation of this individual cell. */
  readonly disabled?: boolean;
  /** Player tone for content colour. */
  readonly tone?: GridCellTone;
  /** Extra translated state words appended to the accessible name. */
  readonly stateLabels?: readonly string[];
}

/** Props for {@link GridBoard}. */
export interface GridBoardProps {
  /** Accessible name of the grid, for example "Tic-Tac-Toe board". */
  label: string;
  /** Number of rows. */
  rows: number;
  /** Number of columns. */
  columns: number;
  /** `rows * columns` cells in row-major order. */
  cells: readonly GridBoardCell[];
  /** Called with the cell index on click, Enter, or Space. */
  onCellActivate?: (index: number) => void;
  /** Polite live-region message (moves, turn changes). */
  announcement?: string;
  /** Assertive live-region message (errors, results). */
  urgentAnnouncement?: string;
  /** Disables every cell in the grid. */
  disabled?: boolean;
  /** Optional extra classes for the outer container. */
  className?: string;
}

function clampIndex(index: number, total: number): number {
  return Math.min(Math.max(index, 0), total - 1);
}

function toRow(index: number, columns: number): number {
  return Math.floor(index / columns);
}

function toColumn(index: number, columns: number): number {
  return index % columns;
}

function isCellDisabled(cell: GridBoardCell | undefined, disabled: boolean): boolean {
  return disabled || cell?.disabled === true;
}

function firstEnabledIndex(cells: readonly GridBoardCell[], disabled: boolean): number {
  const index = cells.findIndex((cell) => !isCellDisabled(cell, disabled));
  return index === -1 ? 0 : index;
}

/**
 * Responsive, keyboard-operable square grid used by every game renderer.
 *
 * The grid implements the WAI-ARIA grid pattern with roving tabindex: only one
 * cell is in the tab order, arrow keys move focus, and Enter/Space activate the
 * focused cell. Selection, highlight, and last-move state are exposed through
 * data attributes, non-colour borders/glyphs, and translated accessible names so
 * state is never conveyed by colour alone.
 *
 * Cells scale from 3×3 up to 19×19 without breaking layout at 360px: the grid is
 * width-constrained, every cell keeps a square aspect ratio, and narrow
 * containers scroll horizontally instead of overflowing the page.
 */
export function GridBoard({
  label,
  rows,
  columns,
  cells,
  onCellActivate,
  announcement,
  urgentAnnouncement,
  disabled = false,
  className,
}: GridBoardProps) {
  const expectedCells = rows * columns;
  if (cells.length !== expectedCells) {
    throw new Error(
      `GridBoard expected ${expectedCells} cells for a ${rows}×${columns} grid, received ${cells.length}`,
    );
  }

  const [focusedIndex, setFocusedIndex] = useState(() => firstEnabledIndex(cells, disabled));
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    setFocusedIndex((current) => {
      const next = clampIndex(current, cells.length);
      if (isCellDisabled(cells[next], disabled)) {
        return firstEnabledIndex(cells, disabled);
      }
      return next;
    });
  }, [cells, disabled]);

  const focusIndex = useCallback((index: number) => {
    setFocusedIndex(index);
    buttonRefs.current[index]?.focus();
  }, []);

  const moveFocus = useCallback(
    (fromIndex: number, rowStep: number, columnStep: number) => {
      let row = toRow(fromIndex, columns) + rowStep;
      let column = toColumn(fromIndex, columns) + columnStep;
      while (row >= 0 && row < rows && column >= 0 && column < columns) {
        const candidate = row * columns + column;
        if (!isCellDisabled(cells[candidate], disabled)) {
          focusIndex(candidate);
          return;
        }
        row += rowStep;
        column += columnStep;
      }
    },
    [cells, columns, disabled, focusIndex, rows],
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    switch (event.key) {
      case 'ArrowLeft':
        event.preventDefault();
        moveFocus(index, 0, -1);
        return;
      case 'ArrowRight':
        event.preventDefault();
        moveFocus(index, 0, 1);
        return;
      case 'ArrowUp':
        event.preventDefault();
        moveFocus(index, -1, 0);
        return;
      case 'ArrowDown':
        event.preventDefault();
        moveFocus(index, 1, 0);
        return;
      case 'Home':
        event.preventDefault();
        focusIndex(toRow(index, columns) * columns);
        return;
      case 'End':
        event.preventDefault();
        focusIndex(toRow(index, columns) * columns + (columns - 1));
        return;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (!isCellDisabled(cells[index], disabled)) {
          onCellActivate?.(index);
        }
        return;
      default:
        return;
    }
  };

  return (
    <div className={className}>
      <div className="w-full overflow-x-auto">
        <div
          role="grid"
          aria-label={label}
          aria-rowcount={rows}
          aria-colcount={columns}
          className="board-grid mx-auto w-full"
          style={{
            gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            maxWidth: `${Math.min(columns * 4.5, 40)}rem`,
          }}
        >
          {Array.from({ length: rows }, (_, row) => (
            <div role="row" aria-rowindex={row + 1} key={`row-${row}`} className="contents">
              {Array.from({ length: columns }, (_, column) => {
                const index = row * columns + column;
                const cell = cells[index];
                const isDisabled = isCellDisabled(cell, disabled);
                const stateLabels = cell?.stateLabels ?? [];
                const accessibleName = [cell?.label ?? '', ...stateLabels]
                  .filter((part) => part.length > 0)
                  .join(', ');

                return (
                  <div
                    role="gridcell"
                    aria-colindex={column + 1}
                    aria-selected={cell?.selected === true}
                    key={`cell-${index}`}
                    className="min-w-0"
                  >
                    <button
                      ref={(element) => {
                        buttonRefs.current[index] = element;
                      }}
                      type="button"
                      aria-label={accessibleName}
                      className="board-cell"
                      data-tone={cell?.tone ?? 'neutral'}
                      data-selected={cell?.selected === true}
                      data-highlighted={cell?.highlighted === true}
                      data-last-move={cell?.lastMove === true}
                      disabled={isDisabled}
                      tabIndex={index === focusedIndex ? 0 : -1}
                      onClick={() => {
                        if (!isDisabled) {
                          onCellActivate?.(index);
                        }
                      }}
                      onFocus={() => setFocusedIndex(index)}
                      onKeyDown={(event) => handleKeyDown(event, index)}
                    >
                      {cell?.lastMove === true && (
                        <span aria-hidden="true" className="board-cell__last-move">
                          •
                        </span>
                      )}
                      <span aria-hidden="true" className="board-cell__content">
                        {cell?.content}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </div>
      <div role="alert" aria-live="assertive" aria-atomic="true" className="sr-only">
        {urgentAnnouncement}
      </div>
    </div>
  );
}
