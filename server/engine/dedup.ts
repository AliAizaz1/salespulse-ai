import { BusinessRecord } from '../types.js';
import { db } from '../db.js';

export function isDuplicate(candidate: Partial<BusinessRecord>): { duplicate: boolean; existing?: BusinessRecord } {
  const existing = db.findExistingBusiness(
    candidate.providerPlaceId || '',
    candidate.phone || '',
    candidate.website || '',
    candidate.name || '',
    candidate.city || ''
  );

  if (existing) {
    return { duplicate: true, existing };
  }

  return { duplicate: false };
}
