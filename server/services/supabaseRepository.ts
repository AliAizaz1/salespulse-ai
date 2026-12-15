import { getSupabaseForUser, VerifiedUserContext } from './supabaseClient.js';
import {
  SearchJob,
  BusinessRecord,
  LeadRecord,
  ExcelLeadRecord,
  ReminderRecord,
  AppointmentRecord,
  DeletedLeadRecord,
  SystemSettings
} from '../types.js';

// ============================================================================
// Pure Row <-> Domain Mappers (shared by UserScopedSupabaseRepo & Migration)
// ============================================================================

export function mapSearchRow(row: any): SearchJob {
  return {
    id: row.id,
    title: row.title,
    businessType: row.business_type,
    location: row.location,
    targetCount: row.target_count,
    mode: row.mode,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at || undefined,
    totalDiscovered: row.total_discovered,
    uniqueBusinesses: row.unique_businesses,
    duplicatesRemoved: row.duplicates_removed,
    websitesFound: row.websites_found,
    publicEmailsFound: row.public_emails_found,
    publicPhonesFound: row.public_phones_found,
    hotLeadsCount: row.hot_leads_count,
    warmLeadsCount: row.warm_leads_count,
    lowLeadsCount: row.low_leads_count,
    queryPlan: row.query_plan,
    completionReason: row.error_message || undefined
  };
}

export function mapSearchToRow(search: SearchJob, userId: string) {
  return {
    id: search.id,
    user_id: userId,
    title: search.title,
    business_type: search.businessType,
    location: search.location,
    target_count: search.targetCount || 100,
    mode: search.mode || 'LIVE',
    status: search.status || 'DRAFT',
    total_discovered: search.totalDiscovered || 0,
    unique_businesses: search.uniqueBusinesses || 0,
    duplicates_removed: search.duplicatesRemoved || 0,
    websites_found: search.websitesFound || 0,
    public_emails_found: search.publicEmailsFound || 0,
    public_phones_found: search.publicPhonesFound || 0,
    hot_leads_count: search.hotLeadsCount || 0,
    warm_leads_count: search.warmLeadsCount || 0,
    low_leads_count: search.lowLeadsCount || 0,
    query_plan: search.queryPlan || {},
    error_message: search.completionReason || null,
    created_at: search.createdAt,
    updated_at: search.updatedAt,
    completed_at: search.completedAt || null
  };
}

export function mapBusinessRow(row: any): BusinessRecord {
  return {
    id: row.id,
    searchId: row.search_id,
    providerPlaceId: row.provider_place_id,
    name: row.name,
    category: row.category,
    address: row.address,
    city: row.city,
    state: row.state,
    zip: row.zip,
    country: row.country,
    phone: row.phone,
    website: row.website,
    websiteStatus: row.website_status,
    providerProfileUrl: row.provider_profile_url,
    rating: row.rating,
    reviewCount: row.review_count,
    businessStatus: row.business_status,
    latitude: row.latitude,
    longitude: row.longitude,
    categories: row.categories || [],
    source: row.source,
    sourceQuery: row.source_query,
    firstSeenAt: row.first_seen_at,
    lastSeenAt: row.last_seen_at,
    mode: row.mode,
    websiteScore: row.website_score,
    scoresBreakdown: row.scores_breakdown,
    opportunityScore: row.opportunity_score,
    priority: row.priority,
    googleMismatchLevel: row.google_mismatch_level,
    recommendedService: row.recommended_service,
    publicEmail: row.public_email,
    emailStatus: row.email_status,
    mxVerified: row.mx_verified,
    aiSummary: row.ai_summary,
    salesAngle: row.sales_angle,
    digitalWeaknesses: row.digital_weaknesses || [],
    strengths: row.strengths || [],
    analyzedAt: row.analyzed_at || undefined
  };
}

export function mapBusinessToRow(b: BusinessRecord, userId: string) {
  return {
    id: b.id,
    user_id: userId,
    search_id: b.searchId,
    provider_place_id: b.providerPlaceId || b.id,
    name: b.name,
    category: b.category || '',
    address: b.address || '',
    city: b.city || '',
    state: b.state || '',
    zip: b.zip || '',
    country: b.country || 'US',
    phone: b.phone || '',
    website: b.website || '',
    website_status: b.websiteStatus || 'UNKNOWN',
    provider_profile_url: b.providerProfileUrl || '',
    rating: b.rating || 0,
    review_count: b.reviewCount || 0,
    business_status: b.businessStatus || 'OPERATIONAL',
    latitude: b.latitude || 0,
    longitude: b.longitude || 0,
    categories: b.categories || [],
    source: b.source || '',
    source_query: b.sourceQuery || '',
    mode: b.mode || 'LIVE',
    website_score: b.websiteScore || 0,
    scores_breakdown: b.scoresBreakdown || null,
    opportunity_score: b.opportunityScore || 0,
    priority: b.priority || 'LOW',
    google_mismatch_level: b.googleMismatchLevel || 'LOW',
    recommended_service: b.recommendedService || '',
    public_email: b.publicEmail || '',
    email_status: b.emailStatus || 'NO PUBLIC EMAIL',
    mx_verified: Boolean(b.mxVerified),
    ai_summary: b.aiSummary || '',
    sales_angle: b.salesAngle || '',
    digital_weaknesses: b.digitalWeaknesses || [],
    strengths: b.strengths || [],
    first_seen_at: b.firstSeenAt || new Date().toISOString(),
    last_seen_at: b.lastSeenAt || new Date().toISOString(),
    analyzed_at: b.analyzedAt || null
  };
}

export function mapLeadRow(row: any): LeadRecord {
  return {
    id: row.id,
    sourceProspectId: row.source_prospect_id || undefined,
    sourceSearchId: row.source_search_id || undefined,
    companyName: row.company_name,
    ownerName: row.owner_name || '',
    phone: row.phone || '',
    website: row.website || '',
    email: row.email || '',
    address: row.address || '',
    city: row.city || '',
    state: row.state || '',
    zip: row.zip || undefined,
    rating: row.rating ?? undefined,
    reviewCount: row.review_count ?? undefined,
    category: row.category || undefined,
    recommendedService: row.recommended_service || undefined,
    status: row.status,
    isDialed: Boolean(row.is_dialed),
    dialedAt: row.dialed_at || undefined,
    lastContactedAt: row.last_contacted_at || undefined,
    nextFollowUpAt: row.next_follow_up_at || undefined,
    nextFollowUpDate: row.next_follow_up_date || undefined,
    nextFollowUpTime: row.next_follow_up_time || undefined,
    nextFollowUpTimeZone: row.next_follow_up_time_zone || undefined,
    notes: Array.isArray(row.notes) ? row.notes : [],
    activities: Array.isArray(row.activities) ? row.activities : [],
    callLogs: Array.isArray(row.call_logs) ? row.call_logs : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function mapLeadToRow(l: LeadRecord, userId: string) {
  return {
    id: l.id,
    user_id: userId,
    source_prospect_id: l.sourceProspectId || null,
    source_search_id: l.sourceSearchId || null,
    company_name: l.companyName,
    owner_name: l.ownerName || '',
    phone: l.phone || '',
    website: l.website || '',
    email: l.email || '',
    address: l.address || '',
    city: l.city || '',
    state: l.state || '',
    zip: l.zip || null,
    rating: l.rating ?? null,
    review_count: l.reviewCount ?? null,
    category: l.category || null,
    recommended_service: l.recommendedService || null,
    status: l.status || 'NEW',
    is_dialed: Boolean(l.isDialed),
    dialed_at: l.dialedAt || null,
    last_contacted_at: l.lastContactedAt || null,
    next_follow_up_at: l.nextFollowUpAt || null,
    next_follow_up_date: l.nextFollowUpDate || null,
    next_follow_up_time: l.nextFollowUpTime || null,
    next_follow_up_time_zone: l.nextFollowUpTimeZone || null,
    notes: l.notes || [],
    activities: l.activities || [],
    call_logs: l.callLogs || [],
    created_at: l.createdAt || new Date().toISOString(),
    updated_at: l.updatedAt || new Date().toISOString()
  };
}

export function mapExcelLeadRow(row: any): ExcelLeadRecord {
  return {
    id: row.id,
    businessName: row.business_name,
    founderName: row.founder_name || '',
    website: row.website || '',
    phone: row.phone || '',
    email: row.email || '',
    city: row.city || undefined,
    category: row.category || undefined,
    notes: row.notes || undefined,
    sourceFile: row.source_file || undefined,
    status: row.status,
    isDialed: Boolean(row.is_dialed),
    dialedAt: row.dialed_at || undefined,
    movedToCrmLeadId: row.moved_to_crm_lead_id || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function mapExcelLeadToRow(l: ExcelLeadRecord, userId: string) {
  return {
    id: l.id,
    user_id: userId,
    business_name: l.businessName,
    founder_name: l.founderName || '',
    website: l.website || '',
    phone: l.phone || '',
    email: l.email || '',
    city: l.city || null,
    category: l.category || null,
    notes: l.notes || null,
    source_file: l.sourceFile || null,
    status: l.status || 'NEW',
    is_dialed: Boolean(l.isDialed),
    dialed_at: l.dialedAt || null,
    moved_to_crm_lead_id: l.movedToCrmLeadId || null,
    created_at: l.createdAt || new Date().toISOString(),
    updated_at: l.updatedAt || new Date().toISOString()
  };
}

export function mapReminderRow(row: any): ReminderRecord {
  return {
    id: row.id,
    leadId: row.lead_id,
    companyName: row.company_name,
    contactName: row.contact_name || undefined,
    phone: row.phone || undefined,
    title: row.title,
    description: row.description || undefined,
    dueDate: row.due_date,
    dueTime: row.due_time,
    durationMinutes: row.duration_minutes ?? 30,
    dueDateTimeIso: row.due_date_time_iso,
    timeZone: row.time_zone || 'Asia/Karachi',
    type: row.type,
    emailNotification: Boolean(row.email_notification),
    recipientEmail: row.recipient_email || '',
    status: row.status,
    emailDeliveryStatus: row.email_delivery_status || 'NOT_ATTEMPTED',
    emailDeliveryError: row.email_delivery_error || undefined,
    emailSentAt: row.email_sent_at || undefined,
    createdAt: row.created_at,
    completedAt: row.completed_at || undefined
  };
}

export function mapReminderToRow(r: ReminderRecord, userId: string) {
  return {
    id: r.id,
    user_id: userId,
    lead_id: r.leadId,
    company_name: r.companyName,
    contact_name: r.contactName || null,
    phone: r.phone || null,
    title: r.title,
    description: r.description || null,
    due_date: r.dueDate,
    due_time: r.dueTime,
    duration_minutes: r.durationMinutes ?? 30,
    due_date_time_iso: r.dueDateTimeIso,
    time_zone: r.timeZone || 'Asia/Karachi',
    type: r.type || 'FOLLOW_UP',
    email_notification: Boolean(r.emailNotification),
    recipient_email: r.recipientEmail || '',
    status: r.status === 'EXPIRED' ? 'PENDING' : r.status || 'PENDING',
    email_delivery_status: r.emailDeliveryStatus || 'NOT_ATTEMPTED',
    email_delivery_error: r.emailDeliveryError || null,
    email_sent_at: r.emailSentAt || null,
    created_at: r.createdAt || new Date().toISOString(),
    completed_at: r.completedAt || null
  };
}

export function mapAppointmentRow(row: any): AppointmentRecord {
  return {
    id: row.id,
    title: row.title,
    clientName: row.client_name,
    contactPerson: row.contact_person || undefined,
    phone: row.phone || undefined,
    email: row.email || undefined,
    website: row.website || undefined,
    leadId: row.lead_id || undefined,
    type: row.type,
    date: row.date,
    startTime: row.start_time,
    endTime: row.end_time,
    durationMinutes: row.duration_minutes,
    timeZone: row.time_zone || 'Asia/Karachi',
    startDateTimeIso: row.start_date_time_iso,
    endDateTimeIso: row.end_date_time_iso,
    locationOrLink: row.location_or_link || undefined,
    description: row.description || undefined,
    internalNotes: row.internal_notes || undefined,
    status: row.status,
    emailReminderOffsetMinutes: row.email_reminder_offset_minutes ?? undefined,
    reminderId: row.reminder_id || undefined,
    outcomeNotes: row.outcome_notes || undefined,
    completedAt: row.completed_at || undefined,
    cancelledAt: row.cancelled_at || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function mapAppointmentToRow(a: AppointmentRecord, userId: string) {
  return {
    id: a.id,
    user_id: userId,
    title: a.title,
    client_name: a.clientName,
    contact_person: a.contactPerson || null,
    phone: a.phone || null,
    email: a.email || null,
    website: a.website || null,
    lead_id: a.leadId || null,
    type: a.type || 'CLIENT_MEETING',
    date: a.date,
    start_time: a.startTime,
    end_time: a.endTime,
    duration_minutes: a.durationMinutes || 30,
    time_zone: a.timeZone || 'Asia/Karachi',
    start_date_time_iso: a.startDateTimeIso,
    end_date_time_iso: a.endDateTimeIso,
    location_or_link: a.locationOrLink || null,
    description: a.description || null,
    internal_notes: a.internalNotes || null,
    status: a.status || 'SCHEDULED',
    email_reminder_offset_minutes: a.emailReminderOffsetMinutes ?? null,
    reminder_id: a.reminderId || null,
    outcome_notes: a.outcomeNotes || null,
    completed_at: a.completedAt || null,
    cancelled_at: a.cancelledAt || null,
    created_at: a.createdAt || new Date().toISOString(),
    updated_at: a.updatedAt || new Date().toISOString()
  };
}

export const POSTGREST_PAGE_SIZE = 1000;

/**
 * Fetches all rows across PostgREST 1,000-row pages using .range(from, to),
 * deduplicating by `id` if present to prevent duplicate/shifted rows.
 */
export async function fetchAllPaginated<T extends { id?: string }>(
  fetchPage: (from: number, to: number) => Promise<T[]>,
  pageSize = POSTGREST_PAGE_SIZE
): Promise<T[]> {
  const all: T[] = [];
  const seen = new Set<string>();
  let from = 0;

  while (true) {
    const page = await fetchPage(from, from + pageSize - 1);
    for (const row of page) {
      if (row && typeof row.id === 'string') {
        if (seen.has(row.id)) continue;
        seen.add(row.id);
      }
      all.push(row);
    }
    if (page.length < pageSize) break;
    from += pageSize;
  }

  return all;
}

/**
 * User-scoped Supabase repository.
 * Every method uses the visitor's own JWT (`getSupabaseForUser(auth.jwt)`)
 * AND explicitly filters by `auth.userId`, ensuring service-role never
 * bypasses application-level or database-level user isolation.
 */
export class UserScopedSupabaseRepo {
  private auth: VerifiedUserContext;

  constructor(auth: VerifiedUserContext) {
    this.auth = auth;
  }

  private client() {
    return getSupabaseForUser(this.auth.jwt);
  }

  // ---- Searches ----
  async getSearches(): Promise<SearchJob[]> {
    const { data, error } = await this.client()
      .from('searches')
      .select('*')
      .eq('user_id', this.auth.userId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []).map(mapSearchRow);
  }

  async getSearch(searchId: string): Promise<SearchJob | null> {
    const { data, error } = await this.client()
      .from('searches')
      .select('*')
      .eq('user_id', this.auth.userId)
      .eq('id', searchId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapSearchRow(data) : null;
  }

  async upsertSearch(search: SearchJob): Promise<void> {
    const { error } = await this.client()
      .from('searches')
      .upsert(mapSearchToRow(search, this.auth.userId));
    if (error) throw new Error(error.message);
  }

  async deleteSearch(searchId: string): Promise<boolean> {
    const { error, count } = await this.client()
      .from('searches')
      .delete({ count: 'exact' })
      .eq('user_id', this.auth.userId)
      .eq('id', searchId);
    if (error) throw new Error(error.message);
    return (count || 0) > 0;
  }

  async deleteAllSearches(): Promise<void> {
    const { error } = await this.client()
      .from('searches')
      .delete()
      .eq('user_id', this.auth.userId);
    if (error) throw new Error(error.message);
  }

  // ---- Businesses ----
  async getBusinesses(searchId?: string): Promise<BusinessRecord[]> {
    const rows = await fetchAllPaginated(async (from, to) => {
      let query = this.client()
        .from('businesses')
        .select('*')
        .eq('user_id', this.auth.userId);
      if (searchId) query = query.eq('search_id', searchId);

      const { data, error } = await query
        .order('opportunity_score', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to);
      if (error) throw new Error(error.message);
      return data || [];
    });
    return rows.map(mapBusinessRow);
  }

  async getBusiness(id: string): Promise<BusinessRecord | null> {
    const { data, error } = await this.client()
      .from('businesses')
      .select('*')
      .eq('user_id', this.auth.userId)
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapBusinessRow(data) : null;
  }

  async upsertBusiness(b: BusinessRecord): Promise<void> {
    const { error } = await this.client()
      .from('businesses')
      .upsert(mapBusinessToRow(b, this.auth.userId));
    if (error) throw new Error(error.message);
  }

  // ---- Search Events (Ordered Replay Support) ----
  async appendSearchEvent(evt: { id: string; searchId: string; type: string; message: string; data?: any; timestamp: string }) {
    const { error } = await this.client()
      .from('search_events')
      .insert({
        id: evt.id,
        user_id: this.auth.userId,
        search_id: evt.searchId,
        type: evt.type,
        message: evt.message,
        data: evt.data || null,
        timestamp: evt.timestamp
      });
    if (error) throw new Error(error.message);
  }

  async getSearchEventsAfter(searchId: string, afterSeq = 0) {
    const { data, error } = await this.client()
      .from('search_events')
      .select('*')
      .eq('user_id', this.auth.userId)
      .eq('search_id', searchId)
      .gt('seq', afterSeq)
      .order('seq', { ascending: true });
    if (error) throw new Error(error.message);
    return data || [];
  }

  // ---- Export Logs ----
  async logExport(format: 'csv' | 'xlsx', source: string, rowCount: number) {
    const { error } = await this.client()
      .from('export_logs')
      .insert({
        id: `exp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        user_id: this.auth.userId,
        format,
        source,
        row_count: rowCount
      });
    if (error) throw new Error(error.message);
  }

  // ---- CRM Leads ----
  async getLeads(): Promise<LeadRecord[]> {
    const rows = await fetchAllPaginated(async (from, to) => {
      const { data, error } = await this.client()
        .from('leads')
        .select('*')
        .eq('user_id', this.auth.userId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to);
      if (error) throw new Error(error.message);
      return data || [];
    });
    return rows.map(mapLeadRow);
  }

  async getLead(id: string): Promise<LeadRecord | null> {
    const { data, error } = await this.client()
      .from('leads')
      .select('*')
      .eq('user_id', this.auth.userId)
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapLeadRow(data) : null;
  }

  async upsertLead(lead: LeadRecord): Promise<void> {
    const { error } = await this.client()
      .from('leads')
      .upsert(mapLeadToRow(lead, this.auth.userId));
    if (error) throw new Error(error.message);
  }

  async upsertLeads(leads: LeadRecord[]): Promise<void> {
    if (leads.length === 0) return;
    for (let i = 0; i < leads.length; i += 200) {
      const chunk = leads.slice(i, i + 200).map(l => mapLeadToRow(l, this.auth.userId));
      const { error } = await this.client().from('leads').upsert(chunk);
      if (error) throw new Error(error.message);
    }
  }

  async deleteLead(id: string): Promise<void> {
    const { error } = await this.client()
      .from('leads')
      .delete()
      .eq('user_id', this.auth.userId)
      .eq('id', id);
    if (error) throw new Error(error.message);
  }

  async deleteLeads(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const { error } = await this.client()
      .from('leads')
      .delete()
      .eq('user_id', this.auth.userId)
      .in('id', ids);
    if (error) throw new Error(error.message);
  }

  async deleteAllLeads(): Promise<void> {
    const { error } = await this.client()
      .from('leads')
      .delete()
      .eq('user_id', this.auth.userId);
    if (error) throw new Error(error.message);
  }

  // ---- Deleted Leads (Recycle Bin) ----
  async getDeletedLeads(): Promise<DeletedLeadRecord[]> {
    const rows = await fetchAllPaginated(async (from, to) => {
      const { data, error } = await this.client()
        .from('deleted_leads')
        .select('*')
        .eq('user_id', this.auth.userId)
        .order('deleted_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to);
      if (error) throw new Error(error.message);
      return data || [];
    });
    return rows.map(r => ({
      ...(r.payload || {}),
      deletedAt: r.deleted_at,
      deletedReason: r.deleted_reason || undefined
    }));
  }

  async getDeletedLead(id: string): Promise<DeletedLeadRecord | null> {
    const { data, error } = await this.client()
      .from('deleted_leads')
      .select('*')
      .eq('user_id', this.auth.userId)
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    return {
      ...(data.payload || {}),
      deletedAt: data.deleted_at,
      deletedReason: data.deleted_reason || undefined
    };
  }

  async upsertDeletedLead(d: DeletedLeadRecord): Promise<void> {
    const { error } = await this.client()
      .from('deleted_leads')
      .upsert({
        id: d.id,
        user_id: this.auth.userId,
        payload: d,
        deleted_at: d.deletedAt || new Date().toISOString(),
        deleted_reason: d.deletedReason || null
      });
    if (error) throw new Error(error.message);
  }

  async upsertDeletedLeads(items: DeletedLeadRecord[]): Promise<void> {
    if (items.length === 0) return;
    for (let i = 0; i < items.length; i += 200) {
      const chunk = items.slice(i, i + 200).map(d => ({
        id: d.id,
        user_id: this.auth.userId,
        payload: d,
        deleted_at: d.deletedAt || new Date().toISOString(),
        deleted_reason: d.deletedReason || null
      }));
      const { error } = await this.client().from('deleted_leads').upsert(chunk);
      if (error) throw new Error(error.message);
    }
  }

  async deleteDeletedLead(id: string): Promise<void> {
    const { error } = await this.client()
      .from('deleted_leads')
      .delete()
      .eq('user_id', this.auth.userId)
      .eq('id', id);
    if (error) throw new Error(error.message);
  }

  async emptyDeletedLeads(): Promise<void> {
    const { error } = await this.client()
      .from('deleted_leads')
      .delete()
      .eq('user_id', this.auth.userId);
    if (error) throw new Error(error.message);
  }

  // ---- Excel Leads ----
  async getExcelLeads(): Promise<ExcelLeadRecord[]> {
    const rows = await fetchAllPaginated(async (from, to) => {
      const { data, error } = await this.client()
        .from('excel_leads')
        .select('*')
        .eq('user_id', this.auth.userId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to);
      if (error) throw new Error(error.message);
      return data || [];
    });
    return rows.map(mapExcelLeadRow);
  }

  async getExcelLead(id: string): Promise<ExcelLeadRecord | null> {
    const { data, error } = await this.client()
      .from('excel_leads')
      .select('*')
      .eq('user_id', this.auth.userId)
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapExcelLeadRow(data) : null;
  }

  async upsertExcelLead(lead: ExcelLeadRecord): Promise<void> {
    const { error } = await this.client()
      .from('excel_leads')
      .upsert(mapExcelLeadToRow(lead, this.auth.userId));
    if (error) throw new Error(error.message);
  }

  async upsertExcelLeads(leads: ExcelLeadRecord[]): Promise<void> {
    if (leads.length === 0) return;
    for (let i = 0; i < leads.length; i += 200) {
      const chunk = leads.slice(i, i + 200).map(l => mapExcelLeadToRow(l, this.auth.userId));
      const { error } = await this.client().from('excel_leads').upsert(chunk);
      if (error) throw new Error(error.message);
    }
  }

  async deleteExcelLead(id: string): Promise<void> {
    const { error } = await this.client()
      .from('excel_leads')
      .delete()
      .eq('user_id', this.auth.userId)
      .eq('id', id);
    if (error) throw new Error(error.message);
  }

  async deleteExcelLeads(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const { error } = await this.client()
      .from('excel_leads')
      .delete()
      .eq('user_id', this.auth.userId)
      .in('id', ids);
    if (error) throw new Error(error.message);
  }

  async deleteAllExcelLeads(): Promise<void> {
    const { error } = await this.client()
      .from('excel_leads')
      .delete()
      .eq('user_id', this.auth.userId);
    if (error) throw new Error(error.message);
  }

  // ---- Reminders ----
  async getReminders(): Promise<ReminderRecord[]> {
    const { data, error } = await this.client()
      .from('reminders')
      .select('*')
      .eq('user_id', this.auth.userId)
      .order('due_date_time_iso', { ascending: true });
    if (error) throw new Error(error.message);
    return (data || []).map(mapReminderRow);
  }

  async getReminder(id: string): Promise<ReminderRecord | null> {
    const { data, error } = await this.client()
      .from('reminders')
      .select('*')
      .eq('user_id', this.auth.userId)
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapReminderRow(data) : null;
  }

  async upsertReminder(r: ReminderRecord): Promise<void> {
    const { error } = await this.client()
      .from('reminders')
      .upsert(mapReminderToRow(r, this.auth.userId));
    if (error) throw new Error(error.message);
  }

  async deleteReminder(id: string): Promise<void> {
    const { error } = await this.client()
      .from('reminders')
      .delete()
      .eq('user_id', this.auth.userId)
      .eq('id', id);
    if (error) throw new Error(error.message);
  }

  // ---- Appointments (Calendar) ----
  async getAppointments(): Promise<AppointmentRecord[]> {
    const { data, error } = await this.client()
      .from('appointments')
      .select('*')
      .eq('user_id', this.auth.userId)
      .order('start_date_time_iso', { ascending: true });
    if (error) throw new Error(error.message);
    return (data || []).map(mapAppointmentRow);
  }

  async getAppointment(id: string): Promise<AppointmentRecord | null> {
    const { data, error } = await this.client()
      .from('appointments')
      .select('*')
      .eq('user_id', this.auth.userId)
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapAppointmentRow(data) : null;
  }

  async upsertAppointment(a: AppointmentRecord): Promise<void> {
    const { error } = await this.client()
      .from('appointments')
      .upsert(mapAppointmentToRow(a, this.auth.userId));
    if (error) throw new Error(error.message);
  }

  async deleteAppointment(id: string): Promise<void> {
    const { error } = await this.client()
      .from('appointments')
      .delete()
      .eq('user_id', this.auth.userId)
      .eq('id', id);
    if (error) throw new Error(error.message);
  }

  // ---- System Settings (Admin Only) ----
  async getSettings(): Promise<SystemSettings | null> {
    const { data, error } = await this.client()
      .from('system_settings')
      .select('settings')
      .eq('id', 'default')
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data?.settings || null;
  }

  async upsertSettings(settings: SystemSettings): Promise<void> {
    const { error } = await this.client()
      .from('system_settings')
      .upsert({
        id: 'default',
        settings,
        updated_at: new Date().toISOString()
      });
    if (error) throw new Error(error.message);
  }
}
