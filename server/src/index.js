import 'dotenv/config';
import express from 'express';
import http from 'http';
import cors from 'cors';
import { Server } from 'socket.io';
import { RoomManager } from './roomManager.js';

const PORT = process.env.PORT || 3001;

function normalizeOrigin(value) {
  return String(value ?? '').trim().replace(/\/+$/, '');
}

const envClientOrigins = String(process.env.CLIENT_URL ?? '')
  .split(',')
  .map(normalizeOrigin)
  .filter(Boolean);

const allowedOrigins = Array.from(
  new Set([
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    ...envClientOrigins,
  ])
);

const corsOptions = {
  origin(origin, callback) {
    // Allow requests with no origin (e.g. curl, health checks, server-to-server)
    if (!origin) {
      return callback(null, true);
    }
    const normalized = normalizeOrigin(origin);
    if (allowedOrigins.includes(normalized)) {
      return callback(null, true);
    }
    return callback(new Error(`Origin ${origin} not allowed by CORS`));
  },
  methods: ['GET', 'POST', 'OPTIONS'],
  credentials: true,
};

const app = express();
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json());

const roomManager = new RoomManager();

app.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    uptime: Math.floor(process.uptime()),
    activeRooms: roomManager.rooms.size,
    timestamp: new Date().toISOString(),
  });
});

const server = http.createServer(app);

const io = new Server(server, {
  cors: corsOptions,
});

function reply(ack, payload) {
  if (typeof ack === 'function') {
    ack(payload);
  }
}

io.on('connection', (socket) => {
  console.log(`[socket] connected: ${socket.id}`);

  socket.on('room:create', (payload, ack) => {
    const result = roomManager.createRoom({
      ...payload,
      socketId: socket.id,
    });
    if (!result.ok) {
      return reply(ack, result);
    }
    socket.join(result.roomCode);
    reply(ack, result);
  });

  socket.on('room:join', (payload, ack) => {
    const result = roomManager.joinRoom({
      ...payload,
      socketId: socket.id,
    });
    if (!result.ok) {
      return reply(ack, result);
    }
    socket.join(result.roomCode);
    reply(ack, result);
    const room = roomManager.rooms.get(result.roomCode);
    if (room) {
      roomManager.broadcastRoomState(io, room);
    }
  });

  socket.on('room:reconnect', (payload, ack) => {
    const result = roomManager.reconnectPlayer({
      ...payload,
      socketId: socket.id,
    });
    if (!result.ok) {
      return reply(ack, result);
    }
    socket.join(result.roomCode);
    reply(ack, result);
    const room = roomManager.rooms.get(result.roomCode);
    if (room) {
      roomManager.broadcastRoomState(io, room);
      if (room.status === 'playing' && room.gameState) {
        roomManager.broadcastGameState(io, room);
      }
    }
  });

  socket.on('room:leave', (payload, ack) => {
    const { roomCode, playerId } = payload ?? {};
    if (!roomManager.verifyPlayerSocket(roomCode, playerId, socket.id)) {
      return reply(ack, { ok: false, error: 'Unauthorized seat.' });
    }
    const result = roomManager.leaveRoom({ roomCode, playerId });
    socket.leave(roomManager.normalizeCode(roomCode));
    reply(ack, result);
    if (result.ok && !result.deleted) {
      const room = roomManager.rooms.get(roomManager.normalizeCode(roomCode));
      if (room) {
        roomManager.broadcastRoomState(io, room);
        if (room.status === 'playing' && room.gameState) {
          roomManager.broadcastGameState(io, room);
        }
      }
    }
  });

  socket.on('room:add_bot', (payload, ack) => {
    const { roomCode, playerId } = payload ?? {};
    if (!roomManager.verifyPlayerSocket(roomCode, playerId, socket.id)) {
      return reply(ack, { ok: false, error: 'Unauthorized seat.' });
    }
    const result = roomManager.addBot({ roomCode, playerId });
    reply(ack, result);
    if (result.ok) {
      const room = roomManager.rooms.get(roomManager.normalizeCode(roomCode));
      if (room) roomManager.broadcastRoomState(io, room);
    }
  });

  socket.on('room:remove_bot', (payload, ack) => {
    const { roomCode, playerId, botId } = payload ?? {};
    if (!roomManager.verifyPlayerSocket(roomCode, playerId, socket.id)) {
      return reply(ack, { ok: false, error: 'Unauthorized seat.' });
    }
    const result = roomManager.removeBot({ roomCode, playerId, botId });
    reply(ack, result);
    if (result.ok) {
      const room = roomManager.rooms.get(roomManager.normalizeCode(roomCode));
      if (room) roomManager.broadcastRoomState(io, room);
    }
  });

  socket.on('room:update_settings', (payload, ack) => {
    const { roomCode, playerId, settings } = payload ?? {};
    if (!roomManager.verifyPlayerSocket(roomCode, playerId, socket.id)) {
      return reply(ack, { ok: false, error: 'Unauthorized seat.' });
    }
    const result = roomManager.updateSettings({ roomCode, playerId, settings });
    reply(ack, result);
    if (result.ok) {
      const room = roomManager.rooms.get(roomManager.normalizeCode(roomCode));
      if (room) roomManager.broadcastRoomState(io, room);
    }
  });

  socket.on('room:start', (payload, ack) => {
    const { roomCode, playerId } = payload ?? {};
    if (!roomManager.verifyPlayerSocket(roomCode, playerId, socket.id)) {
      return reply(ack, { ok: false, error: 'Unauthorized seat.' });
    }
    const result = roomManager.startGame({ roomCode, playerId });
    if (!result.ok) {
      return reply(ack, result);
    }
    reply(ack, { ok: true });
    roomManager.broadcastRoomState(io, result.room);
    roomManager.broadcastGameState(io, result.room);
    roomManager.scheduleBotTurnIfNeeded(io, result.room);
  });

  socket.on('room:next_round', (payload, ack) => {
    const { roomCode, playerId } = payload ?? {};
    if (!roomManager.verifyPlayerSocket(roomCode, playerId, socket.id)) {
      return reply(ack, { ok: false, error: 'Unauthorized seat.' });
    }
    const result = roomManager.nextRound({ roomCode, playerId });
    if (!result.ok) {
      return reply(ack, result);
    }
    reply(ack, { ok: true });
    roomManager.broadcastRoomState(io, result.room);
    roomManager.broadcastGameState(io, result.room);
    roomManager.scheduleBotTurnIfNeeded(io, result.room);
  });

  socket.on('room:reset_lobby', (payload, ack) => {
    const { roomCode, playerId } = payload ?? {};
    if (!roomManager.verifyPlayerSocket(roomCode, playerId, socket.id)) {
      return reply(ack, { ok: false, error: 'Unauthorized seat.' });
    }
    const result = roomManager.resetToLobby({ roomCode, playerId });
    if (!result.ok) {
      return reply(ack, result);
    }
    reply(ack, { ok: true });
    roomManager.broadcastRoomState(io, result.room);
  });

  const handleRummyEvent = (action) => (payload, ack) => {
    const { roomCode, playerId } = payload ?? {};
    if (!roomManager.verifyPlayerSocket(roomCode, playerId, socket.id)) {
      return reply(ack, { ok: false, error: 'Unauthorized seat.' });
    }
    const result = roomManager.handleRummyAction(action, payload);
    if (!result.ok) {
      return reply(ack, {
        ok: false,
        error: result.error,
        groupResults: result.groupResults,
      });
    }
    reply(ack, { ok: true });
    roomManager.broadcastRoomState(io, result.room);
    roomManager.broadcastGameState(io, result.room);
    roomManager.scheduleBotTurnIfNeeded(io, result.room);
  };

  socket.on('rummy:draw_closed', handleRummyEvent('draw_closed'));
  socket.on('rummy:draw_open', handleRummyEvent('draw_open'));
  socket.on('rummy:discard', handleRummyEvent('discard'));
  socket.on('rummy:declare', handleRummyEvent('declare'));

  const handleCourtEvent = (action) => (payload, ack) => {
    const { roomCode, playerId } = payload ?? {};
    if (!roomManager.verifyPlayerSocket(roomCode, playerId, socket.id)) {
      return reply(ack, { ok: false, error: 'Unauthorized seat.' });
    }
    const result = roomManager.handleCourtPieceAction(action, payload);
    if (!result.ok) {
      return reply(ack, { ok: false, error: result.error });
    }
    reply(ack, { ok: true });
    roomManager.broadcastRoomState(io, result.room);
    roomManager.broadcastGameState(io, result.room);
    if (result.trickCompleted) {
      roomManager.scheduleTrickResolutionIfNeeded(io, result.room);
    } else {
      roomManager.scheduleBotTurnIfNeeded(io, result.room);
    }
  };

  socket.on('court:select_trump', handleCourtEvent('select_trump'));
  socket.on('court:play_card', handleCourtEvent('play_card'));

  const handleBluffEvent = (action) => (payload, ack) => {
    const { roomCode, playerId } = payload ?? {};
    if (!roomManager.verifyPlayerSocket(roomCode, playerId, socket.id)) {
      return reply(ack, { ok: false, error: 'Unauthorized seat.' });
    }
    const result = roomManager.handleBluffAction(action, payload);
    if (!result.ok) {
      return reply(ack, { ok: false, error: result.error });
    }
    reply(ack, { ok: true });
    roomManager.broadcastRoomState(io, result.room);
    roomManager.broadcastGameState(io, result.room);
    if (result.revealStarted) {
      roomManager.scheduleBluffRevealIfNeeded(io, result.room);
    } else {
      roomManager.scheduleBotTurnIfNeeded(io, result.room);
    }
  };

  socket.on('bluff:play_cards', handleBluffEvent('play_cards'));
  socket.on('bluff:pass', handleBluffEvent('pass'));
  socket.on('bluff:call_bluff', handleBluffEvent('call_bluff'));

  socket.on('disconnect', (reason) => {
    console.log(`[socket] disconnected: ${socket.id} (${reason})`);
    const affectedRooms = roomManager.handleDisconnect(socket.id);
    for (const room of affectedRooms) {
      roomManager.broadcastRoomState(io, room);
      if (room.status === 'playing' && room.gameState) {
        roomManager.broadcastGameState(io, room);
      }
    }
  });
});

server.listen(PORT, () => {
  console.log(`Card game server listening on http://localhost:${PORT}`);
});
