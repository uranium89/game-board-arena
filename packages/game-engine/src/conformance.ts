import { describe, expect, it } from 'vitest';
import { IllegalMoveError } from './errors.js';
import { otherPlayer, type GameModule } from './types.js';

/**
 * Options that parameterize the conformance suite.
 *
 * All values have deterministic defaults, so the same module and options always
 * produce the same report.
 */
export interface ConformanceOptions {
  /** Seed for the deterministic pseudo-random playout driver. Default: `20260101`. */
  readonly seed?: number;
  /** Number of seeded playouts to simulate. Default: `1000`. */
  readonly playouts?: number;
  /** Hard cap on plies per playout. Default: `512`. */
  readonly maxPlies?: number;
  /**
   * Example moves that are illegal in the initial position.
   *
   * The suite cannot derive illegal moves generically, so modules that support
   * move values outside their legal set should provide several here to prove
   * that `applyMove` rejects them with {@link IllegalMoveError}.
   */
  readonly invalidMoves?: readonly unknown[];
}

/** A single rule violation discovered by the conformance suite. */
export interface ConformanceViolation {
  /** Stable machine-readable violation code (see {@link ConformanceCode}). */
  readonly code: ConformanceCode;
  /** Human-readable explanation including context such as the ply number. */
  readonly message: string;
}

/** Violation codes reported by the conformance suite. */
export type ConformanceCode =
  | 'INVALID_METADATA'
  | 'INITIAL_RESULT'
  | 'NON_DETERMINISTIC_INITIAL_STATE'
  | 'NON_DETERMINISTIC_LEGAL_MOVES'
  | 'NON_DETERMINISTIC_APPLY_MOVE'
  | 'MUTATED_INPUT'
  | 'DUPLICATE_LEGAL_MOVE'
  | 'INVALID_LEGAL_MOVE'
  | 'ILLEGAL_MOVE_ACCEPTED'
  | 'SERIALIZATION_ROUNDTRIP'
  | 'RESULT_INSTABILITY'
  | 'STUCK_POSITION'
  | 'TURN_PROGRESSION'
  | 'PLAYOUT_DID_NOT_TERMINATE'
  | 'PLAYOUT_THREW';

/** Result of checking a module against the conformance rules. */
export interface ConformanceReport {
  /** Identifier of the module under test. */
  readonly gameId: string;
  /** Number of playouts that were requested. */
  readonly playouts: number;
  /** Every violation found, capped per code to keep reports readable. */
  readonly violations: readonly ConformanceViolation[];
  /** `true` when the module passed every check. */
  readonly ok: boolean;
}

const DEFAULT_SEED = 20_260_101;
const DEFAULT_PLAYOUTS = 1000;
const DEFAULT_MAX_PLIES = 512;
const MAX_VIOLATIONS_PER_CODE = 5;

function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Structural equality for JSON-compatible values. Handles arrays, plain
 * objects, and primitives (including `NaN` via `Object.is`).
 */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) {
    return true;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    return a.every((value, index) => deepEqual(value, b[index]));
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const aKeys = Object.keys(a);
    const bKeys = Object.keys(b);
    if (aKeys.length !== bKeys.length) {
      return false;
    }
    return aKeys.every(
      (key) => Object.prototype.hasOwnProperty.call(b, key) && deepEqual(a[key], b[key]),
    );
  }
  return false;
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function isValidMetadata(module: GameModule<unknown, unknown>): string[] {
  const problems: string[] = [];
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(module.id)) {
    problems.push(`id "${module.id}" must be a lowercase kebab-case slug`);
  }
  if (module.name.trim().length === 0) {
    problems.push('name must not be empty');
  }
  if (module.description.trim().length === 0) {
    problems.push('description must not be empty');
  }
  if (!Number.isInteger(module.minPlayers) || module.minPlayers < 1) {
    problems.push('minPlayers must be a positive integer');
  }
  if (
    !Number.isInteger(module.maxPlayers) ||
    module.maxPlayers < module.minPlayers ||
    module.maxPlayers > 2
  ) {
    problems.push('maxPlayers must be an integer between minPlayers and 2');
  }
  return problems;
}

/**
 * Runs every conformance rule against a game module without registering any
 * Vitest tests. Use this when you need programmatic access to the result (for
 * example, to prove that a deliberately broken module is rejected).
 *
 * The check is pure with respect to the module and performs:
 *
 * - metadata validation;
 * - initial-state and move-generation determinism;
 * - input-state immutability;
 * - legal-move validity and uniqueness;
 * - JSON serialization round-trips (including legal moves and results);
 * - seeded random playouts with turn-progression checks;
 * - replay determinism (re-applying the recorded moves reproduces the state);
 * - rejection of caller-supplied invalid moves.
 */
export function checkGameModuleConformance<State, Move>(
  module: GameModule<State, Move>,
  options: ConformanceOptions = {},
): ConformanceReport {
  const playoutCount = options.playouts ?? DEFAULT_PLAYOUTS;
  const maxPlies = options.maxPlies ?? DEFAULT_MAX_PLIES;
  const seed = options.seed ?? DEFAULT_SEED;
  const violations: ConformanceViolation[] = [];
  const counts = new Map<ConformanceCode, number>();

  const add = (code: ConformanceCode, message: string): void => {
    const count = counts.get(code) ?? 0;
    if (count >= MAX_VIOLATIONS_PER_CODE) {
      return;
    }
    counts.set(code, count + 1);
    violations.push({ code, message });
  };

  const serialized = (state: State): unknown => cloneJson(module.serialize(state));

  const checkRoundTrip = (state: State, label: string): void => {
    const before = serialized(state);
    let restored: State;
    try {
      restored = module.deserialize(cloneJson(before));
    } catch (error) {
      add(
        'SERIALIZATION_ROUNDTRIP',
        `${label}: deserialize(serialize(state)) threw ${describeError(error)}`,
      );
      return;
    }
    if (!deepEqual(serialized(restored), before)) {
      add('SERIALIZATION_ROUNDTRIP', `${label}: serialize(deserialize(serialize(state))) changed`);
      return;
    }
    if (module.getCurrentPlayer(restored) !== module.getCurrentPlayer(state)) {
      add('SERIALIZATION_ROUNDTRIP', `${label}: restored state has a different current player`);
    }
    if (!deepEqual(module.getLegalMoves(restored), module.getLegalMoves(state))) {
      add('SERIALIZATION_ROUNDTRIP', `${label}: restored state has different legal moves`);
    }
    if (!deepEqual(module.getResult(restored), module.getResult(state))) {
      add('SERIALIZATION_ROUNDTRIP', `${label}: restored state has a different result`);
    }
  };

  for (const problem of isValidMetadata(module as GameModule<unknown, unknown>)) {
    add('INVALID_METADATA', problem);
  }

  const initial = module.createInitialState();
  const secondInitial = module.createInitialState();
  if (!deepEqual(serialized(initial), serialized(secondInitial))) {
    add('NON_DETERMINISTIC_INITIAL_STATE', 'createInitialState() returned different states');
  }
  if (module.getResult(initial) !== null) {
    add('INITIAL_RESULT', 'the initial state must not be terminal');
  }
  if (!deepEqual(module.getLegalMoves(initial), module.getLegalMoves(secondInitial))) {
    add('NON_DETERMINISTIC_LEGAL_MOVES', 'getLegalMoves() differed between equal initial states');
  }

  const initialMoves = module.getLegalMoves(initial);
  const initialSnapshot = serialized(initial);
  checkRoundTrip(initial, 'initial state');

  const moveKeys = new Set<string>();
  for (const move of initialMoves) {
    const key = JSON.stringify(move) ?? 'undefined';
    if (moveKeys.has(key)) {
      add('DUPLICATE_LEGAL_MOVE', `getLegalMoves() returned duplicate move ${key}`);
    }
    moveKeys.add(key);
    if (!module.isLegalMove(initial, move)) {
      add('INVALID_LEGAL_MOVE', `getLegalMoves() included move ${key} but isLegalMove() is false`);
      continue;
    }
    let next: State;
    try {
      next = module.applyMove(initial, move);
    } catch (error) {
      add('INVALID_LEGAL_MOVE', `applyMove() rejected legal move ${key}: ${describeError(error)}`);
      continue;
    }
    let secondNext: State;
    try {
      secondNext = module.applyMove(secondInitial, move);
    } catch (error) {
      add(
        'NON_DETERMINISTIC_APPLY_MOVE',
        `applyMove() threw on the second identical state: ${describeError(error)}`,
      );
      continue;
    }
    if (!deepEqual(serialized(next), serialized(secondNext))) {
      add(
        'NON_DETERMINISTIC_APPLY_MOVE',
        `applyMove(${key}) produced different states for identical inputs`,
      );
    }
  }
  if (!deepEqual(serialized(initial), initialSnapshot)) {
    add('MUTATED_INPUT', 'getLegalMoves()/applyMove()/isLegalMove() mutated the input state');
  }

  for (const invalidMove of options.invalidMoves ?? []) {
    const key = JSON.stringify(invalidMove) ?? 'undefined';
    let legal = false;
    try {
      legal = module.isLegalMove(initial, invalidMove as Move);
    } catch (error) {
      add(
        'ILLEGAL_MOVE_ACCEPTED',
        `isLegalMove() threw for invalid move ${key}: ${describeError(error)}`,
      );
    }
    if (legal) {
      add('ILLEGAL_MOVE_ACCEPTED', `isLegalMove() accepted invalid move ${key}`);
    }
    try {
      module.applyMove(initial, invalidMove as Move);
      add('ILLEGAL_MOVE_ACCEPTED', `applyMove() accepted invalid move ${key}`);
    } catch (error) {
      if (!(error instanceof IllegalMoveError)) {
        add(
          'ILLEGAL_MOVE_ACCEPTED',
          `applyMove() rejected invalid move ${key} with ${describeError(error)} instead of IllegalMoveError`,
        );
      }
    }
  }

  const random = createRandom(seed);
  for (let playout = 0; playout < playoutCount; playout += 1) {
    const result = runPlayout(module, random, maxPlies, playout, add, checkRoundTrip);
    if (!result) {
      continue;
    }
    if (!replay(module, result.moves, result.finalState)) {
      add('NON_DETERMINISTIC_APPLY_MOVE', `playout ${playout}: replay produced a different state`);
    }
  }

  return {
    gameId: module.id,
    playouts: playoutCount,
    violations,
    ok: violations.length === 0,
  };
}

interface PlayoutResult<State> {
  readonly moves: readonly unknown[];
  readonly finalState: State;
}

function runPlayout<State, Move>(
  module: GameModule<State, Move>,
  random: () => number,
  maxPlies: number,
  playout: number,
  add: (code: ConformanceCode, message: string) => void,
  checkRoundTrip: (state: State, label: string) => void,
): PlayoutResult<State> | null {
  let state = module.createInitialState();
  const moves: unknown[] = [];

  for (let ply = 0; ply < maxPlies; ply += 1) {
    const result = module.getResult(state);
    if (result !== null) {
      if (!deepEqual(module.getResult(state), result)) {
        add('RESULT_INSTABILITY', `playout ${playout} ply ${ply}: getResult() changed`);
      }
      return { moves, finalState: state };
    }

    const legalMoves = module.getLegalMoves(state);
    if (legalMoves.length === 0) {
      add('STUCK_POSITION', `playout ${playout} ply ${ply}: no legal moves but no result`);
      return null;
    }

    const index = Math.min(legalMoves.length - 1, Math.floor(random() * legalMoves.length));
    const move = legalMoves[index];
    if (move === undefined) {
      add('STUCK_POSITION', `playout ${playout} ply ${ply}: legal move selection was empty`);
      return null;
    }

    if (!module.isLegalMove(state, move)) {
      add(
        'INVALID_LEGAL_MOVE',
        `playout ${playout} ply ${ply}: isLegalMove() rejected a legal move`,
      );
      return null;
    }

    const snapshot = cloneJson(module.serialize(state));
    const previousPlayer = module.getCurrentPlayer(state);
    let next: State;
    try {
      next = module.applyMove(state, move);
    } catch (error) {
      add(
        'PLAYOUT_THREW',
        `playout ${playout} ply ${ply}: applyMove() threw ${describeError(error)}`,
      );
      return null;
    }

    if (!deepEqual(cloneJson(module.serialize(state)), snapshot)) {
      add('MUTATED_INPUT', `playout ${playout} ply ${ply}: applyMove() mutated the input state`);
      return null;
    }

    moves.push(move);
    const nextResult = module.getResult(next);
    if (nextResult === null && module.getCurrentPlayer(next) !== otherPlayer(previousPlayer)) {
      add(
        'TURN_PROGRESSION',
        `playout ${playout} ply ${ply}: current player did not alternate after a move`,
      );
    }
    checkRoundTrip(next, `playout ${playout} ply ${ply}`);
    state = next;
  }

  if (module.getResult(state) === null) {
    add(
      'PLAYOUT_DID_NOT_TERMINATE',
      `playout ${playout} exceeded ${maxPlies} plies without a result`,
    );
  }
  return null;
}

function replay<State, Move>(
  module: GameModule<State, Move>,
  moves: readonly unknown[],
  finalState: State,
): boolean {
  let state = module.createInitialState();
  for (const move of moves) {
    state = module.applyMove(state, move as Move);
  }
  return deepEqual(module.serialize(state), module.serialize(finalState));
}

function describeError(error: unknown): string {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`;
  }
  return String(error);
}

function failingCodes(report: ConformanceReport, code: ConformanceCode): string[] {
  return report.violations.filter((violation) => violation.code === code).map((v) => v.message);
}

/**
 * Registers a parameterized Vitest suite covering the full
 * {@link GameModule} contract.
 *
 * Call this at the top level of a game module's test file:
 *
 * ```ts
 * import { runGameModuleConformance } from '@game-board-arena/game-engine/conformance';
 * import { ticTacToeModule } from './tic-tac-toe.js';
 *
 * runGameModuleConformance(ticTacToeModule, {
 *   playouts: 1000,
 *   invalidMoves: [{ cell: 9 }],
 * });
 * ```
 *
 * The suite runs a minimum of 1000 seeded playouts by default and checks
 * determinism, immutability, move validity, serialization, turn progression,
 * and termination. Provide `invalidMoves` to verify rejection of moves outside
 * the legal set.
 */
export function runGameModuleConformance<State, Move>(
  module: GameModule<State, Move>,
  options: ConformanceOptions = {},
): void {
  const report = checkGameModuleConformance(module, options);

  describe(`GameModule conformance: ${module.id}`, () => {
    it('has valid metadata', () => {
      expect(failingCodes(report, 'INVALID_METADATA')).toEqual([]);
    });

    it('starts in a non-terminal, deterministic position', () => {
      expect(failingCodes(report, 'INITIAL_RESULT')).toEqual([]);
      expect(failingCodes(report, 'NON_DETERMINISTIC_INITIAL_STATE')).toEqual([]);
      expect(failingCodes(report, 'NON_DETERMINISTIC_LEGAL_MOVES')).toEqual([]);
    });

    it('never mutates input states', () => {
      expect(failingCodes(report, 'MUTATED_INPUT')).toEqual([]);
    });

    it('returns unique, legal, deterministic moves', () => {
      expect(failingCodes(report, 'DUPLICATE_LEGAL_MOVE')).toEqual([]);
      expect(failingCodes(report, 'INVALID_LEGAL_MOVE')).toEqual([]);
      expect(failingCodes(report, 'NON_DETERMINISTIC_APPLY_MOVE')).toEqual([]);
    });

    it('rejects invalid moves with IllegalMoveError', () => {
      expect(failingCodes(report, 'ILLEGAL_MOVE_ACCEPTED')).toEqual([]);
    });

    it('round-trips serialized state', () => {
      expect(failingCodes(report, 'SERIALIZATION_ROUNDTRIP')).toEqual([]);
    });

    it(`replays ${options.playouts ?? DEFAULT_PLAYOUTS} seeded playouts deterministically`, () => {
      expect(failingCodes(report, 'STUCK_POSITION')).toEqual([]);
      expect(failingCodes(report, 'TURN_PROGRESSION')).toEqual([]);
      expect(failingCodes(report, 'PLAYOUT_DID_NOT_TERMINATE')).toEqual([]);
      expect(failingCodes(report, 'PLAYOUT_THREW')).toEqual([]);
      expect(failingCodes(report, 'RESULT_INSTABILITY')).toEqual([]);
    });
  });
}
