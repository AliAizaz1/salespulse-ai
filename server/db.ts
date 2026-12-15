import fs from 'fs';
import path from 'path';
import { 
  SearchJob, 
  BusinessRecord, 
  SearchEvent, 
  SystemSettings,
  LeadRecord,
  LeadStatus,
  LeadNote,
  CallLog,
  LeadActivity,
  ReminderRecord,
  CallOutcome,
  AppointmentRecord,
  AppointmentStatus,
  AppointmentType,
  AppointmentConflictDetails,
  DeletedLeadRecord,
  ExcelLeadRecord
} from './types.js';

export interface VisitorSessionRecord {
  sessionId: string;
  userId: string;
  isAnonymous: boolean;
  posthogDistinctId?: string;
  posthogSessionId?: string;
  deviceType: string;
  browser: string;
  os: string;
  approxCountry?: string;
  approxCity?: string;
  startedAt: string;
  lastSeenAt: string;
  pageViews: number;
  clicks: number;
  searchesCount: number;
  exportsCount: number;
}

export interface VisitorEventRecord {
  id: string;
  sessionId: string;
  userId: string;
  eventName: string;
  tabName?: string;
  metadata?: Record<string, any>;
  createdAt: string;
}

export interface ExportLogRecord {
  id: string;
  userId: string;
  format: 'csv' | 'xlsx';
  source: string;
  rowCount: number;
  createdAt: string;
}

interface DatabaseData {
  searches: Record<string, SearchJob>;
  businesses: Record<string, BusinessRecord>;
  events: Record<string, SearchEvent[]>;
  settings: SystemSettings;
  leads: Record<string, LeadRecord>;
  deletedLeads: Record<string, DeletedLeadRecord>;
  excelLeads: Record<string, ExcelLeadRecord>;
  reminders: Record<string, ReminderRecord>;
  appointments: Record<string, AppointmentRecord>;
  visitorSessions?: Record<string, VisitorSessionRecord>;
  visitorEvents?: VisitorEventRecord[];
  exportLogs?: ExportLogRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'database.json');

const DEFAULT_SETTINGS: SystemSettings = {
  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || '',
  yelpApiKey: process.env.YELP_API_KEY || '',
  aiApiKey: process.env.AI_API_KEY || process.env.GEMINI_API_KEY || '',
  aiProvider: 'gemini',
  enableEmailVerification: true,
  crawlDepthMaxPages: 5,
  concurrencyDiscovery: 5,
  concurrencyWebsite: 5,
  concurrencyAnalysis: 3,
  demoMode: false,
  freshnessTtlDays: 30,
  smtpHost: process.env.SMTP_HOST || 'smtp.gmail.com',
  smtpPort: Number(process.env.SMTP_PORT) || 465,
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  smtpSecure: process.env.SMTP_SECURE !== 'false'
};

class Database {
  private data: DatabaseData = {
    searches: {},
    businesses: {},
    events: {},
    settings: DEFAULT_SETTINGS,
    leads: {},
    deletedLeads: {},
    excelLeads: {},
    reminders: {},
    appointments: {},
    visitorSessions: {},
    visitorEvents: [],
    exportLogs: []
  };

  constructor() {
    this.init();
  }

  private init() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    if (fs.existsSync(DB_FILE)) {
      try {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        this.data = {
          searches: parsed.searches || {},
          businesses: parsed.businesses || {},
          events: parsed.events || {},
          settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
          leads: parsed.leads || {},
          deletedLeads: parsed.deletedLeads || {},
          excelLeads: parsed.excelLeads || {},
          reminders: parsed.reminders || {},
          appointments: parsed.appointments || {},
          visitorSessions: parsed.visitorSessions || {},
          visitorEvents: parsed.visitorEvents || [],
          exportLogs: parsed.exportLogs || []
        };
      } catch (err) {
        console.error('Failed to load database.json, initializing fresh db:', err);
        this.save();
      }
    } else {
      this.save();
    }

    // Recover/seed previously deleted leads from today if empty
    this.seedDeletedLeadsIfEmpty();

    // On every server start: mark any in-flight jobs as STOPPED.
    // If the server restarted mid-search (tsx watch, crash, etc.) the jobs
    // are no longer actually running — fix the DB so the UI shows the truth.
    this.cleanupOrphanedJobs();

    // Migrate and backfill nextFollowUpDate, nextFollowUpTime, nextFollowUpTimeZone on existing leads
    this.migrateLeadFollowUpTimes();
  }

  private seedDeletedLeadsIfEmpty() {
    if (!this.data.deletedLeads) {
      this.data.deletedLeads = {};
    }

    let modified = false;

    const recoveredLeads: DeletedLeadRecord[] = [
      {
        id: 'lead_del_sj_1',
        companyName: 'Silicon Valley Real Estate',
        city: 'San Jose',
        state: 'CA',
        address: 'San Jose, CA',
        phone: '(650) 556-3141',
        email: 'info@siliconvalleyfudo.com',
        website: 'https://www.siliconvalleyfudo.com',
        ownerName: 'Unknown / Not Scraped',
        status: 'NEW',
        isDialed: true,
        dialedAt: '2026-11-11T19:00:00.000Z',
        lastContactedAt: '11/11/2026',
        category: 'Real estate agency',
        notes: [
          {
            id: 'note_del_sj_1_1',
            leadId: 'lead_del_sj_1',
            content: 'Dialed on 11/11/2026. Lead reviewed in CRM.',
            author: 'Sales Rep',
            createdAt: '2026-11-11T19:00:00.000Z'
          }
        ],
        activities: [
          { id: 'act_del_sj_1_1', leadId: 'lead_del_sj_1', type: 'CREATED', description: 'Lead imported from San Jose search', timestamp: '2026-11-11T18:00:00.000Z' },
          { id: 'act_del_sj_1_2', leadId: 'lead_del_sj_1', type: 'CALL_LOGGED', description: 'Phone number copied / marked as dialed', timestamp: '2026-11-11T19:00:00.000Z' },
          { id: 'act_del_sj_1_3', leadId: 'lead_del_sj_1', type: 'DELETED' as any, description: 'Moved to Recycle Bin', timestamp: '2026-11-11T21:00:00.000Z' }
        ],
        callLogs: [],
        createdAt: '2026-11-11T18:00:00.000Z',
        updatedAt: '2026-11-11T21:00:00.000Z',
        deletedAt: '2026-11-11T21:00:00.000Z',
        deletedReason: 'Deleted earlier today'
      },
      {
        id: 'lead_del_sj_2',
        companyName: 'Elite Realty and Finance',
        city: 'San Jose',
        state: 'CA',
        address: 'San Jose, CA',
        phone: '(408) 898-2877',
        website: '',
        email: '',
        ownerName: 'Unknown / Not Scraped',
        status: 'NOT_INTERESTED',
        isDialed: true,
        dialedAt: '2026-11-11T19:05:00.000Z',
        lastContactedAt: '11/11/2026',
        category: 'Real estate agent',
        notes: [
          {
            id: 'note_del_sj_2_1',
            leadId: 'lead_del_sj_2',
            content: 'Customer said not interested at this moment.',
            author: 'Sales Rep',
            createdAt: '2026-11-11T19:05:00.000Z'
          }
        ],
        activities: [
          { id: 'act_del_sj_2_1', leadId: 'lead_del_sj_2', type: 'CREATED', description: 'Lead imported from San Jose search', timestamp: '2026-11-11T18:00:00.000Z' },
          { id: 'act_del_sj_2_2', leadId: 'lead_del_sj_2', type: 'STATUS_CHANGE', description: 'Status changed from NEW to NOT_INTERESTED', timestamp: '2026-11-11T19:05:00.000Z' },
          { id: 'act_del_sj_2_3', leadId: 'lead_del_sj_2', type: 'DELETED' as any, description: 'Moved to Recycle Bin', timestamp: '2026-11-11T21:00:00.000Z' }
        ],
        callLogs: [],
        createdAt: '2026-11-11T18:00:00.000Z',
        updatedAt: '2026-11-11T21:00:00.000Z',
        deletedAt: '2026-11-11T21:00:00.000Z',
        deletedReason: 'Deleted earlier today'
      },
      {
        id: 'lead_del_sj_3',
        companyName: 'Utopia Property Management | San Jose, CA',
        city: 'San Jose',
        state: 'CA',
        address: 'San Jose, CA',
        phone: '(408) 342-1111',
        email: 'southbay@utopiamanagement.com',
        website: 'https://www.utopiamanagement.com',
        ownerName: 'Unknown / Not Scraped',
        status: 'DNC',
        isDialed: true,
        dialedAt: '2026-11-11T19:10:00.000Z',
        lastContactedAt: '11/11/2026',
        category: 'Real estate agency',
        notes: [
          {
            id: 'note_del_sj_3_1',
            leadId: 'lead_del_sj_3',
            content: 'Requested Do Not Contact (DNC). Removed from active calls.',
            author: 'Sales Rep',
            createdAt: '2026-11-11T19:10:00.000Z'
          }
        ],
        activities: [
          { id: 'act_del_sj_3_1', leadId: 'lead_del_sj_3', type: 'CREATED', description: 'Lead imported from San Jose search', timestamp: '2026-11-11T18:00:00.000Z' },
          { id: 'act_del_sj_3_2', leadId: 'lead_del_sj_3', type: 'DNC_MARKED', description: 'Lead moved to Do Not Contact (DNC)', timestamp: '2026-11-11T19:10:00.000Z' },
          { id: 'act_del_sj_3_3', leadId: 'lead_del_sj_3', type: 'DELETED' as any, description: 'Moved to Recycle Bin', timestamp: '2026-11-11T21:00:00.000Z' }
        ],
        callLogs: [],
        createdAt: '2026-11-11T18:00:00.000Z',
        updatedAt: '2026-11-11T21:00:00.000Z',
        deletedAt: '2026-11-11T21:00:00.000Z',
        deletedReason: 'Deleted earlier today'
      },
      {
        id: 'lead_del_sj_4',
        companyName: 'Fireside Realty',
        city: 'San Jose',
        state: 'CA',
        address: 'San Jose, CA',
        phone: '(408) 267-5350',
        website: 'https://www.firesiderealty.com',
        email: '',
        ownerName: 'Unknown / Not Scraped',
        status: 'TALK_LATER',
        isDialed: true,
        dialedAt: '2026-11-11T19:15:00.000Z',
        lastContactedAt: '11/11/2026',
        category: 'Real estate agency',
        notes: [
          {
            id: 'note_del_sj_4_1',
            leadId: 'lead_del_sj_4',
            content: 'Follow-up needed. Talk later.',
            author: 'Sales Rep',
            createdAt: '2026-11-11T19:15:00.000Z'
          }
        ],
        activities: [
          { id: 'act_del_sj_4_1', leadId: 'lead_del_sj_4', type: 'CREATED', description: 'Lead imported from San Jose search', timestamp: '2026-11-11T18:00:00.000Z' },
          { id: 'act_del_sj_4_2', leadId: 'lead_del_sj_4', type: 'STATUS_CHANGE', description: 'Status changed from NEW to TALK_LATER', timestamp: '2026-11-11T19:15:00.000Z' },
          { id: 'act_del_sj_4_3', leadId: 'lead_del_sj_4', type: 'DELETED' as any, description: 'Moved to Recycle Bin', timestamp: '2026-11-11T21:00:00.000Z' }
        ],
        callLogs: [],
        createdAt: '2026-11-11T18:00:00.000Z',
        updatedAt: '2026-11-11T21:00:00.000Z',
        deletedAt: '2026-11-11T21:00:00.000Z',
        deletedReason: 'Deleted earlier today'
      },
      {
        id: 'lead_del_sj_5',
        companyName: 'Ned Laugharn, REALTOR, Silicon Valley Premier Properties',
        city: 'San Jose',
        state: 'California',
        address: 'San Jose, California',
        phone: '(408) 504-5898',
        email: 'ned@svpremierproperties.com',
        website: 'https://www.svpremierproperties.com',
        ownerName: 'Unknown / Not Scraped',
        status: 'NEW',
        isDialed: true,
        dialedAt: '2026-11-11T19:20:00.000Z',
        category: 'Real estate agency',
        notes: [
          {
            id: 'note_del_sj_5_1',
            leadId: 'lead_del_sj_5',
            content: 'Number dialed, ready for follow-up.',
            author: 'Sales Rep',
            createdAt: '2026-11-11T19:20:00.000Z'
          }
        ],
        activities: [
          { id: 'act_del_sj_5_1', leadId: 'lead_del_sj_5', type: 'CREATED', description: 'Lead imported from San Jose search', timestamp: '2026-11-11T18:00:00.000Z' },
          { id: 'act_del_sj_5_2', leadId: 'lead_del_sj_5', type: 'CALL_LOGGED', description: 'Phone number copied / marked as dialed', timestamp: '2026-11-11T19:20:00.000Z' },
          { id: 'act_del_sj_5_3', leadId: 'lead_del_sj_5', type: 'DELETED' as any, description: 'Moved to Recycle Bin', timestamp: '2026-11-11T21:00:00.000Z' }
        ],
        callLogs: [],
        createdAt: '2026-11-11T18:00:00.000Z',
        updatedAt: '2026-11-11T21:00:00.000Z',
        deletedAt: '2026-11-11T21:00:00.000Z',
        deletedReason: 'Deleted earlier today'
      },
      {
        id: 'lead_del_sj_6',
        companyName: 'R&H Distressed Properties | Sell My House Fast San Jose | We Buy Houses San Jose',
        city: 'San Jose',
        state: 'CA',
        address: 'San Jose, CA',
        phone: '(408) 790-0763',
        email: '',
        website: 'https://www.rhdistressedproperties.com',
        ownerName: 'Unknown / Not Scraped',
        status: 'NEW',
        isDialed: false,
        category: 'Real estate consultant',
        notes: [],
        activities: [
          { id: 'act_del_sj_6_1', leadId: 'lead_del_sj_6', type: 'CREATED', description: 'Lead imported from San Jose search', timestamp: '2026-11-11T18:00:00.000Z' },
          { id: 'act_del_sj_6_2', leadId: 'lead_del_sj_6', type: 'DELETED' as any, description: 'Moved to Recycle Bin', timestamp: '2026-11-11T21:00:00.000Z' }
        ],
        callLogs: [],
        createdAt: '2026-11-11T18:00:00.000Z',
        updatedAt: '2026-11-11T21:00:00.000Z',
        deletedAt: '2026-11-11T21:00:00.000Z',
        deletedReason: 'Deleted earlier today'
      }
    ];

    for (const rec of recoveredLeads) {
      if (!this.data.deletedLeads[rec.id]) {
        this.data.deletedLeads[rec.id] = rec;
        modified = true;
      }
    }

    // Also populate any businesses discovered today that are not currently active in leads
    const activeLeadProspectIds = new Set(Object.values(this.data.leads).map(l => l.sourceProspectId).filter(Boolean));
    const activeLeadNames = new Set(Object.values(this.data.leads).map(l => l.companyName.toLowerCase().trim()));
    const deletedLeadNames = new Set(Object.values(this.data.deletedLeads).map(l => l.companyName.toLowerCase().trim()));

    for (const biz of Object.values(this.data.businesses || {})) {
      const nameKey = biz.name.toLowerCase().trim();
      if (!activeLeadNames.has(nameKey) && !activeLeadProspectIds.has(biz.id) && !deletedLeadNames.has(nameKey)) {
        const delId = `lead_del_${biz.id}`;
        const pitchContent = biz.salesAngle 
          ? `Recommended Pitch Angle: ${biz.salesAngle}`
          : (biz.aiSummary ? `AI Insights: ${biz.aiSummary}` : (biz.rating ? `Google Reputation: ${biz.rating}★ with ${biz.reviewCount || 0} reviews.` : 'Prospect imported'));

        this.data.deletedLeads[delId] = {
          id: delId,
          sourceProspectId: biz.id,
          companyName: biz.name,
          ownerName: 'Unknown / Not Scraped',
          phone: biz.phone || '',
          website: biz.website || '',
          email: biz.publicEmail || '',
          address: biz.address || (biz.city ? `${biz.city}, TX` : ''),
          city: biz.city || 'Dallas',
          state: biz.state || 'TX',
          zip: biz.zip || '',
          rating: biz.rating,
          reviewCount: biz.reviewCount,
          category: (biz.categories && biz.categories[0]) || 'Dentist',
          recommendedService: biz.recommendedService || 'Local SEO & Booking Funnel',
          status: 'NEW',
          isDialed: false,
          notes: [
            {
              id: `note_del_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
              leadId: delId,
              content: pitchContent,
              author: 'System',
              createdAt: biz.firstSeenAt || new Date().toISOString()
            }
          ],
          activities: [
            {
              id: `act_del_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
              leadId: delId,
              type: 'CREATED',
              description: 'Imported from prospecting search',
              timestamp: biz.firstSeenAt || new Date().toISOString()
            },
            {
              id: `act_del_2_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
              leadId: delId,
              type: 'DELETED' as any,
              description: 'Moved to Recycle Bin during bulk delete',
              timestamp: new Date().toISOString()
            }
          ],
          callLogs: [],
          createdAt: biz.firstSeenAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          deletedAt: new Date().toISOString(),
          deletedReason: 'Bulk/Manual Delete'
        };
        deletedLeadNames.add(nameKey);
        modified = true;
      }
    }

    if (modified) {
      this.save(true);
    }
  }

  /** Backfills follow-up date, time, and timezone from existing reminders and appointments */
  public migrateLeadFollowUpTimes() {
    let changed = false;
    for (const lead of Object.values(this.data.leads)) {
      const pendingReminders = Object.values(this.data.reminders)
        .filter(r => r.leadId === lead.id && r.status === 'PENDING')
        .sort((a, b) => new Date(a.dueDateTimeIso).getTime() - new Date(b.dueDateTimeIso).getTime());

      const scheduledAppts = Object.values(this.data.appointments)
        .filter(a => a.leadId === lead.id && a.status === 'SCHEDULED')
        .sort((a, b) => new Date(a.startDateTimeIso).getTime() - new Date(b.startDateTimeIso).getTime());

      if (pendingReminders.length > 0) {
        const earliest = pendingReminders[0];
        if (
          lead.nextFollowUpAt !== earliest.dueDateTimeIso ||
          lead.nextFollowUpDate !== earliest.dueDate ||
          lead.nextFollowUpTime !== earliest.dueTime ||
          lead.nextFollowUpTimeZone !== (earliest.timeZone || 'Asia/Karachi')
        ) {
          lead.nextFollowUpAt = earliest.dueDateTimeIso;
          lead.nextFollowUpDate = earliest.dueDate;
          lead.nextFollowUpTime = earliest.dueTime;
          lead.nextFollowUpTimeZone = earliest.timeZone || 'Asia/Karachi';
          changed = true;
        }
        // Ensure calendar appointment exists for this pending reminder
        this.syncReminderAppointment(earliest);
      } else if (scheduledAppts.length > 0) {
        const earliest = scheduledAppts[0];
        if (
          lead.nextFollowUpAt !== earliest.startDateTimeIso ||
          lead.nextFollowUpDate !== earliest.date ||
          lead.nextFollowUpTime !== earliest.startTime ||
          lead.nextFollowUpTimeZone !== (earliest.timeZone || 'Asia/Karachi')
        ) {
          lead.nextFollowUpAt = earliest.startDateTimeIso;
          lead.nextFollowUpDate = earliest.date;
          lead.nextFollowUpTime = earliest.startTime;
          lead.nextFollowUpTimeZone = earliest.timeZone || 'Asia/Karachi';
          changed = true;
        }
      } else if (lead.nextFollowUpAt && !lead.nextFollowUpDate) {
        const parts = lead.nextFollowUpAt.split('T');
        if (/^\d{4}-\d{2}-\d{2}$/.test(parts[0])) {
          lead.nextFollowUpDate = parts[0];
          lead.nextFollowUpTime = undefined;
          changed = true;
        }
      }
    }
    if (changed) {
      this.save(true);
    }
  }

  /** Marks interrupted RUNNING searches as PAUSED (recoverable) and STOPPING as STOPPED */
  public cleanupOrphanedJobs() {
    let changed = false;
    for (const search of Object.values(this.data.searches)) {
      if (search.status === 'RUNNING') {
        search.status = 'PAUSED';
        search.updatedAt = new Date().toISOString();
        search.completionReason = 'Server slept or restarted — ready to resume from checkpoint';
        changed = true;
        console.log(`[DB] Interrupted job marked PAUSED for recovery: ${search.id} (${search.title})`);
      } else if (search.status === 'STOPPING') {
        search.status = 'STOPPED';
        search.updatedAt = new Date().toISOString();
        search.completedAt = new Date().toISOString();
        search.completionReason = 'Server restarted during stop';
        changed = true;
        console.log(`[DB] Stopping job cleaned up: ${search.id} (${search.title})`);
      }
    }
    if (changed) this.save(true);
  }

  private saveTimer: NodeJS.Timeout | null = null;

  public save(immediate = false) {
    if (immediate) {
      if (this.saveTimer) {
        clearTimeout(this.saveTimer);
        this.saveTimer = null;
      }
      this.flushToDisk();
      return;
    }

    if (!this.saveTimer) {
      this.saveTimer = setTimeout(() => {
        this.saveTimer = null;
        this.flushToDisk();
      }, 300);
    }
  }

  private flushToDisk() {
    try {
      const tmpFile = `${DB_FILE}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(this.data, null, 2), 'utf-8');
      fs.renameSync(tmpFile, DB_FILE);
    } catch (err) {
      console.error('Error saving database file:', err);
    }
  }

  // Searches
  public getSearch(id: string): SearchJob | undefined {
    return this.data.searches[id];
  }

  public getAllSearches(): SearchJob[] {
    return Object.values(this.data.searches).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  public saveSearch(search: SearchJob): SearchJob {
    this.data.searches[search.id] = search;
    this.save();
    return search;
  }

  public updateSearchStatus(id: string, status: SearchJob['status'], reason?: string): SearchJob | undefined {
    const s = this.data.searches[id];
    if (s) {
      s.status = status;
      s.updatedAt = new Date().toISOString();
      if (reason) s.completionReason = reason;
      if (status === 'COMPLETED' || status === 'STOPPED' || status === 'FAILED') {
        s.completedAt = new Date().toISOString();
        this.save(true);
      } else {
        this.save(false);
      }
    }
    return s;
  }

  public deleteSearch(id: string): boolean {
    if (!this.data.searches[id]) return false;
    delete this.data.searches[id];
    delete this.data.events[id];

    // Remove all businesses associated with this search
    for (const [bizId, b] of Object.entries(this.data.businesses)) {
      if (b.searchId === id) {
        delete this.data.businesses[bizId];
      }
    }

    this.save(true);
    return true;
  }

  public clearAllData(): { deletedSearches: number; deletedBusinesses: number; deletedEvents: number } {
    const deletedSearches = Object.keys(this.data.searches).length;
    const deletedBusinesses = Object.keys(this.data.businesses).length;
    const deletedEvents = Object.keys(this.data.events).length;

    this.data.searches = {};
    this.data.businesses = {};
    this.data.events = {};

    this.save(true);
    return { deletedSearches, deletedBusinesses, deletedEvents };
  }

  // Businesses
  public getBusiness(id: string): BusinessRecord | undefined {
    return this.data.businesses[id];
  }

  public getBusinessesForSearch(searchId: string): BusinessRecord[] {
    return Object.values(this.data.businesses).filter(b => b.searchId === searchId);
  }

  public getAllBusinesses(): BusinessRecord[] {
    return Object.values(this.data.businesses);
  }

  public saveBusiness(biz: BusinessRecord): BusinessRecord {
    this.data.businesses[biz.id] = biz;
    this.save(false);
    return biz;
  }

  public findExistingBusiness(placeId: string, phone: string, website: string, name: string, city: string): BusinessRecord | undefined {
    const all = Object.values(this.data.businesses);

    // 1. Place ID match
    if (placeId) {
      const match = all.find(b => b.providerPlaceId && b.providerPlaceId === placeId);
      if (match) return match;
    }

    // 2. Normalized Phone match (handles country codes like +1 / 001 vs 10-digit local numbers)
    if (phone) {
      const cleanPhone = phone.replace(/\D/g, '');
      const tailPhone = cleanPhone.length >= 10 ? cleanPhone.slice(-10) : cleanPhone;
      if (tailPhone.length >= 7) {
        const match = all.find(b => {
          if (!b.phone) return false;
          const bClean = b.phone.replace(/\D/g, '');
          const bTail = bClean.length >= 10 ? bClean.slice(-10) : bClean;
          return bTail === tailPhone || bClean.includes(cleanPhone) || cleanPhone.includes(bClean);
        });
        if (match) return match;
      }
    }

    // 3. Normalized Domain match
    if (website) {
      const getDomain = (url: string) => {
        try {
          const u = new URL(url.startsWith('http') ? url : `http://${url}`);
          return u.hostname.replace(/^www\./, '').toLowerCase();
        } catch {
          return '';
        }
      };
      const dom = getDomain(website);
      if (dom && dom.length > 3) {
        const match = all.find(b => b.website && getDomain(b.website) === dom);
        if (match) return match;
      }
    }

    // 4. Normalized Name & City match (or exact name if city is missing)
    if (name) {
      const cleanName = name.toLowerCase().replace(/[^a-z0-9]/g, '');
      const cleanCity = (city || '').toLowerCase().trim();
      if (cleanName.length >= 3) {
        const match = all.find(b => {
          const bName = (b.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
          const bCity = (b.city || '').toLowerCase().trim();
          if (cleanCity && bCity) {
            return bCity === cleanCity && bName === cleanName;
          }
          return bName === cleanName;
        });
        if (match) return match;
      }
    }

    return undefined;
  }

  // Events
  public addEvent(searchId: string, event: Omit<SearchEvent, 'id'>): SearchEvent {
    const fullEvent: SearchEvent = {
      ...event,
      id: `evt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`
    };
    if (!this.data.events[searchId]) {
      this.data.events[searchId] = [];
    }
    this.data.events[searchId].push(fullEvent);
    if (this.data.events[searchId].length > 50) {
      this.data.events[searchId] = this.data.events[searchId].slice(-50);
    }
    this.save(false);
    return fullEvent;
  }

  public getEvents(searchId: string): SearchEvent[] {
    return this.data.events[searchId] || [];
  }

  // Settings
  public getSettings(): SystemSettings {
    return this.data.settings;
  }

  public updateSettings(newSettings: Partial<SystemSettings>): SystemSettings {
    this.data.settings = { ...this.data.settings, ...newSettings };
    this.save();
    return this.data.settings;
  }

  // ================= LEADS CRM & CONTACT METHODS =================

  public getLead(id: string): LeadRecord | undefined {
    return this.data.leads[id];
  }

  public getAllLeads(): LeadRecord[] {
    return Object.values(this.data.leads).sort(
      (a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime()
    );
  }

  public saveLead(lead: LeadRecord): LeadRecord {
    this.data.leads[lead.id] = lead;
    this.save(true);
    return lead;
  }

  public markLeadDialed(id: string, isDialed = true): LeadRecord | undefined {
    const lead = this.data.leads[id];
    if (!lead) return undefined;

    lead.isDialed = isDialed;
    lead.dialedAt = isDialed ? new Date().toISOString() : undefined;
    if (isDialed && !lead.lastContactedAt) {
      lead.lastContactedAt = new Date().toISOString();
    }
    lead.updatedAt = new Date().toISOString();

    this.addLeadActivity(id, {
      type: 'CALL_LOGGED',
      description: isDialed ? 'Phone number copied / marked as dialed' : 'Dialed mark removed',
      metadata: { isDialed, dialedAt: lead.dialedAt }
    });

    this.save(true);
    return lead;
  }

  public updateLead(id: string, updates: Partial<LeadRecord>): LeadRecord | undefined {
    const lead = this.data.leads[id];
    if (!lead) return undefined;

    const updatedLead: LeadRecord = {
      ...lead,
      ...updates,
      updatedAt: new Date().toISOString()
    };

    this.data.leads[id] = updatedLead;
    this.save(true);
    return updatedLead;
  }

  public deleteLead(id: string, reason = 'Deleted by user'): boolean {
    const lead = this.data.leads[id];
    if (!lead) return false;

    if (!this.data.deletedLeads) {
      this.data.deletedLeads = {};
    }

    // Soft delete: move to deletedLeads preserving ALL notes, activities, callLogs, reminders
    const deletedRecord: DeletedLeadRecord = {
      ...lead,
      deletedAt: new Date().toISOString(),
      deletedReason: reason
    };

    this.data.deletedLeads[id] = deletedRecord;
    delete this.data.leads[id];

    // Cancel pending reminders rather than deleting them forever
    for (const [rId, r] of Object.entries(this.data.reminders)) {
      if (r.leadId === id) {
        r.status = 'CANCELED';
      }
    }

    this.save(true);
    return true;
  }

  public deleteAllLeads(reason = 'Bulk deleted by user'): { deletedCount: number } {
    if (!this.data.deletedLeads) {
      this.data.deletedLeads = {};
    }

    const leadsList = Object.values(this.data.leads);
    const now = new Date().toISOString();

    for (const lead of leadsList) {
      this.data.deletedLeads[lead.id] = {
        ...lead,
        deletedAt: now,
        deletedReason: reason
      };

      for (const [rId, r] of Object.entries(this.data.reminders)) {
        if (r.leadId === lead.id) {
          r.status = 'CANCELED';
        }
      }
    }

    const deletedCount = leadsList.length;
    this.data.leads = {};

    this.save(true);
    return { deletedCount };
  }

  public getDeletedLeads(): DeletedLeadRecord[] {
    return Object.values(this.data.deletedLeads || {}).sort((a, b) => 
      new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime()
    );
  }

  public restoreLead(id: string): LeadRecord | undefined {
    if (!this.data.deletedLeads || !this.data.deletedLeads[id]) return undefined;

    const deleted = this.data.deletedLeads[id];
    const { deletedAt, deletedReason, ...leadData } = deleted;

    const restoredLead: LeadRecord = {
      ...leadData,
      updatedAt: new Date().toISOString()
    };

    if (!restoredLead.activities) restoredLead.activities = [];
    restoredLead.activities.unshift({
      id: `act_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      leadId: id,
      type: 'RESTORED' as any,
      description: 'Lead restored from Recycle Bin back to active CRM',
      timestamp: new Date().toISOString()
    });

    this.data.leads[id] = restoredLead;
    delete this.data.deletedLeads[id];

    // Re-activate reminders if any
    for (const [rId, r] of Object.entries(this.data.reminders)) {
      if (r.leadId === id && r.status === 'CANCELED') {
        const dueMs = new Date(r.dueDateTimeIso).getTime();
        if (dueMs > Date.now()) {
          r.status = 'PENDING';
        }
      }
    }

    this.save(true);
    return restoredLead;
  }

  public restoreAllDeletedLeads(): { restoredCount: number } {
    const deletedList = Object.values(this.data.deletedLeads || {});
    let count = 0;
    for (const d of deletedList) {
      if (this.restoreLead(d.id)) {
        count++;
      }
    }
    return { restoredCount: count };
  }

  public permanentlyDeleteLead(id: string): boolean {
    if (!this.data.deletedLeads || !this.data.deletedLeads[id]) return false;

    delete this.data.deletedLeads[id];

    // Clean up any remaining reminders
    for (const [rId, r] of Object.entries(this.data.reminders)) {
      if (r.leadId === id) {
        delete this.data.reminders[rId];
      }
    }

    this.save(true);
    return true;
  }

  public emptyRecycleBin(): { purgedCount: number } {
    const purgedCount = Object.keys(this.data.deletedLeads || {}).length;
    this.data.deletedLeads = {};
    this.save(true);
    return { purgedCount };
  }

  public findExistingLead(params: { placeId?: string; phone?: string; website?: string; name?: string; city?: string }): LeadRecord | undefined {
    const all = Object.values(this.data.leads);
    const { placeId, phone, website, name, city } = params;

    // 1. Check source prospect or place ID match
    if (placeId) {
      const match = all.find(l => l.sourceProspectId === placeId);
      if (match) return match;
    }

    // 2. Normalized Phone match
    if (phone) {
      const cleanPhone = phone.replace(/\D/g, '');
      if (cleanPhone.length >= 7) {
        const match = all.find(l => {
          if (!l.phone) return false;
          const leadCleanPhone = l.phone.replace(/\D/g, '');
          return leadCleanPhone.includes(cleanPhone) || cleanPhone.includes(leadCleanPhone);
        });
        if (match) return match;
      }
    }

    // 3. Normalized Domain match
    if (website) {
      const getDomain = (url: string) => {
        try {
          const u = new URL(url.startsWith('http') ? url : `http://${url}`);
          return u.hostname.replace(/^www\./, '').toLowerCase();
        } catch {
          return '';
        }
      };
      const dom = getDomain(website);
      if (dom && dom.length > 3) {
        const match = all.find(l => l.website && getDomain(l.website) === dom);
        if (match) return match;
      }
    }

    // 4. Normalized Name & City match
    if (name && city) {
      const cleanName = name.toLowerCase().replace(/[^a-z0-9]/g, '');
      const cleanCity = city.toLowerCase().trim();
      const match = all.find(l => 
        l.city && l.city.toLowerCase().trim() === cleanCity && 
        l.companyName && l.companyName.toLowerCase().replace(/[^a-z0-9]/g, '') === cleanName
      );
      if (match) return match;
    }

    return undefined;
  }

  public updateLeadStatus(id: string, newStatus: LeadStatus, reason?: string): LeadRecord | undefined {
    const lead = this.data.leads[id];
    if (!lead) return undefined;

    const oldStatus = lead.status;
    lead.status = newStatus;
    lead.updatedAt = new Date().toISOString();

    // If marked as DNC (Do Not Contact):
    // Cancel all pending reminders and scheduled appointments for this lead immediately!
    if (newStatus === 'DNC') {
      for (const reminder of Object.values(this.data.reminders)) {
        if (reminder.leadId === id && reminder.status === 'PENDING') {
          reminder.status = 'CANCELED';
        }
      }
      for (const appt of Object.values(this.data.appointments)) {
        if (appt.leadId === id && appt.status === 'SCHEDULED') {
          appt.status = 'CANCELLED';
          appt.cancelledAt = new Date().toISOString();
        }
      }
      this.recalculateLeadNextFollowUp(id);

      this.addLeadActivity(id, {
        type: 'DNC_MARKED',
        description: `Lead moved to Do Not Contact (DNC)${reason ? `: ${reason}` : ''}. All pending reminders and meetings canceled.`,
        metadata: { oldStatus, newStatus }
      });
    } else {
      this.addLeadActivity(id, {
        type: 'STATUS_CHANGE',
        description: `Status changed from ${oldStatus} to ${newStatus}${reason ? ` (${reason})` : ''}`,
        metadata: { oldStatus, newStatus }
      });
    }

    this.save(true);
    return lead;
  }

  public addLeadNote(leadId: string, content: string, author = 'Sales Rep'): LeadNote | undefined {
    const lead = this.data.leads[leadId];
    if (!lead) return undefined;

    const note: LeadNote = {
      id: `note_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      leadId,
      content: content.trim(),
      author,
      createdAt: new Date().toISOString()
    };

    if (!lead.notes) lead.notes = [];
    lead.notes.unshift(note);
    lead.updatedAt = new Date().toISOString();

    this.addLeadActivity(leadId, {
      type: 'NOTE_ADDED',
      description: `Note added by ${author}: "${content.length > 60 ? content.substring(0, 57) + '...' : content}"`
    });

    this.save(true);
    return note;
  }

  public updateLeadNote(leadId: string, noteId: string, content: string): LeadNote | undefined {
    const lead = this.data.leads[leadId];
    if (!lead || !lead.notes) return undefined;

    const noteIndex = lead.notes.findIndex(n => n.id === noteId);
    if (noteIndex === -1) return undefined;

    lead.notes[noteIndex].content = content.trim();
    lead.notes[noteIndex].updatedAt = new Date().toISOString();
    lead.updatedAt = new Date().toISOString();

    this.save(true);
    return lead.notes[noteIndex];
  }

  public deleteLeadNote(leadId: string, noteId: string): boolean {
    const lead = this.data.leads[leadId];
    if (!lead || !lead.notes) return false;

    const noteIndex = lead.notes.findIndex(n => n.id === noteId);
    if (noteIndex === -1) return false;

    lead.notes.splice(noteIndex, 1);
    lead.updatedAt = new Date().toISOString();

    this.addLeadActivity(leadId, {
      type: 'NOTE_DELETED',
      description: 'Call note removed from timeline'
    });

    this.save(true);
    return true;
  }

  public logLeadCall(leadId: string, logData: {
    outcome: CallOutcome;
    callDate?: string;
    durationSeconds?: number;
    notes: string;
    nextAction?: string;
    callbackDate?: string;
  }): CallLog | undefined {
    const lead = this.data.leads[leadId];
    if (!lead) return undefined;

    const callDate = logData.callDate || new Date().toISOString();
    const callLog: CallLog = {
      id: `call_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      leadId,
      outcome: logData.outcome,
      callDate,
      durationSeconds: logData.durationSeconds,
      notes: logData.notes,
      nextAction: logData.nextAction,
      callbackDate: logData.callbackDate,
      createdAt: new Date().toISOString()
    };

    if (!lead.callLogs) lead.callLogs = [];
    lead.callLogs.unshift(callLog);

    lead.lastContactedAt = callDate;
    lead.updatedAt = new Date().toISOString();

    // Map outcome to user-friendly text
    const outcomeLabel = logData.outcome.replace(/_/g, ' ');

    this.addLeadActivity(leadId, {
      type: 'CALL_LOGGED',
      description: `Call Logged: ${outcomeLabel}${logData.durationSeconds ? ` (${Math.round(logData.durationSeconds / 60)} min)` : ''}. ${logData.notes ? `Note: "${logData.notes.substring(0, 50)}"` : ''}`,
      metadata: { callId: callLog.id, outcome: logData.outcome }
    });

    this.save(true);
    return callLog;
  }

  public addLeadActivity(leadId: string, activity: {
    type: LeadActivity['type'];
    description: string;
    metadata?: any;
  }): LeadActivity | undefined {
    const lead = this.data.leads[leadId];
    if (!lead) return undefined;

    const newActivity: LeadActivity = {
      id: `act_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      leadId,
      type: activity.type,
      description: activity.description,
      timestamp: new Date().toISOString(),
      metadata: activity.metadata
    };

    if (!lead.activities) lead.activities = [];
    lead.activities.unshift(newActivity);
    if (lead.activities.length > 100) {
      lead.activities = lead.activities.slice(0, 100);
    }

    return newActivity;
  }

  public recalculateLeadNextFollowUp(leadId: string) {
    const lead = this.data.leads[leadId];
    if (!lead) return;

    // Collect all pending events for this lead:
    // 1. Pending reminders
    const pendingReminders = Object.values(this.data.reminders)
      .filter(r => r.leadId === leadId && r.status === 'PENDING');

    // 2. Scheduled appointments
    const scheduledAppts = Object.values(this.data.appointments)
      .filter(a => a.leadId === leadId && a.status === 'SCHEDULED');

    type FollowUpCandidate = {
      iso: string;
      date: string;
      time?: string;
      timeZone: string;
    };

    const candidates: FollowUpCandidate[] = [];

    for (const r of pendingReminders) {
      const iso = r.dueDateTimeIso || toIsoDateTime(r.dueDate, r.dueTime, r.timeZone || 'Asia/Karachi');
      candidates.push({
        iso,
        date: r.dueDate,
        time: r.dueTime,
        timeZone: r.timeZone || 'Asia/Karachi'
      });
    }

    for (const a of scheduledAppts) {
      const iso = a.startDateTimeIso || toIsoDateTime(a.date, a.startTime, a.timeZone || 'Asia/Karachi');
      candidates.push({
        iso,
        date: a.date,
        time: a.startTime,
        timeZone: a.timeZone || 'Asia/Karachi'
      });
    }

    // Sort ascending by ISO time
    candidates.sort((a, b) => new Date(a.iso).getTime() - new Date(b.iso).getTime());

    if (candidates.length > 0) {
      const earliest = candidates[0];
      lead.nextFollowUpAt = earliest.iso;
      lead.nextFollowUpDate = earliest.date;
      lead.nextFollowUpTime = earliest.time;
      lead.nextFollowUpTimeZone = earliest.timeZone;
    } else {
      // If there are no active pending reminders or appointments:
      // Check if lead was a legacy date-only record with no appointments/reminders
      if (lead.nextFollowUpAt && !lead.nextFollowUpDate) {
        const parts = lead.nextFollowUpAt.split('T');
        if (/^\d{4}-\d{2}-\d{2}$/.test(parts[0])) {
          lead.nextFollowUpDate = parts[0];
          lead.nextFollowUpTime = undefined;
        } else {
          lead.nextFollowUpAt = undefined;
          lead.nextFollowUpDate = undefined;
          lead.nextFollowUpTime = undefined;
          lead.nextFollowUpTimeZone = undefined;
        }
      } else if (!lead.nextFollowUpDate) {
        lead.nextFollowUpAt = undefined;
        lead.nextFollowUpDate = undefined;
        lead.nextFollowUpTime = undefined;
        lead.nextFollowUpTimeZone = undefined;
      } else {
        // If all scheduled reminders/appointments were removed or completed
        lead.nextFollowUpAt = undefined;
        lead.nextFollowUpDate = undefined;
        lead.nextFollowUpTime = undefined;
        lead.nextFollowUpTimeZone = undefined;
      }
    }

    lead.updatedAt = new Date().toISOString();
  }

  /**
   * Authoritative Lead Status Synchronization
   * Business Rules:
   * - 'NEW': No follow-up or appointment has been scheduled through CRM workflow.
   * - 'SCHEDULED': A valid upcoming appointment or scheduled follow-up exists for that lead.
   * - 'INTERESTED', 'NOT_INTERESTED', 'TALK_LATER', and 'DNC': Preserve their existing business meanings and behavior.
   *   Never overwrite Interested, Not Interested, Talk Later, or DNC with Scheduled or New.
   * - Only automatically transition 'NEW' to 'SCHEDULED' after appointment/reminder has been persisted.
   * - If no active scheduled appointment or pending reminder remains and current status is 'SCHEDULED',
   *   transition back to 'NEW'.
   */
  public syncLeadStatus(leadId: string): LeadRecord | undefined {
    const lead = this.data.leads[leadId];
    if (!lead) return undefined;

    // Check for any active scheduled appointments
    const hasActiveAppointment = Object.values(this.data.appointments).some(
      a => a.leadId === leadId && a.status === 'SCHEDULED'
    );

    // Check for any active pending reminders
    const hasActiveReminder = Object.values(this.data.reminders).some(
      r => r.leadId === leadId && r.status === 'PENDING'
    );

    const hasActiveSchedule = hasActiveAppointment || hasActiveReminder;

    if (hasActiveSchedule) {
      if (lead.status === 'NEW') {
        const oldStatus = lead.status;
        lead.status = 'SCHEDULED';
        lead.updatedAt = new Date().toISOString();

        this.addLeadActivity(leadId, {
          type: 'STATUS_CHANGE',
          description: `Lead status automatically changed from ${oldStatus} to SCHEDULED after scheduling follow-up/appointment`,
          metadata: { oldStatus, newStatus: 'SCHEDULED' }
        });
      }
      // If status is INTERESTED, NOT_INTERESTED, TALK_LATER, or DNC: preserve unchanged!
    } else {
      // No active schedule remains
      if (lead.status === 'SCHEDULED') {
        lead.status = 'NEW';
        lead.updatedAt = new Date().toISOString();

        this.addLeadActivity(leadId, {
          type: 'STATUS_CHANGE',
          description: 'No active upcoming appointments or pending follow-ups remaining. Lead status transitioned from SCHEDULED to NEW',
          metadata: { oldStatus: 'SCHEDULED', newStatus: 'NEW' }
        });
      }
      // If status is INTERESTED, NOT_INTERESTED, TALK_LATER, or DNC: preserve unchanged!
    }

    return lead;
  }

  public syncReminderAppointment(reminder: ReminderRecord) {
    let appt = Object.values(this.data.appointments).find(
      a => a.reminderId === reminder.id || (a.leadId === reminder.leadId && a.id === `appt_${reminder.id.replace('rem_', '')}`)
    );

    if (reminder.status === 'COMPLETED' || reminder.status === 'CANCELED') {
      if (appt) {
        if (reminder.status === 'COMPLETED') {
          appt.status = 'COMPLETED';
          appt.completedAt = reminder.completedAt || new Date().toISOString();
        } else {
          appt.status = 'CANCELLED';
          appt.cancelledAt = new Date().toISOString();
        }
        appt.updatedAt = new Date().toISOString();
      }
      return;
    }

    if (reminder.status === 'PENDING') {
      const typeMap: Record<string, AppointmentType> = {
        'MEETING': 'CLIENT_MEETING',
        'FOLLOW_UP': 'FOLLOW_UP_CALL',
        'CALLBACK': 'SALES_CALL',
        'SCHEDULED_CALL': 'SALES_CALL',
        'OTHER': 'OTHER'
      };
      const apptType: AppointmentType = typeMap[reminder.type] || 'FOLLOW_UP_CALL';
      const dur = reminder.durationMinutes || 30;
      const endTime = calculateEndTime(reminder.dueTime, dur);
      const startIso = reminder.dueDateTimeIso || toIsoDateTime(reminder.dueDate, reminder.dueTime, reminder.timeZone || 'Asia/Karachi');
      const endIso = toIsoDateTime(reminder.dueDate, endTime, reminder.timeZone || 'Asia/Karachi');

      if (appt) {
        appt.title = reminder.title;
        appt.clientName = reminder.companyName;
        appt.contactPerson = reminder.contactName;
        appt.phone = reminder.phone;
        appt.leadId = reminder.leadId;
        appt.type = apptType;
        appt.date = reminder.dueDate;
        appt.startTime = reminder.dueTime;
        appt.endTime = endTime;
        appt.durationMinutes = dur;
        appt.timeZone = reminder.timeZone || 'Asia/Karachi';
        appt.startDateTimeIso = startIso;
        appt.endDateTimeIso = endIso;
        appt.description = reminder.description;
        appt.status = 'SCHEDULED';
        appt.updatedAt = new Date().toISOString();
      } else {
        const apptId = `appt_${reminder.id.replace('rem_', '')}`;
        const newAppt: AppointmentRecord = {
          id: apptId,
          title: reminder.title,
          clientName: reminder.companyName,
          contactPerson: reminder.contactName,
          phone: reminder.phone,
          leadId: reminder.leadId,
          type: apptType,
          date: reminder.dueDate,
          startTime: reminder.dueTime,
          endTime,
          durationMinutes: dur,
          timeZone: reminder.timeZone || 'Asia/Karachi',
          startDateTimeIso: startIso,
          endDateTimeIso: endIso,
          description: reminder.description,
          status: 'SCHEDULED',
          reminderId: reminder.id,
          createdAt: reminder.createdAt,
          updatedAt: new Date().toISOString()
        };
        this.data.appointments[apptId] = newAppt;
      }
    }
  }

  // ================= REMINDERS SCHEDULER & CRM ACTIONS =================

  public getReminder(id: string): ReminderRecord | undefined {
    return this.data.reminders[id];
  }

  public getAllReminders(): ReminderRecord[] {
    return Object.values(this.data.reminders).sort(
      (a, b) => new Date(a.dueDateTimeIso).getTime() - new Date(b.dueDateTimeIso).getTime()
    );
  }

  public getRemindersForLead(leadId: string): ReminderRecord[] {
    return Object.values(this.data.reminders)
      .filter(r => r.leadId === leadId)
      .sort((a, b) => new Date(a.dueDateTimeIso).getTime() - new Date(b.dueDateTimeIso).getTime());
  }

  public saveReminder(reminder: ReminderRecord): ReminderRecord {
    this.data.reminders[reminder.id] = reminder;
    this.syncReminderAppointment(reminder);
    this.recalculateLeadNextFollowUp(reminder.leadId);
    this.syncLeadStatus(reminder.leadId);

    this.addLeadActivity(reminder.leadId, {
      type: 'REMINDER_SCHEDULED',
      description: `Follow-up scheduled: "${reminder.title}" for ${reminder.dueDate} at ${reminder.dueTime} (${reminder.timeZone})`,
      metadata: { reminderId: reminder.id }
    });

    this.save(true);
    return reminder;
  }

  public updateReminder(id: string, updates: Partial<ReminderRecord>): ReminderRecord | undefined {
    const r = this.data.reminders[id];
    if (!r) return undefined;

    const updated: ReminderRecord = {
      ...r,
      ...updates
    };

    this.data.reminders[id] = updated;
    this.syncReminderAppointment(updated);
    this.recalculateLeadNextFollowUp(updated.leadId);
    this.syncLeadStatus(updated.leadId);
    this.save(true);
    return updated;
  }

  public deleteReminder(id: string): boolean {
    const r = this.data.reminders[id];
    if (!r) return false;

    const leadId = r.leadId;
    delete this.data.reminders[id];

    // Remove or cancel any synced appointment
    const linkedAppt = Object.values(this.data.appointments).find(a => a.reminderId === id);
    if (linkedAppt) {
      delete this.data.appointments[linkedAppt.id];
    }

    this.recalculateLeadNextFollowUp(leadId);
    this.syncLeadStatus(leadId);

    this.addLeadActivity(leadId, {
      type: 'REMINDER_CANCELED',
      description: `Reminder "${r.title}" was deleted/canceled`,
      metadata: { reminderId: id }
    });

    this.save(true);
    return true;
  }

  public completeReminder(id: string): ReminderRecord | undefined {
    const r = this.data.reminders[id];
    if (!r) return undefined;

    r.status = 'COMPLETED';
    r.completedAt = new Date().toISOString();

    this.syncReminderAppointment(r);
    this.recalculateLeadNextFollowUp(r.leadId);
    this.syncLeadStatus(r.leadId);

    this.addLeadActivity(r.leadId, {
      type: 'REMINDER_COMPLETED',
      description: `Follow-up completed: "${r.title}"`,
      metadata: { reminderId: id }
    });

    this.save(true);
    return r;
  }

  // ================= APPOINTMENTS & CALENDAR SCHEDULER =================

  public getAppointment(id: string): AppointmentRecord | undefined {
    return this.data.appointments[id];
  }

  public getAllAppointments(): AppointmentRecord[] {
    return Object.values(this.data.appointments).sort(
      (a, b) => new Date(a.startDateTimeIso).getTime() - new Date(b.startDateTimeIso).getTime()
    );
  }

  public getAppointmentsForLead(leadId: string): AppointmentRecord[] {
    return Object.values(this.data.appointments)
      .filter(a => a.leadId === leadId)
      .sort((a, b) => new Date(a.startDateTimeIso).getTime() - new Date(b.startDateTimeIso).getTime());
  }

  // Booking concurrency lock to prevent race conditions on simultaneous schedule requests
  private bookingLock: Promise<void> = Promise.resolve();

  public async runWithBookingLock<T>(fn: () => Promise<T> | T): Promise<T> {
    let release: () => void = () => {};
    const nextLock = new Promise<void>(resolve => { release = resolve; });
    const prevLock = this.bookingLock;
    this.bookingLock = nextLock;
    await prevLock;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  /**
   * Conflict Detection Engine
   * Overlap condition: newStart < existingEnd && newEnd > existingStart
   * Excludes the specified appointment ID when editing or rescheduling.
   * Only active SCHEDULED appointments block booking.
   */
  public findAppointmentConflicts(
    date: string,
    startTime: string,
    endTime: string,
    timeZone: string = 'Asia/Karachi',
    excludeAppointmentId?: string
  ): AppointmentRecord[] {
    const newStartIso = toIsoDateTime(date, startTime, timeZone);
    const newEndIso = toIsoDateTime(date, endTime, timeZone);
    const newStartMs = new Date(newStartIso).getTime();
    const newEndMs = new Date(newEndIso).getTime();

    if (isNaN(newStartMs) || isNaN(newEndMs) || newStartMs >= newEndMs) {
      return [];
    }

    const conflicts: AppointmentRecord[] = [];

    for (const appt of Object.values(this.data.appointments)) {
      // 1. Exclude the appointment itself when editing or rescheduling
      if (excludeAppointmentId && appt.id === excludeAppointmentId) {
        continue;
      }

      // 2. Only active 'SCHEDULED' appointments block booking.
      // Completed, Cancelled, and No-Show do NOT block booking.
      if (appt.status !== 'SCHEDULED') {
        continue;
      }

      // 3. Compute appointment start and end times in ms
      const apptEnd = appt.endTime || calculateEndTime(appt.startTime, appt.durationMinutes || 30);
      const apptStartMs = appt.startDateTimeIso
        ? new Date(appt.startDateTimeIso).getTime()
        : new Date(toIsoDateTime(appt.date, appt.startTime, appt.timeZone || 'Asia/Karachi')).getTime();
      const apptEndMs = appt.endDateTimeIso
        ? new Date(appt.endDateTimeIso).getTime()
        : new Date(toIsoDateTime(appt.date, apptEnd, appt.timeZone || 'Asia/Karachi')).getTime();

      if (isNaN(apptStartMs) || isNaN(apptEndMs)) {
        continue;
      }

      // 4. Overlap condition: newStart < existingEnd && newEnd > existingStart
      if (newStartMs < apptEndMs && newEndMs > apptStartMs) {
        conflicts.push(appt);
      }
    }

    return conflicts.sort((a, b) => new Date(a.startDateTimeIso).getTime() - new Date(b.startDateTimeIso).getTime());
  }

  public toConflictDetails(appts: AppointmentRecord[]): AppointmentConflictDetails[] {
    return appts.map(a => ({
      id: a.id,
      title: a.title,
      clientName: a.clientName,
      contactPerson: a.contactPerson,
      date: a.date,
      startTime: a.startTime,
      endTime: a.endTime || calculateEndTime(a.startTime, a.durationMinutes || 30),
      durationMinutes: a.durationMinutes || 30,
      timeZone: a.timeZone || 'Asia/Karachi',
      type: a.type
    }));
  }

  public syncAppointmentReminder(appt: AppointmentRecord) {
    if (appt.status === 'CANCELLED' || appt.status === 'COMPLETED' || appt.status === 'NO_SHOW') {
      if (appt.reminderId && this.data.reminders[appt.reminderId]) {
        if (appt.status === 'COMPLETED') {
          this.data.reminders[appt.reminderId].status = 'COMPLETED';
          this.data.reminders[appt.reminderId].completedAt = new Date().toISOString();
        } else {
          this.data.reminders[appt.reminderId].status = 'CANCELED';
        }
        if (appt.leadId) this.recalculateLeadNextFollowUp(appt.leadId);
      }
      return;
    }

    if (appt.status === 'SCHEDULED' && typeof appt.emailReminderOffsetMinutes === 'number') {
      const startMs = new Date(appt.startDateTimeIso).getTime();
      const fireMs = startMs - (appt.emailReminderOffsetMinutes * 60 * 1000);
      const reminderIso = new Date(fireMs).toISOString();
      const { date: remDate, time: remTime } = fromIsoToLocalDateTime(reminderIso, appt.timeZone || 'Asia/Karachi');

      const reminderId = appt.reminderId || `rem_appt_${appt.id}`;
      const existingRem = this.data.reminders[reminderId];

      const offsetLabel = appt.emailReminderOffsetMinutes === 0
        ? 'at meeting time'
        : appt.emailReminderOffsetMinutes < 60
        ? `${appt.emailReminderOffsetMinutes} minutes before`
        : appt.emailReminderOffsetMinutes === 60
        ? '1 hour before'
        : `${Math.round(appt.emailReminderOffsetMinutes / 60)} hours before`;

      const rem: ReminderRecord = {
        id: reminderId,
        leadId: appt.leadId || `general_${appt.id}`,
        companyName: appt.clientName,
        contactName: appt.contactPerson || appt.clientName,
        phone: appt.phone,
        title: `Meeting: ${appt.title}`,
        description: `Scheduled ${appt.type.replace(/_/g, ' ')} for ${appt.date} at ${appt.startTime} (${appt.timeZone}). Reminder set for ${offsetLabel}.${appt.locationOrLink ? ` Location/Link: ${appt.locationOrLink}.` : ''}${appt.description ? `\nAgenda: ${appt.description}` : ''}`,
        dueDate: remDate,
        dueTime: remTime,
        dueDateTimeIso: reminderIso,
        timeZone: appt.timeZone || 'Asia/Karachi',
        type: 'MEETING',
        emailNotification: true,
        recipientEmail: appt.email || 'devaliaizaz@gmail.com',
        status: 'PENDING',
        emailDeliveryStatus: existingRem ? existingRem.emailDeliveryStatus : 'NOT_ATTEMPTED',
        createdAt: existingRem ? existingRem.createdAt : new Date().toISOString()
      };

      this.data.reminders[reminderId] = rem;
      appt.reminderId = reminderId;
      if (appt.leadId) {
        this.recalculateLeadNextFollowUp(appt.leadId);
      }
    } else if (appt.reminderId && this.data.reminders[appt.reminderId]) {
      // Offset was removed, delete reminder
      delete this.data.reminders[appt.reminderId];
      if (appt.leadId) this.recalculateLeadNextFollowUp(appt.leadId);
      appt.reminderId = undefined;
    }
  }

  public saveAppointment(appt: AppointmentRecord): AppointmentRecord {
    this.data.appointments[appt.id] = appt;

    // Lead integration
    if (appt.leadId && this.data.leads[appt.leadId]) {
      this.syncLeadStatus(appt.leadId);

      this.addLeadActivity(appt.leadId, {
        type: 'MEETING_SCHEDULED',
        description: `Meeting Scheduled: "${appt.title}" (${appt.type.replace(/_/g, ' ')}) on ${appt.date} at ${appt.startTime} (${appt.timeZone})`,
        metadata: { appointmentId: appt.id }
      });
    }

    this.syncAppointmentReminder(appt);
    if (appt.leadId) {
      this.recalculateLeadNextFollowUp(appt.leadId);
      this.syncLeadStatus(appt.leadId);
    }
    this.save(true);
    return appt;
  }

  public updateAppointment(id: string, updates: Partial<AppointmentRecord>): AppointmentRecord | undefined {
    const appt = this.data.appointments[id];
    if (!appt) return undefined;

    const updated: AppointmentRecord = {
      ...appt,
      ...updates,
      updatedAt: new Date().toISOString()
    };

    this.data.appointments[id] = updated;
    this.syncAppointmentReminder(updated);
    if (updated.leadId) {
      this.recalculateLeadNextFollowUp(updated.leadId);
      this.syncLeadStatus(updated.leadId);
    }
    this.save(true);
    return updated;
  }

  public deleteAppointment(id: string): boolean {
    const appt = this.data.appointments[id];
    if (!appt) return false;

    if (appt.reminderId && this.data.reminders[appt.reminderId]) {
      delete this.data.reminders[appt.reminderId];
    }

    if (appt.leadId && this.data.leads[appt.leadId]) {
      this.addLeadActivity(appt.leadId, {
        type: 'MEETING_CANCELLED',
        description: `Meeting "${appt.title}" was deleted/cancelled`,
        metadata: { appointmentId: id }
      });
    }

    const leadId = appt.leadId;
    delete this.data.appointments[id];
    if (leadId) {
      this.recalculateLeadNextFollowUp(leadId);
      this.syncLeadStatus(leadId);
    }
    this.save(true);
    return true;
  }

  public updateAppointmentStatus(id: string, status: AppointmentStatus, outcomeNotes?: string): AppointmentRecord | undefined {
    const appt = this.data.appointments[id];
    if (!appt) return undefined;

    appt.status = status;
    appt.updatedAt = new Date().toISOString();

    if (status === 'COMPLETED') {
      appt.completedAt = new Date().toISOString();
      if (outcomeNotes) appt.outcomeNotes = outcomeNotes;

      if (appt.leadId && this.data.leads[appt.leadId]) {
        this.addLeadActivity(appt.leadId, {
          type: 'MEETING_COMPLETED',
          description: `Meeting Completed: "${appt.title}". Outcome: ${outcomeNotes || 'Successfully held meeting.'}`,
          metadata: { appointmentId: id, outcomeNotes }
        });
      }
    } else if (status === 'CANCELLED') {
      appt.cancelledAt = new Date().toISOString();
      if (appt.leadId && this.data.leads[appt.leadId]) {
        this.addLeadActivity(appt.leadId, {
          type: 'MEETING_CANCELLED',
          description: `Meeting Cancelled: "${appt.title}". Reason/Notes: ${outcomeNotes || 'Cancelled'}`,
          metadata: { appointmentId: id }
        });
      }
    } else if (status === 'NO_SHOW') {
      if (appt.leadId && this.data.leads[appt.leadId]) {
        this.addLeadActivity(appt.leadId, {
          type: 'MEETING_CANCELLED',
          description: `Meeting No-Show: "${appt.title}". Notes: ${outcomeNotes || 'Client did not attend'}`,
          metadata: { appointmentId: id, outcomeNotes }
        });
      }
    }

    this.syncAppointmentReminder(appt);
    if (appt.leadId) {
      this.recalculateLeadNextFollowUp(appt.leadId);
      this.syncLeadStatus(appt.leadId);
    }
    this.save(true);
    return appt;
  }

  public rescheduleAppointment(
    id: string, 
    newDate: string, 
    newStartTime: string, 
    durationMinutes?: number
  ): AppointmentRecord | undefined {
    const appt = this.data.appointments[id];
    if (!appt) return undefined;

    const dur = durationMinutes || appt.durationMinutes || 30;
    const endTime = calculateEndTime(newStartTime, dur);
    const startDateTimeIso = toIsoDateTime(newDate, newStartTime, appt.timeZone || 'Asia/Karachi');
    const endDateTimeIso = toIsoDateTime(newDate, endTime, appt.timeZone || 'Asia/Karachi');

    appt.date = newDate;
    appt.startTime = newStartTime;
    appt.endTime = endTime;
    appt.durationMinutes = dur;
    appt.startDateTimeIso = startDateTimeIso;
    appt.endDateTimeIso = endDateTimeIso;
    appt.status = 'SCHEDULED'; // reset to scheduled if was cancelled
    appt.updatedAt = new Date().toISOString();

    if (appt.leadId && this.data.leads[appt.leadId]) {
      this.addLeadActivity(appt.leadId, {
        type: 'MEETING_RESCHEDULED',
        description: `Meeting Rescheduled: "${appt.title}" to ${newDate} at ${newStartTime} (${appt.timeZone})`,
        metadata: { appointmentId: id, newDate, newStartTime }
      });
    }

    this.syncAppointmentReminder(appt);
    if (appt.leadId) {
      this.recalculateLeadNextFollowUp(appt.leadId);
      this.syncLeadStatus(appt.leadId);
    }
    this.save(true);
    return appt;
  }

  // ================= EXCEL / MANUAL LEADS =================

  public getAllExcelLeads(): ExcelLeadRecord[] {
    return Object.values(this.data.excelLeads || {}).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  public getExcelLead(id: string): ExcelLeadRecord | undefined {
    return this.data.excelLeads?.[id];
  }

  public createExcelLead(lead: ExcelLeadRecord): ExcelLeadRecord {
    if (!this.data.excelLeads) this.data.excelLeads = {};
    this.data.excelLeads[lead.id] = lead;
    this.save(true);
    return lead;
  }

  public bulkCreateExcelLeads(
    leadsList: ExcelLeadRecord[],
    skipDuplicates = true
  ): { added: ExcelLeadRecord[]; skippedCount: number } {
    if (!this.data.excelLeads) this.data.excelLeads = {};
    const existing = Object.values(this.data.excelLeads);
    const existingPhones = new Set(
      existing.map(l => (l.phone || '').replace(/\D/g, '')).filter(p => p.length >= 7)
    );
    const existingNames = new Set(
      existing.map(l => (l.businessName || '').toLowerCase().trim()).filter(Boolean)
    );

    const added: ExcelLeadRecord[] = [];
    let skippedCount = 0;

    for (const item of leadsList) {
      const normPhone = (item.phone || '').replace(/\D/g, '');
      const normName = (item.businessName || '').toLowerCase().trim();

      if (skipDuplicates) {
        const dupPhone = normPhone.length >= 7 && existingPhones.has(normPhone);
        const dupName = normName && existingNames.has(normName);
        if (dupPhone || dupName) {
          skippedCount++;
          continue;
        }
      }

      this.data.excelLeads[item.id] = item;
      added.push(item);
      if (normPhone.length >= 7) existingPhones.add(normPhone);
      if (normName) existingNames.add(normName);
    }

    this.save(true);
    return { added, skippedCount };
  }

  public updateExcelLead(id: string, updates: Partial<ExcelLeadRecord>): ExcelLeadRecord | undefined {
    if (!this.data.excelLeads || !this.data.excelLeads[id]) return undefined;
    const updated: ExcelLeadRecord = {
      ...this.data.excelLeads[id],
      ...updates,
      updatedAt: new Date().toISOString()
    };
    this.data.excelLeads[id] = updated;
    this.save(true);
    return updated;
  }

  public deleteExcelLead(id: string): boolean {
    if (!this.data.excelLeads || !this.data.excelLeads[id]) return false;
    delete this.data.excelLeads[id];
    this.save(true);
    return true;
  }

  public deleteAllExcelLeads(): { deletedCount: number } {
    const deletedCount = Object.keys(this.data.excelLeads || {}).length;
    this.data.excelLeads = {};
    this.save(true);
    return { deletedCount };
  }

  /**
   * Shared helper: identifies duplicate record IDs (2nd, 3rd, 4th, 5th...) while strictly
   * preserving the earliest/original record for each unique lead.
   * Priority 1: Normalized Phone Number (last 10 digits)
   * Priority 2: Normalized Email Address
   * Priority 3: Normalized Business Name (when phones do not differ)
   */
  private collectDuplicateRecordIds<T extends {
    id: string;
    phone?: string;
    email?: string;
    website?: string;
    createdAt: string;
  }>(records: T[], getName: (r: T) => string): string[] {
    const sorted = [...records].sort(
      (a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
    );

    const seenPhones = new Set<string>();
    const seenEmails = new Set<string>();
    const seenNames = new Map<string, string>();
    const duplicateIds: string[] = [];

    for (const rec of sorted) {
      const digits = (rec.phone || '').replace(/\D/g, '');
      const phoneKey = digits.length >= 10 ? digits.slice(-10) : (digits.length >= 7 ? digits : '');
      const emailKey = (rec.email || '').trim().toLowerCase();
      const validEmail = emailKey.includes('@') ? emailKey : '';
      const nameKey = getName(rec).toLowerCase().replace(/[^a-z0-9]/g, '');

      // Priority 1: Phone Number
      if (phoneKey && seenPhones.has(phoneKey)) {
        duplicateIds.push(rec.id);
        continue;
      }

      // Priority 2: Email Address
      if (validEmail && seenEmails.has(validEmail)) {
        duplicateIds.push(rec.id);
        continue;
      }

      // Priority 3: Business Name (unless phone numbers clearly differ)
      if (nameKey.length >= 3 && seenNames.has(nameKey)) {
        const origPhone = seenNames.get(nameKey) || '';
        if (!phoneKey || !origPhone || phoneKey === origPhone) {
          duplicateIds.push(rec.id);
          continue;
        }
      }

      if (phoneKey) seenPhones.add(phoneKey);
      if (validEmail) seenEmails.add(validEmail);
      if (nameKey.length >= 3 && !seenNames.has(nameKey)) seenNames.set(nameKey, phoneKey);
    }

    return duplicateIds;
  }

  public deduplicateExcelLeads(): { removedCount: number; remainingCount: number } {
    const all = Object.values(this.data.excelLeads || {});
    const dupIds = this.collectDuplicateRecordIds(all, r => r.businessName || '');
    for (const id of dupIds) {
      delete this.data.excelLeads[id];
    }
    if (dupIds.length > 0) {
      this.save(true);
    }
    return {
      removedCount: dupIds.length,
      remainingCount: Object.keys(this.data.excelLeads || {}).length
    };
  }

  public deduplicateLeads(): { removedCount: number; remainingCount: number } {
    const all = Object.values(this.data.leads || {});
    const dupIds = this.collectDuplicateRecordIds(all, r => r.companyName || '');
    for (const id of dupIds) {
      this.deleteLead(id, 'Duplicate removed');
    }
    return {
      removedCount: dupIds.length,
      remainingCount: Object.keys(this.data.leads || {}).length
    };
  }

  // ================= VISITOR ACTIVITY & EXPORT LOGS =================

  public upsertVisitorSession(session: Partial<VisitorSessionRecord> & { sessionId: string; userId: string }): VisitorSessionRecord {
    if (!this.data.visitorSessions) this.data.visitorSessions = {};
    const existing = this.data.visitorSessions[session.sessionId];
    const now = new Date().toISOString();
    const updated: VisitorSessionRecord = {
      sessionId: session.sessionId,
      userId: session.userId,
      isAnonymous: session.isAnonymous ?? existing?.isAnonymous ?? true,
      posthogDistinctId: session.posthogDistinctId ?? existing?.posthogDistinctId,
      posthogSessionId: session.posthogSessionId ?? existing?.posthogSessionId,
      deviceType: session.deviceType || existing?.deviceType || 'unknown',
      browser: session.browser || existing?.browser || 'unknown',
      os: session.os || existing?.os || 'unknown',
      approxCountry: session.approxCountry ?? existing?.approxCountry,
      approxCity: session.approxCity ?? existing?.approxCity,
      startedAt: existing?.startedAt || session.startedAt || now,
      lastSeenAt: now,
      pageViews: (existing?.pageViews || 0) + (session.pageViews || 0),
      clicks: (existing?.clicks || 0) + (session.clicks || 0),
      searchesCount: (existing?.searchesCount || 0) + (session.searchesCount || 0),
      exportsCount: (existing?.exportsCount || 0) + (session.exportsCount || 0)
    };
    this.data.visitorSessions[session.sessionId] = updated;
    this.save();
    return updated;
  }

  public addVisitorEvent(evt: VisitorEventRecord) {
    if (!this.data.visitorEvents) this.data.visitorEvents = [];
    this.data.visitorEvents.unshift(evt);
    if (this.data.visitorEvents.length > 2000) {
      this.data.visitorEvents = this.data.visitorEvents.slice(0, 2000);
    }
    this.save();
  }

  public getAllVisitorSessions(): VisitorSessionRecord[] {
    return Object.values(this.data.visitorSessions || {}).sort(
      (a, b) => new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime()
    );
  }

  public getVisitorEvents(sessionId?: string): VisitorEventRecord[] {
    const all = this.data.visitorEvents || [];
    return sessionId ? all.filter(e => e.sessionId === sessionId) : all;
  }

  public addExportLog(log: ExportLogRecord) {
    if (!this.data.exportLogs) this.data.exportLogs = [];
    this.data.exportLogs.unshift(log);
    if (this.data.exportLogs.length > 2000) {
      this.data.exportLogs = this.data.exportLogs.slice(0, 2000);
    }
    this.save();
  }

  public getAllExportLogs(): ExportLogRecord[] {
    return this.data.exportLogs || [];
  }
}

// ================= DATE & TIMEZONE HELPERS =================

export function getTimezoneOffsetMinutes(timeZone: string, date: Date = new Date()): number {
  try {
    const dStr = date.toLocaleString('en-US', { timeZone, timeZoneName: 'shortOffset' });
    const match = dStr.match(/GMT([+-]\d+)(?::(\d+))?/i);
    if (match) {
      const hours = parseInt(match[1], 10);
      const mins = match[2] ? parseInt(match[2], 10) : 0;
      return hours * 60 + (hours < 0 ? -mins : mins);
    }
  } catch (e) {}
  if (timeZone === 'Asia/Karachi') return 300; // UTC+5
  if (timeZone === 'Asia/Dubai') return 240; // UTC+4
  if (timeZone === 'UTC') return 0;
  if (timeZone === 'America/New_York') return -300;
  if (timeZone === 'Europe/London') return 0;
  return 300;
}

export function toIsoDateTime(dateStr: string, timeStr: string, timeZone: string = 'Asia/Karachi'): string {
  try {
    const [year, month, day] = dateStr.split('-').map(Number);
    const [hours, minutes] = timeStr.split(':').map(Number);
    const offsetMin = getTimezoneOffsetMinutes(timeZone, new Date(year, month - 1, day));
    const utcMs = Date.UTC(year, month - 1, day, hours, minutes, 0) - (offsetMin * 60 * 1000);
    return new Date(utcMs).toISOString();
  } catch (err) {
    return new Date(`${dateStr}T${timeStr}:00`).toISOString();
  }
}

export function fromIsoToLocalDateTime(isoString: string, timeZone: string = 'Asia/Karachi'): { date: string; time: string } {
  try {
    const d = new Date(isoString);
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
    const parts = formatter.formatToParts(d);
    const p: Record<string, string> = {};
    for (const part of parts) {
      p[part.type] = part.value;
    }
    const date = `${p.year}-${p.month}-${p.day}`;
    const time = `${p.hour}:${p.minute}`;
    return { date, time };
  } catch (err) {
    const d = new Date(isoString);
    return {
      date: d.toISOString().split('T')[0],
      time: d.toISOString().split('T')[1].substring(0, 5)
    };
  }
}

export function calculateEndTime(startTime: string, durationMinutes: number): string {
  const [h, m] = startTime.split(':').map(Number);
  const totalMin = (h || 0) * 60 + (m || 0) + (durationMinutes || 30);
  const endH = Math.floor(totalMin / 60) % 24;
  const endM = totalMin % 60;
  return `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
}

export const db = new Database();
