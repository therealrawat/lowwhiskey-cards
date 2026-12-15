import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  FolderPlus,
  Layers,
  LayoutGrid,
  Lock,
  Trophy,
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
import type { RummyCard, RummyGameState } from '../../socket/roomTypes';
import {
  autoGroupHand,
  evaluateClientGroup,
  getCardPoints,
  groupHandByRank,
  groupHandBySuit,
  isWildCard,
  reconcileGroupsWithHand,
} from './rummyHelpers';
import { RummyRoundResultModal, RummyRulesModal } from './RummyModals';

interface RummyTableProps {
  gameState: RummyGameState;
  hostId: string;
  onDrawClosed: () => Promise<{ ok: boolean; error?: string }>;
  onDrawOpen: () => Promise<{ ok: boolean; error?: string }>;
  onDiscard: (cardUid: string) => Promise<{ ok: boolean; error?: string }>;
  onDeclare: (
    finishCardUid: string,
    groups: string[][]
  ) => Promise<{ ok: boolean; error?: string }>;
  onNextRound: () => Promise<{ ok: boolean; error?: string }>;
  onBackToLobby: () => Promise<{ ok: boolean; error?: string }>;
  onLeaveRoom: () => void;
}

const GROUP_STORAGE_PREFIX = 'Lowwhiskey_rummy_groups_v1_';
const RESTING_SHADOW = '0 2px 6px rgba(0, 0, 0, 0.22)';
const LIFTED_SHADOW = '0 14px 28px rgba(0, 0, 0, 0.35), 0 4px 10px rgba(0, 0, 0, 0.22)';

function loadSavedGroups(roomCode: string, roundNumber: number): string[][] | null {
  try {
    const raw = sessionStorage.getItem(`${GROUP_STORAGE_PREFIX}${roomCode}_${roundNumber}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function saveGroupsToSession(roomCode: string, roundNumber: number, groups: string[][]): void {
  try {
    sessionStorage.setItem(
      `${GROUP_STORAGE_PREFIX}${roomCode}_${roundNumber}`,
      JSON.stringify(groups)
    );
  } catch {
    // Ignore storage errors
  }
}

export function RummyTable({
  gameState,
  hostId,
  onDrawClosed,
  onDrawOpen,
  onDiscard,
  onDeclare,
  onNextRound,
  onBackToLobby,
  onLeaveRoom,
}: RummyTableProps) {
  const { roomCode, roundNumber, status, myPlayerId, myHand, players, tableState } = gameState;
  const isHost = myPlayerId === hostId;
  const isMyTurn = status === 'playing' && tableState.activeTurnPlayerId === myPlayerId;
  const isDrawPhase = isMyTurn && tableState.turnPhase === 'draw';
  const isDiscardPhase = isMyTurn && tableState.turnPhase === 'discard';

  const [groups, setGroups] = useState<string[][]>(() => {
    const saved = loadSavedGroups(roomCode, roundNumber);
    if (saved) return reconcileGroupsWithHand(saved, myHand);
    return groupHandBySuit(myHand, tableState.wildRank);
  });
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [draggedCardUid, setDraggedCardUid] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => loadSoundEnabled());

  const prevRoundRef = useRef(roundNumber);
  const prevStatusRef = useRef(status);
  const prevTurnRef = useRef(tableState.activeTurnPlayerId);

  useEffect(() => {
    preloadCardSounds();
  }, []);

  useEffect(() => {
    if (prevRoundRef.current !== roundNumber) {
      prevRoundRef.current = roundNumber;
      const saved = loadSavedGroups(roomCode, roundNumber);
      setGroups(
        saved ? reconcileGroupsWithHand(saved, myHand) : groupHandBySuit(myHand, tableState.wildRank)
      );
      setSelectedUids([]);
      setActionError(null);
      playCardShuffle();
      return;
    }

    setGroups((prev) => reconcileGroupsWithHand(prev, myHand));
    setSelectedUids((prev) => {
      const validSet = new Set(myHand.map((c) => c.uid));
      return prev.filter((uid) => validSet.has(uid));
    });
  }, [myHand, roundNumber, roomCode, tableState.wildRank]);

  useEffect(() => {
    saveGroupsToSession(roomCode, roundNumber, groups);
  }, [groups, roomCode, roundNumber]);

  useEffect(() => {
    if (prevStatusRef.current !== 'round_over' && status === 'round_over') {
      if (tableState.winnerId === myPlayerId) {
        playWinSound();
      } else {
        playCardPlace();
      }
    }
    prevStatusRef.current = status;
  }, [status, tableState.winnerId, myPlayerId]);

  useEffect(() => {
    if (prevTurnRef.current !== tableState.activeTurnPlayerId) {
      prevTurnRef.current = tableState.activeTurnPlayerId;
      if (tableState.activeTurnPlayerId === myPlayerId && status === 'playing') {
        playCardSlide();
      }
    }
  }, [tableState.activeTurnPlayerId, myPlayerId, status]);

  const cardByUid = useMemo(() => {
    return new Map<string, RummyCard>(myHand.map((c) => [c.uid, c]));
  }, [myHand]);

  const opponents = useMemo(() => {
    return players.filter((p) => p.id !== myPlayerId);
  }, [players, myPlayerId]);

  const me = useMemo(() => {
    return players.find((p) => p.id === myPlayerId);
  }, [players, myPlayerId]);

  const activePlayer = useMemo(() => {
    return players.find((p) => p.id === tableState.activeTurnPlayerId);
  }, [players, tableState.activeTurnPlayerId]);

  const finishPreviewUid =
    isDiscardPhase && selectedUids.length === 1 ? selectedUids[0] : null;

  const evaluatedGroups = useMemo(() => {
    return groups
      .map((uids) => {
        const filteredUids = finishPreviewUid
          ? uids.filter((u) => u !== finishPreviewUid)
          : uids;
        const cards = filteredUids
          .map((u) => cardByUid.get(u))
          .filter((c): c is RummyCard => Boolean(c));
        if (cards.length === 0) return null;
        return {
          uids: filteredUids,
          cards,
          eval: evaluateClientGroup(cards, tableState.wildRank),
        };
      })
      .filter((g): g is NonNullable<typeof g> => g !== null);
  }, [groups, finishPreviewUid, cardByUid, tableState.wildRank]);

  const readiness = useMemo(() => {
    const pureCount = evaluatedGroups.filter((g) => g.eval.type === 'pure_sequence').length;
    const seqCount = evaluatedGroups.filter(
      (g) => g.eval.type === 'pure_sequence' || g.eval.type === 'impure_sequence'
    ).length;
    const allGroupsValid =
      evaluatedGroups.length > 0 && evaluatedGroups.every((g) => g.eval.valid);
    const deadwood = evaluatedGroups.reduce(
      (sum, g) => sum + (g.eval.valid ? 0 : g.eval.points),
      0
    );

    return {
      pureCount,
      seqCount,
      allGroupsValid,
      deadwood: Math.min(80, deadwood),
      readyToDeclare:
        Boolean(finishPreviewUid) && pureCount >= 1 && seqCount >= 2 && allGroupsValid,
    };
  }, [evaluatedGroups, finishPreviewUid]);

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

  const toggleSelectCard = (uid: string) => {
    setActionError(null);
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleCreateNewGroupFromSelected = () => {
    if (selectedUids.length === 0) return;
    const selectedSet = new Set(selectedUids);
    const nextGroups = groups
      .map((g) => g.filter((uid) => !selectedSet.has(uid)))
      .filter((g) => g.length > 0);
    nextGroups.push([...selectedUids]);
    setGroups(nextGroups);
    setSelectedUids([]);
    playCardSlide();
  };

  const handleMoveSelectedToGroup = (targetGroupIndex: number) => {
    if (selectedUids.length === 0) return;
    const selectedSet = new Set(selectedUids);
    const nextGroups = groups.map((g, idx) => {
      const cleaned = g.filter((uid) => !selectedSet.has(uid));
      return idx === targetGroupIndex ? [...cleaned, ...selectedUids] : cleaned;
    });
    setGroups(nextGroups.filter((g) => g.length > 0));
    setSelectedUids([]);
    playCardSlide();
  };

  const handleDropCardOnGroup = (targetGroupIndex: number, targetCardUid?: string) => {
    if (!draggedCardUid) return;
    const sourceUid = draggedCardUid;
    setDraggedCardUid(null);

    if (sourceUid === targetCardUid) return;

    const targetGroupOriginal = groups[targetGroupIndex] ?? [];
    const targetCardPosInOriginal = targetCardUid
      ? targetGroupOriginal.indexOf(targetCardUid)
      : -1;

    const stripped = groups.map((g, idx) => {
      if (idx !== targetGroupIndex) return g.filter((u) => u !== sourceUid);
      const filtered = g.filter((u) => u !== sourceUid);
      if (targetCardUid && targetCardPosInOriginal !== -1) {
        const newIdx = filtered.indexOf(targetCardUid);
        const insertAt = newIdx === -1 ? filtered.length : newIdx;
        filtered.splice(insertAt, 0, sourceUid);
      } else {
        filtered.push(sourceUid);
      }
      return filtered;
    });

    setGroups(stripped.filter((g) => g.length > 0));
    playCardSlide();
  };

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

  const handleDrawClosedClick = () => {
    if (!isDrawPhase) return;
    void runAction(onDrawClosed).then((res) => {
      if (res?.ok) playCardSlide();
    });
  };

  const handleDrawOpenClick = () => {
    if (!isDrawPhase) return;
    if (tableState.openTopBlockedAsWild) {
      setActionError('Picking a wild or joker card from the open pile is disabled in this room.');
      return;
    }
    void runAction(onDrawOpen).then((res) => {
      if (res?.ok) playCardSlide();
    });
  };

  const handleDiscardSelected = () => {
    if (!isDiscardPhase) return;
    if (selectedUids.length !== 1) {
      setActionError('Select 1 card to discard.');
      return;
    }
    const uid = selectedUids[0];
    void runAction(() => onDiscard(uid)).then((res) => {
      if (res?.ok) {
        setSelectedUids([]);
        playCardPlace();
      }
    });
  };

  const handleDeclareSelected = () => {
    if (!isDiscardPhase) return;
    if (selectedUids.length !== 1) {
      setActionError('Select 1 finish card to discard when declaring.');
      return;
    }
    const finishUid = selectedUids[0];
    const submittedGroups = groups
      .map((g) => g.filter((u) => u !== finishUid))
      .filter((g) => g.length > 0);

    void runAction(() => onDeclare(finishUid, submittedGroups)).then((res) => {
      if (res?.ok) {
        setSelectedUids([]);
        playWinSound();
      }
    });
  };

  const getGroupBadgeStyle = (type: string) => {
    switch (type) {
      case 'pure_sequence':
        return 'border-[#4cc38a]/35 bg-[#4cc38a]/15 text-[#8ee6ba]';
      case 'impure_sequence':
        return 'border-white/20 bg-black/30 text-[#efe9de]';
      case 'set':
        return 'border-[#d4a24c]/40 bg-[#d4a24c]/20 text-[#f0ca7d]';
      default:
        return 'border-white/12 bg-black/30 text-[#aaa398]';
    }
  };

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
            className="inline-flex h-8 items-center gap-2 rounded-full border border-white/15 bg-black/25 px-3 text-xs font-medium text-[#efe9de] backdrop-blur-xs transition-colors duration-150 hover:bg-black/40 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 text-[#efe9de]/80" strokeWidth={1.5} />
            <span>Leave</span>
          </button>

          <button
            type="button"
            onClick={handleCopyCode}
            title="Copy room code"
            className="inline-flex h-8 items-center gap-2 rounded-full border border-white/15 bg-black/25 px-3 font-mono text-xs font-medium text-[#e2b668] backdrop-blur-xs transition-colors duration-150 hover:bg-black/40 cursor-pointer"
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
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/25 text-[#efe9de] backdrop-blur-xs transition-colors duration-150 hover:bg-black/40 cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-[#efe9de]/85" strokeWidth={1.5} />
            ) : (
              <VolumeX className="h-4 w-4 text-[#efe9de]/60" strokeWidth={1.5} />
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowRules(true)}
            className="inline-flex h-8 items-center gap-2 rounded-full border border-white/15 bg-black/25 px-3 text-xs font-medium text-[#efe9de] backdrop-blur-xs transition-colors duration-150 hover:bg-black/40 cursor-pointer"
          >
            <BookOpen className="h-4 w-4 text-[#efe9de]/80" strokeWidth={1.5} />
            <span className="hidden sm:inline">Rules</span>
          </button>
        </div>

        {/* Turn Status Pill */}
        <div
          className={`inline-flex h-8 items-center gap-2 rounded-full border px-4 text-xs font-medium backdrop-blur-xs ${
            isMyTurn
              ? 'border-[#d4a24c]/70 bg-black/35 text-[#f0ca7d]'
              : 'border-white/15 bg-black/25 text-[#efe9de]'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${isMyTurn ? 'bg-[#d4a24c]' : 'bg-white/40'}`}
          />
          <span>
            {status === 'round_over'
              ? 'Round complete'
              : isDrawPhase
                ? 'Your turn — draw 1 card'
                : isDiscardPhase
                  ? 'Your turn — discard 1 card or declare'
                  : `${activePlayer?.name ?? 'Opponent'} to play`}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex h-8 items-center rounded-full border border-white/15 bg-black/25 px-3.5 font-mono text-xs tabular-nums text-[#efe9de]">
            Round {roundNumber}
          </div>
          <div className="inline-flex h-8 items-center rounded-full border border-white/15 bg-black/25 px-3.5 font-mono text-xs tabular-nums text-[#e2b668]">
            {me?.score ?? 0} pts
          </div>
        </div>
      </header>

      {/* Opponents Row */}
      <section className="mx-auto mt-4 flex w-full max-w-5xl flex-wrap items-center justify-center gap-3">
        {opponents.map((opp) => {
          const isTurn = status === 'playing' && tableState.activeTurnPlayerId === opp.id;
          return (
            <div
              key={opp.id}
              className={`flex items-center gap-3 rounded-xl border px-3.5 py-2 backdrop-blur-xs transition-[background-color,border-color] duration-150 ${
                isTurn ? 'border-[#d4a24c] bg-black/40' : 'border-white/12 bg-black/25'
              }`}
            >
              <div className="flex -space-x-4">
                {Array.from({ length: Math.min(4, opp.cardCount) }).map((_, i) => (
                  <div
                    key={i}
                    style={{ boxShadow: RESTING_SHADOW }}
                    className="w-7 rounded-md"
                  >
                    <Card cardId="BACK" size="fluid" cardBack={DEFAULT_CARD_BACK} />
                  </div>
                ))}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-xs font-medium text-[#efe9de]">{opp.name}</span>
                  {opp.isBot && (
                    <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-[#aaa398]">
                      Bot
                    </span>
                  )}
                  {!opp.isConnected && !opp.isBot && (
                    <span title="Disconnected" className="inline-flex">
                      <WifiOff className="h-3.5 w-3.5 text-[#e5484d]" strokeWidth={1.5} />
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-2 font-mono text-xs tabular-nums text-[#efe9de]/75">
                  <span>{opp.cardCount} cards</span>
                  <span className="text-white/25">•</span>
                  <span className="text-[#e2b668]">{opp.score} pts</span>
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* Center Table: Closed Deck + Wild Indicator + Open Discard Pile */}
      <main className="mx-auto my-4 flex w-full max-w-4xl flex-col items-center justify-center gap-4">
        <div className="flex flex-wrap items-center justify-center gap-8 sm:gap-12">
          {/* Closed Deck + Tucked Wild Card */}
          <div className="flex flex-col items-center gap-2">
            <div className="relative flex items-center">
              <div
                title={`Wild Joker Rank: ${tableState.wildRank}s`}
                style={{ boxShadow: RESTING_SHADOW }}
                className="relative -mr-9 -rotate-12 rounded-lg"
              >
                <div className="w-16 sm:w-20">
                  <Card cardId={tableState.wildCard.code} size="fluid" />
                </div>
                <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md border border-[#161513]/20 bg-[#d4a24c] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#161513]">
                  Wild {tableState.wildRank}
                </span>
              </div>

              <button
                type="button"
                disabled={!isDrawPhase || busy}
                onClick={handleDrawClosedClick}
                style={{ boxShadow: isDrawPhase ? LIFTED_SHADOW : RESTING_SHADOW }}
                className={`relative z-10 w-20 sm:w-24 rounded-lg transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isDrawPhase
                    ? 'cursor-pointer ring-1 ring-[#d4a24c] hover:-translate-y-1'
                    : 'cursor-default'
                }`}
              >
                <Card cardId="BACK" size="fluid" cardBack={DEFAULT_CARD_BACK} />
                <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/65 px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-[#efe9de]">
                  {tableState.closedDeckCount}
                </span>
              </button>
            </div>
            <span className="text-xs font-medium text-[#efe9de]/80">
              {isDrawPhase ? 'Draw closed' : 'Closed deck'}
            </span>
          </div>

          {/* Open Discard Pile */}
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              disabled={(!isDrawPhase && !(isDiscardPhase && selectedUids.length === 1)) || busy}
              onClick={() => {
                if (isDrawPhase) handleDrawOpenClick();
                else if (isDiscardPhase && selectedUids.length === 1) handleDiscardSelected();
              }}
              style={{
                boxShadow:
                  isDrawPhase && !tableState.openTopBlockedAsWild && tableState.openPileTop
                    ? LIFTED_SHADOW
                    : RESTING_SHADOW,
              }}
              className={`relative w-20 sm:w-24 rounded-lg transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isDrawPhase && !tableState.openTopBlockedAsWild && tableState.openPileTop
                  ? 'cursor-pointer ring-1 ring-[#d4a24c] hover:-translate-y-1'
                  : isDiscardPhase && selectedUids.length === 1
                    ? 'cursor-pointer ring-1 ring-white/50 hover:-translate-y-1'
                    : 'cursor-default'
              }`}
            >
              {tableState.openPileTop ? (
                <div className="relative">
                  <Card cardId={tableState.openPileTop.code} size="fluid" />
                  <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/65 px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-[#efe9de]">
                    {tableState.openPileCount}
                  </span>
                  {tableState.openTopBlockedAsWild && isDrawPhase && (
                    <span className="absolute inset-x-1 top-1.5 inline-flex items-center justify-center gap-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] font-medium text-[#e2b668]">
                      <Lock className="h-3.5 w-3.5" strokeWidth={1.5} />
                      Wild
                    </span>
                  )}
                </div>
              ) : (
                <Card cardId="EMPTY" empty size="fluid" />
              )}
            </button>
            <span className="text-xs font-medium text-[#efe9de]/80">
              {isDrawPhase
                ? tableState.openTopBlockedAsWild
                  ? 'Wild blocked'
                  : 'Draw open pile'
                : isDiscardPhase && selectedUids.length === 1
                  ? 'Discard selected'
                  : 'Open pile'}
            </span>
          </div>

          {/* Declare / Show Target Slot */}
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              disabled={!isDiscardPhase || selectedUids.length !== 1 || busy}
              onClick={handleDeclareSelected}
              className={`flex aspect-[5/7] w-20 sm:w-24 flex-col items-center justify-center rounded-lg border border-dashed p-2 text-center transition-[background-color,border-color,color] duration-150 ${
                isDiscardPhase && readiness.readyToDeclare
                  ? 'cursor-pointer border-[#d4a24c] bg-[#d4a24c]/18 text-[#f0ca7d] hover:bg-[#d4a24c]/25'
                  : isDiscardPhase && selectedUids.length === 1
                    ? 'cursor-pointer border-white/35 bg-black/25 text-[#efe9de] hover:border-white/55'
                    : 'cursor-default border-white/15 bg-black/20 text-[#efe9de]/45'
              }`}
            >
              <Trophy className="mb-1.5 h-4 w-4" strokeWidth={1.5} />
              <span className="text-xs font-medium leading-tight">
                {isDiscardPhase && selectedUids.length === 1 ? 'Declare' : 'Show slot'}
              </span>
            </button>
            <span className="text-xs text-[#efe9de]/70">Finish card</span>
          </div>
        </div>

        <div className="rounded-full border border-white/12 bg-black/25 px-4 py-1 text-xs text-[#efe9de]/85">
          {tableState.lastAction}
        </div>

        {actionError && (
          <div
            role="alert"
            className="flex max-w-xl items-center gap-2 rounded-xl border border-[#e5484d]/40 bg-[#1c1a18]/95 px-4 py-2 text-xs text-[#ffb4b6]"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-[#e5484d]" strokeWidth={1.5} />
            <span>{actionError}</span>
          </div>
        )}
      </main>

      {/* Player's Hand & Meld Organizer */}
      <section className="mx-auto w-full max-w-6xl space-y-4 rounded-2xl border border-white/12 bg-black/25 p-4 backdrop-blur-xs">
        {/* Toolbar & Readiness Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setGroups(autoGroupHand(myHand, tableState.wildRank));
                setSelectedUids([]);
                playCardSlide();
              }}
              className="inline-flex h-8 items-center gap-2 rounded-lg border border-white/15 bg-black/30 px-3 text-xs font-medium text-[#e2b668] transition-colors duration-150 hover:bg-black/45 cursor-pointer"
            >
              <LayoutGrid className="h-4 w-4 text-[#d4a24c]" strokeWidth={1.5} />
              Auto-group
            </button>

            <button
              type="button"
              onClick={() => {
                setGroups(groupHandBySuit(myHand, tableState.wildRank));
                setSelectedUids([]);
                playCardSlide();
              }}
              className="inline-flex h-8 items-center gap-2 rounded-lg border border-white/15 bg-black/25 px-3 text-xs font-medium text-[#efe9de] transition-colors duration-150 hover:bg-black/40 cursor-pointer"
            >
              <Layers className="h-4 w-4 text-[#efe9de]/75" strokeWidth={1.5} />
              Sort suit
            </button>

            <button
              type="button"
              onClick={() => {
                setGroups(groupHandByRank(myHand));
                setSelectedUids([]);
                playCardSlide();
              }}
              className="inline-flex h-8 items-center gap-2 rounded-lg border border-white/15 bg-black/25 px-3 text-xs font-medium text-[#efe9de] transition-colors duration-150 hover:bg-black/40 cursor-pointer"
            >
              Sort rank
            </button>

            {selectedUids.length >= 1 && (
              <button
                type="button"
                onClick={handleCreateNewGroupFromSelected}
                className="inline-flex h-8 items-center gap-2 rounded-lg border border-[#d4a24c]/60 bg-[#d4a24c]/18 px-3 text-xs font-medium text-[#f0ca7d] transition-colors duration-150 hover:bg-[#d4a24c]/28 cursor-pointer"
              >
                <FolderPlus className="h-4 w-4" strokeWidth={1.5} />
                New group ({selectedUids.length})
              </button>
            )}

            {selectedUids.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedUids([])}
                className="inline-flex h-8 items-center rounded-lg px-2.5 text-xs text-[#efe9de]/70 transition-colors duration-150 hover:text-white cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
              <span
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 ${
                  readiness.pureCount >= 1
                    ? 'border-[#4cc38a]/40 bg-[#4cc38a]/15 text-[#8ee6ba]'
                    : 'border-white/12 bg-black/25 text-[#efe9de]/75'
                }`}
              >
                {readiness.pureCount >= 1 && (
                  <CheckCircle2 className="h-4 w-4 text-[#4cc38a]" strokeWidth={1.5} />
                )}
                Pure {readiness.pureCount}/1
              </span>
              <span
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 ${
                  readiness.seqCount >= 2
                    ? 'border-[#4cc38a]/40 bg-[#4cc38a]/15 text-[#8ee6ba]'
                    : 'border-white/12 bg-black/25 text-[#efe9de]/75'
                }`}
              >
                {readiness.seqCount >= 2 && (
                  <CheckCircle2 className="h-4 w-4 text-[#4cc38a]" strokeWidth={1.5} />
                )}
                Seqs {readiness.seqCount}/2
              </span>
              <span className="inline-flex h-8 items-center rounded-lg border border-white/12 bg-black/25 px-2.5 text-[#efe9de]">
                Deadwood {readiness.deadwood} pts
              </span>
            </div>

            {isDrawPhase && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleDrawClosedClick}
                  className="h-8 rounded-lg bg-[#d4a24c] px-3 text-xs font-medium text-[#161513] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#dfb363] active:scale-[0.98] cursor-pointer"
                >
                  Draw closed
                </button>
                <button
                  type="button"
                  disabled={busy || tableState.openTopBlockedAsWild || !tableState.openPileTop}
                  onClick={handleDrawOpenClick}
                  className="h-8 rounded-lg border border-white/20 bg-black/35 px-3 text-xs font-medium text-[#efe9de] transition-colors duration-150 hover:bg-black/50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                >
                  Draw open
                </button>
              </div>
            )}

            {isDiscardPhase && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy || selectedUids.length !== 1}
                  onClick={handleDiscardSelected}
                  className="h-8 rounded-lg border border-white/20 bg-black/40 px-3 text-xs font-medium text-[#efe9de] transition-colors duration-150 hover:bg-black/55 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                >
                  Discard
                </button>
                <button
                  type="button"
                  disabled={busy || selectedUids.length !== 1}
                  onClick={handleDeclareSelected}
                  className={`h-8 rounded-lg px-3.5 text-xs font-medium transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer ${
                    readiness.readyToDeclare
                      ? 'bg-[#d4a24c] text-[#161513] hover:bg-[#dfb363]'
                      : 'border border-[#d4a24c]/45 bg-[#d4a24c]/20 text-[#f0ca7d] hover:bg-[#d4a24c]/30'
                  }`}
                >
                  Declare
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Grouped Hand Cards */}
        <div className="flex flex-wrap items-end justify-center gap-4 pt-2 sm:gap-6">
          {groups.map((groupUids, groupIndex) => {
            const cards = groupUids
              .map((u) => cardByUid.get(u))
              .filter((c): c is RummyCard => Boolean(c));
            if (cards.length === 0) return null;

            const evalResult = evaluateClientGroup(
              finishPreviewUid ? cards.filter((c) => c.uid !== finishPreviewUid) : cards,
              tableState.wildRank
            );

            return (
              <div
                key={`grp-${groupIndex}`}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDropCardOnGroup(groupIndex);
                }}
                className="flex flex-col items-center gap-2 rounded-xl border border-white/10 bg-black/20 p-3"
              >
                {/* Group Header */}
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    title={evalResult.reason}
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${getGroupBadgeStyle(
                      evalResult.type
                    )}`}
                  >
                    {evalResult.label}
                    {!evalResult.valid && evalResult.points > 0 ? ` (${evalResult.points})` : ''}
                  </span>

                  {selectedUids.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleMoveSelectedToGroup(groupIndex)}
                      className="rounded-md border border-[#d4a24c]/50 bg-[#d4a24c]/15 px-2 py-0.5 text-[11px] font-medium text-[#f0ca7d] transition-colors duration-150 hover:bg-[#d4a24c]/28 cursor-pointer"
                    >
                      Move here
                    </button>
                  )}
                </div>

                {/* Fanned Cards in Group */}
                <div className="flex items-end -space-x-6 pt-2 sm:-space-x-7">
                  {cards.map((card) => {
                    const isSelected = selectedUids.includes(card.uid);
                    const isWild = isWildCard(card, tableState.wildRank);
                    const isJustOpen = card.uid === tableState.justDrawnFromOpenUid;
                    const pts = getCardPoints(card, tableState.wildRank);

                    return (
                      <div
                        key={card.uid}
                        draggable
                        onDragStart={() => setDraggedCardUid(card.uid)}
                        onDragEnd={() => setDraggedCardUid(null)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleDropCardOnGroup(groupIndex, card.uid);
                        }}
                        onClick={() => toggleSelectCard(card.uid)}
                        title={`${card.code} (${pts} pts)${isWild ? ' — Wild' : ''}`}
                        style={{ boxShadow: isSelected ? LIFTED_SHADOW : RESTING_SHADOW }}
                        className={`relative w-16 sm:w-20 cursor-pointer rounded-lg transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          isSelected
                            ? '-translate-y-4 ring-2 ring-[#d4a24c] z-20'
                            : 'hover:-translate-y-1.5'
                        }`}
                      >
                        <Card cardId={card.code} size="fluid" />

                        {isWild && (
                          <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded bg-[#d4a24c] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#161513]">
                            Wild
                          </span>
                        )}

                        {isJustOpen && (
                          <span className="absolute bottom-1 left-1 rounded bg-[#161513]/90 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#efe9de]">
                            Open
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-center text-xs text-[#efe9de]/65">
          Click cards to select, drag between groups, or select 1 card to discard or declare
        </p>
      </section>

      {/* Modals */}
      {showRules && (
        <RummyRulesModal
          wildRank={tableState.wildRank}
          allowWildOpenDraw={tableState.allowWildOpenDraw}
          onClose={() => setShowRules(false)}
        />
      )}

      {status === 'round_over' && tableState.roundResult && (
        <RummyRoundResultModal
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
