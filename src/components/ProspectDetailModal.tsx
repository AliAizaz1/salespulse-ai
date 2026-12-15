import React from 'react';
import { X, Flame, ExternalLink, ShieldCheck, Mail, AlertTriangle, Sparkles, CheckCircle2, Phone, MapPin, Award, Layers, ArrowRight, UserPlus, UserCheck, PhoneCall } from 'lucide-react';
import { BusinessRecord } from '../types';

interface ProspectDetailModalProps {
  business: BusinessRecord | null;
  onClose: () => void;
  onAddToLeads?: (b: BusinessRecord) => void;
  leadProspectIds?: Set<string>;
  leadProspectMap?: Record<string, string>;
  onOpenLead?: (leadId: string) => void;
}

export const ProspectDetailModal: React.FC<ProspectDetailModalProps> = ({
  business,
  onClose,
  onAddToLeads,
  leadProspectIds = new Set(),
  leadProspectMap,
  onOpenLead
}) => {
  if (!business) return null;

  const scores = business.scoresBreakdown || {
    overall: business.websiteScore,
    design: business.websiteScore,
    mobile: business.websiteScore,
    conversion: business.websiteScore,
    seo: business.websiteScore,
    technical: business.websiteScore,
    trust: business.websiteScore
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-4xl w-full overflow-hidden shadow-2xl space-y-0 my-8">
        
        {/* Header Bar */}
        <div className="p-6 bg-slate-950 border-b border-slate-800 flex items-start justify-between">
          <div>
            <div className="flex items-center space-x-2 mb-2">
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold uppercase tracking-wider ${
                business.priority === 'HOT' ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' :
                business.priority === 'WARM' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' : 'bg-slate-800 text-slate-400'
              }`}>
                {business.priority} PROSPECT ({business.opportunityScore}/100)
              </span>

              <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                business.mode === 'LIVE' ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' : 'bg-amber-950 text-amber-400 border border-amber-800'
              }`}>
                {business.mode} RECORD
              </span>
            </div>

            <h2 className="text-2xl font-extrabold text-white tracking-tight">{business.name}</h2>
            
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400 mt-2">
              <span className="flex items-center space-x-1">
                <MapPin className="w-3.5 h-3.5 text-slate-500" />
                <span>{business.address || `${business.city}, ${business.state}`}</span>
              </span>

              {business.phone && (
                <span className="flex items-center space-x-1 font-mono text-slate-300">
                  <Phone className="w-3.5 h-3.5 text-slate-500" />
                  <span>{business.phone}</span>
                </span>
              )}

              {business.website ? (
                <a
                  href={business.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center space-x-1 text-blue-400 hover:underline"
                >
                  <span>{business.website.replace(/^https?:\/\//, '')}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              ) : (
                <span className="flex items-center space-x-1 text-slate-500 italic">
                  <span>No Website Listed</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center space-x-3">
            {onAddToLeads && (
              leadProspectIds.has(business.id) || (business.providerPlaceId && leadProspectIds.has(business.providerPlaceId)) ? (
                <button
                  onClick={() => {
                    const leadId = leadProspectMap?.[business.id] || (business.providerPlaceId && leadProspectMap?.[business.providerPlaceId]);
                    if (leadId && onOpenLead) {
                      onClose();
                      onOpenLead(leadId);
                    }
                  }}
                  className="px-3.5 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all shadow-sm"
                  title="Prospect is saved in CRM. Click to view lead."
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Added to Leads</span>
                </button>
              ) : (
                <button
                  onClick={() => onAddToLeads(business)}
                  className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all shadow-lg shadow-blue-600/30"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Add to Leads</span>
                </button>
              )
            )}

            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto scrollbar-thin">
          
          {/* Mismatch Alert Banner */}
          {business.googleMismatchLevel === 'VERY HIGH' && (
            <div className="bg-gradient-to-r from-rose-950/80 to-amber-950/60 border border-rose-500/40 rounded-2xl p-4 flex items-start space-x-3 shadow-lg">
              <Flame className="w-6 h-6 text-rose-500 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-extrabold text-rose-300">VERY HIGH OPPORTUNITY MISMATCH DETECTED</h4>
                <p className="text-xs text-rose-200/80 mt-1 leading-relaxed">
                  This business possesses an exceptional local reputation (<strong>★ {business.rating} stars</strong> with <strong>{business.reviewCount} reviews</strong>) but their digital website experience scores only <strong>{business.websiteScore}/100</strong>. This represents a prime prospect for immediate outreach!
                </p>
              </div>
            </div>
          )}

          {/* AI Sales Intelligence Pitch Card */}
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center space-x-2">
                <Sparkles className="w-5 h-5 text-indigo-400" />
                <h3 className="font-bold text-white text-base">AI Sales Intelligence & Positioning Pitch</h3>
              </div>
              <span className="text-xs font-semibold text-indigo-400 bg-indigo-500/10 px-2.5 py-1 rounded-full border border-indigo-500/20">
                Fit: {business.recommendedService}
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <span className="text-slate-400 font-bold uppercase tracking-wider block mb-1">Why Contact This Prospect?</span>
                <p className="text-slate-200 leading-relaxed bg-slate-900/80 p-3 rounded-xl border border-slate-800">
                  {business.aiSummary}
                </p>
              </div>

              <div>
                <span className="text-slate-400 font-bold uppercase tracking-wider block mb-1">Recommended Sales Angle Pitch</span>
                <p className="text-emerald-300 font-medium leading-relaxed bg-emerald-950/40 p-3 rounded-xl border border-emerald-900/50">
                  {business.salesAngle}
                </p>
              </div>
            </div>
          </div>

          {/* 5-Dimensional Website Quality Score Breakdown */}
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5">
            <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-4 flex items-center space-x-2">
              <Layers className="w-4 h-4 text-blue-400" />
              <span>5-Dimensional Digital Presence Assessment</span>
            </h4>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              
              <div className="bg-slate-900 p-3 rounded-xl border border-slate-800 text-center">
                <span className="text-[11px] text-slate-400 block font-medium">Design</span>
                <span className="text-lg font-extrabold text-blue-400 mt-1 block">{scores.design}/100</span>
              </div>

              <div className="bg-slate-900 p-3 rounded-xl border border-slate-800 text-center">
                <span className="text-[11px] text-slate-400 block font-medium">Mobile UX</span>
                <span className="text-lg font-extrabold text-indigo-400 mt-1 block">{scores.mobile}/100</span>
              </div>

              <div className="bg-slate-900 p-3 rounded-xl border border-slate-800 text-center">
                <span className="text-[11px] text-slate-400 block font-medium">Conversion CTA</span>
                <span className="text-lg font-extrabold text-emerald-400 mt-1 block">{scores.conversion}/100</span>
              </div>

              <div className="bg-slate-900 p-3 rounded-xl border border-slate-800 text-center">
                <span className="text-[11px] text-slate-400 block font-medium">SEO & Meta</span>
                <span className="text-lg font-extrabold text-amber-400 mt-1 block">{scores.seo}/100</span>
              </div>

              <div className="bg-slate-900 p-3 rounded-xl border border-slate-800 text-center">
                <span className="text-[11px] text-slate-400 block font-medium">Technical</span>
                <span className="text-lg font-extrabold text-purple-400 mt-1 block">{scores.technical}/100</span>
              </div>

            </div>
          </div>

          {/* Public Contact & Email DNS Verification */}
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5">
            <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3 flex items-center space-x-2">
              <Mail className="w-4 h-4 text-indigo-400" />
              <span>Verified Contact Intelligence (Email & Phone)</span>
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="bg-slate-900 p-4 rounded-xl border border-slate-800">
                <span className="text-xs text-slate-400 block font-medium">Public Email</span>
                {business.publicEmail ? (
                  <div className="mt-1 flex items-center justify-between">
                    <span className="text-sm font-bold text-white font-mono">{business.publicEmail}</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                      business.mxVerified ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                    }`}>
                      {business.emailStatus}
                    </span>
                  </div>
                ) : (
                  <span className="text-slate-500 text-xs italic mt-1 block">No public email address discovered</span>
                )}
              </div>

              <div className="bg-slate-900 p-4 rounded-xl border border-slate-800">
                <span className="text-xs text-slate-400 block font-medium">Direct Phone Number</span>
                {business.phone ? (
                  <div className="mt-1 flex items-center space-x-2 text-cyan-300 font-mono text-sm font-bold">
                    <Phone className="w-4 h-4 text-cyan-400" />
                    <a href={`tel:${business.phone}`} className="hover:underline">{business.phone}</a>
                  </div>
                ) : (
                  <span className="text-slate-500 text-xs italic mt-1 block">No phone number scraped</span>
                )}
              </div>
            </div>
          </div>

          {/* Digital Weaknesses & Strengths Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            
            <div className="bg-slate-950 border border-slate-800 p-4 rounded-2xl space-y-2">
              <h5 className="text-xs font-bold text-rose-400 uppercase tracking-wider flex items-center space-x-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-500" />
                <span>Key Digital Deficiencies</span>
              </h5>
              <ul className="space-y-1.5 text-xs text-slate-300">
                {business.digitalWeaknesses.map((w, idx) => (
                  <li key={idx} className="flex items-start space-x-2">
                    <span className="text-rose-500">•</span>
                    <span>{w}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-slate-950 border border-slate-800 p-4 rounded-2xl space-y-2">
              <h5 className="text-xs font-bold text-emerald-400 uppercase tracking-wider flex items-center space-x-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span>Business & Reputation Strengths</span>
              </h5>
              <ul className="space-y-1.5 text-xs text-slate-300">
                {business.strengths.map((s, idx) => (
                  <li key={idx} className="flex items-start space-x-2">
                    <span className="text-emerald-400">✓</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>

          </div>

        </div>

        {/* Modal Footer */}
        <div className="p-5 bg-slate-950 border-t border-slate-800 flex items-center justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
};