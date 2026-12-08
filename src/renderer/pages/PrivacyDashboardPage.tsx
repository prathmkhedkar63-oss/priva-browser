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
} from 'lucide-react';
import type { FilterListInfo, PrivacyStats } from '../../shared/types';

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

  useEffect(() => {
    void window.priva.privacy.getStats().then(setStats).catch(() => {});
    void window.priva.privacy.getFilterLists().then(setFilterLists).catch(() => {});
    void window.priva.privacy.getAllowlist().then(setAllowlist).catch(() => {});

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
  };

  return (
    <div className="h-full w-full overflow-y-auto bg-[var(--priva-bg)] text-[var(--priva-text)] p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#7C3AED] to-[#A855F7] flex items-center justify-center shadow-lg shadow-purple-500/20">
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
                        ? 'bg-[#7C3AED] text-white'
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
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#7C3AED] hover:bg-[#A855F7] text-white flex items-center justify-center gap-1 transition-colors"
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
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#7C3AED] hover:bg-[#A855F7] text-white transition-colors"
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
                      className="accent-[#7C3AED]"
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
                    <th className="py-2 pr-3 font-medium">Domain</th>
                    <th className="py-2 pr-3 font-medium">Site</th>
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
                      <td className="py-2 pr-3 font-mono text-[11px] truncate max-w-[200px]">
                        {item.domain}
                      </td>
                      <td className="py-2 pr-3 text-[var(--priva-text-muted)] truncate max-w-[200px]">
                        {item.siteOrigin}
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
