// Browser shell: input, drawing and on-screen text. Rules live in game.js.
(function () {
  'use strict';

  const G = window.BrickGame;
  const $ = (id) => document.getElementById(id);
  const canvas = $('canvas');
  const context = canvas.getContext('2d');
  const stage = $('stage');
  const ROW_COLORS = ['#ff8a80', '#ffb74d', '#ffe066', '#8ee59b', '#82cfff'];
  const NUDGE = 24;

  let game = G.createGame();
  const held = new Map(); // input source -> direction
  let lastTime = null;
  let pending = 0;
  let scale = 1;

  function direction() {
    let left = 0;
    let right = 0;
    for (const value of held.values()) {
      if (value < 0) left = 1;
      else right = 1;
    }
    return right - left;
  }

  function releaseAll() {
    held.clear();
    $('left').classList.remove('held');
    $('right').classList.remove('held');
  }

  function serve() {
    G.serve(game);
    render();
  }

  function pause() {
    if (G.pause(game)) releaseAll();
    render();
  }

  function togglePause() {
    if (game.paused) {
      G.resume(game);
      render();
    } else {
      pause();
    }
  }

  function restart() {
    releaseAll();
    game = G.createGame();
    pending = 0;
    render();
  }

  function messageText() {
    const points = game.score === 1 ? '1 point' : game.score + ' points';
    if (game.phase === 'won') {
      return 'You cleared the board! You win with ' + points + '. Restart to play again.';
    }
    if (game.phase === 'lost') {
      return 'Out of lives. Game over with ' + points + '. Restart to play again.';
    }
    if (game.paused) return 'Paused. Tap Resume or press P to continue.';
    if (game.phase === 'ready') {
      const lives = game.lives === 1 ? '1 life left' : game.lives + ' lives left';
      const lead = game.lives < 3 ? 'Missed! ' + lives + '. ' : '';
      return lead + 'Press Space or tap Serve.';
    }
    return '';
  }

  // Writes only on change, so screen readers hear each message once.
  function setText(element, text) {
    if (element.textContent !== text) element.textContent = text;
  }

  function render() {
    setText($('score'), String(game.score));
    setText($('lives'), String(game.lives));
    setText($('pause'), game.paused ? 'Resume' : 'Pause');
    setText($('message'), messageText());
    $('pause').disabled = G.isOver(game);
    $('serve').disabled = game.paused || game.phase !== 'ready';
    draw();
  }

  function draw() {
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, G.WIDTH, G.HEIGHT);

    for (const brick of game.bricks) {
      if (!brick.alive) continue;
      context.fillStyle = ROW_COLORS[brick.row % ROW_COLORS.length];
      context.fillRect(brick.x, brick.y, brick.w, brick.h);
      if (brick.cracked) drawCrack(brick);
    }

    const paddle = game.paddle;
    context.fillStyle = '#ffffff';
    context.fillRect(paddle.x, paddle.y, paddle.w, paddle.h);

    if (game.phase !== 'lost') {
      context.beginPath();
      context.arc(game.ball.x, game.ball.y, game.ball.r, 0, Math.PI * 2);
      context.fill();
    }
  }

  // A dark zigzag: the shape marks the damage, so it does not depend on color.
  function drawCrack(brick) {
    const heights = [0.5, 0.15, 0.85, 0.15, 0.85, 0.5];
    context.beginPath();
    heights.forEach((height, i) => {
      const x = brick.x + (brick.w * i) / (heights.length - 1);
      context.lineTo(x, brick.y + brick.h * height);
    });
    context.strokeStyle = '#0b1020';
    context.lineWidth = 3;
    context.stroke();
  }

  // Fits the board into the space left by the header, controls and help.
  function resize() {
    const fit = Math.min((stage.clientWidth - 4) / G.WIDTH, (stage.clientHeight - 4) / G.HEIGHT);
    const cssScale = Math.max(fit, 0.1);
    const ratio = window.devicePixelRatio || 1;
    canvas.style.width = G.WIDTH * cssScale + 'px';
    canvas.style.height = G.HEIGHT * cssScale + 'px';
    canvas.width = Math.round(G.WIDTH * cssScale * ratio);
    canvas.height = Math.round(G.HEIGHT * cssScale * ratio);
    scale = canvas.width / G.WIDTH;
    draw();
  }

  function frame(time) {
    // Cap the gap so a stalled frame never makes the ball jump.
    const elapsed = lastTime === null ? 0 : Math.max(0, Math.min((time - lastTime) / 1000, 0.05));
    lastTime = time;
    if (game.paused || G.isOver(game)) {
      pending = 0;
    } else {
      pending += elapsed;
      while (pending >= G.STEP) {
        G.step(game, direction());
        pending -= G.STEP;
      }
    }
    render();
    window.requestAnimationFrame(frame);
  }

  const MOVE_KEYS = { ArrowLeft: -1, ArrowRight: 1, KeyA: -1, KeyD: 1 };
  const ACTION_KEYS = { Space: serve, Enter: serve, KeyP: togglePause, Escape: togglePause, KeyR: restart };

  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code in MOVE_KEYS) {
      event.preventDefault();
      if (!game.paused) held.set(event.code, MOVE_KEYS[event.code]);
      return;
    }
    // A focused button handles its own Space and Enter.
    if (event.target.tagName === 'BUTTON' && (event.code === 'Space' || event.code === 'Enter')) return;
    const action = ACTION_KEYS[event.code];
    if (!action) return;
    event.preventDefault();
    if (!event.repeat) action();
  });

  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', releaseAll);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
    lastTime = null;
  });

  function onButton(id, action) {
    $(id).addEventListener('click', (event) => {
      action();
      // After a pointer click, give Space back to the game.
      if (event.detail > 0) event.currentTarget.blur();
    });
  }

  onButton('serve', serve);
  onButton('pause', togglePause);
  onButton('restart', restart);

  for (const [id, value] of [['left', -1], ['right', 1]]) {
    const button = $(id);
    const release = () => {
      button.classList.remove('held');
      held.delete(id);
    };
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      if (game.paused) return;
      button.setPointerCapture(event.pointerId);
      button.classList.add('held');
      held.set(id, value);
    });
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
    button.addEventListener('contextmenu', (event) => event.preventDefault());
    // Keyboard and assistive-technology activation has no pointer to hold.
    button.addEventListener('click', (event) => {
      if (event.detail !== 0) return;
      G.movePaddleBy(game, value * NUDGE);
      render();
    });
  }

  function drag(event) {
    const box = canvas.getBoundingClientRect();
    G.movePaddleTo(game, ((event.clientX - box.left) / box.width) * G.WIDTH);
    render();
  }

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    drag(event);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (canvas.hasPointerCapture(event.pointerId)) drag(event);
  });

  new ResizeObserver(resize).observe(stage);
  resize();
  render();
  window.requestAnimationFrame(frame);
})();
