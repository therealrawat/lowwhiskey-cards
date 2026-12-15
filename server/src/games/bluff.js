import { randomInt } from 'node:crypto';

export const SUITS = ['S', 'H', 'D', 'C'];
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

const RANK_INDEX = Object.fromEntries(RANKS.map((r, idx) => [r, idx]));
const SUIT_INDEX = Object.fromEntries(SUITS.map((s, idx) => [s, idx]));

export const RANK_SINGULAR = {
  A: 'Ace',
  '2': '2',
  '3': '3',
  '4': '4',
  '5': '5',
  '6': '6',
  '7': '7',
  '8': '8',
  '9': '9',
  '10': '10',
  J: 'Jack',
  Q: 'Queen',
  K: 'King',
};

export const RANK_PLURAL = {
  A: 'Aces',
  '2': '2s',
  '3': '3s',
  '4': '4s',
  '5': '5s',
  '6': '6s',
  '7': '7s',
  '8': '8s',
  '9': '9s',
  '10': '10s',
  J: 'Jacks',
  Q: 'Queens',
  K: 'Kings',
};

export function formatRankClaim(count, rank) {
  const word = count === 1 ? RANK_SINGULAR[rank] ?? rank : RANK_PLURAL[rank] ?? `${rank}s`;
  return `${count} ${word}`;
}

export function parseCardCode(code) {
  const suit = code.slice(-1);
  const rank = code.slice(0, -1);
  if (!SUITS.includes(suit) || !(rank in RANK_INDEX)) {
    throw new Error(`Invalid card code: ${code}`);
  }
  return { rank, suit };
}

export function createStandardDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      const code = `${rank}${suit}`;
      deck.push({ uid: code, code });
    }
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

export function sortBluffHand(cards) {
  return [...cards].sort((a, b) => {
    const pa = parseCardCode(a.code);
    const pb = parseCardCode(b.code);
    if (RANK_INDEX[pa.rank] !== RANK_INDEX[pb.rank]) {
      return RANK_INDEX[pa.rank] - RANK_INDEX[pb.rank];
    }
    return SUIT_INDEX[pa.suit] - SUIT_INDEX[pb.suit];
  });
}

function getOrderedPlayers(players) {
  return [...players].sort((a, b) => a.seatIndex - b.seatIndex);
}

function getNextPlayerId(ordered, currentPlayerId) {
  const idx = ordered.findIndex((p) => p.id === currentPlayerId);
  if (idx === -1) return ordered[0]?.id ?? null;
  return ordered[(idx + 1) % ordered.length].id;
}

function finalizeBluffRound(state, players, winnerId, reason) {
  const ordered = getOrderedPlayers(players);
  state.scores[winnerId] = (state.scores[winnerId] ?? 0) + 1;

  state.status = 'round_over';
  state.phase = 'round_over';
  state.activeTurnPlayerId = null;
  state.pendingWinnerId = null;
  state.winnerId = winnerId;
  state.lastAction = reason;

  state.roundResult = {
    reason,
    winnerId,
    playerResults: ordered.map((p) => {
      const remainingCards = sortBluffHand(state.hands[p.id] ?? []);
      const isWinner = p.id === winnerId;
      return {
        playerId: p.id,
        playerName: p.name,
        seatIndex: p.seatIndex,
        isWinner,
        cardsRemaining: remainingCards.length,
        remainingCards,
        pointsEarned: isWinner ? 1 : 0,
        totalScore: state.scores[p.id] ?? 0,
      };
    }),
  };
}

/**
 * Create a new Bluff (Cheat) round.
 * Deals a standard 52-card deck as evenly as possible among 2–6 players.
 */
export function createBluffRound(players, options = {}) {
  const ordered = getOrderedPlayers(players);
  const playerCount = ordered.length;
  if (playerCount < 2 || playerCount > 6) {
    throw new Error('Bluff requires 2 to 6 players.');
  }

  const roundNumber = options.roundNumber ?? 1;
  const dealerSeatIndex = (options.dealerSeatIndex ?? 0) % playerCount;
  const startingSeatIndex = (dealerSeatIndex + 1) % playerCount;
  const starter = ordered[startingSeatIndex];

  const deck = shuffleCards(createStandardDeck());
  const hands = {};
  const scores = {};

  for (const player of ordered) {
    hands[player.id] = [];
    scores[player.id] = options.scores?.[player.id] ?? player.score ?? 0;
  }

  for (let i = 0; i < deck.length; i += 1) {
    const recipient = ordered[(startingSeatIndex + i) % playerCount];
    hands[recipient.id].push(deck[i]);
  }

  for (const player of ordered) {
    hands[player.id] = sortBluffHand(hands[player.id]);
  }

  return {
    gameType: 'bluff',
    roundNumber,
    status: 'playing',
    phase: 'playing',
    playerCount,
    dealerSeatIndex,
    activeTurnPlayerId: starter.id,
    activeRank: null,
    centerPile: [],
    discardedCount: 0,
    consecutivePasses: 0,
    passedPlayerIds: [],
    lastPlay: null,
    pendingWinnerId: null,
    finalPassIds: [],
    revealState: null,
    hands,
    scores,
    winnerId: null,
    roundResult: null,
    lastAction: `${starter.name} leads — select 1–4 cards and declare a rank`,
  };
}

/**
 * Play 1 to 4 face-down cards into the center pile, declaring the active rank.
 */
export function playBluffCards(state, players, playerId, cardUids, declaredRank) {
  if (state.status !== 'playing' || state.phase !== 'playing') {
    return { ok: false, error: 'Cannot play cards right now.' };
  }
  if (state.activeTurnPlayerId !== playerId) {
    return { ok: false, error: 'Wait for your turn.' };
  }
  if (!Array.isArray(cardUids) || cardUids.length < 1 || cardUids.length > 4) {
    return { ok: false, error: 'Select between 1 and 4 cards to play.' };
  }

  const uniqueUids = new Set(cardUids);
  if (uniqueUids.size !== cardUids.length) {
    return { ok: false, error: 'Duplicate cards selected.' };
  }

  const hand = state.hands[playerId] ?? [];
  const selectedCards = [];
  for (const uid of cardUids) {
    const found = hand.find((c) => c.uid === uid);
    if (!found) {
      return { ok: false, error: 'Selected card was not found in your hand.' };
    }
    selectedCards.push(found);
  }

  let targetRank = state.activeRank;
  if (targetRank === null) {
    if (!RANKS.includes(declaredRank)) {
      return { ok: false, error: 'Choose a valid rank (A–K) when leading.' };
    }
    targetRank = declaredRank;
  } else if (declaredRank && declaredRank !== targetRank) {
    return { ok: false, error: `Active rank is ${RANK_PLURAL[targetRank]}; play as ${RANK_PLURAL[targetRank]}.` };
  }

  const ordered = getOrderedPlayers(players);
  const player = ordered.find((p) => p.id === playerId);
  if (!player) {
    return { ok: false, error: 'Player seat not found.' };
  }

  // Remove played cards from hand and add to center pile
  state.hands[playerId] = hand.filter((c) => !uniqueUids.has(c.uid));
  state.centerPile.push(...selectedCards);
  state.activeRank = targetRank;
  state.consecutivePasses = 0;
  state.passedPlayerIds = [];
  state.lastPlay = {
    playerId: player.id,
    playerName: player.name,
    seatIndex: player.seatIndex,
    count: selectedCards.length,
    declaredRank: targetRank,
    cards: selectedCards,
  };

  const claimText = formatRankClaim(selectedCards.length, targetRank);

  if (state.hands[playerId].length === 0) {
    state.phase = 'final_challenge';
    state.pendingWinnerId = player.id;
    state.finalPassIds = [];
    state.activeTurnPlayerId = getNextPlayerId(ordered, player.id);
    state.lastAction = `${player.name} played their last ${claimText} — call Bluff or accept win`;
    return { ok: true, roundOver: false };
  }

  state.activeTurnPlayerId = getNextPlayerId(ordered, player.id);
  state.lastAction = `${player.name} placed ${claimText} face-down`;
  return { ok: true, roundOver: false };
}

/**
 * Pass during a rank cycle (or accept a final play during final_challenge).
 */
export function passBluffTurn(state, players, playerId) {
  if (state.status !== 'playing') {
    return { ok: false, error: 'Round is not active.' };
  }

  const ordered = getOrderedPlayers(players);
  const player = ordered.find((p) => p.id === playerId);
  if (!player) {
    return { ok: false, error: 'Player seat not found.' };
  }

  if (state.phase === 'final_challenge') {
    if (playerId === state.pendingWinnerId) {
      return { ok: false, error: 'Waiting for other players to challenge or accept.' };
    }
    if (state.finalPassIds.includes(playerId)) {
      return { ok: false, error: 'You have already accepted this final play.' };
    }

    state.finalPassIds.push(playerId);

    if (state.finalPassIds.length >= ordered.length - 1) {
      const winner = ordered.find((p) => p.id === state.pendingWinnerId);
      const reason = `${winner?.name ?? 'Player'} emptied their hand and won Round ${state.roundNumber}`;
      finalizeBluffRound(state, ordered, state.pendingWinnerId, reason);
      return { ok: true, roundOver: true };
    }

    if (state.activeTurnPlayerId === playerId) {
      const startIdx = ordered.findIndex((p) => p.id === playerId);
      for (let offset = 1; offset < ordered.length; offset += 1) {
        const candidate = ordered[(startIdx + offset) % ordered.length];
        if (candidate.id !== state.pendingWinnerId && !state.finalPassIds.includes(candidate.id)) {
          state.activeTurnPlayerId = candidate.id;
          break;
        }
      }
    }

    state.lastAction = `${player.name} let the final play stand`;
    return { ok: true, roundOver: false };
  }

  if (state.phase !== 'playing') {
    return { ok: false, error: 'Cannot pass right now.' };
  }
  if (state.activeTurnPlayerId !== playerId) {
    return { ok: false, error: 'Wait for your turn.' };
  }
  if (state.activeRank === null || !state.lastPlay) {
    return { ok: false, error: 'You are leading a fresh rank — select 1–4 cards to play.' };
  }

  state.consecutivePasses += 1;
  if (!state.passedPlayerIds.includes(playerId)) {
    state.passedPlayerIds.push(playerId);
  }

  // If all other players pass consecutively, clear center pile and last player leads fresh rank
  if (state.consecutivePasses >= ordered.length - 1) {
    const clearedCount = state.centerPile.length;
    const leaderId = state.lastPlay.playerId;
    const leader = ordered.find((p) => p.id === leaderId);

    state.discardedCount += clearedCount;
    state.centerPile = [];
    state.activeRank = null;
    state.lastPlay = null;
    state.consecutivePasses = 0;
    state.passedPlayerIds = [];
    state.activeTurnPlayerId = leaderId;
    state.lastAction = `Everyone else passed — ${clearedCount} card${
      clearedCount === 1 ? '' : 's'
    } cleared; ${leader?.name ?? 'Leader'} starts a fresh rank`;

    return { ok: true, pileCleared: true, roundOver: false };
  }

  state.activeTurnPlayerId = getNextPlayerId(ordered, playerId);
  state.lastAction = `${player.name} passed`;
  return { ok: true, roundOver: false };
}

/**
 * Any player other than the one who made the immediately preceding play can call "Bluff!".
 */
export function callBluff(state, players, challengerId) {
  if (
    state.status !== 'playing' ||
    (state.phase !== 'playing' && state.phase !== 'final_challenge')
  ) {
    return { ok: false, error: 'No play available to challenge right now.' };
  }
  if (!state.lastPlay) {
    return { ok: false, error: 'There is no preceding play to challenge.' };
  }
  if (state.lastPlay.playerId === challengerId) {
    return { ok: false, error: 'You cannot challenge your own play.' };
  }

  const ordered = getOrderedPlayers(players);
  const challenger = ordered.find((p) => p.id === challengerId);
  const accused = ordered.find((p) => p.id === state.lastPlay.playerId);
  if (!challenger || !accused) {
    return { ok: false, error: 'Player seat not found.' };
  }

  const { declaredRank, cards } = state.lastPlay;
  const allMatch = cards.every((card) => parseCardCode(card.code).rank === declaredRank);
  const didBluff = !allMatch;

  const pileReceiver = didBluff ? accused : challenger;
  const nextLeader = didBluff ? challenger : accused;
  const pileCount = state.centerPile.length;

  state.phase = 'bluff_reveal';
  state.activeTurnPlayerId = null;
  state.revealState = {
    challengerId: challenger.id,
    challengerName: challenger.name,
    accusedId: accused.id,
    accusedName: accused.name,
    declaredRank,
    cards: cards.map((c) => ({ ...c })),
    didBluff,
    pileReceiverId: pileReceiver.id,
    pileReceiverName: pileReceiver.name,
    pileCount,
    nextLeaderId: nextLeader.id,
    nextLeaderName: nextLeader.name,
    revealEndsAt: Date.now() + 3000,
  };

  state.lastAction = didBluff
    ? `${challenger.name} called Bluff — caught ${accused.name}; ${pileReceiver.name} takes ${pileCount} cards`
    : `${challenger.name} called Bluff — ${accused.name} was honest; ${pileReceiver.name} takes ${pileCount} cards`;

  return { ok: true, revealStarted: true };
}

/**
 * Resolves the 3-second bluff reveal: transfers the pile and advances turn or crowns winner.
 */
export function resolveBluffReveal(state, players) {
  if (state.status !== 'playing' || state.phase !== 'bluff_reveal' || !state.revealState) {
    return { ok: false };
  }

  const ordered = getOrderedPlayers(players);
  const { pileReceiverId, pileReceiverName, pileCount, nextLeaderId, nextLeaderName } =
    state.revealState;

  state.hands[pileReceiverId] = sortBluffHand([
    ...(state.hands[pileReceiverId] ?? []),
    ...state.centerPile,
  ]);

  state.centerPile = [];
  state.activeRank = null;
  state.lastPlay = null;
  state.consecutivePasses = 0;
  state.passedPlayerIds = [];
  state.finalPassIds = [];
  state.revealState = null;

  if (state.pendingWinnerId && (state.hands[state.pendingWinnerId]?.length ?? 0) === 0) {
    const winner = ordered.find((p) => p.id === state.pendingWinnerId);
    const reason = `${winner?.name ?? 'Player'} survived the final Bluff challenge and won Round ${
      state.roundNumber
    }`;
    finalizeBluffRound(state, ordered, state.pendingWinnerId, reason);
    return { ok: true, roundOver: true };
  }

  state.pendingWinnerId = null;
  state.phase = 'playing';
  state.activeTurnPlayerId = nextLeaderId;
  state.lastAction = `${pileReceiverName} picked up ${pileCount} card${
    pileCount === 1 ? '' : 's'
  }; ${nextLeaderName} leads a fresh rank`;

  return { ok: true, roundOver: false };
}

/**
 * Bot AI for Bluff (Cheat).
 */
export function performBluffBotStep(state, players, botId) {
  if (state.status !== 'playing' || state.activeTurnPlayerId !== botId) {
    return { ok: false };
  }

  const hand = state.hands[botId] ?? [];
  const rankCounts = {};
  for (const card of hand) {
    const { rank } = parseCardCode(card.code);
    rankCounts[rank] = (rankCounts[rank] ?? 0) + 1;
  }

  // Handle final challenge phase when another player has emptied their hand
  if (state.phase === 'final_challenge') {
    if (!state.lastPlay) {
      return passBluffTurn(state, players, botId);
    }
    const { declaredRank, count } = state.lastPlay;
    const heldOfRank = rankCounts[declaredRank] ?? 0;

    // Guaranteed bluff if bot + lastPlay exceed 4 copies of that rank
    if (heldOfRank + count > 4) {
      return callBluff(state, players, botId);
    }

    // Stronger suspicion when someone claims 3-4 cards or bot holds 2+ of that rank
    let challengeChance = 0.45;
    if (heldOfRank >= 2) challengeChance += 0.3;
    if (count >= 3) challengeChance += 0.2;
    if (randomInt(0, 100) < Math.min(90, Math.round(challengeChance * 100))) {
      return callBluff(state, players, botId);
    }
    return passBluffTurn(state, players, botId);
  }

  if (state.phase !== 'playing') return { ok: false };

  // Evaluate whether to call Bluff on the immediately preceding play
  if (state.lastPlay && state.lastPlay.playerId !== botId) {
    const { declaredRank, count, playerId: lastPlayerId } = state.lastPlay;
    const heldOfRank = rankCounts[declaredRank] ?? 0;

    if (heldOfRank + count > 4) {
      return callBluff(state, players, botId);
    }

    const lastPlayerCount = state.hands[lastPlayerId]?.length ?? 5;
    let challengeChance = 8;
    if (heldOfRank + count === 4) challengeChance += 28;
    if (count >= 3) challengeChance += 18;
    if (lastPlayerCount <= 2) challengeChance += 24;
    if (state.centerPile.length >= 9) challengeChance -= 6;

    if (randomInt(0, 100) < Math.max(4, challengeChance)) {
      return callBluff(state, players, botId);
    }
  }

  // Leading a fresh rank
  if (state.activeRank === null) {
    if (hand.length === 0) return { ok: false };

    const groups = Object.entries(rankCounts).sort((a, b) => b[1] - a[1]);
    const [bestRank, bestCount] = groups[0];
    const matching = hand.filter((c) => parseCardCode(c.code).rank === bestRank).slice(0, 4);

    // Occasional bluff when holding many singletons
    if (bestCount === 1 && hand.length >= 6 && randomInt(0, 100) < 20) {
      const decoyCards = hand.slice(0, Math.min(2, hand.length));
      return playBluffCards(
        state,
        players,
        botId,
        decoyCards.map((c) => c.uid),
        bestRank
      );
    }

    return playBluffCards(
      state,
      players,
      botId,
      matching.map((c) => c.uid),
      bestRank
    );
  }

  // Following an active rank
  const matchingActive = hand.filter((c) => parseCardCode(c.code).rank === state.activeRank);
  if (matchingActive.length > 0) {
    const toPlay = matchingActive.slice(0, 4);
    return playBluffCards(
      state,
      players,
      botId,
      toPlay.map((c) => c.uid),
      state.activeRank
    );
  }

  // No matching cards: either bluff 1-2 cards or pass
  const bluffChance =
    hand.length <= 3 ? 65 : state.centerPile.length <= 4 ? 48 : state.centerPile.length <= 8 ? 30 : 18;

  if (hand.length > 0 && randomInt(0, 100) < bluffChance) {
    // Prefer shedding singleton ranks rather than breaking pairs/triples
    const sortedByRarity = [...hand].sort((a, b) => {
      const ra = parseCardCode(a.code).rank;
      const rb = parseCardCode(b.code).rank;
      return (rankCounts[ra] ?? 0) - (rankCounts[rb] ?? 0);
    });
    const count = hand.length >= 4 && randomInt(0, 100) < 35 ? 2 : 1;
    const bluffCards = sortedByRarity.slice(0, count);
    return playBluffCards(
      state,
      players,
      botId,
      bluffCards.map((c) => c.uid),
      state.activeRank
    );
  }

  return passBluffTurn(state, players, botId);
}

/**
 * Sanitize state per socket: never leak opponents' hands or face-down center pile cards.
 * Only reveal challenged cards during the 3-second 'bluff_reveal' phase.
 */
export function sanitizeBluffState(state, players, targetPlayerId, roomCode) {
  const ordered = getOrderedPlayers(players);
  const myHand = state.hands[targetPlayerId] ?? [];

  return {
    gameType: 'bluff',
    roomCode,
    roundNumber: state.roundNumber,
    status: state.status,
    myPlayerId: targetPlayerId,
    myHand,
    players: ordered.map((p) => ({
      id: p.id,
      name: p.name,
      seatIndex: p.seatIndex,
      isConnected: p.isConnected,
      isBot: Boolean(p.isBot),
      score: state.scores[p.id] ?? p.score ?? 0,
      cardCount: (state.hands[p.id] ?? []).length,
      hasPassed:
        state.phase === 'final_challenge'
          ? state.finalPassIds.includes(p.id)
          : state.passedPlayerIds.includes(p.id),
    })),
    tableState: {
      phase: state.phase,
      activeTurnPlayerId: state.activeTurnPlayerId,
      activeRank: state.activeRank,
      centerPileCount: state.centerPile.length,
      discardedCount: state.discardedCount,
      consecutivePasses: state.consecutivePasses,
      lastPlay: state.lastPlay
        ? {
            playerId: state.lastPlay.playerId,
            playerName: state.lastPlay.playerName,
            seatIndex: state.lastPlay.seatIndex,
            count: state.lastPlay.count,
            declaredRank: state.lastPlay.declaredRank,
          }
        : null,
      pendingWinnerId: state.pendingWinnerId,
      finalPassIds: [...state.finalPassIds],
      revealState: state.revealState
        ? {
            ...state.revealState,
            cards: state.revealState.cards.map((c) => ({ ...c })),
          }
        : null,
      lastAction: state.lastAction,
      winnerId: state.winnerId,
      roundResult: state.roundResult,
    },
  };
}
