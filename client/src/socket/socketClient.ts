import { io, type Socket } from 'socket.io-client';

export const SERVER_URL =
  import.meta.env.VITE_SERVER_URL?.replace(/\/$/, '') || 'http://localhost:3001';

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

export async function pingServerHealth(signal?: AbortSignal): Promise<{
  ok: boolean;
  status?: string;
  uptime?: number;
}> {
  const response = await fetch(`${SERVER_URL}/health`, {
    method: 'GET',
    signal,
  });

  if (!response.ok) {
    throw new Error(`Health check failed with status ${response.status}`);
  }

  const data = (await response.json()) as { status?: string; uptime?: number };
  return { ok: true, ...data };
}
