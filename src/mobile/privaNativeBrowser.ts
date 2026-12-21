import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface PrivaNativeBrowserPlugin {
  setBackAction(options: { action: string }): Promise<void>;
  setSystemBarTheme(options: { dark: boolean }): Promise<void>;
  syncPrivacyConfig(options: {
    shieldsEnabled: boolean;
    blockAds: boolean;
    blockTrackers: boolean;
    blockThirdPartyCookies: boolean;
    preferHttps: boolean;
    blockedAdDomains: string[];
    blockedTrackerDomains: string[];
    blockedPathTokens?: string[];
    allowlist: string[];
    pageScript: string;
    wipeOnExit: boolean;
  }): Promise<void>;
  setBounds(bounds: { x: number; y: number; width: number; height: number }): Promise<void>;
  setVisible(options: { visible: boolean }): Promise<void>;
  loadUrl(options: { tabId: string; url: string; isPrivate: boolean }): Promise<void>;
  switchTab(options: { tabId: string }): Promise<void>;
  goBack(options: { tabId: string }): Promise<{ handled: boolean }>;
  goForward(options: { tabId: string }): Promise<{ handled: boolean }>;
  reload(options: { tabId: string }): Promise<void>;
  stopLoading(options: { tabId: string }): Promise<void>;
  closeTab(options: { tabId: string }): Promise<void>;
  setDesktopMode(options: { tabId: string; enabled: boolean }): Promise<void>;
  findInPage(options: {
    tabId: string;
    query: string;
    forward?: boolean;
    findNext?: boolean;
  }): Promise<void>;
  stopFindInPage(options: { tabId: string }): Promise<void>;
  exitApp(): Promise<void>;
  shareUrl(options: { url: string; title?: string }): Promise<void>;
  startDownload(options: {
    url: string;
    filename: string;
    directory?: 'downloads' | 'documents';
    mimetype?: string;
    userAgent?: string;
  }): Promise<void>;
  saveFileWithPicker(options: {
    filename: string;
    mimeType: string;
    base64Data: string;
  }): Promise<{ saved: boolean }>;
  clearBrowsingData(options: { cookies: boolean; cache: boolean }): Promise<void>;
  addListener(
    eventName: 'tabNavigationState',
    listenerFunc: (data: {
      tabId: string;
      url: string;
      title: string;
      isLoading: boolean;
      canGoBack: boolean;
      canGoForward: boolean;
    }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'hardwareBack',
    listenerFunc: () => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'tabProgress',
    listenerFunc: (data: { tabId: string; progress: number }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'findResult',
    listenerFunc: (data: {
      tabId: string;
      activeMatchOrdinal: number;
      matches: number;
      finalUpdate: boolean;
    }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'downloadPrompt',
    listenerFunc: (data: {
      url: string;
      filename: string;
      mimetype: string;
      userAgent: string;
    }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'downloadStarted',
    listenerFunc: (data: { url: string; filename: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'requestBlocked',
    listenerFunc: (data: {
      url: string;
      domain: string;
      siteOrigin: string;
      category: 'ad' | 'tracker';
      rule?: string;
    }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'pageEvent',
    listenerFunc: (data: { kind: 'ad' | 'cmp' }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'sslError',
    listenerFunc: (data: { tabId: string; url: string; error: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'navigationError',
    listenerFunc: (data: {
      tabId: string;
      url: string;
      errorCode: number;
      description: string;
    }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'hardwareBackPressed',
    listenerFunc: (data: { action: string }) => void
  ): Promise<PluginListenerHandle>;
}

export const PrivaNativeBrowser = registerPlugin<PrivaNativeBrowserPlugin>('PrivaBrowser');

export function isPrivaNativeAvailable(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('PrivaBrowser');
  } catch {
    return false;
  }
}
