(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const parentWin = window.parent && window.parent !== window ? window.parent : null;
  // ALWAYS prefer the real parent PRIVA_API over the screen's inline stub
  const api = (parentWin && parentWin.PRIVA_API) || window.PRIVA_API;
  if (api) {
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

  function goToUrl(url, isPrivate) {
    if (!url) return;
    if (parentWin) {
      parentWin.postMessage({ type: 'priva:navigate', url: url, isPrivate: Boolean(isPrivate) }, '*');
    } else if (api && api.navigateTo) {
      void api.navigateTo(url);
    }
  }

  function goToScreen(screen) {
    if (parentWin) {
      parentWin.postMessage({ type: 'priva:screen', screen: screen }, '*');
    }
  }

  if (api && typeof api.hydrateSiteLogos === 'function') {
    void api.hydrateSiteLogos(document);
  }

  // Intercept all internal screen links, shortcut cards, and external links
  document.addEventListener(
    'click',
    (e) => {
      const link = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!link) return;
      const href = link.getAttribute('href') || '';
      if (!href || href.startsWith('#')) return;

      const shortcutLogo = link.querySelector('[data-site-logo]');
      const shortcutUrl = shortcutLogo ? shortcutLogo.getAttribute('data-site-logo') : '';
      if (shortcutUrl && href.includes('ActiveBrowsing.html')) {
        e.preventDefault();
        goToUrl(shortcutUrl, location.pathname.includes('04_private_browsing'));
        return;
      }

      const targetScreen = resolveScreenFromHref(href);
      if (targetScreen) {
        e.preventDefault();
        goToScreen(targetScreen);
        return;
      }

      if (href.startsWith('http://') || href.startsWith('https://')) {
        e.preventDefault();
        goToUrl(href, false);
      }
    },
    true
  );

  // Wire Search Forms (#home-search-input & any search form)
  document.querySelectorAll('form[role="search"], form').forEach((form) => {
    const input = form.querySelector('input[type="search"], input[type="text"], #home-search-input');
    if (!input) return;
    form.addEventListener(
      'submit',
      (e) => {
        const q = (input.value || '').trim();
        if (!q) return;
        e.preventDefault();
        e.stopPropagation();
        goToUrl(q, location.pathname.includes('04_private_browsing'));
      },
      true
    );
  });

  const homeInput = document.getElementById('home-search-input');
  if (homeInput) {
    homeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && homeInput.value.trim()) {
        e.preventDefault();
        goToUrl(homeInput.value.trim(), location.pathname.includes('04_private_browsing'));
      }
    });
  }

  // Wire Search Engine selector (#search-engine-btn)
  const engineBtn = document.getElementById('search-engine-btn');
  if (engineBtn) {
    const engines = [
      { id: 'duckduckgo', short: 'DDG', domain: 'https://duckduckgo.com' },
      { id: 'google', short: 'G', domain: 'https://google.com' },
      { id: 'brave', short: 'BRV', domain: 'https://search.brave.com' },
      { id: 'startpage', short: 'SP', domain: 'https://startpage.com' },
    ];
    let idx = 0;
    engineBtn.addEventListener('click', () => {
      idx = (idx + 1) % engines.length;
      const cur = engines[idx];
      const lbl = document.getElementById('search-engine-label');
      const logo = document.getElementById('search-engine-logo');
      if (lbl) lbl.textContent = cur.short;
      if (logo && api && api.fetchSiteLogo) void api.fetchSiteLogo(cur.domain, logo, cur.short[0]);
      if (api && api.setSearchEngine) void api.setSearchEngine(cur.id, cur.domain);
    });
  }

  // Wire Voice Search button
  const voiceBtn = document.querySelector('.voice-pulse, [aria-label*="Voice" i], [aria-label*="Mic" i]');
  if (voiceBtn && api && api.startVoiceSearch) {
    voiceBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      void api.startVoiceSearch().then((q) => {
        if (q) goToUrl(q, location.pathname.includes('04_private_browsing'));
      });
    });
  }

  // Wire Recent items on Home screen (clickable <li> with domain)
  document.querySelectorAll('ul li').forEach((li) => {
    const mono = li.querySelector('.font-mono');
    if (!mono) return;
    const domain = (mono.textContent || '').trim();
    if (!domain || !domain.includes('.')) return;
    li.style.cursor = 'pointer';
    li.addEventListener('click', () => {
      const target = /^https?:\/\//i.test(domain) ? domain : 'https://' + domain;
      goToUrl(target, false);
    });
  });

  // Wire Active Browsing URL bar tap to navigate, Refresh, Back/Forward, Link Peek open
  const activeUrlEl = document.getElementById('active-url-text');
  if (activeUrlEl) {
    const target = activeUrlEl.closest('button, div');
    if (target) {
      target.style.cursor = 'pointer';
      target.addEventListener('click', () => {
        const current = (activeUrlEl.textContent || '').trim();
        const entered = window.prompt('Enter URL or search query:', current);
        if (entered && entered.trim()) goToUrl(entered.trim(), false);
      });
    }
  }

  const refreshSiteBtn = document.getElementById('refresh-site-btn');
  if (refreshSiteBtn && parentWin) {
    refreshSiteBtn.addEventListener('click', () => {
      parentWin.postMessage({ type: 'priva:action', action: 'reload' }, '*');
    });
  }

  const peekOpenBtn = document.getElementById('peek-open-btn');
  if (peekOpenBtn) {
    peekOpenBtn.addEventListener('click', () => {
      const peekUrlEl = document.getElementById('peek-url');
      const u = peekUrlEl ? (peekUrlEl.textContent || '').trim() : '';
      if (u) goToUrl(u, false);
    });
  }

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

  // Wire Panic Wipe buttons
  ['active-panic-btn', 'tab-panic-btn'].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn && api) {
      btn.addEventListener('click', () => {
        void api.triggerPanicWipe().then(() => goToScreen('01_home_new_tab'));
      });
    }
  });

  // Wire generic action buttons by text/aria-label across screens
  document.querySelectorAll('button').forEach((btn) => {
    if (btn.id || btn.getAttribute('role') === 'switch' || btn.getAttribute('role') === 'radio') return;
    const label = ((btn.getAttribute('aria-label') || '') + ' ' + (btn.textContent || '')).trim().toLowerCase();
    if (!label) return;

    if (label.includes('customize')) {
      btn.addEventListener('click', () => goToScreen('09_settings'));
    } else if (label.includes('clear history') && api && api.clearAllHistory) {
      btn.addEventListener('click', () => void api.clearAllHistory());
    } else if (label.includes('new tab') && parentWin) {
      btn.addEventListener('click', () => parentWin.postMessage({ type: 'priva:action', action: 'newTab' }, '*'));
    } else if (label.includes('private') && parentWin && location.pathname.includes('03_tab_switcher')) {
      btn.addEventListener('click', () => parentWin.postMessage({ type: 'priva:action', action: 'newPrivateTab' }, '*'));
    } else if (label.includes('back') && parentWin) {
      btn.addEventListener('click', () => parentWin.postMessage({ type: 'priva:action', action: 'back' }, '*'));
    } else if (label.includes('forward') && parentWin) {
      btn.addEventListener('click', () => parentWin.postMessage({ type: 'priva:action', action: 'forward' }, '*'));
    } else if (label.includes('share') && api && api.shareActivePage) {
      btn.addEventListener('click', () => void api.shareActivePage());
    } else if (label.includes('home screen') && api && api.addToHomeScreen) {
      btn.addEventListener('click', () => void api.addToHomeScreen());
    } else if (label.includes('screenshot') && api && api.captureFullPageScreenshot) {
      btn.addEventListener('click', () => void api.captureFullPageScreenshot());
    } else if (label.includes('pip') && api && api.enterPipMode) {
      btn.addEventListener('click', () => void api.enterPipMode());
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

  // Wire Tab Search (#tab-search-input) & Tab Cards ([data-tab-card])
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

  document.querySelectorAll('[data-tab-card]').forEach((card) => {
    card.style.cursor = 'pointer';
    card.addEventListener('click', (e) => {
      const closeBtn = e.target && e.target.closest ? e.target.closest('[aria-label*="Close" i]') : null;
      if (closeBtn) {
        card.remove();
        return;
      }
      const isPriv = card.getAttribute('data-tab-group') === 'private';
      goToScreen(isPriv ? '04_private_browsing' : '02_active_browsing');
    });
  });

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
      const wiped = document.getElementById('panic-wiped-screen');
      const blocking =
        (peek && !peek.hasAttribute('hidden')) ||
        (veil && !veil.hasAttribute('hidden')) ||
        (wiped && !wiped.hasAttribute('hidden'));
      parentWin.postMessage({ type: 'priva:webviewVisible', visible: !blocking }, '*');
    };
    const mo = new MutationObserver(checkModals);
    ['link-peek-modal', 'privacy-veil-overlay', 'panic-wiped-screen'].forEach((id) => {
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
    if (Array.isArray(data.tabs)) {
      document.querySelectorAll('.tab-badge-flip').forEach((badge) => {
        badge.textContent = String(data.tabs.length);
      });
    }
    const tab = data.activeTab;
    if (tab) {
      const urlEl = document.getElementById('active-url-text');
      const titleEl = document.getElementById('active-page-title');
      if (urlEl && tab.url && !tab.url.startsWith('priva://')) {
        urlEl.textContent = tab.url.replace(/^https?:\/\//i, '');
      }
      if (titleEl && tab.title) titleEl.textContent = tab.title;
      const bar = document.getElementById('rgb-scroll-bar') || document.getElementById('page-progress-bar');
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
