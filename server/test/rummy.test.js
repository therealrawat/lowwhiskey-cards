import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOptimalHandSummary,
  createDecks,
  createRummyRound,
  declareHand,
  discardCard,
  drawFromClosedDeck,
  drawFromOpenPile,
  performBotStep,
  sanitizeRummyState,
  validateDeclaration,
  validateGroup,
} from '../src/games/rummy.js';

const c = (code, uid = `u-${code}`) => ({ uid, code });

test('createDecks scales from 1 deck + 1 joker (2P) to 2 decks + 2 jokers (3-4P)', () => {
  assert.equal(createDecks(2).length, 53);
  assert.equal(createDecks(3).length, 106);
  assert.equal(createDecks(4).length, 106);
});

test('validateGroup handles pure sequences including A-2-3, Q-K-A, and natural wild rank', () => {
  assert.deepEqual(validateGroup([c('AS'), c('2S'), c('3S')], '7'), {
    valid: true,
    type: 'pure_sequence',
  });
  assert.deepEqual(validateGroup([c('QH'), c('KH'), c('AH')], '7'), {
    valid: true,
    type: 'pure_sequence',
  });
  // Wild rank 7 used naturally in 6S-7S-8S is still a pure sequence
  assert.deepEqual(validateGroup([c('6S'), c('7S'), c('8S')], '7'), {
    valid: true,
    type: 'pure_sequence',
  });
  // K-A-2 wraparound is invalid
  const wrap = validateGroup([c('KS'), c('AS'), c('2S')], '7');
  assert.equal(wrap.valid, false);
});

test('validateGroup handles impure sequences and sets accurately', () => {
  const impure = validateGroup([c('5D'), c('7H'), c('7C', 'u2'), c('8D')], '7');
  assert.deepEqual(impure, { valid: true, type: 'impure_sequence' });

  const set3 = validateGroup([c('KH'), c('KS'), c('JOKER_RED')], '7');
  assert.deepEqual(set3, { valid: true, type: 'set' });

  const dupSuitSet = validateGroup([c('KH', 'd0-KH'), c('KH', 'd1-KH'), c('KS')], '7');
  assert.equal(dupSuitSet.valid, false);
  assert.match(dupSuitSet.reason, /duplicate suits/i);
});

test('validateDeclaration enforces 1 pure sequence and 2 total sequences', () => {
  const hand = [
    c('AS', '1'),
    c('2S', '2'),
    c('3S', '3'), // pure seq
    c('5H', '4'),
    c('6H', '5'),
    c('JOKER_RED', '6'), // impure seq
    c('9C', '7'),
    c('9D', '8'),
    c('9S', '9'), // set
    c('KC', '10'),
    c('KD', '11'),
    c('KS', '12'),
    c('KH', '13'), // set
    c('4D', '14'), // finish card
  ];

  const validRes = validateDeclaration(
    hand,
    '14',
    [
      ['1', '2', '3'],
      ['4', '5', '6'],
      ['7', '8', '9'],
      ['10', '11', '12', '13'],
    ],
    '7'
  );
  assert.equal(validRes.valid, true);

  // Replace pure sequence with impure sequence -> must fail pure sequence check
  const noPureHand = [...hand];
  noPureHand[1] = c('7C', '2'); // wild rank 7 makes AS-7C-3S impure
  const noPureRes = validateDeclaration(
    noPureHand,
    '14',
    [
      ['1', '2', '3'],
      ['4', '5', '6'],
      ['7', '8', '9'],
      ['10', '11', '12', '13'],
    ],
    '7'
  );
  assert.equal(noPureRes.valid, false);
  assert.match(noPureRes.error, /1 Pure Sequence/i);
});

test('computeOptimalHandSummary calculates Indian Rummy deadwood accurately', () => {
  // 1 pure sequence (AS-2S-3S) + ungrouped 10H + KH = 20 pts deadwood
  const cards = [
    c('AS', '1'),
    c('2S', '2'),
    c('3S', '3'),
    c('10H', '4'),
    c('KH', '5'),
    c('7D', '6'), // wild = 0 pts
  ];
  const summary = computeOptimalHandSummary(cards, '7');
  assert.equal(summary.hasPureSequence, true);
  assert.equal(summary.deadwoodPoints, 20);

  // Without pure sequence, even a set does not reduce deadwood
  const noPureCards = [c('9S', '1'), c('9H', '2'), c('9D', '3'), c('KC', '4')];
  const noPureSummary = computeOptimalHandSummary(noPureCards, '7');
  assert.equal(noPureSummary.hasPureSequence, false);
  assert.equal(noPureSummary.deadwoodPoints, 37);
});

test('server round enforces turn order, open-wild block, no immediate re-discard, and state sanitization', () => {
  const players = [
    { id: 'p1', name: 'Priyanshu', seatIndex: 0, isConnected: true, isBot: false, score: 0 },
    { id: 'p2', name: 'Maya', seatIndex: 1, isConnected: true, isBot: false, score: 0 },
  ];

  const state = createRummyRound(players, { allowWildOpenDraw: false });
  assert.equal(state.hands.p1.length, 13);
  assert.equal(state.hands.p2.length, 13);
  assert.equal(state.activeTurnPlayerId, 'p2'); // dealerSeatIndex=0 -> seat 1 starts

  // Wrong player cannot draw
  const wrongTurn = drawFromClosedDeck(state, players, 'p1');
  assert.equal(wrongTurn.ok, false);

  // Put a wild card on top of openPile and verify drawFromOpenPile is blocked
  state.openPile.push({ uid: 'test-joker', code: 'JOKER_RED' });
  const blockedOpen = drawFromOpenPile(state, players, 'p2');
  assert.equal(blockedOpen.ok, false);

  // Put normal card on openPile, draw it, and verify immediate re-discard is blocked
  state.openPile.push({ uid: 'test-4c', code: '4C' });
  const openDraw = drawFromOpenPile(state, players, 'p2');
  assert.equal(openDraw.ok, true);
  assert.equal(state.hands.p2.length, 14);

  const sameDiscard = discardCard(state, players, 'p2', 'test-4c');
  assert.equal(sameDiscard.ok, false);

  // Discard another card
  const otherUid = state.hands.p2[0].uid;
  const okDiscard = discardCard(state, players, 'p2', otherUid);
  assert.equal(okDiscard.ok, true);
  assert.equal(state.activeTurnPlayerId, 'p1');

  // Verify sanitized payload never leaks opponent's hand
  const sanitizedForP1 = sanitizeRummyState(state, players, 'p1', 'K7QX');
  assert.equal(sanitizedForP1.myHand.length, 13);
  assert.equal('hands' in sanitizedForP1, false);
  assert.equal('closedDeck' in sanitizedForP1.tableState, false);
  assert.equal(sanitizedForP1.players[1].cardCount, 13);
});

test('bot step draws and discards or declares cleanly', () => {
  const players = [
    { id: 'p1', name: 'Human', seatIndex: 0, isConnected: true, isBot: false, score: 0 },
    { id: 'bot1', name: 'Bot Rhea', seatIndex: 1, isConnected: true, isBot: true, score: 0 },
  ];
  const state = createRummyRound(players);
  assert.equal(state.activeTurnPlayerId, 'bot1');

  const drawRes = performBotStep(state, players, 'bot1');
  assert.equal(drawRes.ok, true);
  assert.equal(state.turnPhase, 'discard');

  const discardRes = performBotStep(state, players, 'bot1');
  assert.equal(discardRes.ok, true);
});
