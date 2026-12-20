# Steamroller web rebuild: design

John's request (2026-12-19): rebuild Steamroller as "a usable functional clean visual design", a game "where you roll dice and find the numbers on the board and if you match 3 you get a point", in the luminaldata look.

## What John decided

| Question | Answer |
|---|---|
| What "match 3" means | 3 or more of your own cells in a straight line, any numbers (the v1.0 rule) |
| Dice | One die, one cell a turn |
| Players | 2 to 4 seats on one screen; any seat is a person or the computer |
| Devices | Phone and desktop equally |
| Board | 8x8 on phones, 10x10 on desktop |
| Winning score | 2 players: 5. 3 or 4 players: 4 on 10x10, 3 on 8x8. Board full: highest score wins, ties shared |
| Technology | Fresh web build, not Godot |
| Look | Mockup 1, "Paved road", with a solid amber Roll button |
| Old `master` branch | Reuse its ideas, leave it alone until this is live, then John deletes it |

What bothered him in v1.0: it looks unfinished, rolling and scoring feel flat, a turn is hard to follow.

Mockups: https://claude.ai/artifact/75rjyfWAu3ED44FRQXnmQ4 (private to John).

## Goals

- Always obvious: whose turn it is, what was rolled, which cells can be claimed, why a point was scored.
- Opens almost at once. v1.0 downloads about 11.5 MB (compressed) first.
- WCAG AA contrast, 44px targets, full keyboard play, screen-reader announcements, reduced motion respected, players told apart by shape as well as color.

Not goals: online play, sound, saved games, difficulty levels, desktop downloads.

## Approaches considered

1. **Plain web build (picked):** TypeScript and the DOM, built with Vite. Small, accessible, sharp text. Loses the Windows and Linux downloads.
2. Fresh start in Godot: keeps the downloads and the 11.5 MB load; accessibility is much harder.
3. Restyle the Godot code: least rewriting, same limits, and the phone layout needs rebuilding anyway.

## Rules, exactly

- The board is a shuffled, even spread of 1 to 6.
- Roll one die, then claim an unclaimed cell with that number. If none is left, the die rolls again and the game says so ("No 3s left, rolled again"). v1.1's plan to reroll silently is dropped: hiding it makes the turn harder to follow.
- Claiming a cell that makes a line of 3 or more of your unused cells (across, down or diagonal) scores 1 point. One point a turn at most. If it makes several lines, the longest one counts.
- The cells in a scored line are used up: rolled flat into one bar, and they can't count again.

## My calls (not John's, easy to change)

- **Board size is measured, not guessed from the device.** 10x10 if its cells fit at 44px beside the controls, otherwise 8x8. It's fixed when the game starts; resizing or turning the phone only rescales it.
- **Phone held sideways:** cells stay 44px wide and get shorter (about 31 to 37px).
- **Very short phones:** scores collapse into one row so the board and the Roll button stay on screen.
- **Pace:** a turn passes by itself after a claim. After a person scores, a "Next" button waits, so the point can be enjoyed. Computer turns play by themselves with short pauses; the last claimed cell is ringed and a line of text says what it did.
- **Winning** keeps the board in view: the headline names the winner and the drum becomes "Play again".
- **Player colors** are new named tokens, because the palette has too few hues: rose `#EE6F8E` circle, sky `#8CCBFF` square, moss `#8FBF4D` triangle, violet `#A48BE8` diamond. All pass 4.5:1 for dark text on the fill and 3:1 against the surfaces. Amber is never a player.
- **Computer player:** one level. It finishes its own line, else blocks, else builds.

## Structure

- `src/rules.ts`: pure game rules, no DOM. `src/ai.ts`: the computer's choice. `src/layout.ts`: board and cell sizes from the space available.
- `src/view.ts` draws, `src/main.ts` runs the turn flow, `src/style.css` holds the tokens.
- Fonts (Open Sans, Fraunces; both OFL) are bundled, so the build depends on nothing around it. Relative paths, so it works from any folder.
- Tests: Vitest for rules, computer, balance and layout; a Playwright script plays the finished build at desktop and phone sizes.

## Handover

- The Godot project and `deploy.sh` leave this branch. They stay in history at tag `v0.9.10`.
- semperindoctrina-www: replace `public/games/steamroller/`, rewrite `src/content/projects/steamroller.md` (it says Godot and 10x10), run its tests, open a PR.
- luminaldata.com's `/games/steamroller` and itch.io keep the old build until John decides.
