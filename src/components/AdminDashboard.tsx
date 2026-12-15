import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Users,
  Activity,
  Monitor,
  Globe,
  Search,
  FileSpreadsheet,
  Download,
  RefreshCw,
  ExternalLink,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Eye,
  X
} from 'lucide-react';
import { apiFetch } from '../utils/apiClient';

interface BreakdownItem {
  name: string;
  count: number;
}

interface AdminSessionRow {
  sessionId: string;
  userId: string;
  isAnonymous: boolean;
  posthogSessionId?: string;
  deviceType: string;
  browser: string;
  os: string;
  approxCountry?: string;
  approxCity?: string;
  startedAt: string;
  lastSeenAt: string;
  pageViews: number;
  clicks: number;
  searchesCount: number;
  exportsCount: number;
  replayUrl: string | null;
}

interface AdminOverview {
  visitors: {
    totalVisitors: number;
    activeSessions: number;
    totalSessions: number;
    newVisitors: number;
    returningVisitors: number;
  };
  devices: BreakdownItem[];
  browsers: BreakdownItem[];
  operatingSystems: BreakdownItem[];
  locations: BreakdownItem[];
  topFeatures: BreakdownItem[];
  topNiches: BreakdownItem[];
  topSearchedLocations: BreakdownItem[];
  scraping: {
    totalJobs: number;
    successfulJobs: number;
    failedJobs: number;
    pausedOrStoppedJobs: number;
    avgResultsPerJob: number;
    totalBusinessesReturned: number;
  };
  exports: {
    total: number;
    csv: number;
    xlsx: number;
  };
  posthogConfigured: boolean;
  recentSessions: AdminSessionRow[];
}

interface SessionEventRow {
  id: string;
  eventName: string;
  tabName?: string;
  metadata?: Record<string, any>;
  createdAt: string;
}

export const AdminDashboard: React.FC = () => {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedSession, setSelectedSession] = useState<AdminSessionRow | null>(null);
  const [timeline, setTimeline] = useState<SessionEventRow[]>([]);
  const [loadingTimeline, setLoadingTimeline] = useState(false);

  const loadOverview = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch('/api/admin/overview');
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || `HTTP ${res.status}`);
      }
      const data = await res.json();
      setOverview(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to load admin analytics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const handleOpenTimeline = async (sess: AdminSessionRow) => {
    setSelectedSession(sess);
    setLoadingTimeline(true);
    try {
      const res = await apiFetch(`/api/admin/sessions/${encodeURIComponent(sess.sessionId)}`);
      if (res.ok) {
        setTimeline(await res.json());
      } else {
        setTimeline([]);
      }
    } catch {
      setTimeline([]);
    } finally {
      setLoadingTimeline(false);
    }
  };

  const handleDownloadBackup = async () => {
    const res = await apiFetch('/api/admin/backup');
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `salespulse_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !overview) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-16 text-center text-slate-400">
        <RefreshCw className="w-7 h-7 animate-spin mx-auto mb-3 text-blue-500" />
        <p className="text-sm font-semibold">Loading Private Admin Analytics...</p>
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        <div className="bg-rose-950/40 border border-rose-500/40 rounded-2xl p-6 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-rose-400 mx-auto" />
          <h2 className="text-lg font-bold text-white">Admin Analytics Unavailable</h2>
          <p className="text-xs text-rose-200">{error || 'Unauthorized'}</p>
          <button
            onClick={loadOverview}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const renderBreakdownCard = (title: string, items: BreakdownItem[], icon: React.ReactNode) => (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
      <div className="flex items-center space-x-2 text-xs font-bold text-slate-300 uppercase tracking-wider">
        {icon}
        <span>{title}</span>
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-slate-500 italic">No activity recorded yet.</p>
      ) : (
        <div className="space-y-2">
          {items.slice(0, 6).map(item => (
            <div key={item.name} className="flex items-center justify-between text-xs">
              <span className="text-slate-300 truncate max-w-[180px]">{item.name}</span>
              <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-blue-300 font-mono font-bold">
                {item.count}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 ph-no-capture">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <ShieldCheck className="w-6 h-6 text-blue-400" />
            <h1 className="text-2xl font-bold text-white tracking-tight">Private Admin Analytics</h1>
            <span className="px-2 py-0.5 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-300 text-[10px] font-bold uppercase">
              Admin Only
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Monitor anonymous visitors, device/browser stats, scraper performance, exports, and masked PostHog session replays.
          </p>
        </div>

        <div className="flex items-center space-x-2.5">
          <button
            onClick={handleDownloadBackup}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 rounded-xl text-xs font-semibold flex items-center space-x-1.5"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>DB Backup (.json)</span>
          </button>
          <button
            onClick={loadOverview}
            className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-lg shadow-blue-600/25"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Top KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase">
            <span>Total Visitors</span>
            <Users className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl font-extrabold text-white mt-2">{overview.visitors.totalVisitors}</div>
          <div className="text-[10px] text-slate-400 mt-1">
            {overview.visitors.newVisitors} new • {overview.visitors.returningVisitors} returning
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase">
            <span>Active (15m)</span>
            <Activity className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-400 mt-2">{overview.visitors.activeSessions}</div>
          <div className="text-[10px] text-slate-400 mt-1">
            {overview.visitors.totalSessions} total sessions
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase">
            <span>Scrape Jobs</span>
            <Search className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-2xl font-extrabold text-white mt-2">{overview.scraping.totalJobs}</div>
          <div className="text-[10px] text-emerald-400 mt-1">
            {overview.scraping.successfulJobs} ok • {overview.scraping.failedJobs} failed
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase">
            <span>Avg Results</span>
            <CheckCircle2 className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-extrabold text-cyan-300 mt-2">{overview.scraping.avgResultsPerJob}</div>
          <div className="text-[10px] text-slate-400 mt-1">
            {overview.scraping.totalBusinessesReturned} total scraped
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase">
            <span>Excel Exports</span>
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-extrabold text-white mt-2">{overview.exports.xlsx}</div>
          <div className="text-[10px] text-slate-400 mt-1">.xlsx downloads</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase">
            <span>CSV Exports</span>
            <Download className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-extrabold text-white mt-2">{overview.exports.csv}</div>
          <div className="text-[10px] text-slate-400 mt-1">.csv downloads</div>
        </div>
      </div>

      {/* Breakdown Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {renderBreakdownCard('Devices & Browsers', [...overview.devices, ...overview.browsers].slice(0, 6), <Monitor className="w-4 h-4 text-blue-400" />)}
        {renderBreakdownCard('Approx Visitor Locations', overview.locations, <Globe className="w-4 h-4 text-emerald-400" />)}
        {renderBreakdownCard('Most Used Features', overview.topFeatures, <Activity className="w-4 h-4 text-indigo-400" />)}
        {renderBreakdownCard('Top Searched Niches', overview.topNiches, <Search className="w-4 h-4 text-amber-400" />)}
        {renderBreakdownCard('Top US Cities & States', overview.topSearchedLocations, <Globe className="w-4 h-4 text-cyan-400" />)}
        {renderBreakdownCard('Operating Systems', overview.operatingSystems, <Monitor className="w-4 h-4 text-slate-400" />)}
      </div>

      {/* Visitor Sessions & Replay Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="px-5 py-4 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-white">Recent Visitor Sessions &amp; Masked Replays</h2>
            <p className="text-[11px] text-slate-400">
              Click any session to inspect its exact event timeline or open its privacy-masked PostHog Session Replay.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-950 border-b border-slate-800 text-slate-400 text-[11px] uppercase">
                <th className="py-3 px-4">Visitor / Type</th>
                <th className="py-3 px-4">Device / Browser / OS</th>
                <th className="py-3 px-4">Approx Location</th>
                <th className="py-3 px-4">Activity</th>
                <th className="py-3 px-4">Last Seen</th>
                <th className="py-3 px-4 text-right">Timeline &amp; Replay</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {overview.recentSessions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No visitor sessions recorded yet.
                  </td>
                </tr>
              ) : (
                overview.recentSessions.map(sess => (
                  <tr key={sess.sessionId} className="hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <div className="font-mono text-white text-[11px]">{sess.userId.slice(0, 14)}...</div>
                      <span className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        sess.isAnonymous ? 'bg-slate-800 text-slate-300' : 'bg-blue-500/20 text-blue-300'
                      }`}>
                        {sess.isAnonymous ? 'Anonymous' : 'Admin / Signed'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-300">
                      {sess.deviceType} • {sess.browser} • {sess.os}
                    </td>
                    <td className="py-3 px-4 text-slate-400">
                      {[sess.approxCity, sess.approxCountry].filter(Boolean).join(', ') || 'Unknown'}
                    </td>
                    <td className="py-3 px-4 text-slate-300 font-mono text-[11px]">
                      {sess.pageViews} views • {sess.searchesCount} searches • {sess.exportsCount} exports
                    </td>
                    <td className="py-3 px-4 text-slate-400 font-mono text-[11px]">
                      {new Date(sess.lastSeenAt).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end space-x-2">
                        <button
                          onClick={() => handleOpenTimeline(sess)}
                          className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-[11px] font-semibold inline-flex items-center space-x-1"
                        >
                          <Eye className="w-3 h-3 text-blue-400" />
                          <span>Timeline</span>
                        </button>
                        {sess.replayUrl && (
                          <a
                            href={sess.replayUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 bg-indigo-600/20 hover:bg-indigo-600 border border-indigo-500/30 text-indigo-300 hover:text-white rounded-lg text-[11px] font-bold inline-flex items-center space-x-1"
                          >
                            <span>Replay</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Session Timeline Modal */}
      {selectedSession && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">Session Activity Timeline</h3>
                <p className="text-[11px] text-slate-400 font-mono">{selectedSession.sessionId}</p>
              </div>
              <button
                onClick={() => setSelectedSession(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
              {loadingTimeline ? (
                <p className="text-xs text-slate-400 text-center py-8">Loading timeline...</p>
              ) : timeline.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">No events recorded for this session.</p>
              ) : (
                timeline.map(evt => (
                  <div key={evt.id} className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-blue-300">{evt.eventName}</span>
                      <span className="text-[10px] text-slate-500 font-mono flex items-center space-x-1">
                        <Clock className="w-3 h-3" />
                        <span>{new Date(evt.createdAt).toLocaleTimeString()}</span>
                      </span>
                    </div>
                    {evt.tabName && (
                      <div className="text-[11px] text-slate-400 mt-0.5">Tab: {evt.tabName}</div>
                    )}
                    {evt.metadata && Object.keys(evt.metadata).length > 0 && (
                      <pre className="mt-1.5 text-[10px] text-slate-300 bg-slate-900/80 rounded p-2 overflow-x-auto">
                        {JSON.stringify(evt.metadata, null, 2)}
                      </pre>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
