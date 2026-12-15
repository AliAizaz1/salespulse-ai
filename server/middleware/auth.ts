import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import {
  isSupabaseConfigured,
  verifySupabaseJwt,
  getSupabaseAdmin,
  VerifiedUserContext
} from '../services/supabaseClient.js';

declare global {
  namespace Express {
    interface Request {
      auth?: VerifiedUserContext;
    }
  }
}

// In-memory fallback quota & IP-hash abuse tracking (no raw IPs stored)
const dailyUserSearches = new Map<string, { date: string; count: number }>();
const dailyIpHashSearches = new Map<string, { date: string; count: number }>();
const rateLimitBuckets = new Map<string, number[]>();
let testAdminOverride: { rpc: (fn: string, args: any) => Promise<{ data: any; error: any }> } | null = null;

function getTodayDateStr(): string {
  return new Date().toISOString().split('T')[0];
}

function normalizeClientIp(req: Request): string {
  const raw = req.ip || req.socket?.remoteAddress || 'unknown';
  return raw.replace(/^::ffff:/i, '').trim().toLowerCase();
}

function getIpHashSalt(): string | null {
  const configured = (process.env.IP_HASH_SALT || '').trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    return null;
  }
  return 'salespulse-dev-only-salt';
}

export function getHashedIp(req: Request): string {
  const normalizedIp = normalizeClientIp(req);
  const salt = getIpHashSalt();
  if (!salt) {
    throw new Error('IP_HASH_SALT is required in production');
  }
  return crypto.createHash('sha256').update(`${normalizedIp}:${salt}`).digest('hex');
}

export function extractBearerToken(req: Request): string {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  // EventSource cannot set Authorization headers; allow ?token= for SSE
  if (typeof req.query.token === 'string' && req.query.token.trim()) {
    return req.query.token.trim();
  }
  return '';
}

/**
 * Authenticates requests using Supabase JWT when configured.
 * In local offline dev (Supabase not configured & NODE_ENV !== 'production'),
 * preserves full local admin functionality cleanly.
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    if (!isSupabaseConfigured()) {
      if (process.env.NODE_ENV === 'production') {
        return res.status(503).json({ error: 'Authentication service is not configured.' });
      }
      req.auth = {
        userId: 'local_admin',
        email: 'local@admin',
        isAnonymous: false,
        isAdmin: true,
        jwt: ''
      };
      return next();
    }

    const token = extractBearerToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Missing bearer token.' });
    }

    const verified = await verifySupabaseJwt(token);
    if (!verified) {
      return res.status(401).json({ error: 'Invalid or expired session token.' });
    }

    req.auth = verified;
    return next();
  } catch (err: any) {
    return res.status(401).json({ error: err?.message || 'Unauthorized' });
  }
}

/**
 * Strictly restricts endpoints (e.g., /api/settings, /api/admin/*, /api/test-email)
 * to authenticated Admin users only.
 */
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.auth) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (!req.auth.isAdmin) {
    return res.status(403).json({ error: 'Forbidden: Admin privileges required.' });
  }
  return next();
}

/**
 * Enforces search quotas & target caps:
 * - Admin: 100% UNLIMITED (zero quotas, zero caps, zero rate limits).
 * - Anonymous visitors: strictly max 1 search/day + capped target count (default 50).
 * - Signed-in non-admin visitors: configurable daily cap + target cap.
 */
export async function enforceSearchQuota(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const auth = req.auth;
  if (!auth) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  // Admin has ZERO application-imposed quotas or target limits
  if (auth.isAdmin) {
    return next();
  }

  const today = getTodayDateStr();
  const anonMaxSearches = parseInt(process.env.ANON_MAX_SEARCHES_PER_DAY || '1', 10);
  const anonMaxTarget = parseInt(process.env.ANON_MAX_TARGET_COUNT || '50', 10);
  const authMaxSearches = parseInt(process.env.AUTH_MAX_SEARCHES_PER_DAY || '15', 10);
  const authMaxTarget = parseInt(process.env.AUTH_MAX_TARGET_COUNT || '250', 10);

  const maxSearches = auth.isAnonymous ? anonMaxSearches : authMaxSearches;
  const maxTarget = auth.isAnonymous ? anonMaxTarget : authMaxTarget;

  // 1. Enforce targetCount cap for non-admin users
  const requestedTarget = parseInt(String(req.body?.targetCount || '50'), 10);
  if (Number.isFinite(requestedTarget) && requestedTarget > maxTarget) {
    return res.status(403).json({
      error: auth.isAnonymous
        ? `Anonymous visitors are limited to ${maxTarget} businesses per search. Please sign in for higher limits.`
        : `Your plan is limited to ${maxTarget} businesses per search.`,
      limit: maxTarget
    });
  }

  // 2. Enforce daily search quota atomically in Supabase PostgreSQL (fail-closed when configured/prod)
  const isProd = process.env.NODE_ENV === 'production';
  const salt = getIpHashSalt();
  if (!salt) {
    console.error('[Quota] IP_HASH_SALT is not configured in production.');
    return res.status(503).json({
      error: 'Search quota service is temporarily unavailable. Please try again shortly.'
    });
  }

  const ipHash = getHashedIp(req);
  const supabaseActive = isSupabaseConfigured() || Boolean(testAdminOverride);

  if (supabaseActive || isProd) {
    if (!testAdminOverride && (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY)) {
      console.error('[Quota] Persistent quota enforcement unavailable: missing Supabase service-role configuration.');
      return res.status(503).json({
        error: 'Search quota service is temporarily unavailable. Please try again shortly.'
      });
    }

    try {
      const admin = testAdminOverride || getSupabaseAdmin();
      const { data: rpcResult, error: rpcError } = await admin.rpc('consume_search_quota', {
        p_user_id: auth.userId,
        p_is_anonymous: auth.isAnonymous,
        p_ip_hash: ipHash,
        p_max_user_searches: maxSearches,
        p_max_ip_searches: anonMaxSearches,
        p_quota_date: today
      });

      if (rpcError || !rpcResult || typeof rpcResult.allowed !== 'boolean') {
        console.error(
          '[Quota] Persistent quota RPC error:',
          rpcError?.message || 'invalid_rpc_response'
        );
        return res.status(503).json({
          error: 'Search quota service is temporarily unavailable. Please try again shortly.'
        });
      }

      if (rpcResult.allowed === false) {
        return res.status(429).json({
          error: auth.isAnonymous
            ? `Anonymous visitor limit reached: maximum ${anonMaxSearches} search per day. Please sign in to continue.`
            : `Daily search limit (${maxSearches}) reached. Try again tomorrow.`,
          limit: maxSearches,
          reason: rpcResult.reason
        });
      }

      return next();
    } catch (err: any) {
      console.error('[Quota] Persistent quota RPC exception:', err?.message || 'unknown_error');
      return res.status(503).json({
        error: 'Search quota service is temporarily unavailable. Please try again shortly.'
      });
    }
  }

  // In-memory atomic synchronous fallback (ONLY for local offline dev or unit tests without Supabase)
  if (auth.isAnonymous) {
    const ipEntry = dailyIpHashSearches.get(ipHash);
    const ipCount = ipEntry && ipEntry.date === today ? ipEntry.count : 0;
    if (ipCount >= anonMaxSearches) {
      return res.status(429).json({
        error: `Anonymous visitor limit reached: maximum ${anonMaxSearches} search per day. Please sign in to continue.`,
        limit: anonMaxSearches
      });
    }
  }

  const userEntry = dailyUserSearches.get(auth.userId);
  const userCount = userEntry && userEntry.date === today ? userEntry.count : 0;
  if (userCount >= maxSearches) {
    return res.status(429).json({
      error: auth.isAnonymous
        ? `Anonymous visitor limit reached: maximum ${maxSearches} search per day.`
        : `Daily search limit (${maxSearches}) reached.`,
      limit: maxSearches
    });
  }

  dailyUserSearches.set(auth.userId, { date: today, count: userCount + 1 });
  if (auth.isAnonymous) {
    const ipEntry = dailyIpHashSearches.get(ipHash);
    const ipCount = ipEntry && ipEntry.date === today ? ipEntry.count : 0;
    dailyIpHashSearches.set(ipHash, { date: today, count: ipCount + 1 });
  }

  return next();
}

/**
 * Sliding-window rate limiter. Completely bypassed for Admin.
 */
export function rateLimit(options: { windowMs: number; maxRequests: number; keyPrefix: string }) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.auth?.isAdmin) {
      return next(); // Admin is never rate-limited
    }

    const identity = req.auth?.userId || getHashedIp(req);
    const key = `${options.keyPrefix}:${identity}`;
    const now = Date.now();
    const windowStart = now - options.windowMs;

    const timestamps = (rateLimitBuckets.get(key) || []).filter(ts => ts > windowStart);
    if (timestamps.length >= options.maxRequests) {
      return res.status(429).json({
        error: 'Too many requests. Please wait a moment and try again.'
      });
    }

    timestamps.push(now);
    rateLimitBuckets.set(key, timestamps);
    return next();
  };
}

/** Helper for unit testing quota resets */
export function _resetQuotaStoresForTest() {
  dailyUserSearches.clear();
  dailyIpHashSearches.clear();
  rateLimitBuckets.clear();
  testAdminOverride = null;
}

export function _setQuotaAdminOverrideForTest(
  override: { rpc: (fn: string, args: any) => Promise<{ data: any; error: any }> } | null
) {
  testAdminOverride = override;
}
