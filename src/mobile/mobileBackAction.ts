export type MobileBackAction =
  | 'exit-fullscreen'
  | 'close-tab-switcher'
  | 'close-menu'
  | 'close-find'
  | 'close-popover'
  | 'dismiss-input'
  | 'navigate-back'
  | 'go-to-new-tab'
  | 'close-tab'
  | 'minimize';

export interface MobileBackState {
  fullscreen: boolean;
  tabSwitcherOpen: boolean;
  menuOpen: boolean;
  findOpen: boolean;
  popoverOpen: boolean;
  inputFocused: boolean;
  canGoBack: boolean;
  isNewTab: boolean;
  openTabCount: number;
}

export function getMobileBackAction(state: MobileBackState): MobileBackAction {
  if (state.fullscreen) return 'exit-fullscreen';
  if (state.tabSwitcherOpen) return 'close-tab-switcher';
  if (state.menuOpen) return 'close-menu';
  if (state.findOpen) return 'close-find';
  if (state.popoverOpen) return 'close-popover';
  if (state.inputFocused) return 'dismiss-input';
  if (state.canGoBack) return 'navigate-back';
  if (!state.isNewTab) return 'go-to-new-tab';
  if (state.openTabCount > 1) return 'close-tab';
  return 'minimize';
}
