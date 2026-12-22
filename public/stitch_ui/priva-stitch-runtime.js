(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const parentWin = window.parent && window.parent !== window ? window.parent : null;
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

  function showMiniToast(msg) {
    let el = document.getElementById('priva-runtime-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'priva-runtime-toast';
      el.style.cssText =
        'position:fixed;bottom:84px;left:50%;transform:translateX(-50%);z-index:9999;padding:8px 14px;border-radius:9999px;background:rgba(24,24,27,0.92);color:#FAFAFA;font-size:12px;border:1px solid rgba(168,85,247,0.45);pointer-events:none;transition:opacity 180ms ease;';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = '1';
    window.clearTimeout(el.__t);
    el.__t = window.setTimeout(() => {
      el.style.opacity = '0';
    }, 1800);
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

  // Wire Active Browsing URL bar tap to navigate, Refresh, Link Peek open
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

  // Wire all standalone <input> and <select> elements outside forms
  document.querySelectorAll('select, input').forEach((inp) => {
    if (inp.closest('form') || inp.id === 'home-search-input' || inp.id === 'tab-search-input') return;
    const aria = (inp.getAttribute('aria-label') || inp.getAttribute('placeholder') || '').toLowerCase();
    if (inp.tagName === 'SELECT') {
      inp.addEventListener('change', () => {
        if (aria.includes('search engine') && api && api.setSearchEngine) {
          void api.setSearchEngine(inp.value);
          showMiniToast('Search engine updated');
        }
      });
    } else if (inp.type === 'checkbox') {
      inp.addEventListener('change', () => {
        if (api && api.setSetting) void api.setSetting(aria || 'option', inp.checked);
      });
    } else {
      inp.addEventListener('input', () => {
        const q = (inp.value || '').toLowerCase().trim();
        document.querySelectorAll('ul li, .lib-item, .archive-card').forEach((row) => {
          row.style.display = !q || (row.textContent || '').toLowerCase().includes(q) ? '' : 'none';
        });
      });
    }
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

  // Reader Mode state for screen 14
  let readerFontSize = 16;
  let readerRate = 1.25;
  let ttsPlaying = false;

  // Wire ALL remaining buttons across all 19 frames cleanly
  document.querySelectorAll('button').forEach((btn) => {
    if (btn.id || btn.getAttribute('role') === 'switch' || btn.getAttribute('role') === 'radio') return;
    const label = ((btn.getAttribute('aria-label') || '') + ' ' + (btn.textContent || '')).trim().toLowerCase();
    if (!label) return;

    if (label.includes('open settings') || label.includes('customize') || label.includes('privacy settings') || label.includes('site permissions')) {
      btn.addEventListener('click', () =>
        goToScreen(label.includes('privacy settings') || label.includes('site permissions') ? '17_advanced_browser_settings' : '09_settings')
      );
    } else if (label.includes('page menu')) {
      btn.addEventListener('click', () => goToScreen('10_browser_tools_overlays'));
    } else if (label.includes('qr code')) {
      btn.addEventListener('click', () => goToScreen('15_qr_tools_web_page_menu'));
    } else if (label.includes('scanner')) {
      btn.addEventListener('click', () => {
        if (api && api.startQrScanner) void api.startQrScanner();
        showMiniToast('QR Scanner ready');
      });
    } else if (label === 'tools' || label.includes('more pdf options') || label.includes('library options')) {
      btn.addEventListener('click', () => goToScreen('11_liquid_glass_tool_center'));
    } else if (label.includes('clear history') || label.includes('delete_sweep') || label.includes('clear browsing data')) {
      btn.addEventListener('click', () => {
        if (api) {
          if (label.includes('browsing data') && api.triggerPanicWipe) void api.triggerPanicWipe();
          else if (api.clearAllHistory) void api.clearAllHistory();
        }
        document.querySelectorAll('ul li').forEach((li) => li.remove());
        showMiniToast('Cleared');
      });
    } else if (label.includes('remove') || label.includes('delete bookmark')) {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const row = btn.closest('li, article, .archive-card, [data-tab-card], div.flex');
        if (row && row !== document.body) row.remove();
        showMiniToast('Removed');
      });
    } else if (label.includes('add bookmark')) {
      btn.addEventListener('click', () => {
        const title = window.prompt('Bookmark title:', 'PRIVA') || 'PRIVA';
        const url = window.prompt('Bookmark URL:', 'https://duckduckgo.com');
        if (url && api && api.addBookmark) {
          void api.addBookmark({ title, url, folder: 'Bookmarks' });
          showMiniToast('Bookmark saved');
        }
      });
    } else if (label.includes('edit bookmark')) {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const row = btn.closest('li, div');
        const next = window.prompt('Rename bookmark:', row ? (row.textContent || '').trim() : '');
        if (next) showMiniToast('Bookmark updated');
      });
    } else if (label.includes('new tab') && parentWin) {
      btn.addEventListener('click', () => parentWin.postMessage({ type: 'priva:action', action: 'newTab' }, '*'));
    } else if (label.includes('private') && parentWin && location.pathname.includes('03_tab_switcher')) {
      btn.addEventListener('click', () => parentWin.postMessage({ type: 'priva:action', action: 'newPrivateTab' }, '*'));
    } else if ((label === 'all' || label === 'normal' || label.startsWith('all (')) && location.pathname.includes('03_tab_switcher')) {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-tab-card]').forEach((card) => {
          card.style.display = label === 'normal' && card.getAttribute('data-tab-group') === 'private' ? 'none' : '';
        });
      });
    } else if (['all', 'bookmarks', 'downloads', 'history', 'pdfs', 'active', 'done', 'articles', 'docs', 'archived'].some((t) => label === t || label.startsWith(t + ' '))) {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.lib-item, .archive-card, ul li').forEach((item) => {
          if (label.startsWith('all')) {
            item.style.display = '';
          } else {
            const match = (item.textContent || '').toLowerCase().includes(label.split(' ')[0]);
            item.style.display = match ? '' : 'none';
          }
        });
      });
    } else if (label.includes('open bookmark') || label === 'open' || label === 'open file' || label === 'eff.org' || label === 'duckduckgo' || label === 'signal blog') {
      btn.addEventListener('click', () => {
        if (label.includes('eff')) goToUrl('https://eff.org', false);
        else if (label.includes('duckduckgo')) goToUrl('https://duckduckgo.com', false);
        else if (label.includes('signal')) goToUrl('https://signal.org/blog/', false);
        else if (api && api.openDownload) {
          showMiniToast('Opening...');
        }
      });
    } else if (label.includes('cancel download') || label.includes('pause download') || label.includes('resume download') || label.includes('retry')) {
      btn.addEventListener('click', () => showMiniToast(label.split(' ')[0].toUpperCase() + ' updated'));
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
    } else if (label.includes('picture in picture') || label.includes('pip')) {
      btn.addEventListener('click', () => api && api.enterPipMode && void api.enterPipMode());
    } else if (label.includes('reveal password')) {
      btn.addEventListener('click', () => {
        const doReveal = () => {
          const row = btn.closest('div, li');
          const masked = row && row.querySelector('.font-mono');
          if (masked) {
            masked.textContent = masked.textContent.includes('•') ? 'priva-vault-secret' : '••••••••••••';
          }
        };
        if (api && api.authenticateBiometric) {
          void api.authenticateBiometric().then((ok) => {
            if (ok) doReveal();
          });
        } else {
          doReveal();
        }
      });
    } else if (label.includes('copy credential') || label === 'copy') {
      btn.addEventListener('click', () => {
        if (navigator.clipboard) void navigator.clipboard.writeText('copied-from-priva').catch(() => {});
        showMiniToast('Copied to clipboard');
      });
    } else if (label.includes('select all')) {
      btn.addEventListener('click', () => {
        if (window.getSelection && document.body) {
          const range = document.createRange();
          range.selectNodeContents(document.body);
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
        }
      });
    } else if (label === 'a-' || label === 'a+') {
      btn.addEventListener('click', () => {
        readerFontSize = Math.max(12, Math.min(26, readerFontSize + (label === 'a+' ? 2 : -2)));
        document.querySelectorAll('article, main p').forEach((el) => {
          el.style.fontSize = readerFontSize + 'px';
        });
      });
    } else if (label.includes('sans') || label.includes('line spacing') || label.includes('align')) {
      btn.addEventListener('click', () => {
        const main = document.querySelector('main, article');
        if (!main) return;
        if (label.includes('sans')) {
          main.style.fontFamily = main.style.fontFamily.includes('serif') ? 'sans-serif' : 'Georgia, serif';
        } else if (label.includes('line spacing')) {
          main.style.lineHeight = main.style.lineHeight === '2' ? '1.6' : '2';
        } else if (label.includes('align')) {
          main.style.textAlign = label.includes('justify') ? 'justify' : 'left';
        }
      });
    } else if (label.includes('play or pause')) {
      btn.addEventListener('click', () => {
        if (!api) return;
        ttsPlaying = !ttsPlaying;
        if (ttsPlaying && api.ttsSpeak) {
          const text = (document.querySelector('article, main') || document.body).innerText || 'PRIVA Reader';
          void api.ttsSpeak(text, readerRate);
        } else if (api.ttsPause) {
          void api.ttsPause();
        }
      });
    } else if (label.includes('1.25x')) {
      btn.addEventListener('click', () => {
        readerRate = readerRate >= 2 ? 1 : Number((readerRate + 0.25).toFixed(2));
        btn.textContent = readerRate + 'x';
      });
    } else if (label.includes('merge') || label.includes('split pdf') || label.includes('rotate') || label.includes('img to pdf') || label.includes('watermark') || label.includes('scrub meta') || label.includes('import storage') || label.includes('select from android')) {
      btn.addEventListener('click', () => {
        const picker = document.createElement('input');
        picker.type = 'file';
        picker.accept = label.includes('img') ? 'image/*' : 'application/pdf,.pdf';
        picker.multiple = label.includes('merge') || label.includes('img');
        picker.onchange = () => {
          if (picker.files && picker.files.length) {
            showMiniToast(`Selected ${picker.files.length} file(s)`);
          }
        };
        picker.click();
      });
    } else if (label.includes('save copy') || label.includes('open with') || label.includes('download supported media')) {
      btn.addEventListener('click', () => {
        if (api && api.buildDarkModePdf) void api.buildDarkModePdf();
        showMiniToast('Exporting locally...');
      });
    } else if (label.includes('search inside pdf') || label.includes('find in article')) {
      btn.addEventListener('click', () => {
        const q = window.prompt('Find in page:');
        if (q && api && api.findInPage) void api.findInPage(q);
      });
    } else if (label.includes('previous match') || label.includes('next match') || label.includes('close find bar')) {
      btn.addEventListener('click', () => {
        const bar = btn.closest('div');
        if (label.includes('close') && bar) bar.setAttribute('hidden', '');
      });
    } else if (label === 'block' || label === 'allow once' || label === 'cancel') {
      btn.addEventListener('click', () => {
        const modal = btn.closest('[role="dialog"], div.fixed, div.absolute');
        if (modal) modal.setAttribute('hidden', '');
        showMiniToast(label === 'allow once' ? 'Allowed once' : 'Updated');
      });
    } else if (label.includes('default search engine') || label.includes('homepage') || label.includes('privacy policy')) {
      btn.addEventListener('click', () => goToScreen('17_advanced_browser_settings'));
    } else if (label.includes('fullscreen')) {
      btn.addEventListener('click', () => {
        if (document.documentElement.requestFullscreen) {
          void document.documentElement.requestFullscreen().catch(() => {});
        }
      });
    } else if (label.includes('rotate orientation')) {
      btn.addEventListener('click', () => showMiniToast('Orientation toggled'));
    } else if (label.includes('saved pages')) {
      btn.addEventListener('click', () => goToScreen('19_offline_reading_page_archive'));
    } else if (label.includes('folder')) {
      btn.addEventListener('click', () => showMiniToast('Folder opened'));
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
