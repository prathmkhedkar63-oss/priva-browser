import { describe, expect, it } from 'vitest';
import { getMobileBackAction, type MobileBackState } from '../src/mobile/mobileBackAction';

const idleState: MobileBackState = {
  fullscreen: false,
  tabSwitcherOpen: false,
  menuOpen: false,
  findOpen: false,
  popoverOpen: false,
  inputFocused: false,
  canGoBack: false,
  isNewTab: true,
  openTabCount: 1,
};

describe('mobile hardware Back action priority', () => {
  it('dismisses transient UI before navigating and closing tabs', () => {
    expect(getMobileBackAction({ ...idleState, tabSwitcherOpen: true, canGoBack: true })).toBe(
      'close-tab-switcher'
    );
    expect(getMobileBackAction({ ...idleState, menuOpen: true, findOpen: true })).toBe(
      'close-menu'
    );
    expect(getMobileBackAction({ ...idleState, findOpen: true, canGoBack: true })).toBe(
      'close-find'
    );
    expect(getMobileBackAction({ ...idleState, popoverOpen: true, canGoBack: true })).toBe(
      'close-popover'
    );
    expect(getMobileBackAction({ ...idleState, inputFocused: true, canGoBack: true })).toBe(
      'dismiss-input'
    );
  });

  it('navigates back, returns to new tab, closes a surplus tab, then minimizes', () => {
    expect(getMobileBackAction({ ...idleState, canGoBack: true })).toBe('navigate-back');
    expect(getMobileBackAction({ ...idleState, isNewTab: false })).toBe('go-to-new-tab');
    expect(getMobileBackAction({ ...idleState, openTabCount: 2 })).toBe('close-tab');
    expect(getMobileBackAction(idleState)).toBe('minimize');
  });

  it('exits fullscreen before all other actions', () => {
    expect(
      getMobileBackAction({ ...idleState, fullscreen: true, tabSwitcherOpen: true })
    ).toBe('exit-fullscreen');
  });
});
