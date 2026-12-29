// Game rules and physics. No DOM access, so it runs in the browser and in Node tests.
(function (root) {
  'use strict';

  const WIDTH = 360;
  const HEIGHT = 480;
  const STEP = 1 / 120;
  const LIVES = 3;
  const BALL_RADIUS = 6;
  const BALL_SPEED = 260;
  const PADDLE_WIDTH = 72;
  const PADDLE_HEIGHT = 12;
  const PADDLE_Y = 446;
  const PADDLE_SPEED = 360;
  const MAX_BOUNCE = Math.PI / 3;
  const ROWS = 5;
  const COLS = 8;
  const BRICK_GAP = 4;
  const BRICK_WIDTH = (WIDTH - BRICK_GAP * (COLS + 1)) / COLS;
  const BRICK_HEIGHT = 16;
  const BRICK_TOP = 40;

  function createBricks() {
    const bricks = [];
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        bricks.push({
          x: BRICK_GAP + col * (BRICK_WIDTH + BRICK_GAP),
          y: BRICK_TOP + row * (BRICK_HEIGHT + BRICK_GAP),
          w: BRICK_WIDTH,
          h: BRICK_HEIGHT,
          row: row,
          alive: true,
          cracked: false,
        });
      }
    }
    return bricks;
  }

  // phase: ready (waiting for serve), playing, won, lost. Pause is a separate flag.
  function createGame() {
    const game = {
      phase: 'ready',
      paused: false,
      score: 0,
      lives: LIVES,
      paddle: { x: (WIDTH - PADDLE_WIDTH) / 2, y: PADDLE_Y, w: PADDLE_WIDTH, h: PADDLE_HEIGHT },
      ball: { x: 0, y: 0, vx: 0, vy: 0, r: BALL_RADIUS },
      bricks: createBricks(),
      // True from the hit that cracks a brick until the ball leaves it.
      touching: false,
    };
    restBall(game);
    return game;
  }

  function restBall(game) {
    const ball = game.ball;
    ball.x = game.paddle.x + game.paddle.w / 2;
    ball.y = game.paddle.y - ball.r;
    ball.vx = 0;
    ball.vy = 0;
  }

  function isOver(game) {
    return game.phase === 'won' || game.phase === 'lost';
  }

  function launch(ball, angle) {
    ball.vx = BALL_SPEED * Math.sin(angle);
    ball.vy = -BALL_SPEED * Math.cos(angle);
  }

  function serve(game) {
    if (game.paused || game.phase !== 'ready') return false;
    game.phase = 'playing';
    // Serve toward the farther side wall.
    const leftHalf = game.paddle.x + game.paddle.w / 2 <= WIDTH / 2;
    launch(game.ball, leftHalf ? Math.PI / 7 : -Math.PI / 7);
    return true;
  }

  function pause(game) {
    if (isOver(game)) return false;
    game.paused = true;
    return true;
  }

  function resume(game) {
    game.paused = false;
  }

  function movePaddleTo(game, centerX) {
    if (game.paused || isOver(game)) return;
    const paddle = game.paddle;
    paddle.x = Math.max(0, Math.min(WIDTH - paddle.w, centerX - paddle.w / 2));
    if (game.phase === 'ready') restBall(game);
  }

  function movePaddleBy(game, dx) {
    movePaddleTo(game, game.paddle.x + game.paddle.w / 2 + dx);
  }

  function overlaps(ball, rect) {
    const dx = ball.x - Math.max(rect.x, Math.min(ball.x, rect.x + rect.w));
    const dy = ball.y - Math.max(rect.y, Math.min(ball.y, rect.y + rect.h));
    return dx * dx + dy * dy <= ball.r * ball.r;
  }

  function bounceWalls(ball) {
    if (ball.x - ball.r < 0) {
      ball.x = ball.r;
      ball.vx = Math.abs(ball.vx);
    } else if (ball.x + ball.r > WIDTH) {
      ball.x = WIDTH - ball.r;
      ball.vx = -Math.abs(ball.vx);
    }
    if (ball.y - ball.r < 0) {
      ball.y = ball.r;
      ball.vy = Math.abs(ball.vy);
    }
  }

  function bouncePaddle(ball, paddle, previousY) {
    // Only a ball that arrives from above bounces; below the top edge it is a miss.
    if (ball.vy <= 0 || previousY > paddle.y || !overlaps(ball, paddle)) return;
    const half = paddle.w / 2;
    const offset = Math.max(-1, Math.min(1, (ball.x - paddle.x - half) / half));
    ball.y = paddle.y - ball.r;
    launch(ball, offset * MAX_BOUNCE);
  }

  function hitBrick(game, previousX, previousY) {
    const ball = game.ball;
    const brick = game.bricks.find((b) => b.alive && overlaps(ball, b));
    if (!brick) {
      game.touching = false;
      return;
    }
    // One contact is one hit, even when it lasts for several steps.
    if (game.touching) return;

    // The last remaining brick cracks on the first hit and breaks on the second.
    if (!brick.cracked && game.bricks.filter((b) => b.alive).length === 1) {
      brick.cracked = true;
      game.touching = true;
    } else {
      brick.alive = false;
      game.score += 1;
    }

    // Point the velocity away from the face the ball came through.
    let sideHit = false;
    if (previousX < brick.x) {
      ball.vx = -Math.abs(ball.vx);
      sideHit = true;
    } else if (previousX > brick.x + brick.w) {
      ball.vx = Math.abs(ball.vx);
      sideHit = true;
    }
    if (previousY < brick.y) {
      ball.vy = -Math.abs(ball.vy);
    } else if (previousY > brick.y + brick.h) {
      ball.vy = Math.abs(ball.vy);
    } else if (!sideHit) {
      ball.vy = -ball.vy;
    }

    if (game.bricks.every((b) => !b.alive)) game.phase = 'won';
  }

  // Advances one fixed time step. direction is -1 (left), 0 or 1 (right).
  function step(game, direction) {
    if (game.paused || isOver(game)) return;
    if (direction) movePaddleBy(game, direction * PADDLE_SPEED * STEP);
    if (game.phase !== 'playing') return;

    const ball = game.ball;
    const previousX = ball.x;
    const previousY = ball.y;
    ball.x += ball.vx * STEP;
    ball.y += ball.vy * STEP;

    bounceWalls(ball);
    hitBrick(game, previousX, previousY);
    if (game.phase !== 'playing') return;
    bouncePaddle(ball, game.paddle, previousY);

    if (ball.y - ball.r > HEIGHT) {
      game.lives -= 1;
      if (game.lives > 0) {
        game.phase = 'ready';
        restBall(game);
      } else {
        game.phase = 'lost';
      }
    }
  }

  const api = {
    WIDTH,
    HEIGHT,
    STEP,
    createGame,
    serve,
    pause,
    resume,
    movePaddleTo,
    movePaddleBy,
    step,
    isOver,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BrickGame = api;
})(this);
