# break-the-wall-solo
A small brick breaker game for the browser.

**Play:** https://denis-a-evdokimov.github.io/break-the-wall-solo/

Break all 40 bricks with three lives. Each removed brick is one point. The last remaining brick takes two hits: the first cracks it, the second removes it. The page has no backend, accounts, storage or tracking.

| Action | Keyboard | Touch |
|---|---|---|
| Move the paddle | ← → or A D | Hold Left or Right, or drag on the board |
| Serve | Space or Enter | Serve |
| Pause or resume | P or Esc | Pause / Resume |
| Restart | R | Restart |

The game pauses when you switch tabs. It stays paused until you resume it.

## Code

Plain HTML, CSS and JavaScript in `site/`. There is no build step and no dependency.

```mermaid
flowchart LR
  input[Keyboard, touch, tab visibility] --> app[app.js: input, drawing, text]
  app -->|serve, pause, move, step| game[game.js: rules and physics]
  game -->|game state| app
  app --> page[index.html]
```

`game.js` has no DOM access. Its contract is `createGame`, `serve`, `pause`, `resume`, `movePaddleTo`, `movePaddleBy`, `step` (one 1/120 s step) and `isOver`. The game state lives only in memory.

## Test and deploy

Run `node --test`. To play locally, open `site/index.html`.

A push to `main` runs the tests and then deploys `site/` to GitHub Pages.
