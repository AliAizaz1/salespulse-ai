import { Response } from 'express';
import { db } from '../db.js';
import { SearchJob, SearchEvent, BusinessRecord } from '../types.js';
import { getDiscoveryProvider, getOSMFallbackProvider, getYellowPagesFallbackProvider } from '../providers/index.js';
import { isDuplicate } from './dedup.js';
import { crawlWebsite } from '../services/crawler.js';
import { analyzeBusiness } from '../services/analyzer.js';
import { verifyEmail } from '../services/contactVerifier.js';
import { enrichBusiness, isOfficialWebsite } from '../services/enricher.js';
import { UserScopedSupabaseRepo } from '../services/supabaseRepository.js';
import { isSupabaseConfigured, getSupabaseAdmin } from '../services/supabaseClient.js';

// ============================================================
// RELEVANCE FILTER
// Ensures discovered businesses actually match the searched
// business type. Removes garbage / unrelated results that
// providers (especially OSM fallback Nominatim) may return.
// ============================================================
function isRelevantBusiness(bizName: string, bizCategory: string, searchedType: string): boolean {
  const nameLower = (bizName || '').toLowerCase();
  const catLower = (bizCategory || '').toLowerCase();
  const typeLower = (searchedType || '').toLowerCase();

  // Extract meaningful keywords from the searched type (skip stop words)
  const stopWords = new Set(['in', 'and', 'or', 'the', 'a', 'an', 'of', 'for', 'near', 'best', 'top', 'local']);
  const typeKeywords = typeLower
    .split(/[\s,/-]+/)
    .map(w => w.trim())
    .filter(w => w.length >= 3 && !stopWords.has(w));

  if (typeKeywords.length === 0) return true; // Can't filter, allow all

  // Check if ANY keyword appears in name OR category
  for (const kw of typeKeywords) {
    if (nameLower.includes(kw) || catLower.includes(kw)) {
      return true;
    }
  }

  // Secondary: check if searched type is broad (e.g., "restaurant", "gym")
  // and category field has a known mapping
  const categoryAliases: Record<string, string[]> = {
    'dental': ['dentist', 'orthodontist', 'endodontist', 'periodontist', 'dental'],
    'dentist': ['dentist', 'orthodontist', 'dental'],
    'doctor': ['physician', 'gp', 'clinic', 'health', 'medical'],
    'restaurant': ['food', 'dining', 'bistro', 'eatery', 'cafe', 'diner'],
    'cafe': ['coffee', 'espresso', 'tea', 'bakery', 'cafe'],
    'gym': ['fitness', 'crossfit', 'sports', 'training', 'yoga', 'pilates'],
    'salon': ['hair', 'beauty', 'barber', 'nail', 'spa', 'stylist'],
    'roofing': ['roof', 'roofer', 'roofing'],
    'hvac': ['heating', 'cooling', 'air conditioning', 'furnace', 'hvac'],
    'plumb': ['pipe', 'drain', 'plumber', 'plumbing'],
    'electric': ['wiring', 'electrician', 'electrical'],
    'auto repair': ['mechanic', 'automotive', 'car repair', 'vehicle'],
    'law': ['attorney', 'lawyer', 'legal', 'counsel'],
    'accountant': ['cpa', 'bookkeeping', 'tax', 'accounting'],
    'med spa': ['aesthetic', 'botox', 'filler', 'laser', 'skin', 'medspa'],
    'chiro': ['chiropractic', 'spine', 'back', 'adjustment'],
    'physio': ['physical therapy', 'rehabilitation', 'physiotherapy'],
    'hotel': ['inn', 'motel', 'lodge', 'hostel', 'suites'],
    'real estate': ['realty', 'realtor', 'property', 'homes'],
    'insurance': ['coverage', 'policy', 'insurer'],
  };

  for (const [key, aliases] of Object.entries(categoryAliases)) {
    if (typeLower.includes(key)) {
      for (const alias of aliases) {
        if (nameLower.includes(alias) || catLower.includes(alias)) {
          return true;
        }
      }
    }
  }

  // If category field itself matches the type (OSM sets category = businessType)
  if (catLower === typeLower) return true;

  return false;
}

// SSE Clients Registry
const sseClients: Record<string, Response[]> = {};
const jobRepos = new Map<string, UserScopedSupabaseRepo>();

export function registerSSEClient(searchId: string, res: Response, afterCount = 0) {
  if (!sseClients[searchId]) {
    sseClients[searchId] = [];
  }
  sseClients[searchId].push(res);

  // Send only missed historical events (supports ?after= / Last-Event-ID on SSE reconnect)
  const historicalEvents = db.getEvents(searchId);
  const startIdx = Math.max(0, Math.min(afterCount, historicalEvents.length));
  for (let i = startIdx; i < historicalEvents.length; i++) {
    const evt = historicalEvents[i];
    res.write(`id: ${i + 1}\ndata: ${JSON.stringify(evt)}\n\n`);
  }
}

export function unregisterSSEClient(searchId: string, res: Response) {
  if (sseClients[searchId]) {
    sseClients[searchId] = sseClients[searchId].filter(r => r !== res);
  }
}

export function broadcastEvent(searchId: string, type: SearchEvent['type'], message: string, data?: any) {
  const event = db.addEvent(searchId, {
    searchId,
    timestamp: new Date().toISOString(),
    type,
    message,
    data
  });

  const repo = jobRepos.get(searchId);
  if (repo) {
    repo.appendSearchEvent(event).catch(() => {});
  }

  const clients = sseClients[searchId];
  if (clients && clients.length > 0) {
    const payload = `data: ${JSON.stringify(event)}\n\n`;
    clients.forEach(res => {
      try {
        res.write(payload);
      } catch (err) {
        // Client disconnected
      }
    });
  }
}

class SearchOrchestrator {
  private activeJobs: Set<string> = new Set();
  private stopRequests: Set<string> = new Set();

  public isJobActive(searchId: string): boolean {
    return this.activeJobs.has(searchId);
  }

  public getActiveJobCount(): number {
    return this.activeJobs.size;
  }

  public stopJob(searchId: string) {
    if (this.activeJobs.has(searchId)) {
      this.stopRequests.add(searchId);
      db.updateSearchStatus(searchId, 'STOPPING', 'Search cancellation requested by user');
      const updated = db.getSearch(searchId);
      if (updated) jobRepos.get(searchId)?.upsertSearch(updated).catch(() => {});
      broadcastEvent(searchId, 'search_progress', 'Stop search initiated by user...');
    }
  }

  public async startJob(searchId: string, repo?: UserScopedSupabaseRepo) {
    const search = db.getSearch(searchId);
    if (!search) throw new Error('Search not found');

    if (this.activeJobs.has(searchId)) {
      console.log(`Job ${searchId} is already running`);
      return;
    }

    if (repo) {
      jobRepos.set(searchId, repo);
    }

    const previousStatus = search.status;
    this.activeJobs.add(searchId);
    this.stopRequests.delete(searchId);
    db.updateSearchStatus(searchId, 'RUNNING');
    jobRepos.get(searchId)?.upsertSearch({ ...search, status: 'RUNNING', updatedAt: new Date().toISOString() }).catch(() => {});

    broadcastEvent(searchId, 'search_started', `Live search started for "${search.businessType}" in ${search.location}`);

    if (isSupabaseConfigured() && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      try {
        const admin = getSupabaseAdmin();
        const { data: settingsRow } = await admin
          .from('system_settings')
          .select('settings')
          .eq('id', 'default')
          .maybeSingle();
        if (settingsRow?.settings && typeof settingsRow.settings === 'object') {
          db.updateSettings(settingsRow.settings);
        }
      } catch (err: any) {
        console.warn('[Orchestrator] Failed to load system_settings from Supabase:', err?.message);
      }
    }

    const settings = db.getSettings();
    const { provider, mode, usingGoogleDirect, providerName } = getDiscoveryProvider(search.mode === 'DEMO' ? 'DEMO' : undefined);

    broadcastEvent(searchId, 'search_progress',
      `✓ Discovery provider: ${providerName} — starting search...`
    );

    let totalDiscovered = search.totalDiscovered || 0;
    let uniqueBusinesses = search.uniqueBusinesses || 0;
    let duplicatesRemoved = search.duplicatesRemoved || 0;
    let websitesFound = search.websitesFound || 0;
    let publicEmailsFound = search.publicEmailsFound || 0;
    let publicPhonesFound = search.publicPhonesFound || 0;
    let hotLeadsCount = search.hotLeadsCount || 0;
    let warmLeadsCount = search.warmLeadsCount || 0;
    let lowLeadsCount = search.lowLeadsCount || 0;

    const units = search.queryPlan.units || [];
    const resumeFromIndex =
      previousStatus === 'PAUSED' || previousStatus === 'STOPPED' || previousStatus === 'PARTIAL'
        ? (search.queryPlan.completedSearches || 0)
        : 0;
    let completedQueries = resumeFromIndex;
    let queryIndex = 0;

    if (resumeFromIndex > 0) {
      broadcastEvent(
        searchId,
        'search_progress',
        `Resuming search from checkpoint (skipping ${resumeFromIndex} completed queries, keeping ${uniqueBusinesses} existing businesses)...`
      );
    }

    try {
      outerLoop:
      for (const unit of units) {
        for (const query of unit.queryVariations) {
          if (queryIndex < resumeFromIndex) {
            queryIndex++;
            continue;
          }
          queryIndex++;

          if (this.stopRequests.has(searchId)) {
            broadcastEvent(searchId, 'search_progress', 'Search process stopped safely by user request.');
            db.updateSearchStatus(searchId, 'STOPPED', 'Search stopped by user');
            break outerLoop;
          }

          if (uniqueBusinesses >= search.targetCount) {
            broadcastEvent(searchId, 'search_progress', `Target goal of ${search.targetCount} unique businesses reached!`);
            break outerLoop;
          }

          completedQueries = queryIndex;
          broadcastEvent(searchId, 'query_started', `Querying provider: "${query}"`, {
            completedQueries,
            totalPlanned: search.queryPlan.totalPlannedSearches
          });

          try {
            const perQueryMax = Math.min(100, Math.max(60, search.targetCount - uniqueBusinesses + 20));
            const page = await provider.searchBusinesses({
              query,
              location: `${unit.city}, ${unit.state}`,
              businessType: search.businessType,
              maxResults: perQueryMax
            });

            let rawBizListAll = page.businesses || [];
            let usedFallback = false;

            // If primary provider returned nothing, fall back to Yellow Pages then OSM
            if (rawBizListAll.length === 0) {
              usedFallback = true;
              try {
                const ypFallback = getYellowPagesFallbackProvider();
                const ypPage = await ypFallback.searchBusinesses({
                  query,
                  location: `${unit.city}, ${unit.state}`,
                  businessType: search.businessType,
                  maxResults: 20,
                });
                rawBizListAll = ypPage.businesses || [];
                if (rawBizListAll.length > 0) {
                  broadcastEvent(searchId, 'search_progress', `✓ Found ${rawBizListAll.length} results via Yellow Pages directory fallback.`);
                }
              } catch (ypErr: any) {
                console.warn('Yellow Pages fallback failed:', ypErr?.message);
              }

              // Still empty? Try OpenStreetMap fallback
              if (rawBizListAll.length === 0) {
                try {
                  const osmFallback = getOSMFallbackProvider();
                  const osmPage = await osmFallback.searchBusinesses({
                    query,
                    location: `${unit.city}, ${unit.state}`,
                    businessType: search.businessType,
                    maxResults: 20,
                  });
                  rawBizListAll = osmPage.businesses || [];
                  if (rawBizListAll.length > 0) {
                    broadcastEvent(searchId, 'search_progress', `✓ Found ${rawBizListAll.length} results via OpenStreetMap fallback.`);
                  }
                } catch (osmErr: any) {
                  console.warn('OSM fallback failed:', osmErr?.message);
                }
              }
            }

            // Apply strict relevance filter only for noisy fallbacks; trust Google Maps direct results
            const rawBizList = (!usedFallback && usingGoogleDirect)
              ? rawBizListAll.filter(item => item.name && item.name.trim().length >= 2)
              : rawBizListAll.filter(item =>
                  isRelevantBusiness(
                    item.name || '',
                    item.category || '',
                    search.businessType
                  )
                );

            const filteredOut = rawBizListAll.length - rawBizList.length;
            if (filteredOut > 0) {
              broadcastEvent(searchId, 'search_progress', `Filtered ${filteredOut} irrelevant results from provider response.`);
            }
            totalDiscovered += rawBizList.length;

            // Pre-filter duplicates against DB and current query batch before launching parallel crawl/enrichment
            const pendingItems: Partial<BusinessRecord>[] = [];
            const batchSeenKeys = new Set<string>();
            for (const item of rawBizList) {
              if (this.stopRequests.has(searchId)) break outerLoop;
              const dedupCheck = isDuplicate(item);
              const localKey = `${(item.name || '').toLowerCase().replace(/[^a-z0-9]/g, '')}|${(item.phone || '').replace(/\D/g, '').slice(-10)}`;
              if (dedupCheck.duplicate || (localKey !== '|' && batchSeenKeys.has(localKey))) {
                duplicatesRemoved++;
                broadcastEvent(searchId, 'business_deduplicated', `Duplicate skipped: ${item.name}`, {
                  name: item.name,
                  existingId: dedupCheck.existing?.id
                });
                continue;
              }
              if (localKey !== '|') batchSeenKeys.add(localKey);
              pendingItems.push(item);
            }

            const batchSize = Math.max(2, Math.min(6, settings.concurrencyWebsite || 5));
            for (let idx = 0; idx < pendingItems.length; idx += batchSize) {
              if (this.stopRequests.has(searchId)) break outerLoop;
              if (uniqueBusinesses >= search.targetCount) break outerLoop;

              const remainingNeeded = search.targetCount - uniqueBusinesses;
              const chunk = pendingItems.slice(idx, idx + Math.min(batchSize, remainingNeeded));

              await Promise.all(
                chunk.map(async (item) => {
                  if (this.stopRequests.has(searchId) || uniqueBusinesses >= search.targetCount) return;

                  const bizId = `biz_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

                  // Sanitize provider website link — reject redirects, tracking links, and social pages
                  if (item.website && !isOfficialWebsite(item.website)) {
                    item.website = '';
                  }

                  broadcastEvent(searchId, 'business_found', `Discovered live business: ${item.name}`, {
                    id: bizId,
                    name: item.name,
                    city: item.city || unit.city,
                    rating: item.rating,
                    reviewCount: item.reviewCount,
                    website: item.website
                  });

                  // 2.5. ENRICH — Find official website via DuckDuckGo Lite if missing
                  if (!item.website && !this.stopRequests.has(searchId)) {
                    const enriched = await enrichBusiness({
                      businessName: item.name || '',
                      city: item.city || unit.city,
                      state: item.state || unit.state,
                      existingPhone: item.phone || '',
                      existingWebsite: item.website || '',
                      existingRating: item.rating || 0,
                      existingReviewCount: item.reviewCount || 0,
                      googleApiKey: settings.googleMapsApiKey || '',
                    });
                    if (enriched.website && isOfficialWebsite(enriched.website)) {
                      item.website = enriched.website;
                      broadcastEvent(searchId, 'search_progress', `\u2713 Website found for ${item.name}: ${enriched.website} (via ${enriched.enrichedBy})`);
                    }
                    if (enriched.phone && !item.phone) item.phone = enriched.phone;
                  }

                  if (this.stopRequests.has(searchId)) return;

                  // 3. Website Check & Crawl
                  const crawled = await crawlWebsite(item.website || '', settings.crawlDepthMaxPages);
                  if (crawled.status === 'ACTIVE') {
                    websitesFound++;
                  }

                  // 4. Contact Extraction & Verification (Email & Phone)
                  const extractedEmail = crawled.foundEmails.length > 0 ? crawled.foundEmails[0] : '';
                  const extractedPhone = crawled.foundPhones.length > 0 ? crawled.foundPhones[0] : '';
                  const finalPhone = item.phone || extractedPhone;

                  const emailRes = await verifyEmail(extractedEmail);
                  if (emailRes.email) publicEmailsFound++;
                  if (finalPhone) publicPhonesFound++;

                  if (emailRes.email || finalPhone) {
                    broadcastEvent(searchId, 'contact_found', `Public contact found for ${item.name}:${emailRes.email ? ` Email: ${emailRes.email}` : ''}${emailRes.email && finalPhone ? ' |' : ''}${finalPhone ? ` Phone: ${finalPhone}` : ''}`, {
                      email: emailRes.email,
                      status: emailRes.status,
                      phone: finalPhone
                    });
                  }

                  // 5. Deep Website & Local Presence Analysis
                  const ratingForAnalysis = (item.rating && item.rating > 0) ? item.rating : 0;
                  const reviewsForAnalysis = (item.reviewCount && item.reviewCount > 0) ? item.reviewCount : 0;
                  const analysis = analyzeBusiness(
                    crawled,
                    ratingForAnalysis,
                    reviewsForAnalysis,
                    search.businessType
                  );

                  // 6. Save Business Record to DB (with post-enrichment dedup & target cap)
                  const fullRecord: BusinessRecord = {
                    id: bizId,
                    searchId,
                    providerPlaceId: item.providerPlaceId || `place_${bizId}`,
                    name: item.name || 'Unknown Business',
                    category: item.category || search.businessType,
                    address: item.address || `${unit.city}, ${unit.state}`,
                    city: item.city || unit.city,
                    state: item.state || unit.state,
                    zip: item.zip || '',
                    country: item.country || 'US',
                    phone: finalPhone,
                    website: item.website || '',
                    websiteStatus: crawled.status,
                    providerProfileUrl: item.providerProfileUrl || '',
                    rating: item.rating || 0,
                    reviewCount: item.reviewCount || 0,
                    businessStatus: item.businessStatus || 'OPERATIONAL',
                    latitude: item.latitude || 0,
                    longitude: item.longitude || 0,
                    categories: item.categories || [search.businessType],
                    source: item.source || provider.name,
                    sourceQuery: query,
                    firstSeenAt: new Date().toISOString(),
                    lastSeenAt: new Date().toISOString(),
                    mode: mode,
                    websiteScore: analysis.websiteScore,
                    scoresBreakdown: analysis.scoresBreakdown,
                    opportunityScore: analysis.opportunityScore,
                    priority: analysis.priority,
                    googleMismatchLevel: analysis.googleMismatchLevel,
                    recommendedService: analysis.recommendedService,
                    publicEmail: emailRes.email,
                    emailStatus: emailRes.status,
                    mxVerified: emailRes.mxVerified,
                    aiSummary: analysis.aiSummary,
                    salesAngle: analysis.salesAngle,
                    digitalWeaknesses: analysis.digitalWeaknesses,
                    strengths: analysis.strengths,
                    analyzedAt: new Date().toISOString()
                  };

                  const postDedup = isDuplicate(fullRecord);
                  if (postDedup.duplicate) {
                    duplicatesRemoved++;
                    broadcastEvent(searchId, 'business_deduplicated', `Duplicate skipped after enrichment: ${fullRecord.name}`, {
                      name: fullRecord.name,
                      existingId: postDedup.existing?.id
                    });
                    return;
                  }

                  if (uniqueBusinesses >= search.targetCount) return;

                  uniqueBusinesses++;
                  if (analysis.priority === 'HOT') hotLeadsCount++;
                  else if (analysis.priority === 'WARM') warmLeadsCount++;
                  else lowLeadsCount++;

                  db.saveBusiness(fullRecord);
                  jobRepos.get(searchId)?.upsertBusiness(fullRecord).catch(() => {});

                  search.totalDiscovered = totalDiscovered;
                  search.uniqueBusinesses = uniqueBusinesses;
                  search.duplicatesRemoved = duplicatesRemoved;
                  search.websitesFound = websitesFound;
                  search.publicEmailsFound = publicEmailsFound;
                  search.publicPhonesFound = publicPhonesFound;
                  search.hotLeadsCount = hotLeadsCount;
                  search.warmLeadsCount = warmLeadsCount;
                  search.lowLeadsCount = lowLeadsCount;
                  search.queryPlan.completedSearches = completedQueries;
                  db.saveSearch(search);
                  jobRepos.get(searchId)?.upsertSearch(search).catch(() => {});

                  broadcastEvent(searchId, 'lead_scored', `Business scored: ${item.name} (${analysis.priority})`, {
                    business: fullRecord,
                    counters: {
                      totalDiscovered,
                      uniqueBusinesses,
                      duplicatesRemoved,
                      websitesFound,
                      publicEmailsFound,
                      publicPhonesFound,
                      hotLeadsCount
                    }
                  });
                })
              );
            }
          } catch (queryErr: any) {
            console.error(`Query failed for "${query}":`, queryErr.message);
            broadcastEvent(searchId, 'search_progress', `Notice: Query "${query}" completed with partial results.`);
          } finally {
            // Persist checkpoint after every query for sleep/restart recovery
            search.queryPlan.completedSearches = completedQueries;
            search.updatedAt = new Date().toISOString();
            db.saveSearch(search);
            jobRepos.get(searchId)?.upsertSearch(search).catch(() => {});
          }
        }
      }

      // Final completion status
      const finalStatus = this.stopRequests.has(searchId) ? 'STOPPED' : 'COMPLETED';
      const reason = this.stopRequests.has(searchId)
        ? 'Search stopped by user'
        : uniqueBusinesses >= search.targetCount
          ? 'Target business count reached'
          : 'Geographic discovery plan completed';

      db.updateSearchStatus(searchId, finalStatus, reason);
      const finalSearch = db.getSearch(searchId);
      if (finalSearch) {
        await jobRepos.get(searchId)?.upsertSearch(finalSearch).catch(() => {});
      }
      broadcastEvent(searchId, 'search_completed', `Search ${finalStatus.toLowerCase()}. Discovered ${uniqueBusinesses} unique businesses.`, {
        status: finalStatus,
        reason,
        totalDiscovered,
        uniqueBusinesses,
        duplicatesRemoved,
        hotLeadsCount
      });
    } catch (err: any) {
      console.error(`Orchestrator error for job ${searchId}:`, err);
      db.updateSearchStatus(searchId, 'FAILED', err.message);
      const failedSearch = db.getSearch(searchId);
      if (failedSearch) {
        await jobRepos.get(searchId)?.upsertSearch(failedSearch).catch(() => {});
      }
      broadcastEvent(searchId, 'search_failed', `Search encountered an error: ${err.message}`);
    } finally {
      this.activeJobs.delete(searchId);
      this.stopRequests.delete(searchId);
      jobRepos.delete(searchId);
    }
  }
}

export const orchestrator = new SearchOrchestrator();
