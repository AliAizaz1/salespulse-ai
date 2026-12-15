import { Router, Request, Response } from 'express';
import XLSX from 'xlsx';
import { db, toIsoDateTime, calculateEndTime } from '../db.js';
import { buildQueryPlan } from '../engine/geoPlan.js';
import { orchestrator, registerSSEClient, unregisterSSEClient } from '../engine/orchestrator.js';
import { GoogleMapsFreeProvider } from '../providers/googleMapsFree.js';
import { enrichBusiness, isOfficialWebsite } from '../services/enricher.js';
import { requireAuth, requireAdmin, enforceSearchQuota, rateLimit } from '../middleware/auth.js';
import { recordVisitorActivity } from '../services/visitorTracker.js';
import { isSupabaseConfigured } from '../services/supabaseClient.js';
import { UserScopedSupabaseRepo } from '../services/supabaseRepository.js';
import adminRoutes from './admin.js';
import { 
  SearchJob, 
  LeadRecord, 
  LeadStatus, 
  CallOutcome, 
  ReminderType, 
  ReminderRecord,
  AppointmentRecord,
  AppointmentStatus,
  AppointmentType,
  AppointmentConflictDetails,
  ExcelLeadRecord
} from '../types.js';

const router = Router();

function getRepo(req: Request): UserScopedSupabaseRepo | null {
  if (!isSupabaseConfigured() || !req.auth?.jwt || !req.auth?.userId) return null;
  return new UserScopedSupabaseRepo(req.auth);
}

function normPhone(p?: string): string {
  return (p || '').replace(/\D/g, '').slice(-10);
}

function normUrl(u?: string): string {
  return (u || '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');
}

function findExistingLeadInList(
  leads: LeadRecord[],
  criteria: { placeId?: string; phone?: string; website?: string; name?: string; city?: string }
): LeadRecord | undefined {
  const nPhone = normPhone(criteria.phone);
  const nWeb = normUrl(criteria.website);
  const nName = (criteria.name || '').toLowerCase().trim();
  const nCity = (criteria.city || '').toLowerCase().trim();
  return leads.find(l => {
    if (criteria.placeId && l.sourceProspectId === criteria.placeId) return true;
    if (nPhone && nPhone.length >= 7 && normPhone(l.phone) === nPhone) return true;
    if (nWeb && normUrl(l.website) === nWeb) return true;
    if (nName && l.companyName.toLowerCase().trim() === nName && (!nCity || (l.city || '').toLowerCase().trim() === nCity)) return true;
    return false;
  });
}

function findConflictsInList(
  appointments: AppointmentRecord[],
  date: string,
  startTime: string,
  endTime: string,
  timeZone: string,
  excludeId?: string
): AppointmentRecord[] {
  const reqStart = new Date(toIsoDateTime(date, startTime, timeZone)).getTime();
  const reqEnd = new Date(toIsoDateTime(date, endTime, timeZone)).getTime();
  return appointments.filter(a => {
    if (a.status !== 'SCHEDULED') return false;
    if (excludeId && a.id === excludeId) return false;
    const aStart = new Date(a.startDateTimeIso).getTime();
    const aEnd = new Date(a.endDateTimeIso).getTime();
    return reqStart < aEnd && reqEnd > aStart;
  });
}

// Enforce authentication & non-admin sliding rate-limit on all /api routes
router.use(requireAuth);
router.use(rateLimit({ windowMs: 60_000, maxRequests: 120, keyPrefix: 'api' }));

// Private Admin Analytics & Backup Routes (protected by requireAdmin inside adminRoutes)
router.use('/admin', adminRoutes);

// Session & Quota Status
router.get('/session', (req: Request, res: Response) => {
  const auth = req.auth!;
  return res.json({
    userId: auth.userId,
    isAnonymous: auth.isAnonymous,
    isAdmin: auth.isAdmin,
    limits: auth.isAdmin
      ? { unlimited: true }
      : {
          unlimited: false,
          maxSearchesPerDay: auth.isAnonymous
            ? parseInt(process.env.ANON_MAX_SEARCHES_PER_DAY || '1', 10)
            : parseInt(process.env.AUTH_MAX_SEARCHES_PER_DAY || '15', 10),
          maxTargetCount: auth.isAnonymous
            ? parseInt(process.env.ANON_MAX_TARGET_COUNT || '50', 10)
            : parseInt(process.env.AUTH_MAX_TARGET_COUNT || '250', 10)
        }
  });
});

// Visitor Activity Telemetry (Non-PII, sanitized)
router.post('/telemetry/event', async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const { sessionId, eventName, ...rest } = req.body || {};
    if (!sessionId || !eventName) {
      return res.status(400).json({ error: 'sessionId and eventName are required' });
    }
    await recordVisitorActivity(auth, { sessionId, eventName, ...rest });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

function validateCreateSearchRequest(req: Request, res: Response, next: any) {
  const { businessType, location } = req.body || {};
  if (!businessType || !String(businessType).trim() || !location || !String(location).trim()) {
    return res.status(400).json({ error: 'businessType and location are required' });
  }
  return next();
}

// Create a new search job & query plan preview
router.post('/searches', validateCreateSearchRequest, enforceSearchQuota, async (req: Request, res: Response) => {
  try {
    const { businessType, location, targetCount, mode } = req.body;
    
    if (!businessType || !location) {
      return res.status(400).json({ error: 'businessType and location are required' });
    }

    const tCount = parseInt(targetCount, 10) || 100;
    const searchId = `search_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const queryPlan = buildQueryPlan(location, businessType, tCount);
    const repo = getRepo(req);
    const settings = (repo ? await repo.getSettings().catch(() => null) : null) || db.getSettings();

    const newJob: SearchJob = {
      id: searchId,
      title: `${businessType} in ${location}`,
      businessType: businessType.trim(),
      location: location.trim(),
      targetCount: tCount,
      mode: mode || (settings.demoMode ? 'DEMO' : 'LIVE'),
      status: 'DRAFT',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      totalDiscovered: 0,
      uniqueBusinesses: 0,
      duplicatesRemoved: 0,
      websitesFound: 0,
      publicEmailsFound: 0,
      publicPhonesFound: 0,
      hotLeadsCount: 0,
      warmLeadsCount: 0,
      lowLeadsCount: 0,
      queryPlan
    };

    db.saveSearch(newJob);
    if (repo) {
      await repo.upsertSearch(newJob);
    }

    return res.status(201).json(newJob);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Start Search
router.post('/searches/:id/start', async (req: Request, res: Response) => {
  try {
    const searchId = req.params.id;
    const repo = getRepo(req);
    let search = db.getSearch(searchId);
    if (!search && repo) {
      const remote = await repo.getSearch(searchId);
      if (remote) {
        db.saveSearch(remote);
        search = remote;
      }
    }
    if (!search) return res.status(404).json({ error: 'Search not found' });

    // Protect free-tier 512MB RAM from excessive concurrent jobs (Admin is always unlimited)
    const maxConcurrent = parseInt(process.env.MAX_GLOBAL_CONCURRENT_JOBS || '2', 10);
    if (!req.auth?.isAdmin && orchestrator.getActiveJobCount() >= maxConcurrent) {
      return res.status(429).json({
        error: 'Server is currently running maximum concurrent searches. Please wait a minute and try again.'
      });
    }

    // Start background worker asynchronously
    orchestrator.startJob(searchId, repo || undefined);

    return res.json({ message: 'Search job started successfully', searchId });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Resume Interrupted / Paused / Stopped Search from Checkpoint
router.post('/searches/:id/resume', async (req: Request, res: Response) => {
  try {
    const searchId = req.params.id;
    const repo = getRepo(req);
    let search = db.getSearch(searchId);
    if (!search && repo) {
      const remote = await repo.getSearch(searchId);
      if (remote) {
        db.saveSearch(remote);
        const remoteBusinesses = await repo.getBusinesses(searchId);
        for (const b of remoteBusinesses) db.saveBusiness(b);
        search = remote;
      }
    }
    if (!search) return res.status(404).json({ error: 'Search not found' });

    if (search.status === 'RUNNING') {
      return res.json({ message: 'Search is already running', searchId });
    }
    if (search.status === 'COMPLETED') {
      return res.status(400).json({ error: 'Search is already completed' });
    }

    const maxConcurrent = parseInt(process.env.MAX_GLOBAL_CONCURRENT_JOBS || '2', 10);
    if (!req.auth?.isAdmin && orchestrator.getActiveJobCount() >= maxConcurrent) {
      return res.status(429).json({
        error: 'Server is currently busy with maximum concurrent searches. Please try again shortly.'
      });
    }

    orchestrator.startJob(searchId, repo || undefined);
    return res.json({
      message: 'Search resumed from checkpoint',
      searchId,
      completedQueries: search.queryPlan?.completedSearches || 0
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Stop Search
router.post('/searches/:id/stop', async (req: Request, res: Response) => {
  try {
    const searchId = req.params.id;
    const repo = getRepo(req);
    const search = db.getSearch(searchId) || (repo ? await repo.getSearch(searchId) : undefined);
    if (!search) return res.status(404).json({ error: 'Search not found' });

    // Try graceful stop via orchestrator (works when server did NOT restart mid-search)
    orchestrator.stopJob(searchId);

    // ALSO force-stop in DB immediately — covers the case where the server
    // restarted and the job is no longer in orchestrator's activeJobs memory.
    // This ensures the UI always reflects the true stopped state.
    if (search.status === 'RUNNING' || search.status === 'STOPPING') {
      db.updateSearchStatus(searchId, 'STOPPED', 'Search stopped by user');
      if (repo) {
        await repo.upsertSearch({
          ...search,
          status: 'STOPPED',
          completionReason: 'Search stopped by user',
          updatedAt: new Date().toISOString()
        });
      }
    }

    return res.json({ message: 'Search stopped', searchId });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// SSE Live Real-Time Event Stream Endpoint (with proxy-safe headers, ?after= replay & 15s heartbeat)
router.get('/searches/:id/events', async (req: Request, res: Response) => {
  const searchId = req.params.id;
  const afterRaw = req.query.after ?? req.headers['last-event-id'];
  const afterCount = afterRaw ? Math.max(0, parseInt(String(afterRaw), 10) || 0) : 0;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const repo = getRepo(req);
  const inMemoryEvents = db.getEvents(searchId);
  if (repo && inMemoryEvents.length === 0) {
    try {
      const remoteEvents = await repo.getSearchEventsAfter(searchId, afterCount);
      const seenIds = new Set<string>();
      for (let i = 0; i < remoteEvents.length; i++) {
        const r = remoteEvents[i];
        if (!r || seenIds.has(r.id)) continue;
        seenIds.add(r.id);
        const evt = {
          id: r.id,
          searchId: r.search_id,
          timestamp: r.timestamp,
          type: r.type,
          message: r.message,
          data: r.data || undefined
        };
        res.write(`id: ${r.seq || afterCount + i + 1}\ndata: ${JSON.stringify(evt)}\n\n`);
      }
    } catch (err: any) {
      console.warn('[SSE] Supabase event recovery warning:', err?.message);
    }
    registerSSEClient(searchId, res, Number.MAX_SAFE_INTEGER);
  } else {
    registerSSEClient(searchId, res, afterCount);
  }

  const heartbeat = setInterval(() => {
    try {
      res.write(':heartbeat\n\n');
    } catch {
      clearInterval(heartbeat);
    }
  }, 15000);

  req.on('close', () => {
    clearInterval(heartbeat);
    unregisterSSEClient(searchId, res);
  });
});

// Get all searches (history)
router.get('/searches', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    const searches = repo ? await repo.getSearches() : db.getAllSearches();
    return res.json(searches);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Delete ALL searches and historical data (Delete All)
router.delete('/searches', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    if (repo) {
      await repo.deleteAllSearches();
      return res.json({ message: 'All search history and prospect data deleted successfully' });
    }
    const result = db.clearAllData();
    return res.json({ message: 'All search history and prospect data deleted successfully', ...result });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Delete single search and associated prospects
router.delete('/searches/:id', async (req: Request, res: Response) => {
  try {
    const searchId = req.params.id;
    orchestrator.stopJob(searchId);
    const repo = getRepo(req);
    if (repo) {
      const deleted = await repo.deleteSearch(searchId);
      if (!deleted) return res.status(404).json({ error: 'Search not found' });
      return res.json({ message: 'Search and associated prospects deleted', searchId });
    }
    const deleted = db.deleteSearch(searchId);
    if (!deleted) {
      return res.status(404).json({ error: 'Search not found' });
    }
    return res.json({ message: 'Search and associated prospects deleted', searchId });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Get single search
router.get('/searches/:id', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    const search = repo
      ? (await repo.getSearch(req.params.id)) || db.getSearch(req.params.id)
      : db.getSearch(req.params.id);
    if (!search) return res.status(404).json({ error: 'Search not found' });
    return res.json(search);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Get prospects for a search
router.get('/searches/:id/prospects', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    const prospects = repo ? await repo.getBusinesses(req.params.id) : db.getBusinessesForSearch(req.params.id);
    return res.json(prospects);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Get all prospects across searches
router.get('/prospects', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    const all = repo ? await repo.getBusinesses() : db.getAllBusinesses();
    return res.json(all);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Get single prospect
router.get('/prospects/:id', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    const p = repo ? await repo.getBusiness(req.params.id) : db.getBusiness(req.params.id);
    if (!p) return res.status(404).json({ error: 'Prospect not found' });
    return res.json(p);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Export CSV
// Business Bulk Export Endpoint (Supports Excel .xlsx and CSV)
router.post('/exports', async (req: Request, res: Response) => {
  try {
    const { searchId, prospectIds, filterHotOnly, format = 'xlsx' } = req.body;
    const repo = getRepo(req);
    let list = repo ? await repo.getBusinesses(searchId) : db.getAllBusinesses();

    if (searchId) {
      list = list.filter(b => b.searchId === searchId);
    }
    if (prospectIds && Array.isArray(prospectIds) && prospectIds.length > 0) {
      list = list.filter(b => prospectIds.includes(b.id));
    }
    if (filterHotOnly) {
      list = list.filter(b => b.priority === 'HOT');
    }

    if (format === 'csv') {
      const headers = [
        'Business Name',
        'Category',
        'Address',
        'City',
        'State',
        'ZIP',
        'Phone',
        'Website',
        'Website Status',
        'Provider Profile',
        'Rating',
        'Review Count',
        'Website Score',
        'Opportunity Score',
        'Priority',
        'Google Mismatch',
        'Recommended Service',
        'Public Email',
        'Email Status',
        'MX Verified',
        'AI Summary',
        'Sales Angle',
        'Source',
        'Mode',
        'Retrieved At'
      ];

      const escapeCsv = (str: any) => {
        if (str === null || str === undefined) return '""';
        const s = String(str).replace(/"/g, '""');
        return `"${s}"`;
      };

      const rows = list.map(b => [
        escapeCsv(b.name),
        escapeCsv(b.category),
        escapeCsv(b.address),
        escapeCsv(b.city),
        escapeCsv(b.state),
        escapeCsv(b.zip),
        escapeCsv(b.phone),
        escapeCsv(b.website),
        escapeCsv(b.websiteStatus),
        escapeCsv(b.providerProfileUrl),
        escapeCsv(b.rating),
        escapeCsv(b.reviewCount),
        escapeCsv(b.websiteScore),
        escapeCsv(b.opportunityScore),
        escapeCsv(b.priority),
        escapeCsv(b.googleMismatchLevel),
        escapeCsv(b.recommendedService),
        escapeCsv(b.publicEmail),
        escapeCsv(b.emailStatus),
        escapeCsv(b.mxVerified ? 'YES' : 'NO'),
        escapeCsv(b.aiSummary),
        escapeCsv(b.salesAngle),
        escapeCsv(b.source),
        escapeCsv(b.mode),
        escapeCsv(b.firstSeenAt)
      ].join(','));

      const csvContent = [headers.join(','), ...rows].join('\n');

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="prospects_export_${Date.now()}.csv"`);
      return res.status(200).send(csvContent);
    }

    // Default to Excel XLSX Bulk Export
    const excelData = list.map(b => ({
      'Business Name': b.name || '',
      'Category': b.category || '',
      'Address': b.address || '',
      'City': b.city || '',
      'State': b.state || '',
      'ZIP': b.zip || '',
      'Phone Number': b.phone || '',
      'Website': b.website || '',
      'Website Status': b.websiteStatus || '',
      'Provider Profile': b.providerProfileUrl || '',
      'Rating': b.rating || 0,
      'Review Count': b.reviewCount || 0,
      'Website Score': b.websiteScore || 0,
      'Opportunity Score': b.opportunityScore || 0,
      'Priority': b.priority || '',
      'Google Mismatch Level': b.googleMismatchLevel || '',
      'Recommended Service': b.recommendedService || '',
      'Public Email': b.publicEmail || '',
      'Email Status': b.emailStatus || '',
      'MX Verified': b.mxVerified ? 'YES' : 'NO',
      'AI Summary': b.aiSummary || '',
      'Sales Angle': b.salesAngle || '',
      'Source Provider': b.source || '',
      'Data Mode': b.mode || '',
      'Retrieved At': b.firstSeenAt || ''
    }));

    const worksheet = XLSX.utils.json_to_sheet(excelData);

    // Column widths formatting
    worksheet['!cols'] = [
      { wch: 30 }, // Business Name
      { wch: 20 }, // Category
      { wch: 35 }, // Address
      { wch: 18 }, // City
      { wch: 8 },  // State
      { wch: 10 }, // ZIP
      { wch: 18 }, // Phone Number
      { wch: 30 }, // Website
      { wch: 15 }, // Website Status
      { wch: 30 }, // Provider Profile
      { wch: 10 }, // Rating
      { wch: 14 }, // Review Count
      { wch: 14 }, // Website Score
      { wch: 16 }, // Opportunity Score
      { wch: 12 }, // Priority
      { wch: 22 }, // Google Mismatch
      { wch: 25 }, // Recommended Service
      { wch: 28 }, // Public Email
      { wch: 15 }, // Email Status
      { wch: 12 }, // MX Verified
      { wch: 50 }, // AI Summary
      { wch: 50 }, // Sales Angle
      { wch: 18 }, // Source Provider
      { wch: 12 }, // Data Mode
      { wch: 22 }  // Retrieved At
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Prospects Intelligence');

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

    if (req.auth) {
      db.addExportLog({
        id: `exp_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        userId: req.auth.userId,
        format: format === 'csv' ? 'csv' : 'xlsx',
        source: searchId ? 'live_search' : 'prospects_directory',
        rowCount: list.length,
        createdAt: new Date().toISOString()
      });
      if (repo) {
        await repo.logExport(format === 'csv' ? 'csv' : 'xlsx', searchId ? 'live_search' : 'prospects_directory', list.length).catch(() => {});
      }
    }

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="prospects_bulk_export_${Date.now()}.xlsx"`);
    return res.status(200).send(buffer);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Settings API (Strictly Admin-Only — protects SMTP passwords & API keys)
router.get('/settings', requireAdmin, async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    const remote = repo ? await repo.getSettings().catch(() => null) : null;
    const s = remote ? { ...db.getSettings(), ...remote } : db.getSettings();
    return res.json(s);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/settings', requireAdmin, async (req: Request, res: Response) => {
  try {
    const updated = db.updateSettings(req.body);
    const repo = getRepo(req);
    if (repo) {
      await repo.upsertSettings(updated);
    }
    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ==========================================
// COLD CALLING CRM & LEAD MANAGEMENT ROUTES
// ==========================================

// Get All Leads (with optional search, status filtering, and sorting)
router.get('/leads', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    let leads = repo ? await repo.getLeads() : db.getAllLeads();
    const { status, search, sortBy, sortOrder } = req.query;

    if (status && typeof status === 'string' && status !== 'ALL') {
      leads = leads.filter(l => l.status === status);
    }

    if (search && typeof search === 'string') {
      const q = search.toLowerCase();
      leads = leads.filter(l => 
        (l.companyName && l.companyName.toLowerCase().includes(q)) ||
        (l.ownerName && l.ownerName.toLowerCase().includes(q)) ||
        (l.phone && l.phone.includes(q)) ||
        (l.website && l.website.toLowerCase().includes(q)) ||
        (l.city && l.city.toLowerCase().includes(q))
      );
    }

    if (sortBy && typeof sortBy === 'string') {
      const order = sortOrder === 'asc' ? 1 : -1;
      leads.sort((a: any, b: any) => {
        let valA = a[sortBy] || '';
        let valB = b[sortBy] || '';
        if (typeof valA === 'string') valA = valA.toLowerCase();
        if (typeof valB === 'string') valB = valB.toLowerCase();
        if (valA < valB) return -1 * order;
        if (valA > valB) return 1 * order;
        return 0;
      });
    }

    return res.json(leads);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Get Deleted Leads (Recycle Bin) - Placed before /leads/:id to avoid route collision
router.get('/leads/deleted', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    const deleted = repo ? await repo.getDeletedLeads() : db.getDeletedLeads();
    return res.json(deleted);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Restore All Deleted Leads
router.post('/leads/deleted/restore-all', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    if (repo) {
      const deleted = await repo.getDeletedLeads();
      const restoredLeads: LeadRecord[] = deleted.map(({ deletedAt, deletedReason, ...rest }) => ({
        ...(rest as LeadRecord),
        updatedAt: new Date().toISOString()
      }));
      await repo.upsertLeads(restoredLeads);
      await repo.emptyDeletedLeads();
      return res.json({ success: true, message: `${restoredLeads.length} leads restored to CRM`, restoredCount: restoredLeads.length });
    }
    const { restoredCount } = db.restoreAllDeletedLeads();
    return res.json({ success: true, message: `${restoredCount} leads restored to CRM`, restoredCount });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Empty Recycle Bin (Delete All Permanently)
router.delete('/leads/deleted/empty', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    if (repo) {
      const existing = await repo.getDeletedLeads();
      await repo.emptyDeletedLeads();
      return res.json({ success: true, message: `Recycle Bin emptied (${existing.length} leads permanently removed)`, purgedCount: existing.length });
    }
    const { purgedCount } = db.emptyRecycleBin();
    return res.json({ success: true, message: `Recycle Bin emptied (${purgedCount} leads permanently removed)`, purgedCount });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/leads/deleted/all', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    if (repo) {
      const existing = await repo.getDeletedLeads();
      await repo.emptyDeletedLeads();
      return res.json({ success: true, message: `Recycle Bin emptied (${existing.length} leads permanently removed)`, purgedCount: existing.length });
    }
    const { purgedCount } = db.emptyRecycleBin();
    return res.json({ success: true, message: `Recycle Bin emptied (${purgedCount} leads permanently removed)`, purgedCount });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Restore Single Lead from Recycle Bin
router.post('/leads/:id/restore', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    if (repo) {
      const del = await repo.getDeletedLead(req.params.id);
      if (!del) return res.status(404).json({ error: 'Deleted lead not found in Recycle Bin' });
      const { deletedAt, deletedReason, ...leadRest } = del;
      const restored: LeadRecord = { ...(leadRest as LeadRecord), updatedAt: new Date().toISOString() };
      await repo.upsertLead(restored);
      await repo.deleteDeletedLead(req.params.id);
      return res.json({ success: true, message: `Lead "${restored.companyName}" restored to CRM`, lead: restored });
    }
    const restored = db.restoreLead(req.params.id);
    if (!restored) return res.status(404).json({ error: 'Deleted lead not found in Recycle Bin' });
    return res.json({ success: true, message: `Lead "${restored.companyName}" restored to CRM`, lead: restored });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Permanently Delete Single Lead from Recycle Bin
router.delete('/leads/:id/permanent', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    if (repo) {
      const del = await repo.getDeletedLead(req.params.id);
      if (!del) return res.status(404).json({ error: 'Lead not found in Recycle Bin' });
      await repo.deleteDeletedLead(req.params.id);
      return res.json({ success: true, message: 'Lead permanently removed' });
    }
    const success = db.permanentlyDeleteLead(req.params.id);
    if (!success) return res.status(404).json({ error: 'Lead not found in Recycle Bin' });
    return res.json({ success: true, message: 'Lead permanently removed' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Delete All Duplicate Leads (Keeps 1 original of each lead, deletes only extra duplicates)
router.delete('/leads/duplicates', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    if (repo) {
      const all = await repo.getLeads();
      const seenPhones = new Set<string>();
      const seenWebs = new Set<string>();
      const seenNames = new Set<string>();
      const duplicateIds: string[] = [];
      for (const l of all) {
        const p = normPhone(l.phone);
        const w = normUrl(l.website);
        const n = `${l.companyName.toLowerCase().trim()}|${(l.city || '').toLowerCase().trim()}`;
        const isDup =
          (p.length >= 7 && seenPhones.has(p)) ||
          (w.length > 3 && seenWebs.has(w)) ||
          (l.companyName.trim().length > 0 && seenNames.has(n));
        if (isDup) {
          duplicateIds.push(l.id);
        } else {
          if (p.length >= 7) seenPhones.add(p);
          if (w.length > 3) seenWebs.add(w);
          if (l.companyName.trim().length > 0) seenNames.add(n);
        }
      }
      if (duplicateIds.length > 0) {
        await repo.deleteLeads(duplicateIds);
      }
      const remainingCount = all.length - duplicateIds.length;
      return res.json({
        success: true,
        removedCount: duplicateIds.length,
        remainingCount,
        message: `Removed ${duplicateIds.length} duplicate lead${duplicateIds.length === 1 ? '' : 's'} (kept originals safely).`
      });
    }
    const { removedCount, remainingCount } = db.deduplicateLeads();
    return res.json({
      success: true,
      removedCount,
      remainingCount,
      message: `Removed ${removedCount} duplicate lead${removedCount === 1 ? '' : 's'} (kept originals safely).`
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Delete All Leads (Soft Delete to Recycle Bin)
router.delete('/leads', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    if (repo) {
      const all = await repo.getLeads();
      const nowIso = new Date().toISOString();
      await repo.upsertDeletedLeads(all.map(l => ({ ...l, deletedAt: nowIso, deletedReason: 'Deleted all leads' })));
      await repo.deleteAllLeads();
      return res.json({ success: true, message: `All ${all.length} leads moved to Recycle Bin`, deletedCount: all.length });
    }
    const { deletedCount } = db.deleteAllLeads();
    return res.json({ success: true, message: `All ${deletedCount} leads moved to Recycle Bin`, deletedCount });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Bulk Delete Leads (Soft Delete to Recycle Bin)
router.post('/leads/bulk-delete', async (req: Request, res: Response) => {
  try {
    const { leadIds } = req.body;
    if (!Array.isArray(leadIds)) return res.status(400).json({ error: 'leadIds array required' });
    const repo = getRepo(req);
    if (repo) {
      const all = await repo.getLeads();
      const idSet = new Set(leadIds);
      const toDelete = all.filter(l => idSet.has(l.id));
      const nowIso = new Date().toISOString();
      if (toDelete.length > 0) {
        await repo.upsertDeletedLeads(toDelete.map(l => ({ ...l, deletedAt: nowIso, deletedReason: 'Bulk delete' })));
        await repo.deleteLeads(toDelete.map(l => l.id));
      }
      return res.json({ success: true, message: `${toDelete.length} leads moved to Recycle Bin`, deletedCount: toDelete.length });
    }
    let count = 0;
    for (const id of leadIds) {
      if (db.deleteLead(id)) count++;
    }
    return res.json({ success: true, message: `${count} leads moved to Recycle Bin`, deletedCount: count });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Create Lead (from discovered prospect or manual input, with deduplication)
router.post('/leads', async (req: Request, res: Response) => {
  try {
    const { 
      sourceProspectId,
      sourceSearchId,
      companyName, 
      ownerName, 
      phone, 
      website, 
      email, 
      address, 
      city, 
      state, 
      zip,
      rating,
      reviewCount,
      category,
      recommendedService,
      status,
      initialNote
    } = req.body;

    if (!companyName) {
      return res.status(400).json({ error: 'companyName is required' });
    }

    // Deduplication check
    const repo = getRepo(req);
    const existing = repo
      ? findExistingLeadInList(await repo.getLeads(), {
          placeId: sourceProspectId,
          phone,
          website,
          name: companyName,
          city: city || ''
        })
      : db.findExistingLead({
          placeId: sourceProspectId,
          phone,
          website,
          name: companyName,
          city: city || ''
        });

    if (existing) {
      return res.status(200).json({
        success: true,
        alreadyExists: true,
        message: `"${existing.companyName}" is already saved in your Leads CRM.`,
        lead: existing
      });
    }

    const leadId = `lead_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const nowIso = new Date().toISOString();

    const notes = [];
    if (initialNote && typeof initialNote === 'string' && initialNote.trim()) {
      notes.push({
        id: `note_${Date.now()}_init`,
        leadId,
        content: initialNote.trim(),
        author: 'System',
        createdAt: nowIso
      });
    }

    const newLead: LeadRecord = {
      id: leadId,
      sourceProspectId: sourceProspectId || undefined,
      sourceSearchId: sourceSearchId || undefined,
      companyName: companyName.trim(),
      ownerName: (ownerName && ownerName.trim()) || 'Unknown / Not Scraped',
      phone: phone || '',
      website: website || '',
      email: email || '',
      address: address || '',
      city: city || '',
      state: state || '',
      zip: zip || '',
      rating: typeof rating === 'number' ? rating : 0,
      reviewCount: typeof reviewCount === 'number' ? reviewCount : 0,
      category: category || '',
      recommendedService: recommendedService || '',
      status: (status as LeadStatus) || 'NEW',
      notes,
      activities: [
        {
          id: `act_${Date.now()}_init`,
          leadId,
          type: 'CREATED',
          description: sourceProspectId 
            ? `Lead imported from Prospects Directory discovery record` 
            : `Lead added manually to CRM`,
          timestamp: nowIso
        }
      ],
      callLogs: [],
      createdAt: nowIso,
      updatedAt: nowIso
    };

    if (repo) {
      await repo.upsertLead(newLead);
    } else {
      db.saveLead(newLead);
    }

    return res.status(201).json({
      success: true,
      alreadyExists: false,
      message: `"${newLead.companyName}" added to Leads CRM successfully!`,
      lead: newLead
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Get Single Lead (with associated reminders)
router.get('/leads/:id', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    const lead = repo ? await repo.getLead(req.params.id) : db.getLead(req.params.id);
    if (!lead) return res.status(404).json({ error: 'Lead not found' });

    const reminders = repo
      ? (await repo.getReminders()).filter(r => r.leadId === lead.id)
      : db.getRemindersForLead(lead.id);
    return res.json({ ...lead, reminders });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Update Lead Details
router.patch('/leads/:id', async (req: Request, res: Response) => {
  try {
    const leadId = req.params.id;
    const repo = getRepo(req);
    const existing = repo ? await repo.getLead(leadId) : db.getLead(leadId);
    if (!existing) return res.status(404).json({ error: 'Lead not found' });

    const allowedUpdates = [
      'companyName',
      'ownerName',
      'phone',
      'website',
      'email',
      'address',
      'city',
      'state',
      'zip',
      'category',
      'recommendedService',
      'isDialed',
      'dialedAt'
    ];

    const updates: Partial<LeadRecord> = {};
    for (const key of allowedUpdates) {
      if (req.body[key] !== undefined) {
        (updates as any)[key] = req.body[key];
      }
    }

    if (repo) {
      const nowIso = new Date().toISOString();
      const updated: LeadRecord = {
        ...existing,
        ...updates,
        activities: [
          {
            id: `act_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            leadId,
            type: 'UPDATED',
            description: 'Lead contact information was updated',
            timestamp: nowIso
          },
          ...(existing.activities || [])
        ],
        updatedAt: nowIso
      };
      await repo.upsertLead(updated);
      return res.json(updated);
    }

    const updated = db.updateLead(leadId, updates);
    db.addLeadActivity(leadId, {
      type: 'UPDATED',
      description: 'Lead contact information was updated'
    });

    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Mark Lead as Dialed (or toggle)
router.patch('/leads/:id/dialed', async (req: Request, res: Response) => {
  try {
    const { isDialed = true } = req.body;
    const repo = getRepo(req);
    if (repo) {
      const existing = await repo.getLead(req.params.id);
      if (!existing) return res.status(404).json({ error: 'Lead not found' });
      const nowIso = new Date().toISOString();
      const updated: LeadRecord = {
        ...existing,
        isDialed: Boolean(isDialed),
        dialedAt: isDialed ? nowIso : undefined,
        updatedAt: nowIso
      };
      await repo.upsertLead(updated);
      return res.json(updated);
    }
    const updated = db.markLeadDialed(req.params.id, Boolean(isDialed));
    if (!updated) return res.status(404).json({ error: 'Lead not found' });
    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Delete Lead (Soft Delete to Recycle Bin)
router.delete('/leads/:id', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    if (repo) {
      const existing = await repo.getLead(req.params.id);
      if (!existing) return res.status(404).json({ error: 'Lead not found' });
      await repo.upsertDeletedLead({
        ...existing,
        deletedAt: new Date().toISOString(),
        deletedReason: 'Deleted by user'
      });
      await repo.deleteLead(req.params.id);
      return res.json({ success: true, message: 'Lead moved to Recycle Bin' });
    }
    const success = db.deleteLead(req.params.id);
    if (!success) return res.status(404).json({ error: 'Lead not found' });
    return res.json({ success: true, message: 'Lead moved to Recycle Bin' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Update Lead Status (with DNC protection & auto-cancellation of reminders)
router.patch('/leads/:id/status', async (req: Request, res: Response) => {
  try {
    const { status, reason } = req.body;
    if (!status) return res.status(400).json({ error: 'status is required' });

    const repo = getRepo(req);
    if (repo) {
      const existing = await repo.getLead(req.params.id);
      if (!existing) return res.status(404).json({ error: 'Lead not found' });
      const nowIso = new Date().toISOString();
      const updated: LeadRecord = {
        ...existing,
        status: status as LeadStatus,
        activities: [
          {
            id: `act_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            leadId: existing.id,
            type: status === 'DNC' ? 'DNC_MARKED' : 'STATUS_CHANGE',
            description: reason || `Status updated from ${existing.status} to ${status}`,
            timestamp: nowIso
          },
          ...(existing.activities || [])
        ],
        updatedAt: nowIso
      };
      await repo.upsertLead(updated);
      if (status === 'DNC') {
        const rems = (await repo.getReminders()).filter(r => r.leadId === existing.id && r.status === 'PENDING');
        for (const r of rems) {
          await repo.upsertReminder({ ...r, status: 'CANCELED' });
        }
      }
      return res.json(updated);
    }

    const updated = db.updateLeadStatus(req.params.id, status as LeadStatus, reason);
    if (!updated) return res.status(404).json({ error: 'Lead not found' });

    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Add Note to Lead
router.post('/leads/:id/notes', async (req: Request, res: Response) => {
  try {
    const { content, author } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'content is required' });
    }

    const repo = getRepo(req);
    if (repo) {
      const existing = await repo.getLead(req.params.id);
      if (!existing) return res.status(404).json({ error: 'Lead not found' });
      const nowIso = new Date().toISOString();
      const note = {
        id: `note_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        leadId: existing.id,
        content: content.trim(),
        author: author || 'Sales Rep',
        createdAt: nowIso
      };
      const updated: LeadRecord = {
        ...existing,
        notes: [note, ...(existing.notes || [])],
        activities: [
          {
            id: `act_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            leadId: existing.id,
            type: 'NOTE_ADDED',
            description: 'Added CRM note',
            timestamp: nowIso
          },
          ...(existing.activities || [])
        ],
        updatedAt: nowIso
      };
      await repo.upsertLead(updated);
      return res.status(201).json(note);
    }

    const note = db.addLeadNote(req.params.id, content, author || 'Sales Rep');
    if (!note) return res.status(404).json({ error: 'Lead not found' });

    return res.status(201).json(note);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Edit Note
router.patch('/leads/:id/notes/:noteId', async (req: Request, res: Response) => {
  try {
    const { content } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'content is required' });
    }

    const repo = getRepo(req);
    if (repo) {
      const existing = await repo.getLead(req.params.id);
      if (!existing) return res.status(404).json({ error: 'Note or Lead not found' });
      const idx = (existing.notes || []).findIndex(n => n.id === req.params.noteId);
      if (idx < 0) return res.status(404).json({ error: 'Note or Lead not found' });
      const nowIso = new Date().toISOString();
      const updatedNotes = [...existing.notes];
      updatedNotes[idx] = { ...updatedNotes[idx], content: content.trim(), updatedAt: nowIso };
      await repo.upsertLead({ ...existing, notes: updatedNotes, updatedAt: nowIso });
      return res.json(updatedNotes[idx]);
    }

    const note = db.updateLeadNote(req.params.id, req.params.noteId, content);
    if (!note) return res.status(404).json({ error: 'Note or Lead not found' });

    return res.json(note);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Delete Note
router.delete('/leads/:id/notes/:noteId', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    if (repo) {
      const existing = await repo.getLead(req.params.id);
      if (!existing) return res.status(404).json({ error: 'Note or Lead not found' });
      const filtered = (existing.notes || []).filter(n => n.id !== req.params.noteId);
      if (filtered.length === (existing.notes || []).length) {
        return res.status(404).json({ error: 'Note or Lead not found' });
      }
      await repo.upsertLead({ ...existing, notes: filtered, updatedAt: new Date().toISOString() });
      return res.json({ success: true, message: 'Note deleted' });
    }

    const success = db.deleteLeadNote(req.params.id, req.params.noteId);
    if (!success) return res.status(404).json({ error: 'Note or Lead not found' });

    return res.json({ success: true, message: 'Note deleted' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Log a Cold Call
router.post('/leads/:id/calls', async (req: Request, res: Response) => {
  try {
    const { outcome, callDate, durationSeconds, notes, nextAction, callbackDate } = req.body;
    if (!outcome) {
      return res.status(400).json({ error: 'outcome is required' });
    }

    const repo = getRepo(req);
    if (repo) {
      const existing = await repo.getLead(req.params.id);
      if (!existing) return res.status(404).json({ error: 'Lead not found' });
      const nowIso = new Date().toISOString();
      const callLog = {
        id: `call_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        leadId: existing.id,
        outcome: outcome as CallOutcome,
        callDate: callDate || nowIso,
        durationSeconds: Number(durationSeconds) || 0,
        notes: notes || '',
        nextAction: nextAction || '',
        callbackDate: callbackDate || undefined,
        createdAt: nowIso
      };
      const updated: LeadRecord = {
        ...existing,
        isDialed: true,
        dialedAt: existing.dialedAt || nowIso,
        lastContactedAt: nowIso,
        callLogs: [callLog, ...(existing.callLogs || [])],
        activities: [
          {
            id: `act_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            leadId: existing.id,
            type: 'CALL_LOGGED',
            description: `Call logged: ${outcome}`,
            timestamp: nowIso
          },
          ...(existing.activities || [])
        ],
        updatedAt: nowIso
      };
      await repo.upsertLead(updated);
      return res.status(201).json({ callLog, lead: updated });
    }

    const callLog = db.logLeadCall(req.params.id, {
      outcome,
      callDate,
      durationSeconds: Number(durationSeconds) || 0,
      notes: notes || '',
      nextAction: nextAction || '',
      callbackDate: callbackDate || undefined
    });

    if (!callLog) return res.status(404).json({ error: 'Lead not found' });

    const updatedLead = db.getLead(req.params.id);
    return res.status(201).json({ callLog, lead: updatedLead });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Get Reminders
router.get('/reminders', async (req: Request, res: Response) => {
  try {
    const { leadId, status } = req.query;
    const repo = getRepo(req);
    let reminders = repo ? await repo.getReminders() : db.getAllReminders();
    if (leadId && typeof leadId === 'string') {
      reminders = reminders.filter(r => r.leadId === leadId);
    }

    if (status && typeof status === 'string' && status !== 'ALL') {
      reminders = reminders.filter(r => r.status === status);
    }

    return res.json(reminders);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Create or Update Follow-up Reminder (with deduplication & authoritative conflict checking)
router.post('/reminders', async (req: Request, res: Response) => {
  try {
    const { 
      id,
      leadId, 
      title, 
      description, 
      dueDate, 
      dueTime, 
      durationMinutes,
      timeZone = 'Asia/Karachi', 
      type = 'FOLLOW_UP', 
      emailNotification = true, 
      recipientEmail = 'devaliaizaz@gmail.com' 
    } = req.body;

    if (!leadId || !title || !dueDate || !dueTime) {
      return res.status(400).json({ error: 'leadId, title, dueDate, and dueTime are required' });
    }

    const repo = getRepo(req);
    const lead = repo ? await repo.getLead(leadId) : db.getLead(leadId);
    if (!lead) return res.status(404).json({ error: 'Associated lead not found' });

    // DNC Protection: Never allow scheduling follow-up for a Do Not Contact lead
    if (lead.status === 'DNC') {
      return res.status(400).json({ error: 'Cannot schedule follow-up for a Do Not Contact (DNC) lead.' });
    }

    // Format ISO timestamp correctly with user timezone
    const dueDateTimeIso = toIsoDateTime(dueDate, dueTime, timeZone);
    const dur = Number(durationMinutes) || 30;
    const endTime = calculateEndTime(dueTime, dur);

    if (repo) {
      const allReminders = await repo.getReminders();
      const pendingReminders = allReminders.filter(r => r.leadId === leadId && r.status === 'PENDING');
      let targetReminderId = id;
      if (!targetReminderId && pendingReminders.length > 0) {
        targetReminderId = pendingReminders[0].id;
      }

      const linkedApptId = targetReminderId ? `appt_${targetReminderId.replace('rem_', '')}` : undefined;
      const allAppointments = await repo.getAppointments();
      const conflicts = findConflictsInList(allAppointments, dueDate, dueTime, endTime, timeZone, linkedApptId);
      if (conflicts.length > 0) {
        return res.status(409).json({
          conflict: true,
          error: 'Meeting time already booked. You already have a meeting scheduled during this time.',
          conflicts: db.toConflictDetails(conflicts)
        });
      }

      const existingRem = targetReminderId ? allReminders.find(r => r.id === targetReminderId) : undefined;
      const savedReminder: ReminderRecord = existingRem
        ? {
            ...existingRem,
            title: title.trim(),
            description: description ? description.trim() : '',
            dueDate,
            dueTime,
            durationMinutes: dur,
            dueDateTimeIso,
            timeZone,
            type: (type as ReminderType) || 'FOLLOW_UP',
            emailNotification: emailNotification !== false,
            recipientEmail: recipientEmail.trim(),
            status: 'PENDING'
          }
        : {
            id: `rem_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            leadId,
            companyName: lead.companyName,
            contactName: lead.ownerName,
            phone: lead.phone,
            title: title.trim(),
            description: description ? description.trim() : '',
            dueDate,
            dueTime,
            durationMinutes: dur,
            dueDateTimeIso,
            timeZone: timeZone || 'Asia/Karachi',
            type: (type as ReminderType) || 'FOLLOW_UP',
            emailNotification: emailNotification !== false,
            recipientEmail: recipientEmail.trim() || 'devaliaizaz@gmail.com',
            status: 'PENDING',
            emailDeliveryStatus: 'NOT_ATTEMPTED',
            createdAt: new Date().toISOString()
          };

      await repo.upsertReminder(savedReminder);
      await repo.upsertLead({
        ...lead,
        nextFollowUpAt: dueDateTimeIso,
        nextFollowUpDate: dueDate,
        nextFollowUpTime: dueTime,
        nextFollowUpTimeZone: timeZone,
        updatedAt: new Date().toISOString()
      });
      return res.status(existingRem ? 200 : 201).json(savedReminder);
    }

    // Concurrency-safe atomic conflict check and reminder/appointment write
    const result = await db.runWithBookingLock(async () => {
      // Deduplication: check if an explicit id is given or if the lead already has a pending reminder
      const pendingReminders = db.getRemindersForLead(leadId).filter(r => r.status === 'PENDING');
      let targetReminderId = id;
      if (!targetReminderId && pendingReminders.length > 0) {
        targetReminderId = pendingReminders[0].id;
      }

      // If updating an existing reminder, exclude its linked appointment from conflict detection
      const linkedApptId = targetReminderId ? `appt_${targetReminderId.replace('rem_', '')}` : undefined;

      // CRITICAL FIX: Conflict check runs across ALL active scheduled appointments in the CRM
      const conflicts = db.findAppointmentConflicts(dueDate, dueTime, endTime, timeZone, linkedApptId);
      if (conflicts.length > 0) {
        return {
          conflict: true as const,
          conflicts: db.toConflictDetails(conflicts)
        };
      }

      if (targetReminderId && db.getReminder(targetReminderId)) {
        const updated = db.updateReminder(targetReminderId, {
          title: title.trim(),
          description: description ? description.trim() : '',
          dueDate,
          dueTime,
          durationMinutes: dur,
          dueDateTimeIso,
          timeZone,
          type: (type as ReminderType) || 'FOLLOW_UP',
          emailNotification: emailNotification !== false,
          recipientEmail: recipientEmail.trim(),
          status: 'PENDING'
        });
        return {
          conflict: false as const,
          isUpdate: true,
          saved: updated
        };
      }

      const newReminderId = `rem_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const newReminder: ReminderRecord = {
        id: newReminderId,
        leadId,
        companyName: lead.companyName,
        contactName: lead.ownerName,
        phone: lead.phone,
        title: title.trim(),
        description: description ? description.trim() : '',
        dueDate,
        dueTime,
        durationMinutes: dur,
        dueDateTimeIso,
        timeZone: timeZone || 'Asia/Karachi',
        type: (type as ReminderType) || 'FOLLOW_UP',
        emailNotification: emailNotification !== false,
        recipientEmail: recipientEmail.trim() || 'devaliaizaz@gmail.com',
        status: 'PENDING',
        emailDeliveryStatus: 'NOT_ATTEMPTED',
        createdAt: new Date().toISOString()
      };

      db.saveReminder(newReminder);
      return {
        conflict: false as const,
        isUpdate: false,
        saved: newReminder
      };
    });

    if (result.conflict) {
      return res.status(409).json({
        conflict: true,
        error: 'Meeting time already booked. You already have a meeting scheduled during this time.',
        conflicts: result.conflicts
      });
    }

    return res.status(result.isUpdate ? 200 : 201).json(result.saved);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Update Reminder
router.patch('/reminders/:id', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    const existing = repo ? await repo.getReminder(req.params.id) : db.getReminder(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Reminder not found' });

    const updates = { ...req.body };
    const tz = updates.timeZone || existing.timeZone || 'Asia/Karachi';
    const dDate = updates.dueDate || existing.dueDate;
    const dTime = updates.dueTime || existing.dueTime;
    const dur = Number(updates.durationMinutes) || 30;
    const endTime = calculateEndTime(dTime, dur);

    if (updates.dueDate || updates.dueTime || updates.timeZone) {
      updates.dueDateTimeIso = toIsoDateTime(dDate, dTime, tz);
    }

    if (repo) {
      if (updates.dueDate || updates.dueTime || updates.timeZone) {
        const linkedApptId = `appt_${req.params.id.replace('rem_', '')}`;
        const conflicts = findConflictsInList(await repo.getAppointments(), dDate, dTime, endTime, tz, linkedApptId);
        if (conflicts.length > 0) {
          return res.status(409).json({
            conflict: true,
            error: 'Meeting time already booked. You already have a meeting scheduled during this time.',
            conflicts: db.toConflictDetails(conflicts)
          });
        }
      }
      const updated = { ...existing, ...updates };
      await repo.upsertReminder(updated);
      return res.json(updated);
    }

    const result = await db.runWithBookingLock(async () => {
      if (updates.dueDate || updates.dueTime || updates.timeZone) {
        const linkedApptId = `appt_${req.params.id.replace('rem_', '')}`;
        const conflicts = db.findAppointmentConflicts(dDate, dTime, endTime, tz, linkedApptId);
        if (conflicts.length > 0) {
          return {
            conflict: true as const,
            conflicts: db.toConflictDetails(conflicts)
          };
        }
      }

      const updated = db.updateReminder(req.params.id, updates);
      return {
        conflict: false as const,
        updated
      };
    });

    if (result.conflict) {
      return res.status(409).json({
        conflict: true,
        error: 'Meeting time already booked. You already have a meeting scheduled during this time.',
        conflicts: result.conflicts
      });
    }

    if (!result.updated) return res.status(404).json({ error: 'Reminder not found' });

    return res.json(result.updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Delete Reminder
router.delete('/reminders/:id', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    if (repo) {
      const existing = await repo.getReminder(req.params.id);
      if (!existing) return res.status(404).json({ error: 'Reminder not found' });
      await repo.deleteReminder(req.params.id);
      return res.json({ success: true, message: 'Reminder deleted' });
    }
    const success = db.deleteReminder(req.params.id);
    if (!success) return res.status(404).json({ error: 'Reminder not found' });

    return res.json({ success: true, message: 'Reminder deleted' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Mark Reminder Completed
router.post('/reminders/:id/complete', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    if (repo) {
      const existing = await repo.getReminder(req.params.id);
      if (!existing) return res.status(404).json({ error: 'Reminder not found' });
      const completed: ReminderRecord = { ...existing, status: 'COMPLETED', completedAt: new Date().toISOString() };
      await repo.upsertReminder(completed);
      return res.json(completed);
    }
    const completed = db.completeReminder(req.params.id);
    if (!completed) return res.status(404).json({ error: 'Reminder not found' });

    return res.json(completed);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Test SMTP Email Dispatch on demand (Admin-Only)
router.post('/test-email', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { recipientEmail, smtpHost, smtpPort, smtpUser, smtpPass, smtpSecure } = req.body;
    const settings = db.getSettings();

    const host = smtpHost || process.env.SMTP_HOST || settings.smtpHost || 'smtp.gmail.com';
    const user = smtpUser || process.env.SMTP_USER || settings.smtpUser;
    const pass = smtpPass || process.env.SMTP_PASS || settings.smtpPass;
    const port = Number(smtpPort || process.env.SMTP_PORT || settings.smtpPort || 465);
    const secure = smtpSecure !== undefined ? Boolean(smtpSecure) : (port === 465);
    const targetRecipient = recipientEmail || 'devaliaizaz@gmail.com';

    if (!user || !pass) {
      return res.status(400).json({
        success: false,
        error: 'SMTP User (your email) and SMTP Password (or Gmail 16-character App Password) are required.'
      });
    }

    const nodemailer = (await import('nodemailer')).default;
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass }
    });

    // Verify SMTP connection
    await transporter.verify();

    // Send test email
    await transporter.sendMail({
      from: `"SalesPulse AI CRM" <${user}>`,
      to: targetRecipient,
      subject: '✅ [SalesPulse AI] Test Email Delivery Successful!',
      html: `
        <div style="font-family: Arial, sans-serif; background-color: #0b0f19; color: #f8fafc; padding: 28px; border-radius: 12px; max-width: 580px; border: 1px solid #1e293b;">
          <h2 style="color: #38bdf8; margin-top: 0;">🎉 SMTP Email Delivery Verified!</h2>
          <p style="color: #cbd5e1; font-size: 14px; line-height: 1.6;">
            Your SalesPulse AI Cold Calling CRM is now connected to your SMTP provider (<strong>${host}</strong>).
          </p>
          <div style="background-color: #0f172a; padding: 16px; border-radius: 8px; border: 1px solid #334155; margin: 16px 0;">
            <p style="margin: 0; color: #4ade80; font-weight: bold; font-size: 13px;">✓ Live Inbox Dispatch Active</p>
            <p style="margin: 4px 0 0 0; color: #94a3b8; font-size: 12px;">Recipient: ${targetRecipient}</p>
            <p style="margin: 4px 0 0 0; color: #94a3b8; font-size: 12px;">Timestamp: ${new Date().toLocaleString()} (Asia/Karachi)</p>
          </div>
          <p style="font-size: 11px; color: #64748b; margin-top: 24px;">
            Sent by SalesPulse AI Prospecting Engine &amp; Cold Calling CRM.
          </p>
        </div>
      `
    });

    return res.json({
      success: true,
      message: `Test email successfully delivered to ${targetRecipient} via ${host}!`
    });
  } catch (err: any) {
    console.error('SMTP test email error:', err);
    return res.status(500).json({
      success: false,
      error: err.message || 'SMTP connection failed'
    });
  }
});

// ================= APPOINTMENTS & CALENDAR ENDPOINTS =================

// List Appointments with Filters
router.get('/appointments', async (req: Request, res: Response) => {
  try {
    const { status, type, leadId, date, startDate, endDate, search, upcomingOnly } = req.query;
    const repo = getRepo(req);
    let appointments = repo ? await repo.getAppointments() : db.getAllAppointments();
    if (leadId && typeof leadId === 'string') {
      appointments = appointments.filter(a => a.leadId === leadId);
    }

    if (status && typeof status === 'string' && status !== 'ALL') {
      appointments = appointments.filter(a => a.status === status);
    }

    if (type && typeof type === 'string' && type !== 'ALL') {
      appointments = appointments.filter(a => a.type === type);
    }

    if (date && typeof date === 'string') {
      appointments = appointments.filter(a => a.date === date);
    }

    if (startDate && typeof startDate === 'string') {
      appointments = appointments.filter(a => a.date >= startDate);
    }

    if (endDate && typeof endDate === 'string') {
      appointments = appointments.filter(a => a.date <= endDate);
    }

    if (upcomingOnly === 'true') {
      const nowIso = new Date().toISOString();
      appointments = appointments.filter(a => a.status === 'SCHEDULED' && a.endDateTimeIso >= nowIso);
    }

    if (search && typeof search === 'string') {
      const q = search.toLowerCase().trim();
      appointments = appointments.filter(a =>
        a.title.toLowerCase().includes(q) ||
        a.clientName.toLowerCase().includes(q) ||
        (a.contactPerson && a.contactPerson.toLowerCase().includes(q)) ||
        (a.phone && a.phone.includes(q)) ||
        (a.email && a.email.toLowerCase().includes(q)) ||
        (a.description && a.description.toLowerCase().includes(q)) ||
        (a.internalNotes && a.internalNotes.toLowerCase().includes(q))
      );
    }

    return res.json(appointments);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Check Appointment Conflicts
router.post('/appointments/check-conflict', async (req: Request, res: Response) => {
  try {
    const { date, startTime, endTime, durationMinutes, timeZone, excludeAppointmentId } = req.body;
    if (!date || !startTime) {
      return res.status(400).json({ error: 'date and startTime are required' });
    }
    const dur = Number(durationMinutes) || 30;
    const computedEndTime = endTime || calculateEndTime(startTime, dur);
    const tz = timeZone || 'Asia/Karachi';

    const repo = getRepo(req);
    const conflicts = repo
      ? findConflictsInList(await repo.getAppointments(), date, startTime, computedEndTime, tz, excludeAppointmentId)
      : db.findAppointmentConflicts(date, startTime, computedEndTime, tz, excludeAppointmentId);
    return res.json({
      hasConflict: conflicts.length > 0,
      conflicts: db.toConflictDetails(conflicts)
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Create Appointment
router.post('/appointments', async (req: Request, res: Response) => {
  try {
    let {
      title,
      clientName,
      contactPerson,
      phone,
      email,
      website,
      leadId,
      type,
      date,
      startTime,
      durationMinutes,
      timeZone,
      locationOrLink,
      description,
      internalNotes,
      status,
      emailReminderOffsetMinutes,
      addToLeads
    } = req.body;

    if (!title || !clientName || !date || !startTime) {
      return res.status(400).json({ error: 'title, clientName, date, and startTime are required' });
    }

    const repo = getRepo(req);
    if (leadId) {
      const targetLead = repo ? await repo.getLead(leadId) : db.getLead(leadId);
      if (targetLead && targetLead.status === 'DNC') {
        return res.status(400).json({ error: 'Cannot schedule appointment for a Do Not Contact (DNC) lead.' });
      }
    }

    const tz = timeZone || 'Asia/Karachi';
    const dur = Number(durationMinutes) || 30;
    const endTime = calculateEndTime(startTime, dur);

    if (repo) {
      const conflicts = findConflictsInList(await repo.getAppointments(), date, startTime, endTime, tz);
      if (conflicts.length > 0) {
        return res.status(409).json({
          conflict: true,
          error: 'Meeting time already booked. You already have a meeting scheduled during this time.',
          conflicts: db.toConflictDetails(conflicts)
        });
      }

      if (addToLeads && !leadId) {
        const existing = findExistingLeadInList(await repo.getLeads(), {
          name: clientName,
          phone: phone || '',
          website: website || '',
          city: ''
        });
        if (existing) {
          leadId = existing.id;
        } else {
          const nowIso = new Date().toISOString();
          const newLeadId = `lead_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
          const createdLead: LeadRecord = {
            id: newLeadId,
            companyName: clientName.trim(),
            ownerName: (contactPerson && contactPerson.trim()) || clientName.trim(),
            phone: phone || '',
            website: website || '',
            email: email || '',
            address: locationOrLink && !locationOrLink.startsWith('http') ? locationOrLink : '',
            city: '',
            state: '',
            status: 'SCHEDULED',
            notes: description ? [{
              id: `note_${Date.now()}`,
              leadId: newLeadId,
              content: `Meeting scheduled: "${title}". ${description}`,
              author: 'Calendar Scheduler',
              createdAt: nowIso
            }] : [],
            activities: [{
              id: `act_${Date.now()}_init`,
              leadId: newLeadId,
              type: 'CREATED',
              description: `Lead created automatically while scheduling meeting "${title}"`,
              timestamp: nowIso
            }],
            callLogs: [],
            createdAt: nowIso,
            updatedAt: nowIso
          };
          await repo.upsertLead(createdLead);
          leadId = newLeadId;
        }
      }

      const startDateTimeIso = toIsoDateTime(date, startTime, tz);
      const endDateTimeIso = toIsoDateTime(date, endTime, tz);
      const apptId = `appt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const nowIso = new Date().toISOString();

      const newAppt: AppointmentRecord = {
        id: apptId,
        title: title.trim(),
        clientName: clientName.trim(),
        contactPerson: contactPerson?.trim() || undefined,
        phone: phone?.trim() || undefined,
        email: email?.trim() || undefined,
        website: website?.trim() || undefined,
        leadId: leadId || undefined,
        type: (type as AppointmentType) || 'CLIENT_MEETING',
        date,
        startTime,
        endTime,
        durationMinutes: dur,
        timeZone: tz,
        startDateTimeIso,
        endDateTimeIso,
        locationOrLink: locationOrLink?.trim() || undefined,
        description: description?.trim() || undefined,
        internalNotes: internalNotes?.trim() || undefined,
        status: (status as AppointmentStatus) || 'SCHEDULED',
        emailReminderOffsetMinutes: emailReminderOffsetMinutes !== undefined && emailReminderOffsetMinutes !== null
          ? Number(emailReminderOffsetMinutes)
          : 15,
        createdAt: nowIso,
        updatedAt: nowIso
      };

      await repo.upsertAppointment(newAppt);
      return res.status(201).json(newAppt);
    }

    // Concurrency-safe atomic conflict check and appointment creation
    const result = await db.runWithBookingLock(async () => {
      // 1. Check for conflicts
      const conflicts = db.findAppointmentConflicts(date, startTime, endTime, tz);
      if (conflicts.length > 0) {
        return {
          conflict: true as const,
          conflicts: db.toConflictDetails(conflicts)
        };
      }

      // If client requested to add this new client to Leads CRM:
      if (addToLeads && !leadId) {
        let existing = db.findExistingLead({
          name: clientName,
          phone: phone || '',
          website: website || '',
          city: ''
        });

        if (existing) {
          leadId = existing.id;
        } else {
          const nowIso = new Date().toISOString();
          const newLeadId = `lead_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
          const createdLead: LeadRecord = {
            id: newLeadId,
            companyName: clientName.trim(),
            ownerName: (contactPerson && contactPerson.trim()) || clientName.trim(),
            phone: phone || '',
            website: website || '',
            email: email || '',
            address: locationOrLink && !locationOrLink.startsWith('http') ? locationOrLink : '',
            city: '',
            state: '',
            status: 'SCHEDULED',
            notes: description ? [{
              id: `note_${Date.now()}`,
              leadId: newLeadId,
              content: `Meeting scheduled: "${title}". ${description}`,
              author: 'Calendar Scheduler',
              createdAt: nowIso
            }] : [],
            activities: [{
              id: `act_${Date.now()}_init`,
              leadId: newLeadId,
              type: 'CREATED',
              description: `Lead created automatically while scheduling meeting "${title}"`,
              timestamp: nowIso
            }],
            callLogs: [],
            createdAt: nowIso,
            updatedAt: nowIso
          };
          db.saveLead(createdLead);
          leadId = newLeadId;
        }
      }

      const startDateTimeIso = toIsoDateTime(date, startTime, tz);
      const endDateTimeIso = toIsoDateTime(date, endTime, tz);
      const apptId = `appt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const nowIso = new Date().toISOString();

      const newAppt: AppointmentRecord = {
        id: apptId,
        title: title.trim(),
        clientName: clientName.trim(),
        contactPerson: contactPerson?.trim() || undefined,
        phone: phone?.trim() || undefined,
        email: email?.trim() || undefined,
        website: website?.trim() || undefined,
        leadId: leadId || undefined,
        type: (type as AppointmentType) || 'CLIENT_MEETING',
        date,
        startTime,
        endTime,
        durationMinutes: dur,
        timeZone: tz,
        startDateTimeIso,
        endDateTimeIso,
        locationOrLink: locationOrLink?.trim() || undefined,
        description: description?.trim() || undefined,
        internalNotes: internalNotes?.trim() || undefined,
        status: (status as AppointmentStatus) || 'SCHEDULED',
        emailReminderOffsetMinutes: emailReminderOffsetMinutes !== undefined && emailReminderOffsetMinutes !== null
          ? Number(emailReminderOffsetMinutes)
          : 15,
        createdAt: nowIso,
        updatedAt: nowIso
      };

      const saved = db.saveAppointment(newAppt);
      return {
        conflict: false as const,
        saved
      };
    });

    if (result.conflict) {
      return res.status(409).json({
        conflict: true,
        error: 'Meeting time already booked. You already have a meeting scheduled during this time.',
        conflicts: result.conflicts
      });
    }

    return res.status(201).json(result.saved);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Get Appointment by ID
router.get('/appointments/:id', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    const appt = repo ? await repo.getAppointment(req.params.id) : db.getAppointment(req.params.id);
    if (!appt) return res.status(404).json({ error: 'Appointment not found' });
    return res.json(appt);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Update Appointment
router.patch('/appointments/:id', async (req: Request, res: Response) => {
  try {
    const apptId = req.params.id;
    const repo = getRepo(req);
    const existing = repo ? await repo.getAppointment(apptId) : db.getAppointment(apptId);
    if (!existing) return res.status(404).json({ error: 'Appointment not found' });

    const updates = { ...req.body };
    const tz = updates.timeZone || existing.timeZone || 'Asia/Karachi';
    const date = updates.date || existing.date;
    const startTime = updates.startTime || existing.startTime;
    const dur = updates.durationMinutes !== undefined ? Number(updates.durationMinutes) : existing.durationMinutes;
    const computedEndTime = calculateEndTime(startTime, dur);

    if (repo) {
      const targetStatus = updates.status || existing.status;
      if (
        targetStatus === 'SCHEDULED' &&
        (updates.date || updates.startTime || updates.durationMinutes || updates.timeZone)
      ) {
        const conflicts = findConflictsInList(await repo.getAppointments(), date, startTime, computedEndTime, tz, apptId);
        if (conflicts.length > 0) {
          return res.status(409).json({
            conflict: true,
            error: 'Meeting time already booked. You already have a meeting scheduled during this time.',
            conflicts: db.toConflictDetails(conflicts)
          });
        }
      }

      if (updates.date || updates.startTime || updates.durationMinutes || updates.timeZone) {
        updates.endTime = computedEndTime;
        updates.startDateTimeIso = toIsoDateTime(date, startTime, tz);
        updates.endDateTimeIso = toIsoDateTime(date, computedEndTime, tz);
        updates.durationMinutes = dur;
        updates.timeZone = tz;
      }

      const updated: AppointmentRecord = {
        ...existing,
        ...updates,
        updatedAt: new Date().toISOString()
      };
      await repo.upsertAppointment(updated);
      return res.json(updated);
    }

    const result = await db.runWithBookingLock(async () => {
      const targetStatus = updates.status || existing.status;
      if (
        targetStatus === 'SCHEDULED' &&
        (updates.date || updates.startTime || updates.durationMinutes || updates.timeZone)
      ) {
        const conflicts = db.findAppointmentConflicts(date, startTime, computedEndTime, tz, apptId);
        if (conflicts.length > 0) {
          return {
            conflict: true as const,
            conflicts: db.toConflictDetails(conflicts)
          };
        }
      }

      if (updates.date || updates.startTime || updates.durationMinutes || updates.timeZone) {
        updates.endTime = computedEndTime;
        updates.startDateTimeIso = toIsoDateTime(date, startTime, tz);
        updates.endDateTimeIso = toIsoDateTime(date, computedEndTime, tz);
        updates.durationMinutes = dur;
        updates.timeZone = tz;
      }

      const updated = db.updateAppointment(apptId, updates);
      return {
        conflict: false as const,
        updated
      };
    });

    if (result.conflict) {
      return res.status(409).json({
        conflict: true,
        error: 'Meeting time already booked. You already have a meeting scheduled during this time.',
        conflicts: result.conflicts
      });
    }

    return res.json(result.updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Delete Appointment
router.delete('/appointments/:id', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    if (repo) {
      const existing = await repo.getAppointment(req.params.id);
      if (!existing) return res.status(404).json({ error: 'Appointment not found' });
      await repo.deleteAppointment(req.params.id);
      return res.json({ success: true, id: req.params.id });
    }
    const deleted = db.deleteAppointment(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Appointment not found' });
    return res.json({ success: true, id: req.params.id });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Update Status (Complete, Cancel, No-Show)
router.patch('/appointments/:id/status', async (req: Request, res: Response) => {
  try {
    const { status, outcomeNotes } = req.body;
    if (!status) return res.status(400).json({ error: 'status is required' });

    const repo = getRepo(req);
    if (repo) {
      const existing = await repo.getAppointment(req.params.id);
      if (!existing) return res.status(404).json({ error: 'Appointment not found' });
      const nowIso = new Date().toISOString();
      const updated: AppointmentRecord = {
        ...existing,
        status: status as AppointmentStatus,
        outcomeNotes: outcomeNotes !== undefined ? outcomeNotes : existing.outcomeNotes,
        completedAt: status === 'COMPLETED' ? nowIso : existing.completedAt,
        cancelledAt: status === 'CANCELLED' ? nowIso : existing.cancelledAt,
        updatedAt: nowIso
      };
      await repo.upsertAppointment(updated);
      return res.json(updated);
    }

    const updated = db.updateAppointmentStatus(req.params.id, status as AppointmentStatus, outcomeNotes);
    if (!updated) return res.status(404).json({ error: 'Appointment not found' });

    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Reschedule Appointment
router.post('/appointments/:id/reschedule', async (req: Request, res: Response) => {
  try {
    const apptId = req.params.id;
    const repo = getRepo(req);
    const existing = repo ? await repo.getAppointment(apptId) : db.getAppointment(apptId);
    if (!existing) return res.status(404).json({ error: 'Appointment not found' });

    const { date, startTime, durationMinutes } = req.body;
    if (!date || !startTime) {
      return res.status(400).json({ error: 'date and startTime are required' });
    }

    const dur = Number(durationMinutes) || existing.durationMinutes || 30;
    const computedEndTime = calculateEndTime(startTime, dur);
    const tz = existing.timeZone || 'Asia/Karachi';

    if (repo) {
      const conflicts = findConflictsInList(await repo.getAppointments(), date, startTime, computedEndTime, tz, apptId);
      if (conflicts.length > 0) {
        return res.status(409).json({
          conflict: true,
          error: 'Meeting time already booked. You already have a meeting scheduled during this time.',
          conflicts: db.toConflictDetails(conflicts)
        });
      }
      const updated: AppointmentRecord = {
        ...existing,
        date,
        startTime,
        endTime: computedEndTime,
        durationMinutes: dur,
        startDateTimeIso: toIsoDateTime(date, startTime, tz),
        endDateTimeIso: toIsoDateTime(date, computedEndTime, tz),
        status: 'SCHEDULED',
        updatedAt: new Date().toISOString()
      };
      await repo.upsertAppointment(updated);
      return res.json(updated);
    }

    const result = await db.runWithBookingLock(async () => {
      const conflicts = db.findAppointmentConflicts(date, startTime, computedEndTime, tz, apptId);
      if (conflicts.length > 0) {
        return {
          conflict: true as const,
          conflicts: db.toConflictDetails(conflicts)
        };
      }

      const updated = db.rescheduleAppointment(apptId, date, startTime, dur);
      return {
        conflict: false as const,
        updated
      };
    });

    if (result.conflict) {
      return res.status(409).json({
        conflict: true,
        error: 'Meeting time already booked. You already have a meeting scheduled during this time.',
        conflicts: result.conflicts
      });
    }

    return res.json(result.updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ==========================================
// EXCEL / MANUAL LEADS ROUTES (SEPARATE TAB)
// ==========================================

// Get all Excel Leads
router.get('/excel-leads', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    const list = repo ? await repo.getExcelLeads() : db.getAllExcelLeads();
    return res.json(list);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Bulk import Excel Leads
router.post('/excel-leads/import', async (req: Request, res: Response) => {
  try {
    const { rows, sourceFile, skipDuplicates = true } = req.body;
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: 'rows array is required and cannot be empty' });
    }

    const nowIso = new Date().toISOString();
    const prepared: ExcelLeadRecord[] = [];

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || {};
      const businessName = String(r.businessName || '').trim();
      const founderName = String(r.founderName || '').trim();
      const website = String(r.website || '').trim();
      const phone = String(r.phone || '').trim();
      const email = String(r.email || '').trim();

      // Skip completely empty rows
      if (!businessName && !founderName && !phone && !email && !website) {
        continue;
      }

      prepared.push({
        id: `xlead_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 6)}`,
        businessName: businessName || founderName || 'Unnamed Business',
        founderName: founderName || '',
        website,
        phone,
        email,
        city: r.city ? String(r.city).trim() : '',
        category: r.category ? String(r.category).trim() : '',
        notes: r.notes ? String(r.notes).trim() : '',
        sourceFile: sourceFile ? String(sourceFile) : 'Excel Upload',
        status: (r.status as LeadStatus) || 'NEW',
        isDialed: false,
        createdAt: nowIso,
        updatedAt: nowIso
      });
    }

    if (prepared.length === 0) {
      return res.status(400).json({ error: 'No valid lead rows found in uploaded data' });
    }

    const repo = getRepo(req);
    if (repo) {
      const existing = await repo.getExcelLeads();
      const seenPhones = new Set(existing.map(l => normPhone(l.phone)).filter(p => p.length >= 7));
      const seenEmails = new Set(existing.map(l => (l.email || '').toLowerCase().trim()).filter(Boolean));
      const seenNames = new Set(existing.map(l => `${l.businessName.toLowerCase().trim()}|${(l.city || '').toLowerCase().trim()}`));
      const toAdd: ExcelLeadRecord[] = [];
      let skippedCount = 0;

      for (const item of prepared) {
        const p = normPhone(item.phone);
        const e = (item.email || '').toLowerCase().trim();
        const n = `${item.businessName.toLowerCase().trim()}|${(item.city || '').toLowerCase().trim()}`;
        const isDup =
          (p.length >= 7 && seenPhones.has(p)) ||
          (e.length > 3 && seenEmails.has(e)) ||
          seenNames.has(n);
        if (skipDuplicates && isDup) {
          skippedCount++;
          continue;
        }
        toAdd.push(item);
        if (p.length >= 7) seenPhones.add(p);
        if (e.length > 3) seenEmails.add(e);
        seenNames.add(n);
      }

      await repo.upsertExcelLeads(toAdd);
      return res.status(201).json({
        success: true,
        addedCount: toAdd.length,
        skippedCount,
        leads: toAdd,
        message: `Imported ${toAdd.length} leads from Excel${skippedCount > 0 ? ` (${skippedCount} duplicates skipped)` : ''}.`
      });
    }

    const { added, skippedCount } = db.bulkCreateExcelLeads(prepared, Boolean(skipDuplicates));
    return res.status(201).json({
      success: true,
      addedCount: added.length,
      skippedCount,
      leads: added,
      message: `Imported ${added.length} leads from Excel${skippedCount > 0 ? ` (${skippedCount} duplicates skipped)` : ''}.`
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Create single Excel Lead manually
router.post('/excel-leads', async (req: Request, res: Response) => {
  try {
    const { businessName, founderName, website, phone, email, city, category, notes, status } = req.body;
    if (!businessName && !founderName && !phone && !email) {
      return res.status(400).json({ error: 'At least Business Name, Founder Name, Phone, or Email is required' });
    }

    const nowIso = new Date().toISOString();
    const record: ExcelLeadRecord = {
      id: `xlead_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      businessName: String(businessName || founderName || 'Unnamed Business').trim(),
      founderName: String(founderName || '').trim(),
      website: String(website || '').trim(),
      phone: String(phone || '').trim(),
      email: String(email || '').trim(),
      city: city ? String(city).trim() : '',
      category: category ? String(category).trim() : '',
      notes: notes ? String(notes).trim() : '',
      sourceFile: 'Manual Entry',
      status: (status as LeadStatus) || 'NEW',
      isDialed: false,
      createdAt: nowIso,
      updatedAt: nowIso
    };

    const repo = getRepo(req);
    if (repo) {
      await repo.upsertExcelLead(record);
    } else {
      db.createExcelLead(record);
    }
    return res.status(201).json({ success: true, lead: record });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Update Excel Lead
router.patch('/excel-leads/:id', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    const existing = repo ? await repo.getExcelLead(req.params.id) : db.getExcelLead(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Excel lead not found' });

    const allowed = ['businessName', 'founderName', 'website', 'phone', 'email', 'city', 'category', 'notes', 'status', 'isDialed', 'dialedAt'];
    const updates: Partial<ExcelLeadRecord> = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        (updates as any)[key] = req.body[key];
      }
    }

    if (repo) {
      const updated: ExcelLeadRecord = { ...existing, ...updates, updatedAt: new Date().toISOString() };
      await repo.upsertExcelLead(updated);
      return res.json(updated);
    }

    const updated = db.updateExcelLead(req.params.id, updates);
    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Mark Excel Lead as Dialed / Undialed
router.patch('/excel-leads/:id/dialed', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    const existing = repo ? await repo.getExcelLead(req.params.id) : db.getExcelLead(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Excel lead not found' });

    const isDialed = req.body.isDialed !== undefined ? Boolean(req.body.isDialed) : true;
    const dialedAt = isDialed ? new Date().toISOString() : undefined;
    if (repo) {
      const updated: ExcelLeadRecord = { ...existing, isDialed, dialedAt, updatedAt: new Date().toISOString() };
      await repo.upsertExcelLead(updated);
      return res.json(updated);
    }
    const updated = db.updateExcelLead(req.params.id, {
      isDialed,
      dialedAt
    });
    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

function pushExcelLeadToCrm(xLead: ExcelLeadRecord): { alreadyExists: boolean; lead: LeadRecord } {
  const existingCrm = db.findExistingLead({
    phone: xLead.phone,
    website: xLead.website,
    name: xLead.businessName,
    city: xLead.city || ''
  });

  if (existingCrm) {
    db.updateExcelLead(xLead.id, { movedToCrmLeadId: existingCrm.id });
    return { alreadyExists: true, lead: existingCrm };
  }

  const nowIso = new Date().toISOString();
  const leadId = `lead_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const newCrmLead: LeadRecord = {
    id: leadId,
    companyName: xLead.businessName,
    ownerName: xLead.founderName || 'Unknown / Not Scraped',
    phone: xLead.phone || '',
    website: xLead.website || '',
    email: xLead.email || '',
    address: xLead.city || '',
    city: xLead.city || '',
    state: '',
    category: xLead.category || 'Excel Import',
    status: xLead.status || 'NEW',
    isDialed: xLead.isDialed,
    dialedAt: xLead.dialedAt,
    notes: xLead.notes ? [{
      id: `note_${Date.now()}_init`,
      leadId,
      content: xLead.notes,
      author: 'Excel Import',
      createdAt: nowIso
    }] : [],
    activities: [{
      id: `act_${Date.now()}_init`,
      leadId,
      type: 'CREATED',
      description: `Imported from Excel Leads (${xLead.sourceFile || 'Manual Upload'})`,
      timestamp: nowIso
    }],
    callLogs: [],
    createdAt: nowIso,
    updatedAt: nowIso
  };

  db.saveLead(newCrmLead);
  db.updateExcelLead(xLead.id, { movedToCrmLeadId: leadId });
  return { alreadyExists: false, lead: newCrmLead };
}

async function pushExcelLeadToCrmAsync(
  xLead: ExcelLeadRecord,
  repo: UserScopedSupabaseRepo | null,
  crmLeadsCache?: LeadRecord[]
): Promise<{ alreadyExists: boolean; lead: LeadRecord }> {
  if (!repo) {
    return pushExcelLeadToCrm(xLead);
  }
  const crmLeads = crmLeadsCache || (await repo.getLeads());
  const existingCrm = findExistingLeadInList(crmLeads, {
    phone: xLead.phone,
    website: xLead.website,
    name: xLead.businessName,
    city: xLead.city || ''
  });
  if (existingCrm) {
    await repo.upsertExcelLead({ ...xLead, movedToCrmLeadId: existingCrm.id, updatedAt: new Date().toISOString() });
    return { alreadyExists: true, lead: existingCrm };
  }

  const nowIso = new Date().toISOString();
  const leadId = `lead_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const newCrmLead: LeadRecord = {
    id: leadId,
    companyName: xLead.businessName,
    ownerName: xLead.founderName || 'Unknown / Not Scraped',
    phone: xLead.phone || '',
    website: xLead.website || '',
    email: xLead.email || '',
    address: xLead.city || '',
    city: xLead.city || '',
    state: '',
    category: xLead.category || 'Excel Import',
    status: xLead.status || 'NEW',
    isDialed: xLead.isDialed,
    dialedAt: xLead.dialedAt,
    notes: xLead.notes ? [{
      id: `note_${Date.now()}_init`,
      leadId,
      content: xLead.notes,
      author: 'Excel Import',
      createdAt: nowIso
    }] : [],
    activities: [{
      id: `act_${Date.now()}_init`,
      leadId,
      type: 'CREATED',
      description: `Imported from Excel Leads (${xLead.sourceFile || 'Manual Upload'})`,
      timestamp: nowIso
    }],
    callLogs: [],
    createdAt: nowIso,
    updatedAt: nowIso
  };
  await repo.upsertLead(newCrmLead);
  if (crmLeadsCache) crmLeadsCache.push(newCrmLead);
  await repo.upsertExcelLead({ ...xLead, movedToCrmLeadId: leadId, updatedAt: nowIso });
  return { alreadyExists: false, lead: newCrmLead };
}

// Push ALL Excel Leads into the Main Leads CRM (with automatic deduplication)
router.post('/excel-leads/move-all-to-crm', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    const allExcel = repo ? await repo.getExcelLeads() : db.getAllExcelLeads();
    const crmCache = repo ? await repo.getLeads() : undefined;
    let addedCount = 0;
    let skippedCount = 0;

    for (const xLead of allExcel) {
      const result = await pushExcelLeadToCrmAsync(xLead, repo, crmCache);
      if (result.alreadyExists) skippedCount++;
      else addedCount++;
    }

    return res.json({
      success: true,
      addedCount,
      skippedCount,
      message: `Sent ${addedCount} leads to Leads CRM${skippedCount > 0 ? ` (${skippedCount} already in CRM skipped)` : ''}.`
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Copy / Push an Excel Lead into the Main Leads CRM
router.post('/excel-leads/:id/move-to-crm', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    const xLead = repo ? await repo.getExcelLead(req.params.id) : db.getExcelLead(req.params.id);
    if (!xLead) return res.status(404).json({ error: 'Excel lead not found' });

    const result = await pushExcelLeadToCrmAsync(xLead, repo);
    return res.status(result.alreadyExists ? 200 : 201).json({
      success: true,
      alreadyExists: result.alreadyExists,
      message: result.alreadyExists
        ? `"${result.lead.companyName}" is already in Leads CRM.`
        : `"${result.lead.companyName}" added to Main Leads CRM!`,
      lead: result.lead
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Find Website from Google My Business (GMB) / Web Search for an Excel Lead
router.post('/excel-leads/:id/find-website', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    const xLead = repo ? await repo.getExcelLead(req.params.id) : db.getExcelLead(req.params.id);
    if (!xLead) return res.status(404).json({ error: 'Excel lead not found' });

    if (xLead.website && xLead.website.trim().length > 4) {
      return res.json({ success: true, found: true, alreadyHadWebsite: true, source: 'Existing', lead: xLead });
    }

    const cleanSearchName = (xLead.businessName || '').trim();
    if (!cleanSearchName) {
      return res.json({ success: true, found: false, source: 'No Business Name', lead: xLead });
    }

    const normPhone = (p?: string) => {
      const d = (p || '').replace(/\D/g, '');
      return d.length >= 10 ? d.slice(-10) : (d.length >= 7 ? d : '');
    };
    const normName = (n?: string) => (n || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    const targetPhone = normPhone(xLead.phone);
    const targetName = normName(cleanSearchName);
    const targetTokens = targetName.split(' ').filter(w => w.length >= 2);
    const cleanLocation = (xLead.city || '').replace(/#\s*[a-z0-9-]+/gi, '').replace(/\s+/g, ' ').trim();

    const scoreCandidate = (c: any) => {
      const cPhone = normPhone(c.phone);
      const cName = normName(c.name);
      const cWebsite = c.website && isOfficialWebsite(c.website) ? c.website : '';

      // Prevent false match when both have valid phone numbers that clearly differ
      if (targetPhone && cPhone && targetPhone !== cPhone && cName !== targetName) {
        return { score: -1, cWebsite };
      }

      let score = 0;
      if (targetPhone && cPhone && targetPhone === cPhone) {
        score += 120;
      }
      if (cName === targetName) {
        score += 65;
      } else if (cName.includes(targetName) || targetName.includes(cName)) {
        score += 40;
      } else if (targetTokens.length > 0) {
        const matchedWords = targetTokens.filter(t => cName.includes(t)).length;
        const ratio = matchedWords / targetTokens.length;
        if (ratio >= 0.5) {
          score += Math.round(ratio * 30);
        }
      }

      if (cWebsite) score += 15;
      return { score, cWebsite };
    };

    const gmb = new GoogleMapsFreeProvider();
    let bestWebsite = '';
    let bestPhone = '';
    let bestCity = '';
    let matchedSource = '';
    let bestScore = -1;

    // Build ordered query attempts: 1) Name + City/Address, 2) Clean Name alone, 3) Phone number
    const strippedLegalName = cleanSearchName
      .replace(/\b(llc|inc|ltd|corp|pllc|pc|co)\b\.?/gi, '')
      .replace(/\|.*$/, '')
      .replace(/\s+/g, ' ')
      .trim();

    const queryAttempts: Array<{ query: string; location: string }> = [];
    if (cleanLocation) {
      queryAttempts.push({ query: `${cleanSearchName} ${cleanLocation}`, location: cleanLocation });
    }
    queryAttempts.push({ query: cleanSearchName, location: '' });
    if (strippedLegalName && strippedLegalName.toLowerCase() !== cleanSearchName.toLowerCase()) {
      queryAttempts.push({ query: strippedLegalName, location: cleanLocation });
    }
    if (xLead.phone && targetPhone.length >= 7) {
      queryAttempts.push({ query: xLead.phone.trim(), location: '' });
    }

    for (const attempt of queryAttempts) {
      const gmbRes = await gmb.searchBusinesses({
        query: attempt.query,
        location: attempt.location,
        businessType: xLead.category || cleanSearchName,
        maxResults: 20
      });

      for (const c of (gmbRes.businesses || [])) {
        const { score, cWebsite } = scoreCandidate(c);
        if (score >= 30 && score > bestScore) {
          bestScore = score;
          bestWebsite = cWebsite;
          bestPhone = c.phone || '';
          bestCity = c.city || '';
          matchedSource = 'Google Maps (GMB)';
        }
      }

      // Stop early as soon as we found a confident match WITH an official website
      if (bestWebsite && bestScore >= 45) {
        break;
      }
    }

    // Strip UTM tracking noise if present
    if (bestWebsite) {
      try {
        const u = new URL(bestWebsite);
        ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].forEach(k => u.searchParams.delete(k));
        bestWebsite = u.toString();
      } catch { /* keep as-is */ }
    }

    // Fallback: DuckDuckGo official website search if GMB didn't return a website
    if (!bestWebsite) {
      const settings = db.getSettings();
      const enriched = await enrichBusiness({
        businessName: cleanSearchName,
        city: xLead.city || '',
        state: '',
        existingPhone: xLead.phone || '',
        existingWebsite: '',
        existingRating: 0,
        existingReviewCount: 0,
        googleApiKey: settings.googleMapsApiKey || ''
      });
      if (enriched.website && isOfficialWebsite(enriched.website)) {
        bestWebsite = enriched.website;
        matchedSource = 'Web Search Fallback';
      }
      if (!bestPhone && enriched.phone) bestPhone = enriched.phone;
    }

    const updates: Partial<ExcelLeadRecord> = {};
    if (bestWebsite) updates.website = bestWebsite;
    if (!xLead.phone && bestPhone) updates.phone = bestPhone;
    if (!xLead.city && bestCity) updates.city = bestCity;

    let updated = xLead;
    if (Object.keys(updates).length > 0) {
      if (repo) {
        updated = { ...xLead, ...updates, updatedAt: new Date().toISOString() };
        await repo.upsertExcelLead(updated);
      } else {
        updated = db.updateExcelLead(xLead.id, updates) || xLead;
      }
    }

    return res.json({
      success: true,
      found: Boolean(bestWebsite),
      source: bestWebsite ? matchedSource : 'Not Found',
      lead: updated
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Delete All Duplicate Excel Leads (Keeps 1 original of each lead, deletes only extra duplicates)
router.delete('/excel-leads/duplicates', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    if (repo) {
      const all = await repo.getExcelLeads();
      const seenPhones = new Set<string>();
      const seenEmails = new Set<string>();
      const seenNames = new Set<string>();
      const dupIds: string[] = [];
      for (const l of all) {
        const p = normPhone(l.phone);
        const e = (l.email || '').toLowerCase().trim();
        const n = `${l.businessName.toLowerCase().trim()}|${(l.city || '').toLowerCase().trim()}`;
        const isDup =
          (p.length >= 7 && seenPhones.has(p)) ||
          (e.length > 3 && seenEmails.has(e)) ||
          (l.businessName.trim().length > 0 && seenNames.has(n));
        if (isDup) {
          dupIds.push(l.id);
        } else {
          if (p.length >= 7) seenPhones.add(p);
          if (e.length > 3) seenEmails.add(e);
          if (l.businessName.trim().length > 0) seenNames.add(n);
        }
      }
      if (dupIds.length > 0) await repo.deleteExcelLeads(dupIds);
      const remainingCount = all.length - dupIds.length;
      return res.json({
        success: true,
        removedCount: dupIds.length,
        remainingCount,
        message: `Removed ${dupIds.length} duplicate Excel lead${dupIds.length === 1 ? '' : 's'} (kept originals safely).`
      });
    }
    const { removedCount, remainingCount } = db.deduplicateExcelLeads();
    return res.json({
      success: true,
      removedCount,
      remainingCount,
      message: `Removed ${removedCount} duplicate Excel lead${removedCount === 1 ? '' : 's'} (kept originals safely).`
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Delete All Excel Leads
router.delete('/excel-leads', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    if (repo) {
      const all = await repo.getExcelLeads();
      await repo.deleteAllExcelLeads();
      return res.json({ success: true, message: `All ${all.length} Excel leads deleted`, deletedCount: all.length });
    }
    const { deletedCount } = db.deleteAllExcelLeads();
    return res.json({ success: true, message: `All ${deletedCount} Excel leads deleted`, deletedCount });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Delete Single Excel Lead
router.delete('/excel-leads/:id', async (req: Request, res: Response) => {
  try {
    const repo = getRepo(req);
    if (repo) {
      const existing = await repo.getExcelLead(req.params.id);
      if (!existing) return res.status(404).json({ error: 'Excel lead not found' });
      await repo.deleteExcelLead(req.params.id);
      return res.json({ success: true, message: 'Excel lead deleted' });
    }
    const success = db.deleteExcelLead(req.params.id);
    if (!success) return res.status(404).json({ error: 'Excel lead not found' });
    return res.json({ success: true, message: 'Excel lead deleted' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;