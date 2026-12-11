import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BotMoveRequest } from './protocol.js';
import { BotRequestCancelledError, useBot } from './useBot.js';

class FakeWorker {
  static instances: FakeWorker[] = [];

  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  readonly messages: unknown[] = [];
  terminated = false;

  constructor(
    readonly url: URL,
    readonly options: WorkerOptions,
  ) {
    FakeWorker.instances.push(this);
  }

  postMessage(message: unknown): void {
    this.messages.push(message);
  }

  terminate(): void {
    this.terminated = true;
  }

  emit(data: unknown): void {
    this.onmessage?.({ data } as MessageEvent);
  }
}

beforeEach(() => {
  FakeWorker.instances = [];
  vi.stubGlobal('Worker', FakeWorker);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function worker(): FakeWorker {
  const instance = FakeWorker.instances[0];
  if (!instance) {
    throw new Error('No worker was created');
  }
  return instance;
}

function request(result: { current: ReturnType<typeof useBot> }) {
  return result.current.requestMove({
    gameId: 'tic-tac-toe',
    state: { board: Array<null>(9).fill(null), currentPlayer: 0 },
    difficulty: 'medium',
    seed: 1,
  });
}

function startRequest(result: { current: ReturnType<typeof useBot> }): Promise<unknown> {
  let promise: Promise<unknown> | undefined;
  act(() => {
    promise = request(result);
  });
  if (!promise) {
    throw new Error('Request was not started');
  }
  return promise;
}

describe('useBot', () => {
  it('posts a serialized request and resolves the worker move', async () => {
    const { result } = renderHook(() => useBot());
    const promise = startRequest(result);

    expect(result.current.isThinking).toBe(true);
    const message = worker().messages[0] as BotMoveRequest;
    expect(message).toMatchObject({
      type: 'move',
      gameId: 'tic-tac-toe',
      difficulty: 'medium',
      seed: 1,
    });

    await act(async () => {
      worker().emit({ type: 'move', requestId: message.requestId, move: { cell: 4 } });
    });

    await expect(promise).resolves.toEqual({ cell: 4 });
    expect(result.current.isThinking).toBe(false);
  });

  it('rejects worker errors with the worker message', async () => {
    const { result } = renderHook(() => useBot());
    const promise = startRequest(result);
    const message = worker().messages[0] as BotMoveRequest;
    const assertion = expect(promise).rejects.toThrow('search failed');

    await act(async () => {
      worker().emit({
        type: 'error',
        requestId: message.requestId,
        name: 'BotError',
        message: 'search failed',
      });
    });

    await assertion;
    expect(result.current.isThinking).toBe(false);
  });

  it('cancels pending work by terminating the worker', async () => {
    const { result } = renderHook(() => useBot());
    const promise = startRequest(result);
    const assertion = expect(promise).rejects.toBeInstanceOf(BotRequestCancelledError);

    act(() => {
      result.current.cancel();
    });

    await assertion;
    expect(worker().terminated).toBe(true);
    expect(result.current.isThinking).toBe(false);
  });

  it('terminates the worker and rejects work when unmounted', async () => {
    const { result, unmount } = renderHook(() => useBot());
    const promise = startRequest(result);
    const assertion = expect(promise).rejects.toBeInstanceOf(BotRequestCancelledError);

    unmount();

    await assertion;
    expect(worker().terminated).toBe(true);
  });
});
