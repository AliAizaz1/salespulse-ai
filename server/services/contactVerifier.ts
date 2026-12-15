import dns from 'dns';
import { EmailStatus } from '../types.js';

const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com', '10minutemail.com', 'tempmail.com', 'guerrillamail.com',
  'throwawaymail.com', 'trashmail.com', 'yopmail.com'
]);

export interface EmailVerificationResult {
  email: string;
  status: EmailStatus;
  mxVerified: boolean;
  isDisposable: boolean;
}

export async function verifyEmail(email: string): Promise<EmailVerificationResult> {
  if (!email || !email.includes('@')) {
    return {
      email: '',
      status: 'NO PUBLIC EMAIL',
      mxVerified: false,
      isDisposable: false
    };
  }

  const cleanEmail = email.toLowerCase().trim();
  const parts = cleanEmail.split('@');
  if (parts.length !== 2) {
    return {
      email: cleanEmail,
      status: 'NOT VERIFIED',
      mxVerified: false,
      isDisposable: false
    };
  }

  const domain = parts[1];

  if (DISPOSABLE_DOMAINS.has(domain)) {
    return {
      email: cleanEmail,
      status: 'PUBLIC - UNVERIFIED',
      mxVerified: false,
      isDisposable: true
    };
  }

  try {
    const mxRecords = await dns.promises.resolveMx(domain);
    if (mxRecords && mxRecords.length > 0) {
      return {
        email: cleanEmail,
        status: 'PUBLIC - VERIFIED',
        mxVerified: true,
        isDisposable: false
      };
    }
    return {
      email: cleanEmail,
      status: 'PUBLIC - UNVERIFIED',
      mxVerified: false,
      isDisposable: false
    };
  } catch {
    return {
      email: cleanEmail,
      status: 'PUBLIC - UNVERIFIED',
      mxVerified: false,
      isDisposable: false
    };
  }
}
