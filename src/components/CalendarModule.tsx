import React, { useState, useMemo } from 'react';
import { 
  Calendar as CalendarIcon, 
  Clock, 
  ChevronLeft, 
  ChevronRight, 
  Plus, 
  Search, 
  Filter, 
  RefreshCw, 
  Building2, 
  Phone, 
  Mail, 
  Video, 
  CheckCircle2, 
  AlertCircle, 
  CalendarDays, 
  CalendarRange, 
  ListChecks, 
  ArrowRight,
  ExternalLink,
  MapPin,
  Check,
  RotateCcw
} from 'lucide-react';
import { 
  AppointmentRecord, 
  AppointmentStatus, 
  AppointmentType, 
  LeadRecord 
} from '../types';

export type CalendarViewMode = 'month' | 'week' | 'day' | 'agenda';

interface CalendarModuleProps {
  appointments: AppointmentRecord[];
  leads: LeadRecord[];
  onOpenScheduleModal: (prefill?: { lead?: LeadRecord; date?: string; time?: string }) => void;
  onSelectAppointment: (appointment: AppointmentRecord) => void;
  onRefresh: () => void;
  onUpdateStatus: (id: string, status: AppointmentStatus, outcomeNotes?: string) => Promise<void>;
  onOpenLead?: (leadId: string) => void;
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

export const CalendarModule: React.FC<CalendarModuleProps> = ({
  appointments,
  leads,
  onOpenScheduleModal,
  onSelectAppointment,
  onRefresh,
  onUpdateStatus,
  onOpenLead
}) => {
  // Calendar Navigation State
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [upcomingOnly, setUpcomingOnly] = useState(false);

  // Today Date String (YYYY-MM-DD)
  const todayStr = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, []);

  // Today ISO start
  const nowIso = useMemo(() => new Date().toISOString(), []);

  // Summary Metrics
  const metrics = useMemo(() => {
    const today = todayStr;
    const nowMs = Date.now();

    // Start & End of current week
    const now = new Date();
    const dayOfWeek = now.getDay();
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - dayOfWeek);
    startOfWeek.setHours(0, 0, 0, 0);
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 6);
    endOfWeek.setHours(23, 59, 59, 999);

    let meetingsToday = 0;
    let meetingsThisWeek = 0;
    let upcomingMeetings = 0;
    let completedMeetings = 0;
    let overdueMeetings = 0;

    for (const appt of appointments) {
      if (appt.status === 'COMPLETED') {
        completedMeetings++;
      } else if (appt.status === 'SCHEDULED') {
        const apptDate = appt.date;
        const apptEndMs = new Date(appt.endDateTimeIso).getTime();

        if (apptDate === today) {
          meetingsToday++;
        }

        const apptStartMs = new Date(appt.startDateTimeIso).getTime();
        if (apptStartMs >= startOfWeek.getTime() && apptStartMs <= endOfWeek.getTime()) {
          meetingsThisWeek++;
        }

        if (apptEndMs >= nowMs) {
          upcomingMeetings++;
        } else if (apptEndMs < nowMs) {
          overdueMeetings++;
        }
      }
    }

    return {
      meetingsToday,
      meetingsThisWeek,
      upcomingMeetings,
      completedMeetings,
      overdueMeetings,
      total: appointments.length
    };
  }, [appointments, todayStr]);

  // Filtered Appointments
  const filteredAppointments = useMemo(() => {
    return appointments.filter(appt => {
      // Status filter
      if (statusFilter !== 'ALL' && appt.status !== statusFilter) {
        return false;
      }

      // Type filter
      if (typeFilter !== 'ALL' && appt.type !== typeFilter) {
        return false;
      }

      // Upcoming only
      if (upcomingOnly) {
        const apptEndMs = new Date(appt.endDateTimeIso).getTime();
        if (apptEndMs < Date.now() || appt.status !== 'SCHEDULED') {
          return false;
        }
      }

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matches = 
          appt.title.toLowerCase().includes(q) ||
          appt.clientName.toLowerCase().includes(q) ||
          (appt.contactPerson && appt.contactPerson.toLowerCase().includes(q)) ||
          (appt.phone && appt.phone.includes(q)) ||
          (appt.description && appt.description.toLowerCase().includes(q)) ||
          (appt.internalNotes && appt.internalNotes.toLowerCase().includes(q));

        if (!matches) return false;
      }

      return true;
    });
  }, [appointments, statusFilter, typeFilter, upcomingOnly, searchQuery]);

  // Navigation handlers
  const handlePrev = () => {
    const newDate = new Date(currentDate);
    if (viewMode === 'month') {
      newDate.setMonth(newDate.getMonth() - 1);
    } else if (viewMode === 'week') {
      newDate.setDate(newDate.getDate() - 7);
    } else if (viewMode === 'day') {
      newDate.setDate(newDate.getDate() - 1);
    }
    setCurrentDate(newDate);
  };

  const handleNext = () => {
    const newDate = new Date(currentDate);
    if (viewMode === 'month') {
      newDate.setMonth(newDate.getMonth() - 1 + 2); // setMonth + 1
    } else if (viewMode === 'week') {
      newDate.setDate(newDate.getDate() + 7);
    } else if (viewMode === 'day') {
      newDate.setDate(newDate.getDate() + 1);
    }
    setCurrentDate(newDate);
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  // Heading Title
  const headingTitle = useMemo(() => {
    const months = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];

    if (viewMode === 'month') {
      return `${months[currentDate.getMonth()]} ${currentDate.getFullYear()}`;
    }

    if (viewMode === 'week') {
      const dayOfWeek = currentDate.getDay();
      const start = new Date(currentDate);
      start.setDate(currentDate.getDate() - dayOfWeek);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);

      const startMonth = months[start.getMonth()].substring(0, 3);
      const endMonth = months[end.getMonth()].substring(0, 3);

      if (start.getMonth() === end.getMonth()) {
        return `${startMonth} ${start.getDate()} – ${end.getDate()}, ${start.getFullYear()}`;
      }
      return `${startMonth} ${start.getDate()} – ${endMonth} ${end.getDate()}, ${end.getFullYear()}`;
    }

    if (viewMode === 'day') {
      const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      return `${days[currentDate.getDay()]}, ${months[currentDate.getMonth()]} ${currentDate.getDate()}, ${currentDate.getFullYear()}`;
    }

    return 'Agenda Schedule';
  }, [currentDate, viewMode]);

  // Status badge colors
  const getStatusBadgeStyle = (status: AppointmentStatus) => {
    switch (status) {
      case 'SCHEDULED':
        return 'bg-blue-500/20 text-blue-300 border-blue-500/30';
      case 'COMPLETED':
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';
      case 'CANCELLED':
        return 'bg-rose-500/20 text-rose-300 border-rose-500/30';
      case 'NO_SHOW':
        return 'bg-amber-500/20 text-amber-300 border-amber-500/30';
      default:
        return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  const getTypeIcon = (type: AppointmentType) => {
    const item = APPOINTMENT_TYPES.find(t => t.type === type);
    return item ? item.icon : '📌';
  };

  // ================= MONTH VIEW DATA COMPUTATION =================
  const monthGridDays = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);

    const startingDayOfWeek = firstDayOfMonth.getDay(); // 0 = Sunday
    const totalDaysInMonth = lastDayOfMonth.getDate();

    const days: {
      dateStr: string;
      dayNumber: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      appointments: AppointmentRecord[];
    }[] = [];

    // Previous month padding days
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = startingDayOfWeek - 1; i >= 0; i--) {
      const d = prevMonthLastDay - i;
      const prevDate = new Date(year, month - 1, d);
      const yyyy = prevDate.getFullYear();
      const mm = String(prevDate.getMonth() + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      const dateStr = `${yyyy}-${mm}-${dd}`;

      days.push({
        dateStr,
        dayNumber: d,
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
        appointments: filteredAppointments.filter(a => a.date === dateStr)
      });
    }

    // Current month days
    for (let d = 1; d <= totalDaysInMonth; d++) {
      const mm = String(month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      const dateStr = `${year}-${mm}-${dd}`;

      days.push({
        dateStr,
        dayNumber: d,
        isCurrentMonth: true,
        isToday: dateStr === todayStr,
        appointments: filteredAppointments.filter(a => a.date === dateStr)
      });
    }

    // Next month padding days to complete 35 or 42 grid cells
    const remainingCells = (7 - (days.length % 7)) % 7;
    for (let d = 1; d <= remainingCells; d++) {
      const nextDate = new Date(year, month + 1, d);
      const yyyy = nextDate.getFullYear();
      const mm = String(nextDate.getMonth() + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      const dateStr = `${yyyy}-${mm}-${dd}`;

      days.push({
        dateStr,
        dayNumber: d,
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
        appointments: filteredAppointments.filter(a => a.date === dateStr)
      });
    }

    return days;
  }, [currentDate, filteredAppointments, todayStr]);

  // ================= WEEK VIEW DATA COMPUTATION =================
  const weekDays = useMemo(() => {
    const dayOfWeek = currentDate.getDay();
    const start = new Date(currentDate);
    start.setDate(currentDate.getDate() - dayOfWeek);

    const days: { dateStr: string; dayName: string; dayNumber: number; isToday: boolean }[] = [];
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    for (let i = 0; i < 7; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const dateStr = `${yyyy}-${mm}-${dd}`;

      days.push({
        dateStr,
        dayName: dayNames[i],
        dayNumber: d.getDate(),
        isToday: dateStr === todayStr
      });
    }

    return days;
  }, [currentDate, todayStr]);

  const hourlySlots = useMemo(() => {
    const hours = [];
    for (let h = 8; h <= 20; h++) {
      hours.push(h);
    }
    return hours;
  }, []);

  // Format hour label e.g. 8 -> "08:00 AM"
  const formatHourLabel = (hour: number) => {
    const h12 = hour % 12 || 12;
    const ampm = hour < 12 ? 'AM' : 'PM';
    return `${h12}:00 ${ampm}`;
  };

  // ================= AGENDA VIEW COMPUTATION =================
  const agendaGroups = useMemo(() => {
    const nowMs = Date.now();
    const today = todayStr;

    const overdue: AppointmentRecord[] = [];
    const todayList: AppointmentRecord[] = [];
    const upcoming: AppointmentRecord[] = [];
    const pastCompleted: AppointmentRecord[] = [];

    for (const appt of filteredAppointments) {
      const apptEndMs = new Date(appt.endDateTimeIso).getTime();

      if (appt.status === 'COMPLETED' || appt.status === 'CANCELLED' || appt.status === 'NO_SHOW') {
        pastCompleted.push(appt);
      } else if (appt.date === today) {
        todayList.push(appt);
      } else if (apptEndMs < nowMs) {
        overdue.push(appt);
      } else {
        upcoming.push(appt);
      }
    }

    return { overdue, todayList, upcoming, pastCompleted };
  }, [filteredAppointments, todayStr]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      
      {/* Top Header & Dashboard Metrics */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-400">
              Meetings &amp; Appointments
            </span>
            <span className="w-1.5 h-1.5 rounded-full bg-blue-400"></span>
            <span className="text-xs text-slate-400 font-mono">Asia/Karachi (UTC+5)</span>
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight mt-0.5">
            Client Meetings Calendar
          </h1>
          <p className="text-xs text-slate-400">
            Schedule and manage discovery calls, sales pitches, and follow-ups with leads.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={onRefresh}
            className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700 transition-colors shadow-sm"
            title="Refresh Meetings"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <button
            onClick={() => onOpenScheduleModal()}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs transition-all shadow-lg shadow-blue-600/30 flex items-center space-x-2"
          >
            <Plus className="w-4 h-4" />
            <span>Schedule Meeting</span>
          </button>
        </div>
      </div>

      {/* 5 Summary Dashboard Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {/* Today's Meetings */}
        <div 
          onClick={() => {
            setViewMode('agenda');
            setStatusFilter('SCHEDULED');
          }}
          className="bg-slate-900/90 border border-slate-800 hover:border-blue-500/50 p-4 rounded-2xl shadow-lg cursor-pointer transition-all group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Today</span>
            <div className="w-7 h-7 rounded-lg bg-blue-500/10 flex items-center justify-center text-blue-400 group-hover:scale-110 transition-transform">
              <CalendarIcon className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-white mt-2">
            {metrics.meetingsToday}
          </div>
          <div className="text-[10px] text-blue-400/90 mt-1 flex items-center space-x-1">
            <span>Scheduled for today</span>
          </div>
        </div>

        {/* This Week */}
        <div 
          onClick={() => setViewMode('week')}
          className="bg-slate-900/90 border border-slate-800 hover:border-indigo-500/50 p-4 rounded-2xl shadow-lg cursor-pointer transition-all group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">This Week</span>
            <div className="w-7 h-7 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-400 group-hover:scale-110 transition-transform">
              <CalendarDays className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-white mt-2">
            {metrics.meetingsThisWeek}
          </div>
          <div className="text-[10px] text-indigo-400/90 mt-1">
            <span>7-day active window</span>
          </div>
        </div>

        {/* Upcoming */}
        <div 
          onClick={() => {
            setUpcomingOnly(true);
            setViewMode('agenda');
          }}
          className="bg-slate-900/90 border border-slate-800 hover:border-emerald-500/50 p-4 rounded-2xl shadow-lg cursor-pointer transition-all group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Upcoming</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400 group-hover:scale-110 transition-transform">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-emerald-400 mt-2">
            {metrics.upcomingMeetings}
          </div>
          <div className="text-[10px] text-emerald-400/80 mt-1">
            <span>Future scheduled calls</span>
          </div>
        </div>

        {/* Completed */}
        <div 
          onClick={() => {
            setStatusFilter('COMPLETED');
            setUpcomingOnly(false);
            setViewMode('agenda');
          }}
          className="bg-slate-900/90 border border-slate-800 hover:border-emerald-500/50 p-4 rounded-2xl shadow-lg cursor-pointer transition-all group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Completed</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400 group-hover:scale-110 transition-transform">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-white mt-2">
            {metrics.completedMeetings}
          </div>
          <div className="text-[10px] text-slate-400 mt-1">
            <span>Meetings held</span>
          </div>
        </div>

        {/* Overdue / Missed */}
        <div 
          onClick={() => {
            setViewMode('agenda');
            setStatusFilter('SCHEDULED');
          }}
          className={`bg-slate-900/90 border p-4 rounded-2xl shadow-lg cursor-pointer transition-all group ${
            metrics.overdueMeetings > 0 
              ? 'border-rose-500/40 bg-rose-950/10 hover:border-rose-500' 
              : 'border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Overdue</span>
            <div className={`w-7 h-7 rounded-lg flex items-center justify-center group-hover:scale-110 transition-transform ${
              metrics.overdueMeetings > 0 ? 'bg-rose-500/20 text-rose-400' : 'bg-slate-800 text-slate-400'
            }`}>
              <AlertCircle className="w-4 h-4" />
            </div>
          </div>
          <div className={`text-2xl font-extrabold mt-2 ${metrics.overdueMeetings > 0 ? 'text-rose-400' : 'text-slate-300'}`}>
            {metrics.overdueMeetings}
          </div>
          <div className="text-[10px] text-slate-400 mt-1">
            {metrics.overdueMeetings > 0 ? 'Needs outcome update' : 'All up to date'}
          </div>
        </div>
      </div>

      {/* Main Controls Bar: Navigation, Views, and Filters */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        
        {/* Navigation & Date Heading */}
        <div className="flex items-center space-x-3">
          <button
            onClick={handleToday}
            className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-300 bg-slate-800 hover:text-white hover:bg-slate-700 border border-slate-700 transition-colors"
          >
            Today
          </button>

          <div className="flex items-center space-x-1">
            <button
              onClick={handlePrev}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800 transition-colors"
              title="Previous"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={handleNext}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800 transition-colors"
              title="Next"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <h2 className="text-base sm:text-lg font-bold text-white tracking-tight min-w-[200px]">
            {headingTitle}
          </h2>
        </div>

        {/* View Switcher Tabs (Month, Week, Day, Agenda) */}
        <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800">
          <button
            onClick={() => setViewMode('month')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              viewMode === 'month'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Month
          </button>
          <button
            onClick={() => setViewMode('week')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              viewMode === 'week'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Week
          </button>
          <button
            onClick={() => setViewMode('day')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              viewMode === 'day'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Day
          </button>
          <button
            onClick={() => setViewMode('agenda')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              viewMode === 'agenda'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Agenda
          </button>
        </div>

        {/* Search & Filters */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Search Box */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
            <input
              type="text"
              placeholder="Search meetings..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 w-36 sm:w-44"
            />
          </div>

          {/* Type Filter */}
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">All Types</option>
            {APPOINTMENT_TYPES.map(t => (
              <option key={t.type} value={t.type}>{t.label}</option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">All Status</option>
            <option value="SCHEDULED">Scheduled</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="NO_SHOW">No Show</option>
          </select>

          {/* Reset button if active */}
          {(searchQuery || statusFilter !== 'ALL' || typeFilter !== 'ALL' || upcomingOnly) && (
            <button
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('ALL');
                setTypeFilter('ALL');
                setUpcomingOnly(false);
              }}
              className="text-[11px] text-blue-400 hover:text-blue-300 px-2 py-1 font-semibold"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* ================= CALENDAR VIEWS ================= */}

      {/* 1. MONTH VIEW */}
      {viewMode === 'month' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
          {/* Day Names Header */}
          <div className="grid grid-cols-7 border-b border-slate-800 bg-slate-950/60 text-center py-3">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
              <span key={day} className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                {day}
              </span>
            ))}
          </div>

          {/* Month Grid Cells */}
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-800/80 bg-slate-900">
            {monthGridDays.map((day, idx) => (
              <div
                key={idx}
                onClick={() => onOpenScheduleModal({ date: day.dateStr })}
                className={`min-h-[110px] sm:min-h-[130px] p-2 flex flex-col justify-between transition-colors cursor-pointer group relative ${
                  day.isCurrentMonth ? 'bg-slate-900/60 hover:bg-slate-800/50' : 'bg-slate-950/40 text-slate-600'
                } ${day.isToday ? 'bg-blue-950/20' : ''}`}
              >
                {/* Cell Top Header */}
                <div className="flex items-center justify-between mb-1">
                  <span
                    className={`text-xs font-bold inline-flex items-center justify-center ${
                      day.isToday
                        ? 'w-6 h-6 rounded-full bg-blue-600 text-white shadow-md shadow-blue-500/30'
                        : day.isCurrentMonth
                        ? 'text-slate-300 group-hover:text-white'
                        : 'text-slate-600'
                    }`}
                  >
                    {day.dayNumber}
                  </span>

                  {/* Quick "+" schedule button on hover */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenScheduleModal({ date: day.dateStr });
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-slate-400 hover:text-white hover:bg-blue-600 transition-all"
                    title={`Schedule on ${day.dateStr}`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* List of Appointments */}
                <div className="flex-1 space-y-1 overflow-hidden">
                  {day.appointments.slice(0, 3).map(appt => (
                    <div
                      key={appt.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectAppointment(appt);
                      }}
                      className={`px-2 py-1 rounded-md text-[11px] font-medium border truncate transition-all flex items-center space-x-1 shadow-sm ${getStatusBadgeStyle(appt.status)} hover:scale-[1.02]`}
                    >
                      <span className="shrink-0">{getTypeIcon(appt.type)}</span>
                      <span className="font-bold text-white shrink-0">{appt.startTime}</span>
                      <span className="truncate">{appt.clientName || appt.title}</span>
                    </div>
                  ))}

                  {day.appointments.length > 3 && (
                    <div 
                      onClick={(e) => {
                        e.stopPropagation();
                        setCurrentDate(new Date(day.dateStr));
                        setViewMode('day');
                      }}
                      className="text-[10px] font-bold text-blue-400 px-1 hover:underline cursor-pointer"
                    >
                      +{day.appointments.length - 3} more...
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. WEEK VIEW */}
      {viewMode === 'week' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-x-auto">
          <div className="min-w-[800px]">
            {/* Week Days Header */}
            <div className="grid grid-cols-8 border-b border-slate-800 bg-slate-950/60 sticky top-0 z-10">
              <div className="py-3 px-2 text-center text-[11px] font-bold text-slate-500 uppercase border-r border-slate-800">
                Time (PKT)
              </div>
              {weekDays.map(day => (
                <div 
                  key={day.dateStr} 
                  onClick={() => onOpenScheduleModal({ date: day.dateStr })}
                  className={`py-3 px-2 text-center border-r border-slate-800/80 cursor-pointer hover:bg-slate-800/40 transition-colors ${
                    day.isToday ? 'bg-blue-950/30' : ''
                  }`}
                >
                  <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    {day.dayName}
                  </div>
                  <div className={`text-base font-extrabold inline-flex items-center justify-center mt-0.5 ${
                    day.isToday ? 'w-7 h-7 rounded-full bg-blue-600 text-white shadow-md' : 'text-white'
                  }`}>
                    {day.dayNumber}
                  </div>
                </div>
              ))}
            </div>

            {/* Hourly Grid Rows */}
            <div className="divide-y divide-slate-800/60">
              {hourlySlots.map(hour => {
                const hourStr = String(hour).padStart(2, '0');
                const timePrefix = `${hourStr}:`;

                return (
                  <div key={hour} className="grid grid-cols-8 min-h-[70px]">
                    {/* Time Label Column */}
                    <div className="p-2 text-right text-[11px] font-mono text-slate-500 border-r border-slate-800 select-none">
                      {formatHourLabel(hour)}
                    </div>

                    {/* 7 Days Columns for this hour */}
                    {weekDays.map(day => {
                      const hourSlotTime = `${hourStr}:00`;
                      const slotAppointments = filteredAppointments.filter(
                        a => a.date === day.dateStr && a.startTime.startsWith(timePrefix)
                      );

                      return (
                        <div
                          key={day.dateStr}
                          onClick={() => onOpenScheduleModal({ date: day.dateStr, time: hourSlotTime })}
                          className={`p-1 border-r border-slate-800/80 transition-colors hover:bg-slate-800/30 cursor-pointer relative group flex flex-col space-y-1 ${
                            day.isToday ? 'bg-blue-950/10' : ''
                          }`}
                        >
                          {slotAppointments.map(appt => (
                            <div
                              key={appt.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectAppointment(appt);
                              }}
                              className={`p-2 rounded-lg text-xs font-semibold border shadow-md transition-all hover:scale-[1.02] cursor-pointer ${getStatusBadgeStyle(appt.status)}`}
                            >
                              <div className="flex items-center justify-between text-[10px] text-white/90">
                                <span className="font-bold">{appt.startTime}</span>
                                <span>{appt.durationMinutes}m</span>
                              </div>
                              <div className="font-bold text-white truncate mt-0.5">
                                {appt.clientName}
                              </div>
                              <div className="text-[10px] text-slate-300 truncate">
                                {appt.title}
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 3. DAY VIEW */}
      {viewMode === 'day' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <span className="text-xs font-bold text-blue-400 uppercase tracking-wider">Daily Schedule</span>
              <h3 className="text-xl font-bold text-white mt-0.5">{headingTitle}</h3>
            </div>
            <button
              onClick={() => onOpenScheduleModal({ date: currentDate.toISOString().split('T')[0] })}
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-all shadow-md flex items-center space-x-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Schedule on this Day</span>
            </button>
          </div>

          <div className="divide-y divide-slate-800/80">
            {hourlySlots.map(hour => {
              const hourStr = String(hour).padStart(2, '0');
              const dateStr = currentDate.toISOString().split('T')[0];
              const slotTime = `${hourStr}:00`;
              const hourAppointments = filteredAppointments.filter(
                a => a.date === dateStr && a.startTime.startsWith(`${hourStr}:`)
              );

              return (
                <div key={hour} className="py-3 flex items-start space-x-4 group hover:bg-slate-800/20 px-2 rounded-xl transition-colors">
                  <div className="w-20 font-mono text-xs text-slate-400 pt-1 select-none">
                    {formatHourLabel(hour)}
                  </div>

                  <div className="flex-1 space-y-2">
                    {hourAppointments.length === 0 ? (
                      <button
                        onClick={() => onOpenScheduleModal({ date: dateStr, time: slotTime })}
                        className="text-xs text-slate-600 hover:text-blue-400 font-medium py-1 transition-colors flex items-center space-x-1.5 opacity-0 group-hover:opacity-100"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Available Slot — Click to schedule</span>
                      </button>
                    ) : (
                      hourAppointments.map(appt => (
                        <div
                          key={appt.id}
                          onClick={() => onSelectAppointment(appt)}
                          className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-lg transition-all hover:border-blue-500/50 cursor-pointer ${getStatusBadgeStyle(appt.status)}`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-center space-x-2">
                              <span className="text-base">{getTypeIcon(appt.type)}</span>
                              <h4 className="text-sm font-bold text-white">{appt.title}</h4>
                              <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full border">
                                {appt.status}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
                              <span className="flex items-center space-x-1 font-semibold text-white">
                                <Building2 className="w-3.5 h-3.5 text-blue-400" />
                                <span>{appt.clientName}</span>
                              </span>
                              {appt.phone && (
                                <a
                                  href={`tel:${appt.phone}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="flex items-center space-x-1 text-emerald-400 hover:underline font-mono"
                                >
                                  <Phone className="w-3.5 h-3.5" />
                                  <span>{appt.phone}</span>
                                </a>
                              )}
                              <span className="flex items-center space-x-1 text-slate-400">
                                <Clock className="w-3.5 h-3.5" />
                                <span>{appt.startTime} – {appt.endTime} ({appt.durationMinutes}m)</span>
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center space-x-2">
                            {appt.locationOrLink && appt.locationOrLink.startsWith('http') && (
                              <a
                                href={appt.locationOrLink}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center space-x-1 shadow-md"
                              >
                                <span>Join</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectAppointment(appt);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold"
                            >
                              Details
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. AGENDA VIEW */}
      {viewMode === 'agenda' && (
        <div className="space-y-6">
          {/* Overdue Section */}
          {agendaGroups.overdue.length > 0 && (
            <div className="bg-slate-900 border border-rose-500/30 rounded-2xl p-5 shadow-2xl space-y-3">
              <div className="flex items-center justify-between border-b border-rose-500/20 pb-2">
                <div className="flex items-center space-x-2 text-rose-400">
                  <AlertCircle className="w-4 h-4" />
                  <h3 className="text-sm font-bold uppercase tracking-wider">Overdue Meetings (Action Required)</h3>
                </div>
                <span className="text-xs text-rose-400 font-bold bg-rose-500/10 px-2 py-0.5 rounded-full">
                  {agendaGroups.overdue.length} pending
                </span>
              </div>

              <div className="space-y-2">
                {agendaGroups.overdue.map(appt => (
                  <div
                    key={appt.id}
                    onClick={() => onSelectAppointment(appt)}
                    className="p-3.5 bg-slate-950/60 border border-slate-800 hover:border-rose-500/40 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 cursor-pointer transition-all"
                  >
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-white text-sm">{appt.title}</span>
                        <span className="text-[10px] text-rose-400 font-bold bg-rose-500/10 px-2 py-0.5 rounded">
                          OVERDUE
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 flex items-center space-x-3 mt-1">
                        <span>{appt.clientName}</span>
                        <span>•</span>
                        <span>{appt.date} at {appt.startTime}</span>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateStatus(appt.id, 'COMPLETED');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                      >
                        Mark Done
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectAppointment(appt);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs"
                      >
                        Review
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Today's Schedule */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center space-x-2 text-blue-400">
                <CalendarIcon className="w-4 h-4" />
                <h3 className="text-sm font-bold uppercase tracking-wider">Today's Schedule</h3>
              </div>
              <span className="text-xs text-blue-400 font-bold bg-blue-500/10 px-2 py-0.5 rounded-full">
                {agendaGroups.todayList.length} today
              </span>
            </div>

            {agendaGroups.todayList.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                No meetings scheduled for today. Click "+ Schedule Meeting" to book one.
              </div>
            ) : (
              <div className="space-y-2">
                {agendaGroups.todayList.map(appt => (
                  <div
                    key={appt.id}
                    onClick={() => onSelectAppointment(appt)}
                    className="p-3.5 bg-slate-950/60 border border-slate-800 hover:border-blue-500/50 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 cursor-pointer transition-all"
                  >
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="text-base">{getTypeIcon(appt.type)}</span>
                        <span className="font-bold text-white text-sm">{appt.title}</span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getStatusBadgeStyle(appt.status)}`}>
                          {appt.status}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 flex flex-wrap items-center gap-3 mt-1">
                        <span className="font-semibold text-slate-300">{appt.clientName}</span>
                        <span>•</span>
                        <span className="text-blue-400 font-bold">{appt.startTime} – {appt.endTime}</span>
                        {appt.phone && (
                          <>
                            <span>•</span>
                            <a
                              href={`tel:${appt.phone}`}
                              onClick={(e) => e.stopPropagation()}
                              className="text-emerald-400 hover:underline font-mono"
                            >
                              {appt.phone}
                            </a>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center space-x-2">
                      {appt.locationOrLink && appt.locationOrLink.startsWith('http') && (
                        <a
                          href={appt.locationOrLink}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center space-x-1"
                        >
                          <span>Join</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectAppointment(appt);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium"
                      >
                        Details
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Upcoming Schedule */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center space-x-2 text-emerald-400">
                <Clock className="w-4 h-4" />
                <h3 className="text-sm font-bold uppercase tracking-wider">Upcoming Meetings</h3>
              </div>
              <span className="text-xs text-emerald-400 font-bold bg-emerald-500/10 px-2 py-0.5 rounded-full">
                {agendaGroups.upcoming.length} upcoming
              </span>
            </div>

            {agendaGroups.upcoming.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                No future meetings scheduled.
              </div>
            ) : (
              <div className="space-y-2">
                {agendaGroups.upcoming.map(appt => (
                  <div
                    key={appt.id}
                    onClick={() => onSelectAppointment(appt)}
                    className="p-3.5 bg-slate-950/60 border border-slate-800 hover:border-emerald-500/50 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 cursor-pointer transition-all"
                  >
                    <div>
                      <div className="flex items-center space-x-2">
                        <span>{getTypeIcon(appt.type)}</span>
                        <span className="font-bold text-white text-sm">{appt.title}</span>
                      </div>
                      <div className="text-xs text-slate-400 flex flex-wrap items-center gap-3 mt-1">
                        <span className="font-semibold text-slate-300">{appt.clientName}</span>
                        <span>•</span>
                        <span className="text-slate-300 font-medium">{appt.date} at {appt.startTime}</span>
                        <span>({appt.durationMinutes}m)</span>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectAppointment(appt);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium"
                      >
                        View
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Past & Completed Section */}
          {agendaGroups.pastCompleted.length > 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-2xl space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <div className="flex items-center space-x-2 text-slate-400">
                  <CheckCircle2 className="w-4 h-4" />
                  <h3 className="text-sm font-bold uppercase tracking-wider">Past &amp; Completed</h3>
                </div>
                <span className="text-xs text-slate-500 font-mono">
                  {agendaGroups.pastCompleted.length} records
                </span>
              </div>

              <div className="space-y-2">
                {agendaGroups.pastCompleted.map(appt => (
                  <div
                    key={appt.id}
                    onClick={() => onSelectAppointment(appt)}
                    className="p-3 bg-slate-950/40 border border-slate-800/80 hover:border-slate-700 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 cursor-pointer transition-all opacity-80 hover:opacity-100"
                  >
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-semibold text-white text-xs">{appt.title}</span>
                        <span className={`text-[10px] font-bold px-2 py-0.2 rounded-full border ${getStatusBadgeStyle(appt.status)}`}>
                          {appt.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 flex items-center space-x-2 mt-0.5">
                        <span>{appt.clientName}</span>
                        <span>•</span>
                        <span>{appt.date} at {appt.startTime}</span>
                      </div>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectAppointment(appt);
                      }}
                      className="text-xs text-blue-400 hover:text-blue-300 font-medium"
                    >
                      Review Notes
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};