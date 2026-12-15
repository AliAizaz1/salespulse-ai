import React, { useState, useMemo } from 'react';
import { trackEvent } from '../utils/analytics';
import { 
  Users, 
  Search, 
  Filter, 
  Calendar, 
  Clock, 
  Phone, 
  Globe, 
  CheckCircle2, 
  AlertTriangle, 
  Plus, 
  PhoneCall, 
  Copy, 
  Check, 
  ExternalLink, 
  ChevronLeft, 
  ChevronRight, 
  Edit3, 
  Trash2, 
  Bell, 
  ShieldAlert, 
  ArrowUpDown,
  Sparkles,
  FileSpreadsheet,
  RefreshCw,
  Eye,
  RotateCcw,
  X
} from 'lucide-react';
import { LeadRecord, LeadStatus, ReminderRecord } from '../types';
import { detectDuplicateRecords } from '../utils/duplicateDetector';

interface LeadsCRMProps {
  leads: LeadRecord[];
  reminders: ReminderRecord[];
  isLoading?: boolean;
  isSmtpConfigured?: boolean;
  onOpenSettings?: () => void;
  onSelectLead: (lead: LeadRecord) => void;
  onOpenReminderModal: (lead: LeadRecord) => void;
  onUpdateStatus: (leadId: string, status: LeadStatus, reason?: string) => Promise<void>;
  onDeleteLead: (leadId: string) => Promise<void>;
  onDeleteAllLeads?: () => Promise<void> | void;
  onDeduplicateLeads?: () => Promise<void> | void;
  onToggleDialed?: (leadId: string, isDialed: boolean) => Promise<void> | void;
  onRefresh: () => void;
  onCreateManualLead: (leadData: Partial<LeadRecord>) => Promise<void>;
  onCompleteReminder: (reminderId: string) => Promise<void>;
  onOpenRecycleBin?: () => void;
  deletedCount?: number;
}

const STATUS_CONFIG: Record<LeadStatus, { label: string; bg: string; text: string; border: string }> = {
  NEW: { label: 'New', bg: 'bg-blue-500/20', text: 'text-blue-400', border: 'border-blue-500/30' },
  INTERESTED: { label: 'Interested', bg: 'bg-emerald-500/20', text: 'text-emerald-400', border: 'border-emerald-500/30' },
  SCHEDULED: { label: 'Scheduled', bg: 'bg-indigo-500/20', text: 'text-indigo-400', border: 'border-indigo-500/30' },
  TALK_LATER: { label: 'Talk Later', bg: 'bg-amber-500/20', text: 'text-amber-400', border: 'border-amber-500/30' },
  NOT_INTERESTED: { label: 'Not Interested', bg: 'bg-slate-800/90', text: 'text-slate-300', border: 'border-slate-600/80' },
  DNC: { label: 'DNC', bg: 'bg-rose-500/20', text: 'text-rose-400', border: 'border-rose-500/30' },
};

export function formatFollowUpDateTime(lead: LeadRecord): {
  dateStr: string;
  timeStr: string | null;
  isDateOnly: boolean;
} | null {
  if (!lead.nextFollowUpAt && !lead.nextFollowUpDate) {
    return null;
  }

  const formatTime = (time: string): string => {
    const [hStr, mStr] = time.split(':');
    const h = parseInt(hStr, 10);
    const m = parseInt(mStr, 10);
    if (isNaN(h) || isNaN(m)) return time;
    const period = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${String(m).padStart(2, '0')} ${period}`;
  };

  const formatDate = (date: string): string => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      const [y, m, d] = date.split('-');
      return `${parseInt(m, 10)}/${parseInt(d, 10)}/${y}`;
    }
    return date;
  };

  // Case 1: lead has explicit nextFollowUpDate
  if (lead.nextFollowUpDate) {
    const dateStr = formatDate(lead.nextFollowUpDate);
    if (lead.nextFollowUpTime) {
      return {
        dateStr,
        timeStr: formatTime(lead.nextFollowUpTime),
        isDateOnly: false
      };
    }
    // Date only (legacy or time not specified)
    return {
      dateStr,
      timeStr: null,
      isDateOnly: true
    };
  }

  // Case 2: lead has nextFollowUpAt (string)
  if (lead.nextFollowUpAt) {
    // Pure date string like "2026-10-25"
    if (/^\d{4}-\d{2}-\d{2}$/.test(lead.nextFollowUpAt)) {
      return {
        dateStr: formatDate(lead.nextFollowUpAt),
        timeStr: null,
        isDateOnly: true
      };
    }

    // Check if ISO represents UTC midnight with no explicit local time specified
    if (lead.nextFollowUpAt.endsWith('T00:00:00.000Z') || lead.nextFollowUpAt.endsWith('T00:00:00Z')) {
      const d = new Date(lead.nextFollowUpAt);
      return {
        dateStr: d.toLocaleDateString(),
        timeStr: null,
        isDateOnly: true
      };
    }

    try {
      const d = new Date(lead.nextFollowUpAt);
      if (isNaN(d.getTime())) return null;

      const tz = lead.nextFollowUpTimeZone || 'Asia/Karachi';
      const formatterDate = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        month: 'numeric',
        day: 'numeric',
        year: 'numeric'
      });
      const formatterTime = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      });

      return {
        dateStr: formatterDate.format(d),
        timeStr: formatterTime.format(d),
        isDateOnly: false
      };
    } catch {
      return {
        dateStr: new Date(lead.nextFollowUpAt).toLocaleDateString(),
        timeStr: null,
        isDateOnly: true
      };
    }
  }

  return null;
}

export const LeadsCRM: React.FC<LeadsCRMProps> = ({
  leads,
  reminders,
  isLoading = false,
  isSmtpConfigured = false,
  onOpenSettings,
  onSelectLead,
  onOpenReminderModal,
  onUpdateStatus,
  onDeleteLead,
  onDeleteAllLeads,
  onDeduplicateLeads,
  onToggleDialed,
  onRefresh,
  onCreateManualLead,
  onCompleteReminder,
  onOpenRecycleBin,
  deletedCount = 0
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [followUpFilter, setFollowUpFilter] = useState<'ALL' | 'DUE' | 'TODAY' | 'UPCOMING' | 'NONE'>('ALL');
  const [sortField, setSortField] = useState<'companyName' | 'status' | 'lastContactedAt' | 'nextFollowUpAt' | 'createdAt'>('createdAt');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);

  // Manual Lead Form
  const [manualForm, setManualForm] = useState({
    companyName: '',
    ownerName: '',
    phone: '',
    website: '',
    email: '',
    city: '',
    state: '',
    category: ''
  });
  const [isCreatingManual, setIsCreatingManual] = useState(false);

  const pageSize = 12;
  const nowTime = Date.now();

  // Duplicate Detection (keeps 1st/original unmarked, flags ONLY extra copies)
  const { duplicateReasons, duplicateCount } = useMemo(() => {
    return detectDuplicateRecords(leads, l => l.companyName || '');
  }, [leads]);

  // Metrics Calculation from real state
  const metrics = useMemo(() => {
    let total = leads.length;
    let newCount = 0;
    let interestedCount = 0;
    let scheduledCount = 0;
    let notInterestedCount = 0;
    let dncCount = 0;
    let followUpsDueCount = 0;

    for (const lead of leads) {
      if (lead.status === 'NEW') newCount++;
      else if (lead.status === 'INTERESTED') interestedCount++;
      else if (lead.status === 'SCHEDULED') scheduledCount++;
      else if (lead.status === 'NOT_INTERESTED') notInterestedCount++;
      else if (lead.status === 'DNC') dncCount++;

      // Follow-up due check (only for non-DNC leads)
      if (lead.status !== 'DNC' && lead.nextFollowUpAt) {
        const dueTime = new Date(lead.nextFollowUpAt).getTime();
        if (!isNaN(dueTime) && dueTime <= nowTime + 24 * 60 * 60 * 1000) {
          followUpsDueCount++;
        }
      }
    }

    return {
      total,
      newCount,
      interestedCount,
      scheduledCount,
      notInterestedCount,
      dncCount,
      followUpsDueCount
    };
  }, [leads, nowTime]);

  // Urgent pending reminders (due today or overdue)
  const urgentReminders = useMemo(() => {
    return reminders
      .filter(r => r.status === 'PENDING' && new Date(r.dueDateTimeIso).getTime() <= nowTime + 12 * 60 * 60 * 1000)
      .sort((a, b) => new Date(a.dueDateTimeIso).getTime() - new Date(b.dueDateTimeIso).getTime());
  }, [reminders, nowTime]);

  // Filtering & Sorting
  const filteredLeads = useMemo(() => {
    return leads.filter((lead) => {
      // Search term
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchName = lead.companyName?.toLowerCase().includes(q);
        const matchOwner = lead.ownerName?.toLowerCase().includes(q);
        const matchPhone = lead.phone?.includes(q);
        const matchWebsite = lead.website?.toLowerCase().includes(q);
        const matchCity = lead.city?.toLowerCase().includes(q);
        if (!matchName && !matchOwner && !matchPhone && !matchWebsite && !matchCity) {
          return false;
        }
      }

      // Status filter
      if (statusFilter === 'DUPLICATES') {
        if (!duplicateReasons[lead.id]) return false;
      } else if (statusFilter === 'DIALED') {
        if (!lead.isDialed) return false;
      } else if (statusFilter === 'NOT_DIALED') {
        if (lead.isDialed) return false;
      } else if (statusFilter !== 'ALL' && lead.status !== statusFilter) {
        return false;
      }

      // Follow-up filter
      if (followUpFilter === 'DUE') {
        if (!lead.nextFollowUpAt || lead.status === 'DNC') return false;
        return new Date(lead.nextFollowUpAt).getTime() <= nowTime;
      } else if (followUpFilter === 'TODAY') {
        if (!lead.nextFollowUpAt || lead.status === 'DNC') return false;
        const due = new Date(lead.nextFollowUpAt);
        const today = new Date();
        return due.toDateString() === today.toDateString();
      } else if (followUpFilter === 'UPCOMING') {
        if (!lead.nextFollowUpAt || lead.status === 'DNC') return false;
        return new Date(lead.nextFollowUpAt).getTime() > nowTime;
      } else if (followUpFilter === 'NONE') {
        if (lead.nextFollowUpAt) return false;
      }

      return true;
    }).sort((a: any, b: any) => {
      let valA = a[sortField] || '';
      let valB = b[sortField] || '';
      if (typeof valA === 'string') valA = valA.toLowerCase();
      if (typeof valB === 'string') valB = valB.toLowerCase();
      const mult = sortDirection === 'asc' ? 1 : -1;
      if (valA < valB) return -1 * mult;
      if (valA > valB) return 1 * mult;
      return 0;
    });
  }, [leads, searchTerm, statusFilter, followUpFilter, sortField, sortDirection, nowTime]);

  const totalPages = Math.ceil(filteredLeads.length / pageSize) || 1;
  const paginatedLeads = filteredLeads.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const copyPhone = (phone: string, id: string) => {
    navigator.clipboard.writeText(phone);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
    if (onToggleDialed) {
      onToggleDialed(id, true);
    }
  };

  const handleCardClick = (filterKey: string) => {
    setCurrentPage(1);
    if (filterKey === 'DUE') {
      setFollowUpFilter('DUE');
      setStatusFilter('ALL');
    } else {
      setFollowUpFilter('ALL');
      setStatusFilter(filterKey);
    }
  };

  const handleCreateManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualForm.companyName.trim()) return;

    try {
      setIsCreatingManual(true);
      await onCreateManualLead(manualForm);
      setManualForm({
        companyName: '',
        ownerName: '',
        phone: '',
        website: '',
        email: '',
        city: '',
        state: '',
        category: ''
      });
      setIsManualModalOpen(false);
    } finally {
      setIsCreatingManual(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 space-y-6">
      
      {/* Page Title & Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <h2 className="text-2xl font-extrabold text-white tracking-tight">
              Cold Calling Leads & CRM Portal
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-500/20 text-blue-400 border border-blue-500/30">
              Live Production
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Manage cold calling pipelines, record conversation outcomes, and schedule follow-ups with automated email reminders.
          </p>
        </div>

        <div className="flex flex-wrap items-center space-x-2.5 w-full sm:w-auto">
          {isSmtpConfigured ? (
            <div className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center space-x-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Email Dispatch: Active</span>
            </div>
          ) : (
            <button
              onClick={onOpenSettings}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center space-x-1.5 transition-all shadow-sm"
              title="Click to configure Gmail App Password for devaliaizaz@gmail.com"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              <span>Email: Connect Gmail</span>
            </button>
          )}

          <button
            onClick={onRefresh}
            className="p-2 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white rounded-xl border border-slate-800 transition-colors"
            title="Refresh CRM Data"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          {onOpenRecycleBin && (
            <button
              onClick={onOpenRecycleBin}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 shadow-sm"
              title="Open Recycle Bin (Deleted Leads)"
            >
              <RotateCcw className="w-3.5 h-3.5 text-blue-400" />
              <span>Recycle Bin</span>
              {deletedCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 text-[10px] font-bold">
                  {deletedCount}
                </span>
              )}
            </button>
          )}

          {duplicateCount > 0 && onDeduplicateLeads && (
            <button
              onClick={() => {
                if (
                  window.confirm(
                    `Delete ${duplicateCount} duplicate lead${duplicateCount === 1 ? '' : 's'}? Note: 1 original copy of each lead will be kept safely.`
                  )
                ) {
                  onDeduplicateLeads();
                }
              }}
              className="px-3.5 py-2 bg-amber-500/20 hover:bg-amber-600 border border-amber-500/40 hover:border-amber-500 text-amber-300 hover:text-white rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 shadow-sm"
              title="Delete only duplicate copies while keeping 1 original of each lead"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Delete All Duplicates ({duplicateCount})</span>
            </button>
          )}

          {leads.length > 0 && onDeleteAllLeads && (
            <button
              onClick={() => {
                if (window.confirm(`Move ALL ${leads.length} leads to the Recycle Bin? Don't worry, you can restore them anytime with all comments and notes intact.`)) {
                  onDeleteAllLeads();
                }
              }}
              className="px-3.5 py-2 bg-rose-600/15 hover:bg-rose-600 border border-rose-500/30 hover:border-rose-500 text-rose-300 hover:text-white rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 shadow-sm"
              title="Move all leads to Recycle Bin"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete All</span>
            </button>
          )}

          <button
            onClick={() => setIsManualModalOpen(true)}
            className="px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-blue-600/30 flex items-center space-x-1.5 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Add Lead</span>
          </button>
        </div>
      </div>

      {/* Real-Time Metrics Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        
        {/* Total Leads */}
        <div 
          onClick={() => handleCardClick('ALL')}
          className={`bg-slate-900 border rounded-2xl p-4 cursor-pointer transition-all hover:scale-[1.02] ${
            statusFilter === 'ALL' && followUpFilter === 'ALL' ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Leads</div>
          <div className="text-2xl font-extrabold text-white mt-1">{metrics.total}</div>
          <div className="text-[10px] text-slate-500 mt-1">CRM Database</div>
        </div>

        {/* New Leads */}
        <div 
          onClick={() => handleCardClick('NEW')}
          className={`bg-slate-900 border rounded-2xl p-4 cursor-pointer transition-all hover:scale-[1.02] ${
            statusFilter === 'NEW' ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="text-[11px] font-bold text-blue-400 uppercase tracking-wider">New Leads</div>
          <div className="text-2xl font-extrabold text-blue-300 mt-1">{metrics.newCount}</div>
          <div className="text-[10px] text-slate-500 mt-1">Ready to call</div>
        </div>

        {/* Interested */}
        <div 
          onClick={() => handleCardClick('INTERESTED')}
          className={`bg-slate-900 border rounded-2xl p-4 cursor-pointer transition-all hover:scale-[1.02] ${
            statusFilter === 'INTERESTED' ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">Interested</div>
          <div className="text-2xl font-extrabold text-emerald-300 mt-1">{metrics.interestedCount}</div>
          <div className="text-[10px] text-slate-500 mt-1">Warm prospects</div>
        </div>

        {/* Follow-ups Due */}
        <div 
          onClick={() => handleCardClick('DUE')}
          className={`bg-slate-900 border rounded-2xl p-4 cursor-pointer transition-all hover:scale-[1.02] ${
            followUpFilter === 'DUE' ? 'border-amber-500 ring-2 ring-amber-500/20' : 'border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="text-[11px] font-bold text-amber-400 uppercase tracking-wider">Follow-ups Due</div>
          <div className="text-2xl font-extrabold text-amber-300 mt-1 flex items-center space-x-1">
            <span>{metrics.followUpsDueCount}</span>
            {metrics.followUpsDueCount > 0 && <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping inline-block" />}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">Due today or overdue</div>
        </div>

        {/* Scheduled */}
        <div 
          onClick={() => handleCardClick('SCHEDULED')}
          className={`bg-slate-900 border rounded-2xl p-4 cursor-pointer transition-all hover:scale-[1.02] ${
            statusFilter === 'SCHEDULED' ? 'border-indigo-500 ring-2 ring-indigo-500/20' : 'border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="text-[11px] font-bold text-indigo-400 uppercase tracking-wider">Scheduled</div>
          <div className="text-2xl font-extrabold text-indigo-300 mt-1">{metrics.scheduledCount}</div>
          <div className="text-[10px] text-slate-500 mt-1">Meetings & calls</div>
        </div>

        {/* Not Interested */}
        <div 
          onClick={() => handleCardClick('NOT_INTERESTED')}
          className={`bg-slate-900 border rounded-2xl p-4 cursor-pointer transition-all hover:scale-[1.02] ${
            statusFilter === 'NOT_INTERESTED' ? 'border-slate-600 ring-2 ring-slate-600/20' : 'border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Not Interested</div>
          <div className="text-2xl font-extrabold text-slate-300 mt-1">{metrics.notInterestedCount}</div>
          <div className="text-[10px] text-slate-500 mt-1">Declined</div>
        </div>

        {/* DNC */}
        <div 
          onClick={() => handleCardClick('DNC')}
          className={`bg-slate-900 border rounded-2xl p-4 cursor-pointer transition-all hover:scale-[1.02] ${
            statusFilter === 'DNC' ? 'border-rose-500 ring-2 ring-rose-500/20' : 'border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="text-[11px] font-bold text-rose-400 uppercase tracking-wider">Do Not Contact</div>
          <div className="text-2xl font-extrabold text-rose-300 mt-1">{metrics.dncCount}</div>
          <div className="text-[10px] text-slate-500 mt-1">DNC Protected</div>
        </div>

      </div>

      {/* Urgent Follow-up Reminders Alert Banner */}
      {urgentReminders.length > 0 && (
        <div className="bg-gradient-to-r from-amber-950/70 via-slate-900 to-amber-950/50 border border-amber-500/40 rounded-2xl p-4 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <Bell className="w-5 h-5 animate-bounce" />
            </div>
            <div>
              <div className="text-xs font-extrabold text-amber-300 flex items-center space-x-2">
                <span>{urgentReminders.length} FOLLOW-UP REMINDER{urgentReminders.length > 1 ? 'S' : ''} DUE NOW / TODAY</span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                Next: <strong>{urgentReminders[0].companyName}</strong> ({urgentReminders[0].title}) due at {urgentReminders[0].dueTime} ({urgentReminders[0].timeZone})
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            {urgentReminders[0].phone && (
              <a
                href={`tel:${urgentReminders[0].phone}`}
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-md"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>Call {urgentReminders[0].phone}</span>
              </a>
            )}
            <button
              onClick={() => onCompleteReminder(urgentReminders[0].id)}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl"
            >
              Mark Completed
            </button>
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          
          {/* Text Search */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search company, contact, phone, website..."
              className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500 rounded-xl pl-9 pr-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none"
            />
          </div>

          {/* Status Filter */}
          <div className="flex items-center space-x-2">
            <Filter className="w-4 h-4 text-slate-500 shrink-0" />
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
                trackEvent('table_filtered', { table: 'leads_crm', filter: 'status', value: e.target.value }, 'leads');
              }}
              className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
            >
              <option value="ALL">All Statuses</option>
              {duplicateCount > 0 && (
                <option value="DUPLICATES">Duplicates Only ({duplicateCount})</option>
              )}
              <option value="DIALED">Dialed Leads</option>
              <option value="NOT_DIALED">Not Dialed Yet</option>
              <option value="NEW">New (Uncontacted)</option>
              <option value="INTERESTED">Interested</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="TALK_LATER">Talk Later</option>
              <option value="NOT_INTERESTED">Not Interested</option>
              <option value="DNC">Do Not Contact (DNC)</option>
            </select>
          </div>

          {/* Follow-up Due Filter */}
          <div className="flex items-center space-x-2">
            <Calendar className="w-4 h-4 text-slate-500 shrink-0" />
            <select
              value={followUpFilter}
              onChange={(e) => {
                setFollowUpFilter(e.target.value as any);
                setCurrentPage(1);
                trackEvent('table_filtered', { table: 'leads_crm', filter: 'follow_up', value: e.target.value }, 'leads');
              }}
              className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
            >
              <option value="ALL">All Follow-ups</option>
              <option value="DUE">Overdue / Due Now</option>
              <option value="TODAY">Due Today</option>
              <option value="UPCOMING">Upcoming Follow-ups</option>
              <option value="NONE">No Follow-up Scheduled</option>
            </select>
          </div>

          {/* Sort By */}
          <div className="flex items-center space-x-2">
            <ArrowUpDown className="w-4 h-4 text-slate-500 shrink-0" />
            <select
              value={`${sortField}_${sortDirection}`}
              onChange={(e) => {
                const [f, d] = e.target.value.split('_');
                setSortField(f as any);
                setSortDirection(d as any);
                trackEvent('table_sorted', { table: 'leads_crm', field: f, direction: d }, 'leads');
              }}
              className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
            >
              <option value="createdAt_desc">Recently Added (Newest)</option>
              <option value="createdAt_asc">Added (Oldest)</option>
              <option value="companyName_asc">Company (A-Z)</option>
              <option value="companyName_desc">Company (Z-A)</option>
              <option value="lastContactedAt_desc">Last Contacted (Recent)</option>
              <option value="nextFollowUpAt_asc">Next Follow-up (Earliest)</option>
            </select>
          </div>

        </div>
      </div>

      {/* Duplicate Alert Banner (when duplicates exist in Leads tab) */}
      {duplicateCount > 0 && (
        <div className="bg-amber-950/40 border border-amber-500/50 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg">
          <div className="flex items-start sm:items-center space-x-3">
            <div className="p-2 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-amber-200">
                {duplicateCount} Duplicate Lead{duplicateCount === 1 ? '' : 's'} Detected (Phone #1 Priority)
              </h3>
              <p className="text-xs text-amber-300/80 mt-0.5">
                All extra duplicate rows (2nd, 3rd, 4th...) are highlighted in amber below. Deleting duplicates keeps 1 original lead safe.
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-2 shrink-0">
            <button
              onClick={() => {
                setStatusFilter(statusFilter === 'DUPLICATES' ? 'ALL' : 'DUPLICATES');
                setCurrentPage(1);
              }}
              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-amber-500/40 text-amber-200 rounded-xl text-xs font-semibold transition-colors"
            >
              {statusFilter === 'DUPLICATES' ? 'Show All Leads' : `Show Duplicates (${duplicateCount})`}
            </button>
            {onDeduplicateLeads && (
              <button
                onClick={() => {
                  if (
                    window.confirm(
                      `Delete all ${duplicateCount} duplicate lead${duplicateCount === 1 ? '' : 's'}? 1 original copy of each lead will stay safe.`
                    )
                  ) {
                    onDeduplicateLeads();
                  }
                }}
                className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold shadow-md transition-colors"
              >
                Delete All Duplicates ({duplicateCount})
              </button>
            )}
          </div>
        </div>
      )}

      {/* Leads Directory Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-950 border-b border-slate-800 text-slate-400 font-bold uppercase tracking-wider text-[11px]">
                <th className="px-4 py-3">Company Name</th>
                <th className="px-4 py-3">Contact / Owner</th>
                <th className="px-4 py-3">Phone Number</th>
                <th className="px-4 py-3">Website</th>
                <th className="px-4 py-3 whitespace-nowrap min-w-[130px]">Status</th>
                <th className="px-4 py-3">Last Contacted</th>
                <th className="px-4 py-3">Next Follow-up</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-medium ph-mask">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-500" />
                    <span>Loading CRM Leads...</span>
                  </td>
                </tr>
              ) : paginatedLeads.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-500 space-y-2">
                    <Users className="w-10 h-10 mx-auto text-slate-700" />
                    <p className="text-sm font-semibold text-slate-400">No leads found in this view</p>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Add discovered businesses from the Prospects Directory by clicking "Add to Leads", or create a lead manually.
                    </p>
                  </td>
                </tr>
              ) : (
                paginatedLeads.map((lead) => {
                  const isDnc = lead.status === 'DNC';
                  const isDue = lead.nextFollowUpAt && new Date(lead.nextFollowUpAt).getTime() <= nowTime && !isDnc;
                  const dupReason = duplicateReasons[lead.id];

                  return (
                    <tr 
                      key={lead.id}
                      onClick={() => onSelectLead(lead)}
                      className={`transition-colors cursor-pointer ${
                        dupReason
                          ? 'bg-amber-500/15 hover:bg-amber-500/20 ring-1 ring-inset ring-amber-500/60 border-l-4 border-l-amber-400'
                          : isDnc
                          ? 'bg-rose-950/10 hover:bg-slate-800/60'
                          : 'hover:bg-slate-800/60'
                      }`}
                    >
                      {/* Company Name */}
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-white text-sm hover:text-blue-400 transition-colors">
                            {lead.companyName}
                          </span>
                          {dupReason && (
                            <span
                              className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-extrabold uppercase tracking-wide whitespace-nowrap"
                              title="Extra duplicate copy — original lead is kept safely"
                            >
                              <AlertTriangle className="w-2.5 h-2.5" />
                              <span>{dupReason}</span>
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center space-x-1.5 mt-0.5">
                          {lead.city && <span>{lead.city}, {lead.state}</span>}
                          {lead.category && <span>• {lead.category}</span>}
                        </div>
                      </td>

                      {/* Contact / Owner */}
                      <td className="px-4 py-3">
                        <div className="text-slate-200 font-semibold">{lead.ownerName || 'Unknown Contact'}</div>
                        {lead.email && (
                          <div className="text-[11px] text-slate-500 truncate max-w-[140px] font-mono">
                            {lead.email}
                          </div>
                        )}
                      </td>

                      {/* Phone Number with Click-to-Call, Copy & Dialed Status */}
                      <td className="px-4 py-3">
                        {lead.phone ? (
                          <div className="flex items-center space-x-1.5 flex-wrap gap-y-1" onClick={(e) => e.stopPropagation()}>
                            <a
                              href={`tel:${lead.phone}`}
                              onClick={() => onToggleDialed && onToggleDialed(lead.id, true)}
                              className="font-mono text-cyan-300 hover:text-cyan-200 hover:underline flex items-center space-x-1 font-bold"
                              title="Click to call & mark as dialed"
                            >
                              <Phone className="w-3 h-3 text-cyan-400 shrink-0" />
                              <span>{lead.phone}</span>
                            </a>
                            <button
                              onClick={() => copyPhone(lead.phone, lead.id)}
                              className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-white transition-colors"
                              title="Copy phone & mark as dialed"
                            >
                              {copiedId === lead.id ? (
                                <Check className="w-3 h-3 text-emerald-400" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>

                            {lead.isDialed && (
                              <span
                                onClick={() => onToggleDialed && onToggleDialed(lead.id, !lead.isDialed)}
                                className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 flex items-center space-x-1 cursor-pointer transition-all select-none"
                                title={lead.dialedAt ? `Dialed: ${new Date(lead.dialedAt).toLocaleDateString()} at ${new Date(lead.dialedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} (Click to unmark)` : 'Marked as Dialed (Click to unmark)'}
                              >
                                <Check className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                                <span>Dialed</span>
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-600 italic">No Phone</span>
                        )}
                      </td>

                      {/* Website */}
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        {lead.website ? (
                          <a
                            href={lead.website.startsWith('http') ? lead.website : `http://${lead.website}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-400 hover:underline truncate max-w-[130px] block flex items-center space-x-1"
                          >
                            <span className="truncate">{lead.website.replace(/^https?:\/\//, '')}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="text-slate-600 italic">No Website</span>
                        )}
                      </td>

                      {/* Lead Status */}
                      <td className="px-4 py-3 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <span className={`inline-flex items-center justify-center px-2.5 py-1 rounded-full text-[10px] font-bold border uppercase tracking-wider whitespace-nowrap leading-none ${STATUS_CONFIG[lead.status].bg} ${STATUS_CONFIG[lead.status].text} ${STATUS_CONFIG[lead.status].border}`}>
                          {STATUS_CONFIG[lead.status].label}
                        </span>
                      </td>

                      {/* Last Contacted */}
                      <td className="px-4 py-3 text-slate-400 font-mono text-[11px]">
                        {lead.lastContactedAt ? (
                          <span>{new Date(lead.lastContactedAt).toLocaleDateString()}</span>
                        ) : (
                          <span className="text-slate-600 italic">Never</span>
                        )}
                      </td>

                      {/* Next Follow-up */}
                      <td className="px-4 py-3">
                        {(() => {
                          const followUp = !isDnc ? formatFollowUpDateTime(lead) : null;
                          if (!followUp) {
                            return <span className="text-slate-600 italic text-[11px]">None</span>;
                          }
                          return (
                            <div className="space-y-0.5">
                              <div className={`font-mono text-[11px] font-semibold flex items-center space-x-1.5 ${
                                isDue ? 'text-amber-400 font-bold' : 'text-slate-200'
                              }`}>
                                <Clock className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                                <span>{followUp.dateStr}</span>
                                {followUp.timeStr && (
                                  <span className="text-slate-400 font-normal">· {followUp.timeStr}</span>
                                )}
                              </div>
                              {followUp.isDateOnly && (
                                <span className="text-[10px] text-slate-500 italic block pl-5">Time not set</span>
                              )}
                              {isDue && (
                                <span className="inline-block text-[9px] font-extrabold uppercase bg-amber-500/20 text-amber-300 px-1 py-0.2 rounded border border-amber-500/30">
                                  DUE NOW
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end space-x-2">
                          
                          {/* Dial Button */}
                          {lead.phone && !isDnc && (
                            <a
                              href={`tel:${lead.phone}`}
                              onClick={() => onToggleDialed && onToggleDialed(lead.id, true)}
                              className="p-1.5 bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white rounded-lg transition-colors"
                              title="Call Lead & mark as dialed"
                            >
                              <PhoneCall className="w-3.5 h-3.5" />
                            </a>
                          )}

                          {/* Follow-up Button */}
                          {!isDnc && (
                            <button
                              onClick={() => onOpenReminderModal(lead)}
                              className="p-1.5 bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white rounded-lg transition-colors"
                              title="Schedule Reminder"
                            >
                              <Calendar className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Open Details */}
                          <button
                            onClick={() => onSelectLead(lead)}
                            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg transition-colors"
                            title="View Full Profile & Call Notes"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {/* Delete Lead */}
                          <button
                            onClick={() => {
                              if (confirm(`Move "${lead.companyName}" to Recycle Bin? (You can restore it anytime with all notes/comments intact)`)) {
                                onDeleteLead(lead.id);
                              }
                            }}
                            className="p-1.5 text-slate-600 hover:text-rose-400 rounded-lg hover:bg-slate-800 transition-colors"
                            title="Move to Recycle Bin"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>

                        </div>
                      </td>

                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="p-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <div>
            Showing <span className="text-white font-semibold">{(currentPage - 1) * pageSize + 1}</span> to <span className="text-white font-semibold">{Math.min(currentPage * pageSize, filteredLeads.length)}</span> of <span className="text-white font-semibold">{filteredLeads.length}</span> leads
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => {
                const next = Math.max(1, currentPage - 1);
                setCurrentPage(next);
                trackEvent('table_paginated', { table: 'leads_crm', page: next }, 'leads');
              }}
              disabled={currentPage === 1}
              className="p-1.5 rounded-lg border border-slate-800 hover:bg-slate-800 disabled:opacity-40 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="font-semibold text-slate-200">{currentPage} / {totalPages}</span>

            <button
              onClick={() => {
                const next = Math.min(totalPages, currentPage + 1);
                setCurrentPage(next);
                trackEvent('table_paginated', { table: 'leads_crm', page: next }, 'leads');
              }}
              disabled={currentPage === totalPages}
              className="p-1.5 rounded-lg border border-slate-800 hover:bg-slate-800 disabled:opacity-40 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Manual Add Lead Modal */}
      {isManualModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl space-y-0 my-8">
            <div className="p-6 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">Create New CRM Lead</h3>
              <button
                onClick={() => setIsManualModalOpen(false)}
                className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateManualSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Company Name *</label>
                <input
                  type="text"
                  required
                  value={manualForm.companyName}
                  onChange={(e) => setManualForm({ ...manualForm, companyName: e.target.value })}
                  placeholder="e.g. Apex Health Clinic"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Contact Name / Owner</label>
                  <input
                    type="text"
                    value={manualForm.ownerName}
                    onChange={(e) => setManualForm({ ...manualForm, ownerName: e.target.value })}
                    placeholder="e.g. Dr. John"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={manualForm.phone}
                    onChange={(e) => setManualForm({ ...manualForm, phone: e.target.value })}
                    placeholder="+1 555-0192"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Website URL</label>
                  <input
                    type="text"
                    value={manualForm.website}
                    onChange={(e) => setManualForm({ ...manualForm, website: e.target.value })}
                    placeholder="https://example.com"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Email Address</label>
                  <input
                    type="email"
                    value={manualForm.email}
                    onChange={(e) => setManualForm({ ...manualForm, email: e.target.value })}
                    placeholder="owner@business.com"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">City</label>
                  <input
                    type="text"
                    value={manualForm.city}
                    onChange={(e) => setManualForm({ ...manualForm, city: e.target.value })}
                    placeholder="Austin"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Category / Industry</label>
                  <input
                    type="text"
                    value={manualForm.category}
                    onChange={(e) => setManualForm({ ...manualForm, category: e.target.value })}
                    placeholder="Dental Clinic"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3">
                <button
                  type="button"
                  onClick={() => setIsManualModalOpen(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 text-xs font-semibold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingManual}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl flex items-center space-x-1.5 shadow-md disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isCreatingManual ? 'Creating...' : 'Save Lead'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
