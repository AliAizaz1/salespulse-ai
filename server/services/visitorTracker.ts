import { db } from '../db.js';
import { isSupabaseConfigured, getSupabaseForUser, VerifiedUserContext } from './supabaseClient.js';

const SENSITIVE_META_KEYS = new Set([
  'password',
  'smtppass',
  'apikey',
  'googlemapsapikey',
  'yelpapikey',
  'aiapikey',
  'token',
  'secret',
  'clipboard',
  'email',
  'phone',
  'notes'
]);

/**
 * Strips any sensitive or PII fields from telemetry metadata before persistence.
 */
export function sanitizeTelemetryMetadata(input?: Record<string, any>): Record<string, any> {
  if (!input || typeof input !== 'object') return {};
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(input)) {
    const low = k.toLowerCase();
    if (SENSITIVE_META_KEYS.has(low) || low.includes('pass') || low.includes('secret') || low.includes('token')) {
      continue;
    }
    if (typeof v === 'string' && v.length > 200) {
      clean[k] = v.slice(0, 200);
    } else if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      clean[k] = v;
    }
  }
  return clean;
}

export interface TrackVisitorPayload {
  sessionId: string;
  posthogDistinctId?: string;
  posthogSessionId?: string;
  deviceType?: string;
  browser?: string;
  os?: string;
  approxCountry?: string;
  approxCity?: string;
  eventName: string;
  tabName?: string;
  metadata?: Record<string, any>;
}

/**
 * Records sanitized visitor activity (navigation, searches, filters, exports, errors)
 * in both local JSON DB (dev) and Supabase (prod) using the visitor's own JWT.
 */
export async function recordVisitorActivity(
  auth: VerifiedUserContext,
  payload: TrackVisitorPayload
): Promise<void> {
  const safeMeta = sanitizeTelemetryMetadata(payload.metadata);
  const now = new Date().toISOString();
  const isPageView = payload.eventName === 'tab_viewed' || payload.eventName === 'page_viewed' ? 1 : 0;
  const isClick = payload.eventName === 'button_clicked' || payload.eventName === 'ui_click' ? 1 : 0;
  const isSearch = payload.eventName === 'search_submitted' ? 1 : 0;
  const isExport = payload.eventName === 'export_triggered' ? 1 : 0;

  // Always update local store when Supabase is not configured
  if (!isSupabaseConfigured() || !auth.jwt) {
    db.upsertVisitorSession({
      sessionId: payload.sessionId,
      userId: auth.userId,
      isAnonymous: auth.isAnonymous,
      posthogDistinctId: payload.posthogDistinctId,
      posthogSessionId: payload.posthogSessionId,
      deviceType: payload.deviceType || 'unknown',
      browser: payload.browser || 'unknown',
      os: payload.os || 'unknown',
      approxCountry: payload.approxCountry,
      approxCity: payload.approxCity,
      pageViews: isPageView,
      clicks: isClick,
      searchesCount: isSearch,
      exportsCount: isExport
    });

    db.addVisitorEvent({
      id: `vevt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      sessionId: payload.sessionId,
      userId: auth.userId,
      eventName: payload.eventName,
      tabName: payload.tabName,
      metadata: safeMeta,
      createdAt: now
    });
    return;
  }

  // In Supabase mode: use user-scoped client (RLS enforced)
  try {
    const client = getSupabaseForUser(auth.jwt);
    const { data: existing } = await client
      .from('visitor_sessions')
      .select('page_views, clicks, searches_count, exports_count, started_at')
      .eq('session_id', payload.sessionId)
      .eq('user_id', auth.userId)
      .maybeSingle();

    await client.from('visitor_sessions').upsert({
      session_id: payload.sessionId,
      user_id: auth.userId,
      is_anonymous: auth.isAnonymous,
      posthog_distinct_id: payload.posthogDistinctId || null,
      posthog_session_id: payload.posthogSessionId || null,
      device_type: payload.deviceType || 'unknown',
      browser: payload.browser || 'unknown',
      os: payload.os || 'unknown',
      approx_country: payload.approxCountry || null,
      approx_city: payload.approxCity || null,
      started_at: existing?.started_at || now,
      last_seen_at: now,
      page_views: (existing?.page_views || 0) + isPageView,
      clicks: (existing?.clicks || 0) + isClick,
      searches_count: (existing?.searches_count || 0) + isSearch,
      exports_count: (existing?.exports_count || 0) + isExport
    });

    await client.from('visitor_events').insert({
      id: `vevt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      session_id: payload.sessionId,
      user_id: auth.userId,
      event_name: payload.eventName,
      tab_name: payload.tabName || null,
      metadata: safeMeta,
      created_at: now
    });
  } catch (err: any) {
    console.warn('[Telemetry] Failed to persist visitor event:', err?.message);
  }
}
