import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { Card } from '../../components/Card';
import { DEFAULT_CARD_BACK } from '../../config/cardAssets';
import {
  loadSoundEnabled,
  playCardPlace,
  playCardShuffle,
  playCardSlide,
  playWinSound,
  preloadCardSounds,
  saveSoundEnabled,
} from '../../config/soundEffects';
import type {
  CourtPieceCard,
  CourtPieceGameState,
  CourtPiecePublicPlayer,
  CourtSuit,
  CourtTrickPlay,
} from '../../socket/roomTypes';
import {
  CourtPieceRoundResultModal,
  CourtPieceRulesModal,
  SUIT_META,
} from './CourtPieceModals';

interface CourtPieceTableProps {
  gameState: CourtPieceGameState;
  hostId: string;
  onSelectTrump: (suit: CourtSuit) => Promise<{ ok: boolean; error?: string }>;
  onPlayCard: (cardUid: string) => Promise<{ ok: boolean; error?: string }>;
  onNextRound: () => Promise<{ ok: boolean; error?: string }>;
  onBackToLobby: () => Promise<{ ok: boolean; error?: string }>;
  onLeaveRoom: () => void;
}

const SUIT_ORDER: CourtSuit[] = ['S', 'H', 'D', 'C'];
const RANK_ORDER = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const RANK_POWER = Object.fromEntries(RANK_ORDER.map((r, i) => [r, i + 2]));
const RESTING_SHADOW = '0 2px 6px rgba(0, 0, 0, 0.22)';
const LIFTED_SHADOW = '0 12px 24px rgba(0, 0, 0, 0.34), 0 4px 8px rgba(0, 0, 0, 0.2)';

function getCardSuit(code: string): CourtSuit {
  return code.slice(-1) as CourtSuit;
}

function getCardPower(code: string): number {
  return RANK_POWER[code.slice(0, -1)] ?? 0;
}

function getCurrentWinningPlayId(
  trick: CourtTrickPlay[],
  trumpSuit: CourtSuit | null
): string | null {
  if (trick.length === 0) return null;
  const ledSuit = getCardSuit(trick[0].card.code);
  const trumps = trumpSuit ? trick.filter((p) => getCardSuit(p.card.code) === trumpSuit) : [];
  const pool =
    trumps.length > 0 ? trumps : trick.filter((p) => getCardSuit(p.card.code) === ledSuit);

  let winner = pool[0];
  let bestPower = getCardPower(winner.card.code);
  for (let i = 1; i < pool.length; i += 1) {
    const power = getCardPower(pool[i].card.code);
    if (power > bestPower) {
      bestPower = power;
      winner = pool[i];
    }
  }
  return winner.playerId;
}

export function CourtPieceTable({
  gameState,
  hostId,
  onSelectTrump,
  onPlayCard,
  onNextRound,
  onBackToLobby,
  onLeaveRoom,
}: CourtPieceTableProps) {
  const {
    roomCode,
    roundNumber,
    status,
    myPlayerId,
    myHand,
    legalCardUids,
    players,
    tableState,
  } = gameState;

  const isHost = myPlayerId === hostId;
  const isMyTrumpCall =
    status === 'playing' &&
    tableState.phase === 'trump_selection' &&
    tableState.activeTurnPlayerId === myPlayerId;
  const isMyPlayTurn =
    status === 'playing' &&
    tableState.phase === 'playing' &&
    tableState.activeTurnPlayerId === myPlayerId;

  const [selectedCardUid, setSelectedCardUid] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => loadSoundEnabled());

  const prevRoundRef = useRef(roundNumber);
  const prevPhaseRef = useRef(tableState.phase);
  const prevTrickLenRef = useRef(tableState.currentTrick.length);
  const prevTurnRef = useRef(tableState.activeTurnPlayerId);

  useEffect(() => {
    preloadCardSounds();
  }, []);

  useEffect(() => {
    if (prevRoundRef.current !== roundNumber) {
      prevRoundRef.current = roundNumber;
      setSelectedCardUid(null);
      setActionError(null);
      playCardShuffle();
    }
  }, [roundNumber]);

  useEffect(() => {
    if (prevPhaseRef.current === 'trump_selection' && tableState.phase === 'playing') {
      playCardShuffle();
    }
    if (prevPhaseRef.current !== 'round_over' && status === 'round_over') {
      if (tableState.winnerIds.includes(myPlayerId)) {
        playWinSound();
      } else {
        playCardPlace();
      }
    }
    prevPhaseRef.current = tableState.phase;
  }, [tableState.phase, status, tableState.winnerIds, myPlayerId]);

  useEffect(() => {
    if (tableState.currentTrick.length > prevTrickLenRef.current) {
      playCardPlace();
    }
    prevTrickLenRef.current = tableState.currentTrick.length;
  }, [tableState.currentTrick.length]);

  useEffect(() => {
    if (prevTurnRef.current !== tableState.activeTurnPlayerId) {
      prevTurnRef.current = tableState.activeTurnPlayerId;
      if (tableState.activeTurnPlayerId === myPlayerId && status === 'playing') {
        playCardSlide();
      }
      setSelectedCardUid(null);
    }
  }, [tableState.activeTurnPlayerId, myPlayerId, status]);

  useEffect(() => {
    if (selectedCardUid && !myHand.some((c) => c.uid === selectedCardUid)) {
      setSelectedCardUid(null);
    }
  }, [myHand, selectedCardUid]);

  const me = useMemo(
    () => players.find((p) => p.id === myPlayerId),
    [players, myPlayerId]
  );

  const activePlayer = useMemo(
    () => players.find((p) => p.id === tableState.activeTurnPlayerId),
    [players, tableState.activeTurnPlayerId]
  );

  const trumpCaller = useMemo(
    () => players.find((p) => p.id === tableState.trumpCallerId),
    [players, tableState.trumpCallerId]
  );

  const legalSet = useMemo(() => new Set(legalCardUids), [legalCardUids]);

  const ledSuit =
    tableState.currentTrick.length > 0
      ? getCardSuit(tableState.currentTrick[0].card.code)
      : null;

  const hasLedSuitInHand = useMemo(() => {
    if (!ledSuit) return false;
    return myHand.some((c) => getCardSuit(c.code) === ledSuit);
  }, [myHand, ledSuit]);

  const currentWinningPlayerId = useMemo(
    () => getCurrentWinningPlayId(tableState.currentTrick, tableState.trumpSuit),
    [tableState.currentTrick, tableState.trumpSuit]
  );

  const sortedHand = useMemo(() => {
    const baseOrder: CourtSuit[] = ['S', 'H', 'C', 'D'];
    const suitRank = (s: CourtSuit) => {
      if (tableState.trumpSuit === s) return -1;
      return baseOrder.indexOf(s);
    };
    return [...myHand].sort((a, b) => {
      const sa = getCardSuit(a.code);
      const sb = getCardSuit(b.code);
      if (suitRank(sa) !== suitRank(sb)) return suitRank(sa) - suitRank(sb);
      return getCardPower(b.code) - getCardPower(a.code);
    });
  }, [myHand, tableState.trumpSuit]);

  const suitCountsInHand = useMemo(() => {
    const counts: Record<CourtSuit, number> = { S: 0, H: 0, D: 0, C: 0 };
    for (const c of myHand) {
      counts[getCardSuit(c.code)] += 1;
    }
    return counts;
  }, [myHand]);

  const playersByRelativeSeat = useMemo(() => {
    const mySeat = me?.seatIndex ?? 0;
    const n = players.length;
    return [...players].sort(
      (a, b) => ((a.seatIndex - mySeat + n) % n) - ((b.seatIndex - mySeat + n) % n)
    );
  }, [players, me?.seatIndex]);

  const trickPlayByPlayerId = useMemo(() => {
    return new Map<string, CourtTrickPlay>(
      tableState.currentTrick.map((play) => [play.playerId, play])
    );
  }, [tableState.currentTrick]);

  const leadPlayerId =
    tableState.currentTrick.length > 0 ? tableState.currentTrick[0].playerId : null;

  const runAction = async (fn: () => Promise<{ ok: boolean; error?: string }>) => {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    const res = await fn();
    setBusy(false);
    if (!res.ok && res.error) {
      setActionError(res.error);
    }
    return res;
  };

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    saveSoundEnabled(next);
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleCardClick = (card: CourtPieceCard) => {
    setActionError(null);
    if (!isMyPlayTurn) {
      return;
    }

    if (!legalSet.has(card.uid)) {
      if (ledSuit) {
        setActionError(`Must follow suit: play a ${SUIT_META[ledSuit].name} card`);
      }
      return;
    }

    if (selectedCardUid === card.uid) {
      void runAction(() => onPlayCard(card.uid)).then((res) => {
        if (res?.ok) {
          setSelectedCardUid(null);
        }
      });
    } else {
      setSelectedCardUid(card.uid);
      playCardSlide();
    }
  };

  const handlePlaySelected = () => {
    if (!isMyPlayTurn || !selectedCardUid) return;
    const uid = selectedCardUid;
    void runAction(() => onPlayCard(uid)).then((res) => {
      if (res?.ok) {
        setSelectedCardUid(null);
      }
    });
  };

  const renderTrickSlot = (player: CourtPiecePublicPlayer) => {
    const play = trickPlayByPlayerId.get(player.id);
    const isMe = player.id === myPlayerId;
    const isPartner = tableState.isTeamMode && !isMe && player.teamIndex === me?.teamIndex;
    const isTurn =
      status === 'playing' &&
      tableState.phase === 'playing' &&
      tableState.activeTurnPlayerId === player.id;
    const isWinner =
      play &&
      (tableState.phase === 'trick_resolve'
        ? tableState.lastTrick?.winnerId === player.id
        : currentWinningPlayerId === player.id);
    const isLead = leadPlayerId === player.id;

    return (
      <div
        key={player.id}
        className={`flex flex-col items-center gap-2 rounded-xl border p-3 transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isWinner && tableState.phase === 'trick_resolve'
            ? 'border-[#d4a24c]/70 bg-black/40'
            : isTurn
              ? 'border-white/30 bg-black/35'
              : 'border-white/10 bg-black/25'
        }`}
      >
        <div className="flex items-center gap-2 text-xs">
          <span className="max-w-28 truncate font-medium text-[#efe9de]">{player.name}</span>
          {isMe && <span className="text-[#aaa398]">(You)</span>}
          {isPartner && (
            <span className="rounded bg-white/10 px-2 py-0.5 text-xs text-[#efe9de]/85">
              Partner
            </span>
          )}
          {player.isBot && (
            <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-xs text-[#aaa398]">
              Bot
            </span>
          )}
          {!player.isConnected && !player.isBot && (
            <WifiOff className="h-4 w-4 text-[#e5484d]" strokeWidth={1.5} />
          )}
        </div>

        <div className="relative">
          {play ? (
            <div
              style={{ boxShadow: isWinner ? LIFTED_SHADOW : RESTING_SHADOW }}
              className={`w-16 sm:w-20 rounded-lg ${isWinner ? 'ring-1 ring-[#d4a24c]' : ''}`}
            >
              <Card cardId={play.card.code} size="fluid" />
            </div>
          ) : (
            <div className="w-16 sm:w-20">
              <Card cardId="EMPTY" empty size="fluid" />
            </div>
          )}

          {isWinner && (
            <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-[#161513] px-2 py-0.5 font-mono text-xs font-medium text-[#e2b668] border border-[#d4a24c]/40">
              {tableState.phase === 'trick_resolve' ? 'Won' : 'Winning'}
            </span>
          )}

          {isLead && !isWinner && (
            <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-[#161513]/90 px-2 py-0.5 font-mono text-xs text-[#aaa398] border border-white/10">
              Lead
            </span>
          )}
        </div>

        <div className="mt-1 flex items-center gap-2 font-mono text-xs tabular-nums text-[#efe9de]/70">
          <span>{player.tricksWon} tricks</span>
          {!isMe && (
            <>
              <span className="text-white/25">·</span>
              <span>{player.cardCount} left</span>
            </>
          )}
        </div>
      </div>
    );
  };

  const courtStreakTeam = useMemo(() => {
    const nonZero = tableState.tricksByTeam.filter((t) => t > 0);
    if (nonZero.length !== 1) return null;
    const count = nonZero[0];
    if (count < 4) return null;
    return {
      teamIndex: tableState.tricksByTeam.indexOf(count),
      count,
    };
  }, [tableState.tricksByTeam]);

  const turnStatusText = (() => {
    if (status === 'round_over') return 'Round complete';
    if (tableState.phase === 'trump_selection') {
      return isMyTrumpCall
        ? 'Your call — pick the Trump (Rung) suit'
        : `${trumpCaller?.name ?? 'Trump Caller'} is picking Trump`;
    }
    if (tableState.phase === 'trick_resolve') {
      return `${tableState.lastTrick?.winnerName ?? 'Winner'} won Trick ${
        tableState.lastTrick?.trickNumber ?? tableState.trickNumber
      }`;
    }
    if (isMyPlayTurn) {
      if (!ledSuit) return 'Your lead — play any card';
      if (hasLedSuitInHand) return `Your turn — follow ${SUIT_META[ledSuit].name}`;
      return `Your turn — void in ${SUIT_META[ledSuit].name}, play any card`;
    }
    return `${activePlayer?.name ?? 'Opponent'} to play`;
  })();

  return (
    <div
      style={{
        backgroundColor: '#234f32',
        backgroundImage:
          'radial-gradient(ellipse at center, rgba(46, 108, 67, 0.45) 0%, rgba(35, 79, 50, 0.92) 64%, rgba(21, 52, 32, 1) 100%)',
      }}
      className="relative flex min-h-dvh w-full flex-col justify-between overflow-x-hidden px-4 py-4 text-[#efe9de] select-none sm:px-6 sm:py-5"
    >
      {/* Top HUD */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex h-8 items-center gap-2 rounded-lg border border-white/15 bg-black/25 px-3 text-xs font-medium text-[#efe9de] backdrop-blur-xs transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-black/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4a24c]/70 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 text-[#efe9de]/75" strokeWidth={1.5} />
            <span>Leave</span>
          </button>

          <button
            type="button"
            onClick={handleCopyCode}
            title="Copy room code"
            className="inline-flex h-8 items-center gap-2 rounded-lg border border-white/15 bg-black/25 px-3 font-mono text-xs font-medium text-[#efe9de] backdrop-blur-xs transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-black/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4a24c]/70 cursor-pointer"
          >
            <span>Room {roomCode}</span>
            {copiedCode ? (
              <Check className="h-4 w-4 text-[#4cc38a]" strokeWidth={1.5} />
            ) : (
              <Copy className="h-4 w-4 text-[#efe9de]/70" strokeWidth={1.5} />
            )}
          </button>

          <button
            type="button"
            onClick={handleToggleSound}
            title={soundEnabled ? 'Mute sound' : 'Enable sound'}
            aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-black/25 text-[#efe9de] backdrop-blur-xs transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-black/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4a24c]/70 cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-[#efe9de]/80" strokeWidth={1.5} />
            ) : (
              <VolumeX className="h-4 w-4 text-[#efe9de]/60" strokeWidth={1.5} />
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowRules(true)}
            className="inline-flex h-8 items-center gap-2 rounded-lg border border-white/15 bg-black/25 px-3 text-xs font-medium text-[#efe9de] backdrop-blur-xs transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-black/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4a24c]/70 cursor-pointer"
          >
            <BookOpen className="h-4 w-4 text-[#efe9de]/75" strokeWidth={1.5} />
            <span className="hidden sm:inline">Rules</span>
          </button>
        </div>

        {/* Turn Status Pill */}
        <div
          className={`inline-flex h-8 items-center gap-2 rounded-full border px-4 text-xs font-medium backdrop-blur-xs ${
            isMyTrumpCall || isMyPlayTurn
              ? 'border-[#d4a24c]/70 bg-black/35 text-[#f0ca7d]'
              : 'border-white/15 bg-black/25 text-[#efe9de]'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              isMyTrumpCall || isMyPlayTurn ? 'bg-[#d4a24c]' : 'bg-white/40'
            }`}
          />
          <span>{turnStatusText}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
          {tableState.trumpSuit ? (
            <div
              className={`inline-flex h-8 items-center gap-2 rounded-lg border px-3 font-sans font-medium ${
                SUIT_META[tableState.trumpSuit].badgeBg
              }`}
            >
              <span className="text-sm leading-none">
                {SUIT_META[tableState.trumpSuit].symbol}
              </span>
              <span>Trump: {SUIT_META[tableState.trumpSuit].name}</span>
            </div>
          ) : (
            <div className="inline-flex h-8 items-center rounded-lg border border-white/15 bg-black/25 px-3 font-sans text-[#aaa398]">
              Trump: Pending
            </div>
          )}

          {tableState.trickNumber > 0 && (
            <div className="inline-flex h-8 items-center rounded-lg border border-white/15 bg-black/25 px-3 text-[#efe9de]">
              Trick {tableState.trickNumber}/13
            </div>
          )}

          <div className="inline-flex h-8 items-center rounded-lg border border-white/15 bg-black/25 px-3 text-[#efe9de]">
            Round {roundNumber}
          </div>
          <div className="inline-flex h-8 items-center rounded-lg border border-white/15 bg-black/25 px-3 text-[#efe9de]">
            {me?.score ?? 0} pts
          </div>
        </div>
      </header>

      {/* Team / Player Trick Progress Strip */}
      <section className="mx-auto mt-3 flex w-full max-w-5xl flex-wrap items-center justify-center gap-3">
        {tableState.isTeamMode ? (
          [0, 1].map((teamIdx) => {
            const teamPlayers = players.filter((p) => p.teamIndex === teamIdx);
            const isMyTeam = me?.teamIndex === teamIdx;
            const tricks = tableState.tricksByTeam[teamIdx] ?? 0;
            const isCourtThreat = courtStreakTeam?.teamIndex === teamIdx;

            return (
              <div
                key={teamIdx}
                className="flex flex-1 min-w-64 max-w-md items-center justify-between gap-4 rounded-xl border border-white/12 bg-black/25 px-4 py-3 backdrop-blur-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-[#efe9de]">
                      {teamIdx === 0 ? 'Team A' : 'Team B'}
                    </span>
                    {isMyTeam && (
                      <span className="text-xs text-[#aaa398]">· Your team</span>
                    )}
                    {isCourtThreat && (
                      <span className="rounded border border-[#d4a24c]/35 bg-[#d4a24c]/15 px-2 py-0.5 text-xs font-medium text-[#f0ca7d]">
                        Court watch
                      </span>
                    )}
                  </div>
                  <p className="mt-1 truncate text-xs text-[#efe9de]/70">
                    {teamPlayers.map((p) => p.name).join(' & ')}
                  </p>
                </div>

                <div className="flex flex-col items-end gap-2">
                  <span className="font-mono text-xs font-medium tabular-nums text-[#efe9de]">
                    {tricks} / 7 tricks
                  </span>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: 7 }).map((_, i) => (
                      <span
                        key={i}
                        className={`h-2 w-3 rounded ${
                          i < tricks ? 'bg-[#d4a24c]' : 'bg-white/15'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            );
          })
        ) : (
          playersByRelativeSeat.map((p) => {
            const isMe = p.id === myPlayerId;
            return (
              <div
                key={p.id}
                className="flex items-center gap-3 rounded-xl border border-white/12 bg-black/25 px-4 py-2 backdrop-blur-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-[#efe9de]">
                      {p.name}
                      {isMe ? ' (You)' : ''}
                    </span>
                    {p.id === tableState.trumpCallerId && (
                      <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-xs text-[#aaa398]">
                        Caller
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-2 font-mono text-xs tabular-nums text-[#efe9de]/75">
                    <span>{p.tricksWon}/7 tricks</span>
                    <span className="text-white/25">·</span>
                    <span>{p.score} pts</span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </section>

      {/* Center Table: Trump Selection OR Active Trick */}
      <main className="mx-auto my-4 flex w-full max-w-4xl flex-col items-center justify-center gap-4">
        {tableState.phase === 'trump_selection' ? (
          <div className="w-full max-w-xl rounded-2xl border border-white/12 bg-black/30 p-6 text-center backdrop-blur-xs">
            {isMyTrumpCall ? (
              <>
                <h2 className="text-lg font-medium text-[#efe9de]">
                  Select the trump suit (Rung)
                </h2>
                <p className="mt-1 text-xs leading-5 text-[#efe9de]/75">
                  Review your first 5 cards below and choose Rung. You will then receive 8 more
                  cards and lead Trick 1.
                </p>

                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {SUIT_ORDER.map((suit) => {
                    const meta = SUIT_META[suit];
                    const count = suitCountsInHand[suit];
                    return (
                      <button
                        key={suit}
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          void runAction(() => onSelectTrump(suit));
                        }}
                        className="flex flex-col items-center justify-center gap-1 rounded-xl border border-white/15 bg-black/35 px-3 py-4 transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[#d4a24c] hover:bg-black/50 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4a24c]/70 disabled:opacity-50 cursor-pointer"
                      >
                        <span className={`text-3xl leading-none ${meta.colorClass}`}>
                          {meta.symbol}
                        </span>
                        <span className="mt-1 text-sm font-medium text-[#efe9de]">{meta.name}</span>
                        <span className="font-mono text-xs tabular-nums text-[#aaa398]">
                          {count} in hand
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                <h2 className="text-base font-medium text-[#efe9de]">
                  {trumpCaller?.name ?? 'Trump Caller'} is calling Rung
                </h2>
                <p className="mt-1 text-xs leading-5 text-[#efe9de]/75">
                  Everyone holds 5 cards; the remaining 8 cards (4 + 4) deal once Rung is set
                </p>
                <div className="mt-4 flex justify-center -space-x-4">
                  {Array.from({ length: 5 }).map((_, idx) => (
                    <div key={idx} style={{ boxShadow: RESTING_SHADOW }} className="w-10 rounded-md">
                      <Card cardId="BACK" size="fluid" cardBack={DEFAULT_CARD_BACK} />
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="w-full space-y-3">
            {playersByRelativeSeat.length === 4 ? (
              <div className="mx-auto grid max-w-2xl grid-cols-3 items-center gap-3">
                <div />
                <div className="flex justify-center">
                  {renderTrickSlot(playersByRelativeSeat[2])}
                </div>
                <div />

                <div className="flex justify-end">
                  {renderTrickSlot(playersByRelativeSeat[1])}
                </div>
                <div className="flex flex-col items-center justify-center gap-1 text-center">
                  <span className="rounded-lg border border-white/12 bg-black/25 px-3 py-1 font-mono text-xs tabular-nums text-[#efe9de]/80">
                    Trick {tableState.trickNumber}
                  </span>
                  {ledSuit && (
                    <span className="text-xs text-[#efe9de]/75">
                      Led:{' '}
                      <span className={`font-medium ${SUIT_META[ledSuit].colorClass}`}>
                        {SUIT_META[ledSuit].symbol} {SUIT_META[ledSuit].name}
                      </span>
                    </span>
                  )}
                </div>
                <div className="flex justify-start">
                  {renderTrickSlot(playersByRelativeSeat[3])}
                </div>

                <div />
                <div className="flex justify-center">
                  {renderTrickSlot(playersByRelativeSeat[0])}
                </div>
                <div />
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-4">
                {playersByRelativeSeat.map((p) => renderTrickSlot(p))}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2">
          <div className="rounded-lg border border-white/10 bg-black/25 px-3 py-1 text-xs text-[#efe9de]/85">
            {tableState.lastAction}
          </div>

          {tableState.lastTrick && tableState.phase !== 'trump_selection' && (
            <div className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-black/20 px-3 py-1 text-xs text-[#efe9de]/75">
              <span>Last trick:</span>
              <span className="font-medium text-[#efe9de]">
                {tableState.lastTrick.winnerName}
              </span>
              <span className="font-mono text-[#aaa398]">
                ({tableState.lastTrick.plays.map((p) => p.card.code).join(' · ')})
              </span>
            </div>
          )}
        </div>

        {actionError && (
          <div
            role="alert"
            className="flex max-w-xl items-center gap-2 rounded-xl border border-[#e5484d]/40 bg-[#1c1a18] px-4 py-2 text-xs text-[#ffb4b6]"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-[#e5484d]" strokeWidth={1.5} />
            <span>{actionError}</span>
          </div>
        )}
      </main>

      {/* Player's Hand */}
      <section className="mx-auto w-full max-w-5xl space-y-3 rounded-2xl border border-white/12 bg-black/25 p-4 backdrop-blur-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#efe9de]/80">
            <span className="font-medium tabular-nums text-[#efe9de]">
              Your hand ({myHand.length} {myHand.length === 1 ? 'card' : 'cards'})
            </span>
            {tableState.trumpSuit && (
              <span className="rounded-md border border-white/12 bg-black/30 px-2 py-1 text-xs text-[#e2b668]">
                Trump: {SUIT_META[tableState.trumpSuit].symbol}{' '}
                {SUIT_META[tableState.trumpSuit].name}
              </span>
            )}
            {isMyPlayTurn && ledSuit && (
              <span className="rounded-md border border-white/12 bg-black/30 px-2 py-1 text-xs text-[#efe9de]/85">
                {hasLedSuitInHand
                  ? `Follow suit: ${SUIT_META[ledSuit].symbol} ${SUIT_META[ledSuit].name}`
                  : `Void in ${SUIT_META[ledSuit].name} — any card legal`}
              </span>
            )}
          </div>

          {isMyPlayTurn && (
            <button
              type="button"
              disabled={busy || !selectedCardUid}
              onClick={handlePlaySelected}
              className="h-8 rounded-lg bg-[#d4a24c] px-4 text-xs font-medium text-[#161513] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#dfb363] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4a24c]/70 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              Play selected card
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-end justify-center pt-4 pb-1">
          <div className="flex flex-wrap items-end justify-center gap-y-4 -space-x-5 sm:-space-x-6">
            {sortedHand.map((card) => {
              const suit = getCardSuit(card.code);
              const isTrump = tableState.trumpSuit === suit;
              const isSelected = selectedCardUid === card.uid;
              const isLegal = !isMyPlayTurn || legalSet.has(card.uid);

              return (
                <button
                  key={card.uid}
                  type="button"
                  onClick={() => handleCardClick(card)}
                  title={
                    isMyPlayTurn && !isLegal && ledSuit
                      ? `Must follow suit (${SUIT_META[ledSuit].name})`
                      : `${card.code}${isTrump ? ' — Trump (Rung)' : ''}`
                  }
                  style={{ boxShadow: isSelected ? LIFTED_SHADOW : RESTING_SHADOW }}
                  className={`relative w-16 sm:w-20 rounded-lg transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4a24c]/70 ${
                    !isLegal
                      ? 'opacity-40 cursor-not-allowed'
                      : isSelected
                        ? '-translate-y-4 ring-2 ring-[#d4a24c] z-20 cursor-pointer'
                        : isMyPlayTurn
                          ? isTrump
                            ? 'ring-1 ring-[#d4a24c]/45 cursor-pointer hover:-translate-y-2 hover:z-10'
                            : 'cursor-pointer hover:-translate-y-2 hover:z-10'
                          : isTrump
                            ? 'ring-1 ring-[#d4a24c]/40 cursor-default'
                            : 'cursor-default'
                  }`}
                >
                  <Card cardId={card.code} size="fluid" />
                </button>
              );
            })}
          </div>
        </div>

        <p className="text-center text-xs text-[#efe9de]/65">
          {isMyTrumpCall
            ? 'Choose the Trump suit above after reviewing your 5 cards'
            : isMyPlayTurn
              ? 'Select a highlighted card, then click it again or press Play selected card'
              : 'Follow suit is enforced automatically when it is your turn'}
        </p>
      </section>

      {/* Modals */}
      {showRules && (
        <CourtPieceRulesModal
          playerCount={players.length}
          trumpSuit={tableState.trumpSuit}
          onClose={() => setShowRules(false)}
        />
      )}

      {status === 'round_over' && tableState.roundResult && (
        <CourtPieceRoundResultModal
          roundNumber={roundNumber}
          myPlayerId={myPlayerId}
          isHost={isHost}
          result={tableState.roundResult}
          onNextRound={() => {
            void runAction(onNextRound);
          }}
          onBackToLobby={() => {
            void runAction(onBackToLobby);
          }}
        />
      )}
    </div>
  );
}
