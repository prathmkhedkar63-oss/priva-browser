import React, { useEffect, useState } from 'react';
import {
  Shield,
  Ban,
  Cookie,
  Lock,
  RefreshCw,
  Plus,
  Trash2,
  Info,
  CheckCircle2,
  Globe,
  Search,
} from 'lucide-react';
import type { CookieItem, FilterListInfo, PrivacyStats } from '../../shared/types';

export const PrivacyDashboardPage: React.FC = () => {
  const [stats, setStats] = useState<PrivacyStats | null>(null);
  const [filterLists, setFilterLists] = useState<FilterListInfo[]>([]);
  const [allowlist, setAllowlist] = useState<string[]>([]);
  const [customName, setCustomName] = useState('');
  const [customUrl, setCustomUrl] = useState('');
  const [allowOriginInput, setAllowOriginInput] = useState('');
  const [updatingLists, setUpdatingLists] = useState(false);

  const [clearOpts, setClearOpts] = useState({
    history: true,
    cookies: true,
    cache: true,
    downloads: false,
  });
  const [clearedMsg, setClearedMsg] = useState('');

  const [cookies, setCookies] = useState<CookieItem[]>([]);
  const [cookieFilter, setCookieFilter] = useState('');
  const [loadingCookies, setLoadingCookies] = useState(false);

  const loadCookies = async (filterDomain?: string) => {
    setLoadingCookies(true);
    try {
      const list = await window.priva.privacy.listCookies(filterDomain?.trim() || undefined);
      setCookies(list);
    } catch {
      setCookies([]);
    } finally {
      setLoadingCookies(false);
    }
  };

  useEffect(() => {
    void window.priva.privacy.getStats().then(setStats).catch(() => {});
    void window.priva.privacy.getFilterLists().then(setFilterLists).catch(() => {});
    void window.priva.privacy.getAllowlist().then(setAllowlist).catch(() => {});
    void loadCookies();

    const unsub = window.priva.privacy.onStatsUpdated(setStats);
    return unsub;
  }, []);

  const handleToggleFilter = async (id: string, enabled: boolean) => {
    const updated = await window.priva.privacy.toggleFilterList(id, enabled);
    setFilterLists(updated);
  };

  const handleUpdateLists = async () => {
    setUpdatingLists(true);
    try {
      const updated = await window.priva.privacy.updateFilterLists();
      setFilterLists(updated);
    } finally {
      setUpdatingLists(false);
    }
  };

  const handleAddCustomFilter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim() || !customUrl.trim()) return;
    const updated = await window.priva.privacy.addCustomFilter(
      customName.trim(),
      customUrl.trim()
    );
    setFilterLists(updated);
    setCustomName('');
    setCustomUrl('');
  };

  const handleToggleAllowlist = async (origin: string) => {
    if (!origin.trim()) return;
    const updated = await window.priva.privacy.toggleAllowlist(origin.trim());
    setAllowlist(updated);
    setAllowOriginInput('');
  };

  const handleClearData = async () => {
    await window.priva.privacy.clearBrowsingData(clearOpts);
    setClearedMsg('Selected browsing data cleared.');
    window.setTimeout(() => setClearedMsg(''), 3500);
    if (clearOpts.cookies) {
      void loadCookies(cookieFilter);
    }
  };

  const handleRemoveCookie = async (cookie: CookieItem) => {
    const cleanDomain = cookie.domain.replace(/^\./, '');
    const url = `${cookie.secure ? 'https' : 'http'}://${cleanDomain}${cookie.path || '/'}`;
    await window.priva.privacy.removeCookie(url, cookie.name);
    await loadCookies(cookieFilter);
  };

  const handleClearDomainCookies = async (domain: string) => {
    await window.priva.privacy.clearSiteCookies(domain);
    await loadCookies(cookieFilter);
  };

  return (
    <div className="h-full w-full overflow-y-auto bg-[var(--priva-bg)] text-[var(--priva-text)] p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--priva-accent-soft)] flex items-center justify-center">
              <Shield className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Privacy Dashboard</h1>
              <p className="text-xs text-[var(--priva-text-muted)]">
                Real-time request blocking, filter lists, site allowlist, and data controls
              </p>
            </div>
          </div>
        </div>

        {/* Honest Privacy Notice */}
        <div className="flex items-start gap-3 p-4 rounded-2xl border border-purple-500/25 bg-purple-600/10">
          <Info className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
          <p className="text-xs text-[var(--priva-text-muted)] leading-relaxed">
            <span className="font-semibold text-[var(--priva-text)]">Transparency Note:</span>{' '}
            PRIVA&apos;s built-in shields, DNS-over-HTTPS, and cookie controls significantly reduce
            tracking and block known ad/tracker domains, but they do not guarantee complete anonymity
            against network-level observation (such as your ISP without a VPN/Tor) or advanced
            cross-site correlation.
          </p>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)]">
            <div className="flex items-center gap-2 text-xs text-[var(--priva-text-muted)]">
              <Ban className="w-4 h-4 text-purple-400" />
              <span>Ads Blocked</span>
            </div>
            <div className="text-2xl font-bold mt-2 text-purple-400">
              {stats?.adsBlocked ?? 0}
            </div>
          </div>
          <div className="p-4 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)]">
            <div className="flex items-center gap-2 text-xs text-[var(--priva-text-muted)]">
              <Shield className="w-4 h-4 text-violet-400" />
              <span>Trackers Blocked</span>
            </div>
            <div className="text-2xl font-bold mt-2 text-violet-400">
              {stats?.trackersBlocked ?? 0}
            </div>
          </div>
          <div className="p-4 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)]">
            <div className="flex items-center gap-2 text-xs text-[var(--priva-text-muted)]">
              <Cookie className="w-4 h-4 text-amber-400" />
              <span>Cookies Blocked</span>
            </div>
            <div className="text-2xl font-bold mt-2 text-amber-400">
              {stats?.cookiesBlocked ?? 0}
            </div>
          </div>
          <div className="p-4 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)]">
            <div className="flex items-center gap-2 text-xs text-[var(--priva-text-muted)]">
              <Lock className="w-4 h-4 text-emerald-400" />
              <span>HTTPS Upgrades</span>
            </div>
            <div className="text-2xl font-bold mt-2 text-emerald-400">
              {stats?.httpsUpgrades ?? 0}
            </div>
          </div>
        </div>

        {/* YouTube Shield — Native Mode Diagnostics */}
        <section className="p-5 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">YouTube Shield — Native Mode Diagnostics</h2>
              <p className="text-[11px] text-[var(--priva-text-muted)]">
                Preserves youtube.com player, Google sign-in, captions, playlists &amp; video streams.
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                stats?.youtubeShield?.playerStatus === 'safe-mode'
                  ? 'bg-amber-500/15 text-amber-400'
                  : stats?.youtubeShield?.playerStatus === 'healthy'
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-white/10 text-[var(--priva-text-muted)]'
              }`}
            >
              Player: {stats?.youtubeShield?.playerStatus ?? 'idle'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-bg)]/60">
              <div className="text-[11px] text-[var(--priva-text-muted)]">Active Subscriptions</div>
              <div className="text-base font-bold mt-1">
                {filterLists.filter((l) => l.enabled).length} / {filterLists.length}
              </div>
            </div>
            <div className="p-3 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-bg)]/60">
              <div className="text-[11px] text-[var(--priva-text-muted)]">Last Filter Update</div>
              <div className="text-xs font-semibold mt-1">
                {(() => {
                  const latest = Math.max(0, ...filterLists.map((l) => l.lastUpdated || 0));
                  return latest > 0 ? new Date(latest).toLocaleString() : 'Built-in active';
                })()}
              </div>
            </div>
            <div className="p-3 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-bg)]/60">
              <div className="text-[11px] text-[var(--priva-text-muted)]">YT Ad Requests Blocked</div>
              <div className="text-base font-bold mt-1">
                {(stats?.youtubeShield?.adsBlocked ?? 0).toLocaleString()}
              </div>
            </div>
            <div className="p-3 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-bg)]/60">
              <div className="text-[11px] text-[var(--priva-text-muted)]">Filter Errors</div>
              <div className="text-base font-bold mt-1">
                {stats?.youtubeShield?.filterErrors?.length ?? 0}
              </div>
            </div>
          </div>

          {(stats?.youtubeShield?.filterErrors?.length ?? 0) > 0 && (
            <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 space-y-1">
              <div className="text-xs font-semibold text-amber-300">Recent Filter / Recovery Events</div>
              {stats!.youtubeShield!.filterErrors.slice(0, 3).map((err, idx) => (
                <div key={`${err.listId}-${idx}`} className="text-[11px] text-amber-200/90">
                  [{err.listId}] {err.message}
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Filter Lists Manager */}
          <section className="p-5 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Filter Lists</h2>
              <button
                type="button"
                onClick={() => void handleUpdateLists()}
                disabled={updatingLists}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-purple-600/15 text-purple-400 hover:bg-purple-600/25 disabled:opacity-50 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${updatingLists ? 'animate-spin' : ''}`} />
                <span>{updatingLists ? 'Updating...' : 'Update Lists'}</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {filterLists.map((list) => (
                <div
                  key={list.id}
                  className="flex items-start justify-between gap-3 p-3 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-bg)]/60"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{list.name}</p>
                    <p className="text-[11px] text-[var(--priva-text-muted)] mt-0.5">
                      {list.description}
                    </p>
                    <p className="text-[10px] text-[var(--priva-text-muted)] mt-1">
                      Rules: {list.ruleCount.toLocaleString()}
                      {list.lastUpdated > 0 &&
                        ` • Updated ${new Date(list.lastUpdated).toLocaleDateString()}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleToggleFilter(list.id, !list.enabled)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold shrink-0 transition-colors ${
                      list.enabled
                        ? 'bg-[#0A84FF] text-white'
                        : 'bg-[var(--priva-surface-elevated)] text-[var(--priva-text-muted)]'
                    }`}
                  >
                    {list.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={(e) => void handleAddCustomFilter(e)} className="pt-2 space-y-2">
              <p className="text-xs font-semibold text-[var(--priva-text-muted)]">
                Add Custom Filter List
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  placeholder="List name"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="flex-1 px-3 py-1.5 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)] focus:outline-none focus:border-purple-500"
                />
                <input
                  type="url"
                  placeholder="https://example.com/filters.txt"
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  className="flex-1 px-3 py-1.5 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)] focus:outline-none focus:border-purple-500"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#0A84FF] hover:bg-[#5AA9FF] text-white flex items-center justify-center gap-1 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </form>
          </section>

          {/* Allowlist & Clear Browsing Data */}
          <div className="space-y-6">
            <section className="p-5 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)] space-y-3">
              <h2 className="text-sm font-bold">Site Allowlist (Shields Off)</h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="https://example.com"
                  value={allowOriginInput}
                  onChange={(e) => setAllowOriginInput(e.target.value)}
                  className="flex-1 px-3 py-1.5 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)] focus:outline-none focus:border-purple-500"
                />
                <button
                  type="button"
                  onClick={() => void handleToggleAllowlist(allowOriginInput)}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#0A84FF] hover:bg-[#5AA9FF] text-white transition-colors"
                >
                  Allow
                </button>
              </div>

              {allowlist.length === 0 ? (
                <p className="text-xs text-[var(--priva-text-muted)]">
                  No sites on allowlist. Shields are active everywhere.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {allowlist.map((origin) => (
                    <div
                      key={origin}
                      className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-[var(--priva-bg)]/60 border border-[var(--priva-border)] text-xs"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Globe className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                        <span className="truncate">{origin}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleToggleAllowlist(origin)}
                        className="text-[var(--priva-text-muted)] hover:text-red-400 p-1"
                        title="Remove from allowlist"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Clear Browsing Data */}
            <section className="p-5 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)] space-y-3">
              <h2 className="text-sm font-bold">Clear Browsing Data</h2>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {(['history', 'cookies', 'cache', 'downloads'] as const).map((key) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 p-2.5 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-bg)]/60 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={clearOpts[key]}
                      onChange={(e) =>
                        setClearOpts((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                      className="accent-[#0A84FF]"
                    />
                    <span className="capitalize">{key}</span>
                  </label>
                ))}
              </div>
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => void handleClearData()}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-red-600/90 hover:bg-red-500 text-white transition-colors"
                >
                  Clear Selected Data
                </button>
                {clearedMsg && (
                  <span className="flex items-center gap-1 text-xs text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {clearedMsg}
                  </span>
                )}
              </div>
            </section>
          </div>
        </div>

        {/* Cookies & Site Data Inspector */}
        <section className="p-5 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Cookie className="w-4 h-4 text-amber-400" />
                Cookies &amp; Site Data Inspector
              </h2>
              <p className="text-[11px] text-[var(--priva-text-muted)] mt-0.5">
                Inspect stored cookies, security flags, and clear cookies per item or domain.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--priva-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={cookieFilter}
                  onChange={(e) => setCookieFilter(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      void loadCookies(cookieFilter);
                    }
                  }}
                  placeholder="Filter domain..."
                  className="pl-8 pr-3 py-1.5 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)] focus:outline-none focus:border-purple-500 w-44"
                />
              </div>
              <button
                type="button"
                onClick={() => void loadCookies(cookieFilter)}
                disabled={loadingCookies}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-purple-600/15 text-purple-400 hover:bg-purple-600/25 disabled:opacity-50 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingCookies ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {cookies.length === 0 ? (
            <p className="text-xs text-[var(--priva-text-muted)]">
              {loadingCookies ? 'Loading cookies...' : 'No cookies match the current filter.'}
            </p>
          ) : (
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[var(--priva-text-muted)] border-b border-[var(--priva-border)]">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Domain</th>
                    <th className="py-2 pr-3 font-medium">Name</th>
                    <th className="py-2 pr-3 font-medium">Flags</th>
                    <th className="py-2 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--priva-border)]">
                  {cookies.slice(0, 100).map((cookie, idx) => (
                    <tr
                      key={`${cookie.domain}-${cookie.name}-${cookie.path}-${idx}`}
                      className="hover:bg-[var(--priva-bg)]/40"
                    >
                      <td className="py-2 pr-3 font-mono text-[11px] truncate max-w-[200px]">
                        {cookie.domain}
                      </td>
                      <td className="py-2 pr-3 font-medium truncate max-w-[180px]" title={cookie.name}>
                        {cookie.name}
                      </td>
                      <td className="py-2 pr-3">
                        <div className="flex items-center gap-1">
                          {cookie.secure && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-400">
                              Secure
                            </span>
                          )}
                          {cookie.httpOnly && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-purple-500/15 text-purple-400">
                              HttpOnly
                            </span>
                          )}
                          {!cookie.secure && !cookie.httpOnly && (
                            <span className="text-[10px] text-[var(--priva-text-muted)]">—</span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleClearDomainCookies(cookie.domain)}
                            title={`Clear all cookies for ${cookie.domain}`}
                            className="px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-[var(--priva-bg)] border border-[var(--priva-border)] text-[var(--priva-text-muted)] hover:text-amber-400 hover:border-amber-500/40 transition-colors"
                          >
                            Clear domain
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRemoveCookie(cookie)}
                            title={`Delete ${cookie.name}`}
                            className="p-1 rounded-lg text-[var(--priva-text-muted)] hover:text-red-400 hover:bg-red-500/10 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Recent Blocked Requests Log */}
        <section className="p-5 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)]">
          <h2 className="text-sm font-bold mb-3">Recent Blocked Requests</h2>
          {!stats || stats.recentBlocked.length === 0 ? (
            <p className="text-xs text-[var(--priva-text-muted)]">
              No blocked requests recorded in this session yet.
            </p>
          ) : (
            <div className="overflow-x-auto max-h-72 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[var(--priva-text-muted)] border-b border-[var(--priva-border)]">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Category</th>
                    <th className="py-2 pr-3 font-medium">Request URL</th>
                    <th className="py-2 pr-3 font-medium">Site</th>
                    <th className="py-2 pr-3 font-medium">Matched rule</th>
                    <th className="py-2 font-medium text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--priva-border)]">
                  {stats.recentBlocked.slice(0, 50).map((item, i) => (
                    <tr key={`${item.timestamp}-${i}`} className="hover:bg-[var(--priva-bg)]/40">
                      <td className="py-2 pr-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                            item.category === 'ad'
                              ? 'bg-purple-600/20 text-purple-400'
                              : item.category === 'tracker'
                              ? 'bg-violet-600/20 text-violet-400'
                              : 'bg-amber-600/20 text-amber-400'
                          }`}
                        >
                          {item.category}
                        </span>
                      </td>
                      <td
                        className="py-2 pr-3 font-mono text-[11px] truncate max-w-[260px]"
                        title={item.url}
                      >
                        {item.url}
                      </td>
                      <td className="py-2 pr-3 text-[var(--priva-text-muted)] truncate max-w-[200px]">
                        {item.siteOrigin}
                      </td>
                      <td
                        className="py-2 pr-3 font-mono text-[11px] text-[var(--priva-text-muted)] truncate max-w-[260px]"
                        title={item.rule ?? (item.category === 'cookie' ? 'Third-party cookie policy' : 'Native filter')}
                      >
                        {item.rule ?? (item.category === 'cookie' ? 'Third-party cookie policy' : 'Native filter')}
                      </td>
                      <td className="py-2 text-right text-[var(--priva-text-muted)]">
                        {new Date(item.timestamp).toLocaleTimeString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default PrivacyDashboardPage;
