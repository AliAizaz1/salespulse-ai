import React, { useState } from 'react';
import { 
  X, 
  Phone, 
  Globe, 
  Mail, 
  MapPin, 
  Calendar, 
  Clock, 
  CheckCircle2, 
  AlertTriangle, 
  Flame, 
  Sparkles, 
  Copy, 
  ExternalLink, 
  Plus, 
  Trash2, 
  Edit3, 
  FileText, 
  PhoneCall, 
  ShieldAlert, 
  History, 
  Save, 
  Check, 
  Bell, 
  MessageSquare,
  ArrowRight,
  Video
} from 'lucide-react';
import { LeadRecord, LeadStatus, CallOutcome, LeadNote, ReminderRecord, AppointmentRecord } from '../types';
import { formatFollowUpDateTime } from './LeadsCRM';

interface LeadDetailModalProps {
  lead: LeadRecord | null;
  reminders?: ReminderRecord[];
  appointments?: AppointmentRecord[];
  onClose: () => void;
  onUpdateStatus: (leadId: string, status: LeadStatus, reason?: string) => Promise<void>;
  onUpdateLead: (leadId: string, updates: Partial<LeadRecord>) => Promise<void>;
  onAddNote: (leadId: string, content: string) => Promise<void>;
  onDeleteNote: (leadId: string, noteId: string) => Promise<void>;
  onLogCall: (leadId: string, callData: {
    outcome: CallOutcome;
    callDate?: string;
    durationSeconds?: number;
    notes: string;
    nextAction?: string;
    callbackDate?: string;
  }) => Promise<void>;
  onOpenReminderModal: (lead: LeadRecord) => void;
  onCompleteReminder: (reminderId: string) => Promise<void>;
  onDeleteReminder: (reminderId: string) => Promise<void>;
  onScheduleMeeting?: (lead: LeadRecord) => void;
  onSelectAppointment?: (appointment: AppointmentRecord) => void;
  onToggleDialed?: (leadId: string, isDialed: boolean) => Promise<void> | void;
}

const STATUS_CONFIG: Record<LeadStatus, { label: string; bg: string; text: string; border: string }> = {
  NEW: { label: 'New', bg: 'bg-blue-500/20', text: 'text-blue-400', border: 'border-blue-500/30' },
  INTERESTED: { label: 'Interested', bg: 'bg-emerald-500/20', text: 'text-emerald-400', border: 'border-emerald-500/30' },
  SCHEDULED: { label: 'Scheduled', bg: 'bg-indigo-500/20', text: 'text-indigo-400', border: 'border-indigo-500/30' },
  TALK_LATER: { label: 'Talk Later', bg: 'bg-amber-500/20', text: 'text-amber-400', border: 'border-amber-500/30' },
  NOT_INTERESTED: { label: 'Not Interested', bg: 'bg-slate-800/90', text: 'text-slate-300', border: 'border-slate-600/80' },
  DNC: { label: 'Do Not Contact', bg: 'bg-rose-500/20', text: 'text-rose-400', border: 'border-rose-500/30' },
};

export const LeadDetailModal: React.FC<LeadDetailModalProps> = ({
  lead,
  reminders = [],
  appointments = [],
  onClose,
  onUpdateStatus,
  onUpdateLead,
  onAddNote,
  onDeleteNote,
  onLogCall,
  onOpenReminderModal,
  onCompleteReminder,
  onDeleteReminder,
  onScheduleMeeting,
  onSelectAppointment,
  onToggleDialed
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'call' | 'notes' | 'reminders' | 'meetings' | 'timeline'>('overview');
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [showDncConfirm, setShowDncConfirm] = useState(false);
  const [dncReason, setDncReason] = useState('');
  
  // Edit Form state
  const [editFormData, setEditFormData] = useState({
    companyName: '',
    ownerName: '',
    phone: '',
    website: '',
    email: '',
    address: '',
    city: '',
    state: '',
    zip: '',
    category: '',
    recommendedService: ''
  });

  // Call Logging state
  const [callOutcome, setCallOutcome] = useState<CallOutcome>('SPOKE_WITH_OWNER');
  const [callDuration, setCallDuration] = useState('3'); // minutes
  const [callNotes, setCallNotes] = useState('');
  const [callNextAction, setCallNextAction] = useState('');
  const [isLoggingCall, setIsLoggingCall] = useState(false);

  // New Note state
  const [newNoteContent, setNewNoteContent] = useState('');
  const [isAddingNote, setIsAddingNote] = useState(false);

  // Sync edit form data when lead changes
  React.useEffect(() => {
    if (lead) {
      setEditFormData({
        companyName: lead.companyName || '',
        ownerName: lead.ownerName || '',
        phone: lead.phone || '',
        website: lead.website || '',
        email: lead.email || '',
        address: lead.address || '',
        city: lead.city || '',
        state: lead.state || '',
        zip: lead.zip || '',
        category: lead.category || '',
        recommendedService: lead.recommendedService || ''
      });
      setIsEditing(false);
      setShowDncConfirm(false);
    }
  }, [lead?.id]);

  if (!lead) return null;

  const copyPhone = () => {
    if (lead.phone) {
      navigator.clipboard.writeText(lead.phone);
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 2000);
      if (onToggleDialed) {
        onToggleDialed(lead.id, true);
      }
    }
  };

  const handleStatusSelect = async (status: LeadStatus) => {
    if (status === 'DNC') {
      setShowDncConfirm(true);
      return;
    }
    await onUpdateStatus(lead.id, status);
  };

  const confirmDnc = async () => {
    await onUpdateStatus(lead.id, 'DNC', dncReason || 'Customer requested Do Not Contact');
    setShowDncConfirm(false);
    setDncReason('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateLead(lead.id, editFormData);
    setIsEditing(false);
  };

  const handleLogCallSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!callNotes.trim()) return;

    try {
      setIsLoggingCall(true);
      const durationSecs = Math.max(0, parseInt(callDuration, 10) * 60) || 0;
      await onLogCall(lead.id, {
        outcome: callOutcome,
        durationSeconds: durationSecs,
        notes: callNotes.trim(),
        nextAction: callNextAction.trim() || undefined
      });
      setCallNotes('');
      setCallNextAction('');
      setActiveTab('notes');
    } finally {
      setIsLoggingCall(false);
    }
  };

  const handleAddNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteContent.trim()) return;

    try {
      setIsAddingNote(true);
      await onAddNote(lead.id, newNoteContent.trim());
      setNewNoteContent('');
    } finally {
      setIsAddingNote(false);
    }
  };

  const leadReminders = reminders.filter(r => r.leadId === lead.id);
  const pendingReminders = leadReminders.filter(r => r.status === 'PENDING');
  const leadAppointments = appointments.filter(a => a.leadId === lead.id);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-4xl w-full overflow-hidden shadow-2xl space-y-0 my-6 flex flex-col max-h-[90vh] ph-mask">
        
        {/* Top Header */}
        <div className="p-6 bg-slate-950 border-b border-slate-800 shrink-0">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            
            {/* Title & Status Badge */}
            <div>
              <div className="flex items-center space-x-2.5 mb-2">
                <span className={`inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-xs font-bold border uppercase tracking-wider whitespace-nowrap ${STATUS_CONFIG[lead.status].bg} ${STATUS_CONFIG[lead.status].text} ${STATUS_CONFIG[lead.status].border}`}>
                  {STATUS_CONFIG[lead.status].label}
                </span>

                {lead.status === 'DNC' && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-rose-500/30 text-rose-300 border border-rose-500/50 flex items-center space-x-1">
                    <ShieldAlert className="w-3 h-3 text-rose-400" />
                    <span>DNC RESTRICTED</span>
                  </span>
                )}

                {lead.category && (
                  <span className="text-xs text-slate-400 bg-slate-800/80 px-2.5 py-0.5 rounded-full border border-slate-700/60">
                    {lead.category}
                  </span>
                )}
              </div>

              <h2 className="text-2xl font-extrabold text-white tracking-tight flex items-center space-x-3">
                <span>{lead.companyName}</span>
              </h2>

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 mt-2">
                <span className="text-slate-300 font-semibold">
                  Owner: {lead.ownerName || 'Unknown'}
                </span>

                {lead.phone && (
                  <span className="flex items-center space-x-1 font-mono text-cyan-300 bg-cyan-950/40 px-2 py-0.5 rounded border border-cyan-800/50">
                    <Phone className="w-3 h-3 text-cyan-400" />
                    <span>{lead.phone}</span>
                  </span>
                )}

                {lead.city && (
                  <span className="flex items-center space-x-1 text-slate-400">
                    <MapPin className="w-3 h-3 text-slate-500" />
                    <span>{lead.city}, {lead.state}</span>
                  </span>
                )}
              </div>
            </div>

            {/* Header Actions */}
            <div className="flex items-center space-x-2">
              {lead.phone && (
                <a
                  href={`tel:${lead.phone}`}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-lg shadow-emerald-600/20 transition-all"
                  title="Call now using device phone dialer"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>Call</span>
                </a>
              )}

              <button
                onClick={() => onOpenReminderModal(lead)}
                className="px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-lg shadow-blue-600/20 transition-all"
                title="Schedule Follow-up Reminder"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Follow-up</span>
              </button>

              {onScheduleMeeting && (
                <button
                  onClick={() => onScheduleMeeting(lead)}
                  className="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-lg shadow-indigo-600/20 transition-all"
                  title="Schedule Calendar Meeting with this Lead"
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>Meeting</span>
                </button>
              )}

              <button
                onClick={onClose}
                className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

          </div>

          {/* Quick Lead Status Selector */}
          <div className="mt-5 pt-4 border-t border-slate-800/80 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-400 mr-1">Update Status:</span>
            {(['NEW', 'INTERESTED', 'SCHEDULED', 'TALK_LATER', 'NOT_INTERESTED', 'DNC'] as LeadStatus[]).map((st) => {
              const isSelected = lead.status === st;
              return (
                <button
                  key={st}
                  onClick={() => handleStatusSelect(st)}
                  className={`px-3 py-1 rounded-xl text-xs font-semibold border transition-all ${
                    isSelected 
                      ? `${STATUS_CONFIG[st].bg} ${STATUS_CONFIG[st].text} ${STATUS_CONFIG[st].border} ring-2 ring-blue-500/30` 
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                  }`}
                >
                  {STATUS_CONFIG[st].label}
                </button>
              );
            })}
          </div>
        </div>

        {/* DNC Explicit Confirmation Dialog */}
        {showDncConfirm && (
          <div className="p-4 bg-rose-950/80 border-b border-rose-500/40 text-rose-200 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-fadeIn">
            <div className="flex items-start space-x-3">
              <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <strong className="text-white block font-bold text-sm">Confirm Do Not Contact (DNC) Designation</strong>
                <span>Are you sure? This will permanently cancel all pending follow-up reminders and remove this lead from active calling queues.</span>
                <input
                  type="text"
                  placeholder="Optional reason for DNC (e.g. Hostile decline, Asked to be removed)"
                  value={dncReason}
                  onChange={(e) => setDncReason(e.target.value)}
                  className="mt-2 w-full max-w-md bg-slate-900 border border-rose-500/30 rounded-lg px-2.5 py-1 text-xs text-white placeholder-rose-300/50 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center space-x-2 shrink-0">
              <button
                onClick={() => setShowDncConfirm(false)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={confirmDnc}
                className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-lg shadow-md"
              >
                Confirm DNC
              </button>
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="px-6 bg-slate-950/50 border-b border-slate-800 flex items-center space-x-6 text-xs font-semibold shrink-0">
          <button
            onClick={() => setActiveTab('overview')}
            className={`py-3 border-b-2 transition-colors flex items-center space-x-1.5 ${
              activeTab === 'overview' ? 'border-blue-500 text-blue-400' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Lead Info & Details</span>
          </button>

          <button
            onClick={() => setActiveTab('call')}
            className={`py-3 border-b-2 transition-colors flex items-center space-x-1.5 ${
              activeTab === 'call' ? 'border-blue-500 text-blue-400' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>Log Call ({lead.callLogs?.length || 0})</span>
          </button>

          <button
            onClick={() => setActiveTab('notes')}
            className={`py-3 border-b-2 transition-colors flex items-center space-x-1.5 ${
              activeTab === 'notes' ? 'border-blue-500 text-blue-400' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Call Notes ({lead.notes?.length || 0})</span>
          </button>

          <button
            onClick={() => setActiveTab('reminders')}
            className={`py-3 border-b-2 transition-colors flex items-center space-x-1.5 ${
              activeTab === 'reminders' ? 'border-blue-500 text-blue-400' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Reminders ({pendingReminders.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('meetings')}
            className={`py-3 border-b-2 transition-colors flex items-center space-x-1.5 ${
              activeTab === 'meetings' ? 'border-blue-500 text-blue-400' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Meetings ({leadAppointments.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('timeline')}
            className={`py-3 border-b-2 transition-colors flex items-center space-x-1.5 ${
              activeTab === 'timeline' ? 'border-blue-500 text-blue-400' : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Activity History</span>
          </button>
        </div>

        {/* Tab Content Body (Scrollable) */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 scrollbar-thin">
          
          {/* TAB 1: OVERVIEW & EDIT */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-white uppercase tracking-wider">
                  Contact & Business Profile
                </h4>
                <button
                  onClick={() => setIsEditing(!isEditing)}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition-all"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{isEditing ? 'Cancel Editing' : 'Edit Lead Details'}</span>
                </button>
              </div>

              {isEditing ? (
                <form onSubmit={handleSaveEdit} className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-950 p-5 rounded-2xl border border-slate-800">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">Company Name *</label>
                    <input
                      type="text"
                      required
                      value={editFormData.companyName}
                      onChange={(e) => setEditFormData({ ...editFormData, companyName: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">Business Owner / Contact Name</label>
                    <input
                      type="text"
                      value={editFormData.ownerName}
                      onChange={(e) => setEditFormData({ ...editFormData, ownerName: e.target.value })}
                      placeholder="e.g. John Doe (Owner)"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">Phone Number</label>
                    <input
                      type="text"
                      value={editFormData.phone}
                      onChange={(e) => setEditFormData({ ...editFormData, phone: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">Website URL</label>
                    <input
                      type="text"
                      value={editFormData.website}
                      onChange={(e) => setEditFormData({ ...editFormData, website: e.target.value })}
                      placeholder="https://example.com"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">Email Address</label>
                    <input
                      type="email"
                      value={editFormData.email}
                      onChange={(e) => setEditFormData({ ...editFormData, email: e.target.value })}
                      placeholder="contact@business.com"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">Street Address</label>
                    <input
                      type="text"
                      value={editFormData.address}
                      onChange={(e) => setEditFormData({ ...editFormData, address: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-400 mb-1">City</label>
                      <input
                        type="text"
                        value={editFormData.city}
                        onChange={(e) => setEditFormData({ ...editFormData, city: e.target.value })}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-400 mb-1">State</label>
                      <input
                        type="text"
                        value={editFormData.state}
                        onChange={(e) => setEditFormData({ ...editFormData, state: e.target.value })}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-400 mb-1">Zip</label>
                      <input
                        type="text"
                        value={editFormData.zip}
                        onChange={(e) => setEditFormData({ ...editFormData, zip: e.target.value })}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">Recommended Service</label>
                    <input
                      type="text"
                      value={editFormData.recommendedService}
                      onChange={(e) => setEditFormData({ ...editFormData, recommendedService: e.target.value })}
                      placeholder="e.g. Website Redesign & SEO"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="sm:col-span-2 pt-2 flex justify-end space-x-2">
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="px-4 py-2 bg-slate-800 text-slate-300 text-xs font-semibold rounded-xl"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl flex items-center space-x-1.5 shadow-md"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Changes</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  
                  {/* Contact Info Card */}
                  <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 space-y-3 text-xs">
                    <span className="text-slate-400 font-bold uppercase tracking-wider block mb-1">
                      Direct Contact Channels
                    </span>

                    <div className="flex items-center justify-between py-1.5 border-b border-slate-800/80">
                      <span className="text-slate-400 flex items-center space-x-1.5">
                        <Phone className="w-3.5 h-3.5 text-slate-500" />
                        <span>Phone:</span>
                      </span>
                      {lead.phone ? (
                        <div className="flex items-center space-x-2">
                          <a 
                            href={`tel:${lead.phone}`} 
                            onClick={() => onToggleDialed && onToggleDialed(lead.id, true)}
                            className="font-mono text-cyan-300 hover:underline font-bold"
                            title="Click to call & mark as dialed"
                          >
                            {lead.phone}
                          </a>
                          <button
                            onClick={copyPhone}
                            className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-white transition-colors"
                            title="Copy Phone Number & Mark as Dialed"
                          >
                            {copiedPhone ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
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
                        <span className="text-slate-600 italic">No Phone Available</span>
                      )}
                    </div>

                    <div className="flex items-center justify-between py-1.5 border-b border-slate-800/80">
                      <span className="text-slate-400 flex items-center space-x-1.5">
                        <Globe className="w-3.5 h-3.5 text-slate-500" />
                        <span>Website:</span>
                      </span>
                      {lead.website ? (
                        <a
                          href={lead.website.startsWith('http') ? lead.website : `http://${lead.website}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-400 hover:underline flex items-center space-x-1 truncate max-w-[180px]"
                        >
                          <span className="truncate">{lead.website.replace(/^https?:\/\//, '')}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ) : (
                        <span className="text-slate-600 italic">No Website Listed</span>
                      )}
                    </div>

                    <div className="flex items-center justify-between py-1.5 border-b border-slate-800/80">
                      <span className="text-slate-400 flex items-center space-x-1.5">
                        <Mail className="w-3.5 h-3.5 text-slate-500" />
                        <span>Email:</span>
                      </span>
                      {lead.email ? (
                        <a href={`mailto:${lead.email}`} className="text-slate-200 hover:underline font-mono">
                          {lead.email}
                        </a>
                      ) : (
                        <span className="text-slate-600 italic">No Public Email</span>
                      )}
                    </div>

                    <div className="flex items-start justify-between py-1.5">
                      <span className="text-slate-400 flex items-center space-x-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-500" />
                        <span>Location:</span>
                      </span>
                      <span className="text-slate-200 text-right max-w-[200px]">
                        {lead.address || `${lead.city || ''}, ${lead.state || ''} ${lead.zip || ''}`}
                      </span>
                    </div>

                  </div>

                  {/* CRM Meta Card */}
                  <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 space-y-3 text-xs">
                    <span className="text-slate-400 font-bold uppercase tracking-wider block mb-1">
                      CRM & Follow-up Status
                    </span>

                    <div className="flex items-center justify-between py-1.5 border-b border-slate-800/80">
                      <span className="text-slate-400">Current Status:</span>
                      <span className={`font-bold ${STATUS_CONFIG[lead.status].text}`}>
                        {STATUS_CONFIG[lead.status].label}
                      </span>
                    </div>

                    <div className="flex items-center justify-between py-1.5 border-b border-slate-800/80">
                      <span className="text-slate-400">Last Contacted:</span>
                      <span className="text-slate-200 font-mono">
                        {lead.lastContactedAt ? new Date(lead.lastContactedAt).toLocaleString() : 'Never contacted'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between py-1.5 border-b border-slate-800/80">
                      <span className="text-slate-400">Next Scheduled Follow-up:</span>
                      {(() => {
                        const fu = formatFollowUpDateTime(lead);
                        if (!fu) {
                          return <span className="font-mono text-slate-500 italic">None scheduled</span>;
                        }
                        return (
                          <span className="font-mono font-bold text-amber-400">
                            {fu.dateStr}{fu.timeStr ? ` · ${fu.timeStr}` : ' (Time not set)'}
                          </span>
                        );
                      })()}
                    </div>

                    <div className="flex items-center justify-between py-1.5">
                      <span className="text-slate-400">Lead Added On:</span>
                      <span className="text-slate-400 font-mono">
                        {new Date(lead.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>

                </div>
              )}

            </div>
          )}

          {/* TAB 2: LOG COLD CALL */}
          {activeTab === 'call' && (
            <div className="space-y-6">
              
              <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div>
                    <h4 className="text-sm font-bold text-white">Log Cold Calling Outcome</h4>
                    <p className="text-xs text-slate-400">Record conversation details, outcomes, and set next steps.</p>
                  </div>
                  {lead.phone && (
                    <a
                      href={`tel:${lead.phone}`}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-md"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      <span>Dial {lead.phone}</span>
                    </a>
                  )}
                </div>

                <form onSubmit={handleLogCallSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Call Outcome *
                      </label>
                      <select
                        value={callOutcome}
                        onChange={(e) => setCallOutcome(e.target.value as CallOutcome)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-blue-500"
                      >
                        <option value="SPOKE_WITH_OWNER">Spoke with Business Owner</option>
                        <option value="MEETING_BOOKED">Meeting / Demo Booked</option>
                        <option value="CALLBACK_REQUESTED">Requested Callback</option>
                        <option value="GATEKEEPER">Gatekeeper / Receptionist</option>
                        <option value="LEFT_VOICEMAIL">Left Voicemail</option>
                        <option value="NO_ANSWER">No Answer</option>
                        <option value="NOT_INTERESTED">Not Interested</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Call Duration (Minutes)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="180"
                        value={callDuration}
                        onChange={(e) => setCallDuration(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Conversation Notes *
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={callNotes}
                      onChange={(e) => setCallNotes(e.target.value)}
                      placeholder="e.g. Spoke with the owner. They currently have an outdated site without mobile responsiveness. Interested in reviewing the AI landing page preview next Tuesday."
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 resize-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Next Action / Next Step
                    </label>
                    <input
                      type="text"
                      value={callNextAction}
                      onChange={(e) => setCallNextAction(e.target.value)}
                      placeholder="e.g. Send landing page demo link and follow up via email"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="flex items-center justify-end space-x-3 pt-2">
                    <button
                      type="submit"
                      disabled={isLoggingCall}
                      className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-blue-600/30 flex items-center space-x-2 transition-all disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{isLoggingCall ? 'Saving Call...' : 'Save Call Log'}</span>
                    </button>
                  </div>
                </form>
              </div>

              {/* Historical Calls */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Past Call History ({lead.callLogs?.length || 0})
                </h4>

                {(!lead.callLogs || lead.callLogs.length === 0) ? (
                  <div className="p-8 text-center bg-slate-950/40 rounded-2xl border border-slate-800 text-slate-500 text-xs">
                    No calls recorded yet for this prospect.
                  </div>
                ) : (
                  lead.callLogs.map((call) => (
                    <div key={call.id} className="p-4 bg-slate-950 rounded-2xl border border-slate-800 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20">
                          {call.outcome.replace(/_/g, ' ')}
                        </span>
                        <span className="text-slate-400 font-mono">
                          {new Date(call.callDate).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-slate-200 leading-relaxed">{call.notes}</p>
                      {call.nextAction && (
                        <div className="text-[11px] text-emerald-400 font-medium">
                          Next Action: {call.nextAction}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

            </div>
          )}

          {/* TAB 3: CALL NOTES */}
          {activeTab === 'notes' && (
            <div className="space-y-6">
              
              {/* Add Note Box */}
              <form onSubmit={handleAddNoteSubmit} className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-3">
                <label className="block text-xs font-bold text-white">
                  Add Quick Note / Call Summary
                </label>
                <textarea
                  rows={2}
                  value={newNoteContent}
                  onChange={(e) => setNewNoteContent(e.target.value)}
                  placeholder="Record an important takeaway, owner preference, or agency follow-up note..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 resize-none"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isAddingNote || !newNoteContent.trim()}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl flex items-center space-x-1.5 transition-all disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isAddingNote ? 'Adding...' : 'Add Note'}</span>
                  </button>
                </div>
              </form>

              {/* Notes List */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Timeline Notes ({lead.notes?.length || 0})
                </h4>

                {(!lead.notes || lead.notes.length === 0) ? (
                  <div className="p-8 text-center bg-slate-950/40 rounded-2xl border border-slate-800 text-slate-500 text-xs">
                    No notes recorded yet.
                  </div>
                ) : (
                  lead.notes.map((note) => (
                    <div key={note.id} className="p-4 bg-slate-950 rounded-2xl border border-slate-800 space-y-2 text-xs group">
                      <div className="flex items-center justify-between text-slate-400">
                        <span className="font-semibold text-slate-300">{note.author || 'Sales Rep'}</span>
                        <div className="flex items-center space-x-2">
                          <span className="font-mono text-[11px]">
                            {new Date(note.createdAt).toLocaleString()}
                          </span>
                          <button
                            onClick={() => onDeleteNote(lead.id, note.id)}
                            className="p-1 text-slate-500 hover:text-rose-400 opacity-60 group-hover:opacity-100 transition-opacity"
                            title="Delete note"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-slate-200 leading-relaxed whitespace-pre-wrap">{note.content}</p>
                    </div>
                  ))
                )}
              </div>

            </div>
          )}

          {/* TAB 4: REMINDERS */}
          {activeTab === 'reminders' && (
            <div className="space-y-5">
              
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-white">Scheduled Follow-ups</h4>
                  <p className="text-xs text-slate-400">Active reminders and automated email alerts for this lead.</p>
                </div>

                <button
                  onClick={() => onOpenReminderModal(lead)}
                  className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl flex items-center space-x-1.5 shadow-md"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Reminder</span>
                </button>
              </div>

              {leadReminders.length === 0 ? (
                <div className="p-12 text-center bg-slate-950/40 rounded-2xl border border-slate-800 text-slate-500 text-xs space-y-2">
                  <Bell className="w-8 h-8 text-slate-600 mx-auto" />
                  <p>No reminders scheduled for this lead yet.</p>
                  <button
                    onClick={() => onOpenReminderModal(lead)}
                    className="text-blue-400 hover:underline font-bold"
                  >
                    + Schedule your first follow-up
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {leadReminders.map((rem) => {
                    const isDue = new Date(rem.dueDateTimeIso).getTime() <= Date.now() && rem.status === 'PENDING';
                    return (
                      <div
                        key={rem.id}
                        className={`p-4 rounded-2xl border text-xs space-y-2 transition-all ${
                          rem.status === 'COMPLETED' ? 'bg-slate-950/60 border-slate-800 opacity-60' :
                          rem.status === 'CANCELED' ? 'bg-slate-950/40 border-slate-800 line-through opacity-40' :
                          isDue ? 'bg-amber-950/30 border-amber-500/40 shadow-lg' : 'bg-slate-950 border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <span className="font-bold text-white text-sm">{rem.title}</span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-500/10 text-blue-400 border border-blue-500/20">
                              {rem.type}
                            </span>
                            {isDue && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase bg-amber-500/20 text-amber-300 border border-amber-500/30 animate-pulse">
                                OVERDUE / DUE NOW
                              </span>
                            )}
                          </div>

                          <div className="flex items-center space-x-2">
                            {rem.status === 'PENDING' && (
                              <button
                                onClick={() => onCompleteReminder(rem.id)}
                                className="px-2.5 py-1 bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white rounded-lg text-xs font-semibold flex items-center space-x-1"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Mark Done</span>
                              </button>
                            )}

                            <button
                              onClick={() => onDeleteReminder(rem.id)}
                              className="p-1 text-slate-500 hover:text-rose-400"
                              title="Delete reminder"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {rem.description && (
                          <p className="text-slate-300">{rem.description}</p>
                        )}

                        <div className="flex flex-wrap items-center gap-4 text-slate-400 text-[11px] pt-1 border-t border-slate-800/60">
                          <span className="flex items-center space-x-1 text-amber-300 font-mono font-semibold">
                            <Clock className="w-3.5 h-3.5 text-amber-400" />
                            <span>{rem.dueDate} at {rem.dueTime} ({rem.timeZone})</span>
                          </span>

                          {rem.emailNotification && (
                            <span className="flex items-center space-x-1 text-slate-400">
                              <Mail className="w-3.5 h-3.5 text-slate-500" />
                              <span>Email to: {rem.recipientEmail}</span>
                              {rem.emailDeliveryStatus === 'SENT' && (
                                <span className="text-emerald-400 font-bold ml-1">(Sent ✓)</span>
                              )}
                            </span>
                          )}
                        </div>

                      </div>
                    );
                  })}
                </div>
              )}

            </div>
          )}

          {/* TAB: SCHEDULED MEETINGS & APPOINTMENTS */}
          {activeTab === 'meetings' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                    Scheduled Meetings &amp; Appointments
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Client meetings, discovery calls, and demos linked to {lead.companyName}
                  </p>
                </div>

                {onScheduleMeeting && (
                  <button
                    onClick={() => onScheduleMeeting(lead)}
                    className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-md shadow-blue-600/20 transition-all"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Schedule Meeting</span>
                  </button>
                )}
              </div>

              {leadAppointments.length === 0 ? (
                <div className="p-12 text-center bg-slate-950/40 rounded-2xl border border-slate-800 text-slate-500 text-xs space-y-2">
                  <Calendar className="w-8 h-8 text-slate-600 mx-auto" />
                  <p>No meetings scheduled with this lead yet.</p>
                  {onScheduleMeeting && (
                    <button
                      onClick={() => onScheduleMeeting(lead)}
                      className="text-blue-400 hover:underline font-bold"
                    >
                      + Schedule your first meeting with this client
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {leadAppointments.map((appt) => {
                    const isUpcoming = appt.status === 'SCHEDULED' && new Date(appt.endDateTimeIso).getTime() >= Date.now();
                    const isPast = appt.status === 'SCHEDULED' && new Date(appt.endDateTimeIso).getTime() < Date.now();

                    const statusStyle = {
                      SCHEDULED: isPast ? 'bg-rose-500/10 text-rose-300 border-rose-500/30' : 'bg-blue-500/10 text-blue-300 border-blue-500/30',
                      COMPLETED: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
                      CANCELLED: 'bg-slate-800 text-slate-400 border-slate-700',
                      NO_SHOW: 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                    }[appt.status];

                    return (
                      <div
                        key={appt.id}
                        className={`p-4 rounded-2xl border text-xs space-y-2 transition-all bg-slate-950 border-slate-800 hover:border-slate-700`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <span className="font-bold text-white text-sm">{appt.title}</span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${statusStyle}`}>
                              {appt.status.replace(/_/g, ' ')}
                            </span>
                            {isPast && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase bg-rose-500/20 text-rose-300 border border-rose-500/30">
                                Overdue
                              </span>
                            )}
                          </div>

                          <div className="flex items-center space-x-2">
                            {appt.locationOrLink && appt.locationOrLink.startsWith('http') && (
                              <a
                                href={appt.locationOrLink}
                                target="_blank"
                                rel="noreferrer"
                                className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold flex items-center space-x-1"
                              >
                                <span>Join</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}

                            {onSelectAppointment && (
                              <button
                                onClick={() => {
                                  onClose();
                                  onSelectAppointment(appt);
                                }}
                                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg text-xs font-semibold"
                              >
                                View Details
                              </button>
                            )}
                          </div>
                        </div>

                        {appt.description && (
                          <p className="text-slate-300">{appt.description}</p>
                        )}

                        {appt.outcomeNotes && (
                          <div className="p-2 rounded-lg bg-emerald-950/30 border border-emerald-500/20 text-emerald-300 text-[11px]">
                            <strong>Outcome:</strong> {appt.outcomeNotes}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-4 text-slate-400 text-[11px] pt-1 border-t border-slate-800/60">
                          <span className="flex items-center space-x-1 text-blue-300 font-semibold">
                            <Calendar className="w-3.5 h-3.5 text-blue-400" />
                            <span>{appt.date} at {appt.startTime} – {appt.endTime}</span>
                          </span>

                          <span className="flex items-center space-x-1 text-slate-400">
                            <Clock className="w-3.5 h-3.5" />
                            <span>{appt.durationMinutes} mins ({appt.timeZone})</span>
                          </span>

                          {appt.locationOrLink && (
                            <span className="flex items-center space-x-1 text-slate-400 truncate max-w-xs">
                              <Video className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              <span className="truncate">{appt.locationOrLink}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: ACTIVITY TIMELINE */}
          {activeTab === 'timeline' && (
            <div className="space-y-4">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Audit Trail & Event History
              </h4>

              {(!lead.activities || lead.activities.length === 0) ? (
                <div className="p-8 text-center bg-slate-950/40 rounded-2xl border border-slate-800 text-slate-500 text-xs">
                  No activity logged yet.
                </div>
              ) : (
                <div className="relative pl-6 space-y-4 border-l-2 border-slate-800">
                  {lead.activities.map((act) => (
                    <div key={act.id} className="relative group">
                      <div className="absolute -left-[31px] top-1 w-3 h-3 rounded-full bg-blue-500 border-2 border-slate-900 group-hover:scale-125 transition-transform" />
                      <div className="text-[11px] text-slate-500 font-mono">
                        {new Date(act.timestamp).toLocaleString()}
                      </div>
                      <div className="text-xs font-semibold text-slate-200 mt-0.5">
                        {act.description}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between shrink-0">
          <div className="text-xs text-slate-500">
            ID: <span className="font-mono text-slate-400">{lead.id}</span>
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
};
