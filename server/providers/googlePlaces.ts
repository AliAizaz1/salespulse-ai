import axios from 'axios';
import { BusinessDiscoveryProvider } from './types.js';
import { BusinessRecord, SearchParams, DiscoveryPage } from '../types.js';

export class GooglePlacesProvider implements BusinessDiscoveryProvider {
  name = 'Google Places API (New)';
  private apiKey: string;

  constructor(apiKey?: string) {
    this.apiKey = apiKey || process.env.GOOGLE_MAPS_API_KEY || '';
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey && this.apiKey.length > 10);
  }

  async searchBusinesses(params: SearchParams): Promise<DiscoveryPage> {
    if (!this.isConfigured()) {
      throw new Error('Google Places API key is not configured');
    }

    const url = 'https://places.googleapis.com/v1/places:searchText';
    
    // Field mask required by Google Places API (New)
    const fieldMask = [
      'places.id',
      'places.displayName',
      'places.primaryTypeDisplayName',
      'places.formattedAddress',
      'places.nationalPhoneNumber',
      'places.internationalPhoneNumber',
      'places.websiteUri',
      'places.googleMapsUri',
      'places.rating',
      'places.userRatingCount',
      'places.businessStatus',
      'places.location',
      'places.types',
      'places.addressComponents'
    ].join(',');

    const queryText = `${params.query} in ${params.location}`;

    const body: any = {
      textQuery: queryText,
      pageSize: Math.min(params.maxResults || 20, 20)
    };

    if (params.pageToken) {
      body.pageToken = params.pageToken;
    }

    if (params.lat && params.lng) {
      body.locationBias = {
        circle: {
          center: { latitude: params.lat, longitude: params.lng },
          radius: params.radiusMeters || 10000.0
        }
      };
    }

    try {
      const response = await axios.post(url, body, {
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': this.apiKey,
          'X-Goog-FieldMask': fieldMask
        },
        timeout: 10000
      });

      const places = response.data.places || [];
      const nextPageToken = response.data.nextPageToken;

      const businesses: Partial<BusinessRecord>[] = places.map((p: any) => {
        let city = '';
        let state = '';
        let zip = '';
        let country = '';

        if (p.addressComponents) {
          for (const comp of p.addressComponents) {
            if (comp.types.includes('locality')) city = comp.longText;
            if (comp.types.includes('administrative_area_level_1')) state = comp.shortText || comp.longText;
            if (comp.types.includes('postal_code')) zip = comp.longText;
            if (comp.types.includes('country')) country = comp.shortText;
          }
        }

        return {
          providerPlaceId: p.id,
          name: p.displayName?.text || 'Unknown Business',
          category: p.primaryTypeDisplayName?.text || params.businessType,
          address: p.formattedAddress || '',
          city: city || params.location.split(',')[0].trim(),
          state: state || (params.location.split(',')[1] || '').trim(),
          zip: zip || '',
          country: country || 'US',
          phone: p.nationalPhoneNumber || p.internationalPhoneNumber || '',
          website: p.websiteUri || '',
          providerProfileUrl: p.googleMapsUri || '',
          rating: p.rating || 0,
          reviewCount: p.userRatingCount || 0,
          businessStatus: p.businessStatus || 'OPERATIONAL',
          latitude: p.location?.latitude || 0,
          longitude: p.location?.longitude || 0,
          categories: p.types || [],
          source: 'Google Places API (New)',
          sourceQuery: queryText,
          mode: 'LIVE'
        };
      });

      return {
        businesses,
        nextPageToken
      };
    } catch (err: any) {
      console.error('Google Places Search API Error:', err?.response?.data || err.message);
      throw new Error(`Google Places API request failed: ${err?.response?.data?.error?.message || err.message}`);
    }
  }
}
