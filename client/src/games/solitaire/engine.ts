import type {
  CardColor,
  DrawMode,
  MoveTarget,
  PileLocation,
  Rank,
  SolitaireCard,
  SolitaireHint,
  SolitaireSnapshot,
  SolitaireState,
  Suit,
  ValidDestinations,
} from './types';

export const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];
export const RANKS: readonly Rank[] = [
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

function getSuitColor(suit: Suit): CardColor {
  return suit === 'H' || suit === 'D' ? 'red' : 'black';
}

export function createDeck(): SolitaireCard[] {
  const deck: SolitaireCard[] = [];
  for (const suit of SUITS) {
    RANKS.forEach((rank, idx) => {
      deck.push({
        id: `${rank}${suit}`,
        suit,
        rank,
        rankValue: idx + 1,
        color: getSuitColor(suit),
        faceUp: false,
      });
    });
  }
  return deck;
}

export function shuffleDeck(
  cards: readonly SolitaireCard[],
  rng: () => number = Math.random
): SolitaireCard[] {
  const copy = cards.map((card) => ({ ...card }));
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function clonePile(pile: readonly SolitaireCard[]): SolitaireCard[] {
  return pile.map((card) => ({ ...card }));
}

function createSnapshot(state: SolitaireSnapshot): SolitaireSnapshot {
  return {
    stock: clonePile(state.stock),
    waste: clonePile(state.waste),
    foundations: [
      clonePile(state.foundations[0]),
      clonePile(state.foundations[1]),
      clonePile(state.foundations[2]),
      clonePile(state.foundations[3]),
    ],
    tableau: [
      clonePile(state.tableau[0]),
      clonePile(state.tableau[1]),
      clonePile(state.tableau[2]),
      clonePile(state.tableau[3]),
      clonePile(state.tableau[4]),
      clonePile(state.tableau[5]),
      clonePile(state.tableau[6]),
    ],
    moves: state.moves,
    score: state.score,
    won: state.won,
  };
}

export function dealNewGame(
  drawMode: DrawMode = 1,
  rng: () => number = Math.random
): SolitaireState {
  const deck = shuffleDeck(createDeck(), rng);
  const tableau: SolitaireState['tableau'] = [[], [], [], [], [], [], []];

  let cursor = 0;
  for (let col = 0; col < 7; col++) {
    for (let row = 0; row <= col; row++) {
      const card = { ...deck[cursor++] };
      card.faceUp = row === col;
      tableau[col].push(card);
    }
  }

  const stock = deck.slice(cursor).map((card) => ({ ...card, faceUp: false }));

  return {
    stock,
    waste: [],
    foundations: [[], [], [], []],
    tableau,
    drawMode,
    moves: 0,
    score: 0,
    won: false,
    history: [],
  };
}

export function isGameWon(foundations: SolitaireState['foundations']): boolean {
  return foundations.every((pile) => pile.length === 13);
}

export function canMoveToFoundation(
  card: SolitaireCard,
  foundationPile: readonly SolitaireCard[]
): boolean {
  if (!card.faceUp) return false;
  if (foundationPile.length === 0) {
    return card.rankValue === 1;
  }
  const top = foundationPile[foundationPile.length - 1];
  return card.suit === top.suit && card.rankValue === top.rankValue + 1;
}

export function canMoveToTableau(
  leadingCard: SolitaireCard,
  targetColumn: readonly SolitaireCard[]
): boolean {
  if (!leadingCard.faceUp) return false;
  if (targetColumn.length === 0) {
    return leadingCard.rankValue === 13;
  }
  const top = targetColumn[targetColumn.length - 1];
  if (!top.faceUp) return false;
  return leadingCard.color !== top.color && leadingCard.rankValue === top.rankValue - 1;
}

function getMovingCards(state: SolitaireState, from: PileLocation): SolitaireCard[] | null {
  if (from.zone === 'waste') {
    if (state.waste.length === 0) return null;
    return [state.waste[state.waste.length - 1]];
  }

  if (from.zone === 'foundation') {
    const pile = state.foundations[from.index];
    if (!pile || pile.length === 0) return null;
    return [pile[pile.length - 1]];
  }

  const column = state.tableau[from.col];
  if (!column || from.cardIndex < 0 || from.cardIndex >= column.length) return null;
  const card = column[from.cardIndex];
  if (!card.faceUp) return null;
  return column.slice(from.cardIndex);
}

export function canMoveCards(
  state: SolitaireState,
  from: PileLocation,
  to: MoveTarget
): boolean {
  const moving = getMovingCards(state, from);
  if (!moving || moving.length === 0) return false;

  if (to.zone === 'foundation') {
    if (moving.length !== 1) return false;
    if (from.zone === 'foundation' && from.index === to.index) return false;
    const targetFoundation = state.foundations[to.index];
    return Boolean(targetFoundation && canMoveToFoundation(moving[0], targetFoundation));
  }

  if (from.zone === 'tableau' && from.col === to.col) return false;
  const targetColumn = state.tableau[to.col];
  return Boolean(targetColumn && canMoveToTableau(moving[0], targetColumn));
}

export function getValidDestinations(
  state: SolitaireState,
  from: PileLocation
): ValidDestinations {
  const foundations: number[] = [];
  const tableau: number[] = [];

  for (let i = 0; i < 4; i++) {
    if (canMoveCards(state, from, { zone: 'foundation', index: i })) {
      foundations.push(i);
    }
  }

  for (let col = 0; col < 7; col++) {
    if (canMoveCards(state, from, { zone: 'tableau', col })) {
      tableau.push(col);
    }
  }

  return { foundations, tableau };
}

export function drawFromStock(state: SolitaireState): SolitaireState {
  if (state.won) return state;

  if (state.stock.length === 0 && state.waste.length === 0) {
    return state;
  }

  const prevSnapshot = createSnapshot(state);
  const next = createSnapshot(state);

  if (next.stock.length > 0) {
    const count = Math.min(state.drawMode, next.stock.length);
    for (let i = 0; i < count; i++) {
      const card = next.stock.pop()!;
      card.faceUp = true;
      next.waste.push(card);
    }
  } else {
    // Recycle waste back into stock so the earliest discarded card is drawn first
    next.stock = next.waste.reverse().map((card) => ({ ...card, faceUp: false }));
    next.waste = [];
    next.score = Math.max(0, next.score - 20);
  }

  next.moves += 1;

  return {
    ...next,
    drawMode: state.drawMode,
    history: [...state.history, prevSnapshot],
  };
}

export function moveCards(
  state: SolitaireState,
  from: PileLocation,
  to: MoveTarget
): SolitaireState {
  if (state.won || !canMoveCards(state, from, to)) {
    return state;
  }

  const prevSnapshot = createSnapshot(state);
  const next = createSnapshot(state);

  let moving: SolitaireCard[] = [];
  let scoreDelta = 0;

  if (from.zone === 'waste') {
    moving = [next.waste.pop()!];
  } else if (from.zone === 'foundation') {
    moving = [next.foundations[from.index].pop()!];
  } else {
    const sourceCol = next.tableau[from.col];
    moving = sourceCol.splice(from.cardIndex);
    const exposed = sourceCol[sourceCol.length - 1];
    if (exposed && !exposed.faceUp) {
      exposed.faceUp = true;
      scoreDelta += 5;
    }
  }

  if (to.zone === 'foundation') {
    next.foundations[to.index].push(moving[0]);
    if (from.zone !== 'foundation') {
      scoreDelta += 10;
    }
  } else {
    next.tableau[to.col].push(...moving);
    if (from.zone === 'waste') {
      scoreDelta += 5;
    } else if (from.zone === 'foundation') {
      scoreDelta -= 15;
    }
  }

  next.moves += 1;
  next.score = Math.max(0, next.score + scoreDelta);
  next.won = isGameWon(next.foundations);

  return {
    ...next,
    drawMode: state.drawMode,
    history: [...state.history, prevSnapshot],
  };
}

export function findAutoMoveTarget(
  state: SolitaireState,
  from: PileLocation
): MoveTarget | null {
  const valid = getValidDestinations(state, from);

  // Prefer foundation for single cards (except when already on a foundation)
  if (from.zone !== 'foundation' && valid.foundations.length > 0) {
    return { zone: 'foundation', index: valid.foundations[0] };
  }

  // Prefer non-empty tableau columns over empty ones to avoid redundant King shuffling
  const nonEmptyCol = valid.tableau.find((col) => state.tableau[col].length > 0);
  if (nonEmptyCol !== undefined) {
    return { zone: 'tableau', col: nonEmptyCol };
  }

  if (valid.tableau.length > 0) {
    // Avoid moving a King from an empty base (cardIndex === 0) to another empty column
    if (from.zone === 'tableau' && from.cardIndex === 0) {
      return null;
    }
    return { zone: 'tableau', col: valid.tableau[0] };
  }

  return null;
}

export function undoMove(state: SolitaireState): SolitaireState {
  if (state.history.length === 0) return state;
  const previous = state.history[state.history.length - 1];
  return {
    ...createSnapshot(previous),
    drawMode: state.drawMode,
    history: state.history.slice(0, -1),
  };
}

export function setDrawMode(state: SolitaireState, drawMode: DrawMode): SolitaireState {
  if (state.drawMode === drawMode) return state;
  return {
    ...state,
    drawMode,
  };
}

function getNextFoundationAutoMove(
  state: SolitaireState
): { from: PileLocation; to: MoveTarget; rankValue: number } | null {
  const candidates: { from: PileLocation; to: MoveTarget; rankValue: number }[] = [];

  if (state.waste.length > 0) {
    const wasteCard = state.waste[state.waste.length - 1];
    for (let f = 0; f < 4; f++) {
      if (canMoveToFoundation(wasteCard, state.foundations[f])) {
        candidates.push({
          from: { zone: 'waste' },
          to: { zone: 'foundation', index: f },
          rankValue: wasteCard.rankValue,
        });
        break;
      }
    }
  }

  for (let col = 0; col < 7; col++) {
    const column = state.tableau[col];
    if (column.length === 0) continue;
    const top = column[column.length - 1];
    if (!top.faceUp) continue;
    for (let f = 0; f < 4; f++) {
      if (canMoveToFoundation(top, state.foundations[f])) {
        candidates.push({
          from: { zone: 'tableau', col, cardIndex: column.length - 1 },
          to: { zone: 'foundation', index: f },
          rankValue: top.rankValue,
        });
        break;
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.rankValue - b.rankValue);
  return candidates[0];
}

export function canAutoComplete(state: SolitaireState): boolean {
  if (state.won) return false;
  if (state.stock.length > 0) return false;
  if (state.waste.length > 1) return false;

  const allTableauFaceUp = state.tableau.every((col) => col.every((card) => card.faceUp));
  if (!allTableauFaceUp) return false;

  // Verify deterministically that greedy foundation moves solve the remaining cards
  let sim: SolitaireState = {
    ...createSnapshot(state),
    drawMode: state.drawMode,
    history: [],
  };

  for (let step = 0; step < 52; step++) {
    if (sim.won) return true;
    const nextMove = getNextFoundationAutoMove(sim);
    if (!nextMove) return false;
    sim = moveCards(sim, nextMove.from, nextMove.to);
  }

  return sim.won;
}

export function stepAutoComplete(state: SolitaireState): SolitaireState | null {
  if (state.won) return null;
  const nextMove = getNextFoundationAutoMove(state);
  if (!nextMove) return null;
  return moveCards(state, nextMove.from, nextMove.to);
}

export function findHint(state: SolitaireState): SolitaireHint | null {
  if (state.won) return null;

  // 1. Move any Ace/2 or top tableau card to foundation if it exposes a hidden card or is safe
  for (let col = 0; col < 7; col++) {
    const column = state.tableau[col];
    if (column.length === 0) continue;
    const topIdx = column.length - 1;
    const topCard = column[topIdx];
    for (let f = 0; f < 4; f++) {
      if (canMoveToFoundation(topCard, state.foundations[f])) {
        return {
          from: { zone: 'tableau', col, cardIndex: topIdx },
          to: { zone: 'foundation', index: f },
          description: `Move ${topCard.id} from column ${col + 1} to foundation`,
        };
      }
    }
  }

  // 2. Waste card to foundation
  if (state.waste.length > 0) {
    const wasteCard = state.waste[state.waste.length - 1];
    for (let f = 0; f < 4; f++) {
      if (canMoveToFoundation(wasteCard, state.foundations[f])) {
        return {
          from: { zone: 'waste' },
          to: { zone: 'foundation', index: f },
          description: `Move ${wasteCard.id} from waste to foundation`,
        };
      }
    }
  }

  // 3. Tableau move that uncovers a face-down card or moves a non-base King to an empty slot
  for (let col = 0; col < 7; col++) {
    const column = state.tableau[col];
    const firstFaceUpIdx = column.findIndex((c) => c.faceUp);
    if (firstFaceUpIdx === -1) continue;

    const leadCard = column[firstFaceUpIdx];
    const revealsHidden = firstFaceUpIdx > 0;

    for (let targetCol = 0; targetCol < 7; targetCol++) {
      if (targetCol === col) continue;
      if (!canMoveToTableau(leadCard, state.tableau[targetCol])) continue;

      // Skip pointless King move from base of one empty column to another empty column
      if (leadCard.rankValue === 13 && firstFaceUpIdx === 0 && state.tableau[targetCol].length === 0) {
        continue;
      }

      if (revealsHidden || state.tableau[targetCol].length > 0) {
        return {
          from: { zone: 'tableau', col, cardIndex: firstFaceUpIdx },
          to: { zone: 'tableau', col: targetCol },
          description: `Move ${leadCard.id} to column ${targetCol + 1}`,
        };
      }
    }
  }

  // 4. Waste card to tableau
  if (state.waste.length > 0) {
    const wasteCard = state.waste[state.waste.length - 1];
    for (let targetCol = 0; targetCol < 7; targetCol++) {
      if (canMoveToTableau(wasteCard, state.tableau[targetCol])) {
        return {
          from: { zone: 'waste' },
          to: { zone: 'tableau', col: targetCol },
          description: `Move ${wasteCard.id} from waste to column ${targetCol + 1}`,
        };
      }
    }
  }

  // 5. Draw from stock or recycle waste
  if (state.stock.length > 0) {
    return {
      from: { zone: 'stock' },
      description: `Draw ${state.drawMode === 3 ? 'up to 3 cards' : 'a card'} from stock`,
    };
  }

  if (state.waste.length > 0) {
    return {
      from: { zone: 'stock' },
      description: 'Recycle waste pile back into stock',
    };
  }

  return null;
}
