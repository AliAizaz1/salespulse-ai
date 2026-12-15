import React from 'react';
import { Search, Radio, Database, History, Settings, Zap, ShieldAlert, CheckCircle2, PhoneCall, Calendar, FileSpreadsheet, ShieldCheck, Lock, BarChart3 } from 'lucide-react';
import { SearchMode } from '../types';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  mode: SearchMode;
  isSearching: boolean;
  onOpenSettings: () => void;
  onOpenAdminLogin?: () => void;
  isAdmin?: boolean;
  activeSearchTitle?: string;
  leadsCount?: number;
  excelLeadsCount?: number;
  todayMeetingsCount?: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  mode,
  isSearching,
  onOpenSettings,
  onOpenAdminLogin,
  isAdmin = false,
  activeSearchTitle,
  leadsCount,
  excelLeadsCount,
  todayMeetingsCount
}) => {
  return (
    <header className="bg-[#0f172a] border-b border-slate-800 sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          
          {/* Logo & Brand */}
          <div className="flex items-center space-x-3 cursor-pointer" onClick={() => setActiveTab('new')}>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-500 to-emerald-400 flex items-center justify-center shadow-lg shadow-blue-500/20">
              <Zap className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-bold text-lg text-white tracking-tight">SalesPulse AI</span>
                <span className="text-[10px] font-semibold tracking-wide bg-blue-500/10 text-blue-400 border border-blue-500/20 px-2 py-0.5 rounded-full uppercase">
                  v2.4 Live
                </span>
              </div>
              <p className="text-xs text-slate-400 hidden sm:block">Real-Time AI Business Prospecting Platform</p>
            </div>
          </div>

          {/* Mode & Live Status Indicators */}
          <div className="flex items-center space-x-3">
            {isSearching && (
              <div className="flex items-center space-x-2 bg-emerald-950/70 border border-emerald-500/30 text-emerald-400 px-3 py-1.5 rounded-full text-xs font-medium animate-pulse">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
                <span>LIVE SEARCH IN PROGRESS {activeSearchTitle ? `(${activeSearchTitle})` : ''}</span>
              </div>
            )}

            {mode === 'LIVE' ? (
              <div className="flex items-center space-x-1.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-2.5 py-1 rounded-md text-xs font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>LIVE PROVIDER MODE</span>
              </div>
            ) : (
              <div className="flex items-center space-x-1.5 bg-amber-500/10 border border-amber-500/20 text-amber-400 px-2.5 py-1 rounded-md text-xs font-semibold">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                <span>DEMO MODE</span>
              </div>
            )}

            {onOpenAdminLogin && (
              <button
                onClick={onOpenAdminLogin}
                className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  isAdmin
                    ? 'bg-blue-500/15 border border-blue-500/30 text-blue-300 hover:bg-blue-500/25'
                    : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800/70'
                }`}
                title={isAdmin ? 'Admin Session Active' : 'Admin Login'}
              >
                {isAdmin ? <ShieldCheck className="w-4 h-4 text-blue-400" /> : <Lock className="w-3.5 h-3.5" />}
                {isAdmin && <span className="hidden sm:inline">Admin</span>}
              </button>
            )}

            {isAdmin && (
              <button
                onClick={onOpenSettings}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                title="System Settings & API Keys (Admin Only)"
              >
                <Settings className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="flex space-x-1 overflow-x-auto pb-2 pt-1 border-t border-slate-800/60 scrollbar-none">
          <button
            onClick={() => setActiveTab('new')}
            className={`flex items-center space-x-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-all ${
              activeTab === 'new'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <Search className="w-4 h-4" />
            <span>New Search</span>
          </button>

          <button
            onClick={() => setActiveTab('live')}
            className={`flex items-center space-x-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-all relative ${
              activeTab === 'live'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <Radio className="w-4 h-4 text-emerald-400" />
            <span>Live Search Feed</span>
            {isSearching && (
              <span className="w-2 h-2 rounded-full bg-emerald-400 absolute top-2 right-2 animate-ping"></span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('prospects')}
            className={`flex items-center space-x-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-all ${
              activeTab === 'prospects'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <Database className="w-4 h-4" />
            <span>Prospects Directory</span>
          </button>

          <button
            onClick={() => setActiveTab('history')}
            className={`flex items-center space-x-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-all ${
              activeTab === 'history'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Search History</span>
          </button>

          <button
            onClick={() => setActiveTab('leads')}
            className={`flex items-center space-x-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-all ${
              activeTab === 'leads'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <PhoneCall className="w-4 h-4 text-emerald-400" />
            <span>Leads</span>
            {typeof leadsCount === 'number' && leadsCount > 0 && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                {leadsCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('excel-leads')}
            className={`flex items-center space-x-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
              activeTab === 'excel-leads'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 text-teal-400" />
            <span>Excel Leads</span>
            {typeof excelLeadsCount === 'number' && excelLeadsCount > 0 && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-teal-500/20 text-teal-300 border border-teal-500/30">
                {excelLeadsCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('calendar')}
            className={`flex items-center space-x-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-all ${
              activeTab === 'calendar'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <Calendar className="w-4 h-4 text-blue-400" />
            <span>Calendar</span>
            {typeof todayMeetingsCount === 'number' && todayMeetingsCount > 0 && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                {todayMeetingsCount}
              </span>
            )}
          </button>

          {isAdmin && (
            <button
              onClick={() => setActiveTab('admin')}
              className={`flex items-center space-x-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
                activeTab === 'admin'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 font-semibold'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <BarChart3 className="w-4 h-4 text-indigo-400" />
              <span>Admin Analytics</span>
            </button>
          )}
        </nav>
      </div>
    </header>
  );
};