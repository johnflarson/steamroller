// Sizes the board for the space the game really has (it usually runs in a frame).

export interface Layout {
  /** wide: controls beside the board. tall: controls above and below it. */
  mode: 'wide' | 'tall';
  /** Short screens: scores in one row and a smaller Roll button. */
  compact: boolean;
  cellW: number;
  cellH: number;
  gap: number;
  panel: number;
}

export const TOUCH = 44;
const MAX_CELL = 64;
/** Height of everything but the board in the tall layout. style.css must fit inside these. */
export const CHROME = { full: 224, compact: 176 };
const SIDE = 4;

export function layoutFor(w: number, h: number, size: number): Layout {
  const fit = (space: number, gap: number) => Math.floor((space - gap * (size - 1)) / size);
  if (w >= 560 && w > h * 1.15) {
    const short = h < 520;
    const gap = short ? 3 : 4;
    const panel = short ? Math.min(320, Math.floor(w * 0.4)) : Math.min(400, Math.floor(w * 0.36));
    const acrossFit = fit(w - panel - (short ? 48 : 112), gap);
    const cellH = Math.min(MAX_CELL, acrossFit, Math.max(28, fit(h - (short ? 16 : 48), gap)));
    const cellW = Math.min(acrossFit, Math.max(cellH, TOUCH));
    return { mode: 'wide', compact: short, cellW, cellH, gap, panel };
  }
  const gap = 3;
  const across = Math.min(MAX_CELL, fit(w - SIDE * 2, gap));
  const room = (chrome: number) => fit(h - chrome, gap);
  const compact = room(CHROME.full) < across;
  // Below 36px the page scrolls instead of shrinking the cells further.
  const cell = compact ? Math.min(across, Math.max(36, room(CHROME.compact))) : across;
  return { mode: 'tall', compact, cellW: cell, cellH: cell, gap, panel: w };
}

/** 10x10 where every cell can be a full touch target, otherwise 8x8. */
export function boardSizeFor(w: number, h: number): 8 | 10 {
  const l = layoutFor(w, h, 10);
  return Math.min(l.cellW, l.cellH) >= TOUCH ? 10 : 8;
}
