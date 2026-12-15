import { BusinessRecord, SearchParams, DiscoveryPage } from '../types.js';

export interface BusinessDiscoveryProvider {
  name: string;
  isConfigured(): boolean;
  searchBusinesses(params: SearchParams): Promise<DiscoveryPage>;
  getBusinessDetails?(placeId: string): Promise<Partial<BusinessRecord> | null>;
}
