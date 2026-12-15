import { useEffect, useState } from 'react';
import { RefreshCw, Users } from 'lucide-react';
import {
  MULTIPLAYER_GAMES,
  type GameRecommendation,
  type MultiplayerGameDefinition,
  type PlayerCountOption,
} from '../config/gameRegistry';
import { getSocket, pingServerHealth, SERVER_URL } from '../socket/socketClient';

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
  const [playerCount, setPlayerCount] = useState<PlayerCountOption>('4');
  const [serverState, setServerState] = useState<ServerConnectionState>('waking');
  const [statusMessage, setStatusMessage] = useState<string>(
    'Connecting to game server, waking up instance (~30s on first visit)'
  );
  const [selectedGame, setSelectedGame] = useState<MultiplayerGameDefinition | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const socket = getSocket();
    let mounted = true;

    setServerState('waking');
    setStatusMessage('Connecting to game server, waking up instance (~30s on first visit)');

    const onConnect = () => {
      if (!mounted) return;
      setServerState('connected');
      setStatusMessage(`Connected to game server at ${SERVER_URL}`);
    };

    const onConnectError = () => {
      if (!mounted) return;
      setServerState((prev) => (prev === 'connected' ? 'error' : prev));
    };

    socket.on('connect', onConnect);
    socket.on('connect_error', onConnectError);

    if (socket.connected) {
      onConnect();
    } else {
      pingServerHealth(controller.signal)
        .then(() => {
          if (!mounted) return;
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

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-medium tracking-[-0.015em] text-[#efe9de]">
          Multiplayer setup
        </h1>
        <p className="mt-2 text-sm text-[#aaa398]">
          Choose a group size to match the right table game before opening a room
        </p>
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
            className="inline-flex h-8 items-center gap-2 rounded-lg border border-[#efe9de]/10 bg-[#262421] px-3 text-xs font-medium text-[#efe9de] transition-colors duration-150 hover:bg-[#2f2c28] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#8a847a]" strokeWidth={1.5} />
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
                  setSelectedGame(null);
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

                  <h3 className="text-lg font-medium text-[#efe9de]">{game.title}</h3>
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
                    onClick={() => setSelectedGame(game)}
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

      {selectedGame && (
        <section className="rounded-2xl border border-[#d4a24c]/45 bg-[#1c1a18] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-medium text-[#efe9de]">{selectedGame.title}</h3>
              <p className="mt-1 text-sm text-[#aaa398]">
                Room creation, 4-character invite codes, and live seat management for{' '}
                {selectedGame.title} will be wired next.
              </p>
            </div>
            <span className="rounded-md border border-[#efe9de]/8 bg-[#262421] px-3 py-1.5 font-mono text-xs tabular-nums text-[#efe9de]">
              Players: {playerCount}
            </span>
          </div>
        </section>
      )}
    </div>
  );
}
