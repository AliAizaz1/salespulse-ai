import React, { useState } from 'react';
import { 
  X, 
  Calendar, 
  Clock, 
  User, 
  Building2, 
  Phone, 
  Mail, 
  Globe, 
  Video, 
  ExternalLink, 
  Copy, 
  Check, 
  Edit3, 
  Trash2, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  RotateCcw, 
  Bell,
  ArrowRight
} from 'lucide-react';
import { AppointmentRecord, AppointmentStatus, AppointmentConflictDetails } from '../types';
import { ConflictModal } from './ConflictModal';

interface MeetingDetailModalProps {
  appointment: AppointmentRecord | null;
  onClose: () => void;
  onEdit: (appointment: AppointmentRecord) => void;
  onUpdateStatus: (id: string, status: AppointmentStatus, outcomeNotes?: string) => Promise<void>;
  onReschedule: (id: string, newDate: string, newStartTime: string, durationMinutes?: number) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onOpenLead?: (leadId: string) => void;
}

export const MeetingDetailModal: React.FC<MeetingDetailModalProps> = ({
  appointment,
  onClose,
  onEdit,
  onUpdateStatus,
  onReschedule,
  onDelete,
  onOpenLead
}) => {
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [isCompleting, setIsCompleting] = useState(false);
  const [outcomeNotes, setOutcomeNotes] = useState('');
  const [isRescheduling, setIsRescheduling] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [rescheduleDuration, setRescheduleDuration] = useState(30);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [conflicts, setConflicts] = useState<AppointmentConflictDetails[] | null>(null);

  if (!appointment) return null;

  const copyToClipboard = (text: string, fieldName: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleCompleteSubmit = async () => {
    try {
      setIsSubmitting(true);
      await onUpdateStatus(appointment.id, 'COMPLETED', outcomeNotes.trim() || undefined);
      setIsCompleting(false);
      onClose();
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRescheduleSubmit = async () => {
    if (!rescheduleDate || !rescheduleTime) return;
    try {
      setIsSubmitting(true);
      setConflicts(null);
      await onReschedule(appointment.id, rescheduleDate, rescheduleTime, rescheduleDuration);
      setIsRescheduling(false);
      onClose();
    } catch (err: any) {
      if (err.conflict && Array.isArray(err.conflicts) && err.conflicts.length > 0) {
        setConflicts(err.conflicts);
      } else {
        console.error(err);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelMeeting = async () => {
    if (window.confirm(`Are you sure you want to cancel the meeting "${appointment.title}"?`)) {
      await onUpdateStatus(appointment.id, 'CANCELLED');
      onClose();
    }
  };

  const handleNoShow = async () => {
    if (window.confirm(`Mark client as No-Show for "${appointment.title}"?`)) {
      await onUpdateStatus(appointment.id, 'NO_SHOW', 'Client did not attend scheduled meeting.');
      onClose();
    }
  };

  const handleDeleteMeeting = async () => {
    if (window.confirm(`Permanently delete meeting "${appointment.title}"?`)) {
      await onDelete(appointment.id);
      onClose();
    }
  };

  const statusBadgeColor = {
    SCHEDULED: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    COMPLETED: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    CANCELLED: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
    NO_SHOW: 'bg-amber-500/10 text-amber-400 border-amber-500/20'
  }[appointment.status] || 'bg-slate-800 text-slate-300';

  const typeLabels: Record<string, string> = {
    CLIENT_MEETING: 'Client Meeting',
    DISCOVERY_CALL: 'Discovery Call',
    SALES_CALL: 'Sales Call',
    FOLLOW_UP_CALL: 'Follow-up Call',
    DEMO_PRESENTATION: 'Demo / Presentation',
    CONSULTATION: 'Consultation',
    OTHER: 'Other'
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-xl max-h-[92vh] flex flex-col shadow-2xl shadow-blue-500/10 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/40">
          <div className="flex items-center space-x-3">
            <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${statusBadgeColor}`}>
              {appointment.status.replace(/_/g, ' ')}
            </span>
            <span className="text-xs text-slate-400 font-medium">
              {typeLabels[appointment.type] || appointment.type}
            </span>
          </div>

          <div className="flex items-center space-x-1">
            <button
              onClick={() => onEdit(appointment)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              title="Edit Meeting"
            >
              <Edit3 className="w-4 h-4" />
            </button>
            <button
              onClick={handleDeleteMeeting}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors"
              title="Delete Meeting"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors ml-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 scrollbar-thin scrollbar-thumb-slate-800">
          {/* Title & Date/Time Banner */}
          <div>
            <h1 className="text-xl font-bold text-white mb-2">{appointment.title}</h1>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
              <div className="flex items-center space-x-1.5 bg-blue-950/40 border border-blue-500/20 text-blue-300 px-3 py-1.5 rounded-lg">
                <Calendar className="w-4 h-4 text-blue-400 shrink-0" />
                <span className="font-semibold">{appointment.date}</span>
              </div>
              <div className="flex items-center space-x-1.5 bg-slate-950 border border-slate-800 px-3 py-1.5 rounded-lg">
                <Clock className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{appointment.startTime} – {appointment.endTime} ({appointment.durationMinutes} min)</span>
              </div>
              <span className="text-[11px] font-mono text-slate-500">
                {appointment.timeZone}
              </span>
            </div>
          </div>

          {/* Client & Contact Information */}
          <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Client Information
              </span>
              {appointment.leadId && onOpenLead && (
                <button
                  type="button"
                  onClick={() => onOpenLead(appointment.leadId!)}
                  className="text-xs text-blue-400 hover:text-blue-300 flex items-center space-x-1 font-semibold"
                >
                  <span>Open Lead in CRM</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="flex items-center space-x-2 text-xs">
                <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="text-white font-semibold truncate">{appointment.clientName}</span>
              </div>

              {appointment.contactPerson && (
                <div className="flex items-center space-x-2 text-xs">
                  <User className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="text-slate-300 truncate">{appointment.contactPerson}</span>
                </div>
              )}

              {appointment.phone && (
                <div className="flex items-center justify-between text-xs bg-slate-900/60 p-2 rounded-lg border border-slate-800/80">
                  <div className="flex items-center space-x-2 truncate">
                    <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <a href={`tel:${appointment.phone}`} className="text-emerald-400 hover:underline font-mono">
                      {appointment.phone}
                    </a>
                  </div>
                  <button
                    onClick={() => copyToClipboard(appointment.phone!, 'phone')}
                    className="text-slate-500 hover:text-white p-1"
                    title="Copy Phone"
                  >
                    {copiedField === 'phone' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              )}

              {appointment.email && (
                <div className="flex items-center justify-between text-xs bg-slate-900/60 p-2 rounded-lg border border-slate-800/80">
                  <div className="flex items-center space-x-2 truncate">
                    <Mail className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                    <a href={`mailto:${appointment.email}`} className="text-blue-400 hover:underline truncate">
                      {appointment.email}
                    </a>
                  </div>
                  <button
                    onClick={() => copyToClipboard(appointment.email!, 'email')}
                    className="text-slate-500 hover:text-white p-1"
                    title="Copy Email"
                  >
                    {copiedField === 'email' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Meeting Link / Location */}
          {appointment.locationOrLink && (
            <div className="p-3.5 bg-blue-950/20 border border-blue-500/30 rounded-xl flex items-center justify-between">
              <div className="flex items-center space-x-3 truncate">
                <div className="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center text-blue-400 shrink-0">
                  <Video className="w-4 h-4" />
                </div>
                <div className="truncate">
                  <div className="text-[10px] uppercase font-bold text-blue-400 tracking-wider">
                    Location / Meeting Link
                  </div>
                  <div className="text-xs text-white truncate font-medium">
                    {appointment.locationOrLink}
                  </div>
                </div>
              </div>

              {appointment.locationOrLink.startsWith('http') ? (
                <a
                  href={appointment.locationOrLink}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-all shadow-md shadow-blue-500/20 flex items-center space-x-1.5 shrink-0"
                >
                  <span>Join Meeting</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <button
                  onClick={() => copyToClipboard(appointment.locationOrLink!, 'location')}
                  className="text-xs text-slate-400 hover:text-white flex items-center space-x-1"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </button>
              )}
            </div>
          )}

          {/* Description & Agenda */}
          {appointment.description && (
            <div>
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Agenda &amp; Discussion Topics
              </span>
              <p className="text-xs text-slate-200 bg-slate-950/40 p-3 rounded-xl border border-slate-800 whitespace-pre-wrap leading-relaxed">
                {appointment.description}
              </p>
            </div>
          )}

          {/* Internal Notes */}
          {appointment.internalNotes && (
            <div>
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Internal Sales Notes
              </span>
              <p className="text-xs text-slate-400 bg-slate-950/40 p-3 rounded-xl border border-slate-800 whitespace-pre-wrap leading-relaxed">
                {appointment.internalNotes}
              </p>
            </div>
          )}

          {/* Completed Outcome Notes */}
          {appointment.outcomeNotes && (
            <div className="p-3.5 rounded-xl bg-emerald-950/20 border border-emerald-500/30 space-y-1">
              <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider flex items-center space-x-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Meeting Outcome Notes</span>
              </span>
              <p className="text-xs text-emerald-200 whitespace-pre-wrap">
                {appointment.outcomeNotes}
              </p>
            </div>
          )}

          {/* Inline Complete Section */}
          {isCompleting && (
            <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-500/30 space-y-3 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-emerald-300">Complete Meeting &amp; Log Outcome</h4>
                <button
                  type="button"
                  onClick={() => setIsCompleting(false)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <textarea
                rows={3}
                placeholder="How did the meeting go? (e.g. Client loved the demo, requested custom proposal for 3 locations)..."
                value={outcomeNotes}
                onChange={(e) => setOutcomeNotes(e.target.value)}
                className="w-full bg-slate-900 border border-emerald-500/40 rounded-lg p-2.5 text-xs text-white placeholder-slate-500 focus:outline-none"
              />
              <div className="flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsCompleting(false)}
                  className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleCompleteSubmit}
                  className="px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500"
                >
                  Save as Completed
                </button>
              </div>
            </div>
          )}

          {/* Inline Reschedule Section */}
          {isRescheduling && (
            <div className="p-4 rounded-xl bg-blue-950/30 border border-blue-500/30 space-y-3 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-blue-300">Reschedule Meeting</h4>
                <button
                  type="button"
                  onClick={() => setIsRescheduling(false)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">New Date</label>
                  <input
                    type="date"
                    value={rescheduleDate}
                    onChange={(e) => setRescheduleDate(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">New Start Time</label>
                  <input
                    type="time"
                    value={rescheduleTime}
                    onChange={(e) => setRescheduleTime(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsRescheduling(false)}
                  className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSubmitting || !rescheduleDate || !rescheduleTime}
                  onClick={handleRescheduleSubmit}
                  className="px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50"
                >
                  Confirm Reschedule
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-950/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            {appointment.status === 'SCHEDULED' && !isCompleting && !isRescheduling && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setOutcomeNotes('');
                    setIsCompleting(true);
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 transition-all flex items-center space-x-1.5 shadow-md shadow-emerald-600/20"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Mark Completed</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setRescheduleDate(appointment.date);
                    setRescheduleTime(appointment.startTime);
                    setRescheduleDuration(appointment.durationMinutes || 30);
                    setIsRescheduling(true);
                  }}
                  className="px-3 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-all flex items-center space-x-1.5 border border-slate-700"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-blue-400" />
                  <span>Reschedule</span>
                </button>
              </>
            )}
          </div>

          <div className="flex items-center space-x-2">
            {appointment.status === 'SCHEDULED' && !isCompleting && !isRescheduling && (
              <>
                <button
                  type="button"
                  onClick={handleNoShow}
                  className="px-3 py-2 rounded-xl text-xs text-amber-400 hover:bg-amber-500/10 transition-colors"
                >
                  No-Show
                </button>
                <button
                  type="button"
                  onClick={handleCancelMeeting}
                  className="px-3 py-2 rounded-xl text-xs text-rose-400 hover:bg-rose-500/10 transition-colors"
                >
                  Cancel Meeting
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>

      {/* Reschedule Conflict Alert Modal */}
      {conflicts && conflicts.length > 0 && (
        <ConflictModal
          isOpen={Boolean(conflicts && conflicts.length > 0)}
          conflicts={conflicts}
          onChangeTime={() => setConflicts(null)}
          onCancel={() => {
            setConflicts(null);
            setIsRescheduling(false);
          }}
        />
      )}
    </div>
  );
};