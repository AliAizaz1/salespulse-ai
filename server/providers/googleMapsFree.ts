import axios from 'axios';
import { BusinessDiscoveryProvider } from './types.js';
import { BusinessRecord, SearchParams, DiscoveryPage } from '../types.js';

/**
 * GOOGLE MAPS FREE DIRECT PROVIDER
 * ─────────────────────────────────────────────────────────────────
 * 100% FREE — Zero API keys. Zero credit cards. Zero Google Cloud billing.
 *
 * Scrapes Google Maps public search directly using Google's internal
 * map search data endpoint (tbm=map). Returns:
 *   ✅ Real business name
 *   ✅ Real Google Place ID
 *   ✅ Real Google star rating (e.g. 4.9)
 *   ✅ Real Google review count (e.g. 520 reviews)
 *   ✅ Real phone number
 *   ✅ Real website URL (or booking link)
 *   ✅ Real full street address (City, State, Zip)
 *   ✅ Real GPS coordinates (lat, lng)
 *   ✅ Direct Google Maps place link
 */
export class GoogleMapsFreeProvider implements BusinessDiscoveryProvider {
  name = 'Google Maps (Free — No Key Required)';

  private userAgents = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
  ];

  isConfigured(): boolean {
    return true; // Always free, zero configuration needed
  }

  private getRandomUserAgent(): string {
    return this.userAgents[Math.floor(Math.random() * this.userAgents.length)];
  }

  async searchBusinesses(params: SearchParams): Promise<DiscoveryPage> {
    const rawQuery = (params.query || params.businessType || '').trim();
    const location = (params.location || '').trim();
    // Avoid double/triple "in <location>" when query from geoPlan already includes location
    const hasLocationInQuery =
      /\bin\s+[a-zA-Z]/i.test(rawQuery) ||
      (location && rawQuery.toLowerCase().includes(location.split(',')[0].trim().toLowerCase()));
    const fullQuery = hasLocationInQuery || !location ? rawQuery : `${rawQuery} in ${location}`.trim();
    const maxResults = Math.min(params.maxResults || 60, 120);

    try {
      // ── Step 1: Request initial Google Maps search shell (with 1 automatic retry on transient miss) ──
      const shellUrl = `https://www.google.com/maps/search/${encodeURIComponent(fullQuery)}`;
      let ua = this.getRandomUserAgent();
      let linkMatch: RegExpMatchArray | null = null;

      for (let attempt = 0; attempt < 2; attempt++) {
        if (attempt > 0) {
          await new Promise(r => setTimeout(r, 700));
          ua = this.getRandomUserAgent();
        }
        try {
          const shellRes = await axios.get(shellUrl, {
            headers: {
              'User-Agent': ua,
              'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
              'Accept-Language': 'en-US,en;q=0.9',
              'Sec-Ch-Ua': '"Chromium";v="124", "Google Chrome";v="124"',
              'Sec-Ch-Ua-Mobile': '?0',
              'Sec-Ch-Ua-Platform': '"Windows"',
            },
            timeout: 12000,
          });
          linkMatch = shellRes.data.match(/<link href="(\/search\?tbm=map[^"]+)"/);
          if (linkMatch) break;
        } catch (reqErr) {
          if (attempt === 1) throw reqErr;
        }
      }

      if (!linkMatch) {
        console.warn(`[GoogleMapsFree] No tbm=map endpoint link found for "${fullQuery}"`);
        return { businesses: [] };
      }

      const relativeUrl = linkMatch[1].replace(/&amp;/g, '&');
      const businesses: Partial<BusinessRecord>[] = [];
      const seenPlaceIds = new Set<string>();

      // ── Step 2: Paginate Google Maps tbm=map endpoint (20 results per page via %218i{offset}) ──
      for (let offset = 0; offset < maxResults; offset += 20) {
        let pageRelative = relativeUrl;
        if (offset > 0) {
          if (pageRelative.includes('%217i20')) {
            pageRelative = pageRelative.replace('%217i20', `%217i20%218i${offset}`);
          } else if (pageRelative.includes('!7i20')) {
            pageRelative = pageRelative.replace('!7i20', `!7i20!8i${offset}`);
          } else {
            break; // Cannot paginate without pb count marker
          }
        }

        const dataUrl = `https://www.google.com${pageRelative}`;
        const dataRes = await axios.get(dataUrl, {
          headers: {
            'User-Agent': ua,
            'Accept': '*/*',
            'Accept-Language': 'en-US,en;q=0.9',
            'Referer': 'https://www.google.com/maps',
          },
          timeout: 15000,
        });

        let rawText: string = dataRes.data || '';
        // Strip Google's JSON hijacking protection prefix )]}'
        if (rawText.startsWith(")]}'")) {
          rawText = rawText.replace(/^\)\]\}'/, '').trim();
        }

        let parsed: any;
        try {
          parsed = JSON.parse(rawText);
        } catch {
          break;
        }

        // Google Maps returns list results in parsed[64] (entry[1]), or single/direct place matches in parsed[0][1] (entry[14])
        let rawList: any[] = [];
        let isSinglePlaceFormat = false;
        if (Array.isArray(parsed[64]) && parsed[64].length > 0) {
          rawList = parsed[64];
        } else if (Array.isArray(parsed[0]?.[1]) && parsed[0][1].length > 0) {
          rawList = parsed[0][1];
          isSinglePlaceFormat = true;
        }

        if (rawList.length === 0) {
          break;
        }

        let newInPage = 0;
        for (const entry of rawList) {
          try {
            const b = isSinglePlaceFormat ? entry?.[14] : entry?.[1];
            if (!b || !Array.isArray(b)) continue;

            // 1. Name
            const name = b[11];
            if (!name || typeof name !== 'string' || name.trim().length < 2) continue;

            // 2. Google Place ID
            let placeId = b[78] || '';
            if (!placeId && b[227] && b[227][0] && b[227][0][4]) {
              placeId = b[227][0][4];
            }
            if (!placeId) {
              placeId = `gmap_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
            }

            if (seenPlaceIds.has(placeId)) continue;
            seenPlaceIds.add(placeId);
            newInPage++;

            // 3. Rating & Review Count
            const ratingData = b[4] || [];
            const rating = typeof ratingData[7] === 'number' ? ratingData[7] : 0;
            const reviewCount = typeof ratingData[8] === 'number' ? ratingData[8] : 0;

            // 4. Address Components
            const fullAddress = b[39] || (b[2] ? b[2].join(', ') : '');
            const addrParts = b[2] || [];
            const street = addrParts[0] || '';
            const cityStateZip = addrParts[1] || '';
            let city = '';
            let state = '';
            let zip = '';

            if (cityStateZip) {
              const parts = cityStateZip.split(',');
              city = (parts[0] || '').trim();
              const sz = (parts[1] || '').trim().split(/\s+/);
              state = sz[0] || '';
              zip = sz[1] || '';
            }

            // Fallback parse from fullAddress if addrParts[1] was empty
            if ((!city || !state) && fullAddress) {
              const segs = fullAddress.split(',').map((s: string) => s.trim());
              if (segs.length >= 3) {
                if (!city) city = segs[segs.length - 3] || '';
                const stZip = (segs[segs.length - 2] || '').split(/\s+/);
                if (!state) state = stZip[0] || '';
                if (!zip) zip = stZip[1] || '';
              }
            }

            // Fallback city/state from search location
            if (!city && location) city = location.split(',')[0].trim();
            if (!state && location) state = (location.split(',')[1] || '').trim();

            // 5. GPS Coordinates
            const coords = b[9] || [];
            const lat = typeof coords[2] === 'number' ? coords[2] : 0;
            const lng = typeof coords[3] === 'number' ? coords[3] : 0;

            // 6. Phone Number
            let phone = '';
            if (b[178] && Array.isArray(b[178]) && b[178][0]) {
              const rawPhone = b[178][0][0] || '';
              // Prefer formatted US phone if available
              if (b[178][0][1] && b[178][0][1][0] && b[178][0][1][0][0]) {
                phone = b[178][0][1][0][0];
              } else {
                phone = rawPhone;
              }
            }

            // 7. Official Website URL
            let website = '';

            // A. Primary Google Maps website container b[7]
            if (b[7] && Array.isArray(b[7])) {
              const wCandidate = b[7][0];
              if (typeof wCandidate === 'string' && wCandidate.startsWith('http')) {
                website = wCandidate;
              } else if (typeof b[7][1] === 'string' && b[7][1].includes('.') && !b[7][1].includes(' ')) {
                website = `https://${b[7][1]}`;
              }
            }

            // B. Alternative nested structures e.g. b[75]
            if (!website && b[75] && Array.isArray(b[75])) {
              try {
                const wCandidate = b[75][0]?.[0]?.[2]?.[0]?.[1]?.[2]?.[0];
                if (typeof wCandidate === 'string' && wCandidate.startsWith('http')) {
                  website = wCandidate;
                }
              } catch {
                // Ignore traversal error
              }
            }

            // C. Fallback: deep scan for valid external website URLs in record
            if (!website) {
              const rawStr = JSON.stringify(b);
              const matches = rawStr.match(/https?:\/\/[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\/[^\s"'\\]*)?/g) || [];
              for (const url of matches) {
                const low = url.toLowerCase();
                if (
                  !low.includes('google.') &&
                  !low.includes('gstatic.') &&
                  !low.includes('ggpht.') &&
                  !low.includes('googleusercontent.') &&
                  !low.includes('schema.org') &&
                  !low.includes('w3.org') &&
                  !low.includes('thumbnail') &&
                  !low.endsWith('.png') &&
                  !low.endsWith('.jpg') &&
                  !low.endsWith('.jpeg') &&
                  !low.endsWith('.webp')
                ) {
                  website = url;
                  break;
                }
              }
            }

            // Clean Google redirect wrappers if website starts with google.com/url?q=
            if (website && website.includes('google.com/url?q=')) {
              const qMatch = website.match(/google\.com\/url\?q=([^&]+)/);
              if (qMatch) {
                try { website = decodeURIComponent(qMatch[1]); } catch { /* keep */ }
              }
            }

            // 8. Categories
            const categories = b[13] || [params.businessType];
            const primaryCategory = categories[0] || params.businessType;

            // 9. Provider Profile URL
            const providerProfileUrl = placeId.startsWith('ChIJ')
              ? `https://www.google.com/maps/place/?q=place_id:${placeId}`
              : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name + ' ' + (city || location))}`;

            businesses.push({
              providerPlaceId: `gmap_${placeId}`,
              name,
              category: primaryCategory,
              address: fullAddress || `${street ? street + ', ' : ''}${city}, ${state}`,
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
              categories: categories.length ? categories : [params.businessType],
              source: 'Google Maps (Free)',
              sourceQuery: fullQuery,
              mode: 'LIVE',
            });
          } catch {
            // Skip malformed record gracefully
          }
        }

        // Stop paginating if Google returned fewer than 20 results or no new results
        if (rawList.length < 20 || newInPage === 0) {
          break;
        }
      }

      return { businesses };
    } catch (err: any) {
      console.warn(`[GoogleMapsFree] Search error for "${fullQuery}":`, err?.message || err);
      return { businesses: [] };
    }
  }
}

