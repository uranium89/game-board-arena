import {
  CONNECT_FOUR_CELLS,
  CONNECT_FOUR_COLUMNS,
  CONNECT_FOUR_ROWS,
  type ConnectFourMove,
  type ConnectFourState,
} from '@game-board-arena/game-engine';
import { useTranslation } from 'react-i18next';
import { GridBoard, type GridBoardCell } from '../../components/board/GridBoard.js';
import type { GameRendererProps } from './types.js';

function topmostOccupiedRow(board: ConnectFourState['board'], column: number): number {
  for (let row = 0; row < CONNECT_FOUR_ROWS; row += 1) {
    if (board[row * CONNECT_FOUR_COLUMNS + column] !== null) {
      return row;
    }
  }
  return -1;
}

/** Connect Four board renderer; any cell in a column drops into that column. */
export function ConnectFourRenderer({
  state,
  lastMove,
  disabled,
  onMove,
  announcement,
  urgentAnnouncement,
}: GameRendererProps) {
  const { t } = useTranslation('games');
  const board = (state as ConnectFourState).board;
  const lastColumn = (lastMove as ConnectFourMove | null)?.column;
  const lastMoveIndex =
    lastColumn === undefined
      ? -1
      : topmostOccupiedRow(board, lastColumn) * CONNECT_FOUR_COLUMNS + lastColumn;

  const cells: GridBoardCell[] = Array.from({ length: CONNECT_FOUR_CELLS }, (_, index) => {
    const row = Math.floor(index / CONNECT_FOUR_COLUMNS);
    const column = index % CONNECT_FOUR_COLUMNS;
    const cell = board[index];
    const isLast = index === lastMoveIndex;
    const occupant =
      cell === null
        ? t('connectFour.empty')
        : cell === 0
          ? t('connectFour.discOne')
          : t('connectFour.discTwo');

    return {
      label: t('connectFour.cell', { row: row + 1, column: column + 1 }),
      content:
        cell === null ? null : (
          <span className="block h-3/5 w-3/5 rounded-full bg-current" aria-hidden="true" />
        ),
      tone: cell === null ? 'neutral' : cell === 0 ? 'one' : 'two',
      lastMove: isLast,
      stateLabels: isLast ? [occupant, t('lastMove')] : [occupant],
    };
  });

  return (
    <GridBoard
      label={t('connectFour.boardLabel')}
      rows={CONNECT_FOUR_ROWS}
      columns={CONNECT_FOUR_COLUMNS}
      cells={cells}
      disabled={disabled}
      announcement={announcement}
      urgentAnnouncement={urgentAnnouncement}
      onCellActivate={(index) =>
        onMove({ column: index % CONNECT_FOUR_COLUMNS } satisfies ConnectFourMove)
      }
    />
  );
}
