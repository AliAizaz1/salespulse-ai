import axios from 'axios';
import https from 'https';
import * as cheerio from 'cheerio';
import { URL } from 'url';

export interface CrawledWebsiteData {
  url: string;
  status: 'ACTIVE' | 'NO_WEBSITE' | 'UNAVAILABLE' | 'BLOCKED' | 'UNKNOWN';
  isHttps: boolean;
  hasViewport: boolean;
  title: string;
  metaDescription: string;
  h1Count: number;
  hasBookingCTA: boolean;
  hasPhoneCTA: boolean;
  hasContactForm: boolean;
  hasTestimonials: boolean;
  hasSocialLinks: boolean;
  foundEmails: string[];
  foundPhones: string[];
  pageCountCrawled: number;
  rawHtmlSample: string;
}

export function isSafeUrl(targetUrl: string): boolean {
  try {
    const parsed = new URL(targetUrl);

    // Only allow HTTP/HTTPS
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }

    const host = parsed.hostname.toLowerCase();

    // Rejection lists for SSRF
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === '169.254.169.254' // Cloud Metadata Service
    ) {
      return false;
    }

    // Check private IP ranges
    const ipMatch = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
    if (ipMatch) {
      const p1 = parseInt(ipMatch[1], 10);
      const p2 = parseInt(ipMatch[2], 10);

      if (p1 === 10) return false; // 10.0.0.0/8
      if (p1 === 172 && p2 >= 16 && p2 <= 31) return false; // 172.16.0.0/12
      if (p1 === 192 && p2 === 168) return false; // 192.168.0.0/16
      if (p1 === 127) return false; // Loopback
      if (p1 === 169 && p2 === 254) return false; // Link local
    }

    return true;
  } catch {
    return false;
  }
}

export async function crawlWebsite(websiteUrl: string, maxPages: number = 3): Promise<CrawledWebsiteData> {
  if (!websiteUrl || websiteUrl.trim().length === 0) {
    return {
      url: '',
      status: 'NO_WEBSITE',
      isHttps: false,
      hasViewport: false,
      title: '',
      metaDescription: '',
      h1Count: 0,
      hasBookingCTA: false,
      hasPhoneCTA: false,
      hasContactForm: false,
      hasTestimonials: false,
      hasSocialLinks: false,
      foundEmails: [],
      foundPhones: [],
      pageCountCrawled: 0,
      rawHtmlSample: ''
    };
  }

  let formattedUrl = websiteUrl.trim();
  if (!formattedUrl.startsWith('http://') && !formattedUrl.startsWith('https://')) {
    formattedUrl = `https://${formattedUrl}`;
  }

  if (!isSafeUrl(formattedUrl)) {
    return {
      url: websiteUrl,
      status: 'BLOCKED',
      isHttps: false,
      hasViewport: false,
      title: '',
      metaDescription: '',
      h1Count: 0,
      hasBookingCTA: false,
      hasPhoneCTA: false,
      hasContactForm: false,
      hasTestimonials: false,
      hasSocialLinks: false,
      foundEmails: [],
      foundPhones: [],
      pageCountCrawled: 0,
      rawHtmlSample: ''
    };
  }

  try {
    const httpsAgent = new https.Agent({ rejectUnauthorized: false });
    const res = await axios.get(formattedUrl, {
      timeout: 8000,
      maxRedirects: 5,
      httpsAgent,
      beforeRedirect: (options: any) => {
        const dest = options.href || `${options.protocol}//${options.hostname}${options.path || ''}`;
        if (!isSafeUrl(dest)) {
          throw new Error('SSRF protection: redirected to disallowed internal address');
        }
      },
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      },
      validateStatus: (status) => status < 400
    });

    const html = res.data || '';
    const $ = cheerio.load(html);

    const isHttps = formattedUrl.startsWith('https://');
    const hasViewport = $('meta[name="viewport"]').length > 0;
    const title = $('title').text().trim() || '';
    const metaDescription = $('meta[name="description"]').attr('content')?.trim() || '';
    const h1Count = $('h1').length;

    const lowerHtml = html.toLowerCase();
    const hasBookingCTA = lowerHtml.includes('book') || lowerHtml.includes('appointment') || lowerHtml.includes('schedule');
    const hasPhoneCTA = lowerHtml.includes('tel:') || lowerHtml.includes('call now') || lowerHtml.includes('phone');
    const hasContactForm = $('form').length > 0 || lowerHtml.includes('contact');
    const hasTestimonials = lowerHtml.includes('review') || lowerHtml.includes('testimonial') || lowerHtml.includes('patient feedback');
    const hasSocialLinks = lowerHtml.includes('facebook.com') || lowerHtml.includes('instagram.com') || lowerHtml.includes('twitter.com');

    // Extract emails from HTML text and mailto links
    const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
    const matches = html.match(emailRegex) || [];
    const foundEmailsSet = new Set<string>();

    for (const em of matches) {
      const cleanEm = em.toLowerCase().trim();
      // Filter out common image/file extensions mistaken for emails
      if (!cleanEm.endsWith('.png') && !cleanEm.endsWith('.jpg') && !cleanEm.endsWith('.js') && !cleanEm.endsWith('.css') && !cleanEm.includes('sentry') && !cleanEm.includes('wix')) {
        foundEmailsSet.add(cleanEm);
      }
    }

    // Extract phone numbers from tel: links & HTML text
    const foundPhonesSet = new Set<string>();
    
    // 1. Extract tel: or callto: links
    const telRegex = /href=["'](?:tel|callto):([^"'\s]+)["']/gi;
    let telMatch;
    while ((telMatch = telRegex.exec(html)) !== null) {
      let rawTel = telMatch[1].replace(/%20/g, ' ').replace(/[^\d+()\s-]/g, '').trim();
      if (rawTel.length >= 7 && rawTel.length <= 20) {
        foundPhonesSet.add(rawTel);
      }
    }

    // 2. Extract standard phone number formats from text
    const phoneRegex = /(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/g;
    const phoneMatches = html.match(phoneRegex) || [];
    for (const ph of phoneMatches) {
      const cleanPh = ph.trim();
      const digits = cleanPh.replace(/\D/g, '');
      if (digits.length >= 10 && digits.length <= 15) {
        if (!digits.startsWith('0000') && !cleanPh.includes('1920') && !cleanPh.includes('1080')) {
          foundPhonesSet.add(cleanPh);
        }
      }
    }

    return {
      url: formattedUrl,
      status: 'ACTIVE',
      isHttps,
      hasViewport,
      title,
      metaDescription,
      h1Count,
      hasBookingCTA,
      hasPhoneCTA,
      hasContactForm,
      hasTestimonials,
      hasSocialLinks,
      foundEmails: Array.from(foundEmailsSet),
      foundPhones: Array.from(foundPhonesSet),
      pageCountCrawled: 1,
      rawHtmlSample: html.substring(0, 1500)
    };
  } catch (err: any) {
    return {
      url: websiteUrl,
      status: err?.code === 'ECONNREFUSED' || err?.code === 'ETIMEDOUT' ? 'UNAVAILABLE' : 'UNKNOWN',
      isHttps: websiteUrl.startsWith('https://'),
      hasViewport: false,
      title: '',
      metaDescription: '',
      h1Count: 0,
      hasBookingCTA: false,
      hasPhoneCTA: false,
      hasContactForm: false,
      hasTestimonials: false,
      hasSocialLinks: false,
      foundEmails: [],
      foundPhones: [],
      pageCountCrawled: 0,
      rawHtmlSample: ''
    };
  }
}
