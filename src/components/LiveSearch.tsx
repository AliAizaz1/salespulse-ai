import React, { useState } from 'react';
import { Radio, Square, Play, Map, Table, Filter, Flame, AlertCircle, CheckCircle2, ShieldAlert, FileText, ArrowRight, Phone, Mail, FileSpreadsheet, Download, UserPlus, UserCheck } from 'lucide-react';
import { SearchJob, BusinessRecord, SearchEvent } from '../types';
import { MapView } from './MapView';

interface LiveSearchProps {
  currentSearch?: SearchJob;
  events: SearchEvent[];
  businesses: BusinessRecord[];
  isSearching: boolean;
  onStopSearch: (searchId: string) => void;
  onResumeSearch?: (searchId: string) => void;
  onSelectBusiness: (b: BusinessRecord) => void;
  onExportData?: (params: { prospectIds?: string[]; filterHotOnly?: boolean; format?: 'xlsx' | 'csv' }) => void;
  onAddToLeads?: (b: BusinessRecord) => void;
  leadProspectIds?: Set<string>;
  leadProspectMap?: Record<string, string>;
  onOpenLead?: (leadId: string) => void;
}

export const LiveSearch: React.FC<LiveSearchProps> = ({
  currentSearch,
  events,
  businesses,
  isSearching,
  onStopSearch,
  onResumeSearch,
  onSelectBusiness,
  onExportData,
  onAddToLeads,
  leadProspectIds = new Set(),
  leadProspectMap,
  onOpenLead
}) => {
  const [viewMode, setViewMode] = useState<'table' | 'map'>('table');
  const [filterPriority, setFilterPriority] = useState<string>('ALL');

  if (!currentSearch) {
    return (
      <div className="max-w-4xl mx-auto py-16 text-center text-slate-400">
        <Radio className="w-12 h-12 text-slate-600 mx-auto mb-4 animate-pulse" />
        <h3 className="text-xl font-bold text-white mb-2">No Active Live Search</h3>
        <p className="text-sm text-slate-500 max-w-md mx-auto mb-6">
          Start a new search to watch live geographic discovery, website crawling, contact verification, and AI opportunity scoring in real time.
        </p>
      </div>
    );
  }

  // Filter businesses
  const filteredBusinesses = businesses.filter(b => {
    if (filterPriority === 'HOT') return b.priority === 'HOT';
    if (filterPriority === 'WARM') return b.priority === 'WARM';
    if (filterPriority === 'LOW') return b.priority === 'LOW';
    return true;
  });

  // Calculate Progress Percentage
  const progressPct = currentSearch.targetCount > 0
    ? Math.min(100, Math.round((currentSearch.uniqueBusinesses / currentSearch.targetCount) * 100))
    : 0;

  return (
    <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 space-y-6">
      
      {/* Top Banner & Search Controls */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 mb-1">
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider ${
                currentSearch.status === 'RUNNING' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 animate-pulse' :
                currentSearch.status === 'COMPLETED' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' :
                currentSearch.status === 'PAUSED' || currentSearch.status === 'STOPPED' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' : 'bg-slate-800 text-slate-400'
              }`}>
                {currentSearch.status}
              </span>
              
              <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                currentSearch.mode === 'LIVE' ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' : 'bg-amber-950 text-amber-400 border border-amber-800'
              }`}>
                {currentSearch.mode} DATA
              </span>
            </div>

            <h2 className="text-2xl font-extrabold text-white tracking-tight">
              {currentSearch.businessType} in {currentSearch.location}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Search ID: <span className="font-mono text-slate-300">{currentSearch.id}</span> • Target: {currentSearch.targetCount} unique records
            </p>
          </div>

          {/* Action & Export Buttons */}
          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            {onExportData && (
              <button
                onClick={() => onExportData({ format: 'xlsx' })}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-emerald-600/20 flex items-center space-x-1.5 transition-all"
                title="Export live search data with Company Name, Website URL, Email & Phone Number"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Export Live Excel (.xlsx)</span>
              </button>
            )}

            {isSearching ? (
              <button
                onClick={() => onStopSearch(currentSearch.id)}
                className="px-4 py-2 bg-rose-600/90 hover:bg-rose-600 text-white font-bold text-xs rounded-xl shadow-lg shadow-rose-600/20 flex items-center justify-center space-x-2 transition-all"
              >
                <Square className="w-4 h-4 fill-current" />
                <span>Stop Search</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                {onResumeSearch && (currentSearch.status === 'PAUSED' || (currentSearch.status === 'STOPPED' && currentSearch.uniqueBusinesses < currentSearch.targetCount)) && (
                  <button
                    onClick={() => onResumeSearch(currentSearch.id)}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-blue-600/25 flex items-center space-x-1.5 transition-all"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Resume Search</span>
                  </button>
                )}
                <div className="text-xs text-slate-400 flex items-center space-x-1.5 bg-slate-950 px-3 py-2 rounded-lg border border-slate-800">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>{currentSearch.completionReason || 'Search Finished'}</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Live Progress Bar */}
        <div className="mt-6 space-y-2">
          <div className="flex justify-between items-center text-xs font-semibold">
            <span className="text-slate-300">Target Progress ({progressPct}%)</span>
            <span className="text-slate-400 font-mono">{currentSearch.uniqueBusinesses} / {currentSearch.targetCount} unique businesses</span>
          </div>
          <div className="w-full h-3 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
            <div
              className="h-full bg-gradient-to-r from-blue-600 via-emerald-500 to-indigo-500 transition-all duration-300 rounded-full"
              style={{ width: `${progressPct}%` }}
            ></div>
          </div>
        </div>
      </div>

      {/* Counters Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        
        <div className="bg-slate-900 border border-slate-800 p-3.5 rounded-xl">
          <span className="text-xs text-slate-400 block font-medium">Discovered</span>
          <span className="text-xl font-extrabold text-white mt-1 block">{currentSearch.totalDiscovered}</span>
          <span className="text-[10px] text-slate-500 block mt-1">Raw provider records</span>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-3.5 rounded-xl">
          <span className="text-xs text-slate-400 block font-medium">Unique Businesses</span>
          <span className="text-xl font-extrabold text-emerald-400 mt-1 block">{currentSearch.uniqueBusinesses}</span>
          <span className="text-[10px] text-slate-500 block mt-1">Passed deduplication</span>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-3.5 rounded-xl">
          <span className="text-xs text-slate-400 block font-medium">Duplicates Filtered</span>
          <span className="text-xl font-extrabold text-amber-400 mt-1 block">{currentSearch.duplicatesRemoved}</span>
          <span className="text-[10px] text-slate-500 block mt-1">Phone/Domain matches</span>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-3.5 rounded-xl">
          <span className="text-xs text-slate-400 block font-medium">Active Websites</span>
          <span className="text-xl font-extrabold text-blue-400 mt-1 block">{currentSearch.websitesFound}</span>
          <span className="text-[10px] text-slate-500 block mt-1">Crawled & analyzed</span>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-3.5 rounded-xl">
          <span className="text-xs text-slate-400 block font-medium">Public Emails</span>
          <span className="text-xl font-extrabold text-indigo-400 mt-1 block">{currentSearch.publicEmailsFound}</span>
          <span className="text-[10px] text-slate-500 block mt-1">MX DNS verified</span>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-3.5 rounded-xl">
          <span className="text-xs text-slate-400 block font-medium">Scraped Phones</span>
          <span className="text-xl font-extrabold text-cyan-400 mt-1 block">{currentSearch.publicPhonesFound || 0}</span>
          <span className="text-[10px] text-slate-500 block mt-1">Scraped & extracted</span>
        </div>

        <div className="bg-slate-900 border border-rose-950/80 p-3.5 rounded-xl bg-gradient-to-b from-slate-900 to-rose-950/20">
          <span className="text-xs text-rose-400 block font-medium flex items-center space-x-1">
            <Flame className="w-3.5 h-3.5 fill-current text-rose-500" />
            <span>HOT Prospects</span>
          </span>
          <span className="text-xl font-extrabold text-rose-400 mt-1 block">{currentSearch.hotLeadsCount}</span>
          <span className="text-[10px] text-rose-300/70 block mt-1">Score ≥ 80/100</span>
        </div>

      </div>

      {/* Live SSE Event Terminal Log */}
      <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 font-mono text-xs shadow-inner">
        <div className="flex items-center justify-between pb-2 border-b border-slate-800 mb-3 text-slate-400 font-sans">
          <div className="flex items-center space-x-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="font-semibold text-white">Live Search Event Feed</span>
          </div>
          <span>Showing latest events</span>
        </div>

        <div className="h-32 overflow-y-auto space-y-1.5 scrollbar-thin pr-2">
          {events.length === 0 ? (
            <div className="text-slate-600 italic">Waiting for search events...</div>
          ) : (
            events.slice(-15).map((evt) => (
              <div key={evt.id} className="flex items-start space-x-2 text-[11px] leading-relaxed">
                <span className="text-slate-600 shrink-0">[{new Date(evt.timestamp).toLocaleTimeString()}]</span>
                <span className={`shrink-0 font-bold ${
                  evt.type === 'business_found' ? 'text-emerald-400' :
                  evt.type === 'business_deduplicated' ? 'text-amber-400' :
                  evt.type === 'contact_found' ? 'text-indigo-400' :
                  evt.type === 'lead_scored' ? 'text-rose-400' : 'text-blue-400'
                }`}>
                  [{evt.type.toUpperCase()}]
                </span>
                <span className="text-slate-300">{evt.message}</span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* View Toggle Bar (Table vs Map) */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pt-2">
        <div className="flex items-center space-x-2">
          <button
            onClick={() => setViewMode('table')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-all ${
              viewMode === 'table' ? 'bg-blue-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white'
            }`}
          >
            <Table className="w-4 h-4" />
            <span>Results Table ({filteredBusinesses.length})</span>
          </button>

          <button
            onClick={() => setViewMode('map')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-all ${
              viewMode === 'map' ? 'bg-blue-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white'
            }`}
          >
            <Map className="w-4 h-4" />
            <span>Live Map View</span>
          </button>
        </div>

        {/* Priority Filter & Export Actions */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center space-x-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-xs text-slate-400">Priority:</span>
            {['ALL', 'HOT', 'WARM', 'LOW'].map((p) => (
              <button
                key={p}
                onClick={() => setFilterPriority(p)}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-all ${
                  filterPriority === p ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          {onExportData && (
            <div className="flex items-center space-x-1.5 border-l border-slate-800 pl-3">
              <button
                onClick={() => onExportData({ format: 'xlsx' })}
                className="px-3 py-1 bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-xs rounded-lg flex items-center space-x-1 transition-all"
                title="Export company name, website url, email, and phone number in Excel format"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Export Excel</span>
              </button>

              <button
                onClick={() => onExportData({ format: 'csv' })}
                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium text-xs rounded-lg flex items-center space-x-1 transition-all"
                title="Export CSV"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Map View Mode */}
      {viewMode === 'map' && (
        <MapView businesses={filteredBusinesses} onSelectBusiness={onSelectBusiness} />
      )}

      {/* Results Table Mode */}
      {viewMode === 'table' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-950 text-slate-400 font-semibold border-b border-slate-800 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="px-4 py-3">Business</th>
                  <th className="px-4 py-3">City / State</th>
                  <th className="px-4 py-3">Rating & Reviews</th>
                  <th className="px-4 py-3">Website & Status</th>
                  <th className="px-4 py-3">Website Score</th>
                  <th className="px-4 py-3">Opportunity Score</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Contact (Email & Phone)</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-medium">
                {filteredBusinesses.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-500 italic">
                      No businesses discovered yet. Results will populate here in real time...
                    </td>
                  </tr>
                ) : (
                  filteredBusinesses.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-800/50 transition-colors">
                      
                      {/* Name */}
                      <td className="px-4 py-3">
                        <div className="font-bold text-white text-sm">{b.name}</div>
                        <div className="text-[11px] text-slate-400">{b.category}</div>
                      </td>

                      {/* City */}
                      <td className="px-4 py-3">
                        <span className="text-slate-300">{b.city}, {b.state}</span>
                      </td>

                      {/* Rating */}
                      <td className="px-4 py-3">
                        <div className="flex items-center space-x-1 text-amber-400 font-bold">
                          <span>★ {b.rating}</span>
                          <span className="text-slate-400 font-normal">({b.reviewCount})</span>
                        </div>
                      </td>

                      {/* Website */}
                      <td className="px-4 py-3">
                        {b.website ? (
                          <a
                            href={b.website}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-400 hover:underline truncate max-w-[140px] block"
                          >
                            {b.website.replace(/^https?:\/\//, '')}
                          </a>
                        ) : (
                          <span className="text-slate-500 text-xs italic">No website detected</span>
                        )}
                      </td>

                      {/* Website Score */}
                      <td className="px-4 py-3">
                        <div className="flex items-center space-x-1.5">
                          <div className={`w-2.5 h-2.5 rounded-full ${
                            b.websiteScore >= 70 ? 'bg-emerald-400' :
                            b.websiteScore >= 40 ? 'bg-amber-400' : 'bg-rose-400'
                          }`} />
                          <span className="font-mono font-bold text-white">{b.websiteScore}/100</span>
                        </div>
                      </td>

                      {/* Opportunity Score */}
                      <td className="px-4 py-3">
                        <div className="flex items-center space-x-1.5">
                          <span className="font-mono font-black text-white">{b.opportunityScore}/100</span>
                          {b.googleMismatchLevel === 'VERY HIGH' && (
                            <span className="text-[9px] font-bold bg-rose-500/20 text-rose-400 px-1.5 py-0.5 rounded border border-rose-500/30">
                              MISMATCH
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Priority */}
                      <td className="px-4 py-3">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase ${
                          b.priority === 'HOT' ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' :
                          b.priority === 'WARM' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' : 'bg-slate-800 text-slate-400'
                        }`}>
                          {b.priority}
                        </span>
                      </td>

                      {/* Contact */}
                      <td className="px-4 py-3 space-y-1">
                        {b.phone && (
                          <div className="flex items-center space-x-1.5 text-xs text-slate-300">
                            <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{b.phone}</span>
                          </div>
                        )}
                        {b.publicEmail && (
                          <div className="flex items-center space-x-1.5 text-xs text-indigo-300">
                            <Mail className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                            <span className="truncate max-w-[130px]">{b.publicEmail}</span>
                          </div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end space-x-2">
                          {onAddToLeads && (
                            leadProspectIds?.has(b.id) || (b.providerPlaceId && leadProspectIds?.has(b.providerPlaceId)) ? (
                              <button
                                onClick={() => {
                                  const leadId = leadProspectMap?.[b.id] || (b.providerPlaceId && leadProspectMap?.[b.providerPlaceId]);
                                  if (leadId && onOpenLead) onOpenLead(leadId);
                                }}
                                className="px-2.5 py-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded text-xs font-semibold flex items-center space-x-1 transition-all"
                                title="Prospect saved in CRM Leads. Click to view in Leads."
                              >
                                <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                                <span>In CRM</span>
                              </button>
                            ) : (
                              <button
                                onClick={() => onAddToLeads(b)}
                                className="px-2.5 py-1 bg-blue-600/20 hover:bg-blue-600 text-blue-300 hover:text-white border border-blue-500/30 rounded text-xs font-semibold flex items-center space-x-1 transition-all"
                                title="Add to Leads CRM"
                              >
                                <UserPlus className="w-3.5 h-3.5" />
                                <span>Add to CRM</span>
                              </button>
                            )
                          )}
                          <button
                            onClick={() => onSelectBusiness(b)}
                            className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded text-xs font-semibold transition-all"
                          >
                            Details
                          </button>
                        </div>
                      </td>

                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

    </div>
  );
};
