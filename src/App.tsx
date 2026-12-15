import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Navbar } from './components/Navbar';
import { NewSearch } from './components/NewSearch';
import { LiveSearch } from './components/LiveSearch';
import { ProspectsDirectory } from './components/ProspectsDirectory';
import { ProspectDetailModal } from './components/ProspectDetailModal';
import { SearchHistory } from './components/SearchHistory';
import { SettingsModal } from './components/SettingsModal';
import { LeadsCRM } from './components/LeadsCRM';
import { LeadDetailModal } from './components/LeadDetailModal';
import { ReminderModal } from './components/ReminderModal';
import { CalendarModule } from './components/CalendarModule';
import { MeetingModal } from './components/MeetingModal';
import { MeetingDetailModal } from './components/MeetingDetailModal';
import { DeletedLeadsModal } from './components/DeletedLeadsModal';
import { ExcelLeadsTab } from './components/ExcelLeadsTab';
import { AdminLoginModal } from './components/AdminLoginModal';
import { AdminDashboard } from './components/AdminDashboard';
import { ensureVisitorSession } from './utils/supabaseClient';
import { apiFetch, buildSseUrl } from './utils/apiClient';
import { getVisitorSessionId, getClientDeviceInfo } from './utils/visitorSession';
import { initAnalytics, identifyVisitor, trackEvent } from './utils/analytics';
import { 
  SearchJob, 
  BusinessRecord, 
  SearchEvent, 
  SystemSettings, 
  SearchMode, 
  LeadRecord, 
  DeletedLeadRecord,
  ExcelLeadRecord,
  ReminderRecord, 
  LeadStatus, 
  CallOutcome,
  ReminderType,
  AppointmentRecord,
  AppointmentStatus,
  AppointmentType
} from './types';
import { CheckCircle2, AlertCircle, Info, PhoneCall } from 'lucide-react';

export function App() {
  const [activeTab, setActiveTab] = useState<string>('new');
  const [currentSearch, setCurrentSearch] = useState<SearchJob | undefined>(undefined);
  const [events, setEvents] = useState<SearchEvent[]>([]);
  const [liveBusinesses, setLiveBusinesses] = useState<BusinessRecord[]>([]);
  const [allProspects, setAllProspects] = useState<BusinessRecord[]>([]);
  const [searchHistory, setSearchHistory] = useState<SearchJob[]>([]);
  const [selectedProspect, setSelectedProspect] = useState<BusinessRecord | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isAdminLoginOpen, setIsAdminLoginOpen] = useState(false);
  const [sessionInfo, setSessionInfo] = useState<{
    userId: string;
    isAnonymous: boolean;
    isAdmin: boolean;
  }>({
    userId: '',
    isAnonymous: true,
    isAdmin: false
  });

  // CRM State
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [deletedLeads, setDeletedLeads] = useState<DeletedLeadRecord[]>([]);
  const [excelLeads, setExcelLeads] = useState<ExcelLeadRecord[]>([]);
  const [isExcelLeadsLoading, setIsExcelLeadsLoading] = useState(false);
  const [isFindingWebsites, setIsFindingWebsites] = useState(false);
  const [websiteFinderProgress, setWebsiteFinderProgress] = useState<{
    processed: number;
    total: number;
    found: number;
    notFound: number;
    activeIds: string[];
    currentName?: string;
  } | null>(null);
  const stopWebsiteFinderRef = useRef(false);
  const [isRecycleBinOpen, setIsRecycleBinOpen] = useState(false);
  const [reminders, setReminders] = useState<ReminderRecord[]>([]);
  const [selectedLead, setSelectedLead] = useState<LeadRecord | null>(null);
  const [leadToRemind, setLeadToRemind] = useState<LeadRecord | null>(null);
  const [isReminderModalOpen, setIsReminderModalOpen] = useState(false);
  const [isLeadsLoading, setIsLeadsLoading] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'info' | 'error' } | null>(null);

  // Calendar State
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [selectedAppointment, setSelectedAppointment] = useState<AppointmentRecord | null>(null);
  const [appointmentToEdit, setAppointmentToEdit] = useState<AppointmentRecord | null>(null);
  const [isMeetingModalOpen, setIsMeetingModalOpen] = useState(false);
  const [schedulePrefill, setSchedulePrefill] = useState<{ lead?: LeadRecord; date?: string; time?: string } | undefined>(undefined);

  const showToast = (message: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(prev => (prev?.message === message ? null : prev));
    }, 4000);
  };
  
  const [settings, setSettings] = useState<SystemSettings>({
    googleMapsApiKey: '',
    yelpApiKey: '',
    aiApiKey: '',
    aiProvider: 'gemini',
    enableEmailVerification: true,
    crawlDepthMaxPages: 5,
    concurrencyDiscovery: 5,
    concurrencyWebsite: 5,
    concurrencyAnalysis: 3,
    demoMode: false,
    freshnessTtlDays: 30
  });

  // Load Leads from Server
  const loadLeads = async () => {
    try {
      setIsLeadsLoading(true);
      const res = await apiFetch('/api/leads');
      if (res.ok) {
        const data = await res.json();
        setLeads(data);
      }
    } catch (err) {
      console.error('Error loading leads:', err);
    } finally {
      setIsLeadsLoading(false);
    }
  };

  // Load Reminders from Server
  const loadReminders = async () => {
    try {
      const res = await apiFetch('/api/reminders');
      if (res.ok) {
        const data = await res.json();
        setReminders(data);
      }
    } catch (err) {
      console.error('Error loading reminders:', err);
    }
  };

  // Load Appointments from Server
  const loadAppointments = async () => {
    try {
      const res = await apiFetch('/api/appointments');
      if (res.ok) {
        const data = await res.json();
        setAppointments(data);
      }
    } catch (err) {
      console.error('Error loading appointments:', err);
    }
  };

  // Load Deleted Leads from Recycle Bin
  const loadDeletedLeads = async () => {
    try {
      const res = await apiFetch('/api/leads/deleted');
      if (res.ok) {
        const data = await res.json();
        setDeletedLeads(data);
      }
    } catch (err) {
      console.error('Error loading deleted leads:', err);
    }
  };

  // Load Excel / Manual Leads (Separate Workspace)
  const loadExcelLeads = async () => {
    try {
      setIsExcelLeadsLoading(true);
      const res = await apiFetch('/api/excel-leads');
      if (res.ok) {
        const data = await res.json();
        setExcelLeads(data);
      }
    } catch (err) {
      console.error('Error loading Excel leads:', err);
    } finally {
      setIsExcelLeadsLoading(false);
    }
  };

  // Fetch Initial System Data (Silently initializes anonymous Supabase visitor session if needed)
  const loadInitialData = async () => {
    try {
      await ensureVisitorSession();

      let currentIsAdmin = false;
      const sessRes = await apiFetch('/api/session');
      if (sessRes.ok) {
        const sessData = await sessRes.json();
        currentIsAdmin = Boolean(sessData.isAdmin);
        setSessionInfo({
          userId: sessData.userId || '',
          isAnonymous: Boolean(sessData.isAnonymous),
          isAdmin: currentIsAdmin
        });
        if (sessData.userId) {
          identifyVisitor(sessData.userId, currentIsAdmin);
        }

        // Record visitor session start (non-PII device/browser metadata)
        const device = getClientDeviceInfo();
        apiFetch('/api/telemetry/event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: getVisitorSessionId(),
            eventName: 'session_started',
            tabName: activeTab,
            ...device
          })
        }).catch(() => {});
      }

      if (currentIsAdmin) {
        const sRes = await apiFetch('/api/settings');
        if (sRes.ok) {
          const sData = await sRes.json();
          setSettings(sData);
        }
      }

      const pRes = await apiFetch('/api/prospects');
      if (pRes.ok) {
        const pData = await pRes.json();
        setAllProspects(pData);
      }

      const hRes = await apiFetch('/api/searches');
      if (hRes.ok) {
        const hData = await hRes.json();
        setSearchHistory(hData);
        if (hData.length > 0 && !currentSearch) {
          setCurrentSearch(hData[0]);
        }
      }

      await loadLeads();
      await loadDeletedLeads();
      await loadExcelLeads();
      await loadReminders();
      await loadAppointments();
    } catch (err) {
      console.error('Error loading initial data:', err);
    }
  };

  useEffect(() => {
    initAnalytics();
    loadInitialData();
    if (window.location.hash === '#admin') {
      setIsAdminLoginOpen(true);
    }
  }, []);

  useEffect(() => {
    trackEvent('tab_viewed', { tab: activeTab }, activeTab);
  }, [activeTab]);

  // Set of prospect IDs already in CRM for instantaneous fast lookup
  const { leadProspectIds, leadProspectMap } = useMemo(() => {
    const ids = new Set<string>();
    const map: Record<string, string> = {};
    for (const lead of leads) {
      if (lead.sourceProspectId) {
        ids.add(lead.sourceProspectId);
        map[lead.sourceProspectId] = lead.id;
      }
    }
    return { leadProspectIds: ids, leadProspectMap: map };
  }, [leads]);

  // Today's scheduled meetings count for navbar badge
  const todayMeetingsCount = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    return appointments.filter(a => a.status === 'SCHEDULED' && a.date === today).length;
  }, [appointments]);

  // Subscribe to SSE Event Stream for Current Search (with ?after= auto-reconnect)
  useEffect(() => {
    if (!currentSearch) return;
    let isCancelled = false;
    let eventSource: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let receivedCount = 0;

    apiFetch(`/api/searches/${currentSearch.id}/prospects`)
      .then(res => (res.ok ? res.json() : []))
      .then(data => {
        if (!isCancelled && Array.isArray(data)) setLiveBusinesses(data);
      })
      .catch(err => console.error(err));

    const connectSse = async () => {
      if (isCancelled) return;
      const sseUrl = await buildSseUrl(`/api/searches/${currentSearch.id}/events?after=${receivedCount}`);
      if (isCancelled) return;

      eventSource = new EventSource(sseUrl);

      eventSource.onmessage = (e) => {
        try {
          const event: SearchEvent = JSON.parse(e.data);
          receivedCount++;
          setEvents(prev => (prev.some(p => p.id === event.id) ? prev : [...prev, event]));

          if (event.type === 'lead_scored' && event.data?.business) {
            const newBiz: BusinessRecord = event.data.business;
            setLiveBusinesses(prev => {
              const idx = prev.findIndex(b => b.id === newBiz.id);
              if (idx >= 0) {
                const copy = [...prev];
                copy[idx] = newBiz;
                return copy;
              }
              return [newBiz, ...prev];
            });
            setAllProspects(prev => [newBiz, ...prev.filter(b => b.id !== newBiz.id)]);
          }

          if (event.type === 'search_completed' || event.type === 'search_failed') {
            apiFetch(`/api/searches/${currentSearch.id}`)
              .then(res => (res.ok ? res.json() : null))
              .then(updated => {
                if (updated) {
                  setCurrentSearch(updated);
                  setSearchHistory(prev => prev.map(s => (s.id === updated.id ? updated : s)));
                  trackEvent(
                    event.type === 'search_completed' ? 'scraping_completed' : 'scraping_failed',
                    {
                      search_id: updated.id,
                      status: updated.status,
                      records_returned: updated.totalFound || 0,
                      business_type: updated.businessType,
                      location: updated.location
                    },
                    'live'
                  );
                }
              });
          }
        } catch (err) {
          console.error('SSE event parse error:', err);
        }
      };

      eventSource.onerror = () => {
        if (eventSource) {
          eventSource.close();
          eventSource = null;
        }
        if (!isCancelled && (currentSearch.status === 'RUNNING' || currentSearch.status === 'QUEUED')) {
          reconnectTimer = setTimeout(connectSse, 3000);
        }
      };
    };

    connectSse();

    return () => {
      isCancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (eventSource) eventSource.close();
    };
  }, [currentSearch?.id, currentSearch?.status]);

  // Handle Initiating a Fresh Search
  const handleStartSearch = async (jobData: { businessType: string; location: string; targetCount: number; mode: SearchMode }) => {
    trackEvent('search_submitted', {
      business_type: jobData.businessType,
      location: jobData.location,
      target_count: jobData.targetCount,
      mode: jobData.mode
    }, 'search');

    try {
      const createRes = await apiFetch('/api/searches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(jobData)
      });

      if (!createRes.ok) {
        const errBody = await createRes.json().catch(() => ({}));
        trackEvent('api_request_failed', {
          endpoint: '/api/searches',
          status: createRes.status,
          error: errBody.error || 'Failed to create search job'
        }, 'search');
        throw new Error(errBody.error || 'Failed to create search job');
      }

      const newJob: SearchJob = await createRes.json();
      setCurrentSearch(newJob);
      setEvents([]);
      setLiveBusinesses([]);
      setActiveTab('live');

      trackEvent('scraping_started', {
        search_id: newJob.id,
        business_type: jobData.businessType,
        location: jobData.location,
        target_count: jobData.targetCount,
        mode: jobData.mode
      }, 'live');

      // Trigger Orchestrator worker execution
      await apiFetch(`/api/searches/${newJob.id}/start`, { method: 'POST' });

      // Refresh Search History list
      setSearchHistory(prev => [newJob, ...prev]);
    } catch (err: any) {
      alert(`Error initiating search: ${err.message}`);
    }
  };

  // Handle Stop Search
  const handleStopSearch = async (searchId: string) => {
    try {
      await apiFetch(`/api/searches/${searchId}/stop`, { method: 'POST' });
      trackEvent('scraping_stopped', { search_id: searchId }, 'live');
    } catch (err: any) {
      console.error('Stop search error:', err);
    }
  };

  // Handle Resume Paused / Interrupted Search from Checkpoint
  const handleResumeSearch = async (searchId: string) => {
    try {
      const res = await apiFetch(`/api/searches/${searchId}/resume`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        trackEvent('api_request_failed', { endpoint: '/api/searches/resume', status: res.status, error: data.error }, activeTab);
        showToast(data.error || 'Failed to resume search', 'error');
        return;
      }

      trackEvent('scraping_resumed', { search_id: searchId }, activeTab);
      setCurrentSearch(prev => (prev && prev.id === searchId ? { ...prev, status: 'RUNNING' } : prev));
      setSearchHistory(prev => prev.map(s => (s.id === searchId ? { ...s, status: 'RUNNING' } : s)));
      showToast('Search resumed from last checkpoint!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Error resuming search', 'error');
    }
  };

  // Handle Delete All Search History & Data
  const handleClearAllHistory = async () => {
    try {
      const res = await apiFetch('/api/searches', { method: 'DELETE' });
      if (res.ok) {
        setSearchHistory([]);
        setAllProspects([]);
        setLiveBusinesses([]);
        setCurrentSearch(undefined);
        setEvents([]);
        showToast('Search history cleared successfully.', 'info');
      }
    } catch (err) {
      console.error('Failed to clear search history:', err);
    }
  };

  // Handle Delete Single Search
  const handleDeleteSearch = async (searchId: string) => {
    try {
      const res = await apiFetch(`/api/searches/${searchId}`, { method: 'DELETE' });
      if (res.ok) {
        setSearchHistory(prev => prev.filter(s => s.id !== searchId));
        setAllProspects(prev => prev.filter(b => b.searchId !== searchId));
        if (currentSearch?.id === searchId) {
          setCurrentSearch(undefined);
          setLiveBusinesses([]);
          setEvents([]);
        }
        showToast('Search deleted.', 'info');
      }
    } catch (err) {
      console.error('Failed to delete search:', err);
    }
  };

  // Save Settings
  const handleSaveSettings = async (newSettings: Partial<SystemSettings>) => {
    try {
      const res = await apiFetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newSettings)
      });
      if (res.ok) {
        const updated = await res.json();
        setSettings(updated);
        showToast('Settings saved successfully.', 'success');
      }
    } catch (err) {
      console.error('Save settings error:', err);
    }
  };

  // Excel (.xlsx) & CSV Bulk Export
  const handleExportCsv = async (params: { prospectIds?: string[]; filterHotOnly?: boolean; format?: 'xlsx' | 'csv' }) => {
    try {
      const format = params.format || 'xlsx';
      const res = await apiFetch('/api/exports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          searchId: activeTab === 'live' && currentSearch ? currentSearch.id : undefined,
          format,
          ...params
        })
      });

      if (!res.ok) {
        trackEvent('api_request_failed', { endpoint: '/api/exports', status: res.status }, activeTab);
        throw new Error('Export failed');
      }

      trackEvent('export_triggered', {
        format,
        source: activeTab,
        filter_hot_only: Boolean(params.filterHotOnly),
        selected_count: params.prospectIds?.length || 0
      }, activeTab);

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `prospects_bulk_export_${Date.now()}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast('Export file downloaded successfully.', 'success');
    } catch (err: any) {
      alert(`Export error: ${err.message}`);
    }
  };

  // ===============================================
  // CRM ACTIONS & EVENT HANDLERS
  // ===============================================

  // Add Prospect to Leads CRM
  const handleAddToLeads = async (business: BusinessRecord) => {
    trackEvent('lead_added_to_crm', {
      category: business.category,
      city: business.city,
      state: business.state
    }, activeTab);
    try {
      const payload = {
        sourceProspectId: business.id,
        sourceSearchId: business.searchId,
        companyName: business.name,
        ownerName: 'Unknown / Not Scraped',
        phone: business.phone || '',
        website: business.website || '',
        email: business.publicEmail || '',
        address: business.address || '',
        city: business.city || '',
        state: business.state || '',
        zip: business.zip || '',
        rating: business.rating,
        reviewCount: business.reviewCount,
        category: business.category,
        recommendedService: business.recommendedService,
        status: 'NEW',
        initialNote: business.salesAngle ? `Recommended Pitch Angle: ${business.salesAngle}` : undefined
      };

      const res = await apiFetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        throw new Error('Failed to save lead to CRM');
      }

      const data = await res.json();
      if (data.alreadyExists) {
        showToast(`"${business.name}" is already in your Leads CRM.`, 'info');
      } else {
        setLeads(prev => [data.lead, ...prev.filter(l => l.id !== data.lead.id)]);
        showToast(`✓ "${business.name}" added to Leads CRM!`, 'success');
      }
    } catch (err: any) {
      showToast(err.message || 'Error adding lead', 'error');
    }
  };

  // Update Lead Status (Handles DNC & Reminder Cancellation)
  const handleUpdateStatus = async (leadId: string, status: LeadStatus, reason?: string) => {
    try {
      const res = await apiFetch(`/api/leads/${leadId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, reason })
      });

      if (!res.ok) throw new Error('Failed to update lead status');

      const updatedLead: LeadRecord = await res.json();
      setLeads(prev => prev.map(l => l.id === updatedLead.id ? updatedLead : l));
      if (selectedLead?.id === updatedLead.id) {
        setSelectedLead(updatedLead);
      }

      // Re-fetch reminders to update cancelled DNC reminders
      loadReminders();
      showToast(`Status updated to ${status}`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Error updating status', 'error');
    }
  };

  // Update Lead Contact Details
  const handleUpdateLead = async (leadId: string, updates: Partial<LeadRecord>) => {
    try {
      const res = await apiFetch(`/api/leads/${leadId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });

      if (!res.ok) throw new Error('Failed to update lead');

      const updatedLead: LeadRecord = await res.json();
      setLeads(prev => prev.map(l => l.id === updatedLead.id ? updatedLead : l));
      if (selectedLead?.id === updatedLead.id) {
        setSelectedLead(updatedLead);
      }
      showToast('Lead details updated.', 'success');
    } catch (err: any) {
      showToast(err.message || 'Error updating lead', 'error');
    }
  };

  // Delete Lead from CRM (Soft-delete to Recycle Bin)
  const handleDeleteLead = async (leadId: string) => {
    try {
      const res = await apiFetch(`/api/leads/${leadId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete lead');

      setLeads(prev => prev.filter(l => l.id !== leadId));
      if (selectedLead?.id === leadId) {
        setSelectedLead(null);
      }
      await loadReminders();
      await loadDeletedLeads();
      showToast('Lead moved to Recycle Bin. You can restore it anytime.', 'info');
    } catch (err: any) {
      showToast(err.message || 'Error deleting lead', 'error');
    }
  };

  // Delete All Leads from CRM (Soft-delete to Recycle Bin)
  const handleDeleteAllLeads = async () => {
    try {
      const res = await apiFetch('/api/leads', { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete all leads');
      const data = await res.json();

      setLeads([]);
      setSelectedLead(null);
      await loadReminders();
      await loadDeletedLeads();
      showToast(data.message || 'All leads moved to Recycle Bin.', 'info');
    } catch (err: any) {
      showToast(err.message || 'Error deleting leads', 'error');
    }
  };

  // Restore Single Lead from Recycle Bin
  const handleRestoreLead = async (leadId: string) => {
    try {
      const res = await apiFetch(`/api/leads/${leadId}/restore`, { method: 'POST' });
      if (!res.ok) throw new Error('Failed to restore lead');
      const data = await res.json();

      await loadLeads();
      await loadDeletedLeads();
      await loadReminders();
      showToast(data.message || 'Lead restored to CRM successfully!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Error restoring lead', 'error');
    }
  };

  // Restore All Leads from Recycle Bin
  const handleRestoreAllLeads = async () => {
    try {
      const res = await apiFetch('/api/leads/deleted/restore-all', { method: 'POST' });
      if (!res.ok) throw new Error('Failed to restore all leads');
      const data = await res.json();

      await loadLeads();
      await loadDeletedLeads();
      await loadReminders();
      showToast(data.message || 'All leads restored to CRM successfully!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Error restoring all leads', 'error');
    }
  };

  // Permanently Delete Single Lead from Recycle Bin
  const handlePermanentDeleteLead = async (leadId: string) => {
    try {
      const res = await apiFetch(`/api/leads/${leadId}/permanent`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to permanently delete lead');

      setDeletedLeads(prev => prev.filter(l => l.id !== leadId));
      showToast('Lead permanently removed.', 'info');
    } catch (err: any) {
      showToast(err.message || 'Error permanently deleting lead', 'error');
    }
  };

  // Empty Entire Recycle Bin
  const handleEmptyRecycleBin = async () => {
    try {
      const res = await apiFetch('/api/leads/deleted/empty', { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to empty recycle bin');

      setDeletedLeads([]);
      showToast('Recycle bin emptied.', 'info');
    } catch (err: any) {
      showToast(err.message || 'Error emptying recycle bin', 'error');
    }
  };

  // ================= EXCEL LEADS HANDLERS (SEPARATE WORKSPACE) =================

  const handleImportExcelLeads = async (
    rows: Array<{
      businessName: string;
      founderName: string;
      website: string;
      phone: string;
      email: string;
      city?: string;
      category?: string;
      notes?: string;
    }>,
    sourceFile: string,
    skipDuplicates: boolean
  ) => {
    try {
      const res = await apiFetch('/api/excel-leads/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows, sourceFile, skipDuplicates })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to import Excel leads');

      await loadExcelLeads();
      trackEvent('excel_uploaded', {
        row_count: rows.length,
        added_count: data.addedCount || 0,
        skip_duplicates: skipDuplicates
      }, 'excel-leads');
      showToast(data.message || `Imported ${data.addedCount} Excel leads.`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Error importing Excel file', 'error');
    }
  };

  const handleCreateExcelLead = async (leadData: Partial<ExcelLeadRecord>) => {
    try {
      const res = await apiFetch('/api/excel-leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(leadData)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create lead');

      setExcelLeads(prev => [data.lead, ...prev]);
      showToast(`"${data.lead.businessName}" added to Excel Leads.`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Error adding lead', 'error');
    }
  };

  const handleUpdateExcelLead = async (id: string, updates: Partial<ExcelLeadRecord>) => {
    try {
      const res = await apiFetch(`/api/excel-leads/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });
      const updated = await res.json();
      if (!res.ok) throw new Error(updated.error || 'Failed to update Excel lead');

      setExcelLeads(prev => prev.map(l => (l.id === id ? updated : l)));
      showToast('Excel lead updated.', 'success');
    } catch (err: any) {
      showToast(err.message || 'Error updating Excel lead', 'error');
    }
  };

  const handleToggleExcelDialed = async (id: string, isDialed = true) => {
    setExcelLeads(prev =>
      prev.map(l =>
        l.id === id
          ? { ...l, isDialed, dialedAt: isDialed ? new Date().toISOString() : undefined }
          : l
      )
    );
    try {
      const res = await apiFetch(`/api/excel-leads/${id}/dialed`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isDialed })
      });
      if (res.ok) {
        const updated = await res.json();
        setExcelLeads(prev => prev.map(l => (l.id === id ? updated : l)));
      }
    } catch (err) {
      console.error('Error toggling Excel lead dialed status:', err);
    }
  };

  const handleDeleteExcelLead = async (id: string) => {
    try {
      const res = await apiFetch(`/api/excel-leads/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete Excel lead');
      setExcelLeads(prev => prev.filter(l => l.id !== id));
      showToast('Lead removed from Excel Leads.', 'info');
    } catch (err: any) {
      showToast(err.message || 'Error deleting Excel lead', 'error');
    }
  };

  const handleDeleteAllExcelLeads = async () => {
    try {
      const res = await apiFetch('/api/excel-leads', { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete all Excel leads');
      const data = await res.json();
      setExcelLeads([]);
      showToast(data.message || 'All Excel leads deleted.', 'info');
    } catch (err: any) {
      showToast(err.message || 'Error deleting Excel leads', 'error');
    }
  };

  const handleDeduplicateExcelLeads = async () => {
    try {
      const res = await apiFetch('/api/excel-leads/duplicates', { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete duplicates');
      await loadExcelLeads();
      showToast(data.message || 'Duplicate Excel leads removed (originals kept).', 'success');
    } catch (err: any) {
      showToast(err.message || 'Error removing duplicate Excel leads', 'error');
    }
  };

  const handleDeduplicateLeads = async () => {
    try {
      const res = await apiFetch('/api/leads/duplicates', { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete duplicates');
      await loadLeads();
      await loadDeletedLeads();
      showToast(data.message || 'Duplicate CRM leads removed (originals kept).', 'success');
    } catch (err: any) {
      showToast(err.message || 'Error removing duplicate CRM leads', 'error');
    }
  };

  const handleMoveExcelLeadToMainCrm = async (id: string) => {
    try {
      const res = await apiFetch(`/api/excel-leads/${id}/move-to-crm`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to push to Main CRM');

      await loadLeads();
      await loadExcelLeads();
      showToast(data.message || 'Added to Main Leads CRM!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Error pushing lead to Main CRM', 'error');
    }
  };

  const handleMoveAllExcelLeadsToMainCrm = async () => {
    try {
      const res = await apiFetch('/api/excel-leads/move-all-to-crm', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send leads to Main CRM');

      await loadLeads();
      await loadExcelLeads();
      showToast(data.message || 'Sent Excel leads to Main Leads CRM!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Error sending leads to Main CRM', 'error');
    }
  };

  const handleStopWebsiteProcess = () => {
    stopWebsiteFinderRef.current = true;
    showToast('Stopping website finder process...', 'info');
  };

  const handleStartWebsiteProcess = async () => {
    const targets = excelLeads.filter(l => !l.website || !l.website.trim());
    if (targets.length === 0) {
      showToast('All Excel leads already have websites!', 'info');
      return;
    }

    stopWebsiteFinderRef.current = false;
    setIsFindingWebsites(true);
    trackEvent('gmb_website_finder_started', { missing_count: targets.length }, 'excel-leads');
    let processed = 0;
    let found = 0;
    let notFound = 0;

    setWebsiteFinderProgress({
      processed: 0,
      total: targets.length,
      found: 0,
      notFound: 0,
      activeIds: [],
      currentName: targets[0]?.businessName
    });

    const batchSize = 2;
    for (let i = 0; i < targets.length; i += batchSize) {
      if (stopWebsiteFinderRef.current) break;

      const batch = targets.slice(i, i + batchSize);
      const batchIds = batch.map(b => b.id);

      setWebsiteFinderProgress(prev => prev ? {
        ...prev,
        activeIds: batchIds,
        currentName: batch[0]?.businessName
      } : null);

      await Promise.all(
        batch.map(async (lead) => {
          if (stopWebsiteFinderRef.current) return;
          try {
            let res = await apiFetch(`/api/excel-leads/${lead.id}/find-website`, { method: 'POST' });
            if (!res.ok) {
              await new Promise(r => setTimeout(r, 500));
              res = await apiFetch(`/api/excel-leads/${lead.id}/find-website`, { method: 'POST' });
            }
            if (res.ok) {
              const data = await res.json();
              if (data.lead) {
                setExcelLeads(prev => prev.map(item => (item.id === lead.id ? data.lead : item)));
              }
              if (data.found) found++;
              else notFound++;
            } else {
              notFound++;
            }
          } catch {
            notFound++;
          } finally {
            processed++;
            setWebsiteFinderProgress({
              processed,
              total: targets.length,
              found,
              notFound,
              activeIds: batchIds.filter(id => id !== lead.id),
              currentName: batch[0]?.businessName
            });
          }
        })
      );

      // Brief breather between batches to prevent Google Maps rate-limiting
      if (!stopWebsiteFinderRef.current && i + batchSize < targets.length) {
        await new Promise(r => setTimeout(r, 400));
      }
    }

    setIsFindingWebsites(false);
    setWebsiteFinderProgress(null);
    showToast(
      stopWebsiteFinderRef.current
        ? `Website finder stopped (${found} websites found out of ${processed} checked).`
        : `Completed! Found ${found} websites from Google My Business out of ${targets.length} leads.`,
      found > 0 ? 'success' : 'info'
    );
  };

  // Mark / Toggle Lead Dialed Status
  const handleToggleDialed = async (leadId: string, isDialed = true) => {
    setLeads(prev => prev.map(l => l.id === leadId ? {
      ...l,
      isDialed,
      dialedAt: isDialed ? new Date().toISOString() : undefined,
      lastContactedAt: isDialed && !l.lastContactedAt ? new Date().toISOString() : l.lastContactedAt
    } : l));

    if (selectedLead?.id === leadId) {
      setSelectedLead(prev => prev ? {
        ...prev,
        isDialed,
        dialedAt: isDialed ? new Date().toISOString() : undefined,
        lastContactedAt: isDialed && !prev.lastContactedAt ? new Date().toISOString() : prev.lastContactedAt
      } : null);
    }

    try {
      const res = await apiFetch(`/api/leads/${leadId}/dialed`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isDialed })
      });
      if (res.ok) {
        const updated = await res.json();
        setLeads(prev => prev.map(l => l.id === leadId ? updated : l));
        if (selectedLead?.id === leadId) setSelectedLead(updated);
      }
    } catch (err) {
      console.error('Failed to update dialed status on server', err);
    }
  };

  // Add Call Note
  const handleAddNote = async (leadId: string, content: string) => {
    try {
      const res = await apiFetch(`/api/leads/${leadId}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content, author: 'Sales Rep' })
      });

      if (!res.ok) throw new Error('Failed to add note');

      // Refresh single lead
      const leadRes = await apiFetch(`/api/leads/${leadId}`);
      if (leadRes.ok) {
        const updated = await leadRes.json();
        setLeads(prev => prev.map(l => l.id === leadId ? updated : l));
        if (selectedLead?.id === leadId) setSelectedLead(updated);
      }
      showToast('Call note saved to timeline.', 'success');
    } catch (err: any) {
      showToast(err.message || 'Error adding note', 'error');
    }
  };

  // Delete Call Note
  const handleDeleteNote = async (leadId: string, noteId: string) => {
    try {
      const res = await apiFetch(`/api/leads/${leadId}/notes/${noteId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete note');

      const leadRes = await apiFetch(`/api/leads/${leadId}`);
      if (leadRes.ok) {
        const updated = await leadRes.json();
        setLeads(prev => prev.map(l => l.id === leadId ? updated : l));
        if (selectedLead?.id === leadId) setSelectedLead(updated);
      }
      showToast('Note deleted.', 'info');
    } catch (err: any) {
      showToast(err.message || 'Error deleting note', 'error');
    }
  };

  // Log Cold Call
  const handleLogCall = async (leadId: string, callData: {
    outcome: CallOutcome;
    callDate?: string;
    durationSeconds?: number;
    notes: string;
    nextAction?: string;
    callbackDate?: string;
  }) => {
    try {
      const res = await apiFetch(`/api/leads/${leadId}/calls`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(callData)
      });

      if (!res.ok) throw new Error('Failed to log call');

      const data = await res.json();
      if (data.lead) {
        setLeads(prev => prev.map(l => l.id === leadId ? data.lead : l));
        if (selectedLead?.id === leadId) setSelectedLead(data.lead);
      }
      showToast('Call logged successfully & added to timeline.', 'success');
    } catch (err: any) {
      showToast(err.message || 'Error logging call', 'error');
    }
  };

  // Save Reminder
  const handleSaveReminder = async (reminderData: {
    id?: string;
    leadId: string;
    title: string;
    description?: string;
    dueDate: string;
    dueTime: string;
    timeZone: string;
    type: ReminderType;
    emailNotification: boolean;
    recipientEmail: string;
  }) => {
    try {
      const res = await apiFetch('/api/reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reminderData)
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        const err = new Error(errData.error || 'Failed to schedule reminder');
        if (res.status === 409 || errData.conflict) {
          (err as any).conflict = true;
          (err as any).conflicts = errData.conflicts || [];
        }
        throw err;
      }

      const savedRem: ReminderRecord = await res.json();
      setReminders(prev => {
        const exists = prev.some(r => r.id === savedRem.id);
        if (exists) {
          return prev.map(r => r.id === savedRem.id ? savedRem : r);
        }
        return [savedRem, ...prev];
      });

      // Synchronize calendar appointments immediately
      loadAppointments();

      // Refresh lead to update nextFollowUpAt, nextFollowUpDate, nextFollowUpTime
      const leadRes = await apiFetch(`/api/leads/${reminderData.leadId}`);
      if (leadRes.ok) {
        const updated = await leadRes.json();
        setLeads(prev => prev.map(l => l.id === updated.id ? updated : l));
        if (selectedLead?.id === updated.id) setSelectedLead(updated);
      }

      showToast(`Follow-up reminder scheduled for ${savedRem.dueDate} at ${savedRem.dueTime} (${savedRem.timeZone})`, 'success');
    } catch (err: any) {
      if (!err.conflict) {
        showToast(err.message || 'Error scheduling reminder', 'error');
      }
      throw err;
    }
  };

  // Mark Reminder Completed
  const handleCompleteReminder = async (reminderId: string) => {
    try {
      const res = await apiFetch(`/api/reminders/${reminderId}/complete`, { method: 'POST' });
      if (!res.ok) throw new Error('Failed to complete reminder');

      const updated: ReminderRecord = await res.json();
      setReminders(prev => prev.map(r => r.id === updated.id ? updated : r));
      loadLeads();
      loadAppointments();
      showToast('Reminder marked as completed.', 'success');
    } catch (err: any) {
      showToast(err.message || 'Error completing reminder', 'error');
    }
  };

  // Delete Reminder
  const handleDeleteReminder = async (reminderId: string) => {
    try {
      const res = await apiFetch(`/api/reminders/${reminderId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete reminder');

      setReminders(prev => prev.filter(r => r.id !== reminderId));
      loadLeads();
      loadAppointments();
      showToast('Reminder deleted.', 'info');
    } catch (err: any) {
      showToast(err.message || 'Error deleting reminder', 'error');
    }
  };

  // Create Manual Lead
  const handleCreateManualLead = async (leadData: Partial<LeadRecord>) => {
    try {
      const res = await apiFetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(leadData)
      });

      if (!res.ok) throw new Error('Failed to create lead');

      const data = await res.json();
      setLeads(prev => [data.lead, ...prev]);
      showToast(`Lead "${data.lead.companyName}" created!`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Error creating lead', 'error');
    }
  };

  // ================= CALENDAR & APPOINTMENT HANDLERS =================

  // Save or Update Appointment
  const handleSaveAppointment = async (apptData: {
    id?: string;
    title: string;
    clientName: string;
    contactPerson?: string;
    phone?: string;
    email?: string;
    website?: string;
    leadId?: string;
    type: AppointmentType;
    date: string;
    startTime: string;
    durationMinutes: number;
    timeZone: string;
    locationOrLink?: string;
    description?: string;
    internalNotes?: string;
    status?: AppointmentStatus;
    emailReminderOffsetMinutes?: number;
    addToLeads?: boolean;
  }) => {
    try {
      const isEdit = Boolean(apptData.id);
      const url = isEdit ? `/api/appointments/${apptData.id}` : '/api/appointments';
      const method = isEdit ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(apptData)
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        const err = new Error(errData.error || 'Failed to save appointment');
        if (res.status === 409 || errData.conflict) {
          (err as any).conflict = true;
          (err as any).conflicts = errData.conflicts || [];
        }
        throw err;
      }

      await loadAppointments();
      await loadReminders();
      await loadLeads();

      showToast(isEdit ? 'Meeting updated successfully.' : 'Meeting scheduled successfully.', 'success');
    } catch (err: any) {
      if (!err.conflict) {
        showToast(err.message || 'Error saving appointment', 'error');
      }
      throw err;
    }
  };

  // Update Appointment Status
  const handleUpdateAppointmentStatus = async (id: string, status: AppointmentStatus, outcomeNotes?: string) => {
    try {
      const res = await apiFetch(`/api/appointments/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, outcomeNotes })
      });

      if (!res.ok) throw new Error('Failed to update status');

      await loadAppointments();
      await loadReminders();
      await loadLeads();

      if (selectedAppointment?.id === id) {
        const updated = await res.json();
        setSelectedAppointment(updated);
      }

      showToast(`Meeting marked as ${status.replace(/_/g, ' ')}.`, 'info');
    } catch (err: any) {
      showToast(err.message || 'Error updating status', 'error');
    }
  };

  // Reschedule Appointment
  const handleRescheduleAppointment = async (id: string, newDate: string, newStartTime: string, durationMinutes?: number) => {
    try {
      const res = await apiFetch(`/api/appointments/${id}/reschedule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: newDate, startTime: newStartTime, durationMinutes })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        const err = new Error(errData.error || 'Failed to reschedule');
        if (res.status === 409 || errData.conflict) {
          (err as any).conflict = true;
          (err as any).conflicts = errData.conflicts || [];
        }
        throw err;
      }

      await loadAppointments();
      await loadReminders();
      await loadLeads();

      if (selectedAppointment?.id === id) {
        const updated = await res.json();
        setSelectedAppointment(updated);
      }

      showToast('Meeting rescheduled successfully.', 'success');
    } catch (err: any) {
      if (!err.conflict) {
        showToast(err.message || 'Error rescheduling appointment', 'error');
      }
      throw err;
    }
  };

  // Delete Appointment
  const handleDeleteAppointment = async (id: string) => {
    try {
      const res = await apiFetch(`/api/appointments/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete appointment');

      await loadAppointments();
      await loadReminders();
      await loadLeads();

      if (selectedAppointment?.id === id) {
        setSelectedAppointment(null);
      }

      showToast('Meeting removed.', 'info');
    } catch (err: any) {
      showToast(err.message || 'Error deleting appointment', 'error');
    }
  };

  // Open Schedule Modal with optional prefill
  const handleOpenScheduleModal = (prefill?: { lead?: LeadRecord; date?: string; time?: string }) => {
    setAppointmentToEdit(null);
    setSchedulePrefill(prefill);
    setIsMeetingModalOpen(true);
  };

  // Open Edit Appointment Modal
  const handleEditAppointment = (appointment: AppointmentRecord) => {
    setSchedulePrefill(undefined);
    setAppointmentToEdit(appointment);
    setIsMeetingModalOpen(true);
  };

  // Direct Lead Opener from Prospects Directory
  const handleOpenLead = (leadId: string) => {
    const found = leads.find(l => l.id === leadId);
    if (found) {
      setSelectedLead(found);
    }
    setActiveTab('leads');
  };

  const isSearching = currentSearch?.status === 'RUNNING';

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex flex-col font-sans">
      
      {/* Top Navbar */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        mode={settings.demoMode ? 'DEMO' : (currentSearch?.mode || 'LIVE')}
        isSearching={isSearching}
        isAdmin={sessionInfo.isAdmin}
        onOpenAdminLogin={() => setIsAdminLoginOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        activeSearchTitle={currentSearch?.businessType}
        leadsCount={leads.length}
        excelLeadsCount={excelLeads.length}
        todayMeetingsCount={todayMeetingsCount}
      />

      {/* Floating Toast Notification */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 transition-all duration-300">
          <div className={`px-4 py-3 rounded-xl flex items-center space-x-3 text-sm font-medium border shadow-2xl ${
            toast.type === 'success' ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-200' :
            toast.type === 'error' ? 'bg-rose-950/90 border-rose-500/40 text-rose-200' :
            'bg-indigo-950/90 border-indigo-500/40 text-indigo-200'
          }`}>
            {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
            {toast.type === 'error' && <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />}
            {toast.type === 'info' && <Info className="w-4 h-4 text-indigo-400 shrink-0" />}
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      {/* Main Tab Content View */}
      <main className="flex-1 pb-16">
        {activeTab === 'new' && (
          <NewSearch
            onStartSearch={handleStartSearch}
            isSearching={isSearching}
            systemDemoMode={settings.demoMode}
            googleApiKey={settings.googleMapsApiKey}
            yelpApiKey={settings.yelpApiKey}
            onOpenSettings={() => setIsSettingsOpen(true)}
          />
        )}

        {activeTab === 'live' && (
          <LiveSearch
            currentSearch={currentSearch}
            events={events}
            businesses={liveBusinesses}
            isSearching={isSearching}
            onStopSearch={handleStopSearch}
            onResumeSearch={handleResumeSearch}
            onSelectBusiness={(b) => setSelectedProspect(b)}
            onExportData={handleExportCsv}
            onAddToLeads={handleAddToLeads}
            leadProspectIds={leadProspectIds}
            leadProspectMap={leadProspectMap}
            onOpenLead={handleOpenLead}
          />
        )}

        {activeTab === 'prospects' && (
          <ProspectsDirectory
            prospects={allProspects}
            onSelectBusiness={(b) => setSelectedProspect(b)}
            onExportCsv={handleExportCsv}
            onAddToLeads={handleAddToLeads}
            leadProspectIds={leadProspectIds}
            leadProspectMap={leadProspectMap}
            onOpenLead={handleOpenLead}
          />
        )}

        {activeTab === 'history' && (
          <SearchHistory
            searches={searchHistory}
            onClearAll={handleClearAllHistory}
            onDeleteSearch={handleDeleteSearch}
            onSearchAgain={(job) => {
              handleStartSearch({
                businessType: job.businessType,
                location: job.location,
                targetCount: job.targetCount,
                mode: job.mode
              });
            }}
            onViewSearch={(id) => {
              const found = searchHistory.find(s => s.id === id);
              if (found) {
                setCurrentSearch(found);
                setActiveTab('live');
              }
            }}
          />
        )}

        {activeTab === 'leads' && (
          <LeadsCRM
            leads={leads}
            reminders={reminders}
            isLoading={isLeadsLoading}
            isSmtpConfigured={Boolean(settings.smtpPass && settings.smtpPass.length > 5)}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onSelectLead={(lead) => setSelectedLead(lead)}
            onOpenReminderModal={(lead) => {
              setLeadToRemind(lead);
              setIsReminderModalOpen(true);
            }}
            onUpdateStatus={handleUpdateStatus}
            onDeleteLead={handleDeleteLead}
            onDeleteAllLeads={handleDeleteAllLeads}
            onDeduplicateLeads={handleDeduplicateLeads}
            onToggleDialed={handleToggleDialed}
            onRefresh={() => {
              loadLeads();
              loadReminders();
              loadAppointments();
              showToast('CRM data refreshed.', 'info');
            }}
            onCreateManualLead={handleCreateManualLead}
            onCompleteReminder={handleCompleteReminder}
            onOpenRecycleBin={() => {
              loadDeletedLeads();
              setIsRecycleBinOpen(true);
            }}
            deletedCount={deletedLeads.length}
          />
        )}

        {activeTab === 'excel-leads' && (
          <ExcelLeadsTab
            excelLeads={excelLeads}
            isLoading={isExcelLeadsLoading}
            onImportExcelLeads={handleImportExcelLeads}
            onCreateExcelLead={handleCreateExcelLead}
            onUpdateExcelLead={handleUpdateExcelLead}
            onToggleDialed={handleToggleExcelDialed}
            onDeleteExcelLead={handleDeleteExcelLead}
            onDeleteAllExcelLeads={handleDeleteAllExcelLeads}
            onDeduplicateExcelLeads={handleDeduplicateExcelLeads}
            onMoveToMainCrm={handleMoveExcelLeadToMainCrm}
            onMoveAllToMainCrm={handleMoveAllExcelLeadsToMainCrm}
            onRefresh={() => {
              loadExcelLeads();
              showToast('Excel leads refreshed.', 'info');
            }}
            isFindingWebsites={isFindingWebsites}
            websiteFinderProgress={websiteFinderProgress}
            onStartWebsiteProcess={handleStartWebsiteProcess}
            onStopWebsiteProcess={handleStopWebsiteProcess}
          />
        )}

        {activeTab === 'calendar' && (
          <CalendarModule
            appointments={appointments}
            leads={leads}
            onOpenScheduleModal={handleOpenScheduleModal}
            onSelectAppointment={(appt) => setSelectedAppointment(appt)}
            onRefresh={() => {
              loadAppointments();
              showToast('Calendar appointments refreshed.', 'info');
            }}
            onUpdateStatus={handleUpdateAppointmentStatus}
            onOpenLead={handleOpenLead}
          />
        )}

        {activeTab === 'admin' && sessionInfo.isAdmin && (
          <AdminDashboard />
        )}
      </main>

      {/* Prospect Detail Drawer Modal */}
      <ProspectDetailModal
        business={selectedProspect}
        onClose={() => setSelectedProspect(null)}
        onAddToLeads={handleAddToLeads}
        leadProspectIds={leadProspectIds}
        leadProspectMap={leadProspectMap}
        onOpenLead={handleOpenLead}
      />

      {/* Lead Detail & Cold Calling Modal */}
      <LeadDetailModal
        lead={selectedLead}
        reminders={reminders}
        appointments={appointments}
        onClose={() => setSelectedLead(null)}
        onUpdateStatus={handleUpdateStatus}
        onUpdateLead={handleUpdateLead}
        onAddNote={handleAddNote}
        onDeleteNote={handleDeleteNote}
        onLogCall={handleLogCall}
        onOpenReminderModal={(lead) => {
          setLeadToRemind(lead);
          setIsReminderModalOpen(true);
        }}
        onCompleteReminder={handleCompleteReminder}
        onDeleteReminder={handleDeleteReminder}
        onScheduleMeeting={(lead) => handleOpenScheduleModal({ lead })}
        onSelectAppointment={(appt) => setSelectedAppointment(appt)}
        onToggleDialed={handleToggleDialed}
      />

      {/* Follow-up Reminder Scheduler Modal */}
      <ReminderModal
        isOpen={isReminderModalOpen}
        onClose={() => {
          setIsReminderModalOpen(false);
          setLeadToRemind(null);
        }}
        lead={leadToRemind}
        reminders={reminders}
        isSmtpConfigured={Boolean(settings.smtpPass && settings.smtpPass.length > 5)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onSaveReminder={handleSaveReminder}
      />

      {/* Meeting / Appointment Creation & Edit Modal */}
      <MeetingModal
        isOpen={isMeetingModalOpen}
        onClose={() => {
          setIsMeetingModalOpen(false);
          setAppointmentToEdit(null);
          setSchedulePrefill(undefined);
        }}
        initialLead={schedulePrefill?.lead}
        initialDate={schedulePrefill?.date}
        initialTime={schedulePrefill?.time}
        initialAppointment={appointmentToEdit}
        leads={leads}
        onSaveAppointment={handleSaveAppointment}
        isSmtpConfigured={Boolean(settings.smtpPass && settings.smtpPass.length > 5)}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      {/* Meeting Detail & Management Modal */}
      <MeetingDetailModal
        appointment={selectedAppointment}
        onClose={() => setSelectedAppointment(null)}
        onEdit={handleEditAppointment}
        onUpdateStatus={handleUpdateAppointmentStatus}
        onReschedule={handleRescheduleAppointment}
        onDelete={handleDeleteAppointment}
        onOpenLead={handleOpenLead}
      />

      {/* System Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onSaveSettings={handleSaveSettings}
      />

      {/* Recycle Bin (Deleted Leads) Modal */}
      <DeletedLeadsModal
        isOpen={isRecycleBinOpen}
        onClose={() => setIsRecycleBinOpen(false)}
        deletedLeads={deletedLeads}
        onRestoreLead={handleRestoreLead}
        onRestoreAll={handleRestoreAllLeads}
        onPermanentDelete={handlePermanentDeleteLead}
        onEmptyBin={handleEmptyRecycleBin}
        onRefresh={loadDeletedLeads}
      />

      {/* Dedicated Admin Login Modal */}
      <AdminLoginModal
        isOpen={isAdminLoginOpen}
        onClose={() => setIsAdminLoginOpen(false)}
        isAdmin={sessionInfo.isAdmin}
        onAuthChanged={loadInitialData}
      />

    </div>
  );
}