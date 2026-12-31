/* IKAN Sales & Employee Management System — Centralized Database, Policies & Sync Engine */
(function (global) {
  'use strict';

  const IS_PRACTICE = Boolean(global.__IKAN_PRACTICE_MODE__);
  const STORAGE_KEY = IS_PRACTICE ? 'ikan_portal_training_state_v1' : 'ikan_portal_master_state_v4';
  if (!IS_PRACTICE) { try { localStorage.removeItem('ikan_portal_master_state_v3'); } catch {} }
  const PORTAL_MODE = global.__IKAN_PORTAL_MODE__ || 'sales'; // 'sales' | 'management' | 'accounts' | 'tv'
  const SESSION_KEY = (IS_PRACTICE ? 'ikan_portal_training_session_v1_' : 'ikan_portal_session_v3_') + PORTAL_MODE;

  const ASSETS = global.__IKAN_ASSETS__ || {};
  const SEED_VISITS = Array.isArray(global.__IKAN_VISITS__) ? global.__IKAN_VISITS__ : [];

  // Verified Active & Archived Employee Profiles (Stage 03 — NO SALARY ANYWHERE)
  const DEFAULT_EMPLOYEES = [
    { id: 'adil', name: 'Adil', email: 'ikansales@ikaninc.com', joiningDate: '2023-01-06', department: 'Sales Department', active: true, aliases: ['adil', "adils'sales", "adil's sales"] },
    { id: 'ajay', name: 'Ajay', email: 'ajay@ikaninc.com', joiningDate: '2006-08-19', department: 'Sales Department', active: true, aliases: ['ajay', "ajay' s'sales", "ajay's sales", 'ajayan'] },
    { id: 'jenny', name: 'Jenny', email: 'jenny@ikaninc.com', joiningDate: '2023-06-13', department: 'Sales Department', active: true, aliases: ['jenny', "jenny's sales"] },
    { id: 'essam', name: 'Essam', email: 'essam@ikaninc.com', joiningDate: '2025-04-01', department: 'Sales Department', active: false, archived: true, aliases: ['essam', "essam's sales", "essam's sales "] }
  ];

  // Verified Management & Accounts Access (Stage 08)
  const MANAGEMENT_USERS = [
    { id: 'shylesh', name: 'Shylesh', email: 'shylesh@ikaninc.com', role: 'manager', title: 'Manager', canApproveLeave: true, canApproveAttendance: true, canAssignTasks: true, canConductReviews: true, hasAccountsAccess: true },
    { id: 'binoy', name: 'Binoy', email: 'binoy@ikaninc.com', role: 'owner', title: 'Owner', canApproveLeave: false, canApproveAttendance: false, canAssignTasks: false, canConductReviews: false, hasAccountsAccess: false }
  ];

  const ACCOUNTS_USERS = [
    { id: 'shainy', name: 'Shainy', email: 'shainy@ikaninc.com', role: 'accounts', title: 'Accounts Department' },
    { id: 'vijay', name: 'Vijay', email: 'accounts@ikaninc.com', role: 'accounts', title: 'Accounts Department' },
    { id: 'shylesh', name: 'Shylesh', email: 'shylesh@ikaninc.com', role: 'accounts', title: 'Manager · Accounts' }
  ];

  // Initial passwords — immediately changeable inside Hidden Admin -> Settings -> Passwords
  const DEFAULT_PASSWORDS = {
    adil: 'ikan123',
    ajay: 'ikan123',
    jenny: 'ikan123',
    shylesh: 'ikan123',
    binoy: 'ikan123',
    shainy: 'ikan123',
    vijay: 'ikan123',
    ikan_sysadmin: 'IkanAdmin#2027'
  };

  // Verified Section 13 Company Types (24 + historical compatibility)
  const DEFAULT_COMPANY_TYPES = [
    'Developer', 'Client / Owner', 'Main Contractor', 'Subcontractor', 'Consultant',
    'Engineering Consultant', 'Architect', 'Interior Designer', 'Marble Contractor',
    'Stone Supplier', 'Tile Supplier', 'Tile Contractor', 'Flooring Contractor',
    'Waterproofing Contractor', 'Sealant Applicator', 'Construction Chemical Supplier',
    'Building Material Supplier', 'Distributor', 'Dealer', 'Retailer',
    'Fit-Out Contractor', 'Facilities Management Company', 'Government Organization', 'Other'
  ];

  // Verified Section 14 Categorized Meeting Types (separating physical visits vs. non-physical)
  const DEFAULT_MEETING_CATEGORIES = [
    {
      group: 'Customer Development', physical: true,
      items: ['New Customer Introduction', 'Existing Customer Meeting', 'Potential Customer Development', 'Customer Relationship Visit', 'Distributor / Dealer Meeting', 'Business Development Meeting']
    },
    {
      group: 'Project and Construction', physical: true,
      items: ['Project Introduction', 'Project Site Visit', 'Main Contractor Meeting', 'Subcontractor Meeting', 'Consultant Meeting', 'Architect / Interior Designer Meeting', 'Developer / Client Meeting', 'Procurement Department Meeting', 'Project Manager Meeting', 'QA/QC Department Meeting', 'Site Engineer Meeting', 'Marble & Stone Contractor Meeting']
    },
    {
      group: 'Technical and Product', physical: true,
      items: ['Product Presentation', 'Product Demonstration', 'Technical Discussion', 'Material Specification Discussion', 'Material Submittal Follow-up', 'Material Approval Follow-up', 'Prequalification Follow-up', 'Sample Submission', 'Sample Approval Follow-up', 'Mock-up / Trial Application', 'Site Inspection', 'Product Testing', 'Application Training', 'Technical Support', 'Product Complaint / Investigation']
    },
    {
      group: 'Commercial and Sales', physical: true,
      items: ['Sales Enquiry', 'Quotation Submission', 'Quotation Follow-up', 'Price Negotiation', 'Tender Discussion', 'Purchase Order Follow-up', 'Order Confirmation', 'Delivery Coordination', 'Payment Follow-up', 'Outstanding Payment Collection', 'After-Sales Support']
    },
    {
      group: 'Other Activities', physical: false,
      items: ['Exhibition / Trade Show', 'Market Survey', 'Competitor Analysis', 'Internal Sales Meeting', 'Online Meeting', 'Telephone Follow-up', 'Other']
    }
  ];

  const NON_PHYSICAL_TYPES = new Set(['Online Meeting', 'Telephone Follow-up', 'Internal Sales Meeting']);

  const PAYMENT_TERMS = [
    '100% Advance Cash',
    '100% Advance Bank Transfer',
    'Ready Cash on Delivery (COD)',
    'Current Dated Cheque (CDC)',
    'Post Dated Cheque (PDC) — 30 Days',
    'Post Dated Cheque (PDC) — 45 Days',
    'Post Dated Cheque (PDC) — 60 Days',
    'Post Dated Cheque (PDC) — 90 Days',
    'Credit — 30 Days',
    'Credit — 45 Days',
    'Credit — 60 Days',
    '50% Advance / 50% on Delivery',
    'Letter of Credit (LC)',
    'Other'
  ];

  const DEFAULT_SETTINGS = {
    brandName: 'IKAN',
    officeName: 'IKAN Office',
    officeLat: 25.1080264,
    officeLng: 55.2265437,
    officeMapsUrl: 'https://maps.app.goo.gl/sozUuRMbMfYdmkyz6',
    geofenceRadiusM: 50,
    gpsAccuracyThresholdM: 120,
    dwellConfirmCount: 2,
    shiftStart: '07:00',
    shiftEnd: '16:30',
    standardAttendanceMins: 570, // 9h 30m
    graceMinutes: 15,
    weeklyOffDays: [0, 6],
    gpsRetentionDays: 90,
    tvRotationSeconds: 20,
    appsScriptUrl: 'https://script.google.com/macros/s/AKfycbyuU9-Sd2QH0MXP5JbVDYAGaypYz97p2cp6QtJVdrfRwByrB9Bz_8grpKuDk-Zaxd5y/exec',
    autoSyncEnabled: true,
    companyTypes: [...DEFAULT_COMPANY_TYPES],
    meetingCategories: JSON.parse(JSON.stringify(DEFAULT_MEETING_CATEGORIES)),
    notificationsConfig: {
      forgottenStart: true, forgottenEnd: true, gpsDisabled: true, pendingReports: true,
      tasks: true, leave: true, accountsUploads: true, syncFailure: true
    }
  };

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function nowUae() { return new Date(Date.now() + 4 * 3600 * 1000); }
  function todayIso() { return nowUae().toISOString().slice(0, 10); }
  function nowTimeHm() { return nowUae().toISOString().slice(11, 16); }
  function nowTimeHms() { return nowUae().toISOString().slice(11, 19); }
  function fmtDate(iso) {
    if (!iso) return '—';
    const d = new Date(String(iso).slice(0, 10) + 'T00:00:00Z');
    return isNaN(d.getTime()) ? String(iso) : d.toLocaleDateString('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' });
  }
  function fmtDateFull(iso) {
    if (!iso) return '—';
    const d = new Date(String(iso).slice(0, 10) + 'T00:00:00Z');
    return isNaN(d.getTime()) ? String(iso) : d.toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
  }
  function fmtAed(v) {
    if (v === null || v === undefined || v === '' || isNaN(Number(v))) return 'Not Entered';
    return 'AED ' + Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmtNum(v) {
    if (v === null || v === undefined || v === '' || isNaN(Number(v))) return 'Not Entered';
    return Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }
  function uid(p) { return (p || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7); }

  function calcLateMinutes(arrivalHm, settings) {
    if (!arrivalHm || !/^\d{2}:\d{2}$/.test(arrivalHm)) return 0;
    const cfg = settings || DEFAULT_SETTINGS;
    const [sh, sm] = cfg.shiftStart.split(':').map(Number);
    const [ah, am] = arrivalHm.split(':').map(Number);
    const diff = (ah * 60 + am) - (sh * 60 + sm);
    return diff > cfg.graceMinutes ? diff : 0;
  }

  function minsBetween(startHm, endHm) {
    if (!startHm || !endHm) return 0;
    const [h1, m1] = startHm.split(':').map(Number);
    const [h2, m2] = endHm.split(':').map(Number);
    return Math.max(0, (h2 * 60 + m2) - (h1 * 60 + m1));
  }

  function fmtDuration(mins) {
    const m = Math.max(0, Math.round(mins || 0));
    return Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm';
  }
  function fmtLate(mins) {
    const m = Math.max(0, Math.round(mins || 0));
    return m < 60 ? (m + 'm') : (Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm');
  }

  function distanceMetres(lat1, lng1, lat2, lng2) {
    const R = 6371000, rad = d => (d * Math.PI) / 180;
    const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  function calendarDays(s, e) {
    if (!s || !e) return 0;
    const a = Date.parse(s + 'T00:00:00Z'), b = Date.parse(e + 'T00:00:00Z');
    return (isNaN(a) || isNaN(b) || b < a) ? 0 : Math.round((b - a) / 86400000) + 1;
  }

  function classifyChannel(meetingType) {
    const t = String(meetingType || '');
    if (t === 'Online Meeting') return 'Online';
    if (t === 'Telephone Follow-up') return 'Telephone';
    if (t === 'Internal Sales Meeting') return 'Internal';
    return 'Physical';
  }

  function normalizeVisit(v, idx) {
    const rawName = String(v.salespersonName || v.name || '').trim().toUpperCase();
    const emp = DEFAULT_EMPLOYEES.find(e => e.name.toUpperCase() === rawName);
    if (!emp) return null;
    const mType = v.meetingType || 'Other';
    return {
      recordId: v.recordId || uid('visit'),
      id: idx,
      salespersonId: emp.id,
      salespersonName: emp.name,
      archivedEmployee: Boolean(emp.archived),
      date: (v.date || '').slice(0, 10) || todayIso(),
      companyName: (v.companyName || '').trim(),
      companyType: (v.companyType || '').trim(),
      otherCompanyType: v.otherCompanyType || '',
      personName: (v.personName || '').trim(),
      designation: (v.designation || '').trim(),
      countryCode: v.countryCode || '+971',
      contactNumber: (v.contactNumber || '').trim(),
      emailId: (v.emailId || '').trim(),
      meetingType: mType,
      channel: v.channel || classifyChannel(mType),
      description: (v.description || '').trim(),
      remarks: (v.remarks || '').trim(),
      attachment: v.attachment || null,
      attachmentNote: (v.attachmentNote || '').trim(),
      latitude: v.latitude || '',
      longitude: v.longitude || '',
      googleMapsLink: v.googleMapsLink || (v.latitude && v.longitude ? `https://www.google.com/maps?q=${v.latitude},${v.longitude}` : ''),
      fieldTripNumber: v.fieldTripNumber || null,
      attendanceSessionId: v.attendanceSessionId || '',
      arrivalTime: v.arrivalTime || '',
      departureTime: v.departureTime || '',
      visitDurationMins: v.visitDurationMins || null,
      timestamp: v.timestamp || new Date().toISOString()
    };
  }

  // Build centralized Customer Database from verified visits without duplicates (Section 15)
  function buildSeedCustomers(visits) {
    const map = {};
    visits.filter(v => !v.archivedEmployee && v.companyName).forEach(v => {
      const key = v.companyName.trim().toLowerCase();
      if (!map[key]) {
        map[key] = {
          id: 'cust-' + key.replace(/[^a-z0-9]+/g, '').slice(0, 14) + '-' + Object.keys(map).length,
          companyName: v.companyName.trim(),
          companyType: v.companyType || '',
          assignedTo: v.salespersonId || '',
          contacts: [],
          locations: [],
          createdBy: v.salespersonName,
          createdDate: v.date,
          visitCount: 0,
          lastVisitDate: v.date
        };
      }
      const c = map[key];
      c.visitCount++;
      if (v.date > c.lastVisitDate) c.lastVisitDate = v.date;
      if (v.companyType && !c.companyType) c.companyType = v.companyType;
      if (v.personName) {
        const exists = c.contacts.some(p => p.personName.toLowerCase() === v.personName.toLowerCase());
        if (!exists) {
          c.contacts.push({
            personName: v.personName,
            designation: v.designation || '',
            countryCode: v.countryCode || '+971',
            contactNumber: v.contactNumber || '',
            emailId: v.emailId || ''
          });
        }
      }
      if (v.latitude && v.longitude) {
        const hasLoc = c.locations.some(l => distanceMetres(Number(l.lat), Number(l.lng), Number(v.latitude), Number(v.longitude)) < 120);
        if (!hasLoc) c.locations.push({ lat: v.latitude, lng: v.longitude, label: v.companyName });
      }
    });
    return Object.values(map).sort((a, b) => a.companyName.localeCompare(b.companyName));
  }

  function createEmptySalesRec() {
    return { annualTarget: null, quarterlyTargets: [null, null, null, null], monthlyTargets: Array(12).fill(null), monthlyActuals: Array(12).fill(null), warnings: [] };
  }

  const SUPPORTED_YEARS = ['2025', '2026', '2027', '2028', '2029', '2030'];

  function createEmptySalesYear(employees) {
    const obj = {};
    (employees || DEFAULT_EMPLOYEES).forEach(e => { obj[e.id] = createEmptySalesRec(); });
    return obj;
  }

  function ensureSupportedSalesYears(salesObj, employees) {
    const out = { ...(salesObj || {}) };
    SUPPORTED_YEARS.forEach(yr => {
      if (!out[yr]) out[yr] = createEmptySalesYear(employees);
    });
    return out;
  }

  function createDefaultState() {
    const visits = SEED_VISITS.map((v, i) => normalizeVisit(v, i)).filter(Boolean);
    const customers = buildSeedCustomers(visits);
    const leaveBalances = {};
    DEFAULT_EMPLOYEES.filter(e => e.active).forEach(e => {
      leaveBalances[e.id] = { entitlement: 30, carryForward: 0, usedOpening: 0, hrConfirmed: false };
    });
    return {
      version: 3,
      settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
      employees: JSON.parse(JSON.stringify(DEFAULT_EMPLOYEES)),
      passwords: { ...DEFAULT_PASSWORDS },
      visits,
      customers,
      attendance: [],       // Sessions: { id, salespersonId, date, startTime, endTime, lateMinutes, workLocation, insideOffice, fieldTrips:[{tripNumber,departTime,returnTime,distanceM,durationMins,stops:[]}], detectedStops:[], personalDeductions:[{id,durationMins,reason,explanation,status,approvedBy,approvedAt}], events:[{time,label,mode,status,durationMins,lat,lng}], officeMinutes, outsideMinutes, travelDistanceM, lastLat, lastLng, lastLocationLabel, lastGpsAt, correctedByAdmin, correctionReason }
      gpsLogs: [],
      pendingReports: [],   // Unfinished drafts persisted safely
      leaveRequests: [],
      leaveBalances,
      tasks: [],
      reviews: [],
      products: [
        { id: 'prod-1', brand: 'IKAN', category: 'Tile Adhesive', name: 'IKAN FlexiBond C2TES1', sku: 'IK-FB-25', description: 'High-flexibility polymer-modified cementitious adhesive for porcelain, ceramic & natural stone.', docs: [{ id: 'doc-1', type: 'TDS', name: 'IKAN FlexiBond TDS.pdf', url: '' }] },
        { id: 'prod-2', brand: 'AquaMix', category: 'Sealer', name: "AquaMix Sealer's Choice Gold", sku: 'AM-SCG-01', description: 'Premium no-sheen penetrating sealer for natural stone, marble, granite & grout.', docs: [{ id: 'doc-2', type: 'TDS', name: 'Sealers Choice Gold TDS.pdf', url: '' }] },
        { id: 'prod-3', brand: 'IKAN', category: 'Waterproofing', name: 'IKAN HydroShield 2K', sku: 'IK-HS2K-30', description: 'Two-component flexible acrylic-cementitious waterproofing membrane for wet areas & balconies.', docs: [{ id: 'doc-3', type: 'TDS', name: 'HydroShield 2K TDS.pdf', url: '' }] },
        { id: 'prod-4', brand: 'AquaMix', category: 'Grout', name: 'AquaMix UltraGrouts Epoxy', sku: 'AM-EPX-05', description: 'Stain-proof chemical-resistant 3-part epoxy grout for heavy commercial & wet floors.', docs: [{ id: 'doc-4', type: 'TDS', name: 'UltraGrouts Epoxy TDS.pdf', url: '' }] },
        { id: 'prod-5', brand: 'IKAN', category: 'Tile Adhesive', name: 'IKAN StoneMaster White', sku: 'IK-SMW-25', description: 'Non-staining white adhesive engineered for light marble, limestone & glass mosaic.', docs: [{ id: 'doc-5', type: 'TDS', name: 'StoneMaster White TDS.pdf', url: '' }] },
        { id: 'prod-6', brand: 'AquaMix', category: 'Sealer', name: "AquaMix Enrich'N'Seal", sku: 'AM-ENS-01', description: 'Color-enhancing penetrating sealer for tumbled marble, travertine, slate & unpolished stone.', docs: [{ id: 'doc-6', type: 'TDS', name: 'Enrich N Seal TDS.pdf', url: '' }] }
      ],
      chats: { adil: [], ajay: [], jenny: [] },
      accountsChats: { adil: [], ajay: [], jenny: [] },
      quotations: [],
      salesData: ensureSupportedSalesYears({}, DEFAULT_EMPLOYEES),
      accountsUploads: [],  // Upload history + snapshots for restore
      latestSalesUpdateDate: '',
      notifications: [],
      auditLog: [],
      lastSyncAt: '',
      lastSyncError: '',
      syncPending: false
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const p = JSON.parse(raw);
      const base = createDefaultState();
      const merged = {
        ...base,
        ...p,
        settings: { ...base.settings, ...(p.settings || {}), notificationsConfig: { ...base.settings.notificationsConfig, ...((p.settings && p.settings.notificationsConfig) || {}) } },
        passwords: { ...base.passwords, ...(p.passwords || {}) },
        employees: Array.isArray(p.employees) && p.employees.length ? p.employees : base.employees,
        leaveBalances: { ...base.leaveBalances, ...(p.leaveBalances || {}) },
        salesData: ensureSupportedSalesYears({ ...base.salesData, ...(p.salesData || {}) }, Array.isArray(p.employees) && p.employees.length ? p.employees : base.employees),
        accountsUploads: Array.isArray(p.accountsUploads) ? p.accountsUploads : [],
        pendingReports: Array.isArray(p.pendingReports) ? p.pendingReports : [],
        products: Array.isArray(p.products) && p.products.length ? p.products : base.products,
        chats: { ...base.chats, ...(p.chats || {}) },
        accountsChats: { ...base.accountsChats, ...(p.accountsChats || {}) },
        quotations: Array.isArray(p.quotations) ? p.quotations : []
      };
      // Ensure all seed visits exist
      const seen = new Set((merged.visits || []).map(v => v.recordId));
      base.visits.forEach(sv => { if (!seen.has(sv.recordId)) merged.visits.push(sv); });
      if (!Array.isArray(merged.customers) || !merged.customers.length) merged.customers = buildSeedCustomers(merged.visits);
      return merged;
    } catch {
      return createDefaultState();
    }
  }

  let STATE = loadState();

  function getActiveEmployees() {
    return (STATE.employees || DEFAULT_EMPLOYEES).filter(e => e.active !== false && !e.archived);
  }
  function getAllEmployees() {
    return STATE.employees || DEFAULT_EMPLOYEES;
  }

  function upsertCustomerRecord(rec) {
    if (!rec || !rec.companyName || !String(rec.companyName).trim()) return null;
    const comp = String(rec.companyName).trim();
    const key = comp.toLowerCase();
    let cust = STATE.customers.find(c => c.companyName.trim().toLowerCase() === key);
    const isNew = !cust;
    if (!cust) {
      cust = {
        id: uid('cust'),
        companyName: comp,
        companyType: (rec.companyType || '').trim(),
        assignedTo: (rec.assignedTo || '').trim(),
        contacts: [],
        locations: [],
        createdBy: rec.createdBy || rec.salespersonName || 'System',
        createdDate: rec.date || todayIso(),
        visitCount: 0,
        lastVisitDate: rec.countVisit ? (rec.date || todayIso()) : ''
      };
      STATE.customers.push(cust);
      STATE.customers.sort((a, b) => a.companyName.localeCompare(b.companyName));
    }
    if (rec.countVisit) {
      cust.visitCount = (cust.visitCount || 0) + 1;
      if ((rec.date || '') >= (cust.lastVisitDate || '')) cust.lastVisitDate = rec.date || todayIso();
    }
    if (rec.companyType && String(rec.companyType).trim()) cust.companyType = String(rec.companyType).trim();
    if (rec.assignedTo && String(rec.assignedTo).trim()) cust.assignedTo = String(rec.assignedTo).trim();
    if (rec.personName && String(rec.personName).trim()) {
      const pName = String(rec.personName).trim();
      const ex = cust.contacts.find(p => p.personName.toLowerCase() === pName.toLowerCase());
      if (ex) {
        if (rec.designation) ex.designation = String(rec.designation).trim();
        if (rec.contactNumber) ex.contactNumber = String(rec.contactNumber).trim();
        if (rec.emailId) ex.emailId = String(rec.emailId).trim();
      } else {
        cust.contacts.push({
          personName: pName,
          designation: String(rec.designation || '').trim(),
          countryCode: String(rec.countryCode || '+971').trim() || '+971',
          contactNumber: String(rec.contactNumber || '').trim(),
          emailId: String(rec.emailId || '').trim()
        });
      }
    }
    if (rec.latitude && rec.longitude) {
      const near = cust.locations.some(l => distanceMetres(Number(l.lat), Number(l.lng), Number(rec.latitude), Number(rec.longitude)) < 120);
      if (!near) cust.locations.push({ lat: rec.latitude, lng: rec.longitude, label: comp });
    }
    return { cust, isNew };
  }

  function upsertCustomerFromVisit(visit) {
    if (!visit || !visit.companyName) return;
    if (String(visit.companyName).trim().toLowerCase() === 'general visit') return;
    return upsertCustomerRecord({ ...visit, assignedTo: visit.salespersonId || '', countVisit: true });
  }

  let DEMO_MODE = false;
  let REAL_STATE_BACKUP = null;

  function getCurrentSalesUserId() {
    if (PORTAL_MODE !== 'sales') return '';
    const d = String(global.__IKAN_DIRECT_USER__ || '').trim().toLowerCase();
    if (d) return d;
    try {
      const u = global.IKAN_APP && global.IKAN_APP.getUser && global.IKAN_APP.getUser();
      if (u && u.role === 'salesperson' && u.id) return String(u.id).trim().toLowerCase();
    } catch {}
    return '';
  }

  function hasUnfinishedSalesShift(empId) {
    if (!empId || PORTAL_MODE !== 'sales') return false;
    const today = todayIso();
    const attToday = (STATE.attendance || []).find(a => a.salespersonId === empId && a.date === today);
    if (attToday && !attToday.endTime) return true;
    const anyOpen = (STATE.attendance || []).some(a => a.salespersonId === empId && !a.endTime);
    if (anyOpen) return true;
    // Also hold today's meetings until End Work is tapped if no completed shift exists yet today
    if (!attToday && (STATE.visits || []).some(v => v.salespersonId === empId && v.date === today)) return true;
    return false;
  }

  function buildOutgoingPayload() {
    if (PORTAL_MODE !== 'sales') return STATE;
    const empId = getCurrentSalesUserId();
    if (!empId || !hasUnfinishedSalesShift(empId)) return STATE;
    const today = todayIso();
    const openDates = new Set(
      (STATE.attendance || []).filter(a => a.salespersonId === empId && !a.endTime).map(a => a.date)
    );
    openDates.add(today);
    return {
      ...STATE,
      attendance: (STATE.attendance || []).filter(a => !(a.salespersonId === empId && !a.endTime)),
      gpsLogs: (STATE.gpsLogs || []).filter(g => !(g.salespersonId === empId && openDates.has(g.date))),
      visits: (STATE.visits || []).filter(v => !(v.salespersonId === empId && openDates.has(v.date))),
      notifications: (STATE.notifications || []).filter(n => !String(n.text || '').toLowerCase().includes('submitted meeting report'))
    };
  }

  function saveState(auditAction, actorRole, opts) {
    const keepDays = Math.max(7, Number(STATE.settings.gpsRetentionDays || 90));
    const cutoff = new Date(Date.now() - keepDays * 86400000).toISOString().slice(0, 10);
    STATE.gpsLogs = (STATE.gpsLogs || []).filter(g => !g.date || g.date >= cutoff);

    if (auditAction) {
      STATE.auditLog.unshift({
        id: uid('aud'),
        at: nowUae().toISOString().replace('T', ' ').slice(0, 19) + ' UAE',
        actor: actorRole === 'admin' ? 'Administrator' : (actorRole || 'User'),
        action: auditAction
      });
      if (STATE.auditLog.length > 500) STATE.auditLog.length = 500;
    }
    // Never overwrite localStorage or live Google Sheet while Demo Mode is active
    if (DEMO_MODE) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(STATE)); } catch (e) { console.warn(e); }

    // Practice/Training mode is 100% isolated — NEVER writes to the live Google Sheet
    if (IS_PRACTICE) return;

    // On Sales Auto-GPS links, hold all day work locally until End Work is tapped
    if (opts && opts.localOnly) return;
    if (PORTAL_MODE === 'sales' && !(opts && opts.forceSync) && hasUnfinishedSalesShift(getCurrentSalesUserId())) {
      return;
    }

    if (STATE.settings.appsScriptUrl && STATE.settings.autoSyncEnabled) {
      if (navigator.onLine === false) {
        STATE.syncPending = true;
        STATE.lastSyncError = 'Offline — saved locally, auto-sync queued.';
      } else {
        void pushSyncPayload(actorRole === 'admin');
      }
    }
  }

  async function pushSyncPayload(isAdminOverwrite) {
    if (IS_PRACTICE) return { ok: true, message: 'Practice mode (100% separate from live cloud).' };
    if (DEMO_MODE) return { ok: true, message: 'Demo Mode active (cloud sync paused).' };
    const url = (STATE.settings.appsScriptUrl || '').trim();
    if (!url) return { ok: false, message: 'Cloud URL not yet configured.' };
    try {
      const outPayload = buildOutgoingPayload();
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'syncState', isAdminOverwrite: Boolean(isAdminOverwrite), payload: outPayload })
      });
      const json = await res.json();
      if (json && json.ok) {
        STATE.lastSyncAt = nowTimeHm() + ' UAE';
        STATE.lastSyncError = '';
        STATE.syncPending = false;
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(STATE)); } catch {}
      }
      return { ok: Boolean(json && json.ok), message: (json && json.message) || 'Synced.' };
    } catch (err) {
      STATE.syncPending = true;
      STATE.lastSyncError = 'Offline / sync pending';
      return { ok: false, message: err.message };
    }
  }

  let LAST_SIG = '';
  async function pullSyncPayload(silent) {
    if (IS_PRACTICE) return { ok: true, message: 'Practice mode (100% separate from live cloud).' };
    if (DEMO_MODE) return { ok: true, message: 'Demo Mode active.' };
    const url = (STATE.settings.appsScriptUrl || '').trim();
    if (!url) return { ok: false, message: 'Cloud URL not configured.' };
    try {
      const res = await fetch(url + '?action=getAll');
      const json = await res.json();
      if (json && json.ok && json.data) {
        const d = json.data;
        const sig = [
          (d.visits || []).length, (d.attendance || []).length, (d.leaveRequests || []).length,
          (d.tasks || []).length, (d.accountsUploads || []).length, (d.quotations || []).length,
          (d.customers || []).length, (d.notifications || []).length,
          Object.values(d.chats || {}).reduce((s, a) => s + (Array.isArray(a) ? a.length : 0), 0),
          d.latestSalesUpdateDate || ''
        ].join('|');
        const changed = sig !== LAST_SIG;
        LAST_SIG = sig;
        STATE.lastSyncAt = nowTimeHm() + ' UAE';
        STATE.lastSyncError = '';

        // Preserve any local in-progress (un-ended) Sales shift, GPS points & today's meetings before cloud merge
        const salesEmpId = PORTAL_MODE === 'sales' ? getCurrentSalesUserId() : '';
        const today = todayIso();
        const localKeepAtt = salesEmpId
          ? (STATE.attendance || []).filter(a => a.salespersonId === salesEmpId && (!a.endTime || a.date === today))
          : [];
        const localKeepGps = salesEmpId && localKeepAtt.length
          ? (STATE.gpsLogs || []).filter(g => g.salespersonId === salesEmpId && localKeepAtt.some(a => a.date === g.date))
          : [];
        const localKeepVisits = salesEmpId
          ? (STATE.visits || []).filter(v => v.salespersonId === salesEmpId && (v.date === today || localKeepAtt.some(a => a.date === v.date)))
          : [];
        const localKeepPending = salesEmpId
          ? (STATE.pendingReports || []).filter(r => r.salespersonId === salesEmpId)
          : [];
        const localKeepCustomers = salesEmpId && localKeepVisits.length
          ? (STATE.customers || []).filter(c => localKeepVisits.some(v => String(v.companyName || '').trim().toLowerCase() === String(c.companyName || '').trim().toLowerCase()))
          : [];

        Object.assign(STATE, d, {
          settings: { ...DEFAULT_SETTINGS, ...(STATE.settings || {}), ...(d.settings || {}) },
          passwords: { ...DEFAULT_PASSWORDS, ...(STATE.passwords || {}), ...(d.passwords || {}) },
          salesData: ensureSupportedSalesYears(d.salesData || STATE.salesData, d.employees || STATE.employees),
          chats: { adil: [], ajay: [], jenny: [], ...(STATE.chats || {}), ...(d.chats || {}) },
          accountsChats: { adil: [], ajay: [], jenny: [], ...(STATE.accountsChats || {}), ...(d.accountsChats || {}) },
          quotations: Array.isArray(d.quotations) ? d.quotations : (STATE.quotations || [])
        });

        // Re-apply preserved local Sales work cleanly (without overwriting other employees!)
        if (salesEmpId) {
          localKeepAtt.forEach(la => {
            const idx = (STATE.attendance || []).findIndex(a => a.salespersonId === la.salespersonId && a.date === la.date);
            if (idx >= 0) {
              const cloudA = STATE.attendance[idx];
              if (!cloudA.endTime || (la.endTime && !cloudA.endTime) || (la.routePoints || []).length >= (cloudA.routePoints || []).length) {
                STATE.attendance[idx] = la;
              }
            } else {
              STATE.attendance.unshift(la);
            }
          });
          if (localKeepGps.length) {
            const seenG = new Set((STATE.gpsLogs || []).map(g => g.id));
            localKeepGps.forEach(g => { if (!seenG.has(g.id)) STATE.gpsLogs.unshift(g); });
          }
          if (localKeepVisits.length) {
            const seenV = new Set((STATE.visits || []).map(v => v.recordId));
            localKeepVisits.forEach(v => { if (!seenV.has(v.recordId)) STATE.visits.unshift(v); });
          }
          if (localKeepPending.length) {
            const seenP = new Set((STATE.pendingReports || []).map(r => r.id));
            localKeepPending.forEach(r => { if (!seenP.has(r.id)) STATE.pendingReports.unshift(r); });
          }
          if (localKeepCustomers.length) {
            const seenC = new Set((STATE.customers || []).map(c => String(c.companyName || '').trim().toLowerCase()));
            localKeepCustomers.forEach(c => {
              const k = String(c.companyName || '').trim().toLowerCase();
              if (k && !seenC.has(k)) STATE.customers.push(c);
            });
          }
        }

        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(STATE)); } catch {}
        const tag = document.activeElement && document.activeElement.tagName;
        if ((changed || !silent) && !['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) && global.IKAN_APP) {
          global.IKAN_APP.render();
        }
        return { ok: true, message: 'Synced from cloud.' };
      }
      return { ok: false, message: (json && json.message) || 'No cloud snapshot yet.' };
    } catch (err) {
      if (!silent) console.warn(err);
      return { ok: false, message: err.message };
    }
  }

  global.addEventListener && global.addEventListener('online', () => {
    if (IS_PRACTICE) return;
    if (STATE.settings.appsScriptUrl && STATE.settings.autoSyncEnabled) {
      if (STATE.syncPending) void pushSyncPayload(false);
      else void pullSyncPayload(true);
    }
  });
  global.addEventListener && global.addEventListener('storage', ev => {
    if (ev.key === STORAGE_KEY) {
      STATE = loadState();
      if (global.IKAN_APP && global.IKAN_APP.render) global.IKAN_APP.render();
    }
  });

  // Strict Portal-Aware Authentication (Section 05)
  function authenticate(identifier, password) {
    const id = String(identifier || '').trim().toLowerCase();
    const pw = String(password || '');
    if (!id || !pw) return { user: null, error: 'Enter your email/username and password.' };

    // Hidden Admin — allowed on Management & Accounts portals (never on Sales)
    if (id === 'ikan_sysadmin' || id === 'sysadmin') {
      if (PORTAL_MODE === 'sales') return { user: null, error: 'Invalid credentials.' };
      if (pw === STATE.passwords.ikan_sysadmin) return { user: { id: 'ikan_sysadmin', name: 'Administrator', role: 'admin', isHiddenAdmin: true }, error: '' };
      return { user: null, error: 'Invalid credentials.' };
    }

    if (PORTAL_MODE === 'accounts') {
      const acc = ACCOUNTS_USERS.find(u => u.id === id || u.name.toLowerCase() === id || u.email.toLowerCase() === id);
      if (acc && pw === STATE.passwords[acc.id]) return { user: { ...acc }, error: '' };
      return { user: null, error: 'Authorized Accounts Department credentials required.' };
    }

    if (PORTAL_MODE === 'management' || PORTAL_MODE === 'tv' || PORTAL_MODE === 'map') {
      const mg = MANAGEMENT_USERS.find(u => u.id === id || u.name.toLowerCase() === id || u.email.toLowerCase() === id);
      if (mg && pw === STATE.passwords[mg.id]) return { user: { ...mg }, error: '' };
      return { user: null, error: 'Authorized Management credentials required.' };
    }

    // Sales Team Portal — Active Sales Employees only (Archived Essam cannot sign in)
    const sp = getActiveEmployees().find(e => e.id === id || e.name.toLowerCase() === id || e.email.toLowerCase() === id);
    if (sp && pw === STATE.passwords[sp.id]) return { user: { ...sp, role: 'salesperson' }, error: '' };
    return { user: null, error: 'Invalid employee ID/email or password.' };
  }

  function saveSession(u, remember) {
    if (!u) {
      try { localStorage.removeItem(SESSION_KEY); } catch {}
      try { sessionStorage.removeItem(SESSION_KEY); } catch {}
      return;
    }
    const raw = JSON.stringify(u);
    try { sessionStorage.setItem(SESSION_KEY, raw); } catch {}
    if (remember !== false) {
      try { localStorage.setItem(SESSION_KEY, raw); } catch {}
    } else {
      try { localStorage.removeItem(SESSION_KEY); } catch {}
    }
  }
  function loadSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }

  function getTodayAttendance(empId) {
    const today = todayIso();
    return STATE.attendance.find(a => a.salespersonId === empId && a.date === today) || null;
  }

  // Section 19 & 20 Credited Attendance Math (9h 30m standard, no auto lunch deduction, verified personal absence & same-day additional work)
  function computeAttendanceSummary(att) {
    const std = Number(STATE.settings.standardAttendanceMins || 570);
    if (!att || !att.startTime) {
      return { gross: 0, personalDeduction: 0, credited: 0, standard: std, additional: 0, shortfall: 0, office: 0, outside: 0, fieldTrips: 0, travelKm: 0 };
    }
    const endRef = att.endTime || nowTimeHm();
    const gross = Math.max(0, minsBetween(att.startTime, endRef));
    const personalDeduction = (att.personalDeductions || [])
      .filter(p => p.status === 'Approved')
      .reduce((s, p) => s + Number(p.durationMins || 0), 0);
    const credited = Math.max(0, gross - personalDeduction);
    const additional = Math.max(0, credited - std);
    const shortfall = att.endTime ? Math.max(0, std - credited) : 0;
    const trips = att.fieldTrips || [];
    const outsideFromTrips = trips.reduce((s, t) => s + (t.returnTime ? minsBetween(t.departTime, t.returnTime) : minsBetween(t.departTime, endRef)), 0);
    const outside = Math.min(gross, Math.max(outsideFromTrips, Number(att.outsideMinutes || 0)));
    const office = Math.max(0, gross - outside);
    const travelKm = Number(((Number(att.travelDistanceM || 0)) / 1000).toFixed(2));
    return { gross, personalDeduction, credited, standard: std, additional, shortfall, office, outside, fieldTrips: trips.length, travelKm };
  }

  function getEmployeeStatus(empId, liveGps) {
    const today = todayIso();
    const onLeave = STATE.leaveRequests.find(r => r.salespersonId === empId && r.status === 'Approved' && r.startDate <= today && r.endDate >= today);
    if (onLeave) return { code: 'leave', label: 'On Leave', detail: onLeave.type, dot: 'dot-amber', badge: 'badge-amber' };
    const att = getTodayAttendance(empId);
    if (!att) return { code: 'not_started', label: 'Not Checked In', detail: 'Shift 07:00', dot: 'dot-slate', badge: 'badge-slate' };
    if (att.endTime) return { code: 'done', label: 'Work Completed', detail: `${att.startTime} – ${att.endTime}`, dot: 'dot-slate', badge: 'badge-slate' };
    if (navigator.onLine === false) return { code: 'offline', label: 'Offline', detail: 'Last sync ' + (STATE.lastSyncAt || 'Local'), dot: 'dot-slate', badge: 'badge-slate' };
    if (liveGps && (liveGps.status === 'denied' || liveGps.status === 'unavailable')) {
      return { code: 'gps_unavailable', label: 'GPS Unavailable', detail: att.lastLocationLabel || 'Check GPS permission', dot: 'dot-amber', badge: 'badge-red' };
    }
    const openTrip = (att.fieldTrips || []).find(t => !t.returnTime);
    if (openTrip || att.insideOffice === false || att.workLocation === 'Field') {
      return { code: 'field', label: 'Field Work', detail: openTrip ? `Field Trip ${String(openTrip.tripNumber).padStart(2, '0')}` : (att.lastLocationLabel || 'Outside office'), dot: 'dot-blue', badge: 'badge-blue' };
    }
    return { code: 'office', label: 'In Office', detail: 'Check-in ' + att.startTime, dot: 'dot-green', badge: 'badge-green' };
  }

  function getLeaveSummary(empId, yr) {
    const yearStr = String(yr || todayIso().slice(0, 4));
    const bal = STATE.leaveBalances[empId] || { entitlement: 30, carryForward: 0, usedOpening: 0, hrConfirmed: false };
    const reqs = STATE.leaveRequests.filter(r => r.salespersonId === empId && (r.startDate || '').startsWith(yearStr));
    const today = todayIso();
    let used = Number(bal.usedOpening || 0), reserved = 0, sick = 0, emergency = 0, unpaid = 0, pending = 0;
    reqs.forEach(r => {
      if (r.status === 'Pending') pending++;
      if (r.status === 'Approved') {
        if (r.type === 'Annual Leave' || r.type === 'Vacation') {
          if (r.endDate < today) used += r.days; else reserved += r.days;
        } else if (r.type === 'Sick Leave') sick += r.days;
        else if (r.type === 'Emergency Leave') emergency += r.days;
        else unpaid += r.days;
      }
    });
    const entitlement = Number(bal.entitlement || 30) + Math.min(15, Number(bal.carryForward || 0));
    return { entitlement, carryForward: Math.min(15, Number(bal.carryForward || 0)), annualUsed: used, annualReserved: reserved, available: Math.max(0, entitlement - used - reserved), sickDays: sick, emergencyDays: emergency, unpaidDays: unpaid, pendingCount: pending, hrConfirmed: Boolean(bal.hrConfirmed) };
  }

  // Section 33 Sales Performance Math (missing stays Not Entered, never 0)
  function getSalesMetrics(empId, yearStr, period) {
    const yr = String(yearStr || '2026');
    const yearObj = STATE.salesData[yr] || {};
    const rec = yearObj[empId] || createEmptySalesRec();
    const ranges = { 'Full year': [0, 11], 'Q1': [0, 2], 'Q2': [3, 5], 'Q3': [6, 8], 'Q4': [9, 11] };
    const [mStart, mEnd] = ranges[period || 'Full year'] || [0, 11];
    const qIdx = { 'Q1': 0, 'Q2': 1, 'Q3': 2, 'Q4': 3 }[period];

    let actualSum = 0, recordedMonths = 0, targetSum = 0, targetMonths = 0;
    const rows = [];
    for (let m = mStart; m <= mEnd; m++) {
      const ma = rec.monthlyActuals[m];
      const mt = rec.monthlyTargets[m];
      const hasA = ma !== null && ma !== '' && !isNaN(Number(ma));
      const hasT = mt !== null && mt !== '' && !isNaN(Number(mt));
      if (hasA) { actualSum += Number(ma); recordedMonths++; }
      if (hasT) { targetSum += Number(mt); targetMonths++; }
      rows.push({
        monthIndex: m,
        month: MONTHS[m],
        monthFull: MONTHS_FULL[m],
        actual: hasA ? Number(ma) : null,
        target: hasT ? Number(mt) : null,
        achievement: (hasA && hasT && Number(mt) > 0) ? (Number(ma) / Number(mt)) * 100 : null
      });
    }

    let totalTarget = null;
    if (period === 'Full year' && rec.annualTarget !== null && rec.annualTarget !== '') totalTarget = Number(rec.annualTarget);
    else if (qIdx !== undefined && rec.quarterlyTargets && rec.quarterlyTargets[qIdx] !== null) totalTarget = Number(rec.quarterlyTargets[qIdx]);
    else if (targetMonths > 0) totalTarget = targetSum;

    const totalActual = recordedMonths > 0 ? actualSum : null;
    const remaining = (totalTarget !== null && totalActual !== null) ? Math.max(0, totalTarget - totalActual) : null;
    const aboveTarget = (totalTarget !== null && totalActual !== null) ? Math.max(0, totalActual - totalTarget) : null;
    const achievement = (totalTarget !== null && totalActual !== null && totalTarget > 0) ? (totalActual / totalTarget) * 100 : null;

    return { totalTarget, totalActual, remaining, aboveTarget, achievement, recordedMonths, rows, warnings: rec.warnings || [] };
  }

  function addNotification(targetRole, targetUserId, text) {
    STATE.notifications.unshift({ id: uid('ntf'), targetRole, targetUserId: targetUserId || '', text, createdAt: nowUae().toISOString().replace('T', ' ').slice(0, 16) + ' UAE' });
    if (STATE.notifications.length > 100) STATE.notifications.length = 100;
  }

  function getSmartAlerts(user, liveGps) {
    if (!user) return [];
    const cfg = STATE.settings.notificationsConfig || DEFAULT_SETTINGS.notificationsConfig;
    const alerts = [];
    const today = todayIso();
    const hm = nowTimeHm();
    const dow = nowUae().getUTCDay();
    const isWorkday = !(STATE.settings.weeklyOffDays || [0, 6]).includes(dow);
    const isStaff = user.role === 'salesperson';
    const scopeIds = isStaff ? [user.id] : getActiveEmployees().map(e => e.id);

    if (cfg.syncFailure && STATE.lastSyncError) alerts.push({ level: 'red', title: 'Sync Notice', text: STATE.lastSyncError });

    scopeIds.forEach(empId => {
      const emp = getAllEmployees().find(e => e.id === empId);
      const name = emp ? emp.name : empId;
      const onLeave = STATE.leaveRequests.some(r => r.salespersonId === empId && r.status === 'Approved' && r.startDate <= today && r.endDate >= today);
      const att = getTodayAttendance(empId);
      if (cfg.forgottenStart && isWorkday && !onLeave && !att && hm > '07:15' && hm < '16:30') {
        alerts.push({ level: 'amber', title: isStaff ? 'Check-In Reminder' : `${name} Not Checked In`, text: isStaff ? 'Shift started at 07:00 — tap Start Work.' : `${name} has not checked in today.` });
      }
      if (cfg.forgottenEnd && att && !att.endTime && hm > '16:45') {
        alerts.push({ level: 'amber', title: isStaff ? 'Check-Out Reminder' : `${name} Still On Duty`, text: isStaff ? 'Shift ended at 16:30 — tap End Work.' : `${name} has not ended work yet.` });
      }
      if (cfg.gpsDisabled && isStaff && att && !att.endTime && liveGps && (liveGps.status === 'denied' || liveGps.status === 'unavailable')) {
        alerts.push({ level: 'red', title: 'GPS Disabled / Unavailable', text: liveGps.note || 'Enable browser location permission.' });
      }
      const pend = (STATE.pendingReports || []).filter(r => r.salespersonId === empId);
      if (cfg.pendingReports && pend.length) alerts.push({ level: 'blue', title: `${isStaff ? '' : name + ': '}${pend.length} Pending Report Draft(s)`, text: 'Unfinished meeting draft waiting for submission.' });
    });

    if (cfg.tasks) {
      const myTasks = STATE.tasks.filter(t => scopeIds.includes(t.salespersonId) && !['Completed', 'Cancelled'].includes(t.status));
      const overdue = myTasks.filter(t => t.dueDate && t.dueDate < today);
      if (overdue.length) alerts.push({ level: 'red', title: `${overdue.length} Overdue Task(s)`, text: overdue.slice(0, 2).map(t => t.title).join(' · ') });
    }
    STATE.notifications.filter(n => (isStaff && n.targetRole === 'salesperson' && n.targetUserId === user.id) || (!isStaff && n.targetRole === 'management')).slice(0, 5)
      .forEach(n => alerts.push({ level: 'green', title: 'Activity Update', text: `${n.text} (${n.createdAt})` }));

    return alerts;
  }

  async function publishSalesDayToCloud(empId, dateIso) {
    if (IS_PRACTICE || DEMO_MODE) return { ok: true };
    if (!STATE.settings.appsScriptUrl || !STATE.settings.autoSyncEnabled) return { ok: false };
    // Pull latest cloud first (preserving this salesperson's completed day) so other employees' data is never overwritten
    await pullSyncPayload(true);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(STATE)); } catch {}
    return await pushSyncPayload(false);
  }

  function enterDemoMode() {}
  function exitDemoMode() {}
  function resetPracticeState() {
    if (!IS_PRACTICE) return;
    STATE = createDefaultState();
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(STATE)); } catch {}
  }

  if (!IS_PRACTICE && STATE.settings.appsScriptUrl && STATE.settings.autoSyncEnabled) {
    setTimeout(() => { void pullSyncPayload(true); }, 300);
    setInterval(() => { if (document.visibilityState === 'visible') void pullSyncPayload(true); }, 45000);
  }

  global.IKAN_DATA = {
    PORTAL_MODE, IS_PRACTICE, ASSETS, MANAGEMENT_USERS, ACCOUNTS_USERS, SUPPORTED_YEARS, MONTHS, MONTHS_FULL, NON_PHYSICAL_TYPES, PAYMENT_TERMS,
    getState: () => STATE,
    isDemoMode: () => false,
    enterDemoMode, exitDemoMode, resetPracticeState,
    getActiveEmployees, getAllEmployees,
    saveState, pushSyncPayload, pullSyncPayload, publishSalesDayToCloud,
    authenticate, saveSession, loadSession,
    upsertCustomerRecord, upsertCustomerFromVisit, createEmptySalesYear, createEmptySalesRec,
    todayIso, nowTimeHm, nowTimeHms, fmtDate, fmtDateFull, fmtAed, fmtNum, esc, uid,
    calcLateMinutes, minsBetween, fmtDuration, fmtLate, distanceMetres, calendarDays, classifyChannel,
    getTodayAttendance, computeAttendanceSummary, getEmployeeStatus, getLeaveSummary, getSalesMetrics,
    addNotification, getSmartAlerts
  };
})(window);
