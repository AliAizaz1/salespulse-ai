export type SearchMode = 'LIVE' | 'CACHED' | 'DEMO';

export type SearchStatus = 
  | 'DRAFT'
  | 'QUEUED'
  | 'RUNNING'
  | 'PAUSED'
  | 'STOPPING'
  | 'STOPPED'
  | 'COMPLETED'
  | 'PARTIAL'
  | 'FAILED';

export type LeadPriority = 'HOT' | 'WARM' | 'LOW';

export type WebsiteStatus = 'ACTIVE' | 'NO_WEBSITE' | 'UNAVAILABLE' | 'BLOCKED' | 'UNKNOWN';

export type EmailStatus = 'PUBLIC - VERIFIED' | 'PUBLIC - UNVERIFIED' | 'NOT VERIFIED' | 'NO PUBLIC EMAIL';

export interface GeographicUnit {
  city: string;
  state: string;
  metroArea?: string;
  zipCode?: string;
  queryVariations: string[];
}

export interface QueryPlan {
  location: string;
  state: string;
  primaryCategory: string;
  discoveryUnitsCount: number;
  citiesCount: number;
  queryVariationsCount: number;
  totalPlannedSearches: number;
  completedSearches: number;
  units: GeographicUnit[];
}

export interface SearchJob {
  id: string;
  title: string;
  businessType: string;
  location: string;
  targetCount: number;
  mode: SearchMode;
  status: SearchStatus;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  totalDiscovered: number;
  uniqueBusinesses: number;
  duplicatesRemoved: number;
  websitesFound: number;
  publicEmailsFound: number;
  publicPhonesFound: number;
  hotLeadsCount: number;
  warmLeadsCount: number;
  lowLeadsCount: number;
  queryPlan: QueryPlan;
  completionReason?: string;
  stoppedByUser?: boolean;
}

export interface WebsiteScores {
  overall: number;
  design: number;
  mobile: number;
  conversion: number;
  seo: number;
  technical: number;
  trust: number;
}

export interface BusinessRecord {
  id: string;
  searchId: string;
  providerPlaceId: string;
  name: string;
  category: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  country: string;
  phone: string;
  website: string;
  websiteStatus: WebsiteStatus;
  providerProfileUrl?: string;
  rating: number;
  reviewCount: number;
  businessStatus: string;
  latitude: number;
  longitude: number;
  categories: string[];
  source: string;
  sourceQuery: string;
  firstSeenAt: string;
  lastSeenAt: string;
  mode: SearchMode;
  
  // Analysis & Scoring
  websiteScore: number;
  scoresBreakdown?: WebsiteScores;
  opportunityScore: number;
  priority: LeadPriority;
  googleMismatchLevel: 'VERY HIGH' | 'HIGH' | 'MODERATE' | 'LOW';
  recommendedService: string;
  
  // Contact Info
  publicEmail: string;
  emailStatus: EmailStatus;
  mxVerified: boolean;

  // AI Intelligence
  aiSummary: string;
  salesAngle: string;
  digitalWeaknesses: string[];
  strengths: string[];
  
  analyzedAt?: string;
}

export interface SearchEvent {
  id: string;
  searchId: string;
  timestamp: string;
  type: 
    | 'search_started'
    | 'query_started'
    | 'business_found'
    | 'business_deduplicated'
    | 'website_check_started'
    | 'website_check_completed'
    | 'analysis_completed'
    | 'contact_found'
    | 'lead_scored'
    | 'search_progress'
    | 'search_completed'
    | 'search_failed';
  message: string;
  data?: any;
}

export interface SearchParams {
  query: string;
  location: string;
  businessType: string;
  lat?: number;
  lng?: number;
  radiusMeters?: number;
  maxResults?: number;
  pageToken?: string;
}

export interface DiscoveryPage {
  businesses: Partial<BusinessRecord>[];
  nextPageToken?: string;
  totalAvailable?: number;
}

export interface SystemSettings {
  googleMapsApiKey: string;
  yelpApiKey: string;
  aiApiKey: string;
  aiProvider: 'gemini' | 'openai';
  enableEmailVerification: boolean;
  crawlDepthMaxPages: number;
  concurrencyDiscovery: number;
  concurrencyWebsite: number;
  concurrencyAnalysis: number;
  demoMode: boolean;
  freshnessTtlDays: number;
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPass?: string;
  smtpSecure?: boolean;
}

// ================= CRM & LEAD MANAGEMENT SYSTEM TYPES =================

export type LeadStatus = 'NEW' | 'INTERESTED' | 'NOT_INTERESTED' | 'SCHEDULED' | 'TALK_LATER' | 'DNC';

export type CallOutcome = 
  | 'NO_ANSWER'
  | 'LEFT_VOICEMAIL'
  | 'GATEKEEPER'
  | 'SPOKE_WITH_OWNER'
  | 'MEETING_BOOKED'
  | 'NOT_INTERESTED'
  | 'CALLBACK_REQUESTED';

export type ReminderType = 'CALLBACK' | 'FOLLOW_UP' | 'SCHEDULED_CALL' | 'MEETING' | 'OTHER';

export type ReminderStatus = 'PENDING' | 'COMPLETED' | 'CANCELED' | 'EXPIRED';

export type EmailDeliveryStatus = 'NOT_ATTEMPTED' | 'SENT' | 'FAILED' | 'UNCONFIGURED';

export interface LeadNote {
  id: string;
  leadId: string;
  content: string;
  author: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CallLog {
  id: string;
  leadId: string;
  outcome: CallOutcome;
  callDate: string;
  durationSeconds?: number;
  notes: string;
  nextAction?: string;
  callbackDate?: string;
  createdAt: string;
}

export interface LeadActivity {
  id: string;
  leadId: string;
  type: 
    | 'CREATED' 
    | 'STATUS_CHANGE' 
    | 'CALL_LOGGED' 
    | 'NOTE_ADDED' 
    | 'NOTE_DELETED' 
    | 'REMINDER_SCHEDULED' 
    | 'REMINDER_COMPLETED' 
    | 'REMINDER_CANCELED' 
    | 'MEETING_SCHEDULED'
    | 'MEETING_COMPLETED'
    | 'MEETING_CANCELLED'
    | 'MEETING_RESCHEDULED'
    | 'DNC_MARKED' 
    | 'UPDATED';
  description: string;
  timestamp: string;
  metadata?: any;
}

export interface ReminderRecord {
  id: string;
  leadId: string;
  companyName: string;
  contactName?: string;
  phone?: string;
  title: string;
  description?: string;
  dueDate: string; // YYYY-MM-DD
  dueTime: string; // HH:mm
  durationMinutes?: number; // duration in minutes, default 30
  dueDateTimeIso: string;
  timeZone: string; // default 'Asia/Karachi'
  type: ReminderType;
  emailNotification: boolean;
  recipientEmail: string;
  status: ReminderStatus;
  emailDeliveryStatus: EmailDeliveryStatus;
  emailDeliveryError?: string;
  emailSentAt?: string;
  createdAt: string;
  completedAt?: string;
}

export interface LeadRecord {
  id: string;
  sourceProspectId?: string;
  sourceSearchId?: string;
  companyName: string;
  ownerName: string;
  phone: string;
  website: string;
  email: string;
  address: string;
  city: string;
  state: string;
  zip?: string;
  rating?: number;
  reviewCount?: number;
  category?: string;
  recommendedService?: string;
  status: LeadStatus;
  isDialed?: boolean;
  dialedAt?: string;
  lastContactedAt?: string;
  nextFollowUpAt?: string;
  nextFollowUpDate?: string;
  nextFollowUpTime?: string;
  nextFollowUpTimeZone?: string;
  notes: LeadNote[];
  activities: LeadActivity[];
  callLogs: CallLog[];
  createdAt: string;
  updatedAt: string;
}

export interface DeletedLeadRecord extends LeadRecord {
  deletedAt: string;
  deletedReason?: string;
}

// ================= CALENDAR & MEETING SCHEDULER TYPES =================

export type AppointmentType = 
  | 'CLIENT_MEETING' 
  | 'DISCOVERY_CALL' 
  | 'SALES_CALL' 
  | 'FOLLOW_UP_CALL' 
  | 'DEMO_PRESENTATION' 
  | 'CONSULTATION' 
  | 'OTHER';

export type AppointmentStatus = 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export interface AppointmentRecord {
  id: string;
  title: string;
  clientName: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  website?: string;
  leadId?: string;
  type: AppointmentType;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  durationMinutes: number; // e.g. 15, 30, 45, 60, 90
  timeZone: string; // default 'Asia/Karachi'
  startDateTimeIso: string;
  endDateTimeIso: string;
  locationOrLink?: string; // Meeting link or physical address
  description?: string;
  internalNotes?: string;
  status: AppointmentStatus;
  emailReminderOffsetMinutes?: number; // 0 (at time), 15, 30, 60, 1440
  reminderId?: string;
  outcomeNotes?: string;
  completedAt?: string;
  cancelledAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppointmentConflictDetails {
  id: string;
  title: string;
  clientName: string;
  contactPerson?: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  timeZone: string;
  type: AppointmentType;
}

export interface ExcelLeadRecord {
  id: string;
  businessName: string;
  founderName: string;
  website: string;
  phone: string;
  email: string;
  city?: string;
  category?: string;
  notes?: string;
  sourceFile?: string;
  status: LeadStatus;
  isDialed?: boolean;
  dialedAt?: string;
  movedToCrmLeadId?: string;
  createdAt: string;
  updatedAt: string;
}

