import { useEffect } from 'react';
import { Award, BookOpen, Crown, RotateCcw, Trophy, X } from 'lucide-react';
import type { CourtPieceRoundResult, CourtSuit } from '../../socket/roomTypes';

export const SUIT_META: Record<
  CourtSuit,
  { name: string; symbol: string; colorClass: string; badgeBg: string }
> = {
  S: {
    name: 'Spades',
    symbol: '♠',
    colorClass: 'text-[#efe9de]',
    badgeBg: 'border-white/15 bg-black/30 text-[#efe9de]',
  },
  H: {
    name: 'Hearts',
    symbol: '♥',
    colorClass: 'text-[#ff7b7e]',
    badgeBg: 'border-[#e5484d]/30 bg-[#e5484d]/15 text-[#ffb4b6]',
  },
  D: {
    name: 'Diamonds',
    symbol: '♦',
    colorClass: 'text-[#ff7b7e]',
    badgeBg: 'border-[#e5484d]/30 bg-[#e5484d]/15 text-[#ffb4b6]',
  },
  C: {
    name: 'Clubs',
    symbol: '♣',
    colorClass: 'text-[#efe9de]',
    badgeBg: 'border-white/15 bg-black/30 text-[#efe9de]',
  },
};

interface RulesModalProps {
  playerCount: number;
  trumpSuit: CourtSuit | null;
  onClose: () => void;
}

export function CourtPieceRulesModal({ playerCount, trumpSuit, onClose }: RulesModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="court-rules-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#1f1b16]/10 bg-[#f7f4ee] p-6 text-[#1f1b16] shadow-[0_8px_24px_rgba(0,0,0,0.18)]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close rules"
          className="absolute right-4 top-4 rounded-lg p-2 text-[#7b7266] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#efe9df] hover:text-[#1f1b16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4a24c]/70 cursor-pointer"
        >
          <X className="h-4 w-4" strokeWidth={1.5} />
        </button>

        <div className="flex items-center gap-2 text-[#1f1b16]">
          <BookOpen className="h-4 w-4 text-[#7b7266]" strokeWidth={1.5} />
          <h2 id="court-rules-title" className="text-lg font-medium">
            Court Piece (Rung) rules
          </h2>
        </div>

        <div className="mt-4 space-y-3 text-sm leading-relaxed text-[#5e554a]">
          <div className="rounded-xl border border-[#1f1b16]/8 bg-[#fdfbf7] p-4">
            <h3 className="font-medium text-[#1f1b16]">1. Two-stage deal and trump call</h3>
            <p className="mt-1 text-xs leading-5">
              Each player receives <strong className="font-medium text-[#1f1b16]">5 cards</strong>{' '}
              first. The <strong className="font-medium text-[#1f1b16]">Trump Caller</strong> (seat
              after the dealer) inspects their 5 cards and chooses the{' '}
              <strong className="font-medium text-[#1f1b16]">Trump Suit (Rung)</strong>
              {trumpSuit ? ` (currently ${SUIT_META[trumpSuit].name})` : ''}. The remaining{' '}
              <strong className="font-medium text-[#1f1b16]">8 cards (4 + 4)</strong> are then dealt
              for 13 cards per player, and the Trump Caller leads Trick 1.
            </p>
          </div>

          <div className="rounded-xl border border-[#1f1b16]/8 bg-[#fdfbf7] p-4">
            <h3 className="font-medium text-[#1f1b16]">2. Follow suit and trick winner</h3>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-xs leading-5">
              <li>
                <strong className="font-medium text-[#1f1b16]">Follow suit:</strong> If you hold at
                least one card of the led suit, you must play that suit.
              </li>
              <li>
                <strong className="font-medium text-[#1f1b16]">Trump (Rung):</strong> Only if you
                hold zero cards of the led suit may you play a trump card or discard another suit.
              </li>
              <li>
                <strong className="font-medium text-[#1f1b16]">Ranking:</strong>{' '}
                <code className="font-mono">A &gt; K &gt; Q &gt; J &gt; 10 &gt; … &gt; 2</code>.
                Highest trump wins the trick; otherwise highest card of the led suit wins. The
                winner leads the next trick.
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-[#1f1b16]/8 bg-[#fdfbf7] p-4">
            <h3 className="font-medium text-[#1f1b16]">3. Scoring and winning a Court</h3>
            <p className="mt-1 text-xs leading-5">
              {playerCount === 4 ? (
                <>
                  <strong className="font-medium text-[#1f1b16]">4-player 2v2 teams:</strong>{' '}
                  Opposite seats partner together (Seats 1 and 3 vs Seats 2 and 4). First team to
                  win <strong className="font-medium text-[#1f1b16]">7 tricks</strong> wins the hand
                  (+1 pt).
                </>
              ) : playerCount === 3 ? (
                <>
                  <strong className="font-medium text-[#1f1b16]">3-player cutthroat:</strong> Every
                  player plays solo. Reaching{' '}
                  <strong className="font-medium text-[#1f1b16]">7 tricks</strong> clinches the hand
                  immediately; otherwise the highest trick total after 13 tricks wins (+1 pt).
                </>
              ) : (
                <>
                  <strong className="font-medium text-[#1f1b16]">2-player 1v1:</strong> Each player
                  receives 13 cards. First to{' '}
                  <strong className="font-medium text-[#1f1b16]">7 tricks</strong> wins the hand
                  (+1 pt).
                </>
              )}{' '}
              Winning the{' '}
              <strong className="font-medium text-[#1f1b16]">first 7 tricks consecutively</strong>{' '}
              (7–0) scores a <strong className="font-medium text-[#1f1b16]">Court</strong> worth{' '}
              <strong className="font-medium text-[#1f1b16]">+2 pts</strong>.
            </p>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg bg-[#1f1b16] px-4 text-xs font-medium text-[#f7f4ee] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#332c24] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4a24c]/70 cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

interface RoundResultModalProps {
  roundNumber: number;
  myPlayerId: string;
  isHost: boolean;
  result: CourtPieceRoundResult;
  onNextRound: () => void;
  onBackToLobby: () => void;
}

export function CourtPieceRoundResultModal({
  roundNumber,
  myPlayerId,
  isHost,
  result,
  onNextRound,
  onBackToLobby,
}: RoundResultModalProps) {
  const iWon = result.winnerIds.includes(myPlayerId);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="court-round-result-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
    >
      <div className="relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#1f1b16]/10 bg-[#f7f4ee] p-6 text-[#1f1b16] shadow-[0_8px_24px_rgba(0,0,0,0.22)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1f1b16]/8 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#efe9df] text-[#5e554a]">
              {iWon ? (
                <Trophy className="h-4 w-4" strokeWidth={1.5} />
              ) : (
                <Award className="h-4 w-4" strokeWidth={1.5} />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="court-round-result-title" className="text-lg font-medium">
                  {result.reason}
                </h2>
                {result.isCourt && (
                  <span className="rounded-md border border-[#d4a24c]/35 bg-[#d4a24c]/15 px-2 py-0.5 text-xs font-medium text-[#8f6218]">
                    Court sweep
                  </span>
                )}
              </div>
              <p className="text-xs text-[#7b7266] tabular-nums">
                Round {roundNumber} summary · Highest cumulative match score leads
              </p>
            </div>
          </div>
        </div>

        {result.isTeamMode && (
          <div className="mt-4 grid grid-cols-2 gap-3">
            {[0, 1].map((teamIdx) => {
              const isWinner = result.winningTeamIndex === teamIdx;
              const teamPlayers = result.playerResults.filter((p) => p.teamIndex === teamIdx);
              return (
                <div
                  key={teamIdx}
                  className={`rounded-xl border p-4 ${
                    isWinner
                      ? 'border-[#d4a24c]/50 bg-[#fdf8ed]'
                      : 'border-[#1f1b16]/8 bg-[#fdfbf7]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#1f1b16]">
                      {teamIdx === 0 ? 'Team A (Seats 1 & 3)' : 'Team B (Seats 2 & 4)'}
                    </span>
                    {isWinner && (
                      <Crown className="h-4 w-4 text-[#7b7266]" strokeWidth={1.5} />
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#7b7266]">
                    {teamPlayers.map((p) => p.playerName).join(' & ')}
                  </p>
                  <p className="mt-2 font-mono text-base font-medium tabular-nums text-[#1f1b16]">
                    {result.tricksByTeam[teamIdx] ?? 0} tricks
                  </p>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-4 space-y-2">
          {result.playerResults.map((pr) => (
            <div
              key={pr.playerId}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 ${
                pr.isWinner
                  ? 'border-[#d4a24c]/50 bg-[#fdf8ed]'
                  : 'border-[#1f1b16]/8 bg-[#fdfbf7]'
              }`}
            >
              <div className="flex items-center gap-2">
                {pr.isWinner && <Crown className="h-4 w-4 text-[#7b7266]" strokeWidth={1.5} />}
                <span className="text-sm font-medium text-[#1f1b16]">
                  {pr.playerName}
                  {pr.playerId === myPlayerId ? ' (You)' : ''}
                </span>
                {result.isTeamMode && (
                  <span className="rounded bg-[#efe9df] px-2 py-0.5 text-xs font-medium text-[#5e554a]">
                    {pr.teamIndex === 0 ? 'Team A' : 'Team B'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                <span className="text-[#5e554a]">{pr.tricksWon} tricks</span>
                <span
                  className={
                    pr.pointsEarned > 0 ? 'font-medium text-[#16a34a]' : 'text-[#7b7266]'
                  }
                >
                  +{pr.pointsEarned} pt{pr.pointsEarned === 1 ? '' : 's'}
                </span>
                <span className="rounded-md bg-[#efe9df] px-2 py-1 font-medium text-[#1f1b16]">
                  Total: {pr.totalScore}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-[#1f1b16]/8 pt-4">
          {isHost ? (
            <>
              <button
                type="button"
                onClick={onBackToLobby}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#1f1b16]/12 bg-[#fdfbf7] px-4 text-xs font-medium text-[#5e554a] transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#efe9df] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4a24c]/70 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4 text-[#7b7266]" strokeWidth={1.5} />
                Return to lobby
              </button>
              <button
                type="button"
                onClick={onNextRound}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#d4a24c] px-5 text-sm font-medium text-[#161513] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#dfb363] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4a24c]/70 cursor-pointer"
              >
                Deal Round {roundNumber + 1}
              </button>
            </>
          ) : (
            <span className="text-xs text-[#7b7266]">
              Waiting for host to deal the next round
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
