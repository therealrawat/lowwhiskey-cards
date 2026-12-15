import { randomInt, randomUUID } from 'node:crypto';
import {
  createRummyRound,
  declareHand,
  discardCard,
  drawFromClosedDeck,
  drawFromOpenPile,
  performBotStep,
  sanitizeRummyState,
} from './games/rummy.js';
import {
  createCourtPieceRound,
  performCourtPieceBotStep,
  playTrickCard,
  resolveTrickPause,
  sanitizeCourtPieceState,
  selectTrumpSuit,
} from './games/courtPiece.js';
import {
  callBluff,
  createBluffRound,
  passBluffTurn,
  performBluffBotStep,
  playBluffCards,
  resolveBluffReveal,
  sanitizeBluffState,
} from './games/bluff.js';

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BOT_NAMES = ['Bot Rhea', 'Bot Kabir', 'Bot Tara', 'Bot Dev', 'Bot Zara'];
const DISCONNECT_CLEANUP_MS = 10 * 60 * 1000;

function getMaxPlayersForGame(gameType) {
  return gameType === 'bluff' ? 6 : 4;
}

export class RoomManager {
  constructor() {
    this.rooms = new Map();
  }

  generateRoomCode() {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      let code = '';
      for (let i = 0; i < 4; i += 1) {
        code += ROOM_CODE_CHARS[randomInt(0, ROOM_CODE_CHARS.length)];
      }
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    throw new Error('Unable to generate unique room code.');
  }

  normalizeName(name) {
    const trimmed = String(name ?? '').trim().slice(0, 20);
    return trimmed || 'Player';
  }

  normalizeCode(code) {
    return String(code ?? '').trim().toUpperCase().slice(0, 4);
  }

  verifyPlayerSocket(roomCode, playerId, socketId) {
    const code = this.normalizeCode(roomCode);
    const room = this.rooms.get(code);
    if (!room) return false;
    const player = room.players.find((p) => p.id === playerId && !p.isBot);
    return Boolean(player && player.socketId === socketId);
  }

  getPublicRoom(room) {
    return {
      code: room.code,
      gameType: room.gameType,
      hostId: room.hostId,
      maxPlayers: room.maxPlayers,
      settings: { ...room.settings },
      status: room.status,
      roundNumber: room.roundNumber,
      players: [...room.players]
        .sort((a, b) => a.seatIndex - b.seatIndex)
        .map((p) => ({
          id: p.id,
          name: p.name,
          seatIndex: p.seatIndex,
          isConnected: p.isConnected,
          isBot: Boolean(p.isBot),
          score: p.score,
        })),
    };
  }

  clearCleanupTimer(room) {
    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }
  }

  clearBotTimer(room) {
    if (room.botTimer) {
      clearTimeout(room.botTimer);
      room.botTimer = null;
    }
  }

  clearTrickTimer(room) {
    if (room.trickTimer) {
      clearTimeout(room.trickTimer);
      room.trickTimer = null;
    }
  }

  clearRevealTimer(room) {
    if (room.revealTimer) {
      clearTimeout(room.revealTimer);
      room.revealTimer = null;
    }
  }

  clearGameTimers(room) {
    this.clearBotTimer(room);
    this.clearTrickTimer(room);
    this.clearRevealTimer(room);
  }

  scheduleCleanupIfEmpty(room) {
    this.clearCleanupTimer(room);
    const hasConnectedHuman = room.players.some((p) => !p.isBot && p.isConnected);
    if (!hasConnectedHuman) {
      room.cleanupTimer = setTimeout(() => {
        this.clearGameTimers(room);
        this.rooms.delete(room.code);
      }, DISCONNECT_CLEANUP_MS);
    }
  }

  recomputeSeats(room) {
    room.players.forEach((p, idx) => {
      p.seatIndex = idx;
    });
  }

  createRoom({ playerName, gameType = 'rummy', maxPlayers = 4, settings = {}, socketId }) {
    if (gameType !== 'rummy' && gameType !== 'court-piece' && gameType !== 'bluff') {
      return {
        ok: false,
        error: `Unsupported game type: ${gameType}.`,
      };
    }

    const maxAllowed = getMaxPlayersForGame(gameType);
    const clampedMax = Math.min(maxAllowed, Math.max(2, Number(maxPlayers) || 4));
    const code = this.generateRoomCode();
    const playerId = randomUUID();

    const hostPlayer = {
      id: playerId,
      name: this.normalizeName(playerName),
      seatIndex: 0,
      socketId,
      isConnected: true,
      isBot: false,
      score: 0,
    };

    const room = {
      code,
      gameType,
      hostId: playerId,
      maxPlayers: clampedMax,
      settings: {
        allowWildOpenDraw: Boolean(settings.allowWildOpenDraw),
      },
      status: 'waiting',
      roundNumber: 0,
      dealerSeatIndex: 0,
      players: [hostPlayer],
      gameState: null,
      botTimer: null,
      trickTimer: null,
      revealTimer: null,
      cleanupTimer: null,
    };

    this.rooms.set(code, room);

    return {
      ok: true,
      roomCode: code,
      playerId,
      room: this.getPublicRoom(room),
    };
  }

  joinRoom({ roomCode, playerName, socketId }) {
    const code = this.normalizeCode(roomCode);
    const room = this.rooms.get(code);

    if (!room) {
      return { ok: false, error: `Room "${code}" was not found.` };
    }

    if (room.status !== 'waiting') {
      return {
        ok: false,
        error: 'Game already in progress. Only seated players can reconnect.',
      };
    }

    if (room.players.length >= room.maxPlayers) {
      return { ok: false, error: `Room ${code} is full (${room.maxPlayers}/${room.maxPlayers}).` };
    }

    this.clearCleanupTimer(room);

    const playerId = randomUUID();
    const player = {
      id: playerId,
      name: this.normalizeName(playerName),
      seatIndex: room.players.length,
      socketId,
      isConnected: true,
      isBot: false,
      score: 0,
    };

    room.players.push(player);

    return {
      ok: true,
      roomCode: code,
      playerId,
      room: this.getPublicRoom(room),
    };
  }

  sanitizeStateForPlayer(room, targetPlayerId) {
    if (!room.gameState) return null;
    if (room.gameType === 'court-piece') {
      return sanitizeCourtPieceState(room.gameState, room.players, targetPlayerId, room.code);
    }
    if (room.gameType === 'bluff') {
      return sanitizeBluffState(room.gameState, room.players, targetPlayerId, room.code);
    }
    return sanitizeRummyState(room.gameState, room.players, targetPlayerId, room.code);
  }

  reconnectPlayer({ roomCode, playerId, playerName, socketId }) {
    const code = this.normalizeCode(roomCode);
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: `Room "${code}" no longer exists.` };
    }

    const player = room.players.find((p) => p.id === playerId && !p.isBot);
    if (!player) {
      return { ok: false, error: 'Seat session expired or not found in this room.' };
    }

    this.clearCleanupTimer(room);
    player.socketId = socketId;
    player.isConnected = true;
    if (playerName) {
      player.name = this.normalizeName(playerName);
    }

    return {
      ok: true,
      roomCode: code,
      playerId: player.id,
      room: this.getPublicRoom(room),
      gameState:
        room.status === 'playing' && room.gameState
          ? this.sanitizeStateForPlayer(room, player.id)
          : null,
    };
  }

  leaveRoom({ roomCode, playerId }) {
    const code = this.normalizeCode(roomCode);
    const room = this.rooms.get(code);
    if (!room) return { ok: false };

    const idx = room.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return { ok: false };

    if (room.status === 'waiting') {
      room.players.splice(idx, 1);
      this.recomputeSeats(room);

      const remainingHumans = room.players.filter((p) => !p.isBot);
      if (remainingHumans.length === 0) {
        this.clearGameTimers(room);
        this.clearCleanupTimer(room);
        this.rooms.delete(code);
        return { ok: true, deleted: true };
      }

      if (room.hostId === playerId) {
        room.hostId = remainingHumans[0].id;
      }

      return { ok: true, room: this.getPublicRoom(room) };
    }

    // During active game, keep seat intact for potential reconnection, mark disconnected
    room.players[idx].isConnected = false;
    room.players[idx].socketId = null;
    this.scheduleCleanupIfEmpty(room);

    return { ok: true, room: this.getPublicRoom(room) };
  }

  handleDisconnect(socketId) {
    const affectedRooms = [];

    for (const room of this.rooms.values()) {
      const player = room.players.find((p) => p.socketId === socketId);
      if (player) {
        player.isConnected = false;
        player.socketId = null;
        this.scheduleCleanupIfEmpty(room);
        affectedRooms.push(room);
      }
    }

    return affectedRooms;
  }

  addBot({ roomCode, playerId }) {
    const code = this.normalizeCode(roomCode);
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostId !== playerId) return { ok: false, error: 'Only the host can add bots.' };
    if (room.status !== 'waiting') return { ok: false, error: 'Cannot add bots after game starts.' };
    if (room.players.length >= room.maxPlayers) {
      return { ok: false, error: `Room is full (${room.maxPlayers}/${room.maxPlayers}).` };
    }

    const usedNames = new Set(room.players.map((p) => p.name));
    const botName =
      BOT_NAMES.find((n) => !usedNames.has(n)) ?? `Bot ${room.players.length + 1}`;

    room.players.push({
      id: `bot-${randomUUID()}`,
      name: botName,
      seatIndex: room.players.length,
      socketId: null,
      isConnected: true,
      isBot: true,
      score: 0,
    });

    return { ok: true, room: this.getPublicRoom(room) };
  }

  removeBot({ roomCode, playerId, botId }) {
    const code = this.normalizeCode(roomCode);
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostId !== playerId) return { ok: false, error: 'Only the host can remove bots.' };
    if (room.status !== 'waiting') return { ok: false, error: 'Cannot remove bots after game starts.' };

    const idx = room.players.findIndex((p) => p.id === botId && p.isBot);
    if (idx === -1) return { ok: false, error: 'Bot not found.' };

    room.players.splice(idx, 1);
    this.recomputeSeats(room);
    return { ok: true, room: this.getPublicRoom(room) };
  }

  updateSettings({ roomCode, playerId, settings }) {
    const code = this.normalizeCode(roomCode);
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostId !== playerId) return { ok: false, error: 'Only the host can update settings.' };
    if (room.status !== 'waiting') return { ok: false, error: 'Cannot change settings mid-game.' };

    if (typeof settings?.allowWildOpenDraw === 'boolean') {
      room.settings.allowWildOpenDraw = settings.allowWildOpenDraw;
    }

    if (typeof settings?.maxPlayers === 'number') {
      const maxAllowed = getMaxPlayersForGame(room.gameType);
      const nextMax = Math.min(maxAllowed, Math.max(2, settings.maxPlayers));
      if (nextMax >= room.players.length) {
        room.maxPlayers = nextMax;
      }
    }

    return { ok: true, room: this.getPublicRoom(room) };
  }

  startGame({ roomCode, playerId }) {
    const code = this.normalizeCode(roomCode);
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostId !== playerId) return { ok: false, error: 'Only the host can start the game.' };
    if (room.players.length < 2) {
      return { ok: false, error: 'Need at least 2 players (or a bot) to start the game.' };
    }

    this.clearGameTimers(room);
    room.status = 'playing';
    room.roundNumber = 1;
    room.dealerSeatIndex = 0;
    for (const p of room.players) {
      p.score = 0;
    }

    if (room.gameType === 'court-piece') {
      room.gameState = createCourtPieceRound(room.players, {
        roundNumber: 1,
        dealerSeatIndex: 0,
      });
    } else if (room.gameType === 'bluff') {
      room.gameState = createBluffRound(room.players, {
        roundNumber: 1,
        dealerSeatIndex: 0,
      });
    } else {
      room.gameState = createRummyRound(room.players, {
        roundNumber: 1,
        dealerSeatIndex: 0,
        allowWildOpenDraw: room.settings.allowWildOpenDraw,
      });
    }

    return { ok: true, room };
  }

  nextRound({ roomCode, playerId }) {
    const code = this.normalizeCode(roomCode);
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostId !== playerId) return { ok: false, error: 'Only the host can deal the next round.' };
    if (!room.gameState || room.gameState.status !== 'round_over') {
      return { ok: false, error: 'Current round is not over yet.' };
    }

    this.clearGameTimers(room);
    room.roundNumber += 1;
    room.dealerSeatIndex = (room.dealerSeatIndex + 1) % room.players.length;
    const scores = Object.fromEntries(room.players.map((p) => [p.id, p.score]));

    if (room.gameType === 'court-piece') {
      room.gameState = createCourtPieceRound(room.players, {
        roundNumber: room.roundNumber,
        dealerSeatIndex: room.dealerSeatIndex,
        scores,
      });
    } else if (room.gameType === 'bluff') {
      room.gameState = createBluffRound(room.players, {
        roundNumber: room.roundNumber,
        dealerSeatIndex: room.dealerSeatIndex,
        scores,
      });
    } else {
      room.gameState = createRummyRound(room.players, {
        roundNumber: room.roundNumber,
        dealerSeatIndex: room.dealerSeatIndex,
        allowWildOpenDraw: room.settings.allowWildOpenDraw,
        scores,
      });
    }

    return { ok: true, room };
  }

  resetToLobby({ roomCode, playerId }) {
    const code = this.normalizeCode(roomCode);
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostId !== playerId) return { ok: false, error: 'Only the host can return to lobby.' };

    this.clearGameTimers(room);
    room.status = 'waiting';
    room.roundNumber = 0;
    room.gameState = null;
    for (const p of room.players) {
      p.score = 0;
    }

    return { ok: true, room };
  }

  syncScoresFromGameState(room) {
    if (!room.gameState?.scores) return;
    for (const p of room.players) {
      if (typeof room.gameState.scores[p.id] === 'number') {
        p.score = room.gameState.scores[p.id];
      }
    }
  }

  handleRummyAction(action, payload) {
    const code = this.normalizeCode(payload?.roomCode);
    const room = this.rooms.get(code);
    if (!room || room.status !== 'playing' || !room.gameState || room.gameType !== 'rummy') {
      return { ok: false, error: 'Active Rummy game not found.' };
    }

    const { playerId } = payload;
    let res;

    switch (action) {
      case 'draw_closed':
        res = drawFromClosedDeck(room.gameState, room.players, playerId);
        break;
      case 'draw_open':
        res = drawFromOpenPile(room.gameState, room.players, playerId);
        break;
      case 'discard':
        res = discardCard(room.gameState, room.players, playerId, payload.cardUid);
        break;
      case 'declare':
        res = declareHand(
          room.gameState,
          room.players,
          playerId,
          payload.finishCardUid,
          payload.groups
        );
        break;
      default:
        return { ok: false, error: 'Unknown action.' };
    }

    if (res.ok) {
      this.syncScoresFromGameState(room);
    }

    return { ...res, room };
  }

  handleCourtPieceAction(action, payload) {
    const code = this.normalizeCode(payload?.roomCode);
    const room = this.rooms.get(code);
    if (!room || room.status !== 'playing' || !room.gameState || room.gameType !== 'court-piece') {
      return { ok: false, error: 'Active Court Piece game not found.' };
    }

    const { playerId } = payload;
    let res;

    switch (action) {
      case 'select_trump':
        res = selectTrumpSuit(room.gameState, room.players, playerId, payload.suit);
        break;
      case 'play_card':
        res = playTrickCard(room.gameState, room.players, playerId, payload.cardUid);
        break;
      default:
        return { ok: false, error: 'Unknown Court Piece action.' };
    }

    if (res.ok) {
      this.syncScoresFromGameState(room);
    }

    return { ...res, room };
  }

  handleBluffAction(action, payload) {
    const code = this.normalizeCode(payload?.roomCode);
    const room = this.rooms.get(code);
    if (!room || room.status !== 'playing' || !room.gameState || room.gameType !== 'bluff') {
      return { ok: false, error: 'Active Bluff game not found.' };
    }

    const { playerId } = payload;
    let res;

    switch (action) {
      case 'play_cards':
        res = playBluffCards(
          room.gameState,
          room.players,
          playerId,
          payload.cardUids,
          payload.declaredRank
        );
        break;
      case 'pass':
        res = passBluffTurn(room.gameState, room.players, playerId);
        break;
      case 'call_bluff':
        res = callBluff(room.gameState, room.players, playerId);
        break;
      default:
        return { ok: false, error: 'Unknown Bluff action.' };
    }

    if (res.ok) {
      this.syncScoresFromGameState(room);
    }

    return { ...res, room };
  }

  broadcastRoomState(io, room) {
    io.to(room.code).emit('room:state', this.getPublicRoom(room));
  }

  broadcastGameState(io, room) {
    if (!room.gameState) return;
    for (const player of room.players) {
      if (player.isBot || !player.isConnected || !player.socketId) continue;
      const sanitized = this.sanitizeStateForPlayer(room, player.id);
      if (sanitized) {
        io.to(player.socketId).emit('game:state', sanitized);
      }
    }
  }

  scheduleTrickResolutionIfNeeded(io, room) {
    this.clearTrickTimer(room);
    if (
      room.status !== 'playing' ||
      room.gameType !== 'court-piece' ||
      !room.gameState ||
      room.gameState.phase !== 'trick_resolve'
    ) {
      return;
    }

    const delayMs = room.gameState.pendingRoundOver ? 1200 : 1500;
    room.trickTimer = setTimeout(() => {
      const liveRoom = this.rooms.get(room.code);
      if (
        !liveRoom ||
        liveRoom.status !== 'playing' ||
        liveRoom.gameType !== 'court-piece' ||
        !liveRoom.gameState
      ) {
        return;
      }

      const res = resolveTrickPause(liveRoom.gameState, liveRoom.players);
      if (res?.ok) {
        this.syncScoresFromGameState(liveRoom);
        this.broadcastRoomState(io, liveRoom);
        this.broadcastGameState(io, liveRoom);
        this.scheduleBotTurnIfNeeded(io, liveRoom);
      }
    }, delayMs);
  }

  scheduleBluffRevealIfNeeded(io, room) {
    this.clearRevealTimer(room);
    if (
      room.status !== 'playing' ||
      room.gameType !== 'bluff' ||
      !room.gameState ||
      room.gameState.phase !== 'bluff_reveal'
    ) {
      return;
    }

    room.revealTimer = setTimeout(() => {
      const liveRoom = this.rooms.get(room.code);
      if (
        !liveRoom ||
        liveRoom.status !== 'playing' ||
        liveRoom.gameType !== 'bluff' ||
        !liveRoom.gameState
      ) {
        return;
      }

      const res = resolveBluffReveal(liveRoom.gameState, liveRoom.players);
      if (res?.ok) {
        this.syncScoresFromGameState(liveRoom);
        this.broadcastRoomState(io, liveRoom);
        this.broadcastGameState(io, liveRoom);
        this.scheduleBotTurnIfNeeded(io, liveRoom);
      }
    }, 3000);
  }

  scheduleBotTurnIfNeeded(io, room) {
    this.clearBotTimer(room);
    if (room.status !== 'playing' || !room.gameState || room.gameState.status !== 'playing') {
      return;
    }
    if (room.gameType === 'court-piece' && room.gameState.phase === 'trick_resolve') {
      return;
    }
    if (room.gameType === 'bluff' && room.gameState.phase === 'bluff_reveal') {
      return;
    }

    const activePlayer = room.players.find((p) => p.id === room.gameState.activeTurnPlayerId);
    if (!activePlayer || !activePlayer.isBot) {
      return;
    }

    room.botTimer = setTimeout(() => {
      const liveRoom = this.rooms.get(room.code);
      if (!liveRoom || liveRoom.status !== 'playing' || !liveRoom.gameState) return;
      if (liveRoom.gameState.status !== 'playing') return;

      const res =
        liveRoom.gameType === 'court-piece'
          ? performCourtPieceBotStep(liveRoom.gameState, liveRoom.players, activePlayer.id)
          : liveRoom.gameType === 'bluff'
            ? performBluffBotStep(liveRoom.gameState, liveRoom.players, activePlayer.id)
            : performBotStep(liveRoom.gameState, liveRoom.players, activePlayer.id);

      if (res?.ok) {
        this.syncScoresFromGameState(liveRoom);
        this.broadcastRoomState(io, liveRoom);
        this.broadcastGameState(io, liveRoom);
        if (liveRoom.gameType === 'court-piece' && res.trickCompleted) {
          this.scheduleTrickResolutionIfNeeded(io, liveRoom);
        } else if (liveRoom.gameType === 'bluff' && res.revealStarted) {
          this.scheduleBluffRevealIfNeeded(io, liveRoom);
        } else {
          this.scheduleBotTurnIfNeeded(io, liveRoom);
        }
      }
    }, 850);
  }
}
