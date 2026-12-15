import { QueryPlan, GeographicUnit } from '../types.js';

// Top geographic sub-units for US States
const STATE_CITIES_MAP: Record<string, string[]> = {
  Texas: [
    'Dallas', 'Houston', 'Austin', 'San Antonio', 'Fort Worth', 'Arlington',
    'Plano', 'Irving', 'Frisco', 'McKinney', 'El Paso', 'Corpus Christi',
    'Lubbock', 'Garland', 'Amarillo', 'Grand Prairie', 'Brownsville', 'Pasadena',
    'Mesquite', 'Killeen', 'McAllen', 'Denton', 'Waco', 'Carrollton', 'Round Rock',
    'Richardson', 'Lewisville', 'Allen', 'Sugar Land', 'The Woodlands', 'Katy'
  ],
  California: [
    'Los Angeles', 'San Francisco', 'San Diego', 'San Jose', 'Fresno', 'Sacramento',
    'Long Beach', 'Oakland', 'Bakersfield', 'Anaheim', 'Santa Ana', 'Riverside',
    'Irvine', 'Stockton', 'Chula Vista', 'Fremont', 'San Bernardino', 'Modesto',
    'Santa Monica', 'Pasadena', 'Burbank', 'Glendale', 'Palo Alto', 'Sunnyvale'
  ],
  Florida: [
    'Miami', 'Orlando', 'Tampa', 'Jacksonville', 'St. Petersburg', 'Hialeah',
    'Port St. Lucie', 'Cape Coral', 'Tallahassee', 'Fort Lauderdale', 'Pembroke Pines',
    'Hollywood', 'Gainesville', 'Miramar', 'Coral Springs', 'Clearwater', 'Palm Bay',
    'Boca Raton', 'West Palm Beach', 'Sarasota', 'Naples'
  ],
  'New York': [
    'New York City', 'Manhattan', 'Brooklyn', 'Queens', 'Bronx', 'Staten Island',
    'Buffalo', 'Rochester', 'Yonkers', 'Syracuse', 'Albany', 'White Plains'
  ],
  Illinois: [
    'Chicago', 'Aurora', 'Joliet', 'Naperville', 'Rockford', 'Springfield',
    'Elgin', 'Peoria', 'Evanston', 'Schaumburg', 'Oak Park'
  ],
  Georgia: [
    'Atlanta', 'Augusta', 'Columbus', 'Macon', 'Savannah', 'Athens', 'Sandy Springs', 'Roswell', 'Marietta'
  ],
  'North Carolina': [
    'Charlotte', 'Raleigh', 'Greensboro', 'Durham', 'Winston-Salem', 'Fayetteville', 'Cary'
  ],
  Ohio: [
    'Columbus', 'Cleveland', 'Cincinnati', 'Toledo', 'Akron', 'Dayton', 'Parma', 'Canton'
  ]
};

// Metro suburbs for major cities when user searches a single city with high target (200/500/1000)
const METRO_SUBURBS_MAP: Record<string, string[]> = {
  dallas: ['Plano', 'Irving', 'Frisco', 'Arlington', 'Garland', 'Richardson', 'Mesquite', 'Carrollton', 'McKinney', 'Fort Worth', 'Addison', 'Allen', 'Lewisville', 'Grand Prairie'],
  houston: ['Katy', 'Sugar Land', 'The Woodlands', 'Pasadena', 'Pearland', 'Cypress', 'Spring', 'League City', 'Baytown', 'Missouri City'],
  austin: ['Round Rock', 'Cedar Park', 'Pflugerville', 'Georgetown', 'San Marcos', 'Lakeway', 'Leander'],
  'san antonio': ['New Braunfels', 'Schertz', 'Cibolo', 'Boerne', 'Converse', 'Universal City'],
  'los angeles': ['Beverly Hills', 'Santa Monica', 'Pasadena', 'Burbank', 'Glendale', 'Culver City', 'Torrance', 'Long Beach', 'Inglewood', 'West Hollywood', 'Van Nuys'],
  'san jose': ['Sunnyvale', 'Santa Clara', 'Mountain View', 'Palo Alto', 'Milpitas', 'Cupertino', 'Campbell', 'Los Gatos', 'Fremont', 'Redwood City'],
  'san francisco': ['Oakland', 'Berkeley', 'Daly City', 'San Mateo', 'South San Francisco', 'San Rafael', 'Walnut Creek'],
  'san diego': ['Chula Vista', 'Oceanside', 'Escondido', 'Carlsbad', 'El Cajon', 'La Jolla', 'Encinitas'],
  miami: ['Miami Beach', 'Coral Gables', 'Hialeah', 'Doral', 'Aventura', 'Kendall', 'Fort Lauderdale', 'Hollywood', 'Pembroke Pines', 'Boca Raton'],
  chicago: ['Evanston', 'Oak Park', 'Naperville', 'Schaumburg', 'Skokie', 'Cicero', 'Arlington Heights', 'Aurora', 'Joliet'],
  'new york': ['Manhattan', 'Brooklyn', 'Queens', 'Bronx', 'Staten Island', 'Jersey City', 'Hoboken', 'White Plains', 'Yonkers'],
  atlanta: ['Sandy Springs', 'Roswell', 'Marietta', 'Alpharetta', 'Decatur', 'Smyrna', 'Duluth', 'Kennesaw'],
  phoenix: ['Scottsdale', 'Tempe', 'Mesa', 'Chandler', 'Gilbert', 'Glendale', 'Peoria'],
  seattle: ['Bellevue', 'Redmond', 'Kirkland', 'Renton', 'Tacoma', 'Everett', 'Kent'],
  denver: ['Aurora', 'Lakewood', 'Littleton', 'Arvada', 'Westminster', 'Boulder', 'Centennial'],
  london: ['Central London', 'Westminster', 'Camden', 'Kensington', 'Greenwich', 'Hackney', 'Islington', 'Croydon', 'Stratford', 'Wimbledon'],
  dubai: ['Downtown Dubai', 'Dubai Marina', 'Deira', 'Bur Dubai', 'Jumeirah', 'Business Bay', 'Al Barsha', 'JLT'],
  lahore: ['Gulberg', 'DHA', 'Model Town', 'Johar Town', 'Bahria Town', 'Wapda Town', 'Garden Town', 'Cantt'],
  karachi: ['Clifton', 'DHA', 'Gulshan-e-Iqbal', 'PECHS', 'Nazimabad', 'Saddar', 'Bahadurabad', 'Korangi']
};

// Category variation map
const CATEGORY_VARIATIONS: Record<string, string[]> = {
  'dental clinic': ['dental clinic', 'dentist', 'dental office', 'family dentistry', 'cosmetic dentist', 'orthodontist'],
  'dentist': ['dentist', 'dental clinic', 'dental office', 'family dentistry', 'cosmetic dentist', 'pediatric dentist'],
  'roofing': ['roofing company', 'roofing contractor', 'roof repair', 'residential roofing', 'commercial roofing'],
  'med spa': ['med spa', 'medical spa', 'aesthetic clinic', 'botox clinic', 'skin care clinic', 'laser clinic'],
  'chiropractor': ['chiropractor', 'chiropractic clinic', 'spinal care', 'back pain clinic'],
  'hvac': ['hvac contractor', 'air conditioning repair', 'heating repair', 'hvac service', 'ac repair'],
  'plumber': ['plumber', 'plumbing contractor', 'emergency plumbing', 'drain cleaning', 'plumbing service'],
  'law firm': ['law firm', 'attorney', 'lawyer', 'legal services', 'personal injury lawyer'],
  'gym': ['gym', 'fitness center', 'personal training studio', 'crossfit gym', 'health club'],
  'salon': ['hair salon', 'beauty salon', 'hair stylist', 'nail salon', 'barber shop'],
  'restaurant': ['restaurant', 'dining', 'bistro', 'cafe', 'eatery', 'steakhouse'],
  'auto repair': ['auto repair shop', 'car mechanic', 'auto service center', 'brake repair', 'car repair'],
  'real estate': ['real estate agency', 'real estate agent', 'realtor', 'property management', 'real estate broker'],
  'marketing': ['digital marketing agency', 'marketing agency', 'seo agency', 'advertising agency', 'social media agency'],
  'cleaning': ['cleaning service', 'house cleaning', 'commercial cleaning', 'janitorial service', 'maid service'],
  'landscaping': ['landscaping company', 'lawn care service', 'landscape design', 'tree service'],
  'electrician': ['electrician', 'electrical contractor', 'electrical repair', 'commercial electrician'],
  'solar': ['solar company', 'solar panel installation', 'solar energy contractor'],
  'insurance': ['insurance agency', 'insurance broker', 'auto insurance', 'commercial insurance'],
  'accounting': ['accounting firm', 'cpa', 'bookkeeping service', 'tax preparation'],
  'veterinary': ['veterinarian', 'animal hospital', 'vet clinic', 'pet clinic']
};

export function buildQueryPlan(location: string, businessType: string, targetCount: number): QueryPlan {
  const normLocation = location.trim();
  let stateKey = '';

  // Find state if location matches a known state
  for (const s of Object.keys(STATE_CITIES_MAP)) {
    if (normLocation.toLowerCase().includes(s.toLowerCase())) {
      stateKey = s;
      break;
    }
  }

  const parts = normLocation.split(',');
  const mainCity = parts[0].trim();
  const stateSuffix = parts[1] ? parts[1].trim() : stateKey;

  // Determine target cities/areas list
  let cities: string[] = [];
  if (stateKey && STATE_CITIES_MAP[stateKey] && normLocation.toLowerCase() === stateKey.toLowerCase()) {
    // Whole state search (e.g., "Texas")
    cities = [...STATE_CITIES_MAP[stateKey]];
  } else {
    // Single city search (e.g. "Dallas, TX" or "Miami, FL")
    cities = [mainCity];

    // Add metro suburbs if known
    const metroKey = Object.keys(METRO_SUBURBS_MAP).find(k => mainCity.toLowerCase().includes(k));
    if (metroKey && targetCount > 60) {
      cities.push(...METRO_SUBURBS_MAP[metroKey]);
    }

    // Add directional & district subdivisions so ANY city can scale to 500-1000 leads
    if (targetCount > 60) {
      const modifiers = [
        `${mainCity} North`,
        `${mainCity} South`,
        `${mainCity} East`,
        `${mainCity} West`,
        `${mainCity} Downtown`,
        `${mainCity} Central`,
        `${mainCity} Midtown`,
        `${mainCity} Uptown`,
        `${mainCity} Northeast`,
        `${mainCity} Northwest`,
        `${mainCity} Southeast`,
        `${mainCity} Southwest`,
        `${mainCity} Metro`
      ];
      for (const m of modifiers) {
        if (!cities.includes(m)) cities.push(m);
      }
    }
  }

  // Category query variations
  const bLower = businessType.toLowerCase().trim();
  let categoryVars: string[] = [businessType];

  for (const [key, vars] of Object.entries(CATEGORY_VARIATIONS)) {
    if (bLower.includes(key) || key.includes(bLower)) {
      categoryVars = [...vars];
      if (!categoryVars.some(v => v.toLowerCase() === bLower)) {
        categoryVars.unshift(businessType);
      }
      break;
    }
  }

  // Generate smart variations even for custom/unlisted niches when target is high
  if (categoryVars.length === 1 && targetCount > 100) {
    categoryVars = [
      businessType,
      `${businessType} service`,
      `${businessType} company`,
      `best ${businessType}`
    ];
  }

  // Each Google Maps paginated query yields up to ~60-100 results (~40-60 unique after overlap).
  // Scale number of cities & variations to reliably achieve 100, 200, 500, or 1000 unique businesses.
  const desiredQueries = Math.max(2, Math.ceil(targetCount / 22));
  const maxVarsPerCity =
    targetCount >= 500 ? Math.min(categoryVars.length, 4) :
    targetCount >= 200 ? Math.min(categoryVars.length, 3) :
    Math.min(categoryVars.length, 2);

  const selectedCitiesCount = Math.min(
    cities.length,
    Math.max(1, Math.ceil(desiredQueries / maxVarsPerCity))
  );

  const activeCities = cities.slice(0, selectedCitiesCount);
  const activeVars = categoryVars.slice(0, maxVarsPerCity);

  // Build geographic units with clean, non-duplicated location suffix
  const units: GeographicUnit[] = activeCities.map(city => {
    const locLabel = stateSuffix && !city.toLowerCase().includes(stateSuffix.toLowerCase())
      ? `${city}, ${stateSuffix}`
      : city;

    return {
      city,
      state: stateSuffix || normLocation,
      queryVariations: activeVars.map(v => `${v} in ${locLabel}`.trim())
    };
  });

  const totalPlannedSearches = units.reduce((acc, u) => acc + u.queryVariations.length, 0);

  return {
    location: normLocation,
    state: stateSuffix || normLocation,
    primaryCategory: businessType,
    discoveryUnitsCount: units.length,
    citiesCount: activeCities.length,
    queryVariationsCount: activeVars.length,
    totalPlannedSearches,
    completedSearches: 0,
    units
  };
}
