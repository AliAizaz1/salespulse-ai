import React from 'react';
import { History, Play, CheckCircle2, ShieldAlert, Clock, ArrowRight, BarChart3, Trash2 } from 'lucide-react';
import { SearchJob } from '../types';

interface SearchHistoryProps {
  searches: SearchJob[];
  onSearchAgain: (job: SearchJob) => void;
  onViewSearch: (searchId: string) => void;
  onDeleteSearch?: (searchId: string) => void;
  onClearAll?: () => void;
}

export const SearchHistory: React.FC<SearchHistoryProps> = ({
  searches,
  onSearchAgain,
  onViewSearch,
  onDeleteSearch,
  onClearAll
}) => {
  const totalSearches = searches.length;
  const totalUnique = searches.reduce((acc, s) => acc + (s.uniqueBusinesses || 0), 0);
  const totalHot = searches.reduce((acc, s) => acc + (s.hotLeadsCount || 0), 0);

  return (
    <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight">
            Search History & Discovery Analytics
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Review previous search campaigns, inspect completed metrics, or re-run a fresh live query.
          </p>
        </div>

        {searches.length > 0 && onClearAll && (
          <button
            onClick={() => {
              if (window.confirm('Are you sure you want to delete ALL search history and saved business data? This action cannot be undone.')) {
                onClearAll();
              }
            }}
            className="px-4 py-2 bg-rose-600/15 hover:bg-rose-600 border border-rose-500/30 hover:border-rose-500 text-rose-300 hover:text-white rounded-xl text-xs font-bold transition-all flex items-center space-x-2 shadow-lg hover:shadow-rose-900/30 shrink-0"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete All History</span>
          </button>
        )}
      </div>

      {/* Aggregate Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl">
          <span className="text-xs font-semibold text-slate-400 block">Total Searches Initiated</span>
          <span className="text-3xl font-black text-white mt-1 block">{totalSearches}</span>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl">
          <span className="text-xs font-semibold text-slate-400 block">Unique Businesses Discovered</span>
          <span className="text-3xl font-black text-emerald-400 mt-1 block">{totalUnique}</span>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl">
          <span className="text-xs font-semibold text-slate-400 block">Total HOT Opportunities</span>
          <span className="text-3xl font-black text-rose-400 mt-1 block">{totalHot}</span>
        </div>
      </div>

      {/* Search History Log Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950 text-slate-400 font-semibold border-b border-slate-800 uppercase tracking-wider text-[11px]">
              <tr>
                <th className="px-4 py-3.5">Search Title & ID</th>
                <th className="px-4 py-3.5">Location</th>
                <th className="px-4 py-3.5">Mode</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Unique Found</th>
                <th className="px-4 py-3.5">HOT Leads</th>
                <th className="px-4 py-3.5">Created At</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-medium">
              {searches.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-500 italic">
                    No historical searches stored yet.
                  </td>
                </tr>
              ) : (
                searches.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-800/50 transition-colors">
                    
                    {/* Title */}
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-white text-sm">{s.businessType}</div>
                      <div className="text-[11px] font-mono text-slate-500">{s.id}</div>
                    </td>

                    {/* Location */}
                    <td className="px-4 py-3.5">
                      <span className="text-slate-300 font-medium">{s.location}</span>
                    </td>

                    {/* Mode */}
                    <td className="px-4 py-3.5">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        s.mode === 'LIVE' ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-500/30' : 'bg-amber-950/60 text-amber-400 border border-amber-500/30'
                      }`}>
                        {s.mode}
                      </span>
                    </td>

                    {/* Status */}
                    <td className="px-4 py-3.5">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                        s.status === 'COMPLETED' ? 'bg-blue-900/40 text-blue-400 border border-blue-500/30' :
                        s.status === 'RUNNING' ? 'bg-emerald-900/40 text-emerald-400 border border-emerald-500/30 animate-pulse' :
                        'bg-amber-900/40 text-amber-400 border border-amber-500/30'
                      }`}>
                        {s.status}
                      </span>
                    </td>

                    {/* Unique Found */}
                    <td className="px-4 py-3.5">
                      <span className="font-mono font-bold text-white">{s.uniqueBusinesses}</span>
                      <span className="text-[11px] text-slate-400 ml-1">/ {s.targetCount}</span>
                    </td>

                    {/* HOT Leads */}
                    <td className="px-4 py-3.5">
                      <span className="font-mono font-bold text-rose-400">
                        {s.hotLeadsCount || 0}
                      </span>
                    </td>

                    {/* Date */}
                    <td className="px-4 py-3.5 text-slate-400 text-[11px] font-mono">
                      {new Date(s.createdAt).toLocaleDateString()} {new Date(s.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3.5 text-right">
                      <div className="flex items-center justify-end space-x-2">
                        <button
                          onClick={() => onViewSearch(s.id)}
                          className="px-3 py-1 bg-blue-600/20 hover:bg-blue-600 border border-blue-500/30 text-blue-300 hover:text-white rounded-lg font-medium text-xs flex items-center space-x-1 transition-all"
                        >
                          <span>Inspect Feed</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>

                        <button
                          onClick={() => onSearchAgain(s)}
                          className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg font-medium text-xs flex items-center space-x-1 transition-all"
                          title="Run search again"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Rerun</span>
                        </button>

                        {onDeleteSearch && (
                          <button
                            onClick={() => onDeleteSearch(s.id)}
                            className="p-1.5 bg-slate-800/50 hover:bg-rose-950/60 border border-slate-700 hover:border-rose-500/40 text-slate-400 hover:text-rose-400 rounded-lg transition-all"
                            title="Delete this search record"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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

    </div>
  );
};
