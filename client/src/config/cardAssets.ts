export type CardBackId =
  | 'blue5'
  | 'blue4'
  | 'blue2'
  | 'green5'
  | 'green4'
  | 'red5'
  | 'red4'
  | 'red2';

export interface CardBackOption {
  id: CardBackId;
  label: string;
  src: string;
}

export const DEFAULT_CARD_BACK: CardBackId = 'blue5';

export const CARD_BACK_OPTIONS: readonly CardBackOption[] = [
  { id: 'blue5', label: 'Blue Crest', src: '/assets/Cards/cardBack_blue5.png' },
  { id: 'blue4', label: 'Blue Suits', src: '/assets/Cards/cardBack_blue4.png' },
  { id: 'blue2', label: 'Blue Grid', src: '/assets/Cards/cardBack_blue2.png' },
  { id: 'green5', label: 'Green Crest', src: '/assets/Cards/cardBack_green5.png' },
  { id: 'green4', label: 'Green Suits', src: '/assets/Cards/cardBack_green4.png' },
  { id: 'red5', label: 'Red Crest', src: '/assets/Cards/cardBack_red5.png' },
  { id: 'red4', label: 'Red Suits', src: '/assets/Cards/cardBack_red4.png' },
  { id: 'red2', label: 'Red Grid', src: '/assets/Cards/cardBack_red2.png' },
];

const SUIT_MAP: Record<string, string> = {
  S: 'Spades',
  H: 'Hearts',
  D: 'Diamonds',
  C: 'Clubs',
};

const SPECIAL_CARDS: Record<string, string> = {
  BACK: '/assets/Cards/cardBack_blue5.png',
  EMPTY: '',
  JOKER: '/assets/Cards/cardJoker.png',
  JOKER_RED: '/assets/Cards/cardJoker.png',
  JOKER_BLACK: '/assets/Cards/cardJoker.png',
};

export function getCardBackAsset(backId: CardBackId = DEFAULT_CARD_BACK): string {
  const found = CARD_BACK_OPTIONS.find((opt) => opt.id === backId);
  return found ? found.src : SPECIAL_CARDS.BACK;
}

export function getCardAsset(cardId: string, backId: CardBackId = DEFAULT_CARD_BACK): string {
  if (cardId === 'BACK') return getCardBackAsset(backId);
  if (cardId in SPECIAL_CARDS) return SPECIAL_CARDS[cardId];

  const suitCode = cardId.slice(-1);
  const rawRank = cardId.slice(0, -1);
  const suit = SUIT_MAP[suitCode];

  return `/assets/Cards/card${suit}${rawRank}.png`;
}
