import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { PrivacyStats, PrivaSettings, TabInfo } from '../shared/types';
import { DEFAULT_SETTINGS } from '../shared/defaults';
import { isInternalUrl } from '../shared/url';
import { isPrivaNativeAvailable, PrivaNativeBrowser } from './privaNativeBrowser';

export type StitchScreenId =
  | '01_home_new_tab'
  | '02_active_browsing'
  | '03_tab_switcher'
  | '04_private_browsing'
  | '05_privacy_dashboard'
  | '06_bookmarks'
  | '07_browsing_history'
  | '08_downloads_manager'
  | '09_settings'
  | '10_browser_tools_overlays'
  | '11_liquid_glass_tool_center'
  | '12_pdf_document_viewer'
  | '13_pdf_tools_center'
  | '14_reader_mode_media_tools'
  | '15_qr_tools_web_page_menu'
  | '16_bookmarks_library_hub'
  | '17_advanced_browser_settings'
  | '18_biometric_vault_passwords'
  | '19_offline_reading_page_archive';

export const StitchMobileApp: React.FC = () => {
  const [activeScreen, setActiveScreen] = useState<StitchScreenId>('01_home_new_tab');
  const [tabs, setTabs] = useState<TabInfo[]>([]);
  const [stats, setStats] = useState<PrivacyStats | null>(null);
  const [settings, setSettings] = useState<PrivaSettings>(DEFAULT_SETTINGS);
  const [modalBlockingWebView, setModalBlockingWebView] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const isNative = isPrivaNativeAvailable();
  const activeTab = tabs.find((t) => t.active) ?? tabs[0];
  const activeUrl = activeTab?.url ?? 'priva://newtab';
  const isExternalUrl = Boolean(activeUrl && !isInternalUrl(activeUrl));

  const stateRef = useRef({ activeScreen, activeTab, isExternalUrl });
  stateRef.current = { activeScreen, activeTab, isExternalUrl };

  const postStateToFrame = useCallback(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    const totalBlocked = stats ? stats.requestsBlocked + stats.cookiesBlocked : 0;
    win.postMessage(
      {
        type: 'priva:state',
        screen: activeScreen,
        activeTab,
        tabs,
        totalBlocked,
        settings,
      },
      '*'
    );
  }, [activeScreen, activeTab, tabs, stats, settings]);

  useEffect(() => {
    postStateToFrame();
  }, [postStateToFrame]);

  useEffect(() => {
    void window.priva.tabs.list().then(setTabs).catch(() => {});
    void window.priva.privacy.getStats().then(setStats).catch(() => {});
    void window.priva.settings.get().then(setSettings).catch(() => {});

    const unsubTabs = window.priva.tabs.onStateChanged((nextTabs) => {
      setTabs(nextTabs);
      const cur = nextTabs.find((t) => t.active) ?? nextTabs[0];
      if (cur && !isInternalUrl(cur.url)) {
        setActiveScreen('02_active_browsing');
      }
    });
    const unsubStats = window.priva.privacy.onStatsUpdated(setStats);
    const unsubSettings = window.priva.settings.onUpdated(setSettings);

    return () => {
      unsubTabs();
      unsubStats();
      unsubSettings();
    };
  }, []);

  // Sync native WebView visibility
  useEffect(() => {
    if (!isNative) return;
    const shouldShow =
      activeScreen === '02_active_browsing' && isExternalUrl && !modalBlockingWebView;
    void PrivaNativeBrowser.setVisible({ visible: shouldShow }).catch(() => {});
  }, [isNative, activeScreen, isExternalUrl, modalBlockingWebView]);

  // Listen to Stitch iframe navigation, bounds & modal events
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      const data = ev.data as
        | { type: 'priva:screen'; screen?: StitchScreenId }
        | { type: 'priva:navigate'; url?: string; isPrivate?: boolean }
        | { type: 'priva:action'; action?: 'reload' | 'back' | 'forward' | 'newTab' | 'newPrivateTab' }
        | { type: 'priva:bounds'; rect?: { x: number; y: number; width: number; height: number } }
        | { type: 'priva:webviewVisible'; visible?: boolean }
        | undefined;
      if (!data || typeof data.type !== 'string') return;

      if (data.type === 'priva:screen' && data.screen) {
        setModalBlockingWebView(false);
        setActiveScreen(data.screen);
      } else if (data.type === 'priva:action' && data.action) {
        const cur = stateRef.current.activeTab;
        if (data.action === 'reload' && cur) {
          void window.priva.tabs.reload(cur.id);
        } else if (data.action === 'back' && cur) {
          void window.priva.tabs.back(cur.id);
        } else if (data.action === 'forward' && cur) {
          void window.priva.tabs.forward(cur.id);
        } else if (data.action === 'newTab') {
          setModalBlockingWebView(false);
          setActiveScreen('01_home_new_tab');
          void window.priva.tabs.create({ url: 'priva://newtab', isPrivate: false, active: true });
        } else if (data.action === 'newPrivateTab') {
          setModalBlockingWebView(false);
          setActiveScreen('04_private_browsing');
          void window.priva.tabs.create({ url: 'priva://newtab', isPrivate: true, active: true });
        }
      } else if (data.type === 'priva:navigate' && data.url) {
        setModalBlockingWebView(false);
        setActiveScreen('02_active_browsing');
        const cur = stateRef.current.activeTab;
        if (cur && !data.isPrivate) {
          void window.priva.tabs.navigate(cur.id, data.url);
        } else {
          void window.priva.tabs.create({
            url: data.url,
            isPrivate: Boolean(data.isPrivate),
            active: true,
          });
        }
      } else if (data.type === 'priva:bounds' && data.rect && isNative) {
        void PrivaNativeBrowser.setBounds({
          x: Math.max(0, Math.round(data.rect.x)),
          y: Math.max(0, Math.round(data.rect.y)),
          width: Math.max(100, Math.round(data.rect.width)),
          height: Math.max(100, Math.round(data.rect.height)),
        }).catch(() => {});
      } else if (data.type === 'priva:webviewVisible') {
        setModalBlockingWebView(!data.visible);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [isNative]);

  // Android Hardware Back & Launch Shortcuts/Intents
  useEffect(() => {
    if (!isNative) return;
    const backHandle = PrivaNativeBrowser.addListener('hardwareBack', () => {
      const { activeScreen: scr, activeTab: tab, isExternalUrl: ext } = stateRef.current;
      if (scr === '02_active_browsing' && tab?.canGoBack) {
        void window.priva.tabs.back(tab.id);
        return;
      }
      if (scr !== '01_home_new_tab') {
        setModalBlockingWebView(false);
        setActiveScreen(ext && scr !== '02_active_browsing' ? '02_active_browsing' : '01_home_new_tab');
        return;
      }
      void PrivaNativeBrowser.exitApp();
    });

    const handleLaunch = (launch: { url?: string; action?: string }) => {
      if (launch.url) {
        setActiveScreen('02_active_browsing');
        void window.priva.tabs.create({ url: launch.url, active: true });
      } else if (launch.action === 'private_tab') {
        setActiveScreen('04_private_browsing');
      } else if (launch.action === 'pdf_scanner') {
        setActiveScreen('13_pdf_tools_center');
      } else if (launch.action === 'quick_search') {
        setActiveScreen('01_home_new_tab');
      }
    };

    void PrivaNativeBrowser.consumePendingLaunch().then(handleLaunch).catch(() => {});
    const launchHandle = PrivaNativeBrowser.addListener('launchIntent', handleLaunch);

    return () => {
      void backHandle.then((h) => h.remove()).catch(() => {});
      void launchHandle.then((h) => h.remove()).catch(() => {});
    };
  }, [isNative]);

  return (
    <div className="w-full h-full overflow-hidden bg-[#09090B]">
      <iframe
        ref={iframeRef}
        src={`./stitch_ui/${activeScreen}/code.html`}
        title={`PRIVA ${activeScreen}`}
        onLoad={postStateToFrame}
        className="w-full h-full border-0 block bg-[#09090B]"
      />
    </div>
  );
};

export default StitchMobileApp;
