import React, { useState, useEffect } from 'react';
import { X, Calendar, Clock, Bell, Globe, Mail, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';
import { LeadRecord, ReminderRecord, ReminderType, AppointmentConflictDetails } from '../types';
import { ConflictModal } from './ConflictModal';

interface ReminderModalProps {
  isOpen: boolean;
  onClose: () => void;
  lead?: LeadRecord | null;
  reminders?: ReminderRecord[];
  isSmtpConfigured?: boolean;
  onOpenSettings?: () => void;
  onSaveReminder: (reminderData: {
    id?: string;
    leadId: string;
    title: string;
    description?: string;
    dueDate: string;
    dueTime: string;
    timeZone: string;
    type: ReminderType;
    emailNotification: boolean;
    recipientEmail: string;
  }) => Promise<void>;
}

// Generate 30-minute standard time slots from 07:00 to 21:30
const STANDARD_TIME_SLOTS: { value: string; label: string }[] = [];
for (let h = 7; h <= 21; h++) {
  for (const m of [0, 30]) {
    const hh = String(h).padStart(2, '0');
    const mm = String(m).padStart(2, '0');
    const value = `${hh}:${mm}`;
    const period = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    const label = `${h12}:${mm} ${period}`;
    STANDARD_TIME_SLOTS.push({ value, label });
  }
}

const QUICK_TIME_PRESETS = [
  { label: 'Morning (9:30 AM)', time: '09:30' },
  { label: 'Midday (12:00 PM)', time: '12:00' },
  { label: 'Afternoon (2:30 PM)', time: '14:30' },
  { label: 'Evening (5:00 PM)', time: '17:00' },
];

function format12Hour(timeStr: string): string {
  if (!timeStr || !timeStr.includes(':')) return timeStr;
  const [hStr, mStr] = timeStr.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (isNaN(h) || isNaN(m)) return timeStr;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export const ReminderModal: React.FC<ReminderModalProps> = ({
  isOpen,
  onClose,
  lead,
  reminders = [],
  isSmtpConfigured = false,
  onOpenSettings,
  onSaveReminder
}) => {
  const [existingReminderId, setExistingReminderId] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('10:00');
  const [timeZone, setTimeZone] = useState('Asia/Karachi');
  const [type, setType] = useState<ReminderType>('FOLLOW_UP');
  const [emailNotification, setEmailNotification] = useState(true);
  const [recipientEmail, setRecipientEmail] = useState('devaliaizaz@gmail.com');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<AppointmentConflictDetails[] | null>(null);

  // Initialize and prefill form when opened
  useEffect(() => {
    if (isOpen) {
      setError(null);
      setConflicts(null);

      // 1. Check if lead already has a pending reminder
      const pendingReminder = lead
        ? reminders.find(r => r.leadId === lead.id && r.status === 'PENDING')
        : null;

      if (pendingReminder) {
        setExistingReminderId(pendingReminder.id);
        setTitle(pendingReminder.title || `Follow-up with ${lead?.companyName || 'Lead'}`);
        setDescription(pendingReminder.description || '');
        setDueDate(pendingReminder.dueDate);
        setDueTime(pendingReminder.dueTime);
        setTimeZone(pendingReminder.timeZone || 'Asia/Karachi');
        setType(pendingReminder.type || 'FOLLOW_UP');
        setEmailNotification(pendingReminder.emailNotification !== false);
        setRecipientEmail(pendingReminder.recipientEmail || 'devaliaizaz@gmail.com');
      } else if (lead && (lead.nextFollowUpDate || lead.nextFollowUpAt)) {
        // 2. Lead has follow-up info on record
        setExistingReminderId(undefined);
        setTitle(`Follow-up with ${lead.companyName}`);
        setDescription('Follow up on sales pitch and discuss proposal.');
        setDueDate(lead.nextFollowUpDate || (lead.nextFollowUpAt ? lead.nextFollowUpAt.split('T')[0] : ''));
        setDueTime(lead.nextFollowUpTime || '10:00');
        setTimeZone(lead.nextFollowUpTimeZone || 'Asia/Karachi');
        setType('FOLLOW_UP');
        setEmailNotification(true);
        setRecipientEmail('devaliaizaz@gmail.com');
      } else {
        // 3. Brand new follow-up - default to tomorrow at 10:00 AM
        setExistingReminderId(undefined);
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        const yyyy = tomorrow.getFullYear();
        const mm = String(tomorrow.getMonth() + 1).padStart(2, '0');
        const dd = String(tomorrow.getDate()).padStart(2, '0');
        setDueDate(`${yyyy}-${mm}-${dd}`);
        setDueTime('10:00');
        setTimeZone('Asia/Karachi');
        setType('FOLLOW_UP');
        setEmailNotification(true);
        setRecipientEmail('devaliaizaz@gmail.com');

        if (lead) {
          setTitle(`Follow-up with ${lead.companyName}`);
          setDescription(`Follow up on sales pitch and discuss proposal.`);
        } else {
          setTitle('Cold Calling Follow-up');
          setDescription('');
        }
      }
    }
  }, [isOpen, lead, reminders]);

  if (!isOpen) return null;

  // Preset calculation helpers
  const applyPreset = (preset: 'today' | 'tomorrow' | '3days' | 'nextweek') => {
    const now = new Date();
    if (preset === 'today') {
      const in4Hours = new Date(now.getTime() + 4 * 60 * 60 * 1000);
      const yyyy = in4Hours.getFullYear();
      const mm = String(in4Hours.getMonth() + 1).padStart(2, '0');
      const dd = String(in4Hours.getDate()).padStart(2, '0');
      const hh = String(in4Hours.getHours()).padStart(2, '0');
      const min = String(in4Hours.getMinutes()).padStart(2, '0');
      setDueDate(`${yyyy}-${mm}-${dd}`);
      setDueTime(`${hh}:${min}`);
    } else if (preset === 'tomorrow') {
      const d = new Date(now);
      d.setDate(d.getDate() + 1);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      setDueDate(`${yyyy}-${mm}-${dd}`);
      setDueTime('10:00');
    } else if (preset === '3days') {
      const d = new Date(now);
      d.setDate(d.getDate() + 3);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      setDueDate(`${yyyy}-${mm}-${dd}`);
      setDueTime('11:00');
    } else if (preset === 'nextweek') {
      const d = new Date(now);
      d.setDate(d.getDate() + 7);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      setDueDate(`${yyyy}-${mm}-${dd}`);
      setDueTime('10:00');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead) {
      setError('Please select or specify a lead for this reminder.');
      return;
    }
    if (!title.trim()) {
      setError('Reminder title is required.');
      return;
    }
    if (!dueDate || !dueDate.trim()) {
      setError('Follow-up date is required.');
      return;
    }
    if (!dueTime || !dueTime.trim()) {
      setError('Follow-up time is required.');
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);
      setConflicts(null);
      await onSaveReminder({
        id: existingReminderId,
        leadId: lead.id,
        title: title.trim(),
        description: description.trim(),
        dueDate: dueDate.trim(),
        dueTime: dueTime.trim(),
        timeZone,
        type,
        emailNotification,
        recipientEmail: recipientEmail.trim() || 'devaliaizaz@gmail.com'
      });
      onClose();
    } catch (err: any) {
      if (err.conflict && Array.isArray(err.conflicts) && err.conflicts.length > 0) {
        setConflicts(err.conflicts);
      } else {
        setError(err.message || 'Failed to schedule reminder');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Determine selectable time slots, ensuring current dueTime is available
  const isPresetSlot = STANDARD_TIME_SLOTS.some(slot => slot.value === dueTime);
  const availableSlots = isPresetSlot || !dueTime
    ? STANDARD_TIME_SLOTS
    : [{ value: dueTime, label: `Custom: ${format12Hour(dueTime)}` }, ...STANDARD_TIME_SLOTS];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl space-y-0 my-8">
        
        {/* Header */}
        <div className="p-6 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
              {existingReminderId ? (
                <RefreshCw className="w-5 h-5 text-amber-400" />
              ) : (
                <Calendar className="w-5 h-5" />
              )}
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-lg font-bold text-white">
                  {existingReminderId ? 'Reschedule Follow-up Reminder' : 'Schedule Follow-up Reminder'}
                </h3>
                {existingReminderId && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/10 text-amber-300 border border-amber-500/20">
                    Existing
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                {lead ? `For: ${lead.companyName}` : 'CRM Action Reminder'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-400 text-xs flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Quick Date Presets */}
          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
              Quick Date Presets
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => applyPreset('today')}
                className="px-2.5 py-1.5 bg-slate-800/80 hover:bg-slate-700 border border-slate-700/60 rounded-xl text-xs font-semibold text-slate-300 hover:text-white transition-all text-center"
              >
                +4 Hours
              </button>
              <button
                type="button"
                onClick={() => applyPreset('tomorrow')}
                className="px-2.5 py-1.5 bg-slate-800/80 hover:bg-slate-700 border border-slate-700/60 rounded-xl text-xs font-semibold text-slate-300 hover:text-white transition-all text-center"
              >
                Tomorrow
              </button>
              <button
                type="button"
                onClick={() => applyPreset('3days')}
                className="px-2.5 py-1.5 bg-slate-800/80 hover:bg-slate-700 border border-slate-700/60 rounded-xl text-xs font-semibold text-slate-300 hover:text-white transition-all text-center"
              >
                In 3 Days
              </button>
              <button
                type="button"
                onClick={() => applyPreset('nextweek')}
                className="px-2.5 py-1.5 bg-slate-800/80 hover:bg-slate-700 border border-slate-700/60 rounded-xl text-xs font-semibold text-slate-300 hover:text-white transition-all text-center"
              >
                Next Week
              </button>
            </div>
          </div>

          {/* Reminder Title */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Reminder Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Call owner to review website proposal"
              className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none transition-all"
            />
          </div>

          {/* Type & Timezone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Reminder Type
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as ReminderType)}
                className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none"
              >
                <option value="FOLLOW_UP">Follow-up Call</option>
                <option value="CALLBACK">Callback Request</option>
                <option value="SCHEDULED_CALL">Scheduled Call</option>
                <option value="MEETING">Demo / Meeting</option>
                <option value="OTHER">Other Task</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center space-x-1">
                <Globe className="w-3.5 h-3.5 text-slate-400" />
                <span>Time Zone</span>
              </label>
              <select
                value={timeZone}
                onChange={(e) => setTimeZone(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none"
              >
                <option value="Asia/Karachi">Asia/Karachi (PKT, UTC+5)</option>
                <option value="UTC">UTC (Universal Time)</option>
                <option value="America/New_York">America/New_York (EST)</option>
                <option value="Europe/London">Europe/London (GMT/BST)</option>
                <option value="Asia/Dubai">Asia/Dubai (GST, UTC+4)</option>
              </select>
            </div>
          </div>

          {/* Date & Time Selector Section */}
          <div className="p-4 bg-slate-950/60 border border-slate-800/80 rounded-2xl space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center space-x-1.5">
                <Clock className="w-3.5 h-3.5 text-blue-400" />
                <span>Date &amp; Time Schedule</span>
              </span>
              <span className="text-[11px] font-mono text-blue-400 font-semibold bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20">
                {format12Hour(dueTime)} ({timeZone.split('/')[1] || timeZone})
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center space-x-1">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <span>Follow-up Date *</span>
                </label>
                <input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700/80 focus:border-blue-500 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center justify-between">
                  <span className="flex items-center space-x-1">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Follow-up Time Slot *</span>
                  </span>
                </label>
                <select
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700/80 focus:border-blue-500 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none font-mono"
                >
                  {availableSlots.map(slot => (
                    <option key={slot.value} value={slot.value}>
                      {slot.label} ({slot.value})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quick Time of Day Chips */}
            <div>
              <span className="text-[11px] font-medium text-slate-400 block mb-1.5">
                Quick Time Presets:
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {QUICK_TIME_PRESETS.map(preset => (
                  <button
                    key={preset.time}
                    type="button"
                    onClick={() => setDueTime(preset.time)}
                    className={`px-2 py-1 text-[11px] rounded-lg border font-medium transition-all ${
                      dueTime === preset.time
                        ? 'bg-blue-600 border-blue-500 text-white font-bold shadow-sm shadow-blue-500/30'
                        : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Exact Minute Input */}
            <div className="flex items-center justify-between pt-1 border-t border-slate-800/60">
              <span className="text-[11px] text-slate-400">
                Or enter exact minute:
              </span>
              <div className="flex items-center space-x-2">
                <input
                  type="time"
                  required
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className="bg-slate-900 border border-slate-700/80 focus:border-blue-500 rounded-lg px-2.5 py-1 text-xs text-white font-mono focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Notes / Description */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Description / Action Objective
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Key talking points or objective for this follow-up..."
              className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none resize-none"
            />
          </div>

          {/* Email Notification Toggle & Recipient */}
          <div className="p-3.5 bg-slate-950/80 border border-slate-800 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Bell className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-bold text-slate-200">Email Notification Reminder</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={emailNotification}
                  onChange={(e) => setEmailNotification(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>

            {emailNotification && (
              <div className="space-y-2">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1 flex items-center space-x-1">
                    <Mail className="w-3 h-3 text-slate-500" />
                    <span>Send Notification To Email:</span>
                  </label>
                  <input
                    type="email"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-blue-500"
                  />
                </div>

                {!isSmtpConfigured && (
                  <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-200 text-xs space-y-1.5">
                    <div className="flex items-center space-x-1.5 font-bold text-amber-300">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>Gmail SMTP App Password Required</span>
                    </div>
                    <p className="text-[11px] text-amber-200/80 leading-relaxed">
                      Google blocks automated email dispatch until a 16-character App Password is set up. Your reminder will save in the CRM, but live inbox delivery needs SMTP configured.
                    </p>
                    {onOpenSettings && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenSettings();
                        }}
                        className="text-[11px] text-amber-300 hover:text-white font-bold underline flex items-center space-x-1"
                      >
                        <span>→ Click here to configure Gmail Password in Settings</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end space-x-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl transition-colors"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-blue-600/30 flex items-center space-x-2 transition-all disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {isSubmitting 
                  ? 'Scheduling...' 
                  : existingReminderId 
                  ? 'Update Follow-up Schedule' 
                  : 'Set Follow-up Reminder'}
              </span>
            </button>
          </div>
        </form>

      </div>

      {/* Follow-up Meeting Conflict Alert Modal */}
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