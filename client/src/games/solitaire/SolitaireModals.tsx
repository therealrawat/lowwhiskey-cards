import { useEffect } from 'react';
import { BarChart3, Maximize2, Minimize2, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { CARD_BACK_OPTIONS, type CardBackId } from '../../config/cardAssets';
import type { DrawMode } from './types';

export interface SolitaireStats {
  gamesPlayed: number;
  gamesWon: number;
  bestScore: number;
  bestTimeSeconds: number | null;
}

const STATS_STORAGE_KEY = 'Lowwhiskey_solitaire_stats_v1';

export function loadSolitaireStats(): SolitaireStats {
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) {
      return { gamesPlayed: 0, gamesWon: 0, bestScore: 0, bestTimeSeconds: null };
    }
    const parsed = JSON.parse(raw) as Partial<SolitaireStats>;
    return {
      gamesPlayed: typeof parsed.gamesPlayed === 'number' ? parsed.gamesPlayed : 0,
      gamesWon: typeof parsed.gamesWon === 'number' ? parsed.gamesWon : 0,
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      bestTimeSeconds: typeof parsed.bestTimeSeconds === 'number' ? parsed.bestTimeSeconds : null,
    };
  } catch {
    return { gamesPlayed: 0, gamesWon: 0, bestScore: 0, bestTimeSeconds: null };
  }
}

export function saveSolitaireStats(stats: SolitaireStats): void {
  try {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

function formatSeconds(sec: number | null): string {
  if (sec === null) return '--:--';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface StatisticsModalProps {
  stats: SolitaireStats;
  onResetStats: () => void;
  onClose: () => void;
}

export function SolitaireStatisticsModal({
  stats,
  onResetStats,
  onClose,
}: StatisticsModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const winRate =
    stats.gamesPlayed > 0 ? Math.round((stats.gamesWon / stats.gamesPlayed) * 100) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="solitaire-stats-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-md rounded-2xl border border-[#1f1b16]/12 bg-[#f7f4ee] p-6 text-[#1f1b16] shadow-[0_16px_40px_rgba(0,0,0,0.28)]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close statistics"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-[#7b7266] transition-colors duration-150 hover:bg-[#efe9df] hover:text-[#1f1b16] cursor-pointer"
        >
          <X className="h-4 w-4" strokeWidth={1.5} />
        </button>

        <div className="flex items-center justify-center gap-2 text-[#1f1b16]">
          <BarChart3 className="h-4 w-4 text-[#7b7266]" strokeWidth={1.5} />
          <h2 id="solitaire-stats-title" className="text-lg font-medium">
            Statistics
          </h2>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-[#1f1b16]/8 bg-[#fdfbf7] p-4 text-center">
            <div className="text-xs text-[#7b7266]">Games played</div>
            <div className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#1f1b16]">
              {stats.gamesPlayed}
            </div>
          </div>
          <div className="rounded-xl border border-[#1f1b16]/8 bg-[#fdfbf7] p-4 text-center">
            <div className="text-xs text-[#7b7266]">Games won</div>
            <div className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#16a34a]">
              {stats.gamesWon}{' '}
              <span className="text-xs font-normal text-[#7b7266]">({winRate}%)</span>
            </div>
          </div>
          <div className="rounded-xl border border-[#1f1b16]/8 bg-[#fdfbf7] p-4 text-center">
            <div className="text-xs text-[#7b7266]">Best time</div>
            <div className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#1f1b16]">
              {formatSeconds(stats.bestTimeSeconds)}
            </div>
          </div>
          <div className="rounded-xl border border-[#1f1b16]/8 bg-[#fdfbf7] p-4 text-center">
            <div className="text-xs text-[#7b7266]">High score</div>
            <div className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#8f6218]">
              {stats.bestScore}
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onResetStats}
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#1f1b16]/15 bg-[#fdfbf7] px-3.5 text-xs font-medium text-[#5e554a] transition-colors duration-150 hover:border-[#dc2626]/40 hover:text-[#dc2626] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
            Reset stats
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-[10px] bg-[#1f1b16] px-5 text-sm font-medium text-[#f7f4ee] transition-colors duration-150 hover:bg-[#352f27] cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

interface OptionsModalProps {
  drawMode: DrawMode;
  cardBack: CardBackId;
  soundEnabled: boolean;
  isFullscreen: boolean;
  onChangeDrawMode: (mode: DrawMode) => void;
  onChangeCardBack: (back: CardBackId) => void;
  onToggleSound: () => void;
  onToggleFullscreen: () => void;
  onClose: () => void;
}

export function SolitaireOptionsModal({
  drawMode,
  cardBack,
  soundEnabled,
  isFullscreen,
  onChangeDrawMode,
  onChangeCardBack,
  onToggleSound,
  onToggleFullscreen,
  onClose,
}: OptionsModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="solitaire-options-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div className="relative max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#1f1b16]/12 bg-[#f7f4ee] p-6 text-[#1f1b16] shadow-[0_16px_40px_rgba(0,0,0,0.28)]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close options"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-[#7b7266] transition-colors duration-150 hover:bg-[#efe9df] hover:text-[#1f1b16] cursor-pointer"
        >
          <X className="h-4 w-4" strokeWidth={1.5} />
        </button>

        <div className="flex items-center justify-center gap-2 text-[#1f1b16]">
          <SlidersHorizontal className="h-4 w-4 text-[#7b7266]" strokeWidth={1.5} />
          <h2 id="solitaire-options-title" className="text-lg font-medium">
            Options
          </h2>
        </div>

        <div className="mt-5 space-y-3">
          {/* Draw Mode */}
          <div className="flex items-center justify-between rounded-xl border border-[#1f1b16]/8 bg-[#fdfbf7] p-3.5">
            <div>
              <div className="text-sm font-medium text-[#1f1b16]">Stock draw mode</div>
              <div className="text-xs text-[#7b7266]">Cards dealt per stock click</div>
            </div>
            <div className="inline-flex rounded-lg border border-[#1f1b16]/10 bg-[#efe9df] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => onChangeDrawMode(1)}
                className={`rounded-md px-3 py-1 font-medium transition-colors duration-150 cursor-pointer ${drawMode === 1
                    ? 'bg-[#1f1b16] text-[#f7f4ee]'
                    : 'text-[#5e554a] hover:text-[#1f1b16]'
                  }`}
              >
                1-Card
              </button>
              <button
                type="button"
                onClick={() => onChangeDrawMode(3)}
                className={`rounded-md px-3 py-1 font-medium transition-colors duration-150 cursor-pointer ${drawMode === 3
                    ? 'bg-[#1f1b16] text-[#f7f4ee]'
                    : 'text-[#5e554a] hover:text-[#1f1b16]'
                  }`}
              >
                3-Card
              </button>
            </div>
          </div>

          {/* Card Back Theme */}
          <div className="rounded-xl border border-[#1f1b16]/8 bg-[#fdfbf7] p-3.5">
            <div className="mb-3">
              <div className="text-sm font-medium text-[#1f1b16]">Card back design</div>
              <div className="text-xs text-[#7b7266]">Choose deck pattern</div>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {CARD_BACK_OPTIONS.map((opt) => {
                const active = cardBack === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeCardBack(opt.id)}
                    className={`flex flex-col items-center gap-1.5 rounded-lg border p-1.5 transition-colors duration-150 cursor-pointer ${active
                        ? 'border-[#1f1b16] bg-[#efe9df]'
                        : 'border-[#1f1b16]/8 bg-[#f7f4ee] hover:border-[#1f1b16]/25'
                      }`}
                  >
                    <img
                      src={opt.src}
                      alt={opt.label}
                      draggable={false}
                      className="h-12 w-auto rounded object-contain"
                    />
                    <span className="text-[11px] font-medium text-[#5e554a]">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sound Effects */}
          <div className="flex items-center justify-between rounded-xl border border-[#1f1b16]/8 bg-[#fdfbf7] p-3.5">
            <div>
              <div className="text-sm font-medium text-[#1f1b16]">Sound effects</div>
              <div className="text-xs text-[#7b7266]">Deal, place, and shuffle audio</div>
            </div>
            <button
              type="button"
              onClick={onToggleSound}
              className={`rounded-lg px-3.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer ${soundEnabled
                  ? 'bg-[#1f1b16] text-[#f7f4ee]'
                  : 'border border-[#1f1b16]/12 bg-[#efe9df] text-[#5e554a]'
                }`}
            >
              {soundEnabled ? 'On' : 'Off'}
            </button>
          </div>

          {/* Fullscreen Toggle */}
          <div className="flex items-center justify-between rounded-xl border border-[#1f1b16]/8 bg-[#fdfbf7] p-3.5">
            <div>
              <div className="text-sm font-medium text-[#1f1b16]">Fullscreen table</div>
              <div className="text-xs text-[#7b7266]">Expand felt to fill screen</div>
            </div>
            <button
              type="button"
              onClick={onToggleFullscreen}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#1f1b16]/15 bg-[#efe9df] px-3.5 py-1 text-xs font-medium text-[#1f1b16] transition-colors duration-150 hover:bg-[#e4ddd0] cursor-pointer"
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5 text-[#7b7266]" strokeWidth={1.5} />
                  Exit
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5 text-[#7b7266]" strokeWidth={1.5} />
                  Enter
                </>
              )}
            </button>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-[10px] bg-[#1f1b16] px-5 text-sm font-medium text-[#f7f4ee] transition-colors duration-150 hover:bg-[#352f27] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
