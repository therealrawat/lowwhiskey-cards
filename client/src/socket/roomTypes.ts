export type MultiplayerGameType = 'rummy' | 'court-piece' | 'bluff';

export interface RoomSettings {
  allowWildOpenDraw: boolean;
}

export interface RoomPlayer {
  id: string;
  name: string;
  seatIndex: number;
  isConnected: boolean;
  isBot: boolean;
  score: number;
}

export interface PublicRoomState {
  code: string;
  gameType: MultiplayerGameType;
  hostId: string;
  maxPlayers: number;
  settings: RoomSettings;
  status: 'waiting' | 'playing' | 'finished';
  roundNumber: number;
  players: RoomPlayer[];
}

export interface RummyCard {
  uid: string;
  code: string;
}

export type MeldType = 'pure_sequence' | 'impure_sequence' | 'set' | 'invalid';

export interface RummyMeldGroup {
  type: MeldType;
  cards: RummyCard[];
}

export interface RummyPlayerResult {
  playerId: string;
  playerName: string;
  isWinner: boolean;
  roundPoints: number;
  totalScore: number;
  groups: RummyMeldGroup[];
  ungrouped: RummyCard[];
}

export interface RummyRoundResult {
  reason: string;
  finishCard: RummyCard | null;
  winnerId: string | null;
  playerResults: RummyPlayerResult[];
}

export interface RummyPublicPlayer extends RoomPlayer {
  cardCount: number;
}

export interface RummyGameState {
  gameType: 'rummy';
  roomCode: string;
  roundNumber: number;
  status: 'playing' | 'round_over';
  myPlayerId: string;
  myHand: RummyCard[];
  players: RummyPublicPlayer[];
  tableState: {
    activeTurnPlayerId: string;
    turnPhase: 'draw' | 'discard';
    justDrawnFromOpenUid: string | null;
    closedDeckCount: number;
    openPileTop: RummyCard | null;
    openPileCount: number;
    openTopBlockedAsWild: boolean;
    wildCard: RummyCard;
    wildRank: string;
    allowWildOpenDraw: boolean;
    lastAction: string;
    winnerId: string | null;
    roundResult: RummyRoundResult | null;
  };
}

export interface RoomSession {
  roomCode: string;
  playerId: string;
  playerName: string;
}

const ROOM_SESSION_KEY = 'Lowwhiskey_room_session_v1';
const PLAYER_NAME_KEY = 'Lowwhiskey_player_name_v1';

export function saveRoomSession(session: RoomSession): void {
  try {
    sessionStorage.setItem(ROOM_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors
  }
}

export function loadRoomSession(expectedRoomCode?: string): RoomSession | null {
  try {
    const raw = sessionStorage.getItem(ROOM_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RoomSession>;
    if (!parsed.roomCode || !parsed.playerId || !parsed.playerName) return null;
    if (
      expectedRoomCode &&
      parsed.roomCode.toUpperCase() !== expectedRoomCode.trim().toUpperCase()
    ) {
      return null;
    }
    return {
      roomCode: parsed.roomCode.toUpperCase(),
      playerId: parsed.playerId,
      playerName: parsed.playerName,
    };
  } catch {
    return null;
  }
}

export function clearRoomSession(): void {
  try {
    sessionStorage.removeItem(ROOM_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function loadSavedPlayerName(): string {
  try {
    return localStorage.getItem(PLAYER_NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function savePlayerName(name: string): void {
  try {
    localStorage.setItem(PLAYER_NAME_KEY, name);
  } catch {
    // Ignore storage errors
  }
}
