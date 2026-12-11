import { handleBotRequest } from './botWorkerCore.js';
import type { BotWorkerMessage } from './protocol.js';

interface WorkerScope {
  onmessage: ((event: MessageEvent<BotWorkerMessage>) => void) | null;
  postMessage: (message: unknown) => void;
}

const scope = self as unknown as WorkerScope;
const cancelled = new Set<number>();

scope.onmessage = (event) => {
  const message = event.data;
  if (message.type === 'cancel') {
    cancelled.add(message.requestId);
    return;
  }

  if (cancelled.delete(message.requestId)) {
    return;
  }

  scope.postMessage(handleBotRequest(message));
};
