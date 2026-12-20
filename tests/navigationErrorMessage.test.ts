import { describe, expect, it } from 'vitest';
import { getNavigationErrorMessage } from '../src/mobile/navigationErrorMessage';

describe('mobile navigation error messages', () => {
  it('provides actionable DNS, connection, timeout, and fallback messages', () => {
    expect(getNavigationErrorMessage(-2)).toContain('domain name could not be found');
    expect(getNavigationErrorMessage(-6)).toContain('could not connect');
    expect(getNavigationErrorMessage(-8)).toContain('too long to respond');
    expect(getNavigationErrorMessage(-100)).toContain('Check your connection');
  });
});
