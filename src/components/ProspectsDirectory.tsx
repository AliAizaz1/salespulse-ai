import React, { useState } from 'react';
import { Search, Download, Filter, Flame, CheckCircle2, ChevronLeft, ChevronRight, ExternalLink, Phone, Mail, FileSpreadsheet, UserPlus, UserCheck, PhoneCall } from 'lucide-react';
import { BusinessRecord } from '../types';
import { trackEvent } from '../utils/analytics';

interface ProspectsDirectoryProps {
  prospects: BusinessRecord[];
  onSelectBusiness: (b: BusinessRecord) => void;
  onExportCsv: (params: { prospectIds?: string[]; filterHotOnly?: boolean; format?: 'xlsx' | 'csv' }) => void;
  onAddToLeads: (b: BusinessRecord) => void;
  leadProspectIds: Set<string>;
  leadProspectMap?: Record<string, string>;
  onOpenLead?: (leadId: string) => void;
}

export const ProspectsDirectory: React.FC<ProspectsDirectoryProps> = ({
  prospects,
  onSelectBusiness,
  onExportCsv,
  onAddToLeads,
  leadProspectIds,
  leadProspectMap,
  onOpenLead
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [websiteFilter, setWebsiteFilter] = useState('ALL');
  const [emailFilter, setEmailFilter] = useState('ALL');
  const [phoneFilter, setPhoneFilter] = useState('ALL');
  const [modeFilter, setModeFilter] = useState('ALL');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(1);

  const pageSize = 15;

  // Filter prospects
  const filtered = prospects.filter(b => {
    // Search query
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      const matchName = b.name.toLowerCase().includes(q);
      const matchCity = b.city.toLowerCase().includes(q);
      const matchCategory = b.category.toLowerCase().includes(q);
      const matchPhone = b.phone && b.phone.includes(q);
      const matchEmail = b.publicEmail && b.publicEmail.toLowerCase().includes(q);
      if (!matchName && !matchCity && !matchCategory && !matchPhone && !matchEmail) return false;
    }

    // Priority
    if (priorityFilter !== 'ALL' && b.priority !== priorityFilter) return false;

    // Website Filter
    if (websiteFilter === 'ACTIVE' && b.websiteStatus !== 'ACTIVE') return false;
    if (websiteFilter === 'NO_WEBSITE' && b.websiteStatus !== 'NO_WEBSITE') return false;

    // Email Filter
    if (emailFilter === 'AVAILABLE' && !b.publicEmail) return false;
    if (emailFilter === 'VERIFIED' && (!b.publicEmail || !b.mxVerified)) return false;

    // Phone Filter
    if (phoneFilter === 'AVAILABLE' && !b.phone) return false;

    // Mode Filter
    if (modeFilter !== 'ALL' && b.mode !== modeFilter) return false;

    return true;
  });

  const totalPages = Math.ceil(filtered.length / pageSize) || 1;
  const paginated = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const toggleSelectAll = () => {
    if (selectedIds.length === paginated.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(paginated.map(b => b.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter(i => i !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  return (
    <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 space-y-6">
      
      {/* Header & Export Actions Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight">
            Prospects Intelligence Directory
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Search, filter, and export discovered business leads across all searches. Total records: <span className="text-white font-semibold">{prospects.length}</span>
          </p>
        </div>

        {/* Bulk Export Buttons (Excel & CSV) */}
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {selectedIds.length > 0 && (
            <button
              onClick={() => onExportCsv({ prospectIds: selectedIds, format: 'xlsx' })}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-md flex items-center space-x-1.5 transition-all"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Export Selected Excel ({selectedIds.length})</span>
            </button>
          )}

          <button
            onClick={() => onExportCsv({ filterHotOnly: true, format: 'xlsx' })}
            className="px-3.5 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl shadow-md flex items-center space-x-1.5 transition-all"
          >
            <Flame className="w-4 h-4 fill-current text-white" />
            <span>Export HOT Leads (Excel .xlsx)</span>
          </button>

          <button
            onClick={() => onExportCsv({ format: 'xlsx' })}
            className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl shadow-md flex items-center space-x-1.5 transition-all"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Export Bulk Excel (.xlsx)</span>
          </button>

          <button
            onClick={() => onExportCsv({ format: 'csv' })}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs rounded-xl shadow-md flex items-center space-x-1 transition-all"
            title="Download CSV Format"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar Card */}
      <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl space-y-4 shadow-xl">
        
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          
          {/* Free Text Search */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search name, phone, city..."
              className="w-full pl-9 pr-3 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          {/* Priority Filter */}
          <div>
            <select
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value);
                trackEvent('table_filtered', { table: 'prospects', filter: 'priority', value: e.target.value }, 'prospects');
              }}
              className="w-full px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-blue-500"
            >
              <option value="ALL">Priority: All Leads</option>
              <option value="HOT">Priority: 🔥 HOT Leads (Score ≥ 80)</option>
              <option value="WARM">Priority: ⚡ WARM Leads (60 - 79)</option>
              <option value="LOW">Priority: 🔹 LOW Opportunity</option>
            </select>
          </div>

          {/* Website Filter */}
          <div>
            <select
              value={websiteFilter}
              onChange={(e) => {
                setWebsiteFilter(e.target.value);
                trackEvent('table_filtered', { table: 'prospects', filter: 'website', value: e.target.value }, 'prospects');
              }}
              className="w-full px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-blue-500"
            >
              <option value="ALL">Website: All</option>
              <option value="ACTIVE">Website: Active Website</option>
              <option value="NO_WEBSITE">Website: No Website</option>
            </select>
          </div>

          {/* Email Filter */}
          <div>
            <select
              value={emailFilter}
              onChange={(e) => setEmailFilter(e.target.value)}
              className="w-full px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-blue-500"
            >
              <option value="ALL">Email: All</option>
              <option value="AVAILABLE">Email: Public Email Available</option>
              <option value="VERIFIED">Email: MX Verified Only</option>
            </select>
          </div>

          {/* Phone Filter */}
          <div>
            <select
              value={phoneFilter}
              onChange={(e) => setPhoneFilter(e.target.value)}
              className="w-full px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-blue-500"
            >
              <option value="ALL">Phone: All</option>
              <option value="AVAILABLE">Phone: Scraped Phone Available</option>
            </select>
          </div>

          {/* Data Source Mode Badge Filter */}
          <div>
            <select
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value)}
              className="w-full px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-blue-500"
            >
              <option value="ALL">Badge: All Records</option>
              <option value="LIVE">Badge: LIVE Search Only</option>
              <option value="DEMO">Badge: DEMO Mode Only</option>
            </select>
          </div>

        </div>

      </div>

      {/* Main Prospects Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950 text-slate-400 font-semibold border-b border-slate-800 uppercase tracking-wider text-[11px]">
              <tr>
                <th className="p-4 w-10">
                  <input
                    type="checkbox"
                    checked={selectedIds.length === paginated.length && paginated.length > 0}
                    onChange={toggleSelectAll}
                    className="rounded bg-slate-900 border-slate-700 text-blue-600 focus:ring-0"
                  />
                </th>
                <th className="px-4 py-3">Business Name & Category</th>
                <th className="px-4 py-3">City / State</th>
                <th className="px-4 py-3">Rating & Reviews</th>
                <th className="px-4 py-3">Contact (Email & Phone)</th>
                <th className="px-4 py-3">Website Score</th>
                <th className="px-4 py-3">Opportunity</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Badge</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-medium ph-mask">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center text-slate-500 italic">
                    No prospects match the selected filter criteria.
                  </td>
                </tr>
              ) : (
                paginated.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-800/50 transition-colors">
                    
                    {/* Checkbox */}
                    <td className="p-4">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(b.id)}
                        onChange={() => toggleSelectOne(b.id)}
                        className="rounded bg-slate-900 border-slate-700 text-blue-600 focus:ring-0"
                      />
                    </td>

                    {/* Name */}
                    <td className="px-4 py-3">
                      <div className="font-bold text-white text-sm">{b.name}</div>
                      <div className="text-[11px] text-slate-400">{b.category}</div>
                    </td>

                    {/* Location */}
                    <td className="px-4 py-3">
                      <span className="text-slate-300">{b.city}, {b.state}</span>
                    </td>

                    {/* Rating */}
                    <td className="px-4 py-3">
                      <div className="flex items-center space-x-1 font-bold text-amber-400">
                        <span>★ {b.rating}</span>
                        <span className="text-slate-400 font-normal">({b.reviewCount})</span>
                      </div>
                    </td>

                    {/* Email & Phone Contact */}
                    <td className="px-4 py-3 space-y-1">
                      {b.publicEmail ? (
                        <div className="flex items-center space-x-1.5 text-slate-200">
                          <Mail className="w-3 h-3 text-indigo-400 shrink-0" />
                          <span className="truncate max-w-[130px] font-mono text-[11px]">{b.publicEmail}</span>
                        </div>
                      ) : (
                        <div className="text-slate-600 italic text-[10px]">No Email</div>
                      )}
                      {b.phone ? (
                        <div className="flex items-center space-x-1.5 text-cyan-300 font-mono text-[11px]">
                          <Phone className="w-3 h-3 text-cyan-400 shrink-0" />
                          <span>{b.phone}</span>
                        </div>
                      ) : (
                        <div className="text-slate-600 italic text-[10px]">No Phone</div>
                      )}
                    </td>

                    {/* Website Score */}
                    <td className="px-4 py-3">
                      {b.website ? (
                        <a
                          href={b.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-400 hover:underline truncate max-w-[130px] block text-xs mb-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {b.website.replace(/^https?:\/\//, '')}
                        </a>
                      ) : (
                        <span className="text-slate-500 text-xs italic block mb-1">No Website</span>
                      )}
                      <div className="font-bold text-slate-200 text-xs">{b.websiteScore}/100</div>
                      <span className={`text-[10px] font-semibold block ${
                        b.websiteStatus === 'ACTIVE' ? 'text-emerald-400' : 'text-amber-400'
                      }`}>
                        {b.websiteStatus}
                      </span>
                    </td>

                    {/* Opportunity Score */}
                    <td className="px-4 py-3">
                      <div className="flex items-center space-x-1.5">
                        <span className="font-extrabold text-white text-sm">{b.opportunityScore}</span>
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

                    {/* Badge */}
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                        b.mode === 'LIVE' ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' : 'bg-amber-950 text-amber-400 border border-amber-800'
                      }`}>
                        {b.mode}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end space-x-2">
                        {leadProspectIds.has(b.id) || (b.providerPlaceId && leadProspectIds.has(b.providerPlaceId)) ? (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              const leadId = leadProspectMap?.[b.id] || (b.providerPlaceId && leadProspectMap?.[b.providerPlaceId]);
                              if (leadId && onOpenLead) {
                                onOpenLead(leadId);
                              }
                            }}
                            className="px-2.5 py-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded text-xs font-semibold flex items-center space-x-1 transition-all"
                            title="Prospect saved in CRM Leads. Click to view in Leads."
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Added to Leads</span>
                          </button>
                        ) : (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onAddToLeads(b);
                            }}
                            className="px-2.5 py-1 bg-blue-600/20 hover:bg-blue-600 text-blue-300 hover:text-white border border-blue-500/30 rounded text-xs font-semibold flex items-center space-x-1 transition-all"
                            title="Add this business to Leads CRM"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>Add to Leads</span>
                          </button>
                        )}

                        <button
                          onClick={() => onSelectBusiness(b)}
                          className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded text-xs font-semibold transition-all"
                        >
                          View Pitch
                        </button>
                      </div>
                    </td>

                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        <div className="p-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <div>
            Showing <span className="text-white font-semibold">{(currentPage - 1) * pageSize + 1}</span> to <span className="text-white font-semibold">{Math.min(currentPage * pageSize, filtered.length)}</span> of <span className="text-white font-semibold">{filtered.length}</span> prospects
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => {
                const next = Math.max(1, currentPage - 1);
                setCurrentPage(next);
                trackEvent('table_paginated', { table: 'prospects', page: next }, 'prospects');
              }}
              disabled={currentPage === 1}
              className="p-1.5 rounded-lg border border-slate-800 hover:bg-slate-800 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="font-semibold text-slate-200">{currentPage} / {totalPages}</span>

            <button
              onClick={() => {
                const next = Math.min(totalPages, currentPage + 1);
                setCurrentPage(next);
                trackEvent('table_paginated', { table: 'prospects', page: next }, 'prospects');
              }}
              disabled={currentPage === totalPages}
              className="p-1.5 rounded-lg border border-slate-800 hover:bg-slate-800 disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

    </div>
  );
};