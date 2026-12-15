import React, { useState, useEffect } from 'react';
import { Search, MapPin, Target, Layers, Play, Sparkles, CheckCircle2, ShieldAlert, Zap } from 'lucide-react';
import { SearchJob, SearchMode } from '../types';

interface NewSearchProps {
  onStartSearch: (jobData: { businessType: string; location: string; targetCount: number; mode: SearchMode }) => void;
  isSearching: boolean;
  systemDemoMode: boolean;
  googleApiKey?: string;
  yelpApiKey?: string;
  onOpenSettings?: () => void;
}

const COMMON_BUSINESS_TYPES = [
  'Dental Clinics',
  'Dentists',
  'Roofing Companies',
  'Med Spas & Aesthetic Clinics',
  'Chiropractors',
  'HVAC Contractors',
  'Plumbing Services',
  'Law Firms',
  'Fitness Gyms & Studios',
  'Hair & Beauty Salons',
  'Restaurants & Cafes',
  'Auto Repair Shops'
];

const COMMON_LOCATIONS = [
  'Texas, USA',
  'California, USA',
  'Florida, USA',
  'New York, USA',
  'Dallas, TX',
  'Houston, TX',
  'Austin, TX',
  'Miami, FL',
  'Los Angeles, CA'
];

export const NewSearch: React.FC<NewSearchProps> = ({ onStartSearch, isSearching, systemDemoMode, googleApiKey = '', yelpApiKey = '', onOpenSettings }) => {
  const [businessType, setBusinessType] = useState('Dental Clinics');
  const [location, setLocation] = useState('Texas, USA');
  const [targetCount, setTargetCount] = useState<number>(200);
  const [customTarget, setCustomTarget] = useState<string>('300');
  const [isCustom, setIsCustom] = useState(false);
  const [mode, setMode] = useState<SearchMode>(systemDemoMode ? 'DEMO' : 'LIVE');

  useEffect(() => {
    if (systemDemoMode) {
      setMode('DEMO');
    }
  }, [systemDemoMode]);

  // Calculated discovery estimate based on inputs
  const estimatedCities = location.toLowerCase().includes('texas') ? 25 : location.toLowerCase().includes('california') ? 18 : location.toLowerCase().includes('florida') ? 17 : 6;
  const estimatedQueries = Math.ceil(targetCount / 15);
  const totalTasks = estimatedCities * 3;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessType.trim() || !location.trim()) return;

    const finalTarget = isCustom ? parseInt(customTarget, 10) || 100 : targetCount;
    onStartSearch({
      businessType: businessType.trim(),
      location: location.trim(),
      targetCount: finalTarget,
      mode
    });
  };

  const hasGoogleKey = Boolean(googleApiKey && googleApiKey.length > 10);
  const hasYelpKey = Boolean(yelpApiKey && yelpApiKey.length > 10);
  const hasAnyKey = hasGoogleKey || hasYelpKey;

  return (
    <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6">

      {/* ── Provider Status Banner ── */}
      {mode === 'LIVE' && (
        <div className="mb-6 rounded-xl p-3.5 flex items-center justify-between border bg-emerald-500/10 border-emerald-500/30">
          <div className="flex items-center space-x-2">
            <Zap className="w-4 h-4 shrink-0 text-emerald-400" />
            <p className="text-xs font-medium text-emerald-300">
              <strong>Google Maps Active (100% Free)</strong> — Fetching live Google Maps places with real star ratings, review counts, direct phones &amp; websites. Zero API keys or billing required!
            </p>
          </div>
          <span className="shrink-0 text-[10px] font-extrabold uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2.5 py-1 rounded-full">
            Free Google Maps Live
          </span>
        </div>
      )}

      {/* Title &amp; Introduction */}
      <div className="mb-8 text-center sm:text-left">
        <div className="inline-flex items-center space-x-2 bg-blue-500/10 border border-blue-500/20 text-blue-400 px-3 py-1 rounded-full text-xs font-semibold mb-3">
          <Sparkles className="w-3.5 h-3.5 text-blue-400" />
          <span>Real-Time Business Prospecting Engine</span>
        </div>
        <h1 className="text-3xl font-extrabold text-white tracking-tight sm:text-4xl">
          Discover & Analyze Live Businesses
        </h1>
        <p className="mt-2 text-slate-400 text-sm sm:text-base max-w-2xl">
          Enter a business category and geographic area. Our expansion engine discovers real live businesses, crawls their digital footprint, scores digital opportunities, and generates sales pitches.
        </p>
      </div>

      {/* Main Search Form Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        
        <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-6">
          
          {/* Row 1: Business Type & Location */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* Business Type Input */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                Business Type / Industry
              </label>
              <div className="relative">
                <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                  placeholder="e.g. Dental Clinics, Roofing, Med Spas..."
                  className="w-full pl-11 pr-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  required
                />
              </div>

              {/* Quick Suggestion Pills */}
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {COMMON_BUSINESS_TYPES.slice(0, 4).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setBusinessType(type)}
                    className="text-[11px] bg-slate-800/80 hover:bg-slate-800 text-slate-400 hover:text-slate-200 px-2.5 py-1 rounded-md transition-colors"
                  >
                    + {type}
                  </button>
                ))}
              </div>
            </div>

            {/* Location Input */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                Location / Geography
              </label>
              <div className="relative">
                <MapPin className="w-5 h-5 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Texas, USA or Dallas, TX"
                  className="w-full pl-11 pr-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  required
                />
              </div>

              {/* Quick Location Pills */}
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {COMMON_LOCATIONS.slice(0, 4).map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => setLocation(loc)}
                    className="text-[11px] bg-slate-800/80 hover:bg-slate-800 text-slate-400 hover:text-slate-200 px-2.5 py-1 rounded-md transition-colors"
                  >
                    + {loc}
                  </button>
                ))}
              </div>
            </div>

          </div>

          {/* Row 2: Target Result Count Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
              Target Unique Businesses Goal
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[100, 200, 500, 1000].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => {
                    setTargetCount(count);
                    setIsCustom(false);
                  }}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-all flex items-center justify-center space-x-1.5 ${
                    !isCustom && targetCount === count
                      ? 'bg-blue-600 border-blue-500 text-white shadow-lg shadow-blue-600/30'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  <Target className="w-3.5 h-3.5" />
                  <span>{count} Businesses</span>
                </button>
              ))}

              <button
                type="button"
                onClick={() => setIsCustom(true)}
                className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-all flex items-center justify-center ${
                  isCustom
                    ? 'bg-blue-600 border-blue-500 text-white shadow-lg shadow-blue-600/30'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                Custom
              </button>
            </div>

            {isCustom && (
              <div className="mt-3 flex items-center space-x-3">
                <input
                  type="number"
                  min="10"
                  max="2000"
                  value={customTarget}
                  onChange={(e) => setCustomTarget(e.target.value)}
                  className="w-36 px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white text-xs"
                />
                <span className="text-xs text-slate-400">Specify target lead count (10 to 2000)</span>
              </div>
            )}
          </div>

          {/* Mode Selector */}
          <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider block">Data Source Mode</span>
              <span className="text-xs text-slate-400">Choose between live web provider search or synthetic demo mode.</span>
            </div>
            
            <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800 space-x-1">
              <button
                type="button"
                onClick={() => setMode('LIVE')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-all ${
                  mode === 'LIVE'
                    ? 'bg-emerald-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>LIVE SEARCH</span>
              </button>

              <button
                type="button"
                onClick={() => setMode('DEMO')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition-all ${
                  mode === 'DEMO'
                    ? 'bg-amber-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>DEMO MODE</span>
              </button>
            </div>
          </div>

          {/* Geographic Search Strategy Plan Preview Card */}
          <div className="bg-slate-950/70 border border-slate-800/90 rounded-xl p-5">
            <div className="flex items-center space-x-2 text-xs font-bold text-blue-400 uppercase tracking-wider mb-3">
              <Layers className="w-4 h-4 text-blue-400" />
              <span>Geographic & Query Expansion Strategy Plan</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center sm:text-left">
              <div className="bg-slate-900/80 p-3 rounded-lg border border-slate-800">
                <span className="text-xs text-slate-400 block">Target Geography</span>
                <span className="text-sm font-semibold text-white">{location}</span>
              </div>

              <div className="bg-slate-900/80 p-3 rounded-lg border border-slate-800">
                <span className="text-xs text-slate-400 block">Discovery Units</span>
                <span className="text-sm font-semibold text-emerald-400">{estimatedCities} Sub-Cities / Zones</span>
              </div>

              <div className="bg-slate-900/80 p-3 rounded-lg border border-slate-800">
                <span className="text-xs text-slate-400 block">Query Variations</span>
                <span className="text-sm font-semibold text-indigo-400">3 Category Variations</span>
              </div>

              <div className="bg-slate-900/80 p-3 rounded-lg border border-slate-800">
                <span className="text-xs text-slate-400 block">Planned Search Tasks</span>
                <span className="text-sm font-semibold text-amber-400">{totalTasks} Discovery Tasks</span>
              </div>
            </div>
          </div>

          {/* Action Button */}
          <button
            type="submit"
            disabled={isSearching}
            className="w-full py-4 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-600 text-white font-bold text-base rounded-xl shadow-lg shadow-blue-600/30 flex items-center justify-center space-x-2 transition-all transform active:scale-[0.99] disabled:opacity-50"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>Initiate Live Business Search</span>
          </button>

        </form>
      </div>
    </div>
  );
};