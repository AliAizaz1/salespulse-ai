import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, 
  Calendar as CalendarIcon, 
  Clock, 
  User, 
  Building2, 
  Phone, 
  Mail, 
  Globe, 
  Video, 
  MapPin, 
  AlignLeft, 
  CheckCircle2, 
  AlertCircle, 
  Search,
  Bell,
  Sparkles,
  Link,
  Plus
} from 'lucide-react';
import { 
  LeadRecord, 
  AppointmentRecord, 
  AppointmentType, 
  AppointmentStatus,
  AppointmentConflictDetails 
} from '../types';
import { ConflictModal } from './ConflictModal';

interface MeetingModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialLead?: LeadRecord | null;
  initialDate?: string;
  initialTime?: string;
  initialAppointment?: AppointmentRecord | null;
  leads: LeadRecord[];
  onSaveAppointment: (apptData: {
    id?: string;
    title: string;
    clientName: string;
    contactPerson?: string;
    phone?: string;
    email?: string;
    website?: string;
    leadId?: string;
    type: AppointmentType;
    date: string;
    startTime: string;
    durationMinutes: number;
    timeZone: string;
    locationOrLink?: string;
    description?: string;
    internalNotes?: string;
    status?: AppointmentStatus;
    emailReminderOffsetMinutes?: number;
    addToLeads?: boolean;
  }) => Promise<void>;
  isSmtpConfigured?: boolean;
  onOpenSettings?: () => void;
}

const APPOINTMENT_TYPES: { type: AppointmentType; label: string; icon: string }[] = [
  { type: 'CLIENT_MEETING', label: 'Client Meeting', icon: '🤝' },
  { type: 'DISCOVERY_CALL', label: 'Discovery Call', icon: '🔍' },
  { type: 'SALES_CALL', label: 'Sales Call', icon: '💼' },
  { type: 'FOLLOW_UP_CALL', label: 'Follow-up Call', icon: '📞' },
  { type: 'DEMO_PRESENTATION', label: 'Demo / Presentation', icon: '🖥️' },
  { type: 'CONSULTATION', label: 'Consultation', icon: '💡' },
  { type: 'OTHER', label: 'Other', icon: '📌' },
];

const DURATION_PRESETS = [15, 30, 45, 60, 90];

const TIMEZONES = [
  { value: 'Asia/Karachi', label: 'Asia/Karachi (PKT - UTC+5)' },
  { value: 'Asia/Dubai', label: 'Asia/Dubai (GST - UTC+4)' },
  { value: 'America/New_York', label: 'America/New_York (EST/EDT)' },
  { value: 'Europe/London', label: 'Europe/London (GMT/BST)' },
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
];

const REMINDER_OPTIONS = [
  { value: 0, label: 'At meeting time (0m)' },
  { value: 15, label: '15 minutes before (Recommended)' },
  { value: 30, label: '30 minutes before' },
  { value: 60, label: '1 hour before' },
  { value: 1440, label: '1 day before' },
  { value: -1, label: 'No email reminder' }
];

export const MeetingModal: React.FC<MeetingModalProps> = ({
  isOpen,
  onClose,
  initialLead,
  initialDate,
  initialTime,
  initialAppointment,
  leads,
  onSaveAppointment,
  isSmtpConfigured = false,
  onOpenSettings
}) => {
  const isEditing = Boolean(initialAppointment);

  // Form State
  const [title, setTitle] = useState('');
  const [clientName, setClientName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [selectedLeadId, setSelectedLeadId] = useState<string>('');
  const [type, setType] = useState<AppointmentType>('CLIENT_MEETING');
  const [date, setDate] = useState('');
  const [startTime, setStartTime] = useState('10:00');
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [customDuration, setCustomDuration] = useState<string>('');
  const [timeZone, setTimeZone] = useState('Asia/Karachi');
  const [locationOrLink, setLocationOrLink] = useState('');
  const [description, setDescription] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [status, setStatus] = useState<AppointmentStatus>('SCHEDULED');
  const [emailReminderOffset, setEmailReminderOffset] = useState<number>(15);
  const [addToLeads, setAddToLeads] = useState(false);

  // Client Search in modal
  const [leadSearchQuery, setLeadSearchQuery] = useState('');
  const [isLeadDropdownOpen, setIsLeadDropdownOpen] = useState(false);
  const [isNewClientMode, setIsNewClientMode] = useState(false);

  // Submission & Validation
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<AppointmentConflictDetails[] | null>(null);

  // Reset or Populate form on open
  useEffect(() => {
    if (!isOpen) return;

    setError(null);
    setConflicts(null);
    setIsLeadDropdownOpen(false);

    if (initialAppointment) {
      setTitle(initialAppointment.title);
      setClientName(initialAppointment.clientName);
      setContactPerson(initialAppointment.contactPerson || '');
      setPhone(initialAppointment.phone || '');
      setEmail(initialAppointment.email || '');
      setWebsite(initialAppointment.website || '');
      setSelectedLeadId(initialAppointment.leadId || '');
      setType(initialAppointment.type);
      setDate(initialAppointment.date);
      setStartTime(initialAppointment.startTime);
      setDurationMinutes(initialAppointment.durationMinutes || 30);
      setTimeZone(initialAppointment.timeZone || 'Asia/Karachi');
      setLocationOrLink(initialAppointment.locationOrLink || '');
      setDescription(initialAppointment.description || '');
      setInternalNotes(initialAppointment.internalNotes || '');
      setStatus(initialAppointment.status);
      setEmailReminderOffset(
        initialAppointment.emailReminderOffsetMinutes !== undefined
          ? initialAppointment.emailReminderOffsetMinutes
          : 15
      );
      setAddToLeads(false);
      setIsNewClientMode(!initialAppointment.leadId);
    } else {
      // New Appointment
      const targetLead = initialLead || null;
      const today = new Date();
      const defaultDate = initialDate || today.toISOString().split('T')[0];
      const defaultTime = initialTime || '10:00';

      setDate(defaultDate);
      setStartTime(defaultTime);
      setDurationMinutes(30);
      setCustomDuration('');
      setTimeZone('Asia/Karachi');
      setStatus('SCHEDULED');
      setEmailReminderOffset(15);
      setLocationOrLink('');
      setDescription('');
      setInternalNotes('');

      if (targetLead) {
        setSelectedLeadId(targetLead.id);
        setClientName(targetLead.companyName);
        setContactPerson(targetLead.ownerName || '');
        setPhone(targetLead.phone || '');
        setEmail(targetLead.email || '');
        setWebsite(targetLead.website || '');
        setTitle(`Meeting with ${targetLead.companyName}`);
        setType('CLIENT_MEETING');
        setAddToLeads(false);
        setIsNewClientMode(false);
      } else {
        setSelectedLeadId('');
        setClientName('');
        setContactPerson('');
        setPhone('');
        setEmail('devaliaizaz@gmail.com');
        setWebsite('');
        setTitle('');
        setType('CLIENT_MEETING');
        setAddToLeads(true);
        setIsNewClientMode(true);
      }
    }
  }, [isOpen, initialAppointment, initialLead, initialDate, initialTime]);

  // Filter Leads for selection
  const filteredLeads = useMemo(() => {
    if (!leadSearchQuery.trim()) return leads.slice(0, 8);
    const q = leadSearchQuery.toLowerCase();
    return leads
      .filter(l => 
        l.companyName.toLowerCase().includes(q) ||
        (l.ownerName && l.ownerName.toLowerCase().includes(q)) ||
        (l.phone && l.phone.includes(q))
      )
      .slice(0, 10);
  }, [leads, leadSearchQuery]);

  // Select an existing Lead
  const handleSelectLead = (lead: LeadRecord) => {
    setSelectedLeadId(lead.id);
    setClientName(lead.companyName);
    setContactPerson(lead.ownerName || '');
    setPhone(lead.phone || '');
    setEmail(lead.email || '');
    setWebsite(lead.website || '');
    if (!title || title.startsWith('Meeting with')) {
      setTitle(`Meeting with ${lead.companyName}`);
    }
    setIsLeadDropdownOpen(false);
    setIsNewClientMode(false);
    setLeadSearchQuery('');
  };

  // Switch to manual new client
  const handleSwitchToNewClient = () => {
    setIsNewClientMode(true);
    setSelectedLeadId('');
    setIsLeadDropdownOpen(false);
    setLeadSearchQuery('');
  };

  // Calculate End Time
  const calculatedEndTime = useMemo(() => {
    if (!startTime) return '';
    const [h, m] = startTime.split(':').map(Number);
    const dur = durationMinutes || 30;
    const totalMin = (h || 0) * 60 + (m || 0) + dur;
    const endH = Math.floor(totalMin / 60) % 24;
    const endM = totalMin % 60;
    const endH12 = endH % 12 || 12;
    const ampm = endH < 12 ? 'AM' : 'PM';
    return `${endH12}:${String(endM).padStart(2, '0')} ${ampm}`;
  }, [startTime, durationMinutes]);

  const calculatedStartTimeFormatted = useMemo(() => {
    if (!startTime) return '';
    const [h, m] = startTime.split(':').map(Number);
    const h12 = h % 12 || 12;
    const ampm = h < 12 ? 'AM' : 'PM';
    return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
  }, [startTime]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim()) {
      setError('Meeting title is required.');
      return;
    }
    if (!clientName.trim()) {
      setError('Client or Company name is required.');
      return;
    }
    if (!date) {
      setError('Meeting date is required.');
      return;
    }
    if (!startTime) {
      setError('Start time is required.');
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);
      setConflicts(null);

      await onSaveAppointment({
        id: initialAppointment?.id,
        title: title.trim(),
        clientName: clientName.trim(),
        contactPerson: contactPerson.trim() || undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        website: website.trim() || undefined,
        leadId: selectedLeadId || undefined,
        type,
        date,
        startTime,
        durationMinutes: Number(durationMinutes) || 30,
        timeZone,
        locationOrLink: locationOrLink.trim() || undefined,
        description: description.trim() || undefined,
        internalNotes: internalNotes.trim() || undefined,
        status,
        emailReminderOffsetMinutes: emailReminderOffset === -1 ? undefined : emailReminderOffset,
        addToLeads: isNewClientMode && addToLeads && !selectedLeadId
      });

      onClose();
    } catch (err: any) {
      if (err.conflict && Array.isArray(err.conflicts) && err.conflicts.length > 0) {
        setConflicts(err.conflicts);
      } else {
        setError(err.message || 'Failed to save appointment');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl shadow-blue-500/10 overflow-hidden"
        onClick={() => {
          if (isLeadDropdownOpen) setIsLeadDropdownOpen(false);
        }}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/40">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
              <CalendarIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center space-x-2">
                <span>{isEditing ? 'Edit Scheduled Meeting' : 'Schedule New Meeting / Appointment'}</span>
              </h2>
              <p className="text-xs text-slate-400">
                {isEditing ? 'Update appointment times, agenda or attendees' : 'Plan discovery calls, demos and consultations'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5 scrollbar-thin scrollbar-thumb-slate-800">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center space-x-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {/* Section: Client & Lead Selection */}
          <div className="bg-slate-950/50 p-4 rounded-xl border border-slate-800/80 space-y-4">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center space-x-1.5">
                <Building2 className="w-3.5 h-3.5 text-blue-400" />
                <span>Client &amp; Prospect Association</span>
              </label>

              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsNewClientMode(false);
                    setIsLeadDropdownOpen(true);
                  }}
                  className={`text-[11px] px-2.5 py-1 rounded-md font-medium transition-colors ${
                    !isNewClientMode && selectedLeadId
                      ? 'bg-blue-600 text-white font-semibold'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  Existing Lead ({leads.length})
                </button>
                <button
                  type="button"
                  onClick={handleSwitchToNewClient}
                  className={`text-[11px] px-2.5 py-1 rounded-md font-medium transition-colors ${
                    isNewClientMode
                      ? 'bg-blue-600 text-white font-semibold'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  + New Client
                </button>
              </div>
            </div>

            {/* If selecting an existing lead */}
            {!isNewClientMode && (
              <div className="relative">
                <div className="flex items-center space-x-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="Search existing leads by business name or contact..."
                      value={leadSearchQuery}
                      onChange={(e) => {
                        setLeadSearchQuery(e.target.value);
                        setIsLeadDropdownOpen(true);
                      }}
                      onFocus={() => setIsLeadDropdownOpen(true)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                {/* Dropdown Results */}
                {isLeadDropdownOpen && (
                  <div 
                    className="absolute z-20 top-full left-0 right-0 mt-1 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl max-h-56 overflow-y-auto divide-y divide-slate-800"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {filteredLeads.map(l => (
                      <div
                        key={l.id}
                        onClick={() => handleSelectLead(l)}
                        className={`p-3 hover:bg-slate-800/80 cursor-pointer transition-colors flex items-center justify-between ${
                          selectedLeadId === l.id ? 'bg-blue-950/40 border-l-2 border-blue-500' : ''
                        }`}
                      >
                        <div>
                          <div className="font-semibold text-xs text-white">{l.companyName}</div>
                          <div className="text-[11px] text-slate-400 flex items-center space-x-2 mt-0.5">
                            <span>{l.ownerName || 'No contact listed'}</span>
                            {l.phone && <span>• {l.phone}</span>}
                          </div>
                        </div>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                          l.status === 'SCHEDULED' ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20' :
                          l.status === 'INTERESTED' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                          'bg-slate-800 text-slate-400'
                        }`}>
                          {l.status}
                        </span>
                      </div>
                    ))}
                    {filteredLeads.length === 0 && (
                      <div className="p-3 text-xs text-slate-500 text-center">
                        No matching leads found.
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Selected Lead Banner */}
            {selectedLeadId && !isNewClientMode && (
              <div className="flex items-center justify-between p-2.5 bg-blue-950/30 border border-blue-500/20 rounded-lg text-xs">
                <div className="flex items-center space-x-2 text-blue-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Linked to CRM Lead: <strong>{clientName}</strong></span>
                </div>
                <button
                  type="button"
                  onClick={handleSwitchToNewClient}
                  className="text-[11px] text-slate-400 hover:text-white underline"
                >
                  Change
                </button>
              </div>
            )}

            {/* Client Details Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                  Company / Client Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Apex Health Clinic"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                  Contact Person
                </label>
                <input
                  type="text"
                  placeholder="e.g. Dr. Sarah Connor"
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="tel"
                    placeholder="e.g. +1 (555) 234-5678"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    placeholder="e.g. contact@apexhealth.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            </div>

            {/* Option to automatically add new client to Leads CRM */}
            {isNewClientMode && !selectedLeadId && !isEditing && (
              <label className="flex items-center space-x-2 text-xs text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={addToLeads}
                  onChange={(e) => setAddToLeads(e.target.checked)}
                  className="rounded border-slate-700 text-blue-600 focus:ring-blue-500/20 bg-slate-900"
                />
                <span className="font-medium text-slate-300">
                  Save this new client into Leads CRM with status <span className="text-blue-400 font-bold">SCHEDULED</span>
                </span>
              </label>
            )}
          </div>

          {/* Section: Meeting Title & Type */}
          <div className="space-y-3">
            <div>
              <label className="text-xs font-bold text-slate-200 uppercase tracking-wider block mb-1.5">
                Meeting Title *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Discovery Call with Apex Health"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm font-semibold text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1.5">
                Appointment Type
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {APPOINTMENT_TYPES.map(item => (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => setType(item.type)}
                    className={`flex items-center space-x-1.5 px-2.5 py-2 rounded-lg text-xs font-medium border text-left transition-all ${
                      type === item.type
                        ? 'bg-blue-600/20 border-blue-500 text-blue-300 font-semibold'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                    }`}
                  >
                    <span>{item.icon}</span>
                    <span className="truncate">{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Section: Date, Time, Duration, Timezone */}
          <div className="bg-slate-950/50 p-4 rounded-xl border border-slate-800/80 space-y-4">
            <div className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center space-x-1.5">
              <Clock className="w-3.5 h-3.5 text-blue-400" />
              <span>Schedule &amp; Time Window</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                  Meeting Date *
                </label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                  Start Time *
                </label>
                <input
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                  Time Zone
                </label>
                <select
                  value={timeZone}
                  onChange={(e) => setTimeZone(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                >
                  {TIMEZONES.map(tz => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Duration Presets */}
            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1.5">
                Meeting Duration
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {DURATION_PRESETS.map(preset => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setDurationMinutes(preset);
                      setCustomDuration('');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                      durationMinutes === preset && !customDuration
                        ? 'bg-blue-600 text-white border-blue-500 shadow-md shadow-blue-500/20'
                        : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white hover:border-slate-700'
                    }`}
                  >
                    {preset} mins
                  </button>
                ))}
                <div className="flex items-center space-x-1.5">
                  <input
                    type="number"
                    min="5"
                    max="480"
                    placeholder="Custom"
                    value={customDuration}
                    onChange={(e) => {
                      setCustomDuration(e.target.value);
                      if (e.target.value) {
                        setDurationMinutes(parseInt(e.target.value, 10) || 30);
                      }
                    }}
                    className="w-20 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                  />
                  <span className="text-[11px] text-slate-500">mins</span>
                </div>
              </div>
            </div>

            {/* Calculated Time Window Summary Banner */}
            <div className="p-3 bg-blue-950/20 border border-blue-500/20 rounded-xl flex items-center justify-between text-xs">
              <div className="flex items-center space-x-2 text-slate-300">
                <CalendarIcon className="w-4 h-4 text-blue-400" />
                <span>
                  <strong>{date || 'Selected Date'}</strong>: {calculatedStartTimeFormatted} – {calculatedEndTime} ({durationMinutes} mins)
                </span>
              </div>
              <span className="text-[10px] font-mono text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20">
                {timeZone}
              </span>
            </div>
          </div>

          {/* Section: Location / Link & Agenda */}
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-semibold text-slate-300">
                  Meeting Location or Video Link
                </label>
                <div className="flex items-center space-x-1.5">
                  <button
                    type="button"
                    onClick={() => setLocationOrLink('https://meet.google.com/new')}
                    className="text-[10px] text-blue-400 hover:underline"
                  >
                    Google Meet
                  </button>
                  <span className="text-slate-600">•</span>
                  <button
                    type="button"
                    onClick={() => setLocationOrLink('https://zoom.us/join')}
                    className="text-[10px] text-blue-400 hover:underline"
                  >
                    Zoom
                  </button>
                </div>
              </div>
              <div className="relative">
                <Video className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="https://meet.google.com/xyz or Office Address"
                  value={locationOrLink}
                  onChange={(e) => setLocationOrLink(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                Agenda / Discussion Topics
              </label>
              <textarea
                rows={2}
                placeholder="Key points to cover during the call (e.g. Website revamp presentation, proposal review)..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 resize-none"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                Internal Sales Notes
              </label>
              <textarea
                rows={2}
                placeholder="Private notes (e.g. owner was skeptical about SEO, offer 10% discount on package)..."
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 resize-none"
              />
            </div>
          </div>

          {/* Section: Email Reminder Notification */}
          <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Bell className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-bold text-slate-200">Email Reminder Notification</span>
              </div>
              <span className="text-[10px] text-slate-400 font-mono">
                devaliaizaz@gmail.com
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                  Send Reminder
                </label>
                <select
                  value={emailReminderOffset}
                  onChange={(e) => setEmailReminderOffset(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                >
                  {REMINDER_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                  Recipient Email
                </label>
                <input
                  type="email"
                  disabled
                  value="devaliaizaz@gmail.com"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-400 cursor-not-allowed"
                />
              </div>
            </div>

            {!isSmtpConfigured && (
              <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-300 text-[11px] flex items-center justify-between">
                <span>⚠️ Live SMTP email delivery requires configuring App Password in Settings.</span>
                {onOpenSettings && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="text-amber-400 font-bold underline ml-2 shrink-0"
                  >
                    Settings
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Section: Status (If editing) */}
          {isEditing && (
            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                Appointment Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as AppointmentStatus)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
              >
                <option value="SCHEDULED">SCHEDULED</option>
                <option value="COMPLETED">COMPLETED</option>
                <option value="CANCELLED">CANCELLED</option>
                <option value="NO_SHOW">NO SHOW</option>
              </select>
            </div>
          )}
        </form>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            Cancel
          </button>

          <div className="flex items-center space-x-3">
            <button
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 transition-all shadow-lg shadow-blue-600/30 flex items-center space-x-2 disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <CalendarIcon className="w-4 h-4" />
                  <span>{isEditing ? 'Update Appointment' : 'Confirm & Schedule'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Meeting Conflict Alert Modal */}
      {conflicts && conflicts.length > 0 && (
        <ConflictModal
          isOpen={Boolean(conflicts && conflicts.length > 0)}
          conflicts={conflicts}
          onChangeTime={() => setConflicts(null)}
          onCancel={() => {
            setConflicts(null);
            onClose();
          }}
        />
      )}
    </div>
  );
};