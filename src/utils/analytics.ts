import posthog from 'posthog-js';
import { apiFetch } from './apiClient';
import { getVisitorSessionId, getClientDeviceInfo } from './visitorSession';

const POSTHOG_KEY = (import.meta.env.VITE_POSTHOG_KEY || '').trim();
const POSTHOG_HOST = (import.meta.env.VITE_POSTHOG_HOST || 'https://us.i.posthog.com').trim();

let initialized = false;
let errorListenersRegistered = false;

const SENSITIVE_KEYS = new Set([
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

export function sanitizeAnalyticsProps(props?: Record<string, any>): Record<string, any> {
  if (!props || typeof props !== 'object') return {};
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(props)) {
    const low = k.toLowerCase();
    if (SENSITIVE_KEYS.has(low) || low.includes('pass') || low.includes('secret') || low.includes('token')) {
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

export function initAnalytics() {
  if (initialized) return;
  initialized = true;

  if (POSTHOG_KEY) {
    posthog.init(POSTHOG_KEY, {
      api_host: POSTHOG_HOST,
      autocapture: true,
      capture_pageview: false, // Handled explicitly via tab_viewed events
      capture_pageleave: true,
      persistence: 'localStorage+cookie',
      session_recording: {
        maskAllInputs: true,
        maskTextSelector: '.ph-mask',
        blockSelector: '.ph-no-capture',
        recordCrossOriginIframes: false
      }
    });
  }

  if (!errorListenersRegistered && typeof window !== 'undefined') {
    errorListenersRegistered = true;
    window.addEventListener('error', (evt) => {
      trackEvent('app_error', {
        message: evt.message || 'Unhandled window error',
        source: evt.filename ? evt.filename.split('/').pop() : 'unknown'
      });
    });
    window.addEventListener('unhandledrejection', (evt) => {
      const msg = evt.reason?.message || String(evt.reason || 'Unhandled promise rejection');
      trackEvent('app_error', { message: msg.slice(0, 180) });
    });
  }
}

export function identifyVisitor(userId: string, isAdmin: boolean) {
  if (!userId) return;
  initAnalytics();
  if (POSTHOG_KEY) {
    posthog.identify(userId, {
      role: isAdmin ? 'admin' : 'visitor',
      is_anonymous: !isAdmin
    });
  }
}

export function trackEvent(
  eventName: string,
  properties?: Record<string, any>,
  tabName?: string
) {
  initAnalytics();
  const safeProps = sanitizeAnalyticsProps(properties);

  let posthogDistinctId: string | undefined;
  let posthogSessionId: string | undefined;

  if (POSTHOG_KEY) {
    try {
      posthog.capture(eventName, { ...safeProps, ...(tabName ? { tab_name: tabName } : {}) });
      posthogDistinctId = posthog.get_distinct_id();
      posthogSessionId = posthog.get_session_id?.() || undefined;
    } catch {
      // Ignore PostHog client errors
    }
  }

  const device = getClientDeviceInfo();
  apiFetch('/api/telemetry/event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sessionId: getVisitorSessionId(),
      posthogDistinctId,
      posthogSessionId,
      eventName,
      tabName,
      ...device,
      metadata: safeProps
    })
  }).catch(() => {});
}
