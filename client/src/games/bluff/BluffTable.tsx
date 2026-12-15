import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  Eye,
  Flag,
  Layers,
  SkipForward,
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
import type { BluffCard, BluffGameState, BluffRank } from '../../socket/roomTypes';
import {
  BLUFF_RANKS,
  BluffRoundResultModal,
  BluffRulesModal,
  formatRankClaim,
  RANK_PLURAL,
  RANK_SINGULAR,
} from './BluffModals';

interface BluffTableProps {
  gameState: BluffGameState;
  hostId: string;
  onPlayCards: (cardUids: string[], declaredRank?: BluffRank) => Promise<{ ok: boolean; error?: string }>;
  onPass: () => Promise<{ ok: boolean; error?: string }>;
  onCallBluff: () => Promise<{ ok: boolean; error?: string }>;
  onNextRound: () => Promise<{ ok: boolean; error?: string }>;
  onBackToLobby: () => Promise<{ ok: boolean; error?: string }>;
  onLeaveRoom: () => void;
}

const RANK_ORDER_MAP = Object.fromEntries(BLUFF_RANKS.map((r, i) => [r, i]));
const RESTING_SHADOW = '0 2px 6px rgba(0, 0, 0, 0.22)';
const LIFTED_SHADOW = '0 12px 24px rgba(0, 0, 0, 0.34), 0 4px 8px rgba(0, 0, 0, 0.2)';

function getCardRank(code: string): BluffRank {
  return code.slice(0, -1) as BluffRank;
}

export function BluffTable({
  gameState,
  hostId,
  onPlayCards,
  onPass,
  onCallBluff,
  onNextRound,
  onBackToLobby,
  onLeaveRoom,
}: BluffTableProps) {
  const { roomCode, roundNumber, status, myPlayerId, myHand, players, tableState } = gameState;

  const isHost = myPlayerId === hostId;
  const isMyPlayTurn =
    status === 'playing' &&
    tableState.phase === 'playing' &&
    tableState.activeTurnPlayerId === myPlayerId;
  const isLeadingFreshRank = isMyPlayTurn && tableState.activeRank === null;

  const canCallBluff =
    status === 'playing' &&
    (tableState.phase === 'playing' || tableState.phase === 'final_challenge') &&
    tableState.lastPlay !== null &&
    tableState.lastPlay.playerId !== myPlayerId;

  const canAcceptFinalWin =
    status === 'playing' &&
    tableState.phase === 'final_challenge' &&
    tableState.pendingWinnerId !== myPlayerId &&
    !tableState.finalPassIds.includes(myPlayerId);

  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [declaredRank, setDeclaredRank] = useState<BluffRank | null>(null);
  const [manualRankChosen, setManualRankChosen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => loadSoundEnabled());
  const [revealScale, setRevealScale] = useState(1);

  const prevRoundRef = useRef(roundNumber);
  const prevPileCountRef = useRef(tableState.centerPileCount);
  const prevPhaseRef = useRef(tableState.phase);
  const prevTurnRef = useRef(tableState.activeTurnPlayerId);

  useEffect(() => {
    preloadCardSounds();
  }, []);

  useEffect(() => {
    if (prevRoundRef.current !== roundNumber) {
      prevRoundRef.current = roundNumber;
      setSelectedUids([]);
      setDeclaredRank(null);
      setManualRankChosen(false);
      setActionError(null);
      playCardShuffle();
    }
  }, [roundNumber]);

  useEffect(() => {
    if (tableState.centerPileCount > prevPileCountRef.current) {
      playCardPlace();
    }
    prevPileCountRef.current = tableState.centerPileCount;
  }, [tableState.centerPileCount]);

  useEffect(() => {
    if (prevPhaseRef.current !== 'bluff_reveal' && tableState.phase === 'bluff_reveal') {
      playCardSlide();
    }
    if (prevPhaseRef.current !== 'round_over' && status === 'round_over') {
      if (tableState.winnerId === myPlayerId) {
        playWinSound();
      } else {
        playCardPlace();
      }
    }
    prevPhaseRef.current = tableState.phase;
  }, [tableState.phase, status, tableState.winnerId, myPlayerId]);

  useEffect(() => {
    if (prevTurnRef.current !== tableState.activeTurnPlayerId) {
      prevTurnRef.current = tableState.activeTurnPlayerId;
      if (tableState.activeTurnPlayerId === myPlayerId && status === 'playing') {
        playCardSlide();
      }
      setSelectedUids([]);
      setDeclaredRank(null);
      setManualRankChosen(false);
    }
  }, [tableState.activeTurnPlayerId, myPlayerId, status]);

  useEffect(() => {
    const handUids = new Set(myHand.map((c) => c.uid));
    setSelectedUids((prev) => prev.filter((uid) => handUids.has(uid)));
  }, [myHand]);

  useEffect(() => {
    if (tableState.phase !== 'bluff_reveal' || !tableState.revealState) {
      setRevealScale(1);
      return;
    }

    const endsAt = tableState.revealState.revealEndsAt;
    const updateProgress = () => {
      const remaining = Math.max(0, endsAt - Date.now());
      setRevealScale(Math.min(1, Math.max(0, remaining / 3000)));
    };
    updateProgress();
    const timer = window.setInterval(updateProgress, 60);
    return () => window.clearInterval(timer);
  }, [tableState.phase, tableState.revealState]);

  const me = useMemo(() => players.find((p) => p.id === myPlayerId), [players, myPlayerId]);

  const activePlayer = useMemo(
    () => players.find((p) => p.id === tableState.activeTurnPlayerId),
    [players, tableState.activeTurnPlayerId]
  );

  const pendingWinner = useMemo(
    () => players.find((p) => p.id === tableState.pendingWinnerId),
    [players, tableState.pendingWinnerId]
  );

  const opponents = useMemo(() => {
    const mySeat = me?.seatIndex ?? 0;
    const n = players.length;
    return [...players]
      .filter((p) => p.id !== myPlayerId)
      .sort((a, b) => ((a.seatIndex - mySeat + n) % n) - ((b.seatIndex - mySeat + n) % n));
  }, [players, me?.seatIndex, myPlayerId]);

  const sortedHand = useMemo(() => {
    return [...myHand].sort((a, b) => {
      const ra = RANK_ORDER_MAP[getCardRank(a.code)] ?? 99;
      const rb = RANK_ORDER_MAP[getCardRank(b.code)] ?? 99;
      if (ra !== rb) return ra - rb;
      return a.code.localeCompare(b.code);
    });
  }, [myHand]);

  const rankCountsInHand = useMemo(() => {
    const counts: Partial<Record<BluffRank, number>> = {};
    for (const c of myHand) {
      const rank = getCardRank(c.code);
      counts[rank] = (counts[rank] ?? 0) + 1;
    }
    return counts;
  }, [myHand]);

  const matchingActiveCards = useMemo(() => {
    if (!tableState.activeRank) return [];
    return sortedHand.filter((c) => getCardRank(c.code) === tableState.activeRank);
  }, [sortedHand, tableState.activeRank]);

  const selectedSet = useMemo(() => new Set(selectedUids), [selectedUids]);

  const effectiveRank = tableState.activeRank ?? declaredRank;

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

  const handleCardClick = (card: BluffCard) => {
    setActionError(null);
    if (!isMyPlayTurn) return;

    const alreadySelected = selectedSet.has(card.uid);
    let nextSelected: string[];
    if (alreadySelected) {
      nextSelected = selectedUids.filter((uid) => uid !== card.uid);
    } else {
      if (selectedUids.length >= 4) {
        setActionError('Select up to 4 cards per play');
        return;
      }
      nextSelected = [...selectedUids, card.uid];
    }

    setSelectedUids(nextSelected);
    playCardSlide();

    if (isLeadingFreshRank && !manualRankChosen) {
      if (nextSelected.length === 0) {
        setDeclaredRank(null);
      } else if (!alreadySelected && !declaredRank) {
        setDeclaredRank(getCardRank(card.code));
      }
    }
  };

  const handleSelectMatchingActive = () => {
    if (!isMyPlayTurn || matchingActiveCards.length === 0) return;
    setActionError(null);
    setSelectedUids(matchingActiveCards.slice(0, 4).map((c) => c.uid));
    playCardSlide();
  };

  const handlePlaySelected = () => {
    if (!isMyPlayTurn) return;
    if (selectedUids.length < 1 || selectedUids.length > 4) {
      setActionError('Select 1 to 4 cards from your hand first');
      return;
    }
    if (!effectiveRank) {
      setActionError('Choose a rank to declare for this lead');
      return;
    }

    const uidsToPlay = [...selectedUids];
    const rankToClaim = effectiveRank;

    void runAction(() => onPlayCards(uidsToPlay, rankToClaim)).then((res) => {
      if (res?.ok) {
        setSelectedUids([]);
        setDeclaredRank(null);
        setManualRankChosen(false);
      }
    });
  };

  const turnStatusText = (() => {
    if (status === 'round_over') return 'Round complete';
    if (tableState.phase === 'bluff_reveal' && tableState.revealState) {
      return tableState.revealState.didBluff
        ? `Bluff caught — ${tableState.revealState.accusedName} takes the pile`
        : `Honest play — ${tableState.revealState.challengerName} takes the pile`;
    }
    if (tableState.phase === 'final_challenge') {
      if (tableState.pendingWinnerId === myPlayerId) {
        return 'Final play on the table — waiting for opponents';
      }
      return `${pendingWinner?.name ?? 'Player'} has 0 cards — Call Bluff or Accept`;
    }
    if (isLeadingFreshRank) {
      return 'Your lead — pick a rank and play 1–4 cards';
    }
    if (isMyPlayTurn && tableState.activeRank) {
      return `Your turn — play ${RANK_PLURAL[tableState.activeRank]}, Pass, or Call Bluff`;
    }
    return `${activePlayer?.name ?? 'Opponent'} to act`;
  })();

  const visiblePileBacks = Math.min(6, Math.max(0, tableState.centerPileCount));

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
            isMyPlayTurn || canAcceptFinalWin
              ? 'border-[#d4a24c]/70 bg-black/35 text-[#f0ca7d]'
              : 'border-white/15 bg-black/25 text-[#efe9de]'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              isMyPlayTurn || canAcceptFinalWin ? 'bg-[#d4a24c]' : 'bg-white/40'
            }`}
          />
          <span>{turnStatusText}</span>
        </div>

        {/* Right Metrics */}
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
          <div
            className={`inline-flex h-8 items-center rounded-lg border px-3 font-sans font-medium ${
              tableState.activeRank
                ? 'border-[#d4a24c]/50 bg-black/35 text-[#f0ca7d]'
                : 'border-white/15 bg-black/25 text-[#aaa398]'
            }`}
          >
            {tableState.activeRank
              ? `Rank: ${RANK_PLURAL[tableState.activeRank]}`
              : 'Fresh lead'}
          </div>
          <div className="inline-flex h-8 items-center gap-2 rounded-lg border border-white/15 bg-black/25 px-3 text-[#efe9de]">
            <Layers className="h-4 w-4 text-[#efe9de]/70" strokeWidth={1.5} />
            <span>Pile {tableState.centerPileCount}</span>
          </div>
          {tableState.discardedCount > 0 && (
            <div className="inline-flex h-8 items-center rounded-lg border border-white/15 bg-black/25 px-3 text-[#aaa398]">
              Cleared {tableState.discardedCount}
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

      {/* Opponents Strip (supports 2–6 players) */}
      <section className="mx-auto mt-3 flex w-full max-w-6xl flex-wrap items-stretch justify-center gap-3">
        {opponents.map((opp) => {
          const isTurn =
            status === 'playing' &&
            (tableState.phase === 'playing' || tableState.phase === 'final_challenge') &&
            tableState.activeTurnPlayerId === opp.id;
          const isLastPlayer = tableState.lastPlay?.playerId === opp.id;
          const visibleBacks = Math.min(7, opp.cardCount);

          return (
            <div
              key={opp.id}
              className={`flex min-w-44 max-w-60 flex-1 items-center justify-between gap-3 rounded-xl border px-4 py-3 backdrop-blur-xs transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isTurn
                  ? 'border-[#d4a24c]/70 bg-black/40'
                  : isLastPlayer
                    ? 'border-white/25 bg-black/30'
                    : 'border-white/10 bg-black/25'
              }`}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      opp.isConnected ? 'bg-[#4cc38a]' : 'bg-[#e5484d]'
                    }`}
                  />
                  <span className="truncate text-xs font-medium text-[#efe9de]">{opp.name}</span>
                  {opp.isBot && (
                    <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-xs text-[#aaa398]">
                      Bot
                    </span>
                  )}
                  {!opp.isConnected && !opp.isBot && (
                    <WifiOff className="h-4 w-4 shrink-0 text-[#e5484d]" strokeWidth={1.5} />
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-[#efe9de]/75">
                  <span>
                    {opp.cardCount} {opp.cardCount === 1 ? 'card' : 'cards'}
                  </span>
                  <span className="text-white/25">·</span>
                  <span>{opp.score} pts</span>
                </div>

                {(isLastPlayer || opp.hasPassed) && (
                  <div className="pt-1">
                    {isLastPlayer && tableState.lastPlay ? (
                      <span className="inline-block rounded bg-[#d4a24c]/20 px-2 py-0.5 text-xs font-medium text-[#f0ca7d]">
                        Claimed{' '}
                        {formatRankClaim(
                          tableState.lastPlay.count,
                          tableState.lastPlay.declaredRank
                        )}
                      </span>
                    ) : opp.hasPassed ? (
                      <span className="inline-block rounded bg-white/10 px-2 py-0.5 text-xs text-[#aaa398]">
                        {tableState.phase === 'final_challenge' ? 'Accepted' : 'Passed'}
                      </span>
                    ) : null}
                  </div>
                )}
              </div>

              {visibleBacks > 0 && (
                <div className="flex shrink-0 items-center -space-x-4">
                  {Array.from({ length: visibleBacks }).map((_, idx) => (
                    <div key={idx} style={{ boxShadow: RESTING_SHADOW }} className="w-7 rounded">
                      <Card cardId="BACK" size="fluid" cardBack={DEFAULT_CARD_BACK} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </section>

      {/* Center Table: Pile / Active Claim / 3s Bluff Reveal / Final Challenge */}
      <main className="mx-auto my-4 flex w-full max-w-3xl flex-col items-center justify-center gap-4">
        {tableState.phase === 'bluff_reveal' && tableState.revealState ? (
          <div className="w-full rounded-2xl border border-[#d4a24c]/45 bg-black/40 p-6 text-center backdrop-blur-xs">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Eye className="h-4 w-4 text-[#f0ca7d]" strokeWidth={1.5} />
              <span className="font-mono text-xs text-[#f0ca7d]">
                Bluff reveal · 3s inspection
              </span>
            </div>

            <h2 className="mt-2 text-lg font-medium text-[#efe9de]">
              {tableState.revealState.didBluff
                ? `Bluff caught — ${tableState.revealState.accusedName} was bluffing`
                : `Honest play — ${tableState.revealState.accusedName} matched the rank`}
            </h2>

            <p className="mt-1 text-xs text-[#efe9de]/80">
              {tableState.revealState.challengerName} challenged{' '}
              <strong className="font-medium text-[#efe9de]">
                {formatRankClaim(
                  tableState.revealState.cards.length,
                  tableState.revealState.declaredRank
                )}
              </strong>{' '}
              — {tableState.revealState.pileReceiverName} picks up{' '}
              <strong className="font-mono font-medium tabular-nums text-[#f0ca7d]">
                {tableState.revealState.pileCount}
              </strong>{' '}
              card{tableState.revealState.pileCount === 1 ? '' : 's'}
            </p>

            {/* Revealed Face-Up Cards */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              {tableState.revealState.cards.map((card) => {
                const matches = getCardRank(card.code) === tableState.revealState?.declaredRank;
                return (
                  <div key={card.uid} className="flex flex-col items-center gap-2">
                    <div
                      style={{ boxShadow: LIFTED_SHADOW }}
                      className={`w-16 sm:w-20 rounded-lg ring-1 ${
                        matches ? 'ring-[#4cc38a]' : 'ring-[#e5484d]'
                      }`}
                    >
                      <Card cardId={card.code} size="fluid" />
                    </div>
                    <span
                      className={`rounded px-2 py-0.5 font-mono text-xs font-medium ${
                        matches
                          ? 'bg-[#4cc38a]/20 text-[#8ce0b5]'
                          : 'bg-[#e5484d]/25 text-[#ffb4b6]'
                      }`}
                    >
                      {matches ? 'Match' : 'Bluff'}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* 3-Second Progress Bar (transform-only) */}
            <div className="mx-auto mt-5 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full w-full origin-left bg-[#d4a24c] transition-transform duration-75 ease-linear"
                style={{ transform: `scaleX(${revealScale})` }}
              />
            </div>
          </div>
        ) : (
          <div className="flex w-full flex-col items-center gap-4 rounded-2xl border border-white/12 bg-black/30 px-6 py-5 backdrop-blur-xs">
            {/* Center Face-Down Pile */}
            <div className="flex flex-col items-center gap-2">
              {visiblePileBacks > 0 ? (
                <div className="relative flex items-center justify-center py-2">
                  <div className="flex items-center -space-x-12 sm:-space-x-14">
                    {Array.from({ length: visiblePileBacks }).map((_, idx) => (
                      <div
                        key={idx}
                        style={{
                          boxShadow: RESTING_SHADOW,
                          transform: `rotate(${(idx - (visiblePileBacks - 1) / 2) * 2.5}deg)`,
                        }}
                        className="w-16 sm:w-20 rounded-lg"
                      >
                        <Card cardId="BACK" size="fluid" cardBack={DEFAULT_CARD_BACK} />
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="w-16 sm:w-20">
                  <Card cardId="EMPTY" empty size="fluid" />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                <span className="rounded-md border border-white/12 bg-black/35 px-3 py-1 font-mono tabular-nums text-[#efe9de]">
                  {tableState.centerPileCount} card{tableState.centerPileCount === 1 ? '' : 's'} in
                  center pile
                </span>
                {tableState.activeRank ? (
                  <span className="rounded-md border border-[#d4a24c]/45 bg-[#d4a24c]/15 px-3 py-1 font-medium text-[#f0ca7d]">
                    Active rank: {RANK_PLURAL[tableState.activeRank]}
                  </span>
                ) : (
                  <span className="rounded-md border border-white/12 bg-black/25 px-3 py-1 text-[#aaa398]">
                    Fresh lead — any rank A–K
                  </span>
                )}
              </div>
            </div>

            {/* Preceding Play & Instant Bluff Challenge */}
            {tableState.lastPlay && (
              <div className="flex w-full max-w-xl flex-wrap items-center justify-between gap-3 rounded-xl border border-white/12 bg-black/30 px-4 py-3">
                <div className="text-xs leading-5 text-[#efe9de]/90">
                  <span className="font-medium text-[#efe9de]">
                    {tableState.lastPlay.playerId === myPlayerId
                      ? 'You'
                      : tableState.lastPlay.playerName}
                  </span>{' '}
                  placed{' '}
                  <strong className="font-medium text-[#f0ca7d]">
                    {formatRankClaim(
                      tableState.lastPlay.count,
                      tableState.lastPlay.declaredRank
                    )}
                  </strong>{' '}
                  face-down
                  {tableState.consecutivePasses > 0 && tableState.phase === 'playing' && (
                    <span className="ml-2 font-mono text-xs tabular-nums text-[#aaa398]">
                      ({tableState.consecutivePasses}/{players.length - 1} passed)
                    </span>
                  )}
                </div>

                {canCallBluff && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runAction(() => onCallBluff())}
                    className="inline-flex h-8 items-center gap-2 rounded-lg border border-[#e5484d]/50 bg-[#e5484d]/20 px-3 text-xs font-medium text-[#ffd0d2] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#e5484d]/35 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4a24c]/70 disabled:opacity-45 cursor-pointer"
                  >
                    <Flag className="h-4 w-4 text-[#ffb4b6]" strokeWidth={1.5} />
                    Call Bluff
                  </button>
                )}
              </div>
            )}

            {/* Final Challenge Banner */}
            {tableState.phase === 'final_challenge' && (
              <div className="flex w-full max-w-xl flex-wrap items-center justify-between gap-3 rounded-xl border border-[#d4a24c]/50 bg-[#d4a24c]/12 px-4 py-3">
                <p className="text-xs text-[#f8e2b2]">
                  {tableState.pendingWinnerId === myPlayerId
                    ? 'You have 0 cards left — surviving any Bluff challenge wins the round'
                    : `${pendingWinner?.name ?? 'Player'} emptied their hand — challenge their final play or accept`}
                </p>

                {canAcceptFinalWin && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runAction(() => onPass())}
                    className="inline-flex h-8 items-center gap-2 rounded-lg border border-white/15 bg-black/35 px-3 text-xs font-medium text-[#efe9de] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-black/50 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4a24c]/70 disabled:opacity-45 cursor-pointer"
                  >
                    <Check className="h-4 w-4 text-[#aaa398]" strokeWidth={1.5} />
                    Accept win
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <div className="rounded-lg border border-white/10 bg-black/25 px-3 py-1 text-center text-xs text-[#efe9de]/85">
          {tableState.lastAction}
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

      {/* Player's Hand & Turn Controls */}
      <section className="mx-auto w-full max-w-6xl space-y-3 rounded-2xl border border-white/12 bg-black/25 p-4 backdrop-blur-xs">
        {/* Controls Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#efe9de]/80">
            <span className="font-medium tabular-nums text-[#efe9de]">
              Your hand ({myHand.length} {myHand.length === 1 ? 'card' : 'cards'})
            </span>
            {selectedUids.length > 0 && (
              <span className="rounded-md border border-[#d4a24c]/45 bg-[#d4a24c]/15 px-2 py-0.5 font-mono text-xs tabular-nums text-[#f0ca7d]">
                {selectedUids.length}/4 selected
              </span>
            )}
            {isMyPlayTurn && tableState.activeRank && matchingActiveCards.length > 0 && (
              <button
                type="button"
                onClick={handleSelectMatchingActive}
                className="rounded-md border border-white/15 bg-black/30 px-3 py-1 text-xs font-medium text-[#efe9de] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-black/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4a24c]/70 cursor-pointer"
              >
                Select {RANK_PLURAL[tableState.activeRank]} ({matchingActiveCards.length})
              </button>
            )}
            {selectedUids.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedUids([]);
                  if (!manualRankChosen) setDeclaredRank(null);
                }}
                className="rounded-md border border-white/10 bg-black/20 px-3 py-1 text-xs text-[#aaa398] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-[#efe9de] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4a24c]/70 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isMyPlayTurn && (
              <>
                {tableState.activeRank !== null && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runAction(() => onPass())}
                    className="inline-flex h-8 items-center gap-2 rounded-lg border border-white/15 bg-black/30 px-3 text-xs font-medium text-[#efe9de] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-black/45 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4a24c]/70 disabled:opacity-40 cursor-pointer"
                  >
                    <SkipForward className="h-4 w-4 text-[#aaa398]" strokeWidth={1.5} />
                    Pass
                  </button>
                )}

                <button
                  type="button"
                  disabled={busy || selectedUids.length === 0 || !effectiveRank}
                  onClick={handlePlaySelected}
                  className="inline-flex h-8 items-center gap-2 rounded-lg bg-[#d4a24c] px-4 text-xs font-medium text-[#161513] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#dfb363] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4a24c]/70 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                >
                  {selectedUids.length > 0 && effectiveRank
                    ? `Play ${formatRankClaim(selectedUids.length, effectiveRank)}`
                    : effectiveRank
                      ? `Select 1–4 cards (${RANK_PLURAL[effectiveRank]})`
                      : 'Select 1–4 cards & rank'}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Rank Picker when Leading a Fresh Rank */}
        {isLeadingFreshRank && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 py-3">
            <span className="mr-1 text-xs text-[#aaa398]">Declare rank:</span>
            {BLUFF_RANKS.map((rank) => {
              const countInHand = rankCountsInHand[rank] ?? 0;
              const isSelected = declaredRank === rank;
              return (
                <button
                  key={rank}
                  type="button"
                  onClick={() => {
                    setDeclaredRank(rank);
                    setManualRankChosen(true);
                    setActionError(null);
                  }}
                  title={
                    countInHand > 0
                      ? `${RANK_SINGULAR[rank]} (${countInHand} in hand)`
                      : `${RANK_SINGULAR[rank]} (0 in hand — bluff)`
                  }
                  className={`relative inline-flex h-8 min-w-9 items-center justify-center rounded-lg border px-2 font-mono text-xs font-medium tabular-nums transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4a24c]/70 cursor-pointer ${
                    isSelected
                      ? 'border-[#d4a24c] bg-[#d4a24c] text-[#161513]'
                      : countInHand > 0
                        ? 'border-white/20 bg-black/35 text-[#efe9de] hover:border-[#d4a24c]/60'
                        : 'border-white/8 bg-black/15 text-[#8a847a] hover:text-[#efe9de]'
                  }`}
                >
                  <span>{rank}</span>
                  {countInHand > 0 && (
                    <span
                      className={`ml-1 text-xs ${
                        isSelected ? 'text-[#161513]/80' : 'text-[#d4a24c]'
                      }`}
                    >
                      ·{countInHand}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Card Hand */}
        <div className="flex flex-wrap items-end justify-center pt-4 pb-1">
          <div className="flex flex-wrap items-end justify-center gap-y-4 -space-x-5 sm:-space-x-6">
            {sortedHand.map((card) => {
              const isSelected = selectedSet.has(card.uid);
              const rank = getCardRank(card.code);
              const matchesActive = tableState.activeRank === rank;

              return (
                <button
                  key={card.uid}
                  type="button"
                  onClick={() => handleCardClick(card)}
                  title={card.code}
                  style={{ boxShadow: isSelected ? LIFTED_SHADOW : RESTING_SHADOW }}
                  className={`relative w-16 sm:w-20 rounded-lg transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4a24c]/70 ${
                    isMyPlayTurn ? 'cursor-pointer' : 'cursor-default'
                  } ${
                    isSelected
                      ? '-translate-y-4 z-10 ring-1 ring-[#d4a24c]'
                      : isMyPlayTurn
                        ? 'hover:-translate-y-2'
                        : ''
                  }`}
                >
                  <Card cardId={card.code} size="fluid" />
                  {matchesActive && !isSelected && (
                    <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded border border-[#d4a24c]/40 bg-[#161513]/90 px-2 py-0.5 font-mono text-xs text-[#f0ca7d]">
                      {rank}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {showRules && (
        <BluffRulesModal playerCount={players.length} onClose={() => setShowRules(false)} />
      )}

      {status === 'round_over' && tableState.roundResult && (
        <BluffRoundResultModal
          roundNumber={roundNumber}
          myPlayerId={myPlayerId}
          isHost={isHost}
          result={tableState.roundResult}
          onNextRound={() => void runAction(onNextRound)}
          onBackToLobby={() => void runAction(onBackToLobby)}
        />
      )}
    </div>
  );
}
