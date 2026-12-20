import { describe, expect, it } from 'vitest';
import { resolveOmniboxPosition } from '../src/mobile/mobileLayout';

describe('mobile omnibox positioning', () => {
  it('defaults to the bottom on phone widths and the top on tablet widths', () => {
    expect(resolveOmniboxPosition('auto', 390)).toBe('bottom');
    expect(resolveOmniboxPosition('auto', 1024)).toBe('top');
  });

  it('honors an explicit top or bottom preference at any width', () => {
    expect(resolveOmniboxPosition('top', 390)).toBe('top');
    expect(resolveOmniboxPosition('bottom', 1024)).toBe('bottom');
  });
});
