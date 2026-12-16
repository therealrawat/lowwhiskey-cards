import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Lightbulb,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCw,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Card } from '../../components/Card';
import {
  CARD_BACK_OPTIONS,
  DEFAULT_CARD_BACK,
  type CardBackId,
} from '../../config/cardAssets';
import {
  loadSoundEnabled,
  playCardPlace,
  playCardShuffle,
  playCardSlide,
  playWinSound,
  preloadCardSounds,
  saveSoundEnabled,
} from '../../config/soundEffects';
import {
  canAutoComplete,
  dealNewGame,
  drawFromStock,
  findAutoMoveTarget,
  findHint,
  getValidDestinations,
  moveCards,
  setDrawMode,
  stepAutoComplete,
  undoMove,
} from './engine';
import { FlipCard } from './FlipCard';
import {
  loadSolitaireStats,
  saveSolitaireStats,
  SolitaireOptionsModal,
  SolitaireStatisticsModal,
  type SolitaireStats,
} from './SolitaireModals';
import { SolitaireTutorialModal, SolitaireWelcomeModal } from './SolitaireTutorialModal';
import type {
  DrawMode,
  MoveTarget,
  PileLocation,
  SolitaireCard,
  SolitaireHint,
  SolitaireState,
} from './types';

const GLIDE_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
const LIFTED_SHADOW = '0 14px 28px rgba(0, 0, 0, 0.35), 0 4px 10px rgba(0, 0, 0, 0.22)';
const RESTING_SHADOW = '0 2px 6px rgba(0, 0, 0, 0.22)';
const EMPTY_SLOT_BG = 'rgba(0, 0, 0, 0.22)';
const HINT_BLANK_SLOT_BG = 'rgba(255, 255, 255, 0.16)';
const HINT_BLANK_SLOT_SHADOW = 'inset 0 0 0 2px rgba(255, 255, 255, 0.45)';
const CARD_BACK_STORAGE_KEY = 'Lowwhiskey_card_back_v1';

function loadCardBack(): CardBackId {
  try {
    const raw = localStorage.getItem(CARD_BACK_STORAGE_KEY);
    if (raw && CARD_BACK_OPTIONS.some((opt) => opt.id === raw)) {
      return raw as CardBackId;
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_CARD_BACK;
}

const CORNER_PILL_BASE =
  'w-28 rounded-full border border-white/15 bg-black/25 px-3.5 py-1.5 text-center text-xs font-medium text-[#efe9de] backdrop-blur-xs transition-[background-color,border-color,color,transform] duration-150';

const CORNER_PILL_ENABLED = 'hover:bg-black/40 hover:text-white active:scale-[0.98] cursor-pointer';
const CORNER_PILL_DISABLED = 'opacity-40 cursor-not-allowed';

interface ActiveDragState {
  from: PileLocation;
  cards: SolitaireCard[];
  width: number;
  cardHeight: number;
  faceUpOffset: number;
  initialX: number;
  initialY: number;
}

interface GlideAnimationState {
  id: number;
  cards: SolitaireCard[];
  width: number;
  cardHeight: number;
  faceUpOffset: number;
  fromX: number;
  fromY: number;
  fromScale: number;
  toTarget:
  | { kind: 'destination'; to: MoveTarget; startCardIndex: number }
  | { kind: 'origin'; x: number; y: number };
  durationMs: number;
  hiddenSource?: PileLocation;
  hiddenTarget?: { to: MoveTarget; startCardIndex: number };
}

interface StockDealAnimationState {
  id: number;
  cards: SolitaireCard[];
  fromX: number;
  fromY: number;
  width: number;
}

interface DragSession {
  pointerId: number;
  captureEl: HTMLElement | null;
  from: PileLocation;
  cards: SolitaireCard[];
  startX: number;
  startY: number;
  offsetX: number;
  offsetY: number;
  originRect: DOMRect;
  faceUpOffset: number;
  latestX: number;
  latestY: number;
  active: boolean;
  rafId: number;
}

function formatElapsedTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function computeOverlapArea(
  a: { left: number; top: number; right: number; bottom: number },
  b: DOMRect,
  pad = 18
): number {
  const overlapX = Math.max(0, Math.min(a.right, b.right + pad) - Math.max(a.left, b.left - pad));
  const overlapY = Math.max(0, Math.min(a.bottom, b.bottom + pad) - Math.max(a.top, b.top - pad));
  return overlapX * overlapY;
}

function getFaceUpOffset(cardWidth: number): number {
  return cardWidth > 0 && cardWidth < 72 ? 18 : 28;
}

function getFaceDownOffset(cardWidth: number): number {
  return cardWidth > 0 && cardWidth < 72 ? 8 : 11;
}

export function KlondikeGame() {
  const containerRef = useRef<HTMLDivElement>(null);

  const [game, setGame] = useState<SolitaireState>(() => dealNewGame(1));
  const gameRef = useRef(game);
  gameRef.current = game;

  const [hint, setHint] = useState<SolitaireHint | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isAutoCompleting, setIsAutoCompleting] = useState(false);

  const [showWelcome, setShowWelcome] = useState(true);
  const [showTutorial, setShowTutorial] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => loadSoundEnabled());
  const [cardBack, setCardBack] = useState<CardBackId>(() => loadCardBack());
  const [stats, setStats] = useState<SolitaireStats>(() => loadSolitaireStats());

  // Responsive card width measured from first slot so stack spacing is exact
  const [measuredCardWidth, setMeasuredCardWidth] = useState(104);

  // Dragging, glide, stock-deal, and 3D flip states
  const [activeDrag, setActiveDrag] = useState<ActiveDragState | null>(null);
  const [glideAnim, setGlideAnim] = useState<GlideAnimationState | null>(null);
  const [stockDealAnim, setStockDealAnim] = useState<StockDealAnimationState | null>(null);
  const [flippingCardId, setFlippingCardId] = useState<string | null>(null);

  const activeDragElRef = useRef<HTMLDivElement>(null);
  const glideElRef = useRef<HTMLDivElement>(null);
  const stockDealRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const stockRef = useRef<HTMLButtonElement>(null);
  const wasteCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const foundationRefs = useRef<(HTMLDivElement | null)[]>([null, null, null, null]);
  const tableauColRefs = useRef<(HTMLDivElement | null)[]>([
    null,
    null,
    null,
    null,
    null,
    null,
    null,
  ]);
  const tableauCardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const dragSessionRef = useRef<DragSession | null>(null);
  const glideTimerRef = useRef<number | null>(null);
  const stockDealTimerRef = useRef<number | null>(null);
  const flipTimerRef = useRef<number | null>(null);
  const hintTimerRef = useRef<number | null>(null);
  const animIdCounterRef = useRef(1);

  const dealCountedRef = useRef(false);
  const winCountedRef = useRef(false);

  const timerActive = game.moves > 0 && !game.won;

  useEffect(() => {
    if (!timerActive) return;
    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timerActive]);

  useEffect(() => {
    preloadCardSounds();
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  useEffect(() => {
    const updateCardWidth = () => {
      if (stockRef.current) {
        const width = stockRef.current.getBoundingClientRect().width;
        if (width > 0) setMeasuredCardWidth(width);
      }
    };
    updateCardWidth();
    window.addEventListener('resize', updateCardWidth);
    return () => window.removeEventListener('resize', updateCardWidth);
  }, []);

  // Track games played (on first move) & games won
  useEffect(() => {
    if (game.moves > 0 && !dealCountedRef.current) {
      dealCountedRef.current = true;
      setStats((prev) => {
        const next = { ...prev, gamesPlayed: prev.gamesPlayed + 1 };
        saveSolitaireStats(next);
        return next;
      });
    }
  }, [game.moves]);

  useEffect(() => {
    if (game.won && !winCountedRef.current) {
      winCountedRef.current = true;
      playWinSound();
      setStats((prev) => {
        const next: SolitaireStats = {
          gamesPlayed: prev.gamesPlayed,
          gamesWon: prev.gamesWon + 1,
          bestScore: Math.max(prev.bestScore, game.score),
          bestTimeSeconds:
            prev.bestTimeSeconds === null
              ? elapsedSeconds
              : Math.min(prev.bestTimeSeconds, elapsedSeconds),
        };
        saveSolitaireStats(next);
        return next;
      });
    }
  }, [game.won, game.score, elapsedSeconds]);

  const autoCompleteReady = useMemo(() => canAutoComplete(game), [game]);

  useEffect(() => {
    if (!isAutoCompleting) return;
    if (game.won) {
      setIsAutoCompleting(false);
      return;
    }

    const timeout = window.setTimeout(() => {
      setGame((prev) => {
        const next = stepAutoComplete(prev);
        if (!next) {
          setIsAutoCompleting(false);
          return prev;
        }
        playCardPlace();
        return next;
      });
    }, 85);

    return () => window.clearTimeout(timeout);
  }, [isAutoCompleting, game]);

  const flushActiveAnimations = useCallback(() => {
    if (glideTimerRef.current !== null) {
      window.clearTimeout(glideTimerRef.current);
      glideTimerRef.current = null;
    }
    if (stockDealTimerRef.current !== null) {
      window.clearTimeout(stockDealTimerRef.current);
      stockDealTimerRef.current = null;
    }
    setGlideAnim(null);
    setStockDealAnim(null);
  }, []);

  useEffect(() => {
    return () => {
      if (glideTimerRef.current !== null) window.clearTimeout(glideTimerRef.current);
      if (stockDealTimerRef.current !== null) window.clearTimeout(stockDealTimerRef.current);
      if (flipTimerRef.current !== null) window.clearTimeout(flipTimerRef.current);
      if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
    };
  }, []);

  const triggerTableauRevealFlip = useCallback(
    (prev: SolitaireState, next: SolitaireState, from: PileLocation) => {
      if (from.zone !== 'tableau' || from.cardIndex <= 0) return;
      const prevBelow = prev.tableau[from.col][from.cardIndex - 1];
      const nextBelow = next.tableau[from.col][from.cardIndex - 1];
      if (prevBelow && nextBelow && !prevBelow.faceUp && nextBelow.faceUp) {
        if (flipTimerRef.current !== null) {
          window.clearTimeout(flipTimerRef.current);
        }
        setFlippingCardId(nextBelow.id);
        flipTimerRef.current = window.setTimeout(() => {
          setFlippingCardId(null);
          flipTimerRef.current = null;
        }, 220);
      }
    },
    []
  );

  // Measure target DOM rect and launch GPU glide animation
  useLayoutEffect(() => {
    if (!glideAnim || !glideElRef.current) return;

    const el = glideElRef.current;
    let toX = glideAnim.fromX;
    let toY = glideAnim.fromY;

    if (glideAnim.toTarget.kind === 'origin') {
      toX = glideAnim.toTarget.x;
      toY = glideAnim.toTarget.y;
    } else {
      const { to, startCardIndex } = glideAnim.toTarget;
      let destRect: DOMRect | undefined;
      if (to.zone === 'foundation') {
        destRect = foundationRefs.current[to.index]?.getBoundingClientRect();
      } else {
        destRect = tableauCardRefs.current[`${to.col}-${startCardIndex}`]?.getBoundingClientRect();
      }
      if (destRect) {
        toX = destRect.left;
        toY = destRect.top;
      }
    }

    el.style.transition = 'none';
    el.style.transform = `translate3d(${glideAnim.fromX}px, ${glideAnim.fromY}px, 0) scale(${glideAnim.fromScale})`;
    el.style.boxShadow = glideAnim.fromScale > 1 ? LIFTED_SHADOW : RESTING_SHADOW;

    // Flush initial transform before enabling transition
    void el.getBoundingClientRect();

    el.style.transition = `transform ${glideAnim.durationMs}ms ${GLIDE_EASING}, box-shadow ${glideAnim.durationMs}ms ${GLIDE_EASING}`;
    el.style.transform = `translate3d(${toX}px, ${toY}px, 0) scale(1)`;
    el.style.boxShadow = RESTING_SHADOW;

    glideTimerRef.current = window.setTimeout(() => {
      setGlideAnim(null);
      glideTimerRef.current = null;
    }, glideAnim.durationMs + 20);
  }, [glideAnim]);

  // Measure Waste target slots and glide+flip drawn Stock cards
  useLayoutEffect(() => {
    if (!stockDealAnim) return;

    stockDealAnim.cards.forEach((card) => {
      const floatingEl = stockDealRefs.current[card.id];
      const targetEl = wasteCardRefs.current[card.id];
      if (!floatingEl || !targetEl) return;

      const destRect = targetEl.getBoundingClientRect();
      floatingEl.style.transition = 'none';
      floatingEl.style.transform = `translate3d(${stockDealAnim.fromX}px, ${stockDealAnim.fromY}px, 0)`;

      void floatingEl.getBoundingClientRect();

      floatingEl.style.transition = `transform 200ms ${GLIDE_EASING}`;
      floatingEl.style.transform = `translate3d(${destRect.left}px, ${destRect.top}px, 0)`;
    });

    stockDealTimerRef.current = window.setTimeout(() => {
      setStockDealAnim(null);
      stockDealTimerRef.current = null;
    }, 220);
  }, [stockDealAnim]);

  const commitMoveWithGlide = useCallback(
    (
      from: PileLocation,
      to: MoveTarget,
      cards: SolitaireCard[],
      fromX: number,
      fromY: number,
      fromScale: number,
      width: number,
      cardHeight: number,
      faceUpOffset: number,
      durationMs: number
    ) => {
      const currentGame = gameRef.current;
      const startCardIndex =
        to.zone === 'foundation'
          ? currentGame.foundations[to.index].length
          : currentGame.tableau[to.col].length;

      const nextGame = moveCards(currentGame, from, to);
      if (nextGame === currentGame) return false;

      triggerTableauRevealFlip(currentGame, nextGame, from);
      playCardPlace();
      setHint(null);
      setGame(nextGame);

      setGlideAnim({
        id: animIdCounterRef.current++,
        cards,
        width,
        cardHeight,
        faceUpOffset,
        fromX,
        fromY,
        fromScale,
        toTarget: { kind: 'destination', to, startCardIndex },
        durationMs,
        hiddenTarget: { to, startCardIndex },
      });

      return true;
    },
    [triggerTableauRevealFlip]
  );

  const findBestOverlappingTarget = useCallback(
    (
      from: PileLocation,
      releaseX: number,
      releaseY: number,
      width: number,
      stackHeight: number
    ): MoveTarget | null => {
      const valid = getValidDestinations(gameRef.current, from);
      const dragBox = {
        left: releaseX,
        top: releaseY,
        right: releaseX + width,
        bottom: releaseY + stackHeight,
      };

      let bestTarget: MoveTarget | null = null;
      let bestArea = 0;

      for (const fIdx of valid.foundations) {
        const el = foundationRefs.current[fIdx];
        if (!el) continue;
        const area = computeOverlapArea(dragBox, el.getBoundingClientRect(), 18);
        if (area > bestArea) {
          bestArea = area;
          bestTarget = { zone: 'foundation', index: fIdx };
        }
      }

      for (const col of valid.tableau) {
        const el = tableauColRefs.current[col];
        if (!el) continue;
        const area = computeOverlapArea(dragBox, el.getBoundingClientRect(), 18);
        if (area > bestArea) {
          bestArea = area;
          bestTarget = { zone: 'tableau', col };
        }
      }

      return bestTarget;
    },
    []
  );

  const handleCardPointerDown = useCallback(
    (
      e: ReactPointerEvent<HTMLDivElement>,
      from: PileLocation,
      cards: SolitaireCard[]
    ) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (isAutoCompleting || gameRef.current.won || cards.length === 0) return;

      e.stopPropagation();
      e.preventDefault();
      flushActiveAnimations();

      const rect = e.currentTarget.getBoundingClientRect();
      const faceUpOffset = getFaceUpOffset(rect.width);

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported
      }

      const session: DragSession = {
        pointerId: e.pointerId,
        captureEl: e.currentTarget,
        from,
        cards,
        startX: e.clientX,
        startY: e.clientY,
        offsetX: e.clientX - rect.left,
        offsetY: e.clientY - rect.top,
        originRect: rect,
        faceUpOffset,
        latestX: rect.left,
        latestY: rect.top,
        active: false,
        rafId: 0,
      };

      dragSessionRef.current = session;

      const onPointerMove = (moveEvent: PointerEvent) => {
        const current = dragSessionRef.current;
        if (!current || moveEvent.pointerId !== current.pointerId) return;

        const dx = moveEvent.clientX - current.startX;
        const dy = moveEvent.clientY - current.startY;
        const x = moveEvent.clientX - current.offsetX;
        const y = moveEvent.clientY - current.offsetY;

        current.latestX = x;
        current.latestY = y;

        if (!current.active) {
          if (Math.hypot(dx, dy) < 5) return;
          current.active = true;
          setHint(null);
          setActiveDrag({
            from: current.from,
            cards: current.cards,
            width: current.originRect.width,
            cardHeight: current.originRect.height,
            faceUpOffset: current.faceUpOffset,
            initialX: x,
            initialY: y,
          });
          return;
        }

        if (current.rafId === 0) {
          current.rafId = window.requestAnimationFrame(() => {
            current.rafId = 0;
            if (activeDragElRef.current) {
              activeDragElRef.current.style.transform = `translate3d(${current.latestX}px, ${current.latestY}px, 0) scale(1.03)`;
            }
          });
        }
      };

      const cleanupListeners = () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerCancel);
      };

      const finishPointer = (endEvent: PointerEvent, cancelled: boolean) => {
        const current = dragSessionRef.current;
        if (!current || endEvent.pointerId !== current.pointerId) return;

        cleanupListeners();
        if (current.rafId !== 0) {
          window.cancelAnimationFrame(current.rafId);
        }
        try {
          current.captureEl?.releasePointerCapture(current.pointerId);
        } catch {
          // Ignore
        }
        dragSessionRef.current = null;

        const { from: srcFrom, cards: srcCards, originRect, faceUpOffset: offsetPx } = current;
        const stackHeight = originRect.height + (srcCards.length - 1) * offsetPx;

        if (!current.active) {
          // Click / tap (< 5px travel): auto-move smoothly to best valid slot
          if (cancelled) return;
          const autoTarget = findAutoMoveTarget(gameRef.current, srcFrom);
          if (autoTarget) {
            commitMoveWithGlide(
              srcFrom,
              autoTarget,
              srcCards,
              originRect.left,
              originRect.top,
              1,
              originRect.width,
              originRect.height,
              offsetPx,
              220
            );
          }
          return;
        }

        setActiveDrag(null);

        if (!cancelled) {
          const dropTarget = findBestOverlappingTarget(
            srcFrom,
            current.latestX,
            current.latestY,
            originRect.width,
            stackHeight
          );

          if (dropTarget) {
            const moved = commitMoveWithGlide(
              srcFrom,
              dropTarget,
              srcCards,
              current.latestX,
              current.latestY,
              1.03,
              originRect.width,
              originRect.height,
              offsetPx,
              180
            );
            if (moved) return;
          }
        }

        // Invalid or cancelled drop: glide smoothly back to origin without flashes or shakes
        playCardSlide();
        setGlideAnim({
          id: animIdCounterRef.current++,
          cards: srcCards,
          width: originRect.width,
          cardHeight: originRect.height,
          faceUpOffset: offsetPx,
          fromX: current.latestX,
          fromY: current.latestY,
          fromScale: 1.03,
          toTarget: { kind: 'origin', x: originRect.left, y: originRect.top },
          durationMs: 200,
          hiddenSource: srcFrom,
        });
      };

      const onPointerUp = (upEvent: PointerEvent) => finishPointer(upEvent, false);
      const onPointerCancel = (cancelEvent: PointerEvent) => finishPointer(cancelEvent, true);

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerCancel);
    },
    [
      commitMoveWithGlide,
      findBestOverlappingTarget,
      flushActiveAnimations,
      isAutoCompleting,
    ]
  );

  const handleNewGame = useCallback(
    (mode: DrawMode = gameRef.current.drawMode) => {
      setIsAutoCompleting(false);
      flushActiveAnimations();
      setActiveDrag(null);
      setFlippingCardId(null);
      setHint(null);
      setElapsedSeconds(0);
      dealCountedRef.current = false;
      winCountedRef.current = false;
      playCardShuffle();
      setGame(dealNewGame(mode));
    },
    [flushActiveAnimations]
  );

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      saveSoundEnabled(next);
      return next;
    });
  }, []);

  const handleChangeCardBack = useCallback((nextBack: CardBackId) => {
    setCardBack(nextBack);
    try {
      localStorage.setItem(CARD_BACK_STORAGE_KEY, nextBack);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleDrawModeChange = (mode: DrawMode) => {
    if (isAutoCompleting) return;
    flushActiveAnimations();
    setHint(null);
    setGame((prev) => setDrawMode(prev, mode));
  };

  const handleUndo = () => {
    if (isAutoCompleting || game.history.length === 0) return;
    flushActiveAnimations();
    setFlippingCardId(null);
    setHint(null);
    playCardSlide();
    setGame((prev) => undoMove(prev));
  };

  const handleHint = () => {
    if (isAutoCompleting || game.won) return;
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }

    const nextHint = findHint(game);
    setHint(null);
    if (!nextHint) return;

    window.requestAnimationFrame(() => {
      setHint(nextHint);
      hintTimerRef.current = window.setTimeout(() => {
        setHint(null);
        hintTimerRef.current = null;
      }, 1400);
    });
  };

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen().catch(() => { });
    } else {
      document.exitFullscreen().catch(() => { });
    }
  };

  const handleStockClick = () => {
    if (isAutoCompleting || game.won) return;
    flushActiveAnimations();
    setHint(null);

    const current = gameRef.current;
    if (current.stock.length === 0) {
      if (current.waste.length > 0) {
        playCardShuffle();
        setGame(drawFromStock(current));
      }
      return;
    }

    const stockRect = stockRef.current?.getBoundingClientRect();
    const next = drawFromStock(current);
    const drawnCards = next.waste.slice(current.waste.length);

    playCardSlide();
    setGame(next);

    if (stockRect && drawnCards.length > 0) {
      setStockDealAnim({
        id: animIdCounterRef.current++,
        cards: drawnCards,
        fromX: stockRect.left,
        fromY: stockRect.top,
        width: stockRect.width,
      });
    }
  };

  const visibleWasteCards = useMemo(() => {
    if (game.waste.length === 0) return [];
    const count = game.drawMode === 3 ? 4 : 2;
    return game.waste.slice(-count);
  }, [game.waste, game.drawMode]);

  const hiddenStockDealIds = useMemo(() => {
    if (!stockDealAnim) return new Set<string>();
    return new Set(stockDealAnim.cards.map((c) => c.id));
  }, [stockDealAnim]);

  const isSourceHidden = useCallback(
    (loc: PileLocation): boolean => {
      const checkLoc = (src: PileLocation | undefined | null): boolean => {
        if (!src || src.zone !== loc.zone) return false;
        if (src.zone === 'waste' && loc.zone === 'waste') return true;
        if (src.zone === 'foundation' && loc.zone === 'foundation') {
          return src.index === loc.index;
        }
        if (src.zone === 'tableau' && loc.zone === 'tableau') {
          return src.col === loc.col && loc.cardIndex >= src.cardIndex;
        }
        return false;
      };
      return checkLoc(activeDrag?.from) || checkLoc(glideAnim?.hiddenSource);
    },
    [activeDrag, glideAnim]
  );

  const isTargetHidden = useCallback(
    (target: MoveTarget, cardIndex: number): boolean => {
      const hidden = glideAnim?.hiddenTarget;
      if (!hidden || hidden.to.zone !== target.zone) return false;
      if (hidden.to.zone === 'foundation' && target.zone === 'foundation') {
        return hidden.to.index === target.index && cardIndex >= hidden.startCardIndex;
      }
      if (hidden.to.zone === 'tableau' && target.zone === 'tableau') {
        return hidden.to.col === target.col && cardIndex >= hidden.startCardIndex;
      }
      return false;
    },
    [glideAnim]
  );

  const faceUpOffset = getFaceUpOffset(measuredCardWidth);
  const faceDownOffset = getFaceDownOffset(measuredCardWidth);
  const estimatedCardHeight = Math.round(measuredCardWidth * 1.4);

  const isHintedStock = hint?.from.zone === 'stock';
  const isHintedWaste = hint?.from.zone === 'waste';
  const isHintedFoundationDest = (fIndex: number) =>
    hint?.to?.zone === 'foundation' && hint.to.index === fIndex;
  const isHintedTableauDest = (colIndex: number) =>
    hint?.to?.zone === 'tableau' && hint.to.col === colIndex;
  const isHintedTableauSource = (colIndex: number, cardIndex: number) =>
    hint?.from.zone === 'tableau' &&
    hint.from.col === colIndex &&
    cardIndex >= hint.from.cardIndex;

  return (
    <div
      ref={containerRef}
      style={{
        backgroundColor: '#234f32',
        backgroundImage:
          'radial-gradient(ellipse at center, rgba(46, 108, 67, 0.45) 0%, rgba(35, 79, 50, 0.92) 64%, rgba(21, 52, 32, 1) 100%)',
      }}
      className="relative flex min-h-dvh w-full flex-col justify-between overflow-x-hidden px-3 py-3 text-stone-100 select-none sm:px-6 sm:py-5"
    >
      {/* Top Row Corner HUD */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-full border border-white/15 bg-black/25 px-4 py-1.5 font-mono text-sm font-medium tabular-nums text-[#efe9de]">
            {formatElapsedTime(elapsedSeconds)}
          </div>
          <Link
            to="/single-player"
            title="Back to Single Player menu"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/20 px-3 py-1.5 text-xs font-medium text-[#efe9de]/90 transition-[background-color,color] duration-150 hover:bg-black/35 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span className="hidden sm:inline">Menu</span>
          </Link>
          <button
            type="button"
            onClick={handleToggleSound}
            title={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/20 text-[#efe9de]/90 transition-[background-color,color] duration-150 hover:bg-black/35 hover:text-white cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5" strokeWidth={1.5} />
            ) : (
              <VolumeX className="h-3.5 w-3.5" strokeWidth={1.5} />
            )}
          </button>
        </div>

        {hint && (
          <div className="hidden md:flex items-center gap-2 rounded-full border border-white/15 bg-black/35 px-4 py-1.5 text-xs text-stone-100">
            <Lightbulb className="h-3.5 w-3.5 text-amber-300" />
            <span>{hint.description}</span>
            <button
              type="button"
              onClick={() => setHint(null)}
              className="ml-1 text-stone-300 hover:text-white"
            >
              ×
            </button>
          </div>
        )}

        <div className="flex flex-col items-end gap-1.5">
          <div className="inline-flex min-w-[74px] items-center justify-center gap-1.5 rounded-full border border-white/15 bg-black/25 px-3.5 py-1 font-mono text-xs font-medium tabular-nums text-[#efe9de]">
            <RotateCw className="h-3.5 w-3.5 text-[#efe9de]/80" strokeWidth={1.5} />
            <span>{game.moves}</span>
          </div>
          <div className="inline-flex min-w-[74px] items-center justify-center rounded-full border border-white/15 bg-black/25 px-3.5 py-1 font-mono text-xs font-medium tabular-nums text-[#e2b668]">
            {game.score}
          </div>
        </div>
      </div>

      {hint && (
        <div className="mx-auto mt-2 flex md:hidden items-center gap-2 rounded-full border border-white/15 bg-black/35 px-3.5 py-1 text-[11px] text-stone-100">
          <Lightbulb className="h-3.5 w-3.5 text-amber-300" />
          <span>{hint.description}</span>
        </div>
      )}

      {/* Center Playing Field */}
      <div className="mx-auto my-auto w-full max-w-[920px] py-3 sm:py-4">
        {/* Top Row: Stock, Waste, Spacer, 4 Foundations */}
        <div className="grid grid-cols-7 gap-2 sm:gap-4 lg:gap-5">
          {/* Stock */}
          <div className="flex flex-col items-center">
            <button
              ref={stockRef}
              type="button"
              onClick={handleStockClick}
              aria-label={
                game.stock.length > 0
                  ? `Draw from stock (${game.stock.length} cards left)`
                  : 'Recycle waste pile to stock'
              }
              className="relative w-full rounded-lg focus:outline-none cursor-pointer"
            >
              {game.stock.length > 0 ? (
                <div
                  style={{ boxShadow: RESTING_SHADOW }}
                  className={`relative rounded-lg ${isHintedStock ? 'animate-hint-shake' : ''}`}
                >
                  <Card cardId="BACK" size="fluid" cardBack={cardBack} />
                  <span className="absolute bottom-1.5 right-1.5 rounded bg-black/55 px-1.5 py-0.5 font-mono text-[10px] font-bold text-stone-100">
                    {game.stock.length}
                  </span>
                </div>
              ) : (
                <div
                  style={{
                    backgroundColor: isHintedStock ? HINT_BLANK_SLOT_BG : EMPTY_SLOT_BG,
                    boxShadow: isHintedStock ? HINT_BLANK_SLOT_SHADOW : undefined,
                  }}
                  className="relative flex aspect-[5/7] w-full items-center justify-center rounded-lg transition-colors duration-200"
                >
                  {game.waste.length > 0 && (
                    <RefreshCw className="h-5 w-5 sm:h-6 sm:w-6 text-white/30" />
                  )}
                </div>
              )}
            </button>
          </div>

          {/* Waste */}
          <div className="relative w-full">
            <div
              style={{ backgroundColor: EMPTY_SLOT_BG }}
              className="relative aspect-[5/7] w-full rounded-lg"
            >
              {visibleWasteCards.map((card, idx) => {
                const isTop = idx === visibleWasteCards.length - 1;
                const fanIndex =
                  game.drawMode === 3
                    ? visibleWasteCards.length === 4
                      ? Math.max(0, idx - 1)
                      : idx
                    : 0;
                const offsetPct = fanIndex * 18;
                const hiddenByDeal = hiddenStockDealIds.has(card.id);
                const hiddenByDrag = isTop && isSourceHidden({ zone: 'waste' });

                return (
                  <div
                    key={card.id}
                    ref={(el) => {
                      wasteCardRefs.current[card.id] = el;
                    }}
                    style={{
                      left: `${offsetPct}%`,
                      zIndex: idx + 1,
                      opacity: hiddenByDeal || hiddenByDrag ? 0 : 1,
                      touchAction: isTop ? 'none' : undefined,
                      boxShadow: RESTING_SHADOW,
                    }}
                    className={`absolute top-0 w-full rounded-lg select-none ${
                      isTop ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'
                    } ${isTop && isHintedWaste ? 'animate-hint-shake' : ''}`}
                    onPointerDown={
                      isTop
                        ? (e) => handleCardPointerDown(e, { zone: 'waste' }, [card])
                        : undefined
                    }
                  >
                    <Card cardId={card.id} size="fluid" />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Empty Spacer Slot */}
          <div />

          {/* 4 Foundations */}
          {game.foundations.map((pile, fIndex) => {
            const visibleFoundationCards = pile.slice(-2);
            const topIndex = pile.length - 1;
            const topCard = topIndex >= 0 ? pile[topIndex] : null;

            const topHiddenByDrag = topCard ? isSourceHidden({ zone: 'foundation', index: fIndex }) : false;
            const topHiddenByGlide = topCard
              ? isTargetHidden({ zone: 'foundation', index: fIndex }, topIndex)
              : false;
            const hideTopCard = topHiddenByDrag || topHiddenByGlide;
            const hintFoundationDest = isHintedFoundationDest(fIndex);
            const highlightBlankFoundation = hintFoundationDest && !topCard;

            return (
              <div
                key={fIndex}
                ref={(el) => {
                  foundationRefs.current[fIndex] = el;
                }}
                style={{
                  backgroundColor: highlightBlankFoundation ? HINT_BLANK_SLOT_BG : EMPTY_SLOT_BG,
                  boxShadow: highlightBlankFoundation ? HINT_BLANK_SLOT_SHADOW : undefined,
                }}
                className="relative aspect-[5/7] w-full rounded-lg transition-colors duration-200"
              >
                {visibleFoundationCards.map((card, idx) => {
                  const isTop = idx === visibleFoundationCards.length - 1;
                  const hidden = isTop && hideTopCard;

                  return (
                    <div
                      key={card.id}
                      style={{
                        zIndex: idx + 1,
                        opacity: hidden ? 0 : 1,
                        touchAction: isTop ? 'none' : undefined,
                        boxShadow: RESTING_SHADOW,
                      }}
                      className={`absolute inset-0 rounded-lg select-none ${
                        isTop
                          ? 'cursor-grab active:cursor-grabbing'
                          : 'pointer-events-none'
                      } ${isTop && hintFoundationDest && !hideTopCard ? 'animate-hint-shake-delayed' : ''}`}
                      onPointerDown={
                        isTop
                          ? (e) => {
                              if (!hideTopCard) {
                                handleCardPointerDown(e, { zone: 'foundation', index: fIndex }, [card]);
                              }
                            }
                          : undefined
                      }
                    >
                      <Card cardId={card.id} size="fluid" />
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Bottom Row: 7 Tableau Columns */}
        <div className="mt-4 grid grid-cols-7 gap-2 sm:mt-6 sm:gap-4 lg:gap-5">
          {game.tableau.map((column, colIndex) => {
            let currentTop = 0;
            const offsets = column.map((card, idx) => {
              const offset = currentTop;
              if (idx < column.length - 1) {
                currentTop += card.faceUp ? faceUpOffset : faceDownOffset;
              }
              return offset;
            });
            const containerMinHeight = Math.max(estimatedCardHeight + 16, currentTop + estimatedCardHeight + 16);
            const hintTableauDest = isHintedTableauDest(colIndex);
            const highlightBlankTableau = hintTableauDest && column.length === 0;

            return (
              <div
                key={colIndex}
                ref={(el) => {
                  tableauColRefs.current[colIndex] = el;
                }}
                style={{ minHeight: `${containerMinHeight}px` }}
                className="relative w-full"
              >
                {/* Quiet Empty Column Slot Background */}
                <div
                  style={{
                    backgroundColor: highlightBlankTableau ? HINT_BLANK_SLOT_BG : EMPTY_SLOT_BG,
                    boxShadow: highlightBlankTableau ? HINT_BLANK_SLOT_SHADOW : undefined,
                  }}
                  className="aspect-[5/7] w-full rounded-lg transition-colors duration-200"
                />

                {column.map((card, cardIndex) => {
                  const loc: PileLocation = { zone: 'tableau', col: colIndex, cardIndex };
                  const hiddenByDrag = isSourceHidden(loc);
                  const hiddenByGlide = isTargetHidden({ zone: 'tableau', col: colIndex }, cardIndex);
                  const isFlipping = card.faceUp && flippingCardId === card.id;
                  const isHintSource = isHintedTableauSource(colIndex, cardIndex);
                  const isHintDestCard =
                    hintTableauDest && cardIndex === column.length - 1;

                  return (
                    <div
                      key={card.id}
                      ref={(el) => {
                        tableauCardRefs.current[`${colIndex}-${cardIndex}`] = el;
                      }}
                      style={{
                        top: `${offsets[cardIndex]}px`,
                        zIndex: cardIndex + 1,
                        opacity: hiddenByDrag || hiddenByGlide ? 0 : 1,
                        touchAction: card.faceUp ? 'none' : undefined,
                        boxShadow: RESTING_SHADOW,
                      }}
                      className={`absolute left-0 w-full rounded-lg select-none ${card.faceUp ? 'cursor-grab active:cursor-grabbing' : ''
                        } ${isHintSource
                          ? 'animate-hint-shake'
                          : isHintDestCard
                            ? 'animate-hint-shake-delayed'
                            : ''
                        }`}
                      onPointerDown={
                        card.faceUp
                          ? (e) => handleCardPointerDown(e, loc, column.slice(cardIndex))
                          : undefined
                      }
                    >
                      {isFlipping ? (
                        <FlipCard cardId={card.id} cardBack={cardBack} durationMs={200} />
                      ) : (
                        <Card cardId={card.id} faceDown={!card.faceUp} size="fluid" cardBack={cardBack} />
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Corner Action Clusters */}
      <div className="flex flex-wrap items-end justify-between gap-4 pt-2">
        <div className="flex flex-wrap md:flex-col gap-2">
          <button
            type="button"
            disabled={game.won || isAutoCompleting}
            onClick={handleHint}
            className={`${CORNER_PILL_BASE} ${game.won || isAutoCompleting ? CORNER_PILL_DISABLED : CORNER_PILL_ENABLED
              }`}
          >
            Hint
          </button>
          <button
            type="button"
            disabled={game.history.length === 0 || isAutoCompleting}
            onClick={handleUndo}
            className={`${CORNER_PILL_BASE} ${game.history.length === 0 || isAutoCompleting
                ? CORNER_PILL_DISABLED
                : CORNER_PILL_ENABLED
              }`}
          >
            Undo
          </button>
          <button
            type="button"
            disabled={!autoCompleteReady || isAutoCompleting}
            onClick={() => {
              flushActiveAnimations();
              setHint(null);
              setIsAutoCompleting(true);
            }}
            className={`${CORNER_PILL_BASE} ${autoCompleteReady && !isAutoCompleting
                ? 'bg-amber-400/95 border-amber-300/60 text-emerald-950 font-bold hover:bg-amber-300 cursor-pointer'
                : CORNER_PILL_DISABLED
              }`}
          >
            Complete
          </button>
          <button
            type="button"
            onClick={() => handleNewGame(game.drawMode)}
            className={`${CORNER_PILL_BASE} ${CORNER_PILL_ENABLED}`}
          >
            Restart
          </button>
        </div>

        <div className="flex items-end gap-2">
          <div className="flex flex-wrap md:flex-col gap-2">
            <button
              type="button"
              onClick={() => setShowStats(true)}
              className={`${CORNER_PILL_BASE} ${CORNER_PILL_ENABLED}`}
            >
              Statistics
            </button>
            <button
              type="button"
              onClick={() => setShowTutorial(true)}
              className={`${CORNER_PILL_BASE} ${CORNER_PILL_ENABLED}`}
            >
              Tutorial
            </button>
            <button
              type="button"
              onClick={() => setShowOptions(true)}
              className={`${CORNER_PILL_BASE} ${CORNER_PILL_ENABLED}`}
            >
              Options
            </button>
          </div>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/60 transition hover:bg-black/25 hover:text-white cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* GPU-Accelerated Floating Active Drag Stack Layer */}
      {activeDrag && (
        <div
          ref={activeDragElRef}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: `${activeDrag.width}px`,
            height: `${activeDrag.cardHeight + (activeDrag.cards.length - 1) * activeDrag.faceUpOffset
              }px`,
            zIndex: 999,
            pointerEvents: 'none',
            willChange: 'transform',
            transformOrigin: 'top left',
            transition: 'none',
            transform: `translate3d(${activeDrag.initialX}px, ${activeDrag.initialY}px, 0) scale(1.03)`,
            boxShadow: LIFTED_SHADOW,
            borderRadius: '0.5rem',
          }}
        >
          {activeDrag.cards.map((card, idx) => (
            <div
              key={card.id}
              style={{
                position: 'absolute',
                top: `${idx * activeDrag.faceUpOffset}px`,
                left: 0,
                width: '100%',
                zIndex: idx + 1,
              }}
            >
              <Card cardId={card.id} size="fluid" />
            </div>
          ))}
        </div>
      )}

      {/* Smooth Snap-to-Slot / Return-to-Origin / Auto-Move Glide Layer */}
      {glideAnim && (
        <div
          key={glideAnim.id}
          ref={glideElRef}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: `${glideAnim.width}px`,
            height: `${glideAnim.cardHeight + (glideAnim.cards.length - 1) * glideAnim.faceUpOffset
              }px`,
            zIndex: 999,
            pointerEvents: 'none',
            willChange: 'transform',
            transformOrigin: 'top left',
            borderRadius: '0.5rem',
          }}
        >
          {glideAnim.cards.map((card, idx) => (
            <div
              key={card.id}
              style={{
                position: 'absolute',
                top: `${idx * glideAnim.faceUpOffset}px`,
                left: 0,
                width: '100%',
                zIndex: idx + 1,
              }}
            >
              <Card cardId={card.id} size="fluid" />
            </div>
          ))}
        </div>
      )}

      {/* Smooth Stock Deal Slide + 3D Flip Layer */}
      {stockDealAnim &&
        stockDealAnim.cards.map((card, idx) => (
          <div
            key={`${stockDealAnim.id}-${card.id}`}
            ref={(el) => {
              stockDealRefs.current[card.id] = el;
            }}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              width: `${stockDealAnim.width}px`,
              zIndex: 950 + idx,
              pointerEvents: 'none',
              willChange: 'transform',
              boxShadow: RESTING_SHADOW,
              borderRadius: '0.5rem',
            }}
          >
            <FlipCard cardId={card.id} cardBack={cardBack} durationMs={200} />
          </div>
        ))}

      {/* Welcome, Tutorial, Statistics, Options & Win Modals */}
      {showWelcome && !showTutorial && (
        <SolitaireWelcomeModal
          onPlay={() => setShowWelcome(false)}
          onOpenTutorial={() => {
            setShowWelcome(false);
            setShowTutorial(true);
          }}
        />
      )}

      {showTutorial && <SolitaireTutorialModal onClose={() => setShowTutorial(false)} />}

      {showStats && (
        <SolitaireStatisticsModal
          stats={stats}
          onResetStats={() => {
            const empty = { gamesPlayed: 0, gamesWon: 0, bestScore: 0, bestTimeSeconds: null };
            saveSolitaireStats(empty);
            setStats(empty);
          }}
          onClose={() => setShowStats(false)}
        />
      )}

      {showOptions && (
        <SolitaireOptionsModal
          drawMode={game.drawMode}
          cardBack={cardBack}
          soundEnabled={soundEnabled}
          isFullscreen={isFullscreen}
          onChangeDrawMode={handleDrawModeChange}
          onChangeCardBack={handleChangeCardBack}
          onToggleSound={handleToggleSound}
          onToggleFullscreen={handleToggleFullscreen}
          onClose={() => setShowOptions(false)}
        />
      )}

      {game.won && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="solitaire-win-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#efe9de]/12 bg-[#1c1a18] p-7 text-center shadow-[0_16px_40px_rgba(0,0,0,0.4)]">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[#efe9de]/10 bg-[#262421] text-[#d4a24c]">
              <Trophy className="h-5 w-5" strokeWidth={1.5} />
            </div>
            <div className="text-xs text-[#8a847a]">All four foundations complete</div>
            <h2
              id="solitaire-win-title"
              className="mt-1.5 text-2xl font-medium tracking-[-0.01em] text-[#efe9de]"
            >
              Klondike Solitaire complete
            </h2>

            <div className="mt-6 grid grid-cols-3 gap-3 rounded-xl border border-[#efe9de]/8 bg-[#161513] p-4">
              <div>
                <div className="text-xs text-[#8a847a]">Time</div>
                <div className="mt-1 font-mono text-lg font-medium tabular-nums text-[#efe9de]">
                  {formatElapsedTime(elapsedSeconds)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#8a847a]">Moves</div>
                <div className="mt-1 font-mono text-lg font-medium tabular-nums text-[#efe9de]">
                  {game.moves}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#8a847a]">Score</div>
                <div className="mt-1 font-mono text-lg font-medium tabular-nums text-[#e2b668]">
                  {game.score}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => handleNewGame(game.drawMode)}
                className="h-10 flex-1 rounded-[10px] bg-[#d4a24c] px-4 text-sm font-medium text-[#161513] transition-colors duration-150 hover:bg-[#dfb363] cursor-pointer"
              >
                Play again
              </button>
              <Link
                to="/single-player"
                className="inline-flex h-10 flex-1 items-center justify-center rounded-[10px] border border-[#efe9de]/10 bg-[#262421] px-4 text-sm font-medium text-[#efe9de] transition-colors duration-150 hover:bg-[#2f2c28]"
              >
                Solo menu
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
