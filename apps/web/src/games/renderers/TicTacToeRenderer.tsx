import type { TicTacToeMove, TicTacToeState } from '@game-board-arena/game-engine';
import { useTranslation } from 'react-i18next';
import { GridBoard, type GridBoardCell } from '../../components/board/GridBoard.js';
import type { GameRendererProps } from './types.js';

/** Tic-Tac-Toe board renderer driven entirely by the generic match controller. */
export function TicTacToeRenderer({
  state,
  result,
  lastMove,
  disabled,
  onMove,
  announcement,
  urgentAnnouncement,
}: GameRendererProps) {
  const { t } = useTranslation('games');
  const board = (state as TicTacToeState).board;
  const lastCell = (lastMove as TicTacToeMove | null)?.cell ?? -1;

  const cells: GridBoardCell[] = board.map((cell, index) => {
    const row = Math.floor(index / 3) + 1;
    const column = (index % 3) + 1;
    const isLast = index === lastCell;
    const occupant =
      cell === null
        ? t('ticTacToe.empty')
        : cell === 0
          ? t('ticTacToe.markOne')
          : t('ticTacToe.markTwo');
    const stateLabels = isLast ? [occupant, t('lastMove')] : [occupant];

    return {
      label: t('ticTacToe.cell', { row, column }),
      content: cell === null ? null : cell === 0 ? t('ticTacToe.markOne') : t('ticTacToe.markTwo'),
      tone: cell === null ? 'neutral' : cell === 0 ? 'one' : 'two',
      lastMove: isLast,
      stateLabels,
    };
  });

  return (
    <GridBoard
      label={t('ticTacToe.boardLabel')}
      rows={3}
      columns={3}
      cells={cells}
      disabled={disabled || result !== null}
      announcement={announcement}
      urgentAnnouncement={urgentAnnouncement}
      onCellActivate={(index) => onMove({ cell: index } satisfies TicTacToeMove)}
    />
  );
}
