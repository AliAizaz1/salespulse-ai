import axios from 'axios';
import * as cheerio from 'cheerio';

/**
 * FREE BUSINESS ENRICHER SERVICE
 * ─────────────────────────────────────────────────────────────────
 * 100% FREE — Zero API keys. Zero cost. Zero registration.
 *
 * When a business discovery provider is missing a website,
 * this enricher strictly searches for the business's real,
 * official website via DuckDuckGo Lite.
 *
 * NO Bing redirects. NO social media / directory links.
 * Honest data > fake / irrelevant links always.
 */

export interface EnrichedBusinessData {
  phone: string;
  website: string;
  rating: number;
  reviewCount: number;
  enrichedBy: string;
}

// Known directory, social, search engine & tracking sites — NEVER consider as official website
const DISALLOWED_DOMAINS = [
  'bing.com', 'microsoft.com', 'msn.com', 'google.', 'gstatic.', 'googleapis.com',
  'googleusercontent.com', 'yahoo.com', 'duckduckgo.com', 'yandex.', 'baidu.com',
  'facebook.com', 'instagram.com', 'twitter.com', 'x.com', 'linkedin.com',
  'tiktok.com', 'youtube.com', 'pinterest.com', 'reddit.com', 'whatsapp.com',
  'wikipedia.org', 'wikimedia.org',
  'yelp.com', 'yellowpages.com', 'superpages.com', 'whitepages.com', 'bbb.org',
  'zoominfo.com', 'manta.com', 'mapquest.com', 'tripadvisor.com', 'angieslist.com',
  'angi.com', 'thumbtack.com', 'homeadvisor.com', 'houzz.com', 'maps.apple.com',
  'apple.com', 'nextdoor.com', 'foursquare.com', 'chamberofcommerce.com', 'dnb.com',
  'citysearch.com', 'merchantcircle.com', 'cylex.us.com', 'ezlocal.com', 'patch.com',
  'local.com', 'findglocal.com', 'birdeye.com', 'trustpilot.com', 'groupon.com',
  'glassdoor.com', 'indeed.com', 'upwork.com', 'fiverr.com', 'opentable.com',
  'zhihu.com', 'championat.com', 'argos.co.uk', 'bbc.co.uk', 'cnn.com', 'msn.com'
];

export function isOfficialWebsite(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const clean = url.trim().toLowerCase();
  if (!clean.startsWith('http://') && !clean.startsWith('https://')) return false;

  // Reject search redirects and tracking URLs
  if (clean.includes('/ck/a?') || clean.includes('/url?q=') || clean.includes('uddg=') || clean.includes('bing.com')) {
    return false;
  }

  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();

    // Must have a valid domain structure and not be an IP address
    if (!host.includes('.') || /^[\d.]+$/.test(host)) return false;

    // Check against disallowed list
    if (DISALLOWED_DOMAINS.some(d => host.includes(d))) return false;

    // Reject image / asset files
    const path = parsed.pathname.toLowerCase();
    if (/\.(png|jpe?g|gif|webp|svg|pdf|css|js|ico|xml|txt|json)$/.test(path)) return false;

    return true;
  } catch {
    return false;
  }
}

// ── DuckDuckGo Lite Search (Clean, no bot challenges, no tracker links) ──
async function findWebsiteViaDuckDuckGo(
  businessName: string,
  city: string,
  state: string
): Promise<string> {
  const query = `"${businessName}" ${city} ${state} official website`;

  // Attempt A: DuckDuckGo Lite
  try {
    const liteUrl = 'https://lite.duckduckgo.com/lite/';
    const res = await axios.post(liteUrl, `q=${encodeURIComponent(query)}`, {
      timeout: 5000,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });

    const $ = cheerio.load(res.data);
    const candidates: string[] = [];

    $('a.result-link').each((_i, el) => {
      let href = $(el).attr('href') || '';
      if (!href) return;

      // Extract real URL from DuckDuckGo redirect
      if (href.includes('uddg=')) {
        const m = href.match(/uddg=([^&]+)/);
        if (m) {
          try { href = decodeURIComponent(m[1]); } catch {}
        }
      }

      if (isOfficialWebsite(href)) {
        candidates.push(href);
      }
    });

    // Check if candidate domain is relevant to business name
    const bNameTokens = businessName
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .split(/\s+/)
      .filter(t => t.length >= 3 && !['the', 'and', 'inc', 'llc', 'corp', 'co'].includes(t));

    for (const candidate of candidates) {
      try {
        const u = new URL(candidate);
        const host = u.hostname.toLowerCase();
        // Priority: domain contains a token from the business name
        if (bNameTokens.some(tok => host.includes(tok))) {
          return candidate;
        }
      } catch {}
    }

    // Secondary: take the first valid official website from top 3
    if (candidates.length > 0) {
      return candidates[0];
    }
  } catch {
    // Fail silently
  }

  // Attempt B: DuckDuckGo Standard HTML fallback
  try {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const res = await axios.get(url, {
      timeout: 5000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });

    const $ = cheerio.load(res.data);
    const candidates: string[] = [];

    $('.result__url, .result__a').each((_i, el) => {
      let href = $(el).attr('href') || $(el).text().trim();
      if (!href) return;

      if (href.includes('uddg=')) {
        const match = href.match(/uddg=([^&]+)/);
        if (match) {
          try { href = decodeURIComponent(match[1]); } catch {}
        }
      } else if (!href.startsWith('http')) {
        href = `https://${href.replace(/^\/\//, '')}`;
      }

      if (isOfficialWebsite(href)) {
        candidates.push(href);
      }
    });

    if (candidates.length > 0) {
      return candidates[0];
    }
  } catch {
    // Fail silently
  }

  return '';
}

// ── Main Enricher ─────────────────────────────────────────────────────
export async function enrichBusiness(params: {
  businessName: string;
  city: string;
  state: string;
  existingPhone: string;
  existingWebsite: string;
  existingRating: number;
  existingReviewCount: number;
  googleApiKey: string;
}): Promise<EnrichedBusinessData> {
  const {
    businessName,
    city,
    state,
    existingPhone,
    existingWebsite,
    existingRating,
    existingReviewCount,
  } = params;

  // Validate existing website — if it's already a disallowed tracking/directory link, discard it
  let website = isOfficialWebsite(existingWebsite) ? existingWebsite : '';
  let enrichedBy = website ? 'provider' : 'none';

  // Find official website if missing
  if (!website) {
    website = await findWebsiteViaDuckDuckGo(businessName, city, state);
    if (website) {
      enrichedBy = 'duckduckgo';
    }
  }

  return {
    phone: existingPhone,
    website,
    rating: existingRating,
    reviewCount: existingReviewCount,
    enrichedBy,
  };
}
