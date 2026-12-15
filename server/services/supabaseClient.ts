import { createClient, SupabaseClient } from '@supabase/supabase-js';

let adminClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY);
}

/**
 * Service-role client: ONLY for admin analytics/settings, quota enforcement,
 * and one-time migration. NEVER use for unscoped user data reads.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (adminClient) return adminClient;

  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for admin operations.');
  }

  adminClient = createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });
  return adminClient;
}

/**
 * User-scoped client: passes the visitor's own Supabase JWT so PostgreSQL
 * Row-Level Security (auth.uid() = user_id) enforces isolation at DB level.
 */
export function getSupabaseForUser(jwt: string): SupabaseClient {
  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error('SUPABASE_URL and SUPABASE_ANON_KEY are required.');
  }

  return createClient(url, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    },
    global: {
      headers: {
        Authorization: `Bearer ${jwt}`
      }
    }
  });
}

export interface VerifiedUserContext {
  userId: string;
  email: string;
  isAnonymous: boolean;
  isAdmin: boolean;
  jwt: string;
}

export function isAdminEmail(email?: string): boolean {
  if (!email) return false;
  const list = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map(e => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.toLowerCase());
}

export async function verifySupabaseJwt(jwt: string): Promise<VerifiedUserContext | null> {
  if (!jwt || !isSupabaseConfigured()) return null;

  const userClient = getSupabaseForUser(jwt);
  const { data, error } = await userClient.auth.getUser(jwt);
  if (error || !data?.user) return null;

  const user = data.user;
  const email = user.email || '';
  const isAnonymous = Boolean((user as any).is_anonymous);

  let isAdmin = !isAnonymous && isAdminEmail(email);

  // Also check profiles.role if service role key is configured
  if (!isAdmin && !isAnonymous && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const admin = getSupabaseAdmin();
      const { data: profile } = await admin
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();
      if (profile?.role === 'admin') {
        isAdmin = true;
      }
    } catch {
      // Fall back to ADMIN_EMAILS check
    }
  }

  return {
    userId: user.id,
    email,
    isAnonymous,
    isAdmin,
    jwt
  };
}
