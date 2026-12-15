export type Suit = 'S' | 'H' | 'D' | 'C';

export type Rank =
  | 'A'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K';

export type CardColor = 'red' | 'black';

export type DrawMode = 1 | 3;

export interface SolitaireCard {
  id: string;
  suit: Suit;
  rank: Rank;
  rankValue: number;
  color: CardColor;
  faceUp: boolean;
}

export type PileLocation =
  | { zone: 'waste' }
  | { zone: 'foundation'; index: number }
  | { zone: 'tableau'; col: number; cardIndex: number };

export type MoveTarget =
  | { zone: 'foundation'; index: number }
  | { zone: 'tableau'; col: number };

export interface SolitaireSnapshot {
  stock: SolitaireCard[];
  waste: SolitaireCard[];
  foundations: [SolitaireCard[], SolitaireCard[], SolitaireCard[], SolitaireCard[]];
  tableau: [
    SolitaireCard[],
    SolitaireCard[],
    SolitaireCard[],
    SolitaireCard[],
    SolitaireCard[],
    SolitaireCard[],
    SolitaireCard[],
  ];
  moves: number;
  score: number;
  won: boolean;
}

export interface SolitaireState extends SolitaireSnapshot {
  drawMode: DrawMode;
  history: SolitaireSnapshot[];
}

export interface ValidDestinations {
  foundations: number[];
  tableau: number[];
}

export interface SolitaireHint {
  from: PileLocation | { zone: 'stock' };
  to?: MoveTarget;
  description: string;
}
