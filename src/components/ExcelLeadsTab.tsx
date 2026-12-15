import React, { useState, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import { trackEvent } from '../utils/analytics';
import {
  FileSpreadsheet,
  Upload,
  Plus,
  Search,
  Phone,
  Mail,
  Globe,
  User,
  Building2,
  Copy,
  Check,
  CheckCircle2,
  Trash2,
  Edit3,
  Download,
  ExternalLink,
  X,
  ArrowUpRight,
  RefreshCw,
  MessageSquare,
  Filter,
  AlertTriangle,
  Play,
  Square,
  Loader2
} from 'lucide-react';
import { ExcelLeadRecord, LeadStatus } from '../types';
import {
  detectDuplicateRecords,
  normalizePhoneKey,
  normalizeEmailKey,
  normalizeNameKey
} from '../utils/duplicateDetector';

interface ExcelLeadsTabProps {
  excelLeads: ExcelLeadRecord[];
  isLoading?: boolean;
  onImportExcelLeads: (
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
  ) => Promise<void>;
  onCreateExcelLead: (leadData: Partial<ExcelLeadRecord>) => Promise<void>;
  onUpdateExcelLead: (id: string, updates: Partial<ExcelLeadRecord>) => Promise<void>;
  onToggleDialed: (id: string, isDialed: boolean) => Promise<void>;
  onDeleteExcelLead: (id: string) => Promise<void>;
  onDeleteAllExcelLeads: () => Promise<void>;
  onDeduplicateExcelLeads: () => Promise<void>;
  onMoveToMainCrm: (id: string) => Promise<void>;
  onMoveAllToMainCrm?: () => Promise<void>;
  onRefresh: () => void;
  isFindingWebsites?: boolean;
  websiteFinderProgress?: {
    processed: number;
    total: number;
    found: number;
    notFound: number;
    activeIds: string[];
    currentName?: string;
  } | null;
  onStartWebsiteProcess?: () => void;
  onStopWebsiteProcess?: () => void;
}

const STATUS_CONFIG: Record<LeadStatus, { label: string; bg: string; text: string; border: string }> = {
  NEW: { label: 'New', bg: 'bg-blue-500/20', text: 'text-blue-400', border: 'border-blue-500/30' },
  INTERESTED: { label: 'Interested', bg: 'bg-emerald-500/20', text: 'text-emerald-400', border: 'border-emerald-500/30' },
  SCHEDULED: { label: 'Scheduled', bg: 'bg-indigo-500/20', text: 'text-indigo-400', border: 'border-indigo-500/30' },
  TALK_LATER: { label: 'Talk Later', bg: 'bg-amber-500/20', text: 'text-amber-400', border: 'border-amber-500/30' },
  NOT_INTERESTED: { label: 'Not Interested', bg: 'bg-slate-800/90', text: 'text-slate-300', border: 'border-slate-600/80' },
  DNC: { label: 'DNC', bg: 'bg-rose-500/20', text: 'text-rose-400', border: 'border-rose-500/30' },
};

type MappingField = 'businessName' | 'founderName' | 'website' | 'phone' | 'email' | 'city' | 'category' | 'notes';

function detectColumnMapping(headers: string[]): Record<MappingField, string> {
  const mapping: Record<MappingField, string> = {
    businessName: '',
    founderName: '',
    website: '',
    phone: '',
    email: '',
    city: '',
    category: '',
    notes: ''
  };

  const lowerHeaders = headers.map(h => ({ raw: h, norm: h.toLowerCase().replace(/[^a-z0-9]/g, ' ').trim() }));

  const pick = (patterns: string[], exclude: string[] = []): string => {
    for (const p of patterns) {
      const found = lowerHeaders.find(h => {
        if (!h.norm) return false;
        if (exclude.some(ex => h.norm.includes(ex))) return false;
        return h.norm === p || h.norm.includes(p);
      });
      if (found) return found.raw;
    }
    return '';
  };

  mapping.businessName = pick(
    ['business name', 'company name', 'business', 'company', 'organization', 'clinic', 'agency', 'firm', 'store', 'title', 'name'],
    ['founder', 'owner', 'contact', 'first', 'last', 'file']
  );
  mapping.founderName = pick(
    ['founder name', 'owner name', 'founder', 'owner', 'ceo', 'director', 'contact name', 'contact person', 'person', 'full name']
  );
  mapping.website = pick(['website', 'web url', 'url', 'site', 'domain', 'homepage', 'link']);
  mapping.phone = pick(['phone number', 'phone', 'mobile', 'telephone', 'tel', 'cell', 'whatsapp', 'contact number', 'number']);
  mapping.email = pick(['email address', 'email', 'e mail', 'mail']);
  mapping.city = pick(['city', 'location', 'address', 'state', 'region', 'country']);
  mapping.category = pick(['category', 'niche', 'industry', 'type', 'service']);
  mapping.notes = pick(['notes', 'note', 'comments', 'comment', 'remarks', 'description', 'summary']);

  return mapping;
}

export const ExcelLeadsTab: React.FC<ExcelLeadsTabProps> = ({
  excelLeads,
  isLoading,
  onImportExcelLeads,
  onCreateExcelLead,
  onUpdateExcelLead,
  onToggleDialed,
  onDeleteExcelLead,
  onDeleteAllExcelLeads,
  onDeduplicateExcelLeads,
  onMoveToMainCrm,
  onMoveAllToMainCrm,
  onRefresh,
  isFindingWebsites = false,
  websiteFinderProgress = null,
  onStartWebsiteProcess,
  onStopWebsiteProcess
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Drag & Drop State
  const [isDragging, setIsDragging] = useState(false);

  // Excel Mapper Modal State
  const [isMapperOpen, setIsMapperOpen] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [workbookRef, setWorkbookRef] = useState<XLSX.WorkBook | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [rawHeaders, setRawHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, any>[]>([]);
  const [columnMapping, setColumnMapping] = useState<Record<MappingField, string>>({
    businessName: '',
    founderName: '',
    website: '',
    phone: '',
    email: '',
    city: '',
    category: '',
    notes: ''
  });
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [isImporting, setIsImporting] = useState(false);

  // Manual Add / Edit Modal State
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<ExcelLeadRecord | null>(null);
  const [formData, setFormData] = useState({
    businessName: '',
    founderName: '',
    website: '',
    phone: '',
    email: '',
    city: '',
    category: '',
    notes: '',
    status: 'NEW' as LeadStatus
  });

  // Duplicate Detection (keeps 1st/original unmarked, flags ONLY extra copies)
  const { duplicateReasons, duplicateCount } = useMemo(() => {
    return detectDuplicateRecords(excelLeads, l => l.businessName || '');
  }, [excelLeads]);

  // Real-time duplicate check while typing in Manual Add/Edit Modal
  const manualDuplicateMatch = useMemo(() => {
    if (!isFormModalOpen) return null;
    const pKey = normalizePhoneKey(formData.phone);
    const eKey = normalizeEmailKey(formData.email);
    const nKey = normalizeNameKey(formData.businessName);
    if (!pKey && !eKey && !nKey) return null;

    const match = excelLeads.find(l => {
      if (editingLead && l.id === editingLead.id) return false;
      if (pKey && normalizePhoneKey(l.phone) === pKey) return true;
      if (eKey && normalizeEmailKey(l.email) === eKey) return true;
      if (nKey && normalizeNameKey(l.businessName) === nKey) return true;
      return false;
    });
    return match || null;
  }, [isFormModalOpen, formData.phone, formData.email, formData.businessName, excelLeads, editingLead]);

  // Metrics
  const metrics = useMemo(() => {
    return {
      total: excelLeads.length,
      newCount: excelLeads.filter(l => l.status === 'NEW').length,
      interested: excelLeads.filter(l => l.status === 'INTERESTED').length,
      talkLater: excelLeads.filter(l => l.status === 'TALK_LATER').length,
      dialed: excelLeads.filter(l => l.isDialed).length,
      notInterested: excelLeads.filter(l => l.status === 'NOT_INTERESTED' || l.status === 'DNC').length,
      missingWebsites: excelLeads.filter(l => !l.website || !l.website.trim()).length
    };
  }, [excelLeads]);

  // Filtered rows
  const filteredLeads = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return excelLeads.filter(lead => {
      if (statusFilter === 'DUPLICATES' && !duplicateReasons[lead.id]) return false;
      if (statusFilter === 'DIALED' && !lead.isDialed) return false;
      if (statusFilter === 'UNDIALED' && lead.isDialed) return false;
      if (
        statusFilter !== 'ALL' &&
        statusFilter !== 'DUPLICATES' &&
        statusFilter !== 'DIALED' &&
        statusFilter !== 'UNDIALED' &&
        lead.status !== statusFilter
      ) {
        return false;
      }

      if (q) {
        const match =
          (lead.businessName || '').toLowerCase().includes(q) ||
          (lead.founderName || '').toLowerCase().includes(q) ||
          (lead.website || '').toLowerCase().includes(q) ||
          (lead.phone || '').toLowerCase().includes(q) ||
          (lead.email || '').toLowerCase().includes(q) ||
          (lead.city || '').toLowerCase().includes(q) ||
          (lead.notes || '').toLowerCase().includes(q);
        if (!match) return false;
      }

      return true;
    });
  }, [excelLeads, searchTerm, statusFilter]);

  const loadSheetData = (wb: XLSX.WorkBook, sheetName: string) => {
    const ws = wb.Sheets[sheetName];
    if (!ws) return;
    const jsonRows = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: '' });
    if (jsonRows.length === 0) {
      setRawHeaders([]);
      setRawRows([]);
      return;
    }

    const headerSet = new Set<string>();
    jsonRows.forEach(row => {
      Object.keys(row).forEach(k => headerSet.add(k));
    });
    const headers = Array.from(headerSet);
    setRawHeaders(headers);
    setRawRows(jsonRows);
    setColumnMapping(detectColumnMapping(headers));
  };

  const handleFileSelected = async (file: File) => {
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      if (!wb.SheetNames || wb.SheetNames.length === 0) {
        alert('This Excel file has no sheets.');
        return;
      }

      const firstSheet = wb.SheetNames[0];
      setUploadedFileName(file.name);
      setWorkbookRef(wb);
      setSheetNames(wb.SheetNames);
      setSelectedSheet(firstSheet);
      loadSheetData(wb, firstSheet);
      setIsMapperOpen(true);
    } catch (err: any) {
      alert(`Failed to read Excel file: ${err?.message || 'Invalid file format'}`);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const mappedPreviewRows = useMemo(() => {
    return rawRows.map(row => ({
      businessName: columnMapping.businessName ? String(row[columnMapping.businessName] ?? '').trim() : '',
      founderName: columnMapping.founderName ? String(row[columnMapping.founderName] ?? '').trim() : '',
      website: columnMapping.website ? String(row[columnMapping.website] ?? '').trim() : '',
      phone: columnMapping.phone ? String(row[columnMapping.phone] ?? '').trim() : '',
      email: columnMapping.email ? String(row[columnMapping.email] ?? '').trim() : '',
      city: columnMapping.city ? String(row[columnMapping.city] ?? '').trim() : '',
      category: columnMapping.category ? String(row[columnMapping.category] ?? '').trim() : '',
      notes: columnMapping.notes ? String(row[columnMapping.notes] ?? '').trim() : ''
    })).filter(r => r.businessName || r.founderName || r.phone || r.email || r.website);
  }, [rawRows, columnMapping]);

  const handleConfirmImport = async () => {
    if (mappedPreviewRows.length === 0) {
      alert('No valid rows detected with the current column mapping. Please map at least Business Name, Founder Name, Phone, Email, or Website.');
      return;
    }

    setIsImporting(true);
    try {
      await onImportExcelLeads(mappedPreviewRows, uploadedFileName, skipDuplicates);
      setIsMapperOpen(false);
    } finally {
      setIsImporting(false);
    }
  };

  const handleDownloadSampleTemplate = () => {
    const sampleData = [
      {
        'Business Name': 'Apex Digital Studio',
        'Founder / Owner Name': 'John Miller',
        'Website': 'https://apexdigitalstudio.com',
        'Phone Number': '(415) 555-0192',
        'Email': 'john@apexdigitalstudio.com',
        'City': 'San Francisco, CA',
        'Category': 'Digital Agency',
        'Notes': 'Extracted from Clutch.co'
      },
      {
        'Business Name': 'Bright Smile Dental',
        'Founder / Owner Name': 'Dr. Sarah Khan',
        'Website': 'https://brightsmile.com',
        'Phone Number': '(214) 555-0148',
        'Email': 'sarah@brightsmile.com',
        'City': 'Dallas, TX',
        'Category': 'Dental Clinic',
        'Notes': 'Extracted from directory'
      }
    ];
    const ws = XLSX.utils.json_to_sheet(sampleData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Leads Template');
    XLSX.writeFile(wb, 'SalesPulse_Excel_Leads_Template.xlsx');
  };

  const handleExportCurrentLeads = () => {
    if (filteredLeads.length === 0) return;
    const exportData = filteredLeads.map(l => ({
      'Business Name': l.businessName,
      'Founder / Owner Name': l.founderName || '',
      'Website': l.website || '',
      'Phone Number': l.phone || '',
      'Email': l.email || '',
      'City': l.city || '',
      'Category': l.category || '',
      'Status': l.status,
      'Dialed': l.isDialed ? 'Yes' : 'No',
      'Notes': l.notes || '',
      'Source File': l.sourceFile || ''
    }));
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Excel Leads');
    XLSX.writeFile(wb, `Excel_Leads_Export_${new Date().toISOString().split('T')[0]}.xlsx`);
    trackEvent('export_triggered', {
      format: 'xlsx',
      source: 'excel_leads',
      row_count: filteredLeads.length
    }, 'excel-leads');
  };

  const handleCopy = (key: string, value: string, leadId?: string, markDialed = false) => {
    if (!value) return;
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
    if (markDialed && leadId) {
      onToggleDialed(leadId, true);
    }
  };

  const openAddModal = () => {
    setEditingLead(null);
    setFormData({
      businessName: '',
      founderName: '',
      website: '',
      phone: '',
      email: '',
      city: '',
      category: '',
      notes: '',
      status: 'NEW'
    });
    setIsFormModalOpen(true);
  };

  const openEditModal = (lead: ExcelLeadRecord) => {
    setEditingLead(lead);
    setFormData({
      businessName: lead.businessName || '',
      founderName: lead.founderName || '',
      website: lead.website || '',
      phone: lead.phone || '',
      email: lead.email || '',
      city: lead.city || '',
      category: lead.category || '',
      notes: lead.notes || '',
      status: lead.status || 'NEW'
    });
    setIsFormModalOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.businessName.trim() && !formData.founderName.trim() && !formData.phone.trim() && !formData.email.trim()) {
      alert('Please enter at least Business Name, Founder Name, Phone Number, or Email.');
      return;
    }

    if (editingLead) {
      await onUpdateExcelLead(editingLead.id, formData);
    } else {
      await onCreateExcelLead(formData);
    }
    setIsFormModalOpen(false);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={e => {
          const file = e.target.files?.[0];
          if (file) handleFileSelected(file);
        }}
      />

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="text-2xl font-bold text-white tracking-tight">
              Manual &amp; Excel Leads Portal
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              Separate Workspace
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Upload Excel / CSV files scraped from any website with Business Name, Founder / Owner Name, Website, Phone Number, and Email.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={onRefresh}
            className="p-2 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white rounded-xl border border-slate-800 transition-colors"
            title="Refresh Excel Leads"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <button
            onClick={handleDownloadSampleTemplate}
            className="px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-semibold transition-all flex items-center space-x-1.5"
            title="Download sample Excel template with exact column headers"
          >
            <Download className="w-3.5 h-3.5 text-blue-400" />
            <span>Sample Excel</span>
          </button>

          {excelLeads.length > 0 && (
            <button
              onClick={handleExportCurrentLeads}
              className="px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-semibold transition-all flex items-center space-x-1.5"
              title="Export current Excel leads to .xlsx"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              <span>Export</span>
            </button>
          )}

          {duplicateCount > 0 && (
            <button
              onClick={() => {
                if (
                  window.confirm(
                    `Delete ${duplicateCount} duplicate row${duplicateCount === 1 ? '' : 's'}? Note: 1 original copy of each lead will be kept safely.`
                  )
                ) {
                  onDeduplicateExcelLeads();
                }
              }}
              className="px-3.5 py-2 bg-amber-500/20 hover:bg-amber-600 border border-amber-500/40 hover:border-amber-500 text-amber-300 hover:text-white rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 shadow-sm"
              title="Delete only duplicate copies while keeping 1 original of each lead"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Delete All Duplicates ({duplicateCount})</span>
            </button>
          )}

          {excelLeads.length > 0 && onMoveAllToMainCrm && (
            <button
              onClick={() => {
                if (window.confirm(`Send all ${excelLeads.length} Excel leads to your Main Leads CRM tab? (Duplicates already in CRM will be skipped automatically)`)) {
                  onMoveAllToMainCrm();
                }
              }}
              className="px-3.5 py-2 bg-indigo-600/20 hover:bg-indigo-600 border border-indigo-500/30 hover:border-indigo-500 text-indigo-300 hover:text-white rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5"
              title="Send all Excel leads into Main Leads tab"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>Send All to Leads</span>
            </button>
          )}

          {excelLeads.length > 0 && (
            <button
              onClick={() => {
                if (window.confirm(`Delete ALL ${excelLeads.length} leads from this Excel Leads workspace?`)) {
                  onDeleteAllExcelLeads();
                }
              }}
              className="px-3 py-2 bg-rose-600/15 hover:bg-rose-600 border border-rose-500/30 hover:border-rose-500 text-rose-300 hover:text-white rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete All</span>
            </button>
          )}

          <button
            onClick={openAddModal}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-bold text-xs rounded-xl flex items-center space-x-1.5 transition-all"
          >
            <Plus className="w-4 h-4 text-blue-400" />
            <span>Add Manual Lead</span>
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-emerald-600/25 flex items-center space-x-1.5 transition-all"
          >
            <Upload className="w-4 h-4" />
            <span>Upload Excel File</span>
          </button>

          {onStartWebsiteProcess && !isFindingWebsites && metrics.missingWebsites > 0 && (
            <button
              onClick={onStartWebsiteProcess}
              className="px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-blue-600/30 flex items-center space-x-1.5 transition-all"
              title="Automatically find missing website links from Google My Business (GMB)"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Start Process ({metrics.missingWebsites} Missing)</span>
            </button>
          )}

          {isFindingWebsites && onStopWebsiteProcess && (
            <button
              onClick={onStopWebsiteProcess}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-rose-600/30 flex items-center space-x-1.5 transition-all animate-pulse"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop Process</span>
            </button>
          )}
        </div>
      </div>

      {/* Live GMB Website Finder Progress Banner */}
      {isFindingWebsites && websiteFinderProgress && (
        <div className="bg-blue-950/40 border border-blue-500/40 rounded-2xl p-4 shadow-lg space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center space-x-2.5">
              <Loader2 className="w-4 h-4 text-blue-400 animate-spin shrink-0" />
              <span className="text-xs font-bold text-white">
                Finding Business Websites from Google My Business (GMB)...
              </span>
              {websiteFinderProgress.currentName && (
                <span className="text-xs text-blue-300 font-mono truncate max-w-[260px]">
                  ({websiteFinderProgress.currentName})
                </span>
              )}
            </div>
            <div className="flex items-center space-x-3 text-xs font-semibold">
              <span className="text-slate-300">
                {websiteFinderProgress.processed} / {websiteFinderProgress.total}
              </span>
              <span className="text-emerald-400">✓ Found: {websiteFinderProgress.found}</span>
              <span className="text-slate-400">Not Found: {websiteFinderProgress.notFound}</span>
            </div>
          </div>
          <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
            <div
              className="h-full bg-gradient-to-r from-blue-500 to-emerald-400 transition-all duration-300"
              style={{
                width: `${websiteFinderProgress.total > 0 ? Math.round((websiteFinderProgress.processed / websiteFinderProgress.total) * 100) : 0}%`
              }}
            />
          </div>
        </div>
      )}

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div
          onClick={() => setStatusFilter('ALL')}
          className={`bg-slate-900 border rounded-2xl p-4 cursor-pointer transition-all ${
            statusFilter === 'ALL' ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-slate-800 hover:border-slate-700'
          }`}
        >
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Excel Leads</span>
          <div className="text-2xl font-extrabold text-white mt-1.5">{metrics.total}</div>
          <span className="text-[10px] text-slate-500">Separate Database</span>
        </div>

        <div
          onClick={() => setStatusFilter('NEW')}
          className={`bg-slate-900 border rounded-2xl p-4 cursor-pointer transition-all ${
            statusFilter === 'NEW' ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-slate-800 hover:border-slate-700'
          }`}
        >
          <span className="text-[11px] font-bold text-blue-400 uppercase tracking-wider">New</span>
          <div className="text-2xl font-extrabold text-blue-300 mt-1.5">{metrics.newCount}</div>
          <span className="text-[10px] text-slate-500">Ready to reach out</span>
        </div>

        <div
          onClick={() => setStatusFilter('DIALED')}
          className={`bg-slate-900 border rounded-2xl p-4 cursor-pointer transition-all ${
            statusFilter === 'DIALED' ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-slate-800 hover:border-slate-700'
          }`}
        >
          <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">Dialed</span>
          <div className="text-2xl font-extrabold text-emerald-300 mt-1.5">{metrics.dialed}</div>
          <span className="text-[10px] text-slate-500">Copied / Called</span>
        </div>

        <div
          onClick={() => setStatusFilter('INTERESTED')}
          className={`bg-slate-900 border rounded-2xl p-4 cursor-pointer transition-all ${
            statusFilter === 'INTERESTED' ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-slate-800 hover:border-slate-700'
          }`}
        >
          <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">Interested</span>
          <div className="text-2xl font-extrabold text-emerald-400 mt-1.5">{metrics.interested}</div>
          <span className="text-[10px] text-slate-500">Hot responses</span>
        </div>

        <div
          onClick={() => setStatusFilter('TALK_LATER')}
          className={`bg-slate-900 border rounded-2xl p-4 cursor-pointer transition-all ${
            statusFilter === 'TALK_LATER' ? 'border-amber-500 ring-2 ring-amber-500/20' : 'border-slate-800 hover:border-slate-700'
          }`}
        >
          <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wider">Talk Later</span>
          <div className="text-2xl font-extrabold text-amber-300 mt-1.5">{metrics.talkLater}</div>
          <span className="text-[10px] text-slate-500">Follow-up needed</span>
        </div>

        <div
          onClick={() => setStatusFilter('NOT_INTERESTED')}
          className={`bg-slate-900 border rounded-2xl p-4 cursor-pointer transition-all ${
            statusFilter === 'NOT_INTERESTED' ? 'border-slate-500 ring-2 ring-slate-500/20' : 'border-slate-800 hover:border-slate-700'
          }`}
        >
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Declined / DNC</span>
          <div className="text-2xl font-extrabold text-slate-300 mt-1.5">{metrics.notInterested}</div>
          <span className="text-[10px] text-slate-500">Closed out</span>
        </div>
      </div>

      {/* Drag & Drop Upload Banner (compact when leads exist, prominent when empty) */}
      <div
        onDragOver={e => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={e => {
          e.preventDefault();
          setIsDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) handleFileSelected(file);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-2xl transition-all cursor-pointer flex flex-col sm:flex-row items-center justify-between gap-4 ${
          excelLeads.length === 0 ? 'p-8' : 'px-5 py-3.5'
        } ${
          isDragging
            ? 'border-emerald-400 bg-emerald-500/10'
            : 'border-slate-800 bg-slate-900/50 hover:border-emerald-500/50 hover:bg-slate-900'
        }`}
      >
        <div className="flex items-center space-x-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">
              Drag &amp; Drop your Excel / CSV file here, or click to browse
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Supports <span className="text-slate-300 font-mono">.xlsx, .xls, .csv</span> — Automatically maps Business Name, Founder / Owner Name, Website, Phone Number &amp; Email.
            </p>
          </div>
        </div>
        <span className="px-3.5 py-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/30 text-emerald-300 text-xs font-bold shrink-0">
          Select Excel File
        </span>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search business, founder/owner, website, phone, email..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex items-center space-x-2">
          <Filter className="w-3.5 h-3.5 text-slate-500" />
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">All Leads ({excelLeads.length})</option>
            {duplicateCount > 0 && (
              <option value="DUPLICATES">Duplicates Only ({duplicateCount})</option>
            )}
            <option value="NEW">New</option>
            <option value="DIALED">Dialed Only</option>
            <option value="UNDIALED">Not Dialed Yet</option>
            <option value="INTERESTED">Interested</option>
            <option value="TALK_LATER">Talk Later</option>
            <option value="NOT_INTERESTED">Not Interested</option>
            <option value="DNC">DNC</option>
          </select>

          {(searchTerm || statusFilter !== 'ALL') && (
            <button
              onClick={() => {
                setSearchTerm('');
                setStatusFilter('ALL');
              }}
              className="text-xs text-blue-400 hover:text-blue-300 font-semibold px-2"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Excel Leads Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/70 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="py-3.5 px-4">Business Name</th>
                <th className="py-3.5 px-4">Founder / Owner</th>
                <th className="py-3.5 px-4">Phone Number</th>
                <th className="py-3.5 px-4">Email</th>
                <th className="py-3.5 px-4">Website</th>
                <th className="py-3.5 px-4 min-w-[130px]">Status</th>
                <th className="py-3.5 px-4">Notes</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs ph-mask">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    Loading Excel leads...
                  </td>
                </tr>
              ) : filteredLeads.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-14 text-center">
                    <div className="w-12 h-12 rounded-2xl bg-slate-800/70 flex items-center justify-center text-slate-500 mx-auto mb-3">
                      <FileSpreadsheet className="w-6 h-6" />
                    </div>
                    <p className="text-sm font-bold text-white">No Excel Leads Yet</p>
                    <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                      Click <span className="text-emerald-400 font-semibold">"Upload Excel File"</span> above to import leads from any website, or add one manually.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredLeads.map(lead => {
                  const sCfg = STATUS_CONFIG[lead.status] || STATUS_CONFIG.NEW;
                  const dupReason = duplicateReasons[lead.id];
                  return (
                    <tr
                      key={lead.id}
                      className={`transition-colors group ${
                        dupReason
                          ? 'bg-amber-500/10 hover:bg-amber-500/15 border-l-4 border-l-amber-500'
                          : 'hover:bg-slate-800/40'
                      }`}
                    >
                      {/* Business Name */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-white text-xs leading-snug max-w-[220px]">
                            {lead.businessName || '—'}
                          </span>
                          {dupReason && (
                            <span
                              className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-extrabold uppercase tracking-wide whitespace-nowrap"
                              title="Extra duplicate copy — original lead is kept safely"
                            >
                              <AlertTriangle className="w-2.5 h-2.5" />
                              <span>{dupReason}</span>
                            </span>
                          )}
                        </div>
                        {(lead.city || lead.category) && (
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {[lead.city, lead.category].filter(Boolean).join(' • ')}
                          </div>
                        )}
                        {lead.sourceFile && (
                          <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 text-[10px] font-mono">
                            {lead.sourceFile}
                          </span>
                        )}
                      </td>

                      {/* Founder / Owner */}
                      <td className="py-3.5 px-4 align-top">
                        {lead.founderName ? (
                          <div className="flex items-center space-x-1.5 text-slate-200 font-medium">
                            <User className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                            <span>{lead.founderName}</span>
                          </div>
                        ) : (
                          <span className="text-slate-500 italic">Not provided</span>
                        )}
                      </td>

                      {/* Phone Number + Dialed badge */}
                      <td className="py-3.5 px-4 align-top">
                        {lead.phone ? (
                          <div className="space-y-1">
                            <div className="flex items-center space-x-1.5">
                              <a
                                href={`tel:${lead.phone}`}
                                onClick={() => onToggleDialed(lead.id, true)}
                                className="text-blue-400 hover:text-blue-300 font-mono font-semibold flex items-center space-x-1"
                              >
                                <Phone className="w-3 h-3" />
                                <span>{lead.phone}</span>
                              </a>
                              <button
                                onClick={() => handleCopy(`phone_${lead.id}`, lead.phone, lead.id, true)}
                                className="p-1 text-slate-500 hover:text-white rounded hover:bg-slate-800 transition-colors"
                                title="Copy phone & mark as Dialed"
                              >
                                {copiedKey === `phone_${lead.id}` ? (
                                  <Check className="w-3 h-3 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                            {lead.isDialed && (
                              <button
                                onClick={() => onToggleDialed(lead.id, false)}
                                title={lead.dialedAt ? `Dialed on ${new Date(lead.dialedAt).toLocaleString()} (Click to unmark)` : 'Click to unmark'}
                                className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-bold hover:bg-emerald-500/25 transition-colors"
                              >
                                <CheckCircle2 className="w-2.5 h-2.5" />
                                <span>Dialed</span>
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-500 italic">No Phone</span>
                        )}
                      </td>

                      {/* Email */}
                      <td className="py-3.5 px-4 align-top">
                        {lead.email ? (
                          <div className="flex items-center space-x-1.5">
                            <a
                              href={`mailto:${lead.email}`}
                              className="text-emerald-400 hover:text-emerald-300 truncate max-w-[180px]"
                              title={lead.email}
                            >
                              {lead.email}
                            </a>
                            <button
                              onClick={() => handleCopy(`email_${lead.id}`, lead.email)}
                              className="p-1 text-slate-500 hover:text-white rounded hover:bg-slate-800 transition-colors shrink-0"
                              title="Copy email"
                            >
                              {copiedKey === `email_${lead.id}` ? (
                                <Check className="w-3 h-3 text-emerald-400" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-500 italic">No Email</span>
                        )}
                      </td>

                      {/* Website */}
                      <td className="py-3.5 px-4 align-top">
                        {websiteFinderProgress?.activeIds.includes(lead.id) ? (
                          <span className="inline-flex items-center space-x-1.5 px-2 py-0.5 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-300 text-[11px] font-semibold animate-pulse">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>Searching GMB...</span>
                          </span>
                        ) : lead.website ? (
                          <a
                            href={lead.website.startsWith('http') ? lead.website : `https://${lead.website}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center space-x-1 text-blue-400 hover:text-blue-300 max-w-[170px]"
                            title={lead.website}
                          >
                            <Globe className="w-3 h-3 shrink-0" />
                            <span className="truncate">{lead.website.replace(/^https?:\/\/(www\.)?/, '')}</span>
                            <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                          </a>
                        ) : (
                          <span className="text-slate-500 italic">No Website</span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 align-top">
                        <select
                          value={lead.status}
                          onChange={e => onUpdateExcelLead(lead.id, { status: e.target.value as LeadStatus })}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap focus:outline-none cursor-pointer ${sCfg.bg} ${sCfg.text} ${sCfg.border}`}
                        >
                          <option value="NEW" className="bg-slate-900 text-white">NEW</option>
                          <option value="INTERESTED" className="bg-slate-900 text-emerald-400">INTERESTED</option>
                          <option value="TALK_LATER" className="bg-slate-900 text-amber-400">TALK LATER</option>
                          <option value="NOT_INTERESTED" className="bg-slate-900 text-slate-300">NOT INTERESTED</option>
                          <option value="DNC" className="bg-slate-900 text-rose-400">DNC</option>
                        </select>
                      </td>

                      {/* Notes */}
                      <td className="py-3.5 px-4 align-top max-w-[200px]">
                        <button
                          onClick={() => openEditModal(lead)}
                          className="text-left group/note w-full"
                          title="Click to edit notes or details"
                        >
                          {lead.notes ? (
                            <p className="text-slate-300 line-clamp-2 text-[11px] group-hover/note:text-white">
                              {lead.notes}
                            </p>
                          ) : (
                            <span className="text-slate-500 italic text-[11px] group-hover/note:text-blue-400 flex items-center space-x-1">
                              <MessageSquare className="w-3 h-3" />
                              <span>Add note...</span>
                            </span>
                          )}
                        </button>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 align-top text-right">
                        <div className="flex items-center justify-end space-x-1.5">
                          {lead.movedToCrmLeadId ? (
                            <span className="px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-bold whitespace-nowrap">
                              ✓ In CRM
                            </span>
                          ) : (
                            <button
                              onClick={() => onMoveToMainCrm(lead.id)}
                              className="px-2 py-1 bg-blue-600/15 hover:bg-blue-600 border border-blue-500/30 hover:border-blue-500 text-blue-300 hover:text-white rounded-lg text-[10px] font-bold transition-all flex items-center space-x-1 whitespace-nowrap"
                              title="Push this lead into Main Leads CRM"
                            >
                              <ArrowUpRight className="w-3 h-3" />
                              <span>To CRM</span>
                            </button>
                          )}

                          <button
                            onClick={() => openEditModal(lead)}
                            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
                            title="Edit Lead"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => {
                              if (window.confirm(`Delete "${lead.businessName}"?`)) {
                                onDeleteExcelLead(lead.id);
                              }
                            }}
                            className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-slate-800 transition-colors"
                            title="Delete Lead"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ================= EXCEL COLUMN MAPPER & PREVIEW MODAL ================= */}
      {isMapperOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">Map Excel Columns &amp; Preview Import</h2>
                  <p className="text-xs text-slate-400">
                    File: <span className="text-emerald-400 font-mono">{uploadedFileName}</span> ({rawRows.length} rows detected)
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsMapperOpen(false)}
                className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Sheet selector if multiple sheets */}
              {sheetNames.length > 1 && (
                <div className="flex items-center space-x-3 bg-slate-950/60 border border-slate-800 rounded-xl p-3">
                  <span className="text-xs font-bold text-slate-300">Select Worksheet:</span>
                  <select
                    value={selectedSheet}
                    onChange={e => {
                      setSelectedSheet(e.target.value);
                      if (workbookRef) loadSheetData(workbookRef, e.target.value);
                    }}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
                  >
                    {sheetNames.map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Column Mapping Grid */}
              <div>
                <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3">
                  Verify Column Mapping (Auto-Detected)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {([
                    { key: 'businessName', label: 'Business Name', icon: Building2 },
                    { key: 'founderName', label: 'Founder / Owner Name', icon: User },
                    { key: 'website', label: 'Website', icon: Globe },
                    { key: 'phone', label: 'Phone Number', icon: Phone },
                    { key: 'email', label: 'Email', icon: Mail },
                    { key: 'city', label: 'City / Location', icon: Building2 },
                    { key: 'category', label: 'Category / Niche', icon: Filter },
                    { key: 'notes', label: 'Notes / Comments', icon: MessageSquare }
                  ] as const).map(field => {
                    const Icon = field.icon;
                    return (
                      <div key={field.key} className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                        <label className="flex items-center space-x-1.5 text-[11px] font-bold text-slate-300 mb-1.5">
                          <Icon className="w-3.5 h-3.5 text-blue-400" />
                          <span>{field.label}</span>
                        </label>
                        <select
                          value={columnMapping[field.key]}
                          onChange={e => setColumnMapping(prev => ({ ...prev, [field.key]: e.target.value }))}
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
                        >
                          <option value="">-- Skip / Not in file --</option>
                          {rawHeaders.map(h => (
                            <option key={h} value={h}>{h}</option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Duplicate Option */}
              <label className="flex items-center space-x-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={e => setSkipDuplicates(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-950 text-emerald-500 focus:ring-emerald-500"
                />
                <span>Skip duplicate leads (matching existing Phone Number or Business Name)</span>
              </label>

              {/* Preview Table */}
              <div>
                <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
                  Live Preview (First {Math.min(6, mappedPreviewRows.length)} of {mappedPreviewRows.length} valid rows)
                </h3>
                <div className="border border-slate-800 rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-950 text-slate-400 text-[10px] uppercase">
                      <tr>
                        <th className="py-2 px-3">Business Name</th>
                        <th className="py-2 px-3">Founder / Owner</th>
                        <th className="py-2 px-3">Phone Number</th>
                        <th className="py-2 px-3">Email</th>
                        <th className="py-2 px-3">Website</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {mappedPreviewRows.slice(0, 6).map((r, idx) => (
                        <tr key={idx} className="bg-slate-900/50">
                          <td className="py-2 px-3 text-white font-semibold">{r.businessName || '—'}</td>
                          <td className="py-2 px-3 text-slate-300">{r.founderName || '—'}</td>
                          <td className="py-2 px-3 text-blue-400 font-mono">{r.phone || '—'}</td>
                          <td className="py-2 px-3 text-emerald-400">{r.email || '—'}</td>
                          <td className="py-2 px-3 text-slate-300 truncate max-w-[160px]">{r.website || '—'}</td>
                        </tr>
                      ))}
                      {mappedPreviewRows.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-500 italic">
                            No rows matched. Please select the matching columns above.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between">
              <span className="text-xs text-slate-400">
                Ready to import <strong className="text-white">{mappedPreviewRows.length}</strong> leads into Excel Leads tab
              </span>
              <div className="flex items-center space-x-2.5">
                <button
                  onClick={() => setIsMapperOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  disabled={isImporting || mappedPreviewRows.length === 0}
                  onClick={handleConfirmImport}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-lg shadow-emerald-600/25 flex items-center space-x-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isImporting ? 'Importing...' : `Import ${mappedPreviewRows.length} Leads`}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= MANUAL ADD / EDIT LEAD MODAL ================= */}
      {isFormModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between">
              <h2 className="text-base font-bold text-white">
                {editingLead ? 'Edit Excel Lead' : 'Add Manual Lead'}
              </h2>
              <button
                onClick={() => setIsFormModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="p-6 space-y-4">
              {manualDuplicateMatch && (
                <div className="bg-amber-500/15 border border-amber-500/40 rounded-xl p-3 flex items-start space-x-2.5 text-xs text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-amber-300">Duplicate Detected:</span> Matches existing lead{' '}
                    <span className="font-bold text-white">"{manualDuplicateMatch.businessName}"</span>
                    {manualDuplicateMatch.phone ? ` (${manualDuplicateMatch.phone})` : ''}. If you save it anyway, this extra copy will be highlighted as a duplicate.
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Business Name</label>
                  <input
                    type="text"
                    value={formData.businessName}
                    onChange={e => setFormData({ ...formData, businessName: e.target.value })}
                    placeholder="e.g. Acme Studio"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Founder / Owner Name</label>
                  <input
                    type="text"
                    value={formData.founderName}
                    onChange={e => setFormData({ ...formData, founderName: e.target.value })}
                    placeholder="e.g. John Doe"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={formData.phone}
                    onChange={e => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="e.g. (415) 555-0192"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Email</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                    placeholder="e.g. founder@company.com"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Website</label>
                  <input
                    type="text"
                    value={formData.website}
                    onChange={e => setFormData({ ...formData, website: e.target.value })}
                    placeholder="e.g. https://company.com"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">City / Location</label>
                  <input
                    type="text"
                    value={formData.city}
                    onChange={e => setFormData({ ...formData, city: e.target.value })}
                    placeholder="e.g. New York, NY"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Category / Niche</label>
                  <input
                    type="text"
                    value={formData.category}
                    onChange={e => setFormData({ ...formData, category: e.target.value })}
                    placeholder="e.g. SaaS / Agency"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">Notes / Comments</label>
                  <textarea
                    rows={3}
                    value={formData.notes}
                    onChange={e => setFormData({ ...formData, notes: e.target.value })}
                    placeholder="Add any notes, pitch angle, or source website..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsFormModalOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-blue-600/25"
                >
                  {editingLead ? 'Save Changes' : 'Add Lead'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
