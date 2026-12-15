import axios from 'axios';
import * as cheerio from 'cheerio';
import { BusinessDiscoveryProvider } from './types.js';
import { BusinessRecord, SearchParams, DiscoveryPage } from '../types.js';

/**
 * YELLOW PAGES FREE PROVIDER
 * ─────────────────────────────────────────────────────────────────
 * Scrapes YellowPages.com public search results — 100% FREE.
 * No API key. No account. No credit card.
 *
 * YellowPages.com is a public business directory that includes:
 *  ✅ Real business names
 *  ✅ Real US phone numbers  
 *  ✅ Real website URLs
 *  ✅ Star ratings + review counts
 *  ✅ Full addresses (street, city, state, zip)
 *  ✅ Business categories
 */
export class YellowPagesProvider implements BusinessDiscoveryProvider {
  name = 'Yellow Pages (Free Public Directory)';

  isConfigured(): boolean {
    return true; // Always free, no key needed
  }

  async searchBusinesses(params: SearchParams): Promise<DiscoveryPage> {
    const query = params.query || params.businessType;
    const location = params.location;

    try {
      const searchTerm = encodeURIComponent(query);
      const geoTerm = encodeURIComponent(location);
      const url = `https://www.yellowpages.com/search?search_terms=${searchTerm}&geo_location_terms=${geoTerm}`;

      const res = await axios.get(url, {
        timeout: 15000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          'Accept-Encoding': 'gzip, deflate, br',
          'Cache-Control': 'no-cache',
          'Referer': 'https://www.yellowpages.com/',
        },
      });

      const $ = cheerio.load(res.data);
      const businesses: Partial<BusinessRecord>[] = [];

      // Parse each business listing card
      $('.result').each((_i, el) => {
        try {
          const card = $(el);

          // Skip ads (sponsored listings at top)
          if (card.hasClass('ad') || card.find('.sponsored').length > 0) return;

          // ── Business Name ──
          const name = card.find('.business-name span').first().text().trim() ||
                       card.find('.business-name').first().text().trim();
          if (!name || name.length < 2) return;

          // ── Phone Number ──
          const phone = card.find('.phones').first().text().trim().replace(/\s+/g, ' ') || '';

          // ── Website URL ──
          let website = '';
          const websiteLink = card.find('a.track-visit-website, a.website-link, a[class*="website"], a[href*="website"]').first();
          if (websiteLink.length) {
            const raw = websiteLink.attr('href') || '';
            // YP proxies website links — extract real URL from redirect
            const rdMatch = raw.match(/(?:redirect|url|link)=([^&]+)/i);
            if (rdMatch) {
              try { website = decodeURIComponent(rdMatch[1]); } catch { website = raw; }
            } else if (raw.startsWith('http')) {
              website = raw;
            }
          }

          // ── Rating ──
          let rating = 0;
          let reviewCount = 0;
          const ratingEl = card.find('.result-rating, .ratings, [class*="rating"]').first();
          if (ratingEl.length) {
            const ratingTitle = ratingEl.attr('title') || ratingEl.find('[title]').attr('title') || '';
            const ratingMatch = ratingTitle.match(/(\d+\.?\d*)/);
            if (ratingMatch) rating = parseFloat(ratingMatch[1]);
            const reviewText = card.find('.count, .rating-count, [class*="review"]').first().text();
            const reviewMatch = reviewText.match(/(\d+)/);
            if (reviewMatch) reviewCount = parseInt(reviewMatch[1], 10);
          }
          // Fallback: count stars visually
          if (!rating) {
            const filledStars = card.find('.rating-stars .filled, .star.filled, [class*="on"]').length;
            if (filledStars > 0) rating = Math.min(5, filledStars);
          }

          // ── Address Fields ──
          const addrEl = card.find('.adr, .address, [class*="address"]').first();
          const street = addrEl.find('.street-address, [class*="street"]').text().trim() ||
                         card.find('.street-address').text().trim();
          const cityState = addrEl.find('.city-state, [class*="locality"]').text().trim() ||
                            card.find('.locality').text().trim();
          const zip = addrEl.find('.postal-code, [class*="zip"]').text().trim() || '';

          // Parse "City, ST" from cityState
          let city = '';
          let state = '';
          if (cityState) {
            const parts = cityState.split(',');
            city = (parts[0] || '').trim();
            state = (parts[1] || '').trim().replace(/\d+/g, '').trim();
          }

          // Fallback city/state from search location
          if (!city) city = location.split(',')[0].trim();
          if (!state) state = (location.split(',')[1] || '').trim();

          const fullAddress = [street, cityState].filter(Boolean).join(', ');

          // ── Category ──
          const catEl = card.find('.categories a, .category a, [class*="category"] a').first();
          const category = catEl.text().trim() || params.businessType;

          // ── Latitude / Longitude (sometimes embedded in data attrs) ──
          const lat = parseFloat(card.attr('data-lat') || card.find('[data-lat]').attr('data-lat') || '0');
          const lng = parseFloat(card.attr('data-lng') || card.find('[data-lng]').attr('data-lng') || '0');

          // ── YP Profile URL ──
          const profileHref = card.find('.business-name').attr('href') || '';
          const providerProfileUrl = profileHref
            ? (profileHref.startsWith('http') ? profileHref : `https://www.yellowpages.com${profileHref}`)
            : '';

          // ── YP Place ID ──
          const ypId = card.attr('data-lid') || card.attr('id') || `yp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

          businesses.push({
            providerPlaceId: `yp_${ypId}`,
            name,
            category,
            address: fullAddress || `${city}, ${state}`,
            city,
            state,
            zip,
            country: 'US',
            phone,
            website,
            providerProfileUrl,
            rating,
            reviewCount,
            businessStatus: 'OPERATIONAL',
            latitude: lat,
            longitude: lng,
            categories: [category, params.businessType].filter((v, i, a) => a.indexOf(v) === i),
            source: 'Yellow Pages (Free)',
            sourceQuery: `${query} in ${location}`,
            mode: 'LIVE',
          });
        } catch (parseErr) {
          // Skip malformed card silently
        }
      });

      return { businesses };
    } catch (err: any) {
      console.warn(`Yellow Pages search failed for "${query}" in "${location}":`, err?.message || err);
      return { businesses: [] };
    }
  }
}
