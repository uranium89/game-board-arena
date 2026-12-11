import { createBotForDifficulty, runBot } from '@game-board-arena/game-ai';
import { getCatalogGameModule } from '../catalog.js';
import type { BotMoveRequest, BotWorkerResponse } from './protocol.js';

/**
 * Handles one bot request inside the worker.
 *
 * The worker owns deserialization and the search, so the main thread only
 * exchanges plain messages. Exporting this pure function keeps the worker
 * testable without a real Worker implementation.
 */
export function handleBotRequest(request: BotMoveRequest): BotWorkerResponse {
  try {
    const module = getCatalogGameModule(request.gameId);
    if (!module) {
      return {
        type: 'error',
        requestId: request.requestId,
        name: 'UnknownGameError',
        message: `Unknown game: ${request.gameId}`,
      };
    }

    const state = module.deserialize(request.state);
    const bot = createBotForDifficulty(request.difficulty, {
      seed: request.seed,
      timeBudgetMs: request.timeBudgetMs,
    });
    const move = runBot(bot, module, state, { timeBudgetMs: request.timeBudgetMs });

    return { type: 'move', requestId: request.requestId, move };
  } catch (error) {
    return {
      type: 'error',
      requestId: request.requestId,
      name: error instanceof Error ? error.name : 'Error',
      message: error instanceof Error ? error.message : String(error),
    };
  }
}
