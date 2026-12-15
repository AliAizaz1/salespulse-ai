import React, { useState, useEffect } from 'react';
import { X, Key, Shield, Sliders, CheckCircle2, Save, ExternalLink, Star, Zap, AlertCircle, Mail, Send, Loader2 } from 'lucide-react';
import { SystemSettings } from '../types';
import { apiFetch } from '../utils/apiClient';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: SystemSettings;
  onSaveSettings: (newSettings: Partial<SystemSettings>) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSaveSettings
}) => {
  const [googleMapsApiKey, setGoogleMapsApiKey] = useState(settings.googleMapsApiKey || '');
  const [yelpApiKey, setYelpApiKey] = useState(settings.yelpApiKey || '');
  const [aiApiKey, setAiApiKey] = useState(settings.aiApiKey || '');
  const [demoMode, setDemoMode] = useState(settings.demoMode || false);
  const [crawlDepthMaxPages, setCrawlDepthMaxPages] = useState(settings.crawlDepthMaxPages || 5);
  const [concurrencyDiscovery, setConcurrencyDiscovery] = useState(settings.concurrencyDiscovery || 5);

  // SMTP Settings
  const [smtpHost, setSmtpHost] = useState(settings.smtpHost || 'smtp.gmail.com');
  const [smtpPort, setSmtpPort] = useState(settings.smtpPort || 465);
  const [smtpUser, setSmtpUser] = useState(settings.smtpUser || 'devaliaizaz@gmail.com');
  const [smtpPass, setSmtpPass] = useState(settings.smtpPass || '');
  const [smtpSecure, setSmtpSecure] = useState(settings.smtpSecure !== false);

  const [testEmailStatus, setTestEmailStatus] = useState<{ loading: boolean; message: string; success?: boolean } | null>(null);

  useEffect(() => {
    setGoogleMapsApiKey(settings.googleMapsApiKey || '');
    setYelpApiKey(settings.yelpApiKey || '');
    setAiApiKey(settings.aiApiKey || '');
    setDemoMode(settings.demoMode || false);
    setCrawlDepthMaxPages(settings.crawlDepthMaxPages || 5);
    setConcurrencyDiscovery(settings.concurrencyDiscovery || 5);
    setSmtpHost(settings.smtpHost || 'smtp.gmail.com');
    setSmtpPort(settings.smtpPort || 465);
    setSmtpUser(settings.smtpUser || 'devaliaizaz@gmail.com');
    setSmtpPass(settings.smtpPass || '');
    setSmtpSecure(settings.smtpSecure !== false);
  }, [settings]);

  if (!isOpen) return null;

  const hasYelp = yelpApiKey.length > 10;
  const hasGoogle = googleMapsApiKey.length > 10;

  const handleTestEmail = async () => {
    try {
      setTestEmailStatus({ loading: true, message: 'Connecting to SMTP server...' });
      const res = await apiFetch('/api/test-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientEmail: smtpUser || 'devaliaizaz@gmail.com',
          smtpHost: smtpHost.trim(),
          smtpPort: Number(smtpPort),
          smtpUser: smtpUser.trim(),
          smtpPass: smtpPass.trim(),
          smtpSecure
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setTestEmailStatus({ loading: false, success: true, message: data.message });
      } else {
        setTestEmailStatus({ loading: false, success: false, message: data.error || 'Failed to dispatch email' });
      }
    } catch (err: any) {
      setTestEmailStatus({ loading: false, success: false, message: err.message || 'Network error testing email' });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      googleMapsApiKey: googleMapsApiKey.trim(),
      yelpApiKey: yelpApiKey.trim(),
      aiApiKey: aiApiKey.trim(),
      demoMode,
      crawlDepthMaxPages: Number(crawlDepthMaxPages),
      concurrencyDiscovery: Number(concurrencyDiscovery),
      smtpHost: smtpHost.trim(),
      smtpPort: Number(smtpPort),
      smtpUser: smtpUser.trim(),
      smtpPass: smtpPass.trim(),
      smtpSecure
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl ph-no-capture">

        {/* Header */}
        <div className="p-6 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Key className="w-5 h-5 text-blue-400" />
            <h2 className="text-lg font-bold text-white">System Settings &amp; API Keys</h2>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Active Provider Banner */}
        <div className={`px-6 py-3 border-b border-slate-800 flex items-center space-x-2 text-xs font-medium ${
          hasGoogle ? 'bg-emerald-500/10 text-emerald-300'
            : hasYelp ? 'bg-blue-500/10 text-blue-300'
            : 'bg-emerald-500/10 text-emerald-300'
        }`}>
          <Zap className="w-4 h-4 shrink-0 text-emerald-400" />
          <span>
            {hasGoogle
              ? '✓ Active: Google Places API (Paid Key) — Official Cloud API'
              : hasYelp
              ? '✓ Active: Yelp Fusion API — Real phone, website & ratings (500 free calls/day)'
              : '✓ Active: Google Maps (100% Free) — Direct real-time Google Maps search with real ratings, reviews, phones & websites. No key required!'}
          </span>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">

          {/* ── RECOMMENDED FREE: Yelp API Key ── */}
          <div className="p-4 bg-blue-500/5 border border-blue-500/20 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Star className="w-4 h-4 text-blue-400" />
                <span className="text-sm font-bold text-blue-300">Yelp Fusion API Key</span>
                <span className="text-[10px] bg-blue-500/20 text-blue-400 px-2 py-0.5 rounded-full font-semibold uppercase tracking-wide">
                  Recommended Free
                </span>
              </div>
              {hasYelp && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
            </div>

            <input
              id="yelpApiKey"
              type="password"
              value={yelpApiKey}
              onChange={(e) => setYelpApiKey(e.target.value)}
              placeholder="Bearer token from Yelp Developers..."
              className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-blue-500 font-mono"
            />

            <div className="bg-slate-900/80 rounded-xl p-3 space-y-1.5 text-[11px] text-slate-300">
              <p className="font-semibold text-slate-200">How to get your FREE Yelp key (2 minutes, no credit card):</p>
              <ol className="list-decimal list-inside space-y-1 text-slate-400">
                <li>Click the link below → creates or logs into Yelp account</li>
                <li>Click <strong className="text-slate-200">"Create New App"</strong> → fill any name &amp; description</li>
                <li>Copy the <strong className="text-slate-200">API Key</strong> shown → paste it above</li>
                <li>Done! 500 free calls/day, real phone numbers + websites + ratings</li>
              </ol>
              <a
                href="https://www.yelp.com/developers/v3/manage_app"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center space-x-1.5 mt-2 text-blue-400 hover:text-blue-300 font-semibold underline underline-offset-2"
              >
                <ExternalLink className="w-3 h-3" />
                <span>→ yelp.com/developers/v3/manage_app (Free, no card)</span>
              </a>
            </div>
          </div>

          {/* Google Places API Key (Optional Premium Upgrade) */}
          <div className="space-y-2">
            <label className="flex items-center space-x-2 text-xs font-semibold text-slate-300 uppercase tracking-wider">
              <span>Google Places API Key</span>
              <span className="text-[10px] bg-slate-700 text-slate-400 px-2 py-0.5 rounded-full normal-case tracking-normal font-medium">Optional Upgrade</span>
            </label>
            <input
              id="googleMapsApiKey"
              type="password"
              value={googleMapsApiKey}
              onChange={(e) => setGoogleMapsApiKey(e.target.value)}
              placeholder="AIzaSy..."
              className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-blue-500 font-mono"
            />
            <p className="text-[11px] text-slate-500">
              If set, overrides Yelp for even richer data. $200 free credit/month from Google.
            </p>
          </div>

          {/* AI API Key (Optional) */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
              AI API Key (Gemini / OpenAI) — Optional
            </label>
            <input
              id="aiApiKey"
              type="password"
              value={aiApiKey}
              onChange={(e) => setAiApiKey(e.target.value)}
              placeholder="AI studio or OpenAI key..."
              className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-blue-500 font-mono"
            />
            <p className="text-[11px] text-slate-500">
              Used for custom LLM sales pitch generation. If blank, built-in intelligent templates are used.
            </p>
          </div>

          {/* SMTP Email Server Configuration */}
          <div className="p-4 bg-slate-950/60 border border-slate-800 rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Mail className="w-4 h-4 text-emerald-400" />
                <span className="text-sm font-bold text-white">SMTP Email Alerts & Scheduling Dispatch</span>
              </div>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                smtpPass ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30" : "bg-slate-800 text-slate-400"
              }`}>
                {smtpPass ? "Configured" : "Not Set"}
              </span>
            </div>

            <p className="text-[11px] text-slate-400">
              Configure standard Gmail or SMTP to receive automated instant notifications when follow-ups are due and calendar appointments are booked.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">SMTP Host</label>
                <input
                  type="text"
                  value={smtpHost}
                  onChange={(e) => setSmtpHost(e.target.value)}
                  placeholder="smtp.gmail.com"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">SMTP Port</label>
                <input
                  type="number"
                  value={smtpPort}
                  onChange={(e) => setSmtpPort(Number(e.target.value))}
                  placeholder="465"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">Sender Email / Username</label>
                <input
                  type="email"
                  value={smtpUser}
                  onChange={(e) => setSmtpUser(e.target.value)}
                  placeholder="your-email@gmail.com"
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">App Password</label>
                <input
                  type="password"
                  value={smtpPass}
                  onChange={(e) => setSmtpPass(e.target.value)}
                  placeholder="16-character Google App Password..."
                  className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-blue-500 font-mono"
                />
              </div>
            </div>

            <div className="bg-slate-900/80 rounded-lg p-3 text-[11px] text-slate-400 space-y-1 border border-slate-800">
              <strong className="text-slate-300 block">How to generate a Gmail App Password:</strong>
              <span>1. Go to your <a href="https://myaccount.google.com/security" target="_blank" rel="noopener noreferrer" className="text-blue-400 underline">Google Account Security</a>.</span><br />
              <span>2. At the bottom, click <strong>App Passwords</strong>.</span><br />
              <span>3. Create a password named "SalesPulse CRM" and paste the 16-character code above.</span>
            </div>

            {/* Test Email Action Button & Status Result */}
            <div className="pt-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-t border-slate-800/80">
              <button
                type="button"
                onClick={handleTestEmail}
                disabled={testEmailStatus?.loading || !smtpPass}
                className="px-3.5 py-2 bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/30 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all disabled:opacity-40"
              >
                {testEmailStatus?.loading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Send Test Email to {smtpUser || 'devaliaizaz@gmail.com'}</span>
              </button>

              {testEmailStatus && !testEmailStatus.loading && (
                <div className={`text-xs font-semibold flex items-center space-x-1.5 ${
                  testEmailStatus.success ? 'text-emerald-400' : 'text-rose-400'
                }`}>
                  {testEmailStatus.success ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                  <span>{testEmailStatus.message}</span>
                </div>
              )}
            </div>
          </div>

          {/* Performance Controls */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                Crawler Max Pages
              </label>
              <input
                type="number"
                min="1"
                max="10"
                value={crawlDepthMaxPages}
                onChange={(e) => setCrawlDepthMaxPages(Number(e.target.value))}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                Discovery Concurrency
              </label>
              <input
                type="number"
                min="1"
                max="10"
                value={concurrencyDiscovery}
                onChange={(e) => setConcurrencyDiscovery(Number(e.target.value))}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
              />
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="pt-4 border-t border-slate-800 flex items-center justify-end space-x-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-blue-600/30 flex items-center space-x-1.5"
            >
              <Save className="w-4 h-4" />
              <span>Save Settings</span>
            </button>
          </div>

        </form>
      </div>
    </div>
  );
};