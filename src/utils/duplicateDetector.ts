export interface DuplicateDetectionResult {
  /** Map of duplicate record ID -> human-readable reason (e.g., "Duplicate Phone") */
  duplicateReasons: Record<string, string>;
  /** Total number of extra duplicate copies (excludes the 1st original of each) */
  duplicateCount: number;
}

export function normalizePhoneKey(phone?: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  if (digits.length >= 7) return digits;
  return '';
}

export function normalizeEmailKey(email?: string): string {
  const e = (email || '').trim().toLowerCase();
  return e.includes('@') ? e : '';
}

export function normalizeNameKey(name?: string): string {
  const n = (name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return n.length >= 3 ? n : '';
}

/**
 * Identifies duplicate records (2nd, 3rd, 4th, 5th... copies) while strictly
 * keeping the earliest/original record unmarked.
 * Priority 1: Normalized Phone Number (last 10 digits)
 * Priority 2: Normalized Email Address
 * Priority 3: Normalized Business Name (only if phone numbers don't differ)
 */
export function detectDuplicateRecords<T extends {
  id: string;
  phone?: string;
  email?: string;
  createdAt?: string;
}>(records: T[], getName: (r: T) => string): DuplicateDetectionResult {
  const sorted = [...records].sort(
    (a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
  );

  const seenPhones = new Set<string>();
  const seenEmails = new Set<string>();
  const seenNames = new Map<string, string>(); // nameKey -> original phoneKey (if any)
  const duplicateReasons: Record<string, string> = {};

  for (const rec of sorted) {
    const phoneKey = normalizePhoneKey(rec.phone);
    const emailKey = normalizeEmailKey(rec.email);
    const nameKey = normalizeNameKey(getName(rec));

    // Priority 1: Same Phone Number
    if (phoneKey && seenPhones.has(phoneKey)) {
      duplicateReasons[rec.id] = 'Duplicate Phone';
      continue;
    }

    // Priority 2: Same Email Address
    if (emailKey && seenEmails.has(emailKey)) {
      duplicateReasons[rec.id] = 'Duplicate Email';
      continue;
    }

    // Priority 3: Same Business Name (unless it has a clearly different phone number)
    if (nameKey && seenNames.has(nameKey)) {
      const origPhone = seenNames.get(nameKey) || '';
      if (!phoneKey || !origPhone || phoneKey === origPhone) {
        duplicateReasons[rec.id] = 'Duplicate Business';
        continue;
      }
    }

    if (phoneKey) seenPhones.add(phoneKey);
    if (emailKey) seenEmails.add(emailKey);
    if (nameKey && !seenNames.has(nameKey)) seenNames.set(nameKey, phoneKey);
  }

  return {
    duplicateReasons,
    duplicateCount: Object.keys(duplicateReasons).length
  };
}
