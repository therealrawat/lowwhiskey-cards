import { randomInt } from 'node:crypto';

export const SUITS = ['S', 'H', 'D', 'C'];
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const MAX_ROUND_PENALTY = 80;

const RANK_INDEX = Object.fromEntries(RANKS.map((r, i) => [r, i + 1]));

export function parseCardCode(code) {
  if (code === 'JOKER_RED' || code === 'JOKER_BLACK' || code === 'JOKER') {
    return { isPrintedJoker: true, rank: null, suit: null };
  }
  const suit = code.slice(-1);
  const rank = code.slice(0, -1);
  if (!SUITS.includes(suit) || !(rank in RANK_INDEX)) {
    throw new Error(`Invalid card code: ${code}`);
  }
  return { isPrintedJoker: false, rank, suit };
}

export function isWildCard(card, wildRank) {
  const parsed = parseCardCode(card.code);
  return parsed.isPrintedJoker || parsed.rank === wildRank;
}

export function getCardPointValue(card, wildRank) {
  const parsed = parseCardCode(card.code);
  if (parsed.isPrintedJoker || parsed.rank === wildRank) return 0;
  if (parsed.rank === 'A' || parsed.rank === 'J' || parsed.rank === 'Q' || parsed.rank === 'K') {
    return 10;
  }
  return Number.parseInt(parsed.rank, 10);
}

export function createDecks(playerCount) {
  const numDecks = playerCount <= 2 ? 1 : 2;
  const deck = [];

  for (let d = 0; d < numDecks; d += 1) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        const code = `${rank}${suit}`;
        deck.push({
          uid: `d${d}-${code}`,
          code,
        });
      }
    }
    const jokerCode = d === 0 ? 'JOKER_RED' : 'JOKER_BLACK';
    deck.push({
      uid: `d${d}-${jokerCode}`,
      code: jokerCode,
    });
  }

  return deck;
}

export function shuffleCards(cards) {
  const copy = [...cards];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function areConsecutiveNaturalRanks(ranks, aceHigh) {
  const values = ranks
    .map((r) => (aceHigh && r === 'A' ? 14 : RANK_INDEX[r]))
    .sort((a, b) => a - b);

  for (let i = 1; i < values.length; i += 1) {
    if (values[i] !== values[i - 1] + 1) {
      return false;
    }
  }
  return true;
}

export function isValidPureSequence(cards) {
  if (!Array.isArray(cards) || cards.length < 3 || cards.length > 13) {
    return false;
  }

  const parsed = cards.map((c) => parseCardCode(c.code));
  if (parsed.some((p) => p.isPrintedJoker)) {
    return false;
  }

  const firstSuit = parsed[0].suit;
  if (parsed.some((p) => p.suit !== firstSuit)) {
    return false;
  }

  const ranks = parsed.map((p) => p.rank);
  if (new Set(ranks).size !== ranks.length) {
    return false;
  }

  return areConsecutiveNaturalRanks(ranks, false) || areConsecutiveNaturalRanks(ranks, true);
}

function canFormSequenceWithWilds(naturalRanks, totalLength, aceHigh) {
  if (totalLength < 3 || totalLength > 13) return false;
  if (naturalRanks.length === 0) return true;

  const values = naturalRanks.map((r) => (aceHigh && r === 'A' ? 14 : RANK_INDEX[r]));
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = maxVal - minVal + 1;

  return span <= totalLength;
}

export function isValidImpureSequence(cards, wildRank) {
  if (!Array.isArray(cards) || cards.length < 3 || cards.length > 13) {
    return false;
  }

  const naturals = [];
  for (const card of cards) {
    const parsed = parseCardCode(card.code);
    if (!parsed.isPrintedJoker && parsed.rank !== wildRank) {
      naturals.push(parsed);
    }
  }

  if (naturals.length === 0) {
    return true;
  }

  const suit = naturals[0].suit;
  if (naturals.some((n) => n.suit !== suit)) {
    return false;
  }

  const naturalRanks = naturals.map((n) => n.rank);
  if (new Set(naturalRanks).size !== naturalRanks.length) {
    return false;
  }

  return (
    canFormSequenceWithWilds(naturalRanks, cards.length, false) ||
    canFormSequenceWithWilds(naturalRanks, cards.length, true)
  );
}

export function isValidSet(cards, wildRank) {
  if (!Array.isArray(cards) || cards.length < 3 || cards.length > 4) {
    return false;
  }

  const naturals = [];
  for (const card of cards) {
    const parsed = parseCardCode(card.code);
    if (!parsed.isPrintedJoker && parsed.rank !== wildRank) {
      naturals.push(parsed);
    }
  }

  if (naturals.length === 0) {
    return true;
  }

  const targetRank = naturals[0].rank;
  if (naturals.some((n) => n.rank !== targetRank)) {
    return false;
  }

  const suits = naturals.map((n) => n.suit);
  if (new Set(suits).size !== suits.length) {
    return false;
  }

  return true;
}

export function validateGroup(cards, wildRank) {
  if (!Array.isArray(cards) || cards.length < 3) {
    return {
      valid: false,
      type: 'invalid',
      reason: 'A sequence or set must contain at least 3 cards.',
    };
  }

  if (isValidPureSequence(cards)) {
    return { valid: true, type: 'pure_sequence' };
  }

  if (isValidImpureSequence(cards, wildRank)) {
    return { valid: true, type: 'impure_sequence' };
  }

  if (isValidSet(cards, wildRank)) {
    return { valid: true, type: 'set' };
  }

  // Provide specific feedback on why validation failed
  const naturals = cards
    .map((c) => parseCardCode(c.code))
    .filter((p) => !p.isPrintedJoker && p.rank !== wildRank);

  if (cards.length > 4) {
    return {
      valid: false,
      type: 'invalid',
      reason: 'Groups of 5+ cards must be a valid same-suit sequence.',
    };
  }

  const uniqueRanks = new Set(naturals.map((n) => n.rank));
  const uniqueSuits = new Set(naturals.map((n) => n.suit));

  if (uniqueRanks.size === 1 && uniqueSuits.size !== naturals.length) {
    return {
      valid: false,
      type: 'invalid',
      reason: 'A set cannot contain duplicate suits.',
    };
  }

  if (uniqueSuits.size === 1 && uniqueRanks.size !== naturals.length) {
    return {
      valid: false,
      type: 'invalid',
      reason: 'A sequence cannot contain duplicate ranks.',
    };
  }

  if (uniqueSuits.size > 1 && uniqueRanks.size > 1) {
    return {
      valid: false,
      type: 'invalid',
      reason: 'Mixed suits and ranks: sequences require one suit, sets require one rank.',
    };
  }

  return {
    valid: false,
    type: 'invalid',
    reason: 'Cards do not form a consecutive sequence (K-A-2 wraparound is not allowed).',
  };
}

export function validateDeclaration(handCards, finishCardUid, groupUids, wildRank) {
  if (!Array.isArray(handCards) || handCards.length !== 14) {
    return { valid: false, error: 'You must hold 14 cards to declare.', groupResults: [] };
  }

  const cardByUid = new Map(handCards.map((c) => [c.uid, c]));
  if (!finishCardUid || !cardByUid.has(finishCardUid)) {
    return { valid: false, error: 'Select a valid finish card to discard.', groupResults: [] };
  }

  if (!Array.isArray(groupUids) || groupUids.length === 0) {
    return { valid: false, error: 'Organize your remaining 13 cards into groups.', groupResults: [] };
  }

  const seenUids = new Set([finishCardUid]);
  const resolvedGroups = [];

  for (const uids of groupUids) {
    if (!Array.isArray(uids) || uids.length === 0) continue;
    const groupCards = [];
    for (const uid of uids) {
      if (!cardByUid.has(uid) || seenUids.has(uid)) {
        return {
          valid: false,
          error: 'Submitted groups contain missing or duplicate cards.',
          groupResults: [],
        };
      }
      seenUids.add(uid);
      groupCards.push(cardByUid.get(uid));
    }
    resolvedGroups.push(groupCards);
  }

  if (seenUids.size !== 14) {
    return {
      valid: false,
      error: 'All 13 remaining cards must be placed into valid groups.',
      groupResults: [],
    };
  }

  const groupResults = resolvedGroups.map((cards, index) => {
    const res = validateGroup(cards, wildRank);
    return {
      groupIndex: index,
      cards,
      ...res,
    };
  });

  const invalidGroups = groupResults.filter((g) => !g.valid);
  if (invalidGroups.length > 0) {
    const first = invalidGroups[0];
    return {
      valid: false,
      error: `Group ${first.groupIndex + 1} is invalid: ${first.reason}`,
      groupResults,
    };
  }

  const pureCount = groupResults.filter((g) => g.type === 'pure_sequence').length;
  const seqCount = groupResults.filter(
    (g) => g.type === 'pure_sequence' || g.type === 'impure_sequence'
  ).length;

  if (pureCount < 1) {
    return {
      valid: false,
      error: 'Declaration requires at least 1 Pure Sequence (without jokers).',
      groupResults,
    };
  }

  if (seqCount < 2) {
    return {
      valid: false,
      error: 'Declaration requires at least 2 Sequences (including 1 Pure Sequence).',
      groupResults,
    };
  }

  return {
    valid: true,
    groupResults,
  };
}

/**
 * Generates all valid melds (pure seq, impure seq, set) from a hand of <= 14 cards
 * and finds the partition minimizing Indian Rummy deadwood points.
 */
export function computeOptimalHandSummary(cards, wildRank) {
  const n = cards.length;
  if (n === 0) {
    return {
      groups: [],
      ungrouped: [],
      deadwoodPoints: 0,
      isCompleteValidDeclaration: false,
      hasPureSequence: false,
      sequenceCount: 0,
    };
  }

  const parsed = cards.map((c, idx) => ({
    idx,
    card: c,
    ...parseCardCode(c.code),
    isWild: isWildCard(c, wildRank),
    points: getCardPointValue(c, wildRank),
  }));

  const wildIndices = parsed.filter((p) => p.isWild).map((p) => p.idx);
  const nonWilds = parsed.filter((p) => !p.isWild);

  const candidatesByMask = new Map();

  function addCandidate(indices, type) {
    let mask = 0;
    let pointsSaved = 0;
    for (const idx of indices) {
      mask |= 1 << idx;
      pointsSaved += parsed[idx].points;
    }
    const existing = candidatesByMask.get(mask);
    // Prefer pure_sequence > impure_sequence > set for the exact same card mask
    const rank = type === 'pure_sequence' ? 3 : type === 'impure_sequence' ? 2 : 1;
    if (!existing || rank > existing.rank) {
      candidatesByMask.set(mask, { mask, indices, type, rank, pointsSaved });
    }
  }

  // Helper to generate combinations of size k from an array
  function combinations(arr, k, start = 0, curr = [], out = []) {
    if (curr.length === k) {
      out.push([...curr]);
      return out;
    }
    for (let i = start; i <= arr.length - (k - curr.length); i += 1) {
      curr.push(arr[i]);
      combinations(arr, k, i + 1, curr, out);
      curr.pop();
    }
    return out;
  }

  // 1. Pure sequences (all printed non-joker cards, including wildRank cards used naturally)
  const nonPrintedJokers = parsed.filter((p) => !p.isPrintedJoker);
  for (const suit of SUITS) {
    const suitCards = nonPrintedJokers.filter((p) => p.suit === suit);
    if (suitCards.length < 3) continue;

    for (const aceHigh of [false, true]) {
      const byVal = new Map();
      for (const sc of suitCards) {
        const v = aceHigh && sc.rank === 'A' ? 14 : RANK_INDEX[sc.rank];
        if (!byVal.has(v)) byVal.set(v, []);
        byVal.get(v).push(sc.idx);
      }

      for (let startVal = aceHigh ? 2 : 1; startVal <= (aceHigh ? 12 : 11); startVal += 1) {
        const runOptions = [];
        let endVal = startVal;
        while (byVal.has(endVal)) {
          runOptions.push(byVal.get(endVal));
          if (runOptions.length >= 3) {
            // Pick one index per rank (if duplicate card from 2 decks, pick first; or try both)
            const emitPure = (pos, acc) => {
              if (pos === runOptions.length) {
                addCandidate(acc, 'pure_sequence');
                return;
              }
              for (const idx of runOptions[pos]) {
                acc.push(idx);
                emitPure(pos + 1, acc);
                acc.pop();
              }
            };
            emitPure(0, []);
          }
          endVal += 1;
        }
      }
    }
  }

  // 2. Impure sequences (non-wilds in same suit + wilds)
  const wildSubsetList = [];
  for (let w = 0; w <= wildIndices.length; w += 1) {
    for (const sub of combinations(wildIndices, w)) {
      wildSubsetList.push(sub);
    }
  }

  for (const suit of SUITS) {
    const suitNonWilds = nonWilds.filter((p) => p.suit === suit);
    if (suitNonWilds.length === 0) continue;

    // Group by rank to avoid duplicate rank in sequence
    const len = suitNonWilds.length;
    for (let mask = 1; mask < 1 << len; mask += 1) {
      const chosen = [];
      const rankSet = new Set();
      let dupRank = false;
      for (let b = 0; b < len; b += 1) {
        if (mask & (1 << b)) {
          const item = suitNonWilds[b];
          if (rankSet.has(item.rank)) {
            dupRank = true;
            break;
          }
          rankSet.add(item.rank);
          chosen.push(item);
        }
      }
      if (dupRank) continue;

      const chosenIndices = chosen.map((c) => c.idx);
      const chosenRanks = chosen.map((c) => c.rank);

      for (const wSub of wildSubsetList) {
        const totalLen = chosenIndices.length + wSub.length;
        if (totalLen < 3 || totalLen > 13) continue;
        if (
          canFormSequenceWithWilds(chosenRanks, totalLen, false) ||
          canFormSequenceWithWilds(chosenRanks, totalLen, true)
        ) {
          addCandidate([...chosenIndices, ...wSub], 'impure_sequence');
        }
      }
    }
  }

  // 3. Sets (3 or 4 cards of same rank, distinct suits + wilds)
  for (const rank of RANKS) {
    const rankNonWilds = nonWilds.filter((p) => p.rank === rank);
    if (rankNonWilds.length === 0) continue;
    const len = rankNonWilds.length;

    for (let mask = 1; mask < 1 << len; mask += 1) {
      const chosen = [];
      const suitSet = new Set();
      let dupSuit = false;
      for (let b = 0; b < len; b += 1) {
        if (mask & (1 << b)) {
          const item = rankNonWilds[b];
          if (suitSet.has(item.suit)) {
            dupSuit = true;
            break;
          }
          suitSet.add(item.suit);
          chosen.push(item);
        }
      }
      if (dupSuit || chosen.length > 4) continue;

      const chosenIndices = chosen.map((c) => c.idx);
      for (const wSub of wildSubsetList) {
        const totalLen = chosenIndices.length + wSub.length;
        if (totalLen === 3 || totalLen === 4) {
          addCandidate([...chosenIndices, ...wSub], 'set');
        }
      }
    }
  }

  // 4. All-wild groups (3+ wilds)
  for (const wSub of wildSubsetList) {
    if (wSub.length >= 3) {
      addCandidate(wSub, 'impure_sequence');
    }
  }

  const candidates = Array.from(candidatesByMask.values()).sort(
    (a, b) => b.pointsSaved - a.pointsSaved || b.rank - a.rank
  );

  const totalNaturalPoints = parsed.reduce((sum, p) => sum + p.points, 0);

  // Compute exact best partition under Indian Rummy scoring:
  // If pureCount >= 1 && seqCount >= 2 -> all melds count, deadwood = totalNaturalPoints - allSaved
  // Else if pureCount >= 1 -> only pure_sequence melds count, deadwood = totalNaturalPoints - pureSaved
  // Else -> deadwood = totalNaturalPoints
  let best = {
    deadwood: Math.min(MAX_ROUND_PENALTY, totalNaturalPoints),
    allMatchedCount: 0,
    chosen: [],
    hasPure: false,
    seqCount: 0,
  };

  function evaluatePartition(chosen, usedCount) {
    let pureCount = 0;
    let seqCount = 0;
    let pureSaved = 0;
    let allSaved = 0;

    for (const c of chosen) {
      allSaved += c.pointsSaved;
      if (c.type === 'pure_sequence') {
        pureCount += 1;
        seqCount += 1;
        pureSaved += c.pointsSaved;
      } else if (c.type === 'impure_sequence') {
        seqCount += 1;
      }
    }

    let rawDeadwood = totalNaturalPoints;
    if (pureCount >= 1 && seqCount >= 2) {
      rawDeadwood = totalNaturalPoints - allSaved;
    } else if (pureCount >= 1) {
      rawDeadwood = totalNaturalPoints - pureSaved;
    }

    const deadwood = Math.min(MAX_ROUND_PENALTY, Math.max(0, rawDeadwood));
    const isComplete = pureCount >= 1 && seqCount >= 2 && usedCount === n;
    const bestIsComplete =
      best.hasPure && best.seqCount >= 2 && best.allMatchedCount === n;

    const better =
      (isComplete && !bestIsComplete) ||
      (isComplete === bestIsComplete &&
        (deadwood < best.deadwood ||
          (deadwood === best.deadwood &&
            (pureCount >= 1 && seqCount >= 2) &&
            !(best.hasPure && best.seqCount >= 2))) ||
        (deadwood === best.deadwood &&
          (pureCount >= 1 && seqCount >= 2) === (best.hasPure && best.seqCount >= 2) &&
          (pureCount > (best.hasPure ? 1 : 0) ||
            (pureCount === (best.hasPure ? 1 : 0) && usedCount > best.allMatchedCount))));

    if (better) {
      best = {
        deadwood,
        allMatchedCount: usedCount,
        chosen: [...chosen],
        hasPure: pureCount >= 1,
        seqCount,
      };
    }
  }

  function search(startIdx, usedMask, usedCount, chosen) {
    evaluatePartition(chosen, usedCount);
    if (usedCount === n && best.hasPure && best.seqCount >= 2) {
      return; // Optimal 0-deadwood complete hand found
    }

    for (let i = startIdx; i < candidates.length; i += 1) {
      const cand = candidates[i];
      if ((usedMask & cand.mask) !== 0) continue;
      chosen.push(cand);
      search(i + 1, usedMask | cand.mask, usedCount + cand.indices.length, chosen);
      chosen.pop();
      if (best.hasPure && best.seqCount >= 2 && best.allMatchedCount === n) {
        return;
      }
    }
  }

  search(0, 0, 0, []);

  // Keep only effective melds based on pureCount / seqCount rules for clear display
  const activeMelds =
    best.hasPure && best.seqCount >= 2
      ? best.chosen
      : best.hasPure
        ? best.chosen.filter((c) => c.type === 'pure_sequence')
        : best.chosen;

  let groupedMask = 0;
  const groups = activeMelds.map((c) => {
    groupedMask |= c.mask;
    return {
      type: c.type,
      cards: c.indices.map((idx) => cards[idx]),
    };
  });

  const ungrouped = [];
  for (let i = 0; i < n; i += 1) {
    if ((groupedMask & (1 << i)) === 0) {
      ungrouped.push(cards[i]);
    }
  }

  return {
    groups,
    ungrouped,
    deadwoodPoints: best.deadwood,
    isCompleteValidDeclaration: best.hasPure && best.seqCount >= 2 && ungrouped.length === 0,
    hasPureSequence: best.hasPure,
    sequenceCount: best.seqCount,
  };
}

/**
 * Authoritative Rummy Game State Management
 */
export function createRummyRound(players, options = {}) {
  const {
    roundNumber = 1,
    dealerSeatIndex = 0,
    allowWildOpenDraw = false,
    scores = {},
  } = options;

  if (players.length < 2 || players.length > 4) {
    throw new Error('Rummy requires 2 to 4 players.');
  }

  const deck = shuffleCards(createDecks(players.length));

  // Pick wild indicator from non-joker cards so wildRank is always a clear printed rank
  const nonJokerIdx = deck.findIndex((c) => !parseCardCode(c.code).isPrintedJoker);
  const [wildCard] = deck.splice(nonJokerIdx >= 0 ? nonJokerIdx : 0, 1);
  const parsedWild = parseCardCode(wildCard.code);
  const wildRank = parsedWild.isPrintedJoker ? 'A' : parsedWild.rank;

  const hands = {};
  for (const player of players) {
    hands[player.id] = deck.splice(0, 13);
  }

  const firstOpen = deck.pop();
  const openPile = firstOpen ? [firstOpen] : [];
  const closedDeck = deck;

  const sortedPlayers = [...players].sort((a, b) => a.seatIndex - b.seatIndex);
  const firstTurnPos = (dealerSeatIndex + 1) % sortedPlayers.length;
  const activeTurnPlayerId = sortedPlayers[firstTurnPos].id;

  return {
    gameType: 'rummy',
    roundNumber,
    dealerSeatIndex,
    status: 'playing', // 'playing' | 'round_over'
    wildCard,
    wildRank,
    allowWildOpenDraw: Boolean(allowWildOpenDraw),
    closedDeck,
    openPile,
    hands,
    scores: Object.fromEntries(players.map((p) => [p.id, scores[p.id] ?? p.score ?? 0])),
    activeTurnPlayerId,
    turnPhase: 'draw', // 'draw' | 'discard'
    justDrawnFromOpenUid: null,
    lastAction: `Round ${roundNumber} dealt — Wild rank is ${wildRank}s`,
    winnerId: null,
    roundResult: null,
  };
}

function advanceTurn(state, players) {
  const sorted = [...players].sort((a, b) => a.seatIndex - b.seatIndex);
  const currentIdx = sorted.findIndex((p) => p.id === state.activeTurnPlayerId);
  const nextIdx = (currentIdx + 1) % sorted.length;
  state.activeTurnPlayerId = sorted[nextIdx].id;
  state.turnPhase = 'draw';
  state.justDrawnFromOpenUid = null;
}

function recycleOpenPileIfNeeded(state) {
  if (state.closedDeck.length > 0) return true;
  if (state.openPile.length <= 1) return false;

  const top = state.openPile.pop();
  const recycled = shuffleCards(state.openPile);
  state.closedDeck = recycled;
  state.openPile = top ? [top] : [];
  return state.closedDeck.length > 0;
}

function finishRoundWithDraw(state, players, reason) {
  const playerResults = players.map((p) => {
    const summary = computeOptimalHandSummary(state.hands[p.id], state.wildRank);
    const roundPoints = summary.deadwoodPoints;
    state.scores[p.id] = (state.scores[p.id] ?? 0) + roundPoints;
    return {
      playerId: p.id,
      playerName: p.name,
      isWinner: false,
      roundPoints,
      totalScore: state.scores[p.id],
      groups: summary.groups,
      ungrouped: summary.ungrouped,
    };
  });

  state.status = 'round_over';
  state.lastAction = reason;
  state.winnerId = null;
  state.roundResult = {
    reason,
    finishCard: null,
    winnerId: null,
    playerResults,
  };
}

export function drawFromClosedDeck(state, players, playerId) {
  if (state.status !== 'playing') {
    return { ok: false, error: 'Round is already over.' };
  }
  if (state.activeTurnPlayerId !== playerId) {
    return { ok: false, error: 'It is not your turn.' };
  }
  if (state.turnPhase !== 'draw') {
    return { ok: false, error: 'You already drew a card this turn. Discard or declare.' };
  }

  if (!recycleOpenPileIfNeeded(state)) {
    finishRoundWithDraw(state, players, 'Deck exhausted — round ended in a draw.');
    return { ok: true };
  }

  const drawn = state.closedDeck.pop();
  state.hands[playerId].push(drawn);
  state.turnPhase = 'discard';
  state.justDrawnFromOpenUid = null;

  const actor = players.find((p) => p.id === playerId);
  state.lastAction = `${actor?.name ?? 'Player'} drew from Closed Deck`;

  return { ok: true, drawnCard: drawn };
}

export function drawFromOpenPile(state, players, playerId) {
  if (state.status !== 'playing') {
    return { ok: false, error: 'Round is already over.' };
  }
  if (state.activeTurnPlayerId !== playerId) {
    return { ok: false, error: 'It is not your turn.' };
  }
  if (state.turnPhase !== 'draw') {
    return { ok: false, error: 'You already drew a card this turn. Discard or declare.' };
  }
  if (state.openPile.length === 0) {
    return { ok: false, error: 'The open discard pile is empty.' };
  }

  const topCard = state.openPile[state.openPile.length - 1];
  if (!state.allowWildOpenDraw && isWildCard(topCard, state.wildRank)) {
    return {
      ok: false,
      error: 'Drawing a wild or printed joker from the open pile is blocked in this room.',
    };
  }

  const drawn = state.openPile.pop();
  state.hands[playerId].push(drawn);
  state.turnPhase = 'discard';
  state.justDrawnFromOpenUid = drawn.uid;

  const actor = players.find((p) => p.id === playerId);
  state.lastAction = `${actor?.name ?? 'Player'} picked ${drawn.code} from Open Pile`;

  return { ok: true, drawnCard: drawn };
}

export function discardCard(state, players, playerId, cardUid) {
  if (state.status !== 'playing') {
    return { ok: false, error: 'Round is already over.' };
  }
  if (state.activeTurnPlayerId !== playerId) {
    return { ok: false, error: 'It is not your turn.' };
  }
  if (state.turnPhase !== 'discard') {
    return { ok: false, error: 'Draw a card first before discarding.' };
  }

  if (state.justDrawnFromOpenUid && state.justDrawnFromOpenUid === cardUid) {
    return {
      ok: false,
      error: 'You cannot discard the exact card you just picked from the open pile.',
    };
  }

  const hand = state.hands[playerId];
  const cardIndex = hand.findIndex((c) => c.uid === cardUid);
  if (cardIndex === -1) {
    return { ok: false, error: 'Card not found in your hand.' };
  }

  const [discarded] = hand.splice(cardIndex, 1);
  state.openPile.push(discarded);

  const actor = players.find((p) => p.id === playerId);
  state.lastAction = `${actor?.name ?? 'Player'} discarded ${discarded.code}`;
  advanceTurn(state, players);

  return { ok: true, discardedCard: discarded };
}

export function declareHand(state, players, playerId, finishCardUid, groupUids) {
  if (state.status !== 'playing') {
    return { ok: false, error: 'Round is already over.' };
  }
  if (state.activeTurnPlayerId !== playerId) {
    return { ok: false, error: 'It is not your turn.' };
  }
  if (state.turnPhase !== 'discard') {
    return { ok: false, error: 'Draw a card before declaring.' };
  }

  const hand = state.hands[playerId];
  const validation = validateDeclaration(hand, finishCardUid, groupUids, state.wildRank);

  if (!validation.valid) {
    return {
      ok: false,
      error: validation.error,
      groupResults: validation.groupResults,
    };
  }

  const finishIdx = hand.findIndex((c) => c.uid === finishCardUid);
  const [finishCard] = hand.splice(finishIdx, 1);
  state.openPile.push(finishCard);

  const actor = players.find((p) => p.id === playerId);

  const playerResults = players.map((p) => {
    if (p.id === playerId) {
      return {
        playerId: p.id,
        playerName: p.name,
        isWinner: true,
        roundPoints: 0,
        totalScore: state.scores[p.id] ?? 0,
        groups: validation.groupResults.map((g) => ({
          type: g.type,
          cards: g.cards,
        })),
        ungrouped: [],
      };
    }

    const summary = computeOptimalHandSummary(state.hands[p.id], state.wildRank);
    const roundPoints = summary.deadwoodPoints;
    state.scores[p.id] = (state.scores[p.id] ?? 0) + roundPoints;

    return {
      playerId: p.id,
      playerName: p.name,
      isWinner: false,
      roundPoints,
      totalScore: state.scores[p.id],
      groups: summary.groups,
      ungrouped: summary.ungrouped,
    };
  });

  state.status = 'round_over';
  state.winnerId = playerId;
  state.lastAction = `${actor?.name ?? 'Player'} declared a valid hand!`;
  state.roundResult = {
    reason: `${actor?.name ?? 'Player'} won Round ${state.roundNumber}`,
    finishCard,
    winnerId: playerId,
    playerResults,
  };

  return { ok: true, roundResult: state.roundResult };
}

/**
 * Automated server-side bot action for one step ('draw' or 'discard').
 */
export function performBotStep(state, players, botId) {
  if (state.status !== 'playing' || state.activeTurnPlayerId !== botId) {
    return null;
  }

  const hand = state.hands[botId];

  if (state.turnPhase === 'draw') {
    const topOpen = state.openPile[state.openPile.length - 1];
    const canDrawOpen =
      topOpen && (state.allowWildOpenDraw || !isWildCard(topOpen, state.wildRank));

    if (canDrawOpen) {
      const currentSummary = computeOptimalHandSummary(hand, state.wildRank);
      const withOpen = [...hand, topOpen];

      // Check if picking open card enables immediate declaration or lowers deadwood significantly
      let bestAfterDiscard = Infinity;
      for (const candidateDiscard of withOpen) {
        if (candidateDiscard.uid === topOpen.uid) continue;
        const remaining = withOpen.filter((c) => c.uid !== candidateDiscard.uid);
        const sim = computeOptimalHandSummary(remaining, state.wildRank);
        if (sim.isCompleteValidDeclaration) {
          return drawFromOpenPile(state, players, botId);
        }
        if (sim.deadwoodPoints < bestAfterDiscard) {
          bestAfterDiscard = sim.deadwoodPoints;
        }
      }

      if (bestAfterDiscard <= currentSummary.deadwoodPoints - 5) {
        return drawFromOpenPile(state, players, botId);
      }
    }

    return drawFromClosedDeck(state, players, botId);
  }

  // TurnPhase === 'discard' (holding 14 cards)
  // 1. Check if bot can declare immediately
  for (const finishCandidate of hand) {
    const remaining = hand.filter((c) => c.uid !== finishCandidate.uid);
    const sim = computeOptimalHandSummary(remaining, state.wildRank);
    if (sim.isCompleteValidDeclaration) {
      const groupUids = sim.groups.map((g) => g.cards.map((c) => c.uid));
      return declareHand(state, players, botId, finishCandidate.uid, groupUids);
    }
  }

  // 2. Otherwise pick best card to discard (minimizing remaining deadwood, keeping wilds)
  let bestDiscardUid = null;
  let bestScore = Infinity;

  for (const candidate of hand) {
    if (state.justDrawnFromOpenUid && candidate.uid === state.justDrawnFromOpenUid) {
      continue;
    }
    const remaining = hand.filter((c) => c.uid !== candidate.uid);
    const sim = computeOptimalHandSummary(remaining, state.wildRank);
    // Slight preference to hold wilds and keep higher deadwood discarded
    const wildPenalty = isWildCard(candidate, state.wildRank) ? 200 : 0;
    const discardValueBonus = getCardPointValue(candidate, state.wildRank) * 0.1;
    const heuristic = sim.deadwoodPoints + wildPenalty - discardValueBonus;

    if (heuristic < bestScore) {
      bestScore = heuristic;
      bestDiscardUid = candidate.uid;
    }
  }

  if (!bestDiscardUid) {
    bestDiscardUid = hand[hand.length - 1].uid;
  }

  return discardCard(state, players, botId, bestDiscardUid);
}

/**
 * Sanitized per-socket payload (never exposes other players' hands or closedDeck).
 */
export function sanitizeRummyState(state, players, targetPlayerId, roomCode) {
  const topOpen = state.openPile.length > 0 ? state.openPile[state.openPile.length - 1] : null;
  const openTopBlockedAsWild =
    Boolean(topOpen) && !state.allowWildOpenDraw && isWildCard(topOpen, state.wildRank);

  return {
    gameType: 'rummy',
    roomCode,
    roundNumber: state.roundNumber,
    status: state.status,
    myPlayerId: targetPlayerId,
    myHand: state.hands[targetPlayerId] ? [...state.hands[targetPlayerId]] : [],
    players: [...players]
      .sort((a, b) => a.seatIndex - b.seatIndex)
      .map((p) => ({
        id: p.id,
        name: p.name,
        seatIndex: p.seatIndex,
        cardCount: state.hands[p.id]?.length ?? 0,
        score: state.scores[p.id] ?? 0,
        isConnected: p.isConnected,
        isBot: Boolean(p.isBot),
      })),
    tableState: {
      activeTurnPlayerId: state.activeTurnPlayerId,
      turnPhase: state.turnPhase,
      justDrawnFromOpenUid:
        state.activeTurnPlayerId === targetPlayerId ? state.justDrawnFromOpenUid : null,
      closedDeckCount: state.closedDeck.length,
      openPileTop: topOpen,
      openPileCount: state.openPile.length,
      openTopBlockedAsWild,
      wildCard: state.wildCard,
      wildRank: state.wildRank,
      allowWildOpenDraw: state.allowWildOpenDraw,
      lastAction: state.lastAction,
      winnerId: state.winnerId,
      roundResult: state.status === 'round_over' ? state.roundResult : null,
    },
  };
}
