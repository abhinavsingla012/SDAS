import { describe, expect, it } from 'vitest';
import { plotPoints } from './sparkline.js';

describe('plotPoints', () => {
  it('spreads values across the width and pads the domain around the data', () => {
    const { points } = plotPoints([10, 22], { width: 108, height: 32, padX: 4, padY: 4 });
    expect(points).toEqual([
      [4, 22],
      [104, 10],
    ]);
  });

  it('uses a fixed domain when given one', () => {
    const { points, y } = plotPoints([0, 100], { width: 10, height: 100, padX: 0, padY: 0, domain: [0, 100] });
    expect(points).toEqual([
      [0, 100],
      [10, 0],
    ]);
    expect(y(65)).toBe(35);
  });
});
