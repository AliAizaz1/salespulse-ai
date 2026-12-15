import axios from 'axios';
import { BusinessDiscoveryProvider } from './types.js';
import { BusinessRecord, SearchParams, DiscoveryPage } from '../types.js';

/**
 * YELP FUSION API PROVIDER
 * ─────────────────────────────────────────────────────────────────
 * FREE TIER: 500 API calls/day — No credit card. Ever.
 * Only requires a free Yelp Developer account (email + password).
 *
 * How to get your FREE key (2 minutes):
 *  1. Go to: https://www.yelp.com/developers/v3/manage_app
 *  2. Sign in / create free Yelp account
 *  3. Create new app → get your API key instantly
 *  4. Paste it in Settings → Yelp API Key field
 *
 * What Yelp returns per business:
 *  ✅ Real business name
 *  ✅ Real US/CA phone number (formatted)
 *  ✅ Official website URL (when available)
 *  ✅ Real star rating (1.0 – 5.0)
 *  ✅ Real review count
 *  ✅ Full address (street, city, state, zip)
 *  ✅ Business categories
 *  ✅ GPS coordinates
 *  ✅ Business status (open/closed)
 */
export class YelpFusionProvider implements BusinessDiscoveryProvider {
  name = 'Yelp Fusion API (Free — 500 calls/day)';
  private apiKey: string;

  constructor(apiKey?: string) {
    this.apiKey = apiKey || '';
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey && this.apiKey.length > 10);
  }

  async searchBusinesses(params: SearchParams): Promise<DiscoveryPage> {
    const term = params.query || params.businessType;
    const location = params.location;
    const limit = Math.min(params.maxResults || 50, 50); // Yelp max = 50 per request

    try {
      const response = await axios.get('https://api.yelp.com/v3/businesses/search', {
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          Accept: 'application/json',
        },
        params: {
          term,
          location,
          limit,
          sort_by: 'best_match',
        },
        timeout: 12000,
      });

      const rawBusinesses: any[] = response.data?.businesses || [];

      const businesses: Partial<BusinessRecord>[] = rawBusinesses.map((b: any) => {
        const loc = b.location || {};
        const street = [loc.address1, loc.address2, loc.address3]
          .filter(Boolean)
          .join(' ')
          .trim();
        const city = loc.city || '';
        const state = loc.state || '';
        const zip = loc.zip_code || '';
        const country = loc.country || 'US';
        const displayAddress = loc.display_address?.join(', ') || `${city}, ${state}`;

        // Yelp gives its own page URL in b.url; the actual business website is
        // available only via the details endpoint. We'll store the Yelp URL as
        // the profile URL and leave website blank — the enricher/crawler will find
        // the real site, OR the user can click the Yelp link in the UI.
        const yelpUrl = b.url || '';

        // Some businesses DO have their real website indexed by Yelp
        // — it shows up in b.attributes or sometimes aliased as b.website
        const realWebsite = (b as any).website || '';

        const categories: string[] = (b.categories || []).map((c: any) => c.title);
        const primaryCategory = categories[0] || params.businessType;

        return {
          providerPlaceId: `yelp_${b.id}`,
          name: b.name || 'Unknown',
          category: primaryCategory,
          address: displayAddress,
          city,
          state,
          zip,
          country,
          phone: b.display_phone || b.phone || '',
          website: realWebsite,
          providerProfileUrl: yelpUrl,
          rating: b.rating || 0,
          reviewCount: b.review_count || 0,
          businessStatus: b.is_closed ? 'CLOSED_PERMANENTLY' : 'OPERATIONAL',
          latitude: b.coordinates?.latitude || 0,
          longitude: b.coordinates?.longitude || 0,
          categories: categories.length ? categories : [params.businessType],
          source: 'Yelp Fusion API (Free)',
          sourceQuery: `${term} in ${location}`,
          mode: 'LIVE',
        };
      });

      return { businesses };
    } catch (err: any) {
      const status = err?.response?.status;
      const message = err?.response?.data?.error?.description || err?.message || String(err);
      console.warn(`Yelp search failed [${status || 'ERR'}]: ${message}`);

      if (status === 401) {
        console.error('❌ Yelp API key is invalid or expired. Get a free key at: https://www.yelp.com/developers/v3/manage_app');
      } else if (status === 429) {
        console.warn('⚠ Yelp free tier rate limit reached (500 calls/day). Resets at midnight PST.');
      }

      return { businesses: [] };
    }
  }
}
