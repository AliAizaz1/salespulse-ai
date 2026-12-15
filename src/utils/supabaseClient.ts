import { createClient, SupabaseClient, Session } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

let client: SupabaseClient | null = null;

export function isSupabaseFrontendConfigured(): boolean {
  return Boolean(supabaseUrl && supabaseAnonKey);
}

export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (!isSupabaseFrontendConfigured()) return null;
  if (!client) {
    client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });
  }
  return client;
}

/**
 * Ensures every visitor has an active Supabase Auth session.
 * If no session exists, silently signs the visitor in anonymously
 * (separate unique auth.users.id per browser, zero signup friction).
 */
export async function ensureVisitorSession(): Promise<Session | null> {
  const sb = getSupabaseBrowserClient();
  if (!sb) return null;

  const { data: existing } = await sb.auth.getSession();
  if (existing?.session) {
    return existing.session;
  }

  const { data, error } = await sb.auth.signInAnonymously();
  if (error) {
    console.warn('[Auth] Silent anonymous sign-in failed:', error.message);
    return null;
  }
  return data.session;
}

export async function getAccessToken(): Promise<string> {
  const sb = getSupabaseBrowserClient();
  if (!sb) return '';
  const { data } = await sb.auth.getSession();
  return data.session?.access_token || '';
}

export async function signInAsAdmin(email: string, password: string): Promise<{ session: Session | null; error?: string }> {
  const sb = getSupabaseBrowserClient();
  if (!sb) {
    return { session: null, error: 'Supabase Auth is not configured in this local environment.' };
  }

  const { data, error } = await sb.auth.signInWithPassword({
    email: email.trim(),
    password
  });

  if (error) {
    return { session: null, error: error.message };
  }
  return { session: data.session };
}

export async function signOutToAnonymous(): Promise<Session | null> {
  const sb = getSupabaseBrowserClient();
  if (!sb) return null;
  await sb.auth.signOut();
  return ensureVisitorSession();
}
