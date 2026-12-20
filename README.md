# Steamroller

A dice board game for 2 to 4 players on one screen, or against the computer. Roll the die, claim a cell with that number, and make a line of three of your own cells to score. Play it at [semperindoctrina.com/steamroller](https://www.semperindoctrina.com/steamroller/).

Plain TypeScript, HTML and CSS, built with Vite. No runtime libraries.

## Commands

| Command | What it does |
|---|---|
| `npm ci` | Install the build tools |
| `npm run dev` | Dev server at http://localhost:5173 |
| `npm run build` | Type check and build to `dist/` |
| `npm test` | Rules, computer player, wording and layout tests |
| `npm run test:browser` | Build, then play whole games in Chromium at desktop, tablet and phone sizes. `ONLY=phone,motion` runs just those; a folder as argument saves screenshots |

The browser test needs Playwright's Chromium once: `npx playwright-core install --with-deps chromium-headless-shell`. If an old npm fails with `edgesOut`, add packages with `npx npm@10 install`.

## Where things are

- `src/rules.ts`: the rules, with no drawing. `src/ai.ts`: the computer's move. `src/layout.ts`: board and cell sizes.
- `src/main.ts`: the flow of a turn. `src/view.ts`: drawing. `src/setup.ts`: the start screen. `src/words.ts`: every sentence the game shows.
- `docs/superpowers/specs/`: the design and why it is this way.
- `.planning/`: notes from the first version, kept for history.

## Publishing

`dist/` uses relative paths, so it runs from any folder. For the site, copy it to `public/games/steamroller/` in `semperindoctrina-www` and open a PR there.

The first version (Godot 4, with Windows and Linux builds and the old `deploy.sh`) is at tag `v0.9.10`.

Fonts: Open Sans and Fraunces, under the SIL Open Font License (`public/licenses/`).
