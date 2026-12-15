import { BusinessDiscoveryProvider } from './types.js';
import { BusinessRecord, SearchParams, DiscoveryPage } from '../types.js';

export class DemoDiscoveryProvider implements BusinessDiscoveryProvider {
  name = 'Demo Discovery Provider (Synthetic Mock Data)';

  isConfigured(): boolean {
    return true;
  }

  async searchBusinesses(params: SearchParams): Promise<DiscoveryPage> {
    const loc = params.location || 'Texas';
    const city = loc.split(',')[0].trim();
    const state = (loc.split(',')[1] || 'TX').trim();
    const bType = params.businessType || 'Dental Clinic';

    // Generate labeled synthetic records strictly with mode = "DEMO"
    const mockPrefixes = ['Premier', 'Apex', 'Summit', 'Lone Star', 'Heritage', 'Trinity', 'Cornerstone', 'Elite', 'Radiant', 'Pinnacle'];
    const mockSuffixes = ['Care', 'Center', 'Group', 'Associates', 'Clinic', 'Studio', 'Partners', 'Institute', 'Specialists'];

    const count = Math.min(params.maxResults || 20, 25);
    const businesses: Partial<BusinessRecord>[] = [];

    for (let i = 0; i < count; i++) {
      const p = mockPrefixes[i % mockPrefixes.length];
      const s = mockSuffixes[(i + 3) % mockSuffixes.length];
      const name = `${p} ${bType.split(' ')[0]} ${s}`;
      const phoneDigits = `512${Math.floor(1000000 + Math.random() * 9000000)}`;
      const phone = `(${phoneDigits.substring(0,3)}) ${phoneDigits.substring(3,6)}-${phoneDigits.substring(6)}`;
      const hasWeb = i % 4 !== 0;
      const webDomain = name.toLowerCase().replace(/[^a-z0-9]/g, '');
      const website = hasWeb ? `https://www.${webDomain}.com` : '';
      const rating = Math.round((3.8 + (i % 12) * 0.1) * 10) / 10;
      const reviewCount = 20 + i * 45;

      // Base coordinates centered near Dallas/Austin/Houston
      const baseLat = 30.2672 + (i % 5) * 0.04;
      const baseLng = -97.7431 + (i % 7) * 0.05;

      businesses.push({
        providerPlaceId: `demo_place_${Date.now()}_${i}_${Math.random().toString(36).substring(2,6)}`,
        name,
        category: bType,
        address: `${100 + i * 12} Main St, ${city}, ${state}`,
        city,
        state,
        zip: `7500${i % 9}`,
        country: 'US',
        phone,
        website,
        providerProfileUrl: `https://maps.google.com/?q=${encodeURIComponent(name)}`,
        rating: Math.min(5.0, rating),
        reviewCount,
        businessStatus: 'OPERATIONAL',
        latitude: baseLat,
        longitude: baseLng,
        categories: [bType, 'Local Business'],
        source: 'Demo Synthetic Data',
        sourceQuery: `${bType} in ${loc}`,
        mode: 'DEMO'
      });
    }

    return { businesses };
  }
}
