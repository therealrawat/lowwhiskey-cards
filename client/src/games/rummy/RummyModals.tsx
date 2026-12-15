import { useEffect } from 'react';
import { Award, BookOpen, Crown, RotateCcw, Trophy, X } from 'lucide-react';
import { Card } from '../../components/Card';
import type { MeldType, RummyRoundResult } from '../../socket/roomTypes';

function getMeldPillStyle(type: MeldType): string {
  switch (type) {
    case 'pure_sequence':
      return 'bg-[#16a34a]/12 text-[#15803d] border-[#16a34a]/25';
    case 'impure_sequence':
      return 'bg-[#efe9df] text-[#5e554a] border-[#1f1b16]/12';
    case 'set':
      return 'bg-[#d4a24c]/18 text-[#8f6218] border-[#d4a24c]/30';
    default:
      return 'bg-[#dc2626]/10 text-[#dc2626] border-[#dc2626]/20';
  }
}

function getMeldLabel(type: MeldType): string {
  switch (type) {
    case 'pure_sequence':
      return 'Pure Seq';
    case 'impure_sequence':
      return 'Impure Seq';
    case 'set':
      return 'Set';
    default:
      return 'Deadwood';
  }
}

interface RulesModalProps {
  wildRank: string;
  allowWildOpenDraw: boolean;
  onClose: () => void;
}

export function RummyRulesModal({ wildRank, allowWildOpenDraw, onClose }: RulesModalProps) {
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
      aria-labelledby="rummy-rules-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#1f1b16]/12 bg-[#f7f4ee] p-6 text-[#1f1b16] shadow-[0_16px_40px_rgba(0,0,0,0.28)]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close rules"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-[#7b7266] transition-colors duration-150 hover:bg-[#efe9df] hover:text-[#1f1b16] cursor-pointer"
        >
          <X className="h-4 w-4" strokeWidth={1.5} />
        </button>

        <div className="flex items-center gap-2 text-[#1f1b16]">
          <BookOpen className="h-4 w-4 text-[#8f6218]" strokeWidth={1.5} />
          <h2 id="rummy-rules-title" className="text-lg font-medium">
            13-Card Indian Rummy Rules
          </h2>
        </div>

        <div className="mt-4 space-y-3 text-sm leading-relaxed text-[#4f483f]">
          <div className="rounded-xl border border-[#1f1b16]/8 bg-[#fdfbf7] p-3.5">
            <h3 className="font-medium text-[#1f1b16]">1. Turn Flow</h3>
            <p className="mt-1 text-xs">
              Draw 1 card from either the <strong>Closed Deck</strong> or the{' '}
              <strong>Open Pile</strong> (currently{' '}
              {allowWildOpenDraw
                ? 'wild/jokers allowed from open pile'
                : 'wild/jokers blocked from open pile'}
              ), then discard 1 card—or select your 14th card as the finish card and click{' '}
              <strong>Declare</strong>.
            </p>
          </div>

          <div className="rounded-xl border border-[#1f1b16]/8 bg-[#fdfbf7] p-3.5">
            <h3 className="font-medium text-[#1f1b16]">2. Declaration Requirements</h3>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-xs">
              <li>
                At least <strong>2 Sequences</strong>, of which at least{' '}
                <strong>1 must be a Pure Sequence</strong> (3+ consecutive same-suit cards with
                zero jokers).
              </li>
              <li>
                Ace works as <strong>A-2-3</strong> or <strong>Q-K-A</strong> (not K-A-2).
              </li>
              <li>
                Remaining cards must form valid <strong>Impure Sequences</strong> or{' '}
                <strong>Sets</strong> (3–4 cards of the same rank in distinct suits).
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-[#1f1b16]/8 bg-[#fdfbf7] p-3.5">
            <h3 className="font-medium text-[#1f1b16]">3. Wild Joker & Scoring</h3>
            <p className="mt-1 text-xs">
              This round&apos;s Wild Rank is <strong>{wildRank}</strong> (all {wildRank}s + printed
              Jokers are wild and worth <strong>0 pts</strong>). Number cards count face value; A,
              J, Q, K count <strong>10 pts</strong> each (capped at 80 pts per round). Lowest total
              score wins!
            </p>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-[10px] bg-[#1f1b16] px-4 text-xs font-medium text-[#f7f4ee] hover:bg-[#332c24] cursor-pointer"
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
  result: RummyRoundResult;
  onNextRound: () => void;
  onBackToLobby: () => void;
}

export function RummyRoundResultModal({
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
      aria-labelledby="rummy-round-result-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
    >
      <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#1f1b16]/12 bg-[#f7f4ee] p-6 text-[#1f1b16] shadow-[0_18px_48px_rgba(0,0,0,0.35)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1f1b16]/10 pb-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                iWon ? 'bg-[#d4a24c]/20 text-[#8f6218]' : 'bg-[#1f1b16]/8 text-[#5e554a]'
              }`}
            >
              {iWon ? (
                <Trophy className="h-4 w-4" strokeWidth={1.5} />
              ) : (
                <Award className="h-4 w-4" strokeWidth={1.5} />
              )}
            </div>
            <div>
              <h2 id="rummy-round-result-title" className="text-lg font-medium">
                {iWon ? `You won Round ${roundNumber}` : result.reason}
              </h2>
              <p className="text-xs text-[#7b7266]">
                Cumulative points across rounds (lowest score leads)
              </p>
            </div>
          </div>

          {result.finishCard && (
            <div className="flex items-center gap-2 rounded-xl border border-[#1f1b16]/10 bg-[#fdfbf7] px-3 py-1.5">
              <span className="text-[11px] font-medium text-[#7b7266]">Finish Card</span>
              <div className="w-8">
                <Card cardId={result.finishCard.code} size="fluid" />
              </div>
            </div>
          )}
        </div>

        <div className="mt-4 space-y-3">
          {result.playerResults.map((pr) => (
            <div
              key={pr.playerId}
              className={`rounded-xl border p-3.5 ${
                pr.isWinner
                  ? 'border-[#d4a24c]/60 bg-[#fdf8ed]'
                  : 'border-[#1f1b16]/8 bg-[#fdfbf7]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {pr.isWinner && <Crown className="h-4 w-4 text-[#8f6218]" strokeWidth={1.5} />}
                  <span className="text-sm font-medium text-[#1f1b16]">
                    {pr.playerName}
                    {pr.playerId === myPlayerId ? ' (You)' : ''}
                  </span>
                  {pr.isWinner && (
                    <span className="rounded-md border border-[#16a34a]/25 bg-[#16a34a]/12 px-2 py-0.5 text-[11px] font-medium text-[#15803d]">
                      Declared
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                  <span
                    className={
                      pr.roundPoints === 0 ? 'text-[#15803d] font-medium' : 'text-[#dc2626]'
                    }
                  >
                    +{pr.roundPoints} pts
                  </span>
                  <span className="rounded-md bg-[#efe9df] px-2 py-0.5 font-medium text-[#1f1b16]">
                    Total: {pr.totalScore}
                  </span>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-3">
                {pr.groups.map((grp, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col gap-1 rounded-lg border border-[#1f1b16]/8 bg-white/70 p-2"
                  >
                    <span
                      className={`self-start rounded border px-1.5 py-0.5 text-[10px] font-medium ${getMeldPillStyle(
                        grp.type
                      )}`}
                    >
                      {getMeldLabel(grp.type)}
                    </span>
                    <div className="flex -space-x-4">
                      {grp.cards.map((card) => (
                        <div key={card.uid} className="w-10 shrink-0 rounded shadow-xs">
                          <Card cardId={card.code} size="fluid" />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

                {pr.ungrouped.length > 0 && (
                  <div className="flex flex-col gap-1 rounded-lg border border-[#e5484d]/20 bg-[#fff5f5] p-2">
                    <span className="self-start rounded border border-[#e5484d]/25 bg-[#e5484d]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#b91c1c]">
                      Deadwood
                    </span>
                    <div className="flex -space-x-4">
                      {pr.ungrouped.map((card) => (
                        <div key={card.uid} className="w-10 shrink-0 rounded shadow-xs">
                          <Card cardId={card.code} size="fluid" />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5 border-t border-[#1f1b16]/10 pt-4">
          {isHost ? (
            <>
              <button
                type="button"
                onClick={onBackToLobby}
                className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-[#1f1b16]/15 bg-white px-4 text-xs font-medium text-[#5e554a] transition-colors duration-150 hover:bg-[#efe9df] cursor-pointer"
              >
                <RotateCcw className="h-4 w-4 text-[#7b7266]" strokeWidth={1.5} />
                Return to lobby
              </button>
              <button
                type="button"
                onClick={onNextRound}
                className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-[#d4a24c] px-5 text-sm font-medium text-[#161513] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#dfb363] active:scale-[0.98] cursor-pointer"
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
