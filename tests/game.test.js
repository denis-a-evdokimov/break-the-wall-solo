const test = require('node:test');
const assert = require('node:assert');
const G = require('../site/game.js');

const alive = (game) => game.bricks.filter((b) => b.alive).length;

function run(game, seconds, direction = 0) {
  for (let i = 0; i < Math.round(seconds / G.STEP); i++) G.step(game, direction);
}

function place(game, x, y, vx, vy) {
  game.phase = 'playing';
  Object.assign(game.ball, { x, y, vx, vy });
}

function miss(game) {
  place(game, 10, G.HEIGHT - 10, 0, 260);
  game.paddle.x = 200;
  run(game, 0.2);
}

test('a new game has three lives, zero points and waits for a serve', () => {
  const game = G.createGame();
  const start = { ...game.ball };
  run(game, 1);
  assert.deepStrictEqual(
    [game.phase, game.lives, game.score, alive(game)],
    ['ready', 3, 0, 40],
  );
  assert.deepStrictEqual(game.ball, start);
});

test('the paddle steers inside the board and carries the waiting ball', () => {
  const game = G.createGame();
  run(game, 3, -1);
  assert.strictEqual(game.paddle.x, 0);
  assert.strictEqual(game.ball.x, game.paddle.w / 2);
  run(game, 3, 1);
  assert.strictEqual(game.paddle.x, G.WIDTH - game.paddle.w);
});

test('serve sends the ball upward once', () => {
  const game = G.createGame();
  assert.strictEqual(G.serve(game), true);
  assert.ok(game.ball.vy < 0);
  assert.strictEqual(G.serve(game), false);
});

test('the ball bounces off the sides and top', () => {
  const game = G.createGame();
  place(game, 8, 300, -200, -100);
  run(game, 0.1);
  assert.ok(game.ball.vx > 0);
  place(game, G.WIDTH - 8, 300, 200, -100);
  run(game, 0.1);
  assert.ok(game.ball.vx < 0);
  place(game, 100, 8, 0, -200);
  run(game, 0.1);
  assert.ok(game.ball.vy > 0);
});

test('the ball bounces off the paddle, aimed by where it hits', () => {
  for (const [offset, sign] of [[-25, -1], [25, 1]]) {
    const game = G.createGame();
    const center = game.paddle.x + game.paddle.w / 2;
    place(game, center + offset, game.paddle.y - 10, 0, 260);
    run(game, 0.05);
    assert.ok(game.ball.vy < 0);
    assert.strictEqual(Math.sign(game.ball.vx), sign);
  }
});

test('breaking a brick scores one point and turns the ball', () => {
  const game = G.createGame();
  const brick = game.bricks[35];
  place(game, brick.x + brick.w / 2, brick.y + brick.h + 8, 0, -260);
  run(game, 0.05);
  assert.strictEqual(game.score, 1);
  assert.strictEqual(alive(game), 39);
  assert.ok(game.ball.vy > 0);
});

test('a ball that hits the side of a brick turns sideways', () => {
  const game = G.createGame();
  game.bricks.forEach((b, i) => { b.alive = i === 33 || i === 0; });
  const brick = game.bricks[33];
  place(game, brick.x - 8, brick.y + brick.h / 2, 260, -10);
  run(game, 0.05);
  assert.strictEqual(game.score, 1);
  assert.ok(game.ball.vx < 0);
});

test('a miss keeps progress and waits for another serve', () => {
  const game = G.createGame();
  game.score = 5;
  game.bricks.slice(0, 5).forEach((b) => { b.alive = false; });
  miss(game);
  assert.deepStrictEqual(
    [game.phase, game.lives, game.score, alive(game)],
    ['ready', 2, 5, 35],
  );
});

test('the third miss ends the round', () => {
  const game = G.createGame();
  miss(game);
  miss(game);
  miss(game);
  assert.deepStrictEqual([game.phase, game.lives], ['lost', 0]);
  const paddle = game.paddle.x;
  run(game, 1, -1);
  assert.strictEqual(game.paddle.x, paddle);
  assert.strictEqual(G.serve(game), false);
  assert.strictEqual(G.pause(game), false);
});

function lastBrickGame() {
  const game = G.createGame();
  game.bricks.forEach((b, i) => { b.alive = i === 35; });
  game.score = 39;
  return game;
}

function hitFromBelow(game, brick) {
  place(game, brick.x + brick.w / 2, brick.y + brick.h + 8, 0, -260);
  run(game, 0.05);
}

test('the first hit on the last brick cracks it and bounces the ball without a point', () => {
  const game = lastBrickGame();
  const brick = game.bricks[35];
  hitFromBelow(game, brick);
  assert.deepStrictEqual(
    [game.phase, game.score, brick.alive, brick.cracked],
    ['playing', 39, true, true],
  );
  assert.ok(game.ball.vy > 0);
});

test('the second hit removes the last brick, scores, wins and stops the ball', () => {
  const game = lastBrickGame();
  const brick = game.bricks[35];
  hitFromBelow(game, brick);
  miss(game);
  assert.strictEqual(brick.cracked, true);
  hitFromBelow(game, brick);
  assert.deepStrictEqual([game.phase, game.score, brick.alive], ['won', 40, false]);
  const stopped = { ...game.ball };
  run(game, 1);
  assert.deepStrictEqual(game.ball, stopped);
});

test('a contact that lasts several steps is one hit', () => {
  const game = lastBrickGame();
  const brick = game.bricks[35];
  // Slow ball that already overlaps the brick, as after breaking its neighbour.
  place(game, brick.x + brick.w / 2, brick.y + brick.h + 3, 0, -20);
  run(game, 0.5);
  assert.deepStrictEqual([game.phase, game.score, brick.alive], ['playing', 39, true]);
});

test('an earlier brick still breaks on one hit and the last one is then fresh', () => {
  const game = G.createGame();
  game.bricks.forEach((b, i) => { b.alive = i === 35 || i === 32; });
  hitFromBelow(game, game.bricks[32]);
  assert.deepStrictEqual([game.bricks[32].alive, game.score], [false, 1]);
  assert.strictEqual(game.bricks[35].cracked, false);
});

test('pause freezes the round and resume continues from the same place', () => {
  const game = G.createGame();
  G.serve(game);
  run(game, 0.2);
  G.pause(game);
  const frozen = JSON.stringify([game.ball, game.paddle]);
  run(game, 1, 1);
  G.movePaddleTo(game, 0);
  assert.strictEqual(JSON.stringify([game.ball, game.paddle]), frozen);
  G.resume(game);
  run(game, 0.1);
  assert.notStrictEqual(JSON.stringify([game.ball, game.paddle]), frozen);
});

// Guards against tunnelling and stuck balls over long play.
test('a tracked ball can clear the whole board and never leaves it', () => {
  const game = G.createGame();
  G.serve(game);
  for (let i = 0; i < 600 / G.STEP && game.phase === 'playing'; i++) {
    const aim = 30 * Math.sin(i * G.STEP * 0.7);
    G.movePaddleTo(game, game.ball.x + aim);
    G.step(game, 0);
    assert.ok(game.ball.x >= 0 && game.ball.x <= G.WIDTH && game.ball.y >= 0);
  }
  assert.deepStrictEqual([game.phase, game.score, game.lives], ['won', 40, 3]);
});
