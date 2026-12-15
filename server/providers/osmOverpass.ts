import axios from 'axios';
import { BusinessDiscoveryProvider } from './types.js';
import { BusinessRecord, SearchParams, DiscoveryPage } from '../types.js';

// ============================================================
// COMPREHENSIVE OSM TAG MAP
// Maps any business type keyword → correct OSM Overpass tags
// This is the core fix for irrelevant data being returned.
// ============================================================
const OSM_TAG_MAP: Array<{ keywords: string[]; tags: string[] }> = [
  {
    keywords: ['dental', 'dentist', 'orthodont', 'endodont', 'periodont'],
    tags: [
      'node["amenity"="dentist"]',
      'way["amenity"="dentist"]',
      'node["healthcare"="dentist"]',
      'node["healthcare"="orthodontist"]',
    ],
  },
  {
    keywords: ['doctor', 'physician', 'clinic', 'medical center', 'health center', 'urgent care', 'family medicine', 'gp'],
    tags: [
      'node["amenity"="doctors"]',
      'way["amenity"="doctors"]',
      'node["amenity"="clinic"]',
      'way["amenity"="clinic"]',
      'node["healthcare"="doctor"]',
    ],
  },
  {
    keywords: ['hospital', 'emergency room', 'er '],
    tags: [
      'node["amenity"="hospital"]',
      'way["amenity"="hospital"]',
    ],
  },
  {
    keywords: ['pharmacy', 'drug store', 'chemist'],
    tags: [
      'node["amenity"="pharmacy"]',
      'way["amenity"="pharmacy"]',
    ],
  },
  {
    keywords: ['optom', 'optic', 'eye care', 'eye doctor', 'vision'],
    tags: [
      'node["healthcare"="optometrist"]',
      'node["shop"="optician"]',
      'way["shop"="optician"]',
    ],
  },
  {
    keywords: ['chiro', 'chiropract'],
    tags: [
      'node["healthcare"="chiropractor"]',
      'node["amenity"="chiropractor"]',
    ],
  },
  {
    keywords: ['physio', 'physical therapy', 'rehab', 'rehabilitation'],
    tags: [
      'node["healthcare"="physiotherapist"]',
      'node["amenity"="physiotherapist"]',
    ],
  },
  {
    keywords: ['psycholog', 'psychiatr', 'mental health', 'therapist', 'counseling', 'counselor'],
    tags: [
      'node["healthcare"="psychologist"]',
      'node["healthcare"="psychiatrist"]',
      'node["amenity"="social_facility"]["social_facility"="counselling"]',
    ],
  },
  {
    keywords: ['veterinar', 'vet ', 'animal clinic', 'pet clinic', 'animal hospital'],
    tags: [
      'node["amenity"="veterinary"]',
      'way["amenity"="veterinary"]',
    ],
  },
  {
    keywords: ['med spa', 'medical spa', 'medspa', 'aesthetic clinic', 'aesthetics', 'botox', 'filler', 'laser clinic', 'skin clinic'],
    tags: [
      'node["shop"="beauty"]["beauty"="medical_spa"]',
      'node["amenity"="beauty_salon"]',
      'node["shop"="beauty"]',
      'node["healthcare"="alternative"]',
    ],
  },
  {
    keywords: ['salon', 'hair salon', 'hair stylist', 'barber', 'barbershop', 'nail salon', 'nail art'],
    tags: [
      'node["shop"="hairdresser"]',
      'way["shop"="hairdresser"]',
      'node["shop"="barber"]',
      'node["shop"="beauty"]',
      'node["shop"="nail_salon"]',
    ],
  },
  {
    keywords: ['spa', 'day spa', 'massage', 'wellness center'],
    tags: [
      'node["leisure"="spa"]',
      'way["leisure"="spa"]',
      'node["shop"="massage"]',
      'node["amenity"="massage"]',
    ],
  },
  {
    keywords: ['gym', 'fitness', 'crossfit', 'personal training', 'boxing gym', 'martial arts', 'yoga studio', 'pilates'],
    tags: [
      'node["leisure"="fitness_centre"]',
      'way["leisure"="fitness_centre"]',
      'node["leisure"="sports_centre"]',
      'way["leisure"="sports_centre"]',
    ],
  },
  {
    keywords: ['restaurant', 'diner', 'bistro', 'eatery', 'dining'],
    tags: [
      'node["amenity"="restaurant"]',
      'way["amenity"="restaurant"]',
    ],
  },
  {
    keywords: ['cafe', 'coffee shop', 'coffee house', 'coffeehouse'],
    tags: [
      'node["amenity"="cafe"]',
      'way["amenity"="cafe"]',
    ],
  },
  {
    keywords: ['fast food', 'burger', 'pizza', 'taco', 'sandwich'],
    tags: [
      'node["amenity"="fast_food"]',
      'way["amenity"="fast_food"]',
    ],
  },
  {
    keywords: ['bakery', 'pastry', 'bread'],
    tags: [
      'node["shop"="bakery"]',
      'way["shop"="bakery"]',
    ],
  },
  {
    keywords: ['roofing', 'roofer', 'roof repair', 'roof contractor'],
    tags: [
      'node["craft"="roofer"]',
      'node["building_supply"="roofing"]',
      'node["office"="company"]["name"~"roof",i]',
    ],
  },
  {
    keywords: ['hvac', 'air conditioning', 'heating', 'cooling', 'ac repair', 'furnace'],
    tags: [
      'node["craft"="hvac"]',
      'node["craft"="heating"]',
      'node["craft"="air_conditioning"]',
    ],
  },
  {
    keywords: ['plumb', 'pipe', 'drain', 'sewer'],
    tags: [
      'node["craft"="plumber"]',
      'way["craft"="plumber"]',
    ],
  },
  {
    keywords: ['electric', 'electrician', 'wiring'],
    tags: [
      'node["craft"="electrician"]',
      'way["craft"="electrician"]',
    ],
  },
  {
    keywords: ['landscap', 'lawn care', 'lawn mowing', 'gardening', 'yard'],
    tags: [
      'node["craft"="gardener"]',
      'way["craft"="gardener"]',
      'node["shop"="garden_centre"]',
    ],
  },
  {
    keywords: ['pest control', 'exterminator', 'termite'],
    tags: [
      'node["craft"="pest_control"]',
    ],
  },
  {
    keywords: ['cleaning service', 'house cleaning', 'maid service', 'janitorial', 'commercial cleaning'],
    tags: [
      'node["craft"="cleaning"]',
      'way["craft"="cleaning"]',
    ],
  },
  {
    keywords: ['contractor', 'general contractor', 'construction', 'remodeling', 'renovation', 'builder'],
    tags: [
      'node["craft"="builder"]',
      'way["craft"="builder"]',
      'node["craft"="carpenter"]',
    ],
  },
  {
    keywords: ['auto repair', 'car mechanic', 'mechanic', 'auto service', 'car repair'],
    tags: [
      'node["shop"="car_repair"]',
      'way["shop"="car_repair"]',
      'node["amenity"="car_repair"]',
    ],
  },
  {
    keywords: ['car wash', 'auto detailing', 'detailing'],
    tags: [
      'node["amenity"="car_wash"]',
      'way["amenity"="car_wash"]',
      'node["shop"="car_wash"]',
    ],
  },
  {
    keywords: ['tire', 'tyre', 'wheel'],
    tags: [
      'node["shop"="tyres"]',
      'way["shop"="tyres"]',
    ],
  },
  {
    keywords: ['auto dealer', 'car dealer', 'used car', 'car lot', 'car sales'],
    tags: [
      'node["shop"="car"]',
      'way["shop"="car"]',
    ],
  },
  {
    keywords: ['law firm', 'attorney', 'lawyer', 'legal', 'law office'],
    tags: [
      'node["office"="lawyer"]',
      'way["office"="lawyer"]',
    ],
  },
  {
    keywords: ['accountant', 'accounting', 'bookkeeping', 'cpa', 'tax preparation', 'tax preparer'],
    tags: [
      'node["office"="accountant"]',
      'way["office"="accountant"]',
      'node["office"="tax_advisor"]',
    ],
  },
  {
    keywords: ['insurance', 'insurance agent', 'insurance broker'],
    tags: [
      'node["office"="insurance"]',
      'way["office"="insurance"]',
    ],
  },
  {
    keywords: ['real estate', 'realty', 'realtor', 'real estate agent'],
    tags: [
      'node["office"="estate_agent"]',
      'way["office"="estate_agent"]',
    ],
  },
  {
    keywords: ['financial advisor', 'financial planner', 'wealth management', 'investment'],
    tags: [
      'node["office"="financial"]',
      'way["office"="financial"]',
    ],
  },
  {
    keywords: ['bank', 'credit union', 'banking'],
    tags: [
      'node["amenity"="bank"]',
      'way["amenity"="bank"]',
    ],
  },
  {
    keywords: ['hotel', 'motel', 'inn', 'lodge', 'hostel'],
    tags: [
      'node["tourism"="hotel"]',
      'way["tourism"="hotel"]',
      'node["tourism"="motel"]',
      'node["tourism"="hostel"]',
    ],
  },
  {
    keywords: ['school', 'elementary school', 'middle school', 'high school', 'academy'],
    tags: [
      'node["amenity"="school"]',
      'way["amenity"="school"]',
    ],
  },
  {
    keywords: ['daycare', 'childcare', 'nursery', 'preschool', 'kindergarten'],
    tags: [
      'node["amenity"="childcare"]',
      'way["amenity"="childcare"]',
      'node["amenity"="nursery"]',
    ],
  },
  {
    keywords: ['tutoring', 'learning center', 'test prep', 'tutor'],
    tags: [
      'node["amenity"="tutoring"]',
      'node["office"="educational_institution"]',
    ],
  },
  {
    keywords: ['grocery', 'supermarket', 'food store'],
    tags: [
      'node["shop"="supermarket"]',
      'way["shop"="supermarket"]',
      'node["shop"="grocery"]',
      'way["shop"="grocery"]',
    ],
  },
  {
    keywords: ['clothing', 'apparel', 'fashion', 'boutique', 'clothes store'],
    tags: [
      'node["shop"="clothes"]',
      'way["shop"="clothes"]',
      'node["shop"="boutique"]',
    ],
  },
  {
    keywords: ['jewelry', 'jeweler', 'jewellery'],
    tags: [
      'node["shop"="jewelry"]',
      'way["shop"="jewelry"]',
    ],
  },
  {
    keywords: ['florist', 'flower shop', 'flowers'],
    tags: [
      'node["shop"="florist"]',
      'way["shop"="florist"]',
    ],
  },
  {
    keywords: ['photography', 'photographer', 'photo studio'],
    tags: [
      'node["shop"="photo"]',
      'node["craft"="photographer"]',
    ],
  },
  {
    keywords: ['printing', 'print shop', 'print center'],
    tags: [
      'node["shop"="copyshop"]',
      'way["shop"="copyshop"]',
    ],
  },
  {
    keywords: ['storage', 'self storage', 'mini storage', 'storage unit'],
    tags: [
      'node["amenity"="storage_rental"]',
      'way["amenity"="storage_rental"]',
    ],
  },
  {
    keywords: ['funeral', 'funeral home', 'mortuary'],
    tags: [
      'node["amenity"="funeral_hall"]',
      'way["amenity"="funeral_hall"]',
    ],
  },
  {
    keywords: ['church', 'mosque', 'temple', 'synagogue', 'place of worship'],
    tags: [
      'node["amenity"="place_of_worship"]',
      'way["amenity"="place_of_worship"]',
    ],
  },
];

// ============================================================
// SMART TAG RESOLVER
// Takes any business type string → correct OSM tags
// Falls back to a name-search if nothing matches
// ============================================================
function resolveOSMTags(businessType: string, queryText: string): string[] {
  const combined = `${businessType} ${queryText}`.toLowerCase();

  for (const entry of OSM_TAG_MAP) {
    for (const kw of entry.keywords) {
      if (combined.includes(kw)) {
        return entry.tags;
      }
    }
  }

  // Fallback: name-based search for unknown business types
  const safeName = businessType.replace(/[^a-zA-Z0-9 ]/g, '').trim();
  return [
    `node["name"~"${safeName}",i]`,
    `way["name"~"${safeName}",i]`,
    `node["amenity"]["name"~"${safeName}",i]`,
    `node["shop"]["name"~"${safeName}",i]`,
    `node["office"]["name"~"${safeName}",i]`,
  ];
}

export class OSMOverpassProvider implements BusinessDiscoveryProvider {
  name = 'OpenStreetMap & Overpass API (Live Public Provider)';

  isConfigured(): boolean {
    return true;
  }

  async searchBusinesses(params: SearchParams): Promise<DiscoveryPage> {
    const searchLocation = params.location;
    const businessType = params.businessType;
    const queryText = params.query || businessType;

    try {
      // ── Step 1: Geocode location → bounding box via Nominatim ──
      const geoUrl = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchLocation)}&limit=1&addressdetails=1`;
      const geoRes = await axios.get(geoUrl, {
        headers: { 'User-Agent': 'AIBusinessProspectingPlatform/2.0 (contact: admin@prospecting.app)' },
        timeout: 8000,
      });

      let boundingBox: [number, number, number, number] | null = null;
      let city = searchLocation.split(',')[0].trim();
      let state = (searchLocation.split(',')[1] || '').trim();

      if (geoRes.data && geoRes.data.length > 0) {
        const place = geoRes.data[0];
        const bb = place.boundingbox; // ["south","north","west","east"]
        if (bb && bb.length === 4) {
          const south = parseFloat(bb[0]);
          const north = parseFloat(bb[1]);
          const west = parseFloat(bb[2]);
          const east = parseFloat(bb[3]);

          // If bounding box is too large (state-level), shrink to ~15km around the centroid
          const latSpan = north - south;
          const lngSpan = east - west;
          if (latSpan > 1.5 || lngSpan > 1.5) {
            const cLat = (south + north) / 2;
            const cLng = (west + east) / 2;
            const delta = 0.18; // ~20km radius
            boundingBox = [cLat - delta, cLng - delta, cLat + delta, cLng + delta];
          } else {
            boundingBox = [south, west, north, east];
          }
        }
        const addr = place.address || {};
        city = addr.city || addr.town || addr.village || addr.suburb || place.display_name.split(',')[0].trim();
        state = addr.state || state;
      }

      if (!boundingBox) {
        // No geocode result — cannot do a meaningful search
        return { businesses: [] };
      }

      // ── Step 2: Build smart, type-accurate Overpass query ──
      const tagQueries = resolveOSMTags(businessType, queryText);
      const bboxStr = `${boundingBox[0]},${boundingBox[1]},${boundingBox[2]},${boundingBox[3]}`;

      const overpassQuery = `
        [out:json][timeout:25];
        (
          ${tagQueries.map(t => `${t}(${bboxStr});`).join('\n          ')}
        );
        out body 50;
      `;

      // Multiple Overpass mirror servers — rotate on failure/rate-limit (429/504)
      const OVERPASS_MIRRORS = [
        'https://overpass-api.de/api/interpreter',
        'https://overpass.kumi.systems/api/interpreter',
        'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
        'https://overpass.openstreetmap.ru/api/interpreter',
      ];

      let overpassRes: any = null;
      let lastOverpassError: string = '';

      for (let attempt = 0; attempt < OVERPASS_MIRRORS.length; attempt++) {
        const mirrorUrl = OVERPASS_MIRRORS[attempt];
        try {
          overpassRes = await axios.post(
            mirrorUrl,
            `data=${encodeURIComponent(overpassQuery)}`,
            {
              headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                'User-Agent': 'AIBusinessProspectingPlatform/2.0',
              },
              timeout: 25000,
            }
          );
          break; // Success — stop trying mirrors
        } catch (mirrorErr: any) {
          lastOverpassError = mirrorErr?.message || String(mirrorErr);
          const status = mirrorErr?.response?.status;
          // 429 = rate limited, 504 = gateway timeout, ETIMEDOUT = timeout
          const shouldRetry = status === 429 || status === 504 || status === 502 ||
            mirrorErr?.code === 'ETIMEDOUT' || mirrorErr?.code === 'ECONNRESET' ||
            mirrorErr?.message?.includes('timeout');
          if (!shouldRetry) break; // Non-retriable error (e.g. 400 bad query)
          // Brief delay before trying next mirror
          await new Promise(r => setTimeout(r, 500 * (attempt + 1)));
        }
      }

      if (!overpassRes) {
        console.warn(`All Overpass mirrors failed: ${lastOverpassError}. Falling back to Nominatim only.`);
      }

      const elements: any[] = overpassRes?.data?.elements || [];

      const businesses: Partial<BusinessRecord>[] = elements
        .filter((el) => el.tags && (el.tags.name || el.tags['brand'] || el.tags['operator']))
        .map((el) => {
          const tags = el.tags || {};
          const name = tags.name || tags['brand'] || tags['operator'] || 'Business';
          const phone = tags.phone || tags['contact:phone'] || tags['phone:mobile'] || '';
          const website = tags.website || tags['contact:website'] || tags['url'] || '';
          const houseNo = tags['addr:housenumber'] || '';
          const street = tags['addr:street'] ? `${houseNo} ${tags['addr:street']}`.trim() : '';
          const bCity = tags['addr:city'] || tags['addr:town'] || city;
          const bState = tags['addr:state'] || state;
          const postCode = tags['addr:postcode'] || '';

          return {
            providerPlaceId: `osm_${el.id}`,
            name,
            category: businessType,
            address: street || `${bCity}, ${bState}`,
            city: bCity,
            state: bState,
            zip: postCode,
            country: tags['addr:country'] || 'US',
            phone,
            website,
            providerProfileUrl: `https://www.openstreetmap.org/node/${el.id}`,
            // OSM has no ratings — mark as 0 so UI shows "N/A" rather than fake data
            rating: 0,
            reviewCount: 0,
            businessStatus: tags['opening_hours'] ? 'OPERATIONAL' : 'UNKNOWN',
            latitude: el.lat || 0,
            longitude: el.lon || 0,
            categories: [businessType],
            source: 'OpenStreetMap (Live)',
            sourceQuery: `${queryText} in ${searchLocation}`,
            mode: 'LIVE',
          };
        });

      // ── Step 3: Supplement with Nominatim if Overpass returned few results ──
      if (businesses.length < 8) {
        const nomQuery = `${businessType} in ${searchLocation}`;
        const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&q=${encodeURIComponent(nomQuery)}&limit=30`;
        const nomRes = await axios.get(nomUrl, {
          headers: { 'User-Agent': 'AIBusinessProspectingPlatform/2.0' },
          timeout: 10000,
        });

        if (nomRes.data && Array.isArray(nomRes.data)) {
          // Filter: only include results that seem like actual places (not roads/areas)
          const validTypes = ['amenity', 'shop', 'office', 'craft', 'healthcare', 'building', 'leisure', 'tourism'];
          const validResults = nomRes.data.filter((item: any) =>
            item.class && validTypes.includes(item.class) &&
            item.type !== 'road' &&
            item.type !== 'administrative' &&
            item.type !== 'boundary' &&
            item.type !== 'suburb' &&
            item.type !== 'city' &&
            item.type !== 'state' &&
            item.name && item.name.length > 1
          );

          for (const item of validResults) {
            const addr = item.address || {};
            const itemCity = addr.city || addr.town || addr.village || city;
            const itemState = addr.state || state;
            const itemName = item.name || item.display_name.split(',')[0];

            // Skip if already in businesses (by name + city)
            const isDup = businesses.some(
              (b) =>
                b.name?.toLowerCase().trim() === itemName.toLowerCase().trim() &&
                b.city?.toLowerCase().trim() === itemCity.toLowerCase().trim()
            );
            if (isDup) continue;

            businesses.push({
              providerPlaceId: `nom_${item.place_id}`,
              name: itemName,
              category: businessType,
              address: [addr.road ? `${addr.house_number || ''} ${addr.road}`.trim() : '', itemCity, itemState].filter(Boolean).join(', '),
              city: itemCity,
              state: itemState,
              zip: addr.postcode || '',
              country: (addr.country_code || 'US').toUpperCase(),
              phone: '',
              website: '',
              providerProfileUrl: `https://www.openstreetmap.org/?mlat=${item.lat}&mlon=${item.lon}`,
              rating: 0,
              reviewCount: 0,
              businessStatus: 'OPERATIONAL',
              latitude: parseFloat(item.lat),
              longitude: parseFloat(item.lon),
              categories: [businessType],
              source: 'Nominatim (Live Geocoder Supplement)',
              sourceQuery: `${queryText} in ${searchLocation}`,
              mode: 'LIVE',
            });
          }
        }
      }

      return { businesses };
    } catch (err: any) {
      console.warn('OSM/Overpass search error:', err?.message || err);
      return { businesses: [] };
    }
  }
}