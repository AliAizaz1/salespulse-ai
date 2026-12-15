import React from 'react';
import { AlertTriangle, Clock, Calendar, Building2, User, X, ArrowLeft } from 'lucide-react';
import { AppointmentConflictDetails } from '../types';

interface ConflictModalProps {
  isOpen: boolean;
  conflicts: AppointmentConflictDetails[];
  onChangeTime: () => void;
  onCancel: () => void;
}

function formatDateLong(dateStr: string): string {
  if (!dateStr) return '';
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    if (!y || !m || !d) return dateStr;
    const dateObj = new Date(y, m - 1, d);
    return dateObj.toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    });
  } catch {
    return dateStr;
  }
}

function formatTime12(timeStr: string): string {
  if (!timeStr || !timeStr.includes(':')) return timeStr;
  const [hStr, mStr] = timeStr.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (isNaN(h) || isNaN(m)) return timeStr;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export const ConflictModal: React.FC<ConflictModalProps> = ({
  isOpen,
  conflicts,
  onChangeTime,
  onCancel
}) => {
  if (!isOpen || !conflicts || conflicts.length === 0) return null;

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto animate-fadeIn">
      <div className="bg-slate-900 border border-amber-500/30 rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl shadow-amber-950/40 my-8">
        
        {/* Header */}
        <div className="p-6 bg-slate-950/90 border-b border-slate-800 flex items-start justify-between">
          <div className="flex items-start space-x-3.5">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0 mt-0.5">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white tracking-tight">
                Meeting Time Already Booked
              </h3>
              <p className="text-xs text-amber-300/90 font-medium mt-0.5">
                You already have a meeting scheduled during this time.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Conflicting Appointments List */}
        <div className="p-6 space-y-4">
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
            {conflicts.length === 1 ? 'Conflicting Scheduled Meeting' : `${conflicts.length} Conflicting Meetings`}
          </div>

          <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
            {conflicts.map((appt) => (
              <div
                key={appt.id}
                className="p-4 bg-slate-950/90 border border-slate-800 rounded-2xl space-y-2.5 hover:border-amber-500/30 transition-all"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center space-x-2">
                    <Building2 className="w-4 h-4 text-blue-400 shrink-0" />
                    <span className="text-xs font-bold text-white">
                      Existing Meeting: <span className="text-blue-300">{appt.clientName}</span>
                    </span>
                  </div>
                  <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700/60 shrink-0">
                    {appt.type ? appt.type.replace(/_/g, ' ') : 'Meeting'}
                  </span>
                </div>

                {appt.title && appt.title !== appt.clientName && (
                  <div className="text-xs text-slate-300 pl-6">
                    <span className="text-slate-500">Title: </span>
                    <span className="font-medium text-slate-200">{appt.title}</span>
                  </div>
                )}

                {appt.contactPerson && (
                  <div className="text-xs text-slate-300 pl-6 flex items-center space-x-1.5">
                    <User className="w-3.5 h-3.5 text-slate-500" />
                    <span>Contact: {appt.contactPerson}</span>
                  </div>
                )}

                <div className="pt-1.5 border-t border-slate-800/80 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs pl-6">
                  <div className="flex items-center space-x-1.5 text-slate-300">
                    <Calendar className="w-3.5 h-3.5 text-amber-400" />
                    <span className="font-semibold text-white">
                      Date: {formatDateLong(appt.date)}
                    </span>
                  </div>

                  <div className="flex items-center space-x-1.5 text-slate-300">
                    <Clock className="w-3.5 h-3.5 text-amber-400" />
                    <span className="font-mono font-bold text-amber-300">
                      Time: {formatTime12(appt.startTime)} – {formatTime12(appt.endTime)}
                    </span>
                  </div>
                </div>

                {appt.timeZone && (
                  <div className="text-[11px] text-slate-500 pl-6 font-mono">
                    Time Zone: {appt.timeZone}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-200/90 text-xs flex items-center space-x-2">
            <Clock className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Please select a different time to continue.</span>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end space-x-3">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl transition-colors"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={onChangeTime}
              className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-blue-600/30 flex items-center space-x-2 transition-all"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Change Time</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};