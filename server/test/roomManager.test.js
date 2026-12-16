import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomManager } from '../src/roomManager.js';

test('RoomManager handles create, join, bot, start, reconnect, and sanitized broadcast', () => {
  const manager = new RoomManager();

  const created = manager.createRoom({
    playerName: 'Priyanshu',
    gameType: 'rummy',
    maxPlayers: 3,
    settings: { allowWildOpenDraw: false },
    socketId: 'sock-1',
  });
  assert.equal(created.ok, true);
  assert.equal(created.roomCode.length, 4);

  const joined = manager.joinRoom({
    roomCode: created.roomCode,
    playerName: 'Maya',
    socketId: 'sock-2',
  });
  assert.equal(joined.ok, true);
  assert.equal(joined.room.players.length, 2);

  const botAdded = manager.addBot({
    roomCode: created.roomCode,
    playerId: created.playerId,
  });
  assert.equal(botAdded.ok, true);
  assert.equal(botAdded.room.players.length, 3);

  const started = manager.startGame({
    roomCode: created.roomCode,
    playerId: created.playerId,
  });
  assert.equal(started.ok, true);
  assert.equal(started.room.gameState.closedDeck.length, 106 - 1 - 39 - 1);

  // Verify socket binding security
  assert.equal(manager.verifyPlayerSocket(created.roomCode, created.playerId, 'sock-1'), true);
  assert.equal(manager.verifyPlayerSocket(created.roomCode, created.playerId, 'sock-2'), false);

  // Simulate disconnect + reconnect with a new socket ID
  const affected = manager.handleDisconnect('sock-2');
  assert.equal(affected.length, 1);

  const reconnected = manager.reconnectPlayer({
    roomCode: created.roomCode,
    playerId: joined.playerId,
    playerName: 'Maya',
    socketId: 'sock-2-new',
  });
  assert.equal(reconnected.ok, true);
  assert.equal(reconnected.gameState.myPlayerId, joined.playerId);
  assert.equal(reconnected.gameState.myHand.length, 13);
  assert.equal(reconnected.gameState.players.length, 3);
  // Ensure closedDeck and opponent hands are absent
  assert.equal('closedDeck' in reconnected.gameState.tableState, false);
  assert.equal('hands' in reconnected.gameState, false);

  // Clean up any timers
  manager.clearCleanupTimer(started.room);
  manager.clearBotTimer(started.room);
});
