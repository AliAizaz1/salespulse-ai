import { CrawledWebsiteData } from './crawler.js';
import { WebsiteScores, LeadPriority, BusinessRecord } from '../types.js';

export interface AnalysisResult {
  websiteScore: number;
  scoresBreakdown: WebsiteScores;
  opportunityScore: number;
  priority: LeadPriority;
  googleMismatchLevel: 'VERY HIGH' | 'HIGH' | 'MODERATE' | 'LOW';
  recommendedService: string;
  aiSummary: string;
  salesAngle: string;
  digitalWeaknesses: string[];
  strengths: string[];
}

export function analyzeBusiness(
  crawled: CrawledWebsiteData,
  rating: number = 4.5,
  reviewCount: number = 80,
  businessType: string = 'Business'
): AnalysisResult {
  const isNoWeb = crawled.status === 'NO_WEBSITE';
  const isBadWeb = crawled.status === 'UNAVAILABLE' || crawled.status === 'BLOCKED';

  // 1. Calculate Dimensional Scores (0-100)
  let designScore = isNoWeb || isBadWeb ? 0 : 50;
  let mobileScore = isNoWeb || isBadWeb ? 0 : (crawled.hasViewport ? 80 : 30);
  let conversionScore = isNoWeb || isBadWeb ? 0 : 35;
  let seoScore = isNoWeb || isBadWeb ? 0 : 40;
  let technicalScore = isNoWeb || isBadWeb ? 0 : (crawled.isHttps ? 60 : 25);
  let trustScore = isNoWeb || isBadWeb ? 0 : 45;

  if (crawled.status === 'ACTIVE') {
    if (crawled.hasBookingCTA) conversionScore += 30;
    if (crawled.hasPhoneCTA) conversionScore += 20;
    if (crawled.hasContactForm) conversionScore += 15;

    if (crawled.title.length > 5) seoScore += 20;
    if (crawled.metaDescription.length > 10) seoScore += 20;
    if (crawled.h1Count === 1) seoScore += 20;

    if (crawled.hasTestimonials) trustScore += 30;
    if (crawled.hasSocialLinks) trustScore += 25;

    if (crawled.isHttps) technicalScore += 30;
    if (crawled.hasViewport) designScore += 25;
    if (crawled.title) designScore += 15;
  }

  // Cap scores at 100
  designScore = Math.min(100, designScore);
  mobileScore = Math.min(100, mobileScore);
  conversionScore = Math.min(100, conversionScore);
  seoScore = Math.min(100, seoScore);
  technicalScore = Math.min(100, technicalScore);
  trustScore = Math.min(100, trustScore);

  const overallWebsiteScore = Math.round(
    (designScore * 0.25) +
    (mobileScore * 0.2) +
    (conversionScore * 0.25) +
    (seoScore * 0.15) +
    (technicalScore * 0.15)
  );

  // 2. Google Rating & Review Strength vs Website Quality Mismatch
  // rating=0 means unknown (OSM with no enrichment) — not a bad rating
  const hasKnownRating = rating > 0;
  const hasStrongLocalReputation = hasKnownRating && rating >= 4.4 && reviewCount >= 50;
  const hasModerateReputation = hasKnownRating && rating >= 4.0 && reviewCount >= 20;
  let mismatchLevel: 'VERY HIGH' | 'HIGH' | 'MODERATE' | 'LOW' = 'LOW';

  if (hasKnownRating) {
    if (hasStrongLocalReputation && overallWebsiteScore < 45) {
      mismatchLevel = 'VERY HIGH';
    } else if (hasStrongLocalReputation && overallWebsiteScore < 65) {
      mismatchLevel = 'HIGH';
    } else if (hasModerateReputation && overallWebsiteScore < 60) {
      mismatchLevel = 'MODERATE';
    }
  }

  // 3. Calculate Opportunity Score (0-100)
  // High reputation + weak website = MASSIVE commercial opportunity for sales pitch!
  // rating=0 means unknown — gives a moderate opportunity score (not max)
  let oppScore = 50;
  if (isNoWeb) {
    oppScore = 95;
  } else if (isBadWeb) {
    oppScore = 88;
  } else if (!hasKnownRating) {
    // Unknown rating (OSM, no enrichment) — score based on website quality only
    oppScore = Math.round(50 + ((100 - overallWebsiteScore) * 0.4));
  } else {
    oppScore = Math.round(
      ((100 - overallWebsiteScore) * 0.5) +
      (hasStrongLocalReputation ? 35 : (hasModerateReputation ? 20 : rating * 4)) +
      (reviewCount > 100 ? 15 : reviewCount > 20 ? 8 : 0)
    );
  }
  oppScore = Math.min(99, Math.max(15, oppScore));

  // 4. Priority Classification
  let priority: LeadPriority = 'LOW';
  if (oppScore >= 80) priority = 'HOT';
  else if (oppScore >= 60) priority = 'WARM';

  // 5. Service Recommendation
  let recommendedService = 'Website Redesign + Conversion Optimization';
  if (isNoWeb) {
    recommendedService = 'New High-Converting Website + Local SEO Funnel';
  } else if (!crawled.hasViewport || mobileScore < 50) {
    recommendedService = 'Mobile-First Website Redesign & Fast Booking Funnel';
  } else if (conversionScore < 50) {
    recommendedService = 'Conversion Rate Optimization & Lead Capture Booking';
  } else if (seoScore < 50) {
    recommendedService = 'Local SEO & Google Business Optimization';
  } else if (hasStrongLocalReputation) {
    recommendedService = 'High-Ticket Google Ads Landing Page';
  }

  // 6. Digital Weaknesses & Strengths
  const weaknesses: string[] = [];
  const strengths: string[] = [];

  if (isNoWeb) {
    weaknesses.push('No website detected - missing significant organic & online search leads');
  } else {
    if (!crawled.isHttps) weaknesses.push('Website lacks HTTPS security SSL certificate');
    if (!crawled.hasViewport) weaknesses.push('Not optimized for mobile smartphone screens');
    if (!crawled.hasBookingCTA) weaknesses.push('Missing prominent online booking or appointment CTA');
    if (seoScore < 50) weaknesses.push('Weak SEO tags, missing structured meta descriptions or H1 headers');
    if (!crawled.hasTestimonials) weaknesses.push('Lacks patient/client testimonials and social proof');
  }

  if (rating >= 4.5) strengths.push(`Excellent Google Rating of ${rating} stars`);
  if (reviewCount >= 50) strengths.push(`Strong customer review base of ${reviewCount}+ reviews`);
  if (crawled.isHttps) strengths.push('HTTPS SSL secure connection present');
  if (crawled.foundEmails.length > 0) strengths.push('Public contact channels available');

  // 7. AI Sales Intelligence Summary & Sales Angle
  const ratingStr = rating > 0 ? `${rating}★` : 'unrated on Google';
  const reviewStr = reviewCount > 0 ? `${reviewCount} reviews` : 'no reviews listed';
  const aiSummary = isNoWeb
    ? `Established ${businessType} with ${ratingStr} and ${reviewStr}, but lacks an official website. Highly receptive prospect for a modern web presence build.`
    : `Business exhibits ${hasKnownRating ? `a strong local reputation (${ratingStr}, ${reviewStr})` : 'an unknown online reputation'} but their current website scores ${overallWebsiteScore}/100 with key conversion and mobile deficiencies. ${mismatchLevel} opportunity mismatch.`;

  const salesAngle = isNoWeb
    ? `Pitch: "${reviewCount > 0 ? `You already have ${reviewCount} happy customers on Google.` : 'Your business exists on the map but has no web presence.'} Let's capture the 60%+ of people searching online who leave when they don't find a website."`
    : `Pitch: "${rating > 0 ? `Your ${ratingStr} Google reputation is` : 'Your business is'} driving traffic to a website that doesn't easily let mobile visitors book. Upgrading your mobile booking funnel will capture 20-30% more inquiry calls directly from your existing local traffic."`;

  return {
    websiteScore: overallWebsiteScore,
    scoresBreakdown: {
      overall: overallWebsiteScore,
      design: designScore,
      mobile: mobileScore,
      conversion: conversionScore,
      seo: seoScore,
      technical: technicalScore,
      trust: trustScore
    },
    opportunityScore: oppScore,
    priority,
    googleMismatchLevel: mismatchLevel,
    recommendedService,
    aiSummary,
    salesAngle,
    digitalWeaknesses: weaknesses,
    strengths
  };
}
