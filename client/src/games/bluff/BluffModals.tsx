import { useEffect } from 'react';
import { Award, BookOpen, Crown, RotateCcw, Trophy, X } from 'lucide-react';
import { Card } from '../../components/Card';
import type { BluffRank, BluffRoundResult } from '../../socket/roomTypes';

export const BLUFF_RANKS: BluffRank[] = [
  'A',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
];

export const RANK_SINGULAR: Record<BluffRank, string> = {
  A: 'Ace',
  '2': '2',
  '3': '3',
  '4': '4',
  '5': '5',
  '6': '6',
  '7': '7',
  '8': '8',
  '9': '9',
  '10': '10',
  J: 'Jack',
  Q: 'Queen',
  K: 'King',
};

export const RANK_PLURAL: Record<BluffRank, string> = {
  A: 'Aces',
  '2': '2s',
  '3': '3s',
  '4': '4s',
  '5': '5s',
  '6': '6s',
  '7': '7s',
  '8': '8s',
  '9': '9s',
  '10': '10s',
  J: 'Jacks',
  Q: 'Queens',
  K: 'Kings',
};

export function formatRankClaim(count: number, rank: BluffRank): string {
  const word = count === 1 ? RANK_SINGULAR[rank] : RANK_PLURAL[rank];
  return `${count} ${word}`;
}

interface RulesModalProps {
  playerCount: number;
  onClose: () => void;
}

export function BluffRulesModal({ playerCount, onClose }: RulesModalProps) {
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
      aria-labelledby="bluff-rules-title"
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
          <h2 id="bluff-rules-title" className="text-lg font-medium">
            Bluff (Cheat) rules
          </h2>
        </div>

        <div className="mt-4 space-y-3 text-sm leading-relaxed text-[#5e554a]">
          <div className="rounded-xl border border-[#1f1b16]/8 bg-[#fdfbf7] p-4">
            <h3 className="font-medium text-[#1f1b16]">1. Dealing &amp; setting the active rank</h3>
            <p className="mt-1 text-xs leading-5">
              A standard 52-card deck is dealt as evenly as possible among all{' '}
              <strong className="font-medium text-[#1f1b16]">{playerCount} players</strong>. The
              starting player selects <strong className="font-medium text-[#1f1b16]">1 to 4</strong>{' '}
              face-down cards and declares a rank (for example, &ldquo;2 Queens&rdquo;). This sets
              the active rank for the pile.
            </p>
          </div>

          <div className="rounded-xl border border-[#1f1b16]/8 bg-[#fdfbf7] p-4">
            <h3 className="font-medium text-[#1f1b16]">2. Play, Pass, or Call Bluff</h3>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-xs leading-5">
              <li>
                <strong className="font-medium text-[#1f1b16]">Play cards:</strong> Place 1–4
                face-down cards into the center pile claiming they match the active rank (truthfully
                or as a bluff).
              </li>
              <li>
                <strong className="font-medium text-[#1f1b16]">Pass:</strong> Skip your turn. If all
                other players pass consecutively, the center pile is cleared out of play and the
                last player who played leads a fresh rank.
              </li>
              <li>
                <strong className="font-medium text-[#1f1b16]">Call Bluff:</strong> Any player may
                challenge the immediately preceding play.
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-[#1f1b16]/8 bg-[#fdfbf7] p-4">
            <h3 className="font-medium text-[#1f1b16]">3. 3-second reveal &amp; winning</h3>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-xs leading-5">
              <li>
                Challenged cards flip face-up for{' '}
                <strong className="font-medium text-[#1f1b16]">3 seconds</strong>.
              </li>
              <li>
                If <strong className="font-medium text-[#1f1b16]">all</strong> revealed cards match
                the declared rank, the{' '}
                <strong className="font-medium text-[#1f1b16]">Challenger</strong> picks up the
                entire center pile and the challenged player leads next.
              </li>
              <li>
                If <strong className="font-medium text-[#1f1b16]">any</strong> card does not match,
                the <strong className="font-medium text-[#1f1b16]">Bluffer</strong> picks up the
                entire center pile and the Challenger leads next.
              </li>
              <li>
                First player to empty their hand—and survive any final Bluff challenge on their last
                play—wins the round (+1 pt).
              </li>
            </ul>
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
  result: BluffRoundResult;
  onNextRound: () => void;
  onBackToLobby: () => void;
}

export function BluffRoundResultModal({
  roundNumber,
  myPlayerId,
  isHost,
  result,
  onNextRound,
  onBackToLobby,
}: RoundResultModalProps) {
  const iWon = result.winnerId === myPlayerId;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bluff-round-result-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
    >
      <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#1f1b16]/10 bg-[#f7f4ee] p-6 text-[#1f1b16] shadow-[0_8px_24px_rgba(0,0,0,0.22)]">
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
              <h2 id="bluff-round-result-title" className="text-lg font-medium">
                {result.reason}
              </h2>
              <p className="text-xs text-[#7b7266] tabular-nums">
                Round {roundNumber} summary · First to empty their hand scores +1 pt
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          {result.playerResults.map((pr) => (
            <div
              key={pr.playerId}
              className={`rounded-xl border px-4 py-3 ${
                pr.isWinner
                  ? 'border-[#d4a24c]/50 bg-[#fdf8ed]'
                  : 'border-[#1f1b16]/8 bg-[#fdfbf7]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {pr.isWinner && <Crown className="h-4 w-4 text-[#7b7266]" strokeWidth={1.5} />}
                  <span className="text-sm font-medium text-[#1f1b16]">
                    {pr.playerName}
                    {pr.playerId === myPlayerId ? ' (You)' : ''}
                  </span>
                </div>

                <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                  <span className="text-[#5e554a]">
                    {pr.cardsRemaining === 0
                      ? 'Empty hand'
                      : `${pr.cardsRemaining} card${pr.cardsRemaining === 1 ? '' : 's'} left`}
                  </span>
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

              {pr.remainingCards.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {pr.remainingCards.slice(0, 12).map((card) => (
                    <div key={card.uid} className="w-8">
                      <Card cardId={card.code} size="fluid" />
                    </div>
                  ))}
                  {pr.remainingCards.length > 12 && (
                    <span className="inline-flex items-center rounded-md bg-[#efe9df] px-2 py-1 font-mono text-xs text-[#5e554a]">
                      +{pr.remainingCards.length - 12} more
                    </span>
                  )}
                </div>
              )}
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
