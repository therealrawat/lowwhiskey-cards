import { io, type Socket } from 'socket.io-client';

export const SERVER_URL =
  import.meta.env.VITE_SERVER_URL?.replace(/\/+$/, '') || 'http://localhost:3001';

export const HEALTH_CHECK_TIMEOUT_MS = 60_000;
const HEALTH_RETRY_DELAY_MS = 2_000;

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io(SERVER_URL, {
      autoConnect: false,
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
      reconnectionDelay: 1500,
    });
  }
  return socketInstance;
}

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }

    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };

    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function pingServerHealth(
  signal?: AbortSignal,
  timeoutMs = HEALTH_CHECK_TIMEOUT_MS
): Promise<{
  ok: boolean;
  status?: string;
  uptime?: number;
}> {
  const deadline = Date.now() + timeoutMs;
  let lastError: unknown = null;

  while (true) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      throw lastError instanceof Error
        ? lastError
        : new Error(`Timed out waiting for game server after ${timeoutMs}ms`);
    }

    const attemptController = new AbortController();
    const forwardAbort = () => attemptController.abort();
    signal?.addEventListener('abort', forwardAbort, { once: true });
    const attemptTimeout = window.setTimeout(() => attemptController.abort(), remainingMs);

    try {
      const response = await fetch(`${SERVER_URL}/health`, {
        method: 'GET',
        signal: attemptController.signal,
      });

      if (!response.ok) {
        throw new Error(`Health check failed with status ${response.status}`);
      }

      const data = (await response.json()) as { status?: string; uptime?: number };
      return { ok: true, ...data };
    } catch (err) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      lastError = err;
      const timeLeft = deadline - Date.now();
      if (timeLeft <= 0) {
        throw err instanceof Error
          ? err
          : new Error(`Timed out waiting for game server after ${timeoutMs}ms`);
      }

      await waitWithAbort(Math.min(HEALTH_RETRY_DELAY_MS, timeLeft), signal);
    } finally {
      window.clearTimeout(attemptTimeout);
      signal?.removeEventListener('abort', forwardAbort);
    }
  }
}
