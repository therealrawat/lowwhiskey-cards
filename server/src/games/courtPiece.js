import { randomInt } from 'node:crypto';

export const SUITS = ['S', 'H', 'D', 'C'];
export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

export const SUIT_NAMES = {
  S: 'Spades',
  H: 'Hearts',
  D: 'Diamonds',
  C: 'Clubs',
};

const RANK_POWER = Object.fromEntries(RANKS.map((r, idx) => [r, idx + 2]));

export function parseCardCode(code) {
  const suit = code.slice(-1);
  const rank = code.slice(0, -1);
  if (!SUITS.includes(suit) || !(rank in RANK_POWER)) {
    throw new Error(`Invalid card code: ${code}`);
  }
  return { rank, suit, power: RANK_POWER[rank] };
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

export function sortHandBySuitAndRank(cards) {
  const suitOrder = { S: 0, H: 1, C: 2, D: 3 };
  return [...cards].sort((a, b) => {
    const pa = parseCardCode(a.code);
    const pb = parseCardCode(b.code);
    if (suitOrder[pa.suit] !== suitOrder[pb.suit]) {
      return suitOrder[pa.suit] - suitOrder[pb.suit];
    }
    return pb.power - pa.power;
  });
}

export function getTeamIndexForSeat(seatIndex, playerCount) {
  if (playerCount === 4) {
    return seatIndex % 2; // Seats 0 & 2 -> Team 0; Seats 1 & 3 -> Team 1
  }
  return seatIndex;
}

export function getLegalCards(hand, currentTrick) {
  if (!Array.isArray(hand) || hand.length === 0) return [];
  if (!Array.isArray(currentTrick) || currentTrick.length === 0) {
    return hand;
  }

  const ledSuit = parseCardCode(currentTrick[0].card.code).suit;
  const matchingSuit = hand.filter((card) => parseCardCode(card.code).suit === ledSuit);
  return matchingSuit.length > 0 ? matchingSuit : hand;
}

export function evaluateTrickWinner(trickPlays, trumpSuit) {
  if (!Array.isArray(trickPlays) || trickPlays.length === 0) {
    return null;
  }

  const ledSuit = parseCardCode(trickPlays[0].card.code).suit;
  const trumpPlays = trumpSuit
    ? trickPlays.filter((play) => parseCardCode(play.card.code).suit === trumpSuit)
    : [];

  const contenders =
    trumpPlays.length > 0
      ? trumpPlays
      : trickPlays.filter((play) => parseCardCode(play.card.code).suit === ledSuit);

  let winner = contenders[0];
  let bestPower = parseCardCode(winner.card.code).power;

  for (let i = 1; i < contenders.length; i += 1) {
    const power = parseCardCode(contenders[i].card.code).power;
    if (power > bestPower) {
      bestPower = power;
      winner = contenders[i];
    }
  }

  return winner;
}

/**
 * Create a new Court Piece / Rung round.
 * Deals 5 cards per player first and prompts the Trump Caller (seat to dealer's right)
 * to choose the Trump (Rung) suit before the remaining 8 cards (4+4) are dealt.
 */
export function createCourtPieceRound(players, options = {}) {
  const ordered = [...players].sort((a, b) => a.seatIndex - b.seatIndex);
  const playerCount = ordered.length;
  if (playerCount < 2 || playerCount > 4) {
    throw new Error('Court Piece requires 2 to 4 players.');
  }

  const roundNumber = options.roundNumber ?? 1;
  const dealerSeatIndex = (options.dealerSeatIndex ?? 0) % playerCount;
  const trumpCallerSeatIndex = (dealerSeatIndex + 1) % playerCount;
  const dealer = ordered[dealerSeatIndex];
  const trumpCaller = ordered[trumpCallerSeatIndex];

  const isTeamMode = playerCount === 4;
  const deck = shuffleCards(createStandardDeck());

  const hands = {};
  const tricksWonByPlayer = {};
  const scores = {};

  for (const player of ordered) {
    hands[player.id] = [];
    tricksWonByPlayer[player.id] = 0;
    scores[player.id] = options.scores?.[player.id] ?? player.score ?? 0;
  }

  // Step 1: Deal 5 cards to each player before Trump selection
  let cursor = 0;
  for (let i = 0; i < 5; i += 1) {
    for (const player of ordered) {
      hands[player.id].push(deck[cursor]);
      cursor += 1;
    }
  }

  for (const player of ordered) {
    hands[player.id] = sortHandBySuitAndRank(hands[player.id]);
  }

  const undealtCards = deck.slice(cursor);

  return {
    gameType: 'court-piece',
    roundNumber,
    status: 'playing',
    phase: 'trump_selection',
    isTeamMode,
    playerCount,
    dealerId: dealer.id,
    dealerSeatIndex,
    trumpCallerId: trumpCaller.id,
    trumpCallerSeatIndex,
    trumpSuit: null,
    activeTurnPlayerId: trumpCaller.id,
    trickNumber: 0,
    totalTricks: 13,
    currentTrick: [],
    lastTrick: null,
    pendingTrickWinnerId: null,
    pendingRoundOver: false,
    trickWinnersHistory: [],
    tricksWonByTeam: isTeamMode ? [0, 0] : ordered.map(() => 0),
    tricksWonByPlayer,
    hands,
    undealtCards,
    scores,
    winnerIds: [],
    winningTeamIndex: null,
    isCourt: false,
    roundResult: null,
    lastAction: `${trumpCaller.name} is selecting the Trump (Rung) suit from their first 5 cards`,
  };
}

/**
 * Trump Caller chooses the trump suit, then remaining 8 cards (4 + 4) are dealt.
 */
export function selectTrumpSuit(state, players, playerId, suit) {
  if (state.status !== 'playing' || state.phase !== 'trump_selection') {
    return { ok: false, error: 'Trump selection is not active.' };
  }
  if (state.activeTurnPlayerId !== playerId) {
    return { ok: false, error: 'Only the Trump Caller can select the trump suit.' };
  }
  if (!SUITS.includes(suit)) {
    return { ok: false, error: 'Choose a valid suit (Spades, Hearts, Diamonds, or Clubs).' };
  }

  const ordered = [...players].sort((a, b) => a.seatIndex - b.seatIndex);
  const trumpCaller = ordered.find((p) => p.id === playerId);

  // Deal remaining 8 cards per player in two 4-card batches (4 + 4)
  let cursor = 0;
  for (const batchSize of [4, 4]) {
    for (const player of ordered) {
      for (let i = 0; i < batchSize; i += 1) {
        if (cursor < state.undealtCards.length) {
          state.hands[player.id].push(state.undealtCards[cursor]);
          cursor += 1;
        }
      }
    }
  }

  state.undealtCards = state.undealtCards.slice(cursor);
  for (const player of ordered) {
    state.hands[player.id] = sortHandBySuitAndRank(state.hands[player.id]);
  }

  state.trumpSuit = suit;
  state.phase = 'playing';
  state.trickNumber = 1;
  state.currentTrick = [];
  state.activeTurnPlayerId = state.trumpCallerId;
  state.lastAction = `${trumpCaller?.name ?? 'Trump Caller'} set ${SUIT_NAMES[suit]} as Trump and leads Trick 1`;

  return { ok: true };
}

function checkRoundOverCondition(state) {
  const maxTricks = Math.max(...state.tricksWonByTeam);
  if (state.isTeamMode || state.playerCount === 2) {
    return maxTricks >= 7 || state.trickNumber >= state.totalTricks;
  }
  // 3-player cutthroat: 7 tricks clinches outright, otherwise play all 13 tricks
  return maxTricks >= 7 || state.trickNumber >= state.totalTricks;
}

/**
 * Play a card into the current trick with strict Follow Suit enforcement.
 */
export function playTrickCard(state, players, playerId, cardUid) {
  if (state.status !== 'playing' || state.phase !== 'playing') {
    return { ok: false, error: 'Cannot play a card right now.' };
  }
  if (state.activeTurnPlayerId !== playerId) {
    return { ok: false, error: 'Wait for your turn.' };
  }

  const hand = state.hands[playerId] ?? [];
  const cardIdx = hand.findIndex((c) => c.uid === cardUid);
  if (cardIdx === -1) {
    return { ok: false, error: 'Card not found in your hand.' };
  }

  const card = hand[cardIdx];
  const legalCards = getLegalCards(hand, state.currentTrick);
  if (!legalCards.some((c) => c.uid === cardUid)) {
    const ledSuit = parseCardCode(state.currentTrick[0].card.code).suit;
    return {
      ok: false,
      error: `Must follow suit: play a ${SUIT_NAMES[ledSuit]} card.`,
    };
  }

  const ordered = [...players].sort((a, b) => a.seatIndex - b.seatIndex);
  const player = ordered.find((p) => p.id === playerId);
  if (!player) {
    return { ok: false, error: 'Player seat not found.' };
  }

  hand.splice(cardIdx, 1);
  state.currentTrick.push({
    playerId: player.id,
    seatIndex: player.seatIndex,
    playerName: player.name,
    card,
  });

  if (state.currentTrick.length < ordered.length) {
    const nextSeatIdx = (player.seatIndex + 1) % ordered.length;
    state.activeTurnPlayerId = ordered[nextSeatIdx].id;
    state.lastAction = `${player.name} played ${card.code}`;
    return { ok: true, trickCompleted: false, roundOver: false };
  }

  // Trick complete: evaluate winner and enter brief trick_resolve pause
  const winningPlay = evaluateTrickWinner(state.currentTrick, state.trumpSuit);
  const winner = ordered.find((p) => p.id === winningPlay.playerId);
  const winnerSideIdx = getTeamIndexForSeat(winner.seatIndex, ordered.length);

  state.tricksWonByPlayer[winner.id] = (state.tricksWonByPlayer[winner.id] ?? 0) + 1;
  state.tricksWonByTeam[winnerSideIdx] = (state.tricksWonByTeam[winnerSideIdx] ?? 0) + 1;
  state.trickWinnersHistory.push(winnerSideIdx);

  const ledSuit = parseCardCode(state.currentTrick[0].card.code).suit;
  state.lastTrick = {
    trickNumber: state.trickNumber,
    ledSuit,
    winnerId: winner.id,
    winnerName: winner.name,
    winnerSideIndex: winnerSideIdx,
    winningCard: winningPlay.card,
    plays: state.currentTrick.map((p) => ({ ...p })),
  };

  const roundOver = checkRoundOverCondition(state);
  state.phase = 'trick_resolve';
  state.pendingTrickWinnerId = winner.id;
  state.pendingRoundOver = roundOver;
  state.activeTurnPlayerId = null;
  state.lastAction = `${winner.name} won Trick ${state.trickNumber} with ${winningPlay.card.code}`;

  return { ok: true, trickCompleted: true, roundOver };
}

/**
 * Completes the trick_resolve pause: either concludes the round or starts the next trick.
 */
export function resolveTrickPause(state, players) {
  if (state.status !== 'playing' || state.phase !== 'trick_resolve') {
    return { ok: false };
  }

  const ordered = [...players].sort((a, b) => a.seatIndex - b.seatIndex);

  if (!state.pendingRoundOver) {
    const leaderId = state.pendingTrickWinnerId;
    const leader = ordered.find((p) => p.id === leaderId);
    state.currentTrick = [];
    state.trickNumber += 1;
    state.phase = 'playing';
    state.activeTurnPlayerId = leaderId;
    state.pendingTrickWinnerId = null;
    state.lastAction = `${leader?.name ?? 'Winner'} leads Trick ${state.trickNumber}`;
    return { ok: true, roundOver: false };
  }

  // Finalize Round & Detect Court (first 7 consecutive tricks won by a single side)
  const maxTricks = Math.max(...state.tricksWonByTeam);
  const winningSides = [];
  state.tricksWonByTeam.forEach((count, sideIdx) => {
    if (count === maxTricks) winningSides.push(sideIdx);
  });

  const isSoleWinner = winningSides.length === 1;
  const soleSide = isSoleWinner ? winningSides[0] : null;
  const isCourt =
    isSoleWinner &&
    state.trickWinnersHistory.length === 7 &&
    state.trickWinnersHistory.every((side) => side === soleSide);

  const pointsAwarded = isCourt ? 2 : 1;
  const winnerIds = [];

  for (const player of ordered) {
    const sideIdx = getTeamIndexForSeat(player.seatIndex, ordered.length);
    if (winningSides.includes(sideIdx)) {
      winnerIds.push(player.id);
      state.scores[player.id] = (state.scores[player.id] ?? 0) + pointsAwarded;
    }
  }

  let headline = '';
  if (state.isTeamMode && soleSide !== null) {
    const teamLabel = soleSide === 0 ? 'Team A (Seats 1 & 3)' : 'Team B (Seats 2 & 4)';
    headline = isCourt
      ? `${teamLabel} swept a Court (7–0)`
      : `${teamLabel} won the hand (${state.tricksWonByTeam[0]}–${state.tricksWonByTeam[1]})`;
  } else if (soleSide !== null) {
    const winnerPlayer = ordered.find(
      (p) => getTeamIndexForSeat(p.seatIndex, ordered.length) === soleSide
    );
    headline = isCourt
      ? `${winnerPlayer?.name ?? 'Player'} swept a Court (7–0)`
      : `${winnerPlayer?.name ?? 'Player'} won Round ${state.roundNumber}`;
  } else {
    const names = ordered
      .filter((p) => winnerIds.includes(p.id))
      .map((p) => p.name)
      .join(' & ');
    headline = `Tied hand between ${names} (${maxTricks} tricks each)`;
  }

  state.status = 'round_over';
  state.phase = 'round_over';
  state.currentTrick = [];
  state.activeTurnPlayerId = null;
  state.pendingTrickWinnerId = null;
  state.winnerIds = winnerIds;
  state.winningTeamIndex = soleSide;
  state.isCourt = isCourt;
  state.lastAction = headline;

  state.roundResult = {
    reason: headline,
    isCourt,
    pointsAwarded,
    isTeamMode: state.isTeamMode,
    winningTeamIndex: soleSide,
    winnerIds,
    tricksByTeam: [...state.tricksWonByTeam],
    playerResults: ordered.map((p) => {
      const sideIdx = getTeamIndexForSeat(p.seatIndex, ordered.length);
      return {
        playerId: p.id,
        playerName: p.name,
        seatIndex: p.seatIndex,
        teamIndex: sideIdx,
        isWinner: winnerIds.includes(p.id),
        tricksWon: state.tricksWonByPlayer[p.id] ?? 0,
        teamTricksWon: state.tricksWonByTeam[sideIdx] ?? 0,
        pointsEarned: winnerIds.includes(p.id) ? pointsAwarded : 0,
        totalScore: state.scores[p.id] ?? 0,
      };
    }),
  };

  return { ok: true, roundOver: true };
}

/**
 * Bot AI for Court Piece / Rung
 */
export function performCourtPieceBotStep(state, players, botId) {
  if (state.status !== 'playing' || state.activeTurnPlayerId !== botId) {
    return { ok: false };
  }

  const hand = state.hands[botId] ?? [];
  if (hand.length === 0) return { ok: false };

  // Phase 1: Choose strongest Trump suit from initial 5 cards
  if (state.phase === 'trump_selection') {
    const suitScores = { S: 0, H: 0, D: 0, C: 0 };
    for (const card of hand) {
      const { suit, power } = parseCardCode(card.code);
      suitScores[suit] += 6 + power * 0.6;
      if (power >= 13) suitScores[suit] += 4;
    }

    let bestSuit = SUITS[0];
    let bestScore = -1;
    for (const suit of SUITS) {
      if (suitScores[suit] > bestScore) {
        bestScore = suitScores[suit];
        bestSuit = suit;
      }
    }
    return selectTrumpSuit(state, players, botId, bestSuit);
  }

  // Phase 2: Play legal card in trick
  if (state.phase !== 'playing') return { ok: false };

  const ordered = [...players].sort((a, b) => a.seatIndex - b.seatIndex);
  const botPlayer = ordered.find((p) => p.id === botId);
  const botSide = getTeamIndexForSeat(botPlayer.seatIndex, ordered.length);
  const legal = getLegalCards(hand, state.currentTrick);

  if (legal.length === 1) {
    return playTrickCard(state, players, botId, legal[0].uid);
  }

  const trump = state.trumpSuit;

  // Leading the trick
  if (state.currentTrick.length === 0) {
    const nonTrump = legal.filter((c) => parseCardCode(c.code).suit !== trump);
    const pool = nonTrump.length > 0 ? nonTrump : legal;

    // Lead Ace or King if held, otherwise mid-low card to preserve honors
    const aceOrKing = pool.find((c) => parseCardCode(c.code).power >= 13);
    if (aceOrKing) {
      return playTrickCard(state, players, botId, aceOrKing.uid);
    }
    const sortedAsc = [...pool].sort(
      (a, b) => parseCardCode(a.code).power - parseCardCode(b.code).power
    );
    return playTrickCard(state, players, botId, sortedAsc[0].uid);
  }

  // Following in trick
  const currentWinningPlay = evaluateTrickWinner(state.currentTrick, trump);
  const winnerPlayer = ordered.find((p) => p.id === currentWinningPlay.playerId);
  const winnerSide = getTeamIndexForSeat(winnerPlayer.seatIndex, ordered.length);
  const partnerIsWinning = state.isTeamMode && winnerSide === botSide;

  const sortAsc = (cards) =>
    [...cards].sort((a, b) => parseCardCode(a.code).power - parseCardCode(b.code).power);

  if (partnerIsWinning) {
    // Don't overtake partner; shed lowest non-trump card if possible
    const nonTrump = legal.filter((c) => parseCardCode(c.code).suit !== trump);
    const lowest = sortAsc(nonTrump.length > 0 ? nonTrump : legal)[0];
    return playTrickCard(state, players, botId, lowest.uid);
  }

  // Check which legal cards beat the current winning play
  const beatingCards = legal.filter((candidate) => {
    const hypothetical = [
      ...state.currentTrick,
      { playerId: botId, seatIndex: botPlayer.seatIndex, card: candidate },
    ];
    return evaluateTrickWinner(hypothetical, trump)?.playerId === botId;
  });

  if (beatingCards.length > 0) {
    // Prefer winning with non-trump over trump if possible, using lowest winning card
    const nonTrumpWinners = beatingCards.filter((c) => parseCardCode(c.code).suit !== trump);
    const chosen = sortAsc(nonTrumpWinners.length > 0 ? nonTrumpWinners : beatingCards)[0];
    return playTrickCard(state, players, botId, chosen.uid);
  }

  // Cannot win trick: dump lowest non-trump card
  const nonTrump = legal.filter((c) => parseCardCode(c.code).suit !== trump);
  const dump = sortAsc(nonTrump.length > 0 ? nonTrump : legal)[0];
  return playTrickCard(state, players, botId, dump.uid);
}

/**
 * Sanitize state per socket: never leak opponents' hands or undealt stub.
 */
export function sanitizeCourtPieceState(state, players, targetPlayerId, roomCode) {
  const ordered = [...players].sort((a, b) => a.seatIndex - b.seatIndex);
  const myHand = state.hands[targetPlayerId] ?? [];
  const canPlayNow =
    state.status === 'playing' &&
    state.phase === 'playing' &&
    state.activeTurnPlayerId === targetPlayerId;

  const legalCardUids = canPlayNow
    ? getLegalCards(myHand, state.currentTrick).map((c) => c.uid)
    : [];

  return {
    gameType: 'court-piece',
    roomCode,
    roundNumber: state.roundNumber,
    status: state.status,
    myPlayerId: targetPlayerId,
    myHand,
    legalCardUids,
    players: ordered.map((p) => ({
      id: p.id,
      name: p.name,
      seatIndex: p.seatIndex,
      isConnected: p.isConnected,
      isBot: Boolean(p.isBot),
      score: state.scores[p.id] ?? p.score ?? 0,
      cardCount: (state.hands[p.id] ?? []).length,
      tricksWon: state.tricksWonByPlayer[p.id] ?? 0,
      teamIndex: getTeamIndexForSeat(p.seatIndex, ordered.length),
    })),
    tableState: {
      phase: state.phase,
      isTeamMode: state.isTeamMode,
      dealerId: state.dealerId,
      trumpCallerId: state.trumpCallerId,
      trumpSuit: state.trumpSuit,
      activeTurnPlayerId: state.activeTurnPlayerId,
      trickNumber: state.trickNumber,
      totalTricks: state.totalTricks,
      currentTrick: state.currentTrick.map((play) => ({ ...play })),
      lastTrick: state.lastTrick,
      tricksByTeam: [...state.tricksWonByTeam],
      trickWinnersHistory: [...state.trickWinnersHistory],
      lastAction: state.lastAction,
      winnerIds: state.winnerIds,
      winningTeamIndex: state.winningTeamIndex,
      isCourt: state.isCourt,
      roundResult: state.roundResult,
    },
  };
}
