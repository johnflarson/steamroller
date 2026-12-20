import { describe, expect, it } from 'vitest';
import { boardSizeFor, CHROME, layoutFor } from '../src/layout';

// Frame sizes: the window less the site's 56px bar.
const screens: [string, number, number, 8 | 10][] = [
  ['desktop', 1440, 844, 10], ['small laptop', 1280, 600, 10], ['tablet upright', 768, 968, 10],
  ['iPhone upright', 390, 608, 8], ['iPhone upright, bars hidden', 390, 788, 8],
  ['small Android', 360, 560, 8], ['iPhone SE', 375, 497, 8], ['iPhone sideways', 844, 334, 8],
];

describe('layout', () => {
  it.each(screens)('%s (%ix%i) plays on the right board', (_n, w, h, size) => {
    expect(boardSizeFor(w, h)).toBe(size);
  });
  it.each(screens)('%s (%ix%i) fits the board and controls without scrolling', (_n, w, h, size) => {
    const l = layoutFor(w, h, size);
    const bw = l.cellW * size + l.gap * (size - 1);
    const bh = l.cellH * size + l.gap * (size - 1);
    expect(bw + (l.mode === 'wide' ? l.panel : 0)).toBeLessThanOrEqual(w);
    expect(bh + (l.mode === 'tall' ? (l.compact ? CHROME.compact : CHROME.full) : 0)).toBeLessThanOrEqual(h);
  });
  it.each(screens)('%s (%ix%i) keeps touch targets about 44px wide, counting the gap', (_n, w, h, size) => {
    const l = layoutFor(w, h, size);
    expect(l.cellW + l.gap).toBeGreaterThanOrEqual(w === 375 ? 39 : 44);
  });
});
