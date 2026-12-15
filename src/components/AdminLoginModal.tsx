import React, { useState } from 'react';
import { ShieldCheck, X, Lock, Mail, AlertCircle, LogOut } from 'lucide-react';
import { signInAsAdmin, signOutToAnonymous, isSupabaseFrontendConfigured } from '../utils/supabaseClient';
import { apiFetch } from '../utils/apiClient';

interface AdminLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  isAdmin: boolean;
  onAuthChanged: () => Promise<void>;
}

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({
  isOpen,
  onClose,
  isAdmin,
  onAuthChanged
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const isSupabaseEnabled = isSupabaseFrontendConfigured();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      const { session, error: authErr } = await signInAsAdmin(email, password);
      if (authErr || !session) {
        setError(authErr || 'Invalid admin credentials.');
        return;
      }

      // Verify server-side admin role
      const sessionRes = await apiFetch('/api/session');
      if (!sessionRes.ok) {
        await signOutToAnonymous();
        setError('Unable to verify admin privileges with backend.');
        return;
      }

      const sessionData = await sessionRes.json();
      if (!sessionData.isAdmin) {
        await signOutToAnonymous();
        setError('Access denied: This account does not have Admin privileges.');
        return;
      }

      await onAuthChanged();
      setPassword('');
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Admin login failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setIsSubmitting(true);
    try {
      await signOutToAnonymous();
      await onAuthChanged();
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden ph-no-capture"
        onClick={e => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Admin Authentication</h2>
              <p className="text-[11px] text-slate-400">Private administrator access only</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {!isSupabaseEnabled ? (
            <div className="bg-emerald-950/40 border border-emerald-500/30 rounded-xl p-4 text-xs text-emerald-200 space-y-1.5">
              <p className="font-bold text-emerald-300">Local Offline Admin Mode Active</p>
              <p className="text-emerald-200/80">
                Supabase Auth environment variables are not set, so your local workspace is running in offline Admin mode with unlimited searches.
              </p>
            </div>
          ) : isAdmin ? (
            <div className="space-y-4">
              <div className="bg-emerald-950/40 border border-emerald-500/30 rounded-xl p-4 text-xs text-emerald-200">
                <p className="font-bold text-emerald-300">Signed in as Administrator</p>
                <p className="text-emerald-200/80 mt-1">
                  You have unlimited searches, unlimited target goals, and access to System Settings.
                </p>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleSignOut}
                className="w-full py-2.5 bg-rose-600/20 hover:bg-rose-600 border border-rose-500/40 text-rose-200 hover:text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-2"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out to Anonymous Visitor Mode</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="bg-rose-950/50 border border-rose-500/40 rounded-xl p-3 flex items-start space-x-2 text-xs text-rose-200">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1.5">Admin Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="admin@yourdomain.com"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500 ph-no-capture"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500 ph-no-capture"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-lg shadow-blue-600/25 transition-all"
              >
                {isSubmitting ? 'Verifying Admin Session...' : 'Sign In as Admin'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
