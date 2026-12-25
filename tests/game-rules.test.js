import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveShot } from '../src/game-rules.js';

const openGroups = { 1: null, 2: null };
const playerOneSolids = { 1: 'lisas', 2: 'listradas' };
const shot = (overrides = {}) => ({
  shooter: 1,
  groups: openGroups,
  pocketed: [],
  firstContact: 1,
  scratched: false,
  railHit: false,
  breakRailBallCount: 0,
  ownRemainingBefore: 0,
  isBreak: false,
  ...overrides,
});

test('foul on the break with no pocket and fewer than four rails changes turn', () => {
  const result = resolveShot(shot({ isBreak: true, firstContact: 1 }));
  assert.equal(result.foul, true);
  assert.equal(result.currentPlayer, 2);
  assert.equal(result.ballInHand, true);
});

test('break with four object balls reaching rails is legal', () => {
  const result = resolveShot(shot({
    isBreak: true,
    firstContact: 1,
    breakRailBallCount: 4,
  }));
  assert.equal(result.foul, false);
  assert.equal(result.currentPlayer, 2);
});

test('open table cannot contact the eight ball first', () => {
  const result = resolveShot(shot({ firstContact: 8 }));
  assert.equal(result.foul, true);
  assert.equal(result.currentPlayer, 2);
});

test('assigned player must contact their group until it is cleared', () => {
  const result = resolveShot(shot({
    groups: playerOneSolids,
    firstContact: 10,
    ownRemainingBefore: 1,
  }));
  assert.equal(result.foul, true);
});

test('legal shot on the assigned group retains the turn', () => {
  const result = resolveShot(shot({
    groups: playerOneSolids,
    pocketed: [3],
    ownRemainingBefore: 2,
  }));
  assert.equal(result.foul, false);
  assert.equal(result.currentPlayer, 1);
  assert.equal(result.groups[1], 'lisas');
});

test('pocketing only the opponent group changes turn', () => {
  const result = resolveShot(shot({
    groups: playerOneSolids,
    pocketed: [10],
    ownRemainingBefore: 2,
  }));
  assert.equal(result.foul, false);
  assert.equal(result.currentPlayer, 2);
});

test('first legal pocket on an open table assigns groups', () => {
  const result = resolveShot(shot({ pocketed: [10, 2] }));
  assert.equal(result.groups[1], 'listradas');
  assert.equal(result.groups[2], 'lisas');
  assert.equal(result.currentPlayer, 1);
});

test('eight and last group ball on the same stroke is a loss', () => {
  const result = resolveShot(shot({
    groups: playerOneSolids,
    pocketed: [7, 8],
    firstContact: 7,
    ownRemainingBefore: 1,
  }));
  assert.equal(result.gameOver, true);
  assert.equal(result.winner, 2);
  assert.equal(result.foul, true);
});

test('eight is a win only when the group was already clear before the stroke', () => {
  const result = resolveShot(shot({
    groups: playerOneSolids,
    pocketed: [8],
    firstContact: 8,
    ownRemainingBefore: 0,
    railHit: true,
  }));
  assert.equal(result.gameOver, true);
  assert.equal(result.winner, 1);
  assert.equal(result.foul, false);
});

test('scratching while pocketing the eight loses even with a clear group', () => {
  const result = resolveShot(shot({
    groups: playerOneSolids,
    pocketed: [8],
    firstContact: 8,
    scratched: true,
    ownRemainingBefore: 0,
  }));
  assert.equal(result.winner, 2);
  assert.equal(result.foul, true);
});

test('eight on the break is spotted and does not end the game', () => {
  const result = resolveShot(shot({
    pocketed: [8],
    firstContact: 1,
    isBreak: true,
  }));
  assert.equal(result.respotEight, true);
  assert.equal(result.gameOver, false);
  assert.equal(result.currentPlayer, 1);
  assert.equal(result.foul, false);
});

test('scratch on the break with the eight spotted gives opponent ball in hand', () => {
  const result = resolveShot(shot({
    pocketed: [8],
    firstContact: 1,
    scratched: true,
    isBreak: true,
  }));
  assert.equal(result.respotEight, true);
  assert.equal(result.currentPlayer, 2);
  assert.equal(result.ballInHand, true);
});

test('regular shot without a pocket or a rail after contact is a foul', () => {
  const result = resolveShot(shot({ railHit: false }));
  assert.equal(result.foul, true);
  assert.equal(result.ballInHand, true);
});

test('regular shot contacting a rail without pocketing remains legal', () => {
  const result = resolveShot(shot({ railHit: true }));
  assert.equal(result.foul, false);
  assert.equal(result.currentPlayer, 2);
});
