(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const parentWin = window.parent && window.parent !== window ? window.parent : null;
  const api = window.PRIVA_API || (parentWin && parentWin.PRIVA_API);
  if (!window.PRIVA_API && api) {
    window.PRIVA_API = api;
  }

  const HREF_TO_SCREEN = {
    'HomeNewTab.html': '01_home_new_tab',
    'ActiveBrowsing.html': '02_active_browsing',
    'TabSwitcher.html': '03_tab_switcher',
    'PrivateBrowsing.html': '04_private_browsing',
    'PrivacyDashboard.html': '05_privacy_dashboard',
    'Bookmarks.html': '06_bookmarks',
    'History.html': '07_browsing_history',
    'Downloads.html': '08_downloads_manager',
    'Settings.html': '09_settings',
    'ToolsCenter.html': '11_liquid_glass_tool_center',
    'PdfViewer.html': '12_pdf_document_viewer',
    'PdfToolsCenter.html': '13_pdf_tools_center',
    'MediaAndReader.html': '14_reader_mode_media_tools',
    'QrAndWebTools.html': '15_qr_tools_web_page_menu',
    'LibraryHub.html': '16_bookmarks_library_hub',
    'AdvancedSettings.html': '17_advanced_browser_settings',
    'PrivacyVault.html': '18_biometric_vault_passwords',
    'OfflineReadingList.html': '19_offline_reading_page_archive',
  };

  function resolveScreenFromHref(href) {
    if (!href) return null;
    for (const key of Object.keys(HREF_TO_SCREEN)) {
      if (href.endsWith(key)) return HREF_TO_SCREEN[key];
    }
    return null;
  }

  if (api && typeof api.hydrateSiteLogos === 'function') {
    void api.hydrateSiteLogos(document);
  }

  // Intercept relative screen links & site shortcut links
  document.addEventListener(
    'click',
    (e) => {
      const link = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!link) return;
      const href = link.getAttribute('href') || '';
      if (!href || href.startsWith('#')) return;

      const shortcutLogo = link.querySelector('[data-site-logo]');
      const shortcutUrl = shortcutLogo ? shortcutLogo.getAttribute('data-site-logo') : '';
      if (shortcutUrl && href.includes('ActiveBrowsing.html') && parentWin) {
        e.preventDefault();
        parentWin.postMessage({ type: 'priva:navigate', url: shortcutUrl }, '*');
        return;
      }

      const targetScreen = resolveScreenFromHref(href);
      if (targetScreen && parentWin) {
        e.preventDefault();
        parentWin.postMessage({ type: 'priva:screen', screen: targetScreen }, '*');
        return;
      }

      if ((href.startsWith('http://') || href.startsWith('https://')) && parentWin) {
        e.preventDefault();
        parentWin.postMessage({ type: 'priva:navigate', url: href }, '*');
      }
    },
    true
  );

  // Wire [role="switch"] toggles
  document.querySelectorAll('[role="switch"]').forEach((sw) => {
    sw.addEventListener('click', () => {
      if (!api) return;
      const next = sw.getAttribute('aria-checked') !== 'true';
      const label = sw.getAttribute('aria-label') || sw.textContent || '';
      if (sw.id === 'tilt-veil-toggle' && api.toggleTiltVeil) {
        void api.toggleTiltVeil(next);
      } else if (/shield|strip|fingerprint/i.test(label) && api.setSiteShieldRule) {
        const key = /strip/i.test(label)
          ? 'stripParams'
          : /fingerprint/i.test(label)
          ? 'antiFingerprint'
          : 'shields';
        void api.setSiteShieldRule(location.hostname || 'global', key, next);
      } else if (/desktop/i.test(label) && api.setDesktopMode) {
        void api.setDesktopMode(next);
      } else if (/biometric|vault|lock/i.test(label) && api.setVaultSetting) {
        void api.setVaultSetting(label, next);
      } else if (api.setSetting) {
        void api.setSetting(label, next);
      }
    });
  });

  // Wire [role="radio"] Base Mode (AMOLED | Dark | Light)
  document.querySelectorAll('[role="radio"]').forEach((radio) => {
    radio.addEventListener('click', () => {
      if (!api || !api.setThemeMode) return;
      const txt = (radio.textContent || radio.getAttribute('aria-label') || '').toLowerCase();
      const mode = txt.includes('amoled') ? 'amoled' : txt.includes('light') ? 'light' : 'dark';
      void api.setThemeMode(mode);
    });
  });

  // Wire Home / Private Omnibox input
  const homeInput = document.getElementById('home-search-input');
  if (homeInput) {
    homeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && homeInput.value.trim()) {
        e.preventDefault();
        const isPriv = location.pathname.includes('04_private_browsing');
        if (parentWin) {
          parentWin.postMessage(
            { type: 'priva:navigate', url: homeInput.value.trim(), isPrivate: isPriv },
            '*'
          );
        } else if (api) {
          void api.navigateTo(homeInput.value.trim());
        }
      }
    });
  }

  // Wire Voice Search button if present
  const voiceBtn = document.querySelector('[aria-label*="Voice" i], [aria-label*="Mic" i]');
  if (voiceBtn && api && api.startVoiceSearch) {
    voiceBtn.addEventListener('click', () => {
      void api.startVoiceSearch().then((q) => {
        if (q && parentWin) {
          parentWin.postMessage({ type: 'priva:navigate', url: q }, '*');
        }
      });
    });
  }

  // Wire Panic Wipe buttons
  ['active-panic-btn', 'tab-panic-btn'].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn && api) {
      btn.addEventListener('click', () => {
        void api.triggerPanicWipe().then(() => {
          if (parentWin) parentWin.postMessage({ type: 'priva:screen', screen: '01_home_new_tab' }, '*');
        });
      });
    }
  });

  const zapBtn = document.getElementById('zap-eraser-btn');
  if (zapBtn && api) zapBtn.addEventListener('click', () => void api.toggleZapMode());

  const pdfBtn = document.getElementById('build-dark-pdf-btn');
  if (pdfBtn && api) pdfBtn.addEventListener('click', () => void api.buildDarkModePdf());

  const snapBtn = document.getElementById('save-snapshot-btn');
  if (snapBtn && api) {
    snapBtn.addEventListener('click', () => void api.saveOfflineSnapshot(location.href, document.title));
  }

  // Wire Tab Search (#tab-search-input)
  const tabSearch = document.getElementById('tab-search-input');
  if (tabSearch) {
    tabSearch.addEventListener('input', () => {
      const q = (tabSearch.value || '').toLowerCase();
      document.querySelectorAll('[data-tab-card]').forEach((card) => {
        const text = (card.textContent || '').toLowerCase();
        card.style.display = !q || text.includes(q) ? '' : 'none';
      });
    });
  }

  // Sync Active Browsing WebView bounds & modal visibility
  const webviewBox = document.getElementById('webview-content');
  if (webviewBox && parentWin) {
    const sendBounds = () => {
      const r = webviewBox.getBoundingClientRect();
      parentWin.postMessage(
        {
          type: 'priva:bounds',
          rect: { x: r.left, y: r.top, width: r.width, height: r.height },
        },
        '*'
      );
    };
    sendBounds();
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(sendBounds).observe(webviewBox);
    }
    window.addEventListener('resize', sendBounds);

    const checkModals = () => {
      const peek = document.getElementById('link-peek-modal');
      const veil = document.getElementById('privacy-veil-overlay');
      const blocking =
        (peek && !peek.hasAttribute('hidden')) || (veil && !veil.hasAttribute('hidden'));
      parentWin.postMessage({ type: 'priva:webviewVisible', visible: !blocking }, '*');
    };
    const mo = new MutationObserver(checkModals);
    ['link-peek-modal', 'privacy-veil-overlay'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) mo.observe(el, { attributes: true, attributeFilter: ['hidden'] });
    });
  }

  // Receive live browser state from parent StitchMobileApp
  window.addEventListener('message', (ev) => {
    const data = ev.data;
    if (!data || data.type !== 'priva:state') return;
    if (typeof data.totalBlocked === 'number') {
      document.querySelectorAll('[data-blocked-count]').forEach((el) => {
        el.textContent = String(data.totalBlocked);
      });
    }
    const tab = data.activeTab;
    if (tab) {
      const urlEl = document.getElementById('active-url-text');
      const titleEl = document.getElementById('active-page-title');
      if (urlEl && tab.url) urlEl.textContent = tab.url;
      if (titleEl && tab.title) titleEl.textContent = tab.title;
      const bar = document.getElementById('rgb-scroll-bar');
      if (bar) {
        const pct = tab.isLoading ? Math.max(12, Math.round((tab.progress || 0.2) * 100)) : 0;
        bar.style.width = `${pct}%`;
      }
      const article = document.getElementById('selectable-article');
      if (article && tab.url && (tab.url.startsWith('http://') || tab.url.startsWith('https://'))) {
        article.style.display = 'none';
      }
    }
  });
})();
