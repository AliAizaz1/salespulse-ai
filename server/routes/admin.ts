import { Router, Request, Response } from 'express';
import { db, VisitorSessionRecord, VisitorEventRecord } from '../db.js';
import { requireAdmin } from '../middleware/auth.js';
import { isSupabaseConfigured, getSupabaseAdmin } from '../services/supabaseClient.js';
import {
  fetchAllPaginated,
  mapSearchRow,
  mapLeadRow,
  mapExcelLeadRow,
  mapAppointmentRow,
  mapReminderRow
} from '../services/supabaseRepository.js';

const adminRouter = Router();

// Strictly protect ALL /api/admin/* endpoints with requireAdmin
adminRouter.use(requireAdmin);

function countBy(items: string[]): Array<{ name: string; count: number }> {
  const map: Record<string, number> = {};
  for (const item of items) {
    const key = (item || 'Unknown').trim() || 'Unknown';
    map[key] = (map[key] || 0) + 1;
  }
  return Object.entries(map)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
}

adminRouter.get('/overview', async (req: Request, res: Response) => {
  try {
    let sessions: VisitorSessionRecord[] = [];
    let events: VisitorEventRecord[] = [];
    let searches = db.getAllSearches();
    let exportLogs = db.getAllExportLogs();

    if (isSupabaseConfigured() && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const admin = getSupabaseAdmin();
      const [sessRes, evtRes, searchRes, expRes] = await Promise.all([
        admin.from('visitor_sessions').select('*').order('last_seen_at', { ascending: false }).limit(500),
        admin.from('visitor_events').select('*').order('created_at', { ascending: false }).limit(1000),
        admin.from('searches').select('*').order('created_at', { ascending: false }).limit(500),
        admin.from('export_logs').select('*').order('created_at', { ascending: false }).limit(500)
      ]);

      sessions = (sessRes.data || []).map((r: any) => ({
        sessionId: r.session_id,
        userId: r.user_id,
        isAnonymous: r.is_anonymous,
        posthogDistinctId: r.posthog_distinct_id,
        posthogSessionId: r.posthog_session_id,
        deviceType: r.device_type,
        browser: r.browser,
        os: r.os,
        approxCountry: r.approx_country,
        approxCity: r.approx_city,
        startedAt: r.started_at,
        lastSeenAt: r.last_seen_at,
        pageViews: r.page_views,
        clicks: r.clicks,
        searchesCount: r.searches_count,
        exportsCount: r.exports_count
      }));

      events = (evtRes.data || []).map((e: any) => ({
        id: e.id,
        sessionId: e.session_id,
        userId: e.user_id,
        eventName: e.event_name,
        tabName: e.tab_name,
        metadata: e.metadata,
        createdAt: e.created_at
      }));

      if (searchRes.data) {
        searches = searchRes.data.map((r: any) => ({
          id: r.id,
          title: r.title,
          businessType: r.business_type,
          location: r.location,
          targetCount: r.target_count,
          mode: r.mode,
          status: r.status,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
          completedAt: r.completed_at,
          totalDiscovered: r.total_discovered,
          uniqueBusinesses: r.unique_businesses,
          duplicatesRemoved: r.duplicates_removed,
          websitesFound: r.websites_found,
          publicEmailsFound: r.public_emails_found,
          publicPhonesFound: r.public_phones_found,
          hotLeadsCount: r.hot_leads_count,
          warmLeadsCount: r.warm_leads_count,
          lowLeadsCount: r.low_leads_count,
          queryPlan: r.query_plan
        }));
      }

      if (expRes.data) {
        exportLogs = expRes.data.map((r: any) => ({
          id: r.id,
          userId: r.user_id,
          format: r.format,
          source: r.source,
          rowCount: r.row_count,
          createdAt: r.created_at
        }));
      }
    } else {
      sessions = db.getAllVisitorSessions();
      events = db.getVisitorEvents();
    }

    const nowMs = Date.now();
    const activeThresholdMs = 15 * 60 * 1000;
    const activeSessions = sessions.filter(s => nowMs - new Date(s.lastSeenAt).getTime() <= activeThresholdMs).length;

    const userSessionCounts: Record<string, number> = {};
    for (const s of sessions) {
      userSessionCounts[s.userId] = (userSessionCounts[s.userId] || 0) + 1;
    }
    const totalVisitors = Object.keys(userSessionCounts).length;
    const returningVisitors = Object.values(userSessionCounts).filter(c => c > 1).length;
    const newVisitors = totalVisitors - returningVisitors;

    const successfulJobs = searches.filter(s => s.status === 'COMPLETED').length;
    const failedJobs = searches.filter(s => s.status === 'FAILED').length;
    const pausedOrStoppedJobs = searches.filter(s => s.status === 'PAUSED' || s.status === 'STOPPED').length;
    const totalBusinessesReturned = searches.reduce((sum, s) => sum + (s.uniqueBusinesses || 0), 0);
    const avgResultsPerJob = searches.length > 0 ? Math.round((totalBusinessesReturned / searches.length) * 10) / 10 : 0;

    const csvExports = exportLogs.filter(e => e.format === 'csv').length;
    const xlsxExports = exportLogs.filter(e => e.format === 'xlsx').length;

    const posthogProjectId = (process.env.POSTHOG_PROJECT_ID || '').trim();
    const posthogUiHost = (process.env.VITE_POSTHOG_HOST || 'https://us.posthog.com')
      .replace('.i.posthog.com', '.posthog.com')
      .replace(/\/+$/, '');

    const recentSessions = sessions.slice(0, 50).map(s => ({
      ...s,
      replayUrl:
        posthogProjectId && s.posthogSessionId
          ? `${posthogUiHost}/project/${posthogProjectId}/replay/${s.posthogSessionId}`
          : null
    }));

    return res.json({
      visitors: {
        totalVisitors,
        activeSessions,
        totalSessions: sessions.length,
        newVisitors,
        returningVisitors
      },
      devices: countBy(sessions.map(s => s.deviceType)),
      browsers: countBy(sessions.map(s => s.browser)),
      operatingSystems: countBy(sessions.map(s => s.os)),
      locations: countBy(
        sessions
          .map(s => [s.approxCity, s.approxCountry].filter(Boolean).join(', '))
          .filter(Boolean)
      ),
      topFeatures: countBy(events.map(e => e.tabName || e.eventName)),
      topNiches: countBy(searches.map(s => s.businessType)),
      topSearchedLocations: countBy(searches.map(s => s.location)),
      scraping: {
        totalJobs: searches.length,
        successfulJobs,
        failedJobs,
        pausedOrStoppedJobs,
        avgResultsPerJob,
        totalBusinessesReturned
      },
      exports: {
        total: exportLogs.length,
        csv: csvExports,
        xlsx: xlsxExports
      },
      posthogConfigured: Boolean(posthogProjectId),
      recentSessions
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Individual Visitor Session Activity Timeline
adminRouter.get('/sessions/:sessionId', async (req: Request, res: Response) => {
  try {
    const { sessionId } = req.params;
    if (isSupabaseConfigured() && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const admin = getSupabaseAdmin();
      const { data, error } = await admin
        .from('visitor_events')
        .select('*')
        .eq('session_id', sessionId)
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw new Error(error.message);
      return res.json(
        (data || []).map((e: any) => ({
          id: e.id,
          sessionId: e.session_id,
          userId: e.user_id,
          eventName: e.event_name,
          tabName: e.tab_name,
          metadata: e.metadata,
          createdAt: e.created_at
        }))
      );
    }

    return res.json(db.getVisitorEvents(sessionId));
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Admin-Only Database Backup Download (Supabase in prod, local DB fallback in dev)
adminRouter.get('/backup', async (req: Request, res: Response) => {
  try {
    let snapshot: any;

    if (isSupabaseConfigured() && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const admin = getSupabaseAdmin();
      const [searches, bizCountRes, leads, deletedLeads, excelLeads, appointments, reminders] = await Promise.all([
        fetchAllPaginated(async (from, to) => {
          const { data, error } = await admin.from('searches').select('*').order('created_at', { ascending: false }).order('id', { ascending: true }).range(from, to);
          if (error) throw new Error(error.message);
          return data || [];
        }),
        admin.from('businesses').select('*', { count: 'exact', head: true }),
        fetchAllPaginated(async (from, to) => {
          const { data, error } = await admin.from('leads').select('*').order('created_at', { ascending: false }).order('id', { ascending: true }).range(from, to);
          if (error) throw new Error(error.message);
          return data || [];
        }),
        fetchAllPaginated(async (from, to) => {
          const { data, error } = await admin.from('deleted_leads').select('*').order('deleted_at', { ascending: false }).order('id', { ascending: true }).range(from, to);
          if (error) throw new Error(error.message);
          return data || [];
        }),
        fetchAllPaginated(async (from, to) => {
          const { data, error } = await admin.from('excel_leads').select('*').order('created_at', { ascending: false }).order('id', { ascending: true }).range(from, to);
          if (error) throw new Error(error.message);
          return data || [];
        }),
        fetchAllPaginated(async (from, to) => {
          const { data, error } = await admin.from('appointments').select('*').order('start_date_time_iso', { ascending: true }).order('id', { ascending: true }).range(from, to);
          if (error) throw new Error(error.message);
          return data || [];
        }),
        fetchAllPaginated(async (from, to) => {
          const { data, error } = await admin.from('reminders').select('*').order('due_date_time_iso', { ascending: true }).order('id', { ascending: true }).range(from, to);
          if (error) throw new Error(error.message);
          return data || [];
        })
      ]);

      if (bizCountRes.error) throw new Error(bizCountRes.error.message);

      snapshot = {
        exportedAt: new Date().toISOString(),
        source: 'supabase',
        searches: searches.map(mapSearchRow),
        businessesCount: bizCountRes.count || 0,
        leads: leads.map(mapLeadRow),
        deletedLeadsCount: deletedLeads.length,
        excelLeads: excelLeads.map(mapExcelLeadRow),
        appointments: appointments.map(mapAppointmentRow),
        reminders: reminders.map(mapReminderRow)
      };
    } else {
      snapshot = {
        exportedAt: new Date().toISOString(),
        source: 'local_json',
        searches: db.getAllSearches(),
        businessesCount: db.getAllBusinesses().length,
        leads: db.getAllLeads(),
        deletedLeadsCount: db.getDeletedLeads().length,
        excelLeads: db.getAllExcelLeads(),
        appointments: db.getAllAppointments(),
        reminders: db.getAllReminders()
      };
    }

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="salespulse_backup_${Date.now()}.json"`);
    return res.status(200).send(JSON.stringify(snapshot, null, 2));
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default adminRouter;
