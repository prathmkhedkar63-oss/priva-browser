export const IPC_CHANNELS = {
  // Window controls
  WINDOW_MINIMIZE: 'priva:window:minimize',
  WINDOW_MAXIMIZE: 'priva:window:maximize',
  WINDOW_CLOSE: 'priva:window:close',
  WINDOW_IS_MAXIMIZED: 'priva:window:isMaximized',
  WINDOW_TOGGLE_FULLSCREEN: 'priva:window:toggleFullscreen',

  // Layout bounds for WebContentsView
  VIEW_SET_BOUNDS: 'priva:view:setBounds',
  VIEW_SET_VISIBLE: 'priva:view:setVisible',
  VIEW_SET_SPLIT: 'priva:view:setSplit',
  TAB_EXEC_MEDIA: 'priva:tab:execMedia',

  // Tab management
  TAB_LIST: 'priva:tab:list',
  TAB_CREATE: 'priva:tab:create',
  TAB_CLOSE: 'priva:tab:close',
  TAB_SWITCH: 'priva:tab:switch',
  TAB_REORDER: 'priva:tab:reorder',
  TAB_DUPLICATE: 'priva:tab:duplicate',
  TAB_PIN: 'priva:tab:pin',
  TAB_MUTE: 'priva:tab:mute',
  TAB_RESTORE_CLOSED: 'priva:tab:restoreClosed',
  TAB_NAVIGATE: 'priva:tab:navigate',
  TAB_BACK: 'priva:tab:back',
  TAB_FORWARD: 'priva:tab:forward',
  TAB_RELOAD: 'priva:tab:reload',
  TAB_STOP: 'priva:tab:stop',
  TAB_HOME: 'priva:tab:home',
  TAB_DEVTOOLS: 'priva:tab:devtools',
  TAB_STATE_CHANGED: 'priva:tab:stateChanged',
  TAB_FIND: 'priva:tab:find',
  TAB_STOP_FIND: 'priva:tab:stopFind',
  TAB_FIND_RESULT: 'priva:tab:findResult',
  TAB_SET_ZOOM: 'priva:tab:setZoom',
  TAB_PRINT: 'priva:tab:print',
  TAB_SAVE_PDF: 'priva:tab:savePdf',
  TAB_SET_GROUP: 'priva:tab:setGroup',
  TAB_READER_EXTRACT: 'priva:tab:readerExtract',
  TAB_SET_DESKTOP_MODE: 'priva:tab:setDesktopMode',
  TAB_SET_BACKGROUND_PLAY: 'priva:tab:setBackgroundPlay',

  // Search suggestions
  SEARCH_SUGGESTIONS: 'priva:search:suggestions',

  // Bookmarks
  BOOKMARK_LIST: 'priva:bookmark:list',
  BOOKMARK_ADD: 'priva:bookmark:add',
  BOOKMARK_UPDATE: 'priva:bookmark:update',
  BOOKMARK_DELETE: 'priva:bookmark:delete',
  BOOKMARK_IMPORT: 'priva:bookmark:import',
  BOOKMARK_EXPORT: 'priva:bookmark:export',

  // History
  HISTORY_LIST: 'priva:history:list',
  HISTORY_SEARCH: 'priva:history:search',
  HISTORY_DELETE: 'priva:history:delete',
  HISTORY_CLEAR_RANGE: 'priva:history:clearRange',
  HISTORY_IMPORT: 'priva:history:import',
  HISTORY_EXPORT: 'priva:history:export',

  // Downloads
  DOWNLOAD_LIST: 'priva:download:list',
  DOWNLOAD_PAUSE: 'priva:download:pause',
  DOWNLOAD_RESUME: 'priva:download:resume',
  DOWNLOAD_CANCEL: 'priva:download:cancel',
  DOWNLOAD_OPEN_FILE: 'priva:download:openFile',
  DOWNLOAD_SHOW_IN_FOLDER: 'priva:download:showInFolder',
  DOWNLOAD_CLEAR_HISTORY: 'priva:download:clearHistory',
  DOWNLOAD_UPDATED: 'priva:download:updated',

  // Settings & Shortcuts
  SETTINGS_GET: 'priva:settings:get',
  SETTINGS_UPDATE: 'priva:settings:update',
  SETTINGS_UPDATED: 'priva:settings:updated',
  SETTINGS_RESET: 'priva:settings:reset',
  SETTINGS_EXPORT: 'priva:settings:export',
  SETTINGS_IMPORT: 'priva:settings:import',
  SETTINGS_SELECT_DOWNLOAD_DIR: 'priva:settings:selectDownloadDir',
  SHORTCUTS_GET: 'priva:shortcuts:get',
  SHORTCUTS_SAVE: 'priva:shortcuts:save',

  // Privacy & Security
  PRIVACY_GET_STATS: 'priva:privacy:getStats',
  PRIVACY_STATS_UPDATED: 'priva:privacy:statsUpdated',
  PRIVACY_GET_SITE_SETTINGS: 'priva:privacy:getSiteSettings',
  PRIVACY_SET_SITE_SETTINGS: 'priva:privacy:setSiteSettings',
  PRIVACY_GET_FILTER_LISTS: 'priva:privacy:getFilterLists',
  PRIVACY_TOGGLE_FILTER_LIST: 'priva:privacy:toggleFilterList',
  PRIVACY_ADD_CUSTOM_FILTER: 'priva:privacy:addCustomFilter',
  PRIVACY_UPDATE_FILTER_LISTS: 'priva:privacy:updateFilterLists',
  PRIVACY_GET_ALLOWLIST: 'priva:privacy:getAllowlist',
  PRIVACY_TOGGLE_ALLOWLIST: 'priva:privacy:toggleAllowlist',
  PRIVACY_CLEAR_BROWSING_DATA: 'priva:privacy:clearBrowsingData',
  PRIVACY_LIST_COOKIES: 'priva:privacy:listCookies',
  PRIVACY_REMOVE_COOKIE: 'priva:privacy:removeCookie',
  PRIVACY_CLEAR_SITE_COOKIES: 'priva:privacy:clearSiteCookies',

  // Permissions
  PERMISSION_LIST: 'priva:permission:list',
  PERMISSION_SET: 'priva:permission:set',
  PERMISSION_DELETE: 'priva:permission:delete',
  PERMISSION_PROMPT: 'priva:permission:prompt',
  PERMISSION_RESPONSE: 'priva:permission:response',

  // Media / Video Player
  MEDIA_OPEN_IN_PLAYER: 'priva:media:openInPlayer',
  MEDIA_PICK_LOCAL_FILE: 'priva:media:pickLocalFile',
  MEDIA_PICK_SUBTITLE_FILE: 'priva:media:pickSubtitleFile',

  // Performance & Notifications
  PERFORMANCE_GET_METRICS: 'priva:performance:getMetrics',
  APP_NOTIFICATION: 'priva:app:notification',
} as const;

export const ALLOWED_IPC_CHANNELS = new Set<string>(Object.values(IPC_CHANNELS));

export function isValidHttpOrInternalUrl(url: unknown): url is string {
  if (typeof url !== 'string' || url.length === 0 || url.length > 4096) return false;
  return (
    url.startsWith('https://') ||
    url.startsWith('http://') ||
    url.startsWith('priva://') ||
    url.startsWith('file://')
  );
}
