import React, { useState, useMemo } from 'react';
import { 
  X, 
  RotateCcw, 
  Trash2, 
  Search, 
  Phone, 
  Globe, 
  Calendar, 
  Clock, 
  MessageSquare, 
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { DeletedLeadRecord, LeadStatus } from '../types';

interface DeletedLeadsModalProps {
  isOpen: boolean;
  onClose: () => void;
  deletedLeads: DeletedLeadRecord[];
  onRestoreLead: (leadId: string) => Promise<void>;
  onRestoreAll: () => Promise<void>;
  onPermanentDelete: (leadId: string) => Promise<void>;
  onEmptyBin: () => Promise<void>;
  onRefresh?: () => void;
}

export const DeletedLeadsModal: React.FC<DeletedLeadsModalProps> = ({
  isOpen,
  onClose,
  deletedLeads,
  onRestoreLead,
  onRestoreAll,
  onPermanentDelete,
  onEmptyBin,
  onRefresh
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedLeadIds, setExpandedLeadIds] = useState<Record<string, boolean>>({});
  const [isProcessing, setIsProcessing] = useState(false);

  // Auto-refresh deleted leads whenever modal is opened
  React.useEffect(() => {
    if (isOpen && onRefresh) {
      onRefresh();
    }
  }, [isOpen]);

  // Toggle note view expansion
  const toggleExpand = (id: string) => {
    setExpandedLeadIds(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  // Filtered deleted leads
  const filteredLeads = useMemo(() => {
    if (!searchQuery.trim()) return deletedLeads;
    const q = searchQuery.toLowerCase().trim();
    return deletedLeads.filter(lead => {
      const matchName = lead.companyName.toLowerCase().includes(q);
      const matchPhone = (lead.phone || '').toLowerCase().includes(q);
      const matchCity = (lead.city || '').toLowerCase().includes(q);
      const matchNotes = (lead.notes || []).some(n => n.content.toLowerCase().includes(q));
      return matchName || matchPhone || matchCity || matchNotes;
    });
  }, [deletedLeads, searchQuery]);

  if (!isOpen) return null;

  const getStatusBadge = (status: LeadStatus) => {
    switch (status) {
      case 'NEW':
        return 'bg-blue-500/10 text-blue-400 border-blue-500/20';
      case 'INTERESTED':
        return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
      case 'NOT_INTERESTED':
        return 'bg-slate-800/90 text-slate-300 border-slate-600/80';
      case 'SCHEDULED':
        return 'bg-purple-500/10 text-purple-400 border-purple-500/20';
      case 'TALK_LATER':
        return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
      case 'DNC':
        return 'bg-rose-500/10 text-rose-400 border-rose-500/20';
      default:
        return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  const formatDeletedDate = (isoStr?: string) => {
    if (!isoStr) return 'Recently';
    try {
      const d = new Date(isoStr);
      return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return isoStr;
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div 
        className="relative bg-slate-900 border border-slate-800 w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400">
              <Trash2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-lg font-bold text-white tracking-tight">
                  Recycle Bin (Deleted Leads)
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 text-xs font-semibold">
                  {deletedLeads.length}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Accidentally deleted leads are safely kept here with all their comments, notes, and call history.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Toolbar & Search */}
        <div className="px-6 py-3.5 border-b border-slate-800/80 bg-slate-900/90 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Search */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search deleted leads or notes content..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
            />
          </div>

          {/* Bulk Actions */}
          <div className="flex items-center space-x-2.5">
            {deletedLeads.length > 0 && (
              <>
                <button
                  disabled={isProcessing}
                  onClick={async () => {
                    if (window.confirm(`Restore ALL ${deletedLeads.length} leads back to active CRM?`)) {
                      setIsProcessing(true);
                      await onRestoreAll();
                      setIsProcessing(false);
                    }
                  }}
                  className="px-3.5 py-2 bg-emerald-600/15 hover:bg-emerald-600 border border-emerald-500/30 hover:border-emerald-500 text-emerald-300 hover:text-white rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 shadow-sm"
                  title="Restore all deleted leads back to CRM"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore All Leads</span>
                </button>

                <button
                  disabled={isProcessing}
                  onClick={async () => {
                    if (window.confirm(`Are you sure you want to PERMANENTLY delete ALL ${deletedLeads.length} leads from Recycle Bin? This action is permanent and cannot be undone.`)) {
                      setIsProcessing(true);
                      await onEmptyBin();
                      setIsProcessing(false);
                    }
                  }}
                  className="px-3.5 py-2 bg-rose-600/15 hover:bg-rose-600 border border-rose-500/30 hover:border-rose-500 text-rose-300 hover:text-white rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 shadow-sm"
                  title="Permanently delete all leads from Recycle Bin"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete All (Permanent)</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Leads List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3.5 divide-y divide-slate-800/40">
          {filteredLeads.length === 0 ? (
            <div className="py-16 text-center">
              <div className="w-14 h-14 rounded-2xl bg-slate-800/60 flex items-center justify-center text-slate-500 mx-auto mb-3">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-white">Recycle Bin is Empty</h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1">
                {searchQuery 
                  ? 'No deleted leads match your search query.' 
                  : 'Any lead deleted by mistake will automatically appear here with all comments and can be restored anytime.'}
              </p>
            </div>
          ) : (
            filteredLeads.map(lead => {
              const notesCount = (lead.notes || []).length;
              const isExpanded = expandedLeadIds[lead.id] ?? true; // expanded by default to see comments

              return (
                <div 
                  key={lead.id}
                  className="pt-3.5 first:pt-0 bg-slate-900/60 rounded-xl border border-slate-800/80 p-4 hover:border-slate-700 transition-all"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    {/* Lead Info */}
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-bold text-white tracking-tight truncate">
                          {lead.companyName}
                        </h4>

                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getStatusBadge(lead.status)}`}>
                          {lead.status.replace(/_/g, ' ')}
                        </span>

                        {lead.isDialed && (
                          <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Dialed</span>
                          </span>
                        )}

                        <span className="text-[10px] text-slate-500 font-mono flex items-center space-x-1">
                          <Clock className="w-3 h-3 text-slate-600" />
                          <span>Deleted: {formatDeletedDate(lead.deletedAt)}</span>
                        </span>
                      </div>

                      {/* Sub-details: City, Phone, Website */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                        {lead.city && (
                          <span>{lead.city}{lead.state ? `, ${lead.state}` : ''} {lead.category ? `• ${lead.category}` : ''}</span>
                        )}

                        {lead.phone && (
                          <span className="flex items-center space-x-1 text-slate-300 font-mono">
                            <Phone className="w-3 h-3 text-blue-400" />
                            <span>{lead.phone}</span>
                          </span>
                        )}

                        {lead.website && (
                          <a
                            href={lead.website.startsWith('http') ? lead.website : `https://${lead.website}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center space-x-1 text-blue-400 hover:text-blue-300 underline underline-offset-2"
                          >
                            <Globe className="w-3 h-3" />
                            <span className="truncate max-w-[200px]">{lead.website.replace(/^https?:\/\/(www\.)?/, '')}</span>
                          </a>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center space-x-2 shrink-0">
                      <button
                        onClick={() => onRestoreLead(lead.id)}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold transition-all shadow-md shadow-blue-600/20 flex items-center space-x-1.5"
                        title="Restore this lead back to CRM"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restore Lead</span>
                      </button>

                      <button
                        onClick={() => {
                          if (window.confirm(`Permanently delete "${lead.companyName}"? This cannot be undone.`)) {
                            onPermanentDelete(lead.id);
                          }
                        }}
                        className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-slate-800 transition-colors"
                        title="Permanently Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Notes / Comments Accordion Header */}
                  <div className="mt-3 pt-3 border-t border-slate-800/60">
                    <button
                      type="button"
                      onClick={() => toggleExpand(lead.id)}
                      className="flex items-center justify-between w-full text-left text-xs font-semibold text-slate-300 hover:text-white group"
                    >
                      <div className="flex items-center space-x-2">
                        <MessageSquare className="w-3.5 h-3.5 text-blue-400" />
                        <span>Saved Comments &amp; Notes ({notesCount})</span>
                      </div>
                      <div className="text-slate-500 group-hover:text-slate-300 flex items-center space-x-1">
                        <span className="text-[11px]">{isExpanded ? 'Hide' : 'Show'}</span>
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </div>
                    </button>

                    {/* Notes List */}
                    {isExpanded && (
                      <div className="mt-2.5 space-y-2 pl-2">
                        {notesCount === 0 ? (
                          <div className="text-xs text-slate-500 italic py-1">
                            No notes were recorded on this lead.
                          </div>
                        ) : (
                          lead.notes.map(note => (
                            <div 
                              key={note.id}
                              className="bg-slate-950/80 border border-slate-800/80 rounded-lg p-2.5 text-xs text-slate-200"
                            >
                              <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                                <span className="font-bold text-blue-300">{note.author || 'Sales Rep'}</span>
                                <span className="font-mono text-slate-500">
                                  {note.createdAt ? new Date(note.createdAt).toLocaleString() : ''}
                                </span>
                              </div>
                              <p className="whitespace-pre-wrap leading-relaxed text-slate-300">
                                {note.content}
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between text-xs text-slate-400">
          <span>
            {deletedLeads.length} lead{deletedLeads.length === 1 ? '' : 's'} in Recycle Bin
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl font-semibold transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
