import { BusinessDiscoveryProvider } from './types.js';
import { GoogleMapsFreeProvider } from './googleMapsFree.js';
import { GooglePlacesProvider } from './googlePlaces.js';
import { YelpFusionProvider } from './yelpFusion.js';
import { YellowPagesProvider } from './yellowPages.js';
import { OSMOverpassProvider } from './osmOverpass.js';
import { DemoDiscoveryProvider } from './demoDiscovery.js';
import { db } from '../db.js';

/**
 * PROVIDER SELECTION — Priority Order
 * ─────────────────────────────────────────────────────────────────
 *
 *  [1] DEMO          → DemoDiscoveryProvider  (synthetic mock data)
 *  [2] Google Key    → GooglePlacesProvider   (official paid API key, if configured)
 *  [3] Google Maps   → GoogleMapsFreeProvider (100% FREE — direct Google Maps data)
 *  [4] Yelp key      → YelpFusionProvider     (free 500 calls/day if key provided)
 *  [5] Yellow Pages  → YellowPagesProvider    (free US directory fallback)
 *  [6] OpenStreetMap → OSMOverpassProvider    (zero-key global fallback)
 */
export function getDiscoveryProvider(forcedMode?: 'LIVE' | 'DEMO'): {
  provider: BusinessDiscoveryProvider;
  mode: 'LIVE' | 'DEMO';
  usingGoogleDirect: boolean;
  providerName: string;
} {
  const settings = db.getSettings();

  // [1] Demo mode
  if (forcedMode === 'DEMO' || settings.demoMode) {
    return {
      provider: new DemoDiscoveryProvider(),
      mode: 'DEMO',
      usingGoogleDirect: false,
      providerName: 'Demo (Synthetic Mock)',
    };
  }

  // [2] Paid Google Places API Key (if user explicitly configured one)
  if (settings.googleMapsApiKey && settings.googleMapsApiKey.length > 10) {
    const googleProvider = new GooglePlacesProvider(settings.googleMapsApiKey);
    if (googleProvider.isConfigured()) {
      return {
        provider: googleProvider,
        mode: 'LIVE',
        usingGoogleDirect: true,
        providerName: 'Google Places API (Paid Key)',
      };
    }
  }

  // [3] Google Maps 100% FREE Direct Search (Default — Real ratings, phones, websites, zero key!)
  return {
    provider: new GoogleMapsFreeProvider(),
    mode: 'LIVE',
    usingGoogleDirect: true,
    providerName: 'Google Maps (100% Free — No Key Required)',
  };
}

/** Fallback Providers */
export function getYellowPagesFallbackProvider(): BusinessDiscoveryProvider {
  return new YellowPagesProvider();
}

export function getOSMFallbackProvider(): BusinessDiscoveryProvider {
  return new OSMOverpassProvider();
}

export * from './types.js';
export * from './googleMapsFree.js';
export * from './googlePlaces.js';
export * from './yelpFusion.js';
export * from './yellowPages.js';
export * from './osmOverpass.js';
export * from './demoDiscovery.js';