import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, DoorOpen, Plus, RefreshCw, Users } from 'lucide-react';
import {
  MULTIPLAYER_GAMES,
  type GameRecommendation,
  type MultiplayerGameDefinition,
  type PlayerCountOption,
} from '../config/gameRegistry';
import { getSocket, pingServerHealth, SERVER_URL } from '../socket/socketClient';
import {
  loadRoomSession,
  loadSavedPlayerName,
  savePlayerName,
  saveRoomSession,
  type PublicRoomState,
} from '../socket/roomTypes';

const LIVE_GAME_IDS = new Set(['rummy', 'court-piece', 'bluff']);

const PLAYER_COUNT_OPTIONS: { value: PlayerCountOption; label: string; sublabel: string }[] = [
  { value: '2', label: '2', sublabel: '1v1 duel' },
  { value: '3', label: '3', sublabel: 'Trio table' },
  { value: '4', label: '4', sublabel: '2v2 or quartet' },
  { value: '5-6', label: '5–6', sublabel: 'Party group' },
  { value: 'any', label: 'Any', sublabel: 'Show all' },
];

type ServerConnectionState = 'waking' | 'connected' | 'error';

function getBadgeClasses(tone: GameRecommendation['badgeTone']): string {
  switch (tone) {
    case 'best':
      return 'bg-[#d4a24c] text-[#161513] font-medium';
    case 'great':
      return 'bg-[#262421] text-[#efe9de] border border-[#efe9de]/12';
    case 'variant':
      return 'bg-[#262421] text-[#aaa398] border border-[#efe9de]/8';
    case 'disabled':
      return 'bg-[#161513] text-[#8a847a] border border-[#efe9de]/6';
    case 'neutral':
    default:
      return 'bg-[#262421] text-[#aaa398] border border-[#efe9de]/8';
  }
}

export function MultiplayerPage() {
  const navigate = useNavigate();
  const [playerCount, setPlayerCount] = useState<PlayerCountOption>('2');
  const [serverState, setServerState] = useState<ServerConnectionState>('waking');
  const [statusMessage, setStatusMessage] = useState<string>(
    'Waking up game server (~30s)...'
  );
  const [selectedGame, setSelectedGame] = useState<MultiplayerGameDefinition | null>(
    MULTIPLAYER_GAMES.find((g) => g.id === 'rummy') ?? null
  );
  const [retryToken, setRetryToken] = useState(0);

  // Room Create / Join state
  const [playerName, setPlayerName] = useState<string>(() => loadSavedPlayerName());
  const [maxSeats, setMaxSeats] = useState<number>(2);
  const [allowWildOpenDraw, setAllowWildOpenDraw] = useState<boolean>(false);
  const [joinCode, setJoinCode] = useState<string>('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [submittingAction, setSubmittingAction] = useState<'create' | 'join' | null>(null);

  const existingSession = loadRoomSession();

  useEffect(() => {
    if (playerCount === '2') setMaxSeats(2);
    else if (playerCount === '3') setMaxSeats(3);
    else if (playerCount === '4') setMaxSeats(4);
    else if (playerCount === '5-6') setMaxSeats(6);
  }, [playerCount]);

  useEffect(() => {
    if (selectedGame && selectedGame.id !== 'bluff' && maxSeats > 4) {
      setMaxSeats(4);
    }
  }, [selectedGame, maxSeats]);

  useEffect(() => {
    const controller = new AbortController();
    const socket = getSocket();
    let mounted = true;

    setServerState('waking');
    setStatusMessage('Waking up game server (~30s)...');

    const onConnect = () => {
      if (!mounted) return;
      setServerState('connected');
      setStatusMessage(`Connected to game server at ${SERVER_URL}`);
    };

    const onConnectError = () => {
      if (!mounted) return;
      setServerState((prev) => (prev === 'connected' ? 'error' : prev));
    };

    const onReconnectFailed = () => {
      if (!mounted) return;
      setServerState('error');
      setStatusMessage(
        `Unable to reach game server at ${SERVER_URL}. Start the server locally or retry.`
      );
    };

    socket.on('connect', onConnect);
    socket.on('connect_error', onConnectError);
    socket.io.on('reconnect_failed', onReconnectFailed);

    if (socket.connected) {
      onConnect();
    } else {
      pingServerHealth(controller.signal)
        .then(() => {
          if (!mounted) return;
          setStatusMessage('Server awake — opening real-time connection...');
          if (!socket.connected) {
            socket.connect();
          }
        })
        .catch((err: unknown) => {
          if (!mounted || (err instanceof Error && err.name === 'AbortError')) return;
          setServerState('error');
          setStatusMessage(
            `Unable to reach game server at ${SERVER_URL}. Start the server locally or retry.`
          );
        });
    }

    return () => {
      mounted = false;
      controller.abort();
      socket.off('connect', onConnect);
      socket.off('connect_error', onConnectError);
      socket.io.off('reconnect_failed', onReconnectFailed);
    };
  }, [retryToken]);

  const sortedGames = [...MULTIPLAYER_GAMES]
    .map((game) => ({
      game,
      recommendation: game.getRecommendation(playerCount),
    }))
    .sort((a, b) => a.recommendation.priority - b.recommendation.priority);

  const statusDotColor =
    serverState === 'connected'
      ? 'bg-[#4cc38a]'
      : serverState === 'error'
        ? 'bg-[#e5484d]'
        : 'bg-[#d4a24c]';

  const handleCreateRoom = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedGame || !LIVE_GAME_IDS.has(selectedGame.id)) return;
    if (serverState !== 'connected') {
      setActionError('Wait for the server connection before creating a room.');
      return;
    }

    const trimmedName = playerName.trim();
    if (!trimmedName) {
      setActionError('Enter your display name first.');
      return;
    }

    setActionError(null);
    setSubmittingAction('create');
    savePlayerName(trimmedName);

    const socket = getSocket();
    socket.emit(
      'room:create',
      {
        playerName: trimmedName,
        gameType: selectedGame.id,
        maxPlayers: maxSeats,
        settings: { allowWildOpenDraw },
      },
      (res: {
        ok: boolean;
        error?: string;
        roomCode?: string;
        playerId?: string;
        room?: PublicRoomState;
      }) => {
        setSubmittingAction(null);
        if (!res?.ok || !res.roomCode || !res.playerId) {
          setActionError(res?.error || 'Could not create room.');
          return;
        }
        saveRoomSession({
          roomCode: res.roomCode,
          playerId: res.playerId,
          playerName: trimmedName,
        });
        navigate(`/multiplayer/room/${res.roomCode}`);
      }
    );
  };

  const handleJoinRoom = (e: FormEvent) => {
    e.preventDefault();
    if (serverState !== 'connected') {
      setActionError('Wait for the server connection before joining a room.');
      return;
    }

    const trimmedName = playerName.trim();
    const cleanedCode = joinCode.trim().toUpperCase();

    if (!trimmedName) {
      setActionError('Enter your display name first.');
      return;
    }
    if (cleanedCode.length !== 4) {
      setActionError('Enter a valid 4-character room code (e.g. K7QX).');
      return;
    }

    setActionError(null);
    setSubmittingAction('join');
    savePlayerName(trimmedName);

    const socket = getSocket();
    socket.emit(
      'room:join',
      { roomCode: cleanedCode, playerName: trimmedName },
      (res: {
        ok: boolean;
        error?: string;
        roomCode?: string;
        playerId?: string;
      }) => {
        setSubmittingAction(null);
        if (!res?.ok || !res.roomCode || !res.playerId) {
          setActionError(res?.error || 'Could not join room.');
          return;
        }
        saveRoomSession({
          roomCode: res.roomCode,
          playerId: res.playerId,
          playerName: trimmedName,
        });
        navigate(`/multiplayer/room/${res.roomCode}`);
      }
    );
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-medium tracking-[-0.015em] text-[#efe9de]">
            Multiplayer setup
          </h1>
          <p className="mt-2 text-sm text-[#aaa398]">
            Choose a group size, open a room for Court Piece, Rummy, or Bluff, or join with a
            4-character code
          </p>
        </div>

        {existingSession && (
          <Link
            to={`/multiplayer/room/${existingSession.roomCode}`}
            className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-[#d4a24c]/50 bg-[#262421] px-4 text-sm font-medium text-[#e2b668] transition-colors duration-150 hover:bg-[#2f2c28]"
          >
            <span>Resume room {existingSession.roomCode}</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
          </Link>
        )}
      </div>

      {/* Server Connection Status */}
      <div
        role="status"
        aria-live="polite"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#efe9de]/8 bg-[#1c1a18] px-4 py-3 text-sm text-[#aaa398]"
      >
        <div className="flex items-center gap-2.5">
          <span className={`h-2 w-2 rounded-full ${statusDotColor}`} />
          <span>{statusMessage}</span>
        </div>

        {serverState === 'error' && (
          <button
            type="button"
            onClick={() => setRetryToken((t) => t + 1)}
            className="inline-flex h-8 items-center gap-2 rounded-lg border border-[#efe9de]/10 bg-[#262421] px-3 text-xs font-medium text-[#efe9de] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#2f2c28] cursor-pointer"
          >
            <RefreshCw className="h-4 w-4 text-[#8a847a]" strokeWidth={1.5} />
            Retry
          </button>
        )}
      </div>

      {/* Player Count Selector */}
      <section className="rounded-2xl border border-[#efe9de]/8 bg-[#1c1a18] p-6">
        <div className="mb-4 flex items-center gap-2">
          <Users className="h-4 w-4 text-[#8a847a]" strokeWidth={1.5} />
          <h2 className="text-base font-medium text-[#efe9de]">Player count</h2>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {PLAYER_COUNT_OPTIONS.map((option) => {
            const active = playerCount === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  setPlayerCount(option.value);
                  if (option.value === '5-6' && selectedGame && selectedGame.maxPlayers < 5) {
                    setSelectedGame(MULTIPLAYER_GAMES.find((g) => g.id === 'bluff') ?? null);
                  }
                }}
                aria-pressed={active}
                className={`flex flex-col items-center justify-center rounded-xl border px-3 py-3 text-center transition-colors duration-150 cursor-pointer ${
                  active
                    ? 'border-[#d4a24c] bg-[#262421] text-[#efe9de]'
                    : 'border-[#efe9de]/8 bg-[#161513] text-[#aaa398] hover:border-[#efe9de]/16 hover:text-[#efe9de]'
                }`}
              >
                <span className="font-mono text-lg font-medium tabular-nums">{option.label}</span>
                <span className="mt-0.5 text-xs text-[#8a847a]">{option.sublabel}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recommendations */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-medium text-[#efe9de]">Recommended games</h2>
          <span className="font-mono text-xs tabular-nums text-[#8a847a]">
            {playerCount === 'any' ? 'All group sizes' : `${playerCount} players`}
          </span>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {sortedGames.map(({ game, recommendation }) => {
            const isBest = recommendation.badgeTone === 'best';
            const isDisabled = recommendation.disabled;
            const isSelected = selectedGame?.id === game.id;
            const isLive = LIVE_GAME_IDS.has(game.id);

            return (
              <div
                key={game.id}
                title={recommendation.disabledTooltip}
                className={`flex flex-col justify-between rounded-2xl border p-6 transition-colors duration-150 ${
                  isDisabled
                    ? 'border-[#efe9de]/6 bg-[#161513] opacity-55'
                    : isSelected
                      ? 'border-[#d4a24c] bg-[#262421]'
                      : isBest
                        ? 'border-[#d4a24c]/45 bg-[#1c1a18]'
                        : 'border-[#efe9de]/8 bg-[#1c1a18] hover:border-[#efe9de]/16'
                }`}
              >
                <div>
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    {recommendation.badge && (
                      <span
                        className={`rounded-md px-2.5 py-1 text-xs ${getBadgeClasses(
                          recommendation.badgeTone
                        )}`}
                      >
                        {recommendation.badge}
                      </span>
                    )}
                    <span className="font-mono text-xs tabular-nums text-[#8a847a]">
                      {game.playerRange}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-medium text-[#efe9de]">{game.title}</h3>
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#efe9de]/8 bg-[#262421] px-2 py-0.5 font-mono text-xs text-[#aaa398]">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isLive ? 'bg-[#4cc38a]' : 'bg-[#8a847a]'
                        }`}
                      />
                      {isLive ? 'Live' : 'Soon'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#8a847a]">{game.subtitle}</p>

                  <p className="mt-3 text-sm leading-relaxed text-[#aaa398]">{game.summary}</p>
                  <p className="mt-3 rounded-lg border border-[#efe9de]/6 bg-[#161513] px-3 py-2 text-xs text-[#aaa398]">
                    {recommendation.note}
                  </p>
                </div>

                <div className="mt-6 border-t border-[#efe9de]/8 pt-4">
                  <button
                    type="button"
                    disabled={isDisabled}
                    title={recommendation.disabledTooltip}
                    onClick={() => {
                      setSelectedGame(game);
                      setActionError(null);
                    }}
                    className={`h-10 w-full rounded-[10px] px-4 text-sm font-medium transition-colors duration-150 ${
                      isDisabled
                        ? 'cursor-not-allowed bg-[#262421] text-[#8a847a]'
                        : isBest || isSelected
                          ? 'bg-[#d4a24c] text-[#161513] hover:bg-[#dfb363] cursor-pointer'
                          : 'border border-[#efe9de]/10 bg-[#262421] text-[#efe9de] hover:bg-[#2f2c28] cursor-pointer'
                    }`}
                  >
                    {isDisabled
                      ? 'Max 4 players'
                      : isSelected
                        ? `Selected: ${game.title}`
                        : `Select ${game.title}`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Room Creation & Joining */}
      <section className="rounded-2xl border border-[#efe9de]/10 bg-[#1c1a18] p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-medium text-[#efe9de]">
              {selectedGame ? `${selectedGame.title} room lobby` : 'Open or join a table'}
            </h2>
            <p className="mt-0.5 text-sm text-[#aaa398]">
              Create a 4-character invite code or enter a friend&apos;s room code
            </p>
          </div>
          <div className="w-full sm:w-64">
            <label htmlFor="mp-player-name" className="block text-xs text-[#8a847a] mb-1.5">
              Your display name
            </label>
            <input
              id="mp-player-name"
              type="text"
              maxLength={20}
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="e.g. Aarav"
              className="h-10 w-full rounded-[10px] border border-[#efe9de]/12 bg-[#161513] px-3 text-sm text-[#efe9de] placeholder:text-[#8a847a] focus:border-[#d4a24c] focus:outline-none"
            />
          </div>
        </div>

        {actionError && (
          <div
            role="alert"
            className="rounded-xl border border-[#e5484d]/35 bg-[#e5484d]/10 px-4 py-3 text-sm text-[#ffb4b6]"
          >
            {actionError}
          </div>
        )}

        <div className="grid gap-6 md:grid-cols-2">
          {/* Create Room */}
          <form
            onSubmit={handleCreateRoom}
            className="flex flex-col justify-between rounded-xl border border-[#efe9de]/8 bg-[#161513] p-5 space-y-4"
          >
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-[#efe9de]">
                <Plus className="h-4 w-4 text-[#d4a24c]" strokeWidth={1.5} />
                <h3 className="text-base font-medium">Create a new room</h3>
              </div>

              {selectedGame && !LIVE_GAME_IDS.has(selectedGame.id) ? (
                <p className="rounded-lg border border-[#efe9de]/8 bg-[#1c1a18] px-3.5 py-3 text-xs text-[#aaa398]">
                  <strong className="text-[#efe9de]">{selectedGame.title}</strong> is queued next.
                  Select <strong className="text-[#d4a24c]">Court Piece (Rung)</strong> or{' '}
                  <strong className="text-[#d4a24c]">Rummy</strong> above to host a live table right
                  now.
                </p>
              ) : (
                <>
                  <div>
                    <span className="block text-xs text-[#8a847a] mb-2">Table size (seats)</span>
                    <div
                      className={`grid gap-2 ${
                        selectedGame?.id === 'bluff' ? 'grid-cols-5' : 'grid-cols-3'
                      }`}
                    >
                      {(selectedGame?.id === 'bluff' ? [2, 3, 4, 5, 6] : [2, 3, 4]).map(
                        (seats) => (
                          <button
                            key={seats}
                            type="button"
                            onClick={() => setMaxSeats(seats)}
                            className={`h-9 rounded-lg border font-mono text-xs font-medium tabular-nums transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4a24c]/70 cursor-pointer ${
                              maxSeats === seats
                                ? 'border-[#d4a24c] bg-[#262421] text-[#e2b668]'
                                : 'border-[#efe9de]/10 bg-[#1c1a18] text-[#aaa398] hover:text-[#efe9de]'
                            }`}
                          >
                            {selectedGame?.id === 'bluff' ? seats : `${seats} players`}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {selectedGame?.id === 'court-piece' ? (
                    <p className="rounded-lg border border-[#efe9de]/8 bg-[#1c1a18] px-4 py-3 text-xs leading-relaxed text-[#aaa398]">
                      {maxSeats === 4
                        ? '4-player 2v2 teams: opposite seats (1 & 3 vs 2 & 4) partner up; add AI bots in the lobby for any open seats'
                        : maxSeats === 3
                          ? '3-player cutthroat: solo race for tricks where 7 tricks clinches outright'
                          : '2-player 1v1: 13-card duel to 7 tricks (or add bots in the lobby for 2v2)'}
                    </p>
                  ) : selectedGame?.id === 'bluff' ? (
                    <p className="rounded-lg border border-[#efe9de]/8 bg-[#1c1a18] px-4 py-3 text-xs leading-relaxed text-[#aaa398]">
                      52 cards dealt evenly across {maxSeats} seats. Place 1–4 face-down cards,
                      pass to clear the pile, or call Bluff for a 3-second reveal
                    </p>
                  ) : (
                    <label className="flex items-start gap-2 text-xs text-[#aaa398] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowWildOpenDraw}
                        onChange={(e) => setAllowWildOpenDraw(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-[#efe9de]/20 bg-[#1c1a18] accent-[#d4a24c]"
                      />
                      <span>
                        Allow picking wild/printed jokers from the open discard pile (off by default)
                      </span>
                    </label>
                  )}
                </>
              )}
            </div>

            <button
              type="submit"
              disabled={
                serverState !== 'connected' ||
                submittingAction !== null ||
                !selectedGame ||
                !LIVE_GAME_IDS.has(selectedGame.id)
              }
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[10px] bg-[#d4a24c] px-4 text-sm font-medium text-[#161513] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#dfb363] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
            >
              {submittingAction === 'create'
                ? 'Creating room'
                : selectedGame && LIVE_GAME_IDS.has(selectedGame.id)
                  ? `Create ${
                      selectedGame.id === 'court-piece'
                        ? 'Court Piece'
                        : selectedGame.id === 'bluff'
                          ? 'Bluff'
                          : 'Rummy'
                    } room`
                  : 'Select a live game'}
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </form>

          {/* Join Room */}
          <form
            onSubmit={handleJoinRoom}
            className="flex flex-col justify-between rounded-xl border border-[#efe9de]/8 bg-[#161513] p-5 space-y-4"
          >
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-[#efe9de]">
                <DoorOpen className="h-4 w-4 text-[#d4a24c]" strokeWidth={1.5} />
                <h3 className="text-base font-medium">Join with room code</h3>
              </div>

              <div>
                <label htmlFor="mp-room-code" className="block text-xs text-[#8a847a] mb-2">
                  4-character invite code
                </label>
                <input
                  id="mp-room-code"
                  type="text"
                  maxLength={4}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="K7QX"
                  className="h-11 w-full rounded-[10px] border border-[#efe9de]/12 bg-[#1c1a18] px-3.5 font-mono text-lg tracking-[0.25em] uppercase text-[#efe9de] placeholder:tracking-normal placeholder:text-sm placeholder:text-[#8a847a] focus:border-[#d4a24c] focus:outline-none"
                />
              </div>

              <p className="text-xs leading-relaxed text-[#8a847a]">
                Or open a direct invite link shared by your host. Your seat and cards auto-restore
                if you refresh.
              </p>
            </div>

            <button
              type="submit"
              disabled={serverState !== 'connected' || submittingAction !== null}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[10px] border border-[#efe9de]/12 bg-[#262421] px-4 text-sm font-medium text-[#efe9de] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#2f2c28] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
            >
              {submittingAction === 'join' ? 'Joining' : 'Join room'}
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
