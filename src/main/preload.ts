import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_event: IpcRendererEvent, payload: T) => cb(payload);
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

// Self-contained minimal IPC bridge compatible with sandbox: true
const privaApi = {
  window: {
    minimize: () => ipcRenderer.invoke('priva:window:minimize'),
    maximize: () => ipcRenderer.invoke('priva:window:maximize'),
    close: () => ipcRenderer.invoke('priva:window:close'),
    isMaximized: () => ipcRenderer.invoke('priva:window:isMaximized'),
    toggleFullscreen: () => ipcRenderer.invoke('priva:window:toggleFullscreen'),
  },
  view: {
    setBounds: (bounds: { x: number; y: number; width: number; height: number }) =>
      ipcRenderer.invoke('priva:view:setBounds', bounds),
    setVisible: (visible: boolean) => ipcRenderer.invoke('priva:view:setVisible', visible),
    setSplit: (tabId: string | null) => ipcRenderer.invoke('priva:view:setSplit', tabId),
  },
  tabs: {
    list: () => ipcRenderer.invoke('priva:tab:list'),
    create: (opts?: { url?: string; isPrivate?: boolean; active?: boolean }) =>
      ipcRenderer.invoke('priva:tab:create', opts),
    close: (tabId: string) => ipcRenderer.invoke('priva:tab:close', tabId),
    switch: (tabId: string) => ipcRenderer.invoke('priva:tab:switch', tabId),
    reorder: (fromIndex: number, toIndex: number) =>
      ipcRenderer.invoke('priva:tab:reorder', fromIndex, toIndex),
    duplicate: (tabId: string) => ipcRenderer.invoke('priva:tab:duplicate', tabId),
    pin: (tabId: string) => ipcRenderer.invoke('priva:tab:pin', tabId),
    mute: (tabId: string) => ipcRenderer.invoke('priva:tab:mute', tabId),
    restoreClosed: () => ipcRenderer.invoke('priva:tab:restoreClosed'),
    navigate: (tabId: string, input: string) =>
      ipcRenderer.invoke('priva:tab:navigate', tabId, input),
    back: (tabId: string) => ipcRenderer.invoke('priva:tab:back', tabId),
    forward: (tabId: string) => ipcRenderer.invoke('priva:tab:forward', tabId),
    reload: (tabId: string) => ipcRenderer.invoke('priva:tab:reload', tabId),
    stop: (tabId: string) => ipcRenderer.invoke('priva:tab:stop', tabId),
    home: (tabId: string) => ipcRenderer.invoke('priva:tab:home', tabId),
    execMedia: (
      tabId: string,
      cmd: {
        action:
          | 'toggle-pure-audio'
          | 'set-speed'
          | 'set-eq'
          | 'set-gain'
          | 'next-track'
          | 'prev-track'
          | 'toggle-play'
          | 'pause';
        value?: string | number | boolean;
      }
    ) => ipcRenderer.invoke('priva:tab:execMedia', tabId, cmd),
    openDevTools: (tabId: string) => ipcRenderer.invoke('priva:tab:devtools', tabId),
    findInPage: (tabId: string, query: string, opts?: { forward?: boolean; findNext?: boolean }) =>
      ipcRenderer.invoke('priva:tab:find', tabId, query, opts),
    stopFindInPage: (tabId: string) => ipcRenderer.invoke('priva:tab:stopFind', tabId),
    onFindResult: (cb: (result: unknown) => void) => subscribe('priva:tab:findResult', cb),
    setZoom: (tabId: string, zoomFactor: number) =>
      ipcRenderer.invoke('priva:tab:setZoom', tabId, zoomFactor),
    printPage: (tabId: string) => ipcRenderer.invoke('priva:tab:print', tabId),
    saveAsPdf: (tabId: string) => ipcRenderer.invoke('priva:tab:savePdf', tabId),
    setGroup: (tabId: string, group?: { id: string; name: string; color: string } | null) =>
      ipcRenderer.invoke('priva:tab:setGroup', tabId, group),
    extractReader: (tabId: string) => ipcRenderer.invoke('priva:tab:readerExtract', tabId),
    setDesktopMode: (tabId: string, enabled: boolean) =>
      ipcRenderer.invoke('priva:tab:setDesktopMode', tabId, enabled),
    setBackgroundPlay: (tabId: string, enabled: boolean) =>
      ipcRenderer.invoke('priva:tab:setBackgroundPlay', tabId, enabled),
    onStateChanged: (cb: (tabs: unknown) => void) => subscribe('priva:tab:stateChanged', cb),
  },
  search: {
    getSuggestions: (query: string) => ipcRenderer.invoke('priva:search:suggestions', query),
  },
  bookmarks: {
    list: () => ipcRenderer.invoke('priva:bookmark:list'),
    add: (item: { title: string; url: string; folder?: string; favicon?: string }) =>
      ipcRenderer.invoke('priva:bookmark:add', item),
    update: (id: string, patch: { title?: string; url?: string; folder?: string }) =>
      ipcRenderer.invoke('priva:bookmark:update', id, patch),
    delete: (id: string) => ipcRenderer.invoke('priva:bookmark:delete', id),
    importHtml: () => ipcRenderer.invoke('priva:bookmark:import'),
    exportHtml: () => ipcRenderer.invoke('priva:bookmark:export'),
  },
  history: {
    list: (limit?: number) => ipcRenderer.invoke('priva:history:list', limit),
    search: (query: string) => ipcRenderer.invoke('priva:history:search', query),
    delete: (id: string) => ipcRenderer.invoke('priva:history:delete', id),
    clearRange: (range: 'hour' | 'day' | 'week' | 'all') =>
      ipcRenderer.invoke('priva:history:clearRange', range),
    importJson: () => ipcRenderer.invoke('priva:history:import'),
    exportJson: () => ipcRenderer.invoke('priva:history:export'),
  },
  downloads: {
    list: () => ipcRenderer.invoke('priva:download:list'),
    pause: (id: string) => ipcRenderer.invoke('priva:download:pause', id),
    resume: (id: string) => ipcRenderer.invoke('priva:download:resume', id),
    cancel: (id: string) => ipcRenderer.invoke('priva:download:cancel', id),
    openFile: (id: string) => ipcRenderer.invoke('priva:download:openFile', id),
    showInFolder: (id: string) => ipcRenderer.invoke('priva:download:showInFolder', id),
    clearHistory: () => ipcRenderer.invoke('priva:download:clearHistory'),
    onUpdated: (cb: (downloads: unknown) => void) => subscribe('priva:download:updated', cb),
  },
  settings: {
    get: () => ipcRenderer.invoke('priva:settings:get'),
    update: (patch: unknown) => ipcRenderer.invoke('priva:settings:update', patch),
    reset: () => ipcRenderer.invoke('priva:settings:reset'),
    exportJson: () => ipcRenderer.invoke('priva:settings:export'),
    importJson: () => ipcRenderer.invoke('priva:settings:import'),
    selectDownloadDir: () => ipcRenderer.invoke('priva:settings:selectDownloadDir'),
    onUpdated: (cb: (settings: unknown) => void) => subscribe('priva:settings:updated', cb),
  },
  shortcuts: {
    get: () => ipcRenderer.invoke('priva:shortcuts:get'),
    save: (items: unknown) => ipcRenderer.invoke('priva:shortcuts:save', items),
  },
  privacy: {
    getStats: () => ipcRenderer.invoke('priva:privacy:getStats'),
    onStatsUpdated: (cb: (stats: unknown) => void) => subscribe('priva:privacy:statsUpdated', cb),
    getSiteSettings: (origin: string) => ipcRenderer.invoke('priva:privacy:getSiteSettings', origin),
    setSiteSettings: (settings: unknown) =>
      ipcRenderer.invoke('priva:privacy:setSiteSettings', settings),
    getFilterLists: () => ipcRenderer.invoke('priva:privacy:getFilterLists'),
    toggleFilterList: (id: string, enabled: boolean) =>
      ipcRenderer.invoke('priva:privacy:toggleFilterList', id, enabled),
    addCustomFilter: (name: string, url: string) =>
      ipcRenderer.invoke('priva:privacy:addCustomFilter', name, url),
    updateFilterLists: () => ipcRenderer.invoke('priva:privacy:updateFilterLists'),
    getAllowlist: () => ipcRenderer.invoke('priva:privacy:getAllowlist'),
    toggleAllowlist: (origin: string) => ipcRenderer.invoke('priva:privacy:toggleAllowlist', origin),
    clearBrowsingData: (opts: unknown) =>
      ipcRenderer.invoke('priva:privacy:clearBrowsingData', opts),
    listCookies: (filterDomain?: string) =>
      ipcRenderer.invoke('priva:privacy:listCookies', filterDomain),
    removeCookie: (url: string, name: string) =>
      ipcRenderer.invoke('priva:privacy:removeCookie', url, name),
    clearSiteCookies: (domain: string) =>
      ipcRenderer.invoke('priva:privacy:clearSiteCookies', domain),
  },
  permissions: {
    list: () => ipcRenderer.invoke('priva:permission:list'),
    set: (origin: string, permission: string, decision: string) =>
      ipcRenderer.invoke('priva:permission:set', origin, permission, decision),
    delete: (id: string) => ipcRenderer.invoke('priva:permission:delete', id),
    onPrompt: (cb: (req: unknown) => void) => subscribe('priva:permission:prompt', cb),
    respond: (id: string, decision: string) =>
      ipcRenderer.invoke('priva:permission:response', id, decision),
  },
  media: {
    onOpenInPlayer: (cb: (payload: unknown) => void) => subscribe('priva:media:openInPlayer', cb),
    pickLocalFile: () => ipcRenderer.invoke('priva:media:pickLocalFile'),
    pickSubtitleFile: () => ipcRenderer.invoke('priva:media:pickSubtitleFile'),
  },
  performance: {
    getMetrics: () => ipcRenderer.invoke('priva:performance:getMetrics'),
  },
  notifications: {
    onNotification: (cb: (n: unknown) => void) => subscribe('priva:app:notification', cb),
  },
};

contextBridge.exposeInMainWorld('priva', privaApi);
