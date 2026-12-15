import type { MeldType, RummyCard } from '../../socket/roomTypes';

const SUITS = ['S', 'H', 'D', 'C'] as const;
const SUIT_ORDER: Record<string, number> = { S: 0, H: 1, C: 2, D: 3 };
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const;
const RANK_INDEX: Record<string, number> = Object.fromEntries(
  RANKS.map((r, idx) => [r, idx + 1])
);

export interface ParsedCard {
  isPrintedJoker: boolean;
  rank: string | null;
  suit: string | null;
}

export function parseCardCode(code: string): ParsedCard {
  if (code === 'JOKER_RED' || code === 'JOKER_BLACK' || code === 'JOKER') {
    return { isPrintedJoker: true, rank: null, suit: null };
  }
  return {
    isPrintedJoker: false,
    rank: code.slice(0, -1),
    suit: code.slice(-1),
  };
}

export function isWildCard(card: RummyCard, wildRank: string): boolean {
  const parsed = parseCardCode(card.code);
  return parsed.isPrintedJoker || parsed.rank === wildRank;
}

export function getCardPoints(card: RummyCard, wildRank: string): number {
  const parsed = parseCardCode(card.code);
  if (parsed.isPrintedJoker || parsed.rank === wildRank || !parsed.rank) return 0;
  if (parsed.rank === 'A' || parsed.rank === 'J' || parsed.rank === 'Q' || parsed.rank === 'K') {
    return 10;
  }
  return Number.parseInt(parsed.rank, 10) || 0;
}

function areConsecutiveNaturalRanks(ranks: string[], aceHigh: boolean): boolean {
  const values = ranks
    .map((r) => (aceHigh && r === 'A' ? 14 : RANK_INDEX[r]))
    .sort((a, b) => a - b);

  for (let i = 1; i < values.length; i += 1) {
    if (values[i] !== values[i - 1] + 1) return false;
  }
  return true;
}

function canFormSequenceWithWilds(
  naturalRanks: string[],
  totalLength: number,
  aceHigh: boolean
): boolean {
  if (totalLength < 3 || totalLength > 13) return false;
  if (naturalRanks.length === 0) return true;
  const values = naturalRanks.map((r) => (aceHigh && r === 'A' ? 14 : RANK_INDEX[r]));
  const span = Math.max(...values) - Math.min(...values) + 1;
  return span <= totalLength;
}

export interface GroupValidationResult {
  valid: boolean;
  type: MeldType;
  label: string;
  points: number;
  reason?: string;
}

export function evaluateClientGroup(
  cards: RummyCard[],
  wildRank: string
): GroupValidationResult {
  const points = cards.reduce((sum, c) => sum + getCardPoints(c, wildRank), 0);

  if (cards.length < 3) {
    return {
      valid: false,
      type: 'invalid',
      label: cards.length === 1 ? 'Single' : 'Ungrouped',
      points,
      reason: 'Needs at least 3 cards',
    };
  }

  const parsed = cards.map((c) => parseCardCode(c.code));

  // Pure sequence check
  if (
    cards.length <= 13 &&
    !parsed.some((p) => p.isPrintedJoker) &&
    parsed.every((p) => p.suit === parsed[0].suit)
  ) {
    const ranks = parsed.map((p) => p.rank!);
    if (
      new Set(ranks).size === ranks.length &&
      (areConsecutiveNaturalRanks(ranks, false) || areConsecutiveNaturalRanks(ranks, true))
    ) {
      return { valid: true, type: 'pure_sequence', label: 'Pure Seq', points: 0 };
    }
  }

  const naturals = parsed.filter((p) => !p.isPrintedJoker && p.rank !== wildRank);

  // Impure sequence check
  if (cards.length <= 13) {
    if (naturals.length === 0) {
      return { valid: true, type: 'impure_sequence', label: 'Impure Seq', points: 0 };
    }
    const suit = naturals[0].suit;
    const ranks = naturals.map((n) => n.rank!);
    if (
      naturals.every((n) => n.suit === suit) &&
      new Set(ranks).size === ranks.length &&
      (canFormSequenceWithWilds(ranks, cards.length, false) ||
        canFormSequenceWithWilds(ranks, cards.length, true))
    ) {
      return { valid: true, type: 'impure_sequence', label: 'Impure Seq', points: 0 };
    }
  }

  // Set check
  if (cards.length === 3 || cards.length === 4) {
    if (naturals.length === 0) {
      return { valid: true, type: 'set', label: 'Set', points: 0 };
    }
    const targetRank = naturals[0].rank;
    const suits = naturals.map((n) => n.suit);
    if (naturals.every((n) => n.rank === targetRank) && new Set(suits).size === suits.length) {
      return { valid: true, type: 'set', label: 'Set', points: 0 };
    }
  }

  return {
    valid: false,
    type: 'invalid',
    label: 'Invalid',
    points,
    reason: 'Not a valid sequence or set',
  };
}

export function sortCardsForGroup(cards: RummyCard[]): RummyCard[] {
  return [...cards].sort((a, b) => {
    const pa = parseCardCode(a.code);
    const pb = parseCardCode(b.code);
    if (pa.isPrintedJoker && !pb.isPrintedJoker) return 1;
    if (!pa.isPrintedJoker && pb.isPrintedJoker) return -1;
    if (pa.isPrintedJoker && pb.isPrintedJoker) return a.code.localeCompare(b.code);

    const suitDiff = (SUIT_ORDER[pa.suit!] ?? 9) - (SUIT_ORDER[pb.suit!] ?? 9);
    if (suitDiff !== 0) return suitDiff;
    return (RANK_INDEX[pa.rank!] ?? 99) - (RANK_INDEX[pb.rank!] ?? 99);
  });
}

export function groupHandBySuit(cards: RummyCard[], wildRank: string): string[][] {
  const bySuit: Record<string, RummyCard[]> = { S: [], H: [], C: [], D: [] };
  const jokers: RummyCard[] = [];

  for (const card of cards) {
    const parsed = parseCardCode(card.code);
    if (parsed.isPrintedJoker || parsed.rank === wildRank) {
      jokers.push(card);
    } else if (parsed.suit && bySuit[parsed.suit]) {
      bySuit[parsed.suit].push(card);
    }
  }

  const groups: string[][] = [];
  for (const suit of ['S', 'H', 'C', 'D']) {
    if (bySuit[suit].length > 0) {
      groups.push(
        bySuit[suit]
          .sort((a, b) => {
            const ra = parseCardCode(a.code).rank!;
            const rb = parseCardCode(b.code).rank!;
            return (RANK_INDEX[ra] ?? 0) - (RANK_INDEX[rb] ?? 0);
          })
          .map((c) => c.uid)
      );
    }
  }
  if (jokers.length > 0) {
    groups.push(jokers.map((c) => c.uid));
  }
  return groups;
}

export function groupHandByRank(cards: RummyCard[]): string[][] {
  const sorted = [...cards].sort((a, b) => {
    const pa = parseCardCode(a.code);
    const pb = parseCardCode(b.code);
    if (pa.isPrintedJoker && !pb.isPrintedJoker) return 1;
    if (!pa.isPrintedJoker && pb.isPrintedJoker) return -1;
    if (pa.isPrintedJoker && pb.isPrintedJoker) return 0;

    const rankDiff = (RANK_INDEX[pa.rank!] ?? 99) - (RANK_INDEX[pb.rank!] ?? 99);
    if (rankDiff !== 0) return rankDiff;
    return (SUIT_ORDER[pa.suit!] ?? 9) - (SUIT_ORDER[pb.suit!] ?? 9);
  });

  // Partition into contiguous chunks of <= 5 or by rank clusters
  const buckets = new Map<string, string[]>();
  for (const c of sorted) {
    const p = parseCardCode(c.code);
    const key = p.isPrintedJoker ? 'JOKER' : p.rank!;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(c.uid);
  }

  // Merge singletons together into a clean remainder group if too many 1-card groups
  const multiGroups: string[][] = [];
  const singles: string[] = [];
  for (const list of buckets.values()) {
    if (list.length >= 2) multiGroups.push(list);
    else singles.push(...list);
  }
  if (singles.length > 0) multiGroups.push(singles);
  return multiGroups;
}

/**
 * Reconciles existing UI group UIDs with the authoritative server hand.
 */
export function reconcileGroupsWithHand(
  currentGroups: string[][],
  hand: RummyCard[]
): string[][] {
  const handUids = new Set(hand.map((c) => c.uid));
  const placed = new Set<string>();
  const nextGroups: string[][] = [];

  for (const group of currentGroups) {
    const filtered = group.filter((uid) => {
      if (!handUids.has(uid) || placed.has(uid)) return false;
      placed.add(uid);
      return true;
    });
    if (filtered.length > 0) {
      nextGroups.push(filtered);
    }
  }

  const newlyAdded = hand.filter((c) => !placed.has(c.uid)).map((c) => c.uid);
  if (newlyAdded.length > 0) {
    if (nextGroups.length === 0) {
      return groupHandBySuit(hand, '');
    }
    nextGroups.push(newlyAdded);
  }

  return nextGroups;
}

/**
 * Smart client-side Auto-Group helper so players can quickly organize potential melds.
 */
export function autoGroupHand(cards: RummyCard[], wildRank: string): string[][] {
  const remaining = [...cards];
  const groups: string[][] = [];

  const pullCard = (uid: string) => {
    const idx = remaining.findIndex((c) => c.uid === uid);
    if (idx !== -1) remaining.splice(idx, 1);
  };

  // 1. Extract natural Pure Sequences per suit
  for (const suit of SUITS) {
    let found = true;
    while (found) {
      found = false;
      const suitCards = remaining
        .filter((c) => parseCardCode(c.code).suit === suit)
        .sort(
          (a, b) =>
            (RANK_INDEX[parseCardCode(a.code).rank!] ?? 0) -
            (RANK_INDEX[parseCardCode(b.code).rank!] ?? 0)
        );

      const deduped: RummyCard[] = [];
      const seenRanks = new Set<string>();
      for (const sc of suitCards) {
        const r = parseCardCode(sc.code).rank!;
        if (!seenRanks.has(r)) {
          seenRanks.add(r);
          deduped.push(sc);
        }
      }

      // Check consecutive runs of length >= 3
      let run: RummyCard[] = [];
      for (const card of deduped) {
        if (run.length === 0) {
          run = [card];
          continue;
        }
        const prevRank = RANK_INDEX[parseCardCode(run[run.length - 1].code).rank!];
        const currRank = RANK_INDEX[parseCardCode(card.code).rank!];
        if (currRank === prevRank + 1) {
          run.push(card);
        } else {
          if (run.length >= 3) break;
          run = [card];
        }
      }

      // Also check Q-K-A if Ace is present in remaining
      if (run.length < 3) {
        const q = deduped.find((c) => parseCardCode(c.code).rank === 'Q');
        const k = deduped.find((c) => parseCardCode(c.code).rank === 'K');
        const a = deduped.find((c) => parseCardCode(c.code).rank === 'A');
        if (q && k && a) {
          run = [q, k, a];
        }
      }

      if (run.length >= 3) {
        groups.push(run.map((c) => c.uid));
        run.forEach((c) => pullCard(c.uid));
        found = true;
      }
    }
  }

  // 2. Extract natural Sets of 3-4 same rank
  for (const rank of RANKS) {
    if (rank === wildRank) continue;
    const candidates = remaining.filter((c) => parseCardCode(c.code).rank === rank);
    const uniqueSuits: RummyCard[] = [];
    const seenSuits = new Set<string>();
    for (const c of candidates) {
      const s = parseCardCode(c.code).suit!;
      if (!seenSuits.has(s)) {
        seenSuits.add(s);
        uniqueSuits.push(c);
      }
    }
    if (uniqueSuits.length >= 3) {
      const setCards = uniqueSuits.slice(0, 4);
      groups.push(setCards.map((c) => c.uid));
      setCards.forEach((c) => pullCard(c.uid));
    }
  }

  // 3. Separate wilds and remaining ungrouped cards
  const wilds = remaining.filter((c) => isWildCard(c, wildRank));
  const rest = sortCardsForGroup(remaining.filter((c) => !isWildCard(c, wildRank)));

  if (wilds.length > 0) {
    groups.push(wilds.map((c) => c.uid));
  }
  if (rest.length > 0) {
    groups.push(rest.map((c) => c.uid));
  }

  return groups;
}
