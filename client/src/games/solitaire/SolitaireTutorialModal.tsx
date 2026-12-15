import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Play,
  RefreshCw,
  Wand2,
  X,
} from 'lucide-react';
import { Card } from '../../components/Card';

interface TutorialSlide {
  section: string;
  description: string;
  renderVisual: () => ReactNode;
}

const TUTORIAL_SLIDES: TutorialSlide[] = [
  {
    section: 'Goal',
    description:
      'Move all 52 cards to the 4 foundation piles, building each suit from Ace to King.',
    renderVisual: () => (
      <div className="flex flex-col items-center justify-center gap-3">
        <div className="flex items-center gap-2">
          <div className="flex items-end -space-x-3">
            <Card cardId="7C" size="sm" />
            <Card cardId="KS" size="sm" />
            <Card cardId="KH" size="sm" />
          </div>
          <ArrowRight className="h-5 w-5 text-[#e2b668]" strokeWidth={1.5} />
          <div className="flex items-center gap-1.5">
            <Card cardId="AS" size="sm" />
            <Card cardId="AH" size="sm" />
            <Card cardId="AD" size="sm" />
            <Card cardId="AC" size="sm" />
          </div>
        </div>
      </div>
    ),
  },
  {
    section: 'Foundations',
    description:
      'Start each empty foundation pile with an Ace, then build upward in the same suit from A through K.',
    renderVisual: () => (
      <div className="flex items-center justify-center gap-2 sm:gap-3">
        <Card cardId="AS" size="sm" />
        <ArrowRight className="h-4 w-4 text-[#efe9de]/70" strokeWidth={1.5} />
        <Card cardId="2S" size="sm" />
        <ArrowRight className="h-4 w-4 text-[#efe9de]/70" strokeWidth={1.5} />
        <Card cardId="3S" size="sm" />
        <div className="ml-2 hidden sm:block">
          <Card cardId="EMPTY" size="sm" />
        </div>
      </div>
    ),
  },
  {
    section: 'Tableau columns',
    description:
      'Build the 7 tableau columns downward in rank while alternating colors (red on black, black on red).',
    renderVisual: () => (
      <div className="flex items-center justify-center gap-4">
        <div className="relative h-28 w-16">
          <div className="absolute top-0 left-0">
            <Card cardId="9S" size="sm" />
          </div>
          <div className="absolute top-5 left-0">
            <Card cardId="8H" size="sm" />
          </div>
          <div className="absolute top-10 left-0">
            <Card cardId="7C" size="sm" />
          </div>
        </div>
        <div className="space-y-1 text-left text-xs text-[#efe9de]">
          <p className="font-medium text-[#e2b668]">Descending and alternating</p>
          <p className="text-[#efe9de]/80">9♠ (Black) → 8♥ (Red) → 7♣ (Black)</p>
        </div>
      </div>
    ),
  },
  {
    section: 'Moving stacks',
    description:
      'Drag any face-up card in a column to lift and move that card together with every card stacked on top of it.',
    renderVisual: () => (
      <div className="flex items-center justify-center gap-3">
        <div className="relative h-24 w-16">
          <div className="absolute top-0 left-0">
            <Card cardId="7H" size="sm" />
          </div>
          <div className="absolute top-5 left-0">
            <Card cardId="6S" size="sm" />
          </div>
        </div>
        <ArrowRight className="h-5 w-5 text-[#e2b668]" strokeWidth={1.5} />
        <Card cardId="8C" size="sm" />
      </div>
    ),
  },
  {
    section: 'Revealing hidden cards',
    description:
      'Moving all face-up cards off a face-down tableau card automatically flips that hidden card face-up.',
    renderVisual: () => (
      <div className="flex items-center justify-center gap-3">
        <div className="relative h-24 w-16">
          <div className="absolute top-0 left-0">
            <Card cardId="BACK" size="sm" />
          </div>
          <div className="absolute top-4 left-0 opacity-60">
            <Card cardId="10D" size="sm" />
          </div>
        </div>
        <ArrowRight className="h-5 w-5 text-[#efe9de]/70" strokeWidth={1.5} />
        <Card cardId="QD" size="sm" />
      </div>
    ),
  },
  {
    section: 'Empty columns',
    description:
      'Only a King, or a face-up stack beginning with a King, can be placed into an empty tableau column.',
    renderVisual: () => (
      <div className="flex items-center justify-center gap-3">
        <Card cardId="KS" size="sm" />
        <ArrowRight className="h-5 w-5 text-[#e2b668]" strokeWidth={1.5} />
        <Card cardId="EMPTY" size="sm" />
      </div>
    ),
  },
  {
    section: 'Stock and waste',
    description:
      'Click the Stock pile to deal cards into the Waste pile. When the Stock empties, click it again to recycle the Waste pile.',
    renderVisual: () => (
      <div className="flex items-center justify-center gap-3">
        <Card cardId="BACK" size="sm" />
        <ArrowRight className="h-5 w-5 text-[#efe9de]/70" strokeWidth={1.5} />
        <Card cardId="10H" size="sm" />
        <RefreshCw className="ml-1 h-4 w-4 text-[#efe9de]/70" strokeWidth={1.5} />
      </div>
    ),
  },
  {
    section: '1-card vs. 3-card draw',
    description:
      'Switch between 1-Card Draw (relaxed) and 3-Card Draw (classic challenge) anytime inside Options.',
    renderVisual: () => (
      <div className="flex items-center justify-center gap-6">
        <div className="flex flex-col items-center gap-1.5">
          <Card cardId="AD" size="sm" />
          <span className="font-mono text-[11px] text-[#efe9de]/80">1-Card</span>
        </div>
        <div className="flex flex-col items-center gap-1.5">
          <div className="relative h-20 w-24">
            <div className="absolute left-0 top-0">
              <Card cardId="4C" size="sm" className="opacity-90" />
            </div>
            <div className="absolute left-4 top-0">
              <Card cardId="9D" size="sm" className="opacity-95" />
            </div>
            <div className="absolute left-8 top-0">
              <Card cardId="JH" size="sm" />
            </div>
          </div>
          <span className="font-mono text-[11px] text-[#e2b668]">3-Card</span>
        </div>
      </div>
    ),
  },
  {
    section: 'Tap auto-move, undo, and complete',
    description:
      'Tap any card to glide it smoothly to a valid slot, use Hint or Undo anytime, and press Complete once every hidden card is uncovered.',
    renderVisual: () => (
      <div className="flex items-center justify-center gap-3">
        <Card cardId="QS" size="sm" />
        <Card cardId="KS" size="sm" />
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#d4a24c] px-3 py-1.5 text-xs font-medium text-[#161513]">
          <Wand2 className="h-3.5 w-3.5" strokeWidth={1.5} />
          Complete
        </span>
      </div>
    ),
  },
];

interface WelcomeModalProps {
  onPlay: () => void;
  onOpenTutorial: () => void;
}

export function SolitaireWelcomeModal({ onPlay, onOpenTutorial }: WelcomeModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onPlay();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onPlay]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="solitaire-welcome-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-md rounded-2xl border border-[#1f1b16]/12 bg-[#f7f4ee] p-7 text-center text-[#1f1b16] shadow-[0_16px_40px_rgba(0,0,0,0.28)]">
        <button
          type="button"
          onClick={onPlay}
          aria-label="Close welcome dialog"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-[#7b7266] transition-colors duration-150 hover:bg-[#efe9df] hover:text-[#1f1b16] cursor-pointer"
        >
          <X className="h-4 w-4" strokeWidth={1.5} />
        </button>

        <div className="text-xs font-medium text-[#7b7266]">Lowwhiskey</div>

        <h2
          id="solitaire-welcome-title"
          className="mt-1.5 text-3xl font-medium tracking-[-0.015em] text-[#1f1b16]"
        >
          Klondike Solitaire
        </h2>
        <div aria-hidden="true" className="mt-1.5 flex items-center justify-center gap-2 text-sm text-[#7b7266]">
          <span>♠</span>
          <span className="text-[#b91c1c]">♦</span>
          <span>♣</span>
          <span className="text-[#b91c1c]">♥</span>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-[#5e554a]">
          Classic 7-column patience played offline in your browser with tactile card dragging,
          undo, hints, and auto-complete.
        </p>

        <div className="my-5 border-t border-[#1f1b16]/10 pt-4 text-left">
          <div className="text-xs font-medium text-[#7b7266]">Included</div>
          <p className="mt-1 text-xs text-[#5e554a]">
            9-step visual tutorial and customizable card back designs inside Options
          </p>
        </div>

        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onPlay}
            className="inline-flex h-10 min-w-[112px] items-center justify-center gap-2 rounded-[10px] bg-[#1f1b16] px-5 text-sm font-medium text-[#f7f4ee] transition-colors duration-150 hover:bg-[#352f27] cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-current" strokeWidth={1.5} />
            Play
          </button>
          <button
            type="button"
            onClick={onOpenTutorial}
            className="inline-flex h-10 min-w-[112px] items-center justify-center gap-2 rounded-[10px] border border-[#1f1b16]/15 bg-[#fdfbf7] px-5 text-sm font-medium text-[#1f1b16] transition-colors duration-150 hover:bg-[#efe9df] cursor-pointer"
          >
            <BookOpen className="h-4 w-4 text-[#7b7266]" strokeWidth={1.5} />
            Tutorial
          </button>
        </div>
      </div>
    </div>
  );
}

interface TutorialModalProps {
  onClose: () => void;
}

export function SolitaireTutorialModal({ onClose }: TutorialModalProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const total = TUTORIAL_SLIDES.length;
  const slide = TUTORIAL_SLIDES[stepIndex];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        setStepIndex((prev) => Math.min(total - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        setStepIndex((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, total]);

  const isFirst = stepIndex === 0;
  const isLast = stepIndex === total - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="solitaire-tutorial-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-lg rounded-2xl border border-[#1f1b16]/12 bg-[#f7f4ee] p-6 text-[#1f1b16] shadow-[0_16px_40px_rgba(0,0,0,0.28)]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close tutorial"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-[#7b7266] transition-colors duration-150 hover:bg-[#efe9df] hover:text-[#1f1b16] cursor-pointer"
        >
          <X className="h-4 w-4" strokeWidth={1.5} />
        </button>

        <h2
          id="solitaire-tutorial-title"
          className="text-center text-xl font-medium tracking-[-0.01em] text-[#1f1b16]"
        >
          Tutorial
        </h2>

        {/* Miniature Felt Table Illustration Banner */}
        <div
          style={{
            backgroundColor: '#234f32',
            backgroundImage:
              'radial-gradient(ellipse at center, rgba(46, 108, 67, 0.45) 0%, rgba(35, 79, 50, 0.94) 100%)',
          }}
          className="mt-4 flex min-h-[136px] items-center justify-center overflow-hidden rounded-xl border border-[#1f1b16]/15 p-4"
        >
          {slide.renderVisual()}
        </div>

        <div className="mt-5">
          <h3 className="border-b border-[#1f1b16]/10 pb-2 text-sm font-medium text-[#8f6218]">
            {slide.section}
          </h3>
          <p className="mt-2.5 min-h-[48px] text-sm leading-relaxed text-[#5e554a]">
            {slide.description}
          </p>
        </div>

        {/* Pagination Controls */}
        <div className="mt-6 flex items-center justify-between gap-4">
          <button
            type="button"
            disabled={isFirst}
            onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
            className="inline-flex h-9 min-w-[104px] items-center justify-center gap-1 rounded-[10px] border border-[#1f1b16]/15 bg-[#fdfbf7] px-3.5 text-sm font-medium text-[#1f1b16] transition-colors duration-150 hover:bg-[#efe9df] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4 text-[#7b7266]" strokeWidth={1.5} />
            Previous
          </button>

          <span className="font-mono text-xs tabular-nums text-[#7b7266]">
            {stepIndex + 1} / {total}
          </span>

          {isLast ? (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 min-w-[104px] items-center justify-center gap-1.5 rounded-[10px] bg-[#1f1b16] px-4 text-sm font-medium text-[#f7f4ee] transition-colors duration-150 hover:bg-[#352f27] cursor-pointer"
            >
              Play
              <Play className="h-3.5 w-3.5 fill-current" strokeWidth={1.5} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStepIndex((prev) => Math.min(total - 1, prev + 1))}
              className="inline-flex h-9 min-w-[104px] items-center justify-center gap-1 rounded-[10px] border border-[#1f1b16]/15 bg-[#fdfbf7] px-3.5 text-sm font-medium text-[#1f1b16] transition-colors duration-150 hover:bg-[#efe9df] cursor-pointer"
            >
              Next
              <ChevronRight className="h-4 w-4 text-[#7b7266]" strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
