import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bot,
  Check,
  Copy,
  Crown,
  Link2,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  WifiOff,
} from 'lucide-react';
import { BluffTable } from '../games/bluff/BluffTable';
import { CourtPieceTable } from '../games/courtPiece/CourtPieceTable';
import { RummyTable } from '../games/rummy/RummyTable';
import { getSocket, pingServerHealth } from '../socket/socketClient';
import {
  clearRoomSession,
  loadRoomSession,
  loadSavedPlayerName,
  savePlayerName,
  saveRoomSession,
  type BluffRank,
  type CourtSuit,
  type MultiplayerGameState,
  type PublicRoomState,
} from '../socket/roomTypes';

type AckResult = { ok: boolean; error?: string };

function emitWithAck<T extends AckResult>(event: string, payload: unknown): Promise<T> {
  return new Promise((resolve) => {
    const socket = getSocket();
    socket.emit(event, payload, (res: T) => {
      resolve(res ?? ({ ok: false, error: 'No response from server.' } as T));
    });
  });
}

export function RoomPage() {
  const { roomCode: rawRoomCode = '' } = useParams();
  const roomCode = rawRoomCode.trim().toUpperCase();
  const navigate = useNavigate();

  const [session, setSession] = useState(() => loadRoomSession(roomCode));
  const [roomState, setRoomState] = useState<PublicRoomState | null>(null);
  const [gameState, setGameState] = useState<MultiplayerGameState | null>(null);

  const [connState, setConnState] = useState<'connecting' | 'connected' | 'error'>('connecting');
  const [joinName, setJoinName] = useState(() => loadSavedPlayerName());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  const attemptReconnect = useCallback(
    async (activeSession: { roomCode: string; playerId: string; playerName: string }) => {
      const res = await emitWithAck<
        AckResult & { room?: PublicRoomState; gameState?: MultiplayerGameState | null }
      >('room:reconnect', activeSession);

      if (!res.ok || !res.room) {
        clearRoomSession();
        setSession(null);
        setErrorMsg(res.error || 'Could not reconnect to this room.');
        return;
      }

      setErrorMsg(null);
      setRoomState(res.room);
      if (res.gameState) {
        setGameState(res.gameState);
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    const socket = getSocket();
    let mounted = true;

    const onConnect = () => {
      if (!mounted) return;
      setConnState('connected');
      const currentSession = loadRoomSession(roomCode);
      if (currentSession) {
        void attemptReconnect(currentSession);
      }
    };

    const onRoomState = (nextRoom: PublicRoomState) => {
      if (!mounted) return;
      if (nextRoom.code === roomCode) {
        setRoomState(nextRoom);
        if (nextRoom.status === 'waiting') {
          setGameState(null);
        }
      }
    };

    const onGameState = (nextGame: MultiplayerGameState) => {
      if (!mounted) return;
      if (nextGame.roomCode === roomCode) {
        setGameState(nextGame);
      }
    };

    const onConnectError = () => {
      if (!mounted) return;
      setConnState('error');
    };

    socket.on('connect', onConnect);
    socket.on('room:state', onRoomState);
    socket.on('game:state', onGameState);
    socket.on('connect_error', onConnectError);

    if (socket.connected) {
      onConnect();
    } else {
      setConnState('connecting');
      pingServerHealth(controller.signal)
        .then(() => {
          if (!mounted) return;
          if (!socket.connected) socket.connect();
        })
        .catch((err: unknown) => {
          if (!mounted || (err instanceof Error && err.name === 'AbortError')) return;
          setConnState('error');
        });
    }

    return () => {
      mounted = false;
      controller.abort();
      socket.off('connect', onConnect);
      socket.off('room:state', onRoomState);
      socket.off('game:state', onGameState);
      socket.off('connect_error', onConnectError);
    };
  }, [roomCode, attemptReconnect]);

  const handleJoinFromInvite = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = joinName.trim();
    if (!trimmed) {
      setErrorMsg('Enter your display name to join this table.');
      return;
    }

    setJoining(true);
    setErrorMsg(null);
    savePlayerName(trimmed);

    const res = await emitWithAck<
      AckResult & { roomCode?: string; playerId?: string; room?: PublicRoomState }
    >('room:join', {
      roomCode,
      playerName: trimmed,
    });

    setJoining(false);

    if (!res.ok || !res.playerId || !res.roomCode) {
      setErrorMsg(res.error || 'Unable to join room.');
      return;
    }

    const nextSession = {
      roomCode: res.roomCode,
      playerId: res.playerId,
      playerName: trimmed,
    };
    saveRoomSession(nextSession);
    setSession(nextSession);
    if (res.room) setRoomState(res.room);
  };

  const handleLeaveRoom = () => {
    if (session) {
      void emitWithAck('room:leave', {
        roomCode: session.roomCode,
        playerId: session.playerId,
      });
    }
    clearRoomSession();
    navigate('/multiplayer');
  };

  const handleCopy = async (type: 'code' | 'link') => {
    const text = type === 'code' ? roomCode : window.location.href;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  // Active Table View
  if (roomState?.status === 'playing' && gameState && session) {
    if (gameState.gameType === 'court-piece') {
      return (
        <CourtPieceTable
          gameState={gameState}
          hostId={roomState.hostId}
          onSelectTrump={(suit: CourtSuit) =>
            emitWithAck('court:select_trump', {
              roomCode,
              playerId: session.playerId,
              suit,
            })
          }
          onPlayCard={(cardUid) =>
            emitWithAck('court:play_card', {
              roomCode,
              playerId: session.playerId,
              cardUid,
            })
          }
          onNextRound={() =>
            emitWithAck('room:next_round', {
              roomCode,
              playerId: session.playerId,
            })
          }
          onBackToLobby={() =>
            emitWithAck('room:reset_lobby', {
              roomCode,
              playerId: session.playerId,
            })
          }
          onLeaveRoom={handleLeaveRoom}
        />
      );
    }

    if (gameState.gameType === 'bluff') {
      return (
        <BluffTable
          gameState={gameState}
          hostId={roomState.hostId}
          onPlayCards={(cardUids: string[], declaredRank?: BluffRank) =>
            emitWithAck('bluff:play_cards', {
              roomCode,
              playerId: session.playerId,
              cardUids,
              declaredRank,
            })
          }
          onPass={() =>
            emitWithAck('bluff:pass', {
              roomCode,
              playerId: session.playerId,
            })
          }
          onCallBluff={() =>
            emitWithAck('bluff:call_bluff', {
              roomCode,
              playerId: session.playerId,
            })
          }
          onNextRound={() =>
            emitWithAck('room:next_round', {
              roomCode,
              playerId: session.playerId,
            })
          }
          onBackToLobby={() =>
            emitWithAck('room:reset_lobby', {
              roomCode,
              playerId: session.playerId,
            })
          }
          onLeaveRoom={handleLeaveRoom}
        />
      );
    }

    return (
      <RummyTable
        gameState={gameState}
        hostId={roomState.hostId}
        onDrawClosed={() =>
          emitWithAck('rummy:draw_closed', {
            roomCode,
            playerId: session.playerId,
          })
        }
        onDrawOpen={() =>
          emitWithAck('rummy:draw_open', {
            roomCode,
            playerId: session.playerId,
          })
        }
        onDiscard={(cardUid) =>
          emitWithAck('rummy:discard', {
            roomCode,
            playerId: session.playerId,
            cardUid,
          })
        }
        onDeclare={(finishCardUid, groups) =>
          emitWithAck('rummy:declare', {
            roomCode,
            playerId: session.playerId,
            finishCardUid,
            groups,
          })
        }
        onNextRound={() =>
          emitWithAck('room:next_round', {
            roomCode,
            playerId: session.playerId,
          })
        }
        onBackToLobby={() =>
          emitWithAck('room:reset_lobby', {
            roomCode,
            playerId: session.playerId,
          })
        }
        onLeaveRoom={handleLeaveRoom}
      />
    );
  }

  // Lobby / Invite Join Wrapper
  const isHost = Boolean(session && roomState && roomState.hostId === session.playerId);
  const gameTitle =
    roomState?.gameType === 'court-piece'
      ? 'Court Piece (Rung)'
      : roomState?.gameType === 'bluff'
        ? 'Bluff (Cheat)'
        : 'Rummy';

  return (
    <div className="min-h-screen bg-[#161513] px-6 py-10 text-[#efe9de]">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between gap-4">
          <Link
            to="/multiplayer"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#efe9de]/10 bg-[#1c1a18] px-3 text-xs font-medium text-[#aaa398] transition-colors duration-150 hover:text-[#efe9de]"
          >
            <ArrowLeft className="h-4 w-4 text-[#8a847a]" strokeWidth={1.5} />
            Multiplayer setup
          </Link>

          <div className="flex items-center gap-2 text-xs text-[#aaa398]">
            <span
              className={`h-2 w-2 rounded-full ${
                connState === 'connected'
                  ? 'bg-[#4cc38a]'
                  : connState === 'error'
                    ? 'bg-[#e5484d]'
                    : 'bg-[#d4a24c]'
              }`}
            />
            <span>
              {connState === 'connected'
                ? 'Connected'
                : connState === 'error'
                  ? 'Server unreachable'
                  : 'Waking up game server (~30s)...'}
            </span>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-[#e5484d]/35 bg-[#e5484d]/10 px-4 py-3 text-sm text-[#ffb4b6]"
          >
            {errorMsg}
          </div>
        )}

        {/* Invite Join Prompt when no active session for this room */}
        {!session && (
          <form
            onSubmit={handleJoinFromInvite}
            className="rounded-2xl border border-[#efe9de]/10 bg-[#1c1a18] p-6 space-y-5"
          >
            <div>
              <span className="font-mono text-xs text-[#d4a24c]">Room {roomCode}</span>
              <h1 className="mt-1 text-2xl font-medium text-[#efe9de]">Join multiplayer table</h1>
              <p className="mt-1 text-sm text-[#aaa398]">
                Enter your display name to take a seat in room{' '}
                <strong className="font-mono font-medium text-[#efe9de]">{roomCode}</strong>
              </p>
            </div>

            <div>
              <label htmlFor="invite-player-name" className="block text-xs text-[#8a847a] mb-1.5">
                Display name
              </label>
              <input
                id="invite-player-name"
                type="text"
                maxLength={20}
                value={joinName}
                onChange={(e) => setJoinName(e.target.value)}
                placeholder="e.g. Maya"
                className="h-11 w-full rounded-[10px] border border-[#efe9de]/12 bg-[#161513] px-3.5 text-sm text-[#efe9de] placeholder:text-[#8a847a] focus:border-[#d4a24c] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={connState !== 'connected' || joining}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[10px] bg-[#d4a24c] px-4 text-sm font-medium text-[#161513] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#dfb363] active:scale-[0.98] disabled:opacity-45 cursor-pointer"
            >
              {joining ? 'Joining table' : `Join room ${roomCode}`}
            </button>
          </form>
        )}

        {/* Waiting Room Lobby */}
        {session && roomState && (
          <div className="space-y-6 rounded-2xl border border-[#efe9de]/10 bg-[#1c1a18] p-6">
            {/* Room Header & Invite Sharing */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#efe9de]/8 pb-5">
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="text-2xl font-medium text-[#efe9de]">{gameTitle} room</h1>
                  <span className="rounded-md border border-[#d4a24c]/40 bg-[#d4a24c]/15 px-2.5 py-0.5 font-mono text-sm font-medium tracking-[0.12em] text-[#e2b668]">
                    {roomState.code}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#aaa398]">
                  Share the code or invite link so friends can join from any device
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy('code')}
                  className="inline-flex h-9 items-center gap-2 rounded-[10px] border border-[#efe9de]/12 bg-[#262421] px-3 text-xs font-medium text-[#efe9de] transition-colors duration-150 hover:bg-[#2f2c28] cursor-pointer"
                >
                  {copiedType === 'code' ? (
                    <Check className="h-4 w-4 text-[#4cc38a]" strokeWidth={1.5} />
                  ) : (
                    <Copy className="h-4 w-4 text-[#8a847a]" strokeWidth={1.5} />
                  )}
                  {copiedType === 'code' ? 'Copied code' : 'Copy code'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy('link')}
                  className="inline-flex h-9 items-center gap-2 rounded-[10px] border border-[#efe9de]/12 bg-[#262421] px-3 text-xs font-medium text-[#efe9de] transition-colors duration-150 hover:bg-[#2f2c28] cursor-pointer"
                >
                  {copiedType === 'link' ? (
                    <Check className="h-4 w-4 text-[#4cc38a]" strokeWidth={1.5} />
                  ) : (
                    <Link2 className="h-4 w-4 text-[#8a847a]" strokeWidth={1.5} />
                  )}
                  {copiedType === 'link' ? 'Copied link' : 'Copy invite link'}
                </button>
              </div>
            </div>

            {/* Seated Players */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-medium text-[#efe9de]">
                  <Users className="h-4 w-4 text-[#8a847a]" strokeWidth={1.5} />
                  <span className="tabular-nums">
                    Seats ({roomState.players.length}/{roomState.maxPlayers})
                  </span>
                </div>

                {isHost && roomState.players.length < roomState.maxPlayers && (
                  <button
                    type="button"
                    onClick={() =>
                      void emitWithAck('room:add_bot', {
                        roomCode,
                        playerId: session.playerId,
                      }).then((r) => {
                        if (!r.ok && r.error) setErrorMsg(r.error);
                      })
                    }
                    className="inline-flex h-8 items-center gap-2 rounded-lg border border-[#efe9de]/12 bg-[#262421] px-3 text-xs font-medium text-[#e2b668] transition-colors duration-150 hover:bg-[#2f2c28] cursor-pointer"
                  >
                    <Plus className="h-4 w-4 text-[#d4a24c]" strokeWidth={1.5} />
                    Add AI bot
                  </button>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {Array.from({ length: roomState.maxPlayers }).map((_, seatIdx) => {
                  const player = roomState.players.find((p) => p.seatIndex === seatIdx);
                  if (!player) {
                    const teamTag =
                      roomState.gameType === 'court-piece' && roomState.maxPlayers === 4
                        ? seatIdx % 2 === 0
                          ? 'Team A'
                          : 'Team B'
                        : null;
                    return (
                      <div
                        key={seatIdx}
                        className="flex h-16 items-center justify-between rounded-xl border border-dashed border-[#efe9de]/10 bg-[#161513]/60 px-4 text-xs text-[#8a847a]"
                      >
                        <span>Seat {seatIdx + 1} — Waiting for player</span>
                        {teamTag && (
                          <span className="rounded border border-[#efe9de]/8 bg-[#1c1a18] px-2 py-0.5 font-mono text-xs text-[#aaa398]">
                            {teamTag}
                          </span>
                        )}
                      </div>
                    );
                  }

                  const isPlayerHost = player.id === roomState.hostId;
                  const isMe = player.id === session.playerId;
                  const teamTag =
                    roomState.gameType === 'court-piece' && roomState.maxPlayers === 4
                      ? seatIdx % 2 === 0
                        ? 'Team A'
                        : 'Team B'
                      : null;

                  return (
                    <div
                      key={player.id}
                      className={`flex h-16 items-center justify-between rounded-xl border px-4 ${
                        isMe
                          ? 'border-[#d4a24c]/50 bg-[#262421]'
                          : 'border-[#efe9de]/10 bg-[#161513]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            player.isConnected ? 'bg-[#4cc38a]' : 'bg-[#e5484d]'
                          }`}
                        />
                        <span className="truncate text-sm font-medium text-[#efe9de]">
                          {player.name}
                          {isMe ? ' (You)' : ''}
                        </span>
                        {teamTag && (
                          <span className="rounded border border-[#efe9de]/8 bg-[#262421] px-2 py-0.5 font-mono text-xs text-[#aaa398]">
                            {teamTag}
                          </span>
                        )}
                        {isPlayerHost && (
                          <span title="Host" className="inline-flex text-[#d4a24c]">
                            <Crown className="h-4 w-4" strokeWidth={1.5} />
                          </span>
                        )}
                        {player.isBot && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#efe9de]/8 bg-[#262421] px-2 py-0.5 font-mono text-xs text-[#aaa398]">
                            <Bot className="h-4 w-4 text-[#8a847a]" strokeWidth={1.5} />
                            Bot
                          </span>
                        )}
                        {!player.isConnected && !player.isBot && (
                          <WifiOff className="h-4 w-4 text-[#e5484d]" strokeWidth={1.5} />
                        )}
                      </div>

                      {isHost && player.isBot && (
                        <button
                          type="button"
                          onClick={() =>
                            void emitWithAck('room:remove_bot', {
                              roomCode,
                              playerId: session.playerId,
                              botId: player.id,
                            })
                          }
                          title="Remove bot"
                          className="rounded-lg p-1.5 text-[#8a847a] transition-colors duration-150 hover:bg-[#262421] hover:text-[#e5484d] cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Room Settings */}
            <div className="rounded-xl border border-[#efe9de]/8 bg-[#161513] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {roomState.gameType === 'court-piece' ? (
                  <p className="text-xs text-[#aaa398]">
                    {roomState.maxPlayers === 4
                      ? '2v2 partnerships: opposite seats (Team A: 1 & 3 vs Team B: 2 & 4), first to 7 tricks wins'
                      : roomState.maxPlayers === 3
                        ? '3-player cutthroat: solo race for tricks where 7 tricks clinches outright'
                        : '2-player 1v1: 13 cards each to 7 tricks (or set Seats to 4 and add bots for 2v2)'}
                  </p>
                ) : roomState.gameType === 'bluff' ? (
                  <p className="text-xs text-[#aaa398]">
                    2–6 players · Standard 52-card deck dealt evenly · Play 1–4 face-down cards,
                    pass to clear the pile, or call Bluff for a 3-second reveal
                  </p>
                ) : (
                  <label className="flex items-center gap-2.5 text-xs text-[#aaa398]">
                    <input
                      type="checkbox"
                      disabled={!isHost}
                      checked={roomState.settings.allowWildOpenDraw}
                      onChange={(e) =>
                        void emitWithAck('room:update_settings', {
                          roomCode,
                          playerId: session.playerId,
                          settings: { allowWildOpenDraw: e.target.checked },
                        })
                      }
                      className="h-4 w-4 rounded accent-[#d4a24c] disabled:opacity-50"
                    />
                    <span>Allow drawing wild/printed jokers from the Open Discard Pile</span>
                  </label>
                )}

                {isHost && (
                  <div className="flex items-center gap-2 text-xs text-[#8a847a]">
                    <span>Seats:</span>
                    {(roomState.gameType === 'bluff' ? [2, 3, 4, 5, 6] : [2, 3, 4]).map((n) => (
                      <button
                        key={n}
                        type="button"
                        disabled={n < roomState.players.length}
                        onClick={() =>
                          void emitWithAck('room:update_settings', {
                            roomCode,
                            playerId: session.playerId,
                            settings: { maxPlayers: n },
                          })
                        }
                        className={`h-8 w-8 rounded-lg border font-mono text-xs tabular-nums transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4a24c]/70 cursor-pointer ${
                          roomState.maxPlayers === n
                            ? 'border-[#d4a24c] bg-[#262421] text-[#e2b668]'
                            : 'border-[#efe9de]/10 bg-[#1c1a18] text-[#aaa398] hover:text-[#efe9de] disabled:cursor-not-allowed disabled:opacity-35'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Footer Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#efe9de]/8 pt-4">
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="h-10 rounded-[10px] border border-[#efe9de]/10 bg-[#262421] px-4 text-xs font-medium text-[#aaa398] hover:text-[#efe9de] cursor-pointer"
              >
                Leave room
              </button>

              {isHost ? (
                <button
                  type="button"
                  disabled={roomState.players.length < 2}
                  onClick={() =>
                    void emitWithAck('room:start', {
                      roomCode,
                      playerId: session.playerId,
                    }).then((r) => {
                      if (!r.ok && r.error) setErrorMsg(r.error);
                    })
                  }
                  className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-[#d4a24c] px-5 text-sm font-medium text-[#161513] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#dfb363] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                >
                  <Play className="h-4 w-4" strokeWidth={1.5} />
                  {roomState.players.length < 2
                    ? 'Need 2+ players (or add a bot)'
                    : `Deal & Start ${
                        roomState.gameType === 'court-piece'
                          ? 'Court Piece'
                          : roomState.gameType === 'bluff'
                            ? 'Bluff'
                            : 'Rummy'
                      }`}
                </button>
              ) : (
                <div className="inline-flex items-center gap-2 text-xs text-[#aaa398]">
                  <RefreshCw className="h-4 w-4 text-[#8a847a]" strokeWidth={1.5} />
                  <span>Waiting for host to deal</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
