// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { computeButtonPosition } from '../../src/content/selection';

describe('computeButtonPosition', () => {
  const viewport = { width: 1000, height: 800 };

  it('positions button below and near the right edge of selection', () => {
    const pos = computeButtonPosition(
      { left: 200, top: 100, right: 400, bottom: 120, width: 200, height: 20 },
      viewport,
    );
    expect(pos).toEqual({ left: 354, top: 128 });
  });

  it('clamps button inside viewport when selection is near right or bottom edges', () => {
    const pos = computeButtonPosition(
      { left: 900, top: 760, right: 995, bottom: 790, width: 95, height: 30 },
      viewport,
    );
    // Right edge clamped: 1000 - 92 - 8 = 900
    expect(pos.left).toBe(900);
    // Flips above selection: 760 - 34 - 8 = 718
    expect(pos.top).toBe(718);
  });

  it('clamps to minimum margin when selection is near top-left', () => {
    const pos = computeButtonPosition(
      { left: 0, top: 2, right: 10, bottom: 16, width: 10, height: 14 },
      viewport,
    );
    expect(pos.left).toBe(8);
    expect(pos.top).toBe(24);
  });
});
