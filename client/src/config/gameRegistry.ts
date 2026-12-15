export type PlayerCountOption = '2' | '3' | '4' | '5-6' | 'any';

export type MultiplayerGameId = 'court-piece' | 'rummy' | 'bluff';

export interface SinglePlayerGameDefinition {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  available: boolean;
  route: string;
  tags: string[];
}

export const SINGLE_PLAYER_GAMES: SinglePlayerGameDefinition[] = [
  {
    id: 'klondike',
    title: 'Klondike Solitaire',
    subtitle: 'Classic 7-Column Patience',
    description:
      'Build four suit foundations from Ace to King with 1-card or 3-card stock draw, move hints, undo, timer, and auto-complete.',
    available: true,
    route: '/single-player/klondike',
    tags: ['Offline Ready', '1-Card / 3-Card Draw', 'Undo & Auto-Complete'],
  },
];

export interface GameRecommendation {
  badge: string | null;
  badgeTone: 'best' | 'great' | 'variant' | 'neutral' | 'disabled';
  note: string;
  disabled: boolean;
  disabledTooltip?: string;
  priority: number;
}

export interface MultiplayerGameDefinition {
  id: MultiplayerGameId;
  title: string;
  subtitle: string;
  playerRange: string;
  minPlayers: number;
  maxPlayers: number;
  summary: string;
  getRecommendation: (playerCount: PlayerCountOption) => GameRecommendation;
}

export const MULTIPLAYER_GAMES: MultiplayerGameDefinition[] = [
  {
    id: 'court-piece',
    title: 'Court Piece (Rung)',
    subtitle: 'Trick-Taking & Trump Selection',
    playerRange: '2–4 Players',
    minPlayers: 2,
    maxPlayers: 4,
    summary:
      'Call the trump suit after the first 5 cards, strictly follow suit, and race to capture 7 tricks (or sweep 7 straight for a Court).',
    getRecommendation: (count) => {
      switch (count) {
        case '4':
          return {
            badge: 'Best for 4 Players (2v2 Teams)',
            badgeTone: 'best',
            note: 'Classic 2v2 opposite-seat partnership format with full 13-card hands.',
            disabled: false,
            priority: 1,
          };
        case '3':
          return {
            badge: '3-Player Cutthroat Variant',
            badgeTone: 'variant',
            note: 'Every player plays solo for tricks in a fast three-way contest.',
            disabled: false,
            priority: 3,
          };
        case '2':
          return {
            badge: '2-Player Variant',
            badgeTone: 'variant',
            note: 'Traditionally 4-player 2v2; play 1v1 mode or auto-fill remaining seats.',
            disabled: false,
            priority: 2,
          };
        case '5-6':
          return {
            badge: 'Max 4 Players',
            badgeTone: 'disabled',
            note: 'Court Piece supports up to 4 players.',
            disabled: true,
            disabledTooltip: 'Court Piece (Rung) supports 2 to 4 players maximum.',
            priority: 99,
          };
        case 'any':
        default:
          return {
            badge: 'Best at 4 Players',
            badgeTone: 'neutral',
            note: 'Supports 2v2 partnerships (4 players) as well as 2–3 player variants.',
            disabled: false,
            priority: 2,
          };
      }
    },
  },
  {
    id: 'rummy',
    title: 'Rummy',
    subtitle: '13-Card Indian Rummy with Wild Joker',
    playerRange: '2–4 Players',
    minPlayers: 2,
    maxPlayers: 4,
    summary:
      'Form at least two sequences (including one pure sequence) plus valid sets using printed and round-selected wild jokers.',
    getRecommendation: (count) => {
      switch (count) {
        case '2':
          return {
            badge: 'Recommended for 2 Players',
            badgeTone: 'best',
            note: 'Fast, balanced 1v1 strategy using a single 52-card deck + Joker.',
            disabled: false,
            priority: 1,
          };
        case '3':
          return {
            badge: 'Great for 3 Players',
            badgeTone: 'great',
            note: 'Uses 2 decks + 2 Jokers for deeper meld combinations.',
            disabled: false,
            priority: 2,
          };
        case '4':
          return {
            badge: 'Great for 4 Players',
            badgeTone: 'great',
            note: 'Full 4-seat table with 2 decks + 2 Jokers and lively discard reading.',
            disabled: false,
            priority: 3,
          };
        case '5-6':
          return {
            badge: 'Max 4 Players',
            badgeTone: 'disabled',
            note: 'Phase 1 Rummy supports up to 4 players.',
            disabled: true,
            disabledTooltip: 'Rummy supports 2 to 4 players maximum in Phase 1.',
            priority: 99,
          };
        case 'any':
        default:
          return {
            badge: '2–4 Players',
            badgeTone: 'neutral',
            note: 'Scales automatically from 1 deck (2P) to 2 decks (3–4P).',
            disabled: false,
            priority: 1,
          };
      }
    },
  },
  {
    id: 'bluff',
    title: 'Bluff (Cheat)',
    subtitle: 'Hidden-Hand Deception & Challenges',
    playerRange: '2–6 Players',
    minPlayers: 2,
    maxPlayers: 6,
    summary:
      'Play 1–4 face-down cards claiming the active rank, pass strategically, or call "Bluff!" to force a 3-second reveal.',
    getRecommendation: (count) => {
      switch (count) {
        case '5-6':
          return {
            badge: 'Best for Large Groups',
            badgeTone: 'best',
            note: 'Built for 5–6 players—massive piles, bold bluffs, and high tension.',
            disabled: false,
            priority: 1,
          };
        case '3':
          return {
            badge: 'Best for 3 Players',
            badgeTone: 'best',
            note: 'Hidden hands create true deception and unpredictable challenges.',
            disabled: false,
            priority: 1,
          };
        case '4':
          return {
            badge: 'Great for 4 Players',
            badgeTone: 'great',
            note: 'Fast-paced table dynamics with plenty of room to bluff or pass.',
            disabled: false,
            priority: 2,
          };
        case '2':
          return {
            badge: 'Available',
            badgeTone: 'neutral',
            note: 'Playable 1v1, though Bluff works best with 3+ players.',
            disabled: false,
            priority: 3,
          };
        case 'any':
        default:
          return {
            badge: '2–6 Players',
            badgeTone: 'neutral',
            note: 'Supports every group size up to 6 players.',
            disabled: false,
            priority: 3,
          };
      }
    },
  },
];
