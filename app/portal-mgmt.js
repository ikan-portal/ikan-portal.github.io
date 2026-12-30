/* IKAN Management Portal, Wide-Screen Office TV Display & Hidden Admin Settings */
(function (global) {
  'use strict';

  const D = global.IKAN_DATA;
  const S = global.IKAN_SALES;

  // =========================================================
  // SECTION 37 — MANAGEMENT OVERVIEW
  // =========================================================
  function renderMgmtOverview(ctx) {
    const st = D.getState();
    const activeEmps = D.getActiveEmployees();
    const today = D.todayIso();
    const yr = ctx.selectedYear || '2026';

    let onDuty = 0, inOffice = 0, inField = 0, onLeave = 0, notIn = 0, completed = 0, offline = 0, gpsOff = 0;
    let todayTrips = 0, teamActual = 0, teamTarget = 0;

    const empSnapshots = activeEmps.map(emp => {
      const status = D.getEmployeeStatus(emp.id);
      const att = D.getTodayAttendance(emp.id);
      const sum = D.computeAttendanceSummary(att);
      const mToday = st.visits.filter(v => v.salespersonId === emp.id && v.date === today).length;
      const sales = D.getSalesMetrics(emp.id, yr, 'Full year');
      if (sales.totalActual !== null) teamActual += sales.totalActual;
      if (sales.totalTarget !== null) teamTarget += sales.totalTarget;
      todayTrips += sum.fieldTrips;

      if (status.code === 'office') { onDuty++; inOffice++; }
      else if (status.code === 'field') { onDuty++; inField++; }
      else if (status.code === 'leave') onLeave++;
      else if (status.code === 'done') completed++;
      else if (status.code === 'offline') offline++;
      else if (status.code === 'gps_unavailable') { onDuty++; gpsOff++; }
      else notIn++;

      return { emp, status, att, sum, mToday, sales };
    });

    const todayVisits = st.visits.filter(v => !v.archivedEmployee && v.date === today);
    const todayPhysical = todayVisits.filter(v => v.channel === 'Physical').length;
    const pendingReports = (st.pendingReports || []).length;
    const pendingTasks = st.tasks.filter(t => !['Completed', 'Cancelled'].includes(t.status)).length;
    const pendingLeave = st.leaveRequests.filter(r => r.status === 'Pending').length;
    const teamAch = teamTarget > 0 ? ((teamActual / teamTarget) * 100).toFixed(1) + '%' : 'Not Entered';

    const mapPins = [];
    empSnapshots.forEach(({ emp, att }) => {
      if (att && att.lastLat && att.lastLng) {
        mapPins.push({ lat: att.lastLat, lng: att.lastLng, label: emp.name + ' (Live)', color: '#16a34a' });
      }
    });

    const dashFocus = ctx.dashFocus || 'all'; // 'all' | 'adil' | 'ajay' | 'jenny'
    const focusId = dashFocus !== 'all' && activeEmps.some(e => e.id === dashFocus) ? dashFocus : (ctx.dashRep && activeEmps.some(e => e.id === ctx.dashRep) ? ctx.dashRep : activeEmps[0].id);

    // Top 1-Click Selector Bar: All Team | Adil | Ajay | Jenny
    const practiceBanner = D.IS_PRACTICE ? `
      <div class="card mb-16" style="padding:12px 16px;background:#faf5ff;border:1.5px solid #c084fc">
        <div class="between" style="gap:10px;flex-wrap:wrap">
          <div style="font-size:13px;color:#581c87">
            <strong>🧪 TRAINING / PRACTICE DASHBOARD (100% Separate)</strong> — Test data published from the Training Salesperson links appears here ONLY. It <strong>NEVER</strong> affects the Original Live Links, Live Manual Links, Live Management Dashboard, or Live Google Sheet.
          </div>
          <button type="button" class="btn-sm btn-red" onclick="IKAN_MGMT.clearPracticeData()">🧹 Clear Practice Data</button>
        </div>
      </div>
    ` : '';
    const selectorBar = practiceBanner + `
      <div class="card mb-16" style="padding:12px 16px">
        <div class="between" style="gap:10px">
          <div class="row" style="gap:8px">
            <button type="button" class="${dashFocus === 'all' ? 'btn-red' : ''}" onclick="IKAN_APP.setFilter('dashFocus','all')">All Team Overview</button>
            ${activeEmps.map(e => {
              const stE = D.getEmployeeStatus(e.id);
              return `
                <button type="button" class="${dashFocus === e.id ? 'btn-primary' : ''}" onclick="IKAN_APP.setFilter('dashFocus','${e.id}')">
                  ${S.avatarHtml(e.id, 'avatar-sm')}
                  <span>${D.esc(e.name)}</span>
                  <span class="dot ${stE.dot}"></span>
                </button>
              `;
            }).join('')}
          </div>
          ${ctx.user.role === 'admin' ? `<div class="row" style="gap:6px"><button type="button" class="btn-sm btn-red" onclick="IKAN_MGMT.adminClearTestData()">🧹 Clear All Test Data</button><button type="button" class="btn-sm btn-green" onclick="IKAN_APP.nav('settings')">Settings</button></div>` : ''}
        </div>
      </div>
    `;

    // If ONE salesperson is selected -> show ALL details on ONE complete scrollable page (no left-tab switching!)
    if (dashFocus !== 'all' && activeEmps.some(e => e.id === dashFocus)) {
      return selectorBar + renderSinglePersonFullPage(ctx, dashFocus);
    }

    const focusSnap = empSnapshots.find(x => x.emp.id === focusId) || empSnapshots[0];
    const gMetric = ctx.dashGraphMetric || 'sales';
    const maxSales = Math.max(1, ...empSnapshots.map(x => Number(x.sales.totalTarget || x.sales.totalActual || 1)));
    const maxVisits = Math.max(1, ...empSnapshots.map(x => st.visits.filter(v => v.salespersonId === x.emp.id).length));
    const frontDate = ctx.dashDate || D.todayIso();
    const frontRoute = getDayRouteData(focusId, frontDate);
    const frontMapPins = frontRoute.trail.length
      ? frontRoute.trail.map((pt, idx) => ({ lat: pt.lat, lng: pt.lng, label: `${pt.time ? pt.time + ' · ' : ''}${pt.label}`, color: pt.kind === 'visit' ? '#2563eb' : (idx === frontRoute.trail.length - 1 ? '#ca1933' : '#0f766e') }))
      : mapPins;
    const pendLeaveList = st.leaveRequests.filter(r => r.status === 'Pending');
    const canApproveLeave = ctx.user.role === 'admin' || Boolean(ctx.user.canApproveLeave);

    return `
      ${selectorBar}

      <!-- Row 1: Compact 4-KPI Executive Strip (Zero Duplication!) -->
      <div class="grid-4 mb-16">
        <div class="kpi-card">
          <span class="kpi-label">Team Duty Status</span>
          <span class="kpi-val" style="color:var(--green-700)">${inOffice} Office · ${inField} Field</span>
          <span class="kpi-sub">${onDuty} on duty · ${onLeave} leave · ${notIn} not in · ${completed} done</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Visits (Today / Active)</span>
          <span class="kpi-val">${todayVisits.length} / ${st.visits.filter(v => !v.archivedEmployee).length}</span>
          <span class="kpi-sub">${todayPhysical} physical today · ${todayTrips} field trip(s)</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Pending Leave &amp; Tasks</span>
          <span class="kpi-val" style="color:${pendingLeave + pendingTasks > 0 ? 'var(--red-600)' : 'var(--navy-900)'}">${pendingLeave} / ${pendingTasks}</span>
          <span class="kpi-sub">${pendingLeave} leave awaiting · ${pendingTasks} open task(s)</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Team Sales (${yr})</span>
          <span class="kpi-val" style="color:var(--blue-500)">${teamAch}</span>
          <span class="kpi-sub">${st.latestSalesUpdateDate ? 'Updated ' + D.fmtDate(st.latestSalesUpdateDate) : 'Awaiting accounts upload'}</span>
        </div>
      </div>

      <!-- Row 2: Single Unified Row of Sales Team Live Cards (Click ANY person to open their Complete Full Page right here!) -->
      <div class="between mb-12">
        <div><h2>Sales Team Live Cards</h2><small>Click any salesperson card to view ALL their details (Map, Travel Log, Attendance, Sales, Visits, Leave, Tasks &amp; Chat) on one page</small></div>
      </div>
      <div class="grid-3 mb-16">
        ${empSnapshots.map(({ emp, status, att, sum, mToday, sales }) => `
          <button type="button" class="emp-card" style="${emp.id === focusId ? 'border-color:var(--red-600);box-shadow:0 6px 18px rgba(202,25,51,0.12)' : ''}" onclick="IKAN_APP.setFilter('dashFocus','${emp.id}')">
            <div class="between mb-12">
              <div class="row">
                ${S.avatarHtml(emp.id, 'avatar')}
                <div>
                  <strong style="font-size:15.5px;display:block;color:var(--navy-900)">${D.esc(emp.name)}</strong>
                  <small>${D.esc(emp.email)}</small>
                </div>
              </div>
              <span class="badge ${status.badge}"><span class="dot ${status.dot}"></span>${D.esc(status.label)}</span>
            </div>
            <div class="grid-2" style="gap:8px 12px;margin-bottom:10px;font-size:12.5px">
              <div><small style="display:block">Check-In</small><strong>${att ? att.startTime : '—'}</strong></div>
              <div><small style="display:block">Attendance</small><strong>${D.fmtDuration(sum.credited)}</strong></div>
              <div><small style="display:block">Office / Field</small><strong>${D.fmtDuration(sum.office)} / ${D.fmtDuration(sum.outside)}</strong></div>
              <div><small style="display:block">Trips / Meetings</small><strong>${sum.fieldTrips} / ${mToday}</strong></div>
            </div>
            <div class="between" style="border-top:1px solid #edf2f7;padding-top:9px;font-size:12px">
              <span>${yr} Sales: <strong>${sales.achievement !== null ? sales.achievement.toFixed(1) + '%' : '—'}</strong></span>
              <div class="row" style="gap:5px">
                <span class="badge badge-blue">Open Full Page →</span>
                ${ctx.user.role === 'admin' ? `<span class="badge badge-green" onclick="event.stopPropagation();IKAN_MGMT.openEditEmployeeModal('${emp.id}')">Edit</span>` : ''}
              </div>
            </div>
          </button>
        `).join('')}
      </div>

      <!-- Row 3: Horizontal Team Sales Performance Comparison Graph -->
      <div class="card mb-16">
        <div class="between mb-12">
          <div>
            <h2>Sales Performance Comparison (${yr})</h2>
            <small>Live from centralized Accounts Excel database · click any metric to switch</small>
          </div>
          <div class="seg-tabs">
            <button type="button" class="${gMetric === 'sales' ? 'active' : ''}" onclick="IKAN_APP.setFilter('dashGraphMetric','sales')">Sales (AED)</button>
            <button type="button" class="${gMetric === 'ach' ? 'active' : ''}" onclick="IKAN_APP.setFilter('dashGraphMetric','ach')">Achievement %</button>
            <button type="button" class="${gMetric === 'visits' ? 'active' : ''}" onclick="IKAN_APP.setFilter('dashGraphMetric','visits')">Total Visits</button>
          </div>
        </div>
        <div class="hbar-list">
          ${[...empSnapshots].sort((a, b) => {
            if (gMetric === 'visits') return st.visits.filter(v => v.salespersonId === b.emp.id).length - st.visits.filter(v => v.salespersonId === a.emp.id).length;
            if (gMetric === 'ach') return (b.sales.achievement || 0) - (a.sales.achievement || 0);
            return (b.sales.totalActual || 0) - (a.sales.totalActual || 0);
          }).map(({ emp, sales }) => {
            const vCnt = st.visits.filter(v => v.salespersonId === emp.id).length;
            const pct = gMetric === 'visits'
              ? Math.max(6, Math.round((vCnt / maxVisits) * 100))
              : (gMetric === 'ach' ? Math.min(100, Math.max(4, Math.round(sales.achievement || 0))) : Math.max(6, Math.round(((sales.totalActual || 0) / maxSales) * 100)));
            const lbl = gMetric === 'visits' ? `${vCnt} visits` : (gMetric === 'ach' ? (sales.achievement !== null ? sales.achievement.toFixed(1) + '%' : '—') : (sales.totalActual !== null ? D.fmtAed(sales.totalActual) : 'Not Entered'));
            return `
              <div class="hbar-row">
                <div class="row" style="gap:8px">${S.avatarHtml(emp.id, 'avatar-sm')}<strong>${D.esc(emp.name)}</strong></div>
                <div class="hbar-track"><div class="hbar-fill ${emp.id === focusId ? 'active' : ''}" style="width:${pct}%"></div></div>
                <div class="hbar-val">${lbl}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <!-- Row 4: Everything on the Front Side — Full-Day Travel Map + Recent Visits & Pending Approvals -->
      <div class="grid-asymmetric">
        <div class="card">
          <div class="between mb-12">
            <div>
              <h2>${D.esc(focusSnap.emp.name)}’s Full-Day Travel Map (${D.fmtDate(frontDate)})</h2>
              <small>${frontRoute.distanceKm} km travelled · ${frontRoute.trail.length} saved route point(s) · ${Number(st.settings.geofenceRadiusM || 50)}m IKAN geofence</small>
            </div>
            <div class="row" style="gap:6px">
              <input type="date" value="${D.esc(frontDate)}" style="padding:5px 9px;font-size:12px" onchange="IKAN_APP.setFilter('dashDate', this.value)">
              <button type="button" class="btn-sm" onclick="IKAN_APP.setFilter('liveEmpFilter','${focusId}');IKAN_APP.setFilter('liveDate','${frontDate}');IKAN_APP.nav('live')">Full Route Log →</button>
            </div>
          </div>
          ${renderStreetMapSlot('overview-map', frontMapPins, 330, frontRoute.trail.length > 0)}
        </div>

        <div class="card stack" style="align-content:start">
          ${pendLeaveList.length ? `
            <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:11px;padding:11px 13px">
              <div class="between mb-12" style="margin-bottom:6px"><strong style="color:var(--amber-700)">Pending Leave Approval (${pendLeaveList.length})</strong><button type="button" class="btn-sm" onclick="IKAN_APP.nav('leave')">All Leave</button></div>
              ${pendLeaveList.slice(0, 2).map(r => {
                const sp = D.getAllEmployees().find(e => e.id === r.salespersonId);
                return `<div class="between" style="font-size:12.5px;padding:4px 0"><span><strong>${D.esc(sp ? sp.name : r.salespersonId)}</strong> · ${D.esc(r.type)} (${r.days}d)</span>${canApproveLeave ? `<div class="row" style="gap:4px"><button type="button" class="btn-sm btn-green" onclick="IKAN_SALES.decideLeave('${r.id}','Approved')">Approve</button><button type="button" class="btn-sm btn-red" onclick="IKAN_SALES.decideLeave('${r.id}','Rejected')">Reject</button></div>` : ''}</div>`;
              }).join('')}
            </div>
          ` : ''}

          <div class="between">
            <h2>Recent Submitted Visits</h2>
            <button type="button" class="btn-sm" onclick="IKAN_APP.nav('visits')">All ${st.visits.filter(v => !v.archivedEmployee).length} Visits →</button>
          </div>
          ${st.visits.filter(v => !v.archivedEmployee).slice(0, 5).map(v => `
            <div class="draft-card" onclick="IKAN_MGMT.viewVisitDetail('${D.esc(v.recordId)}')">
              <div class="between">
                <div class="row" style="gap:7px">${S.avatarHtml(v.salespersonId, 'avatar-sm')}<strong>${D.esc(v.companyName)}</strong></div>
                <span class="badge badge-blue">${D.fmtDate(v.date)}</span>
              </div>
              <small style="display:block;margin-top:4px">${D.esc(v.salespersonName)} · ${D.esc(v.meetingType)} (${D.esc(v.channel)})</small>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  // =========================================================
  // ALL-IN-ONE SINGLE SALESPERSON FULL DASHBOARD PAGE
  // (Select one person on Dashboard -> see ALL details on one page without clicking left tabs!)
  // =========================================================
  function renderSinglePersonFullPage(ctx, empId) {
    const st = D.getState();
    const emp = D.getAllEmployees().find(e => e.id === empId) || D.getActiveEmployees()[0];
    const isAdmin = ctx.user.role === 'admin';
    const canApprove = isAdmin || Boolean(ctx.user.canApproveLeave);
    const canAssign = isAdmin || Boolean(ctx.user.canAssignTasks);
    const isOwnerReadOnly = ctx.user.role === 'owner';

    const status = D.getEmployeeStatus(emp.id);
    const selDate = ctx.dashDate || D.todayIso();
    const yr = ctx.selectedYear || '2026';
    const period = ctx.salesPeriod || 'Full year';
    const years = [...new Set([...(D.SUPPORTED_YEARS || ['2025', '2026', '2027', '2028', '2029', '2030']), ...Object.keys(st.salesData || {})])].sort();

    // 1. Attendance & Travel Route Data
    const route = getDayRouteData(emp.id, selDate);
    const dayAtt = route.att || D.getTodayAttendance(emp.id);
    const daySum = D.computeAttendanceSummary(dayAtt);
    const dateSet = new Set([D.todayIso()]);
    st.attendance.filter(a => a.salespersonId === emp.id).forEach(a => dateSet.add(a.date));
    const recentDates = [...dateSet].sort((a, b) => b.localeCompare(a)).slice(0, 7);
    const mapPins = route.trail.map((pt, idx) => ({
      lat: pt.lat, lng: pt.lng,
      label: `${pt.time ? pt.time + ' · ' : ''}${pt.label}`,
      color: pt.kind === 'visit' ? '#2563eb' : (idx === route.trail.length - 1 ? '#ca1933' : '#0f766e')
    }));

    // 2. Sales Performance Data (ZERO SALARY)
    const sm = D.getSalesMetrics(emp.id, yr, period);
    const maxBar = Math.max(1, ...sm.rows.map(r => Math.max(Number(r.actual || 0), Number(r.target || 0))));

    // 3. Visits, Leave, Tasks, Chat Data
    const vq = (ctx.dashVisitQ || '').trim().toLowerCase();
    const empVisitsAll = st.visits.filter(v => v.salespersonId === emp.id).sort((a, b) => b.date.localeCompare(a.date));
    const empVisits = vq ? empVisitsAll.filter(v => `${v.companyName} ${v.personName} ${v.meetingType} ${v.description}`.toLowerCase().includes(vq)) : empVisitsAll;
    const todayVisitsCnt = empVisitsAll.filter(v => v.date === D.todayIso()).length;
    const lvSum = D.getLeaveSummary(emp.id, ctx.leaveYear || D.todayIso().slice(0, 4));
    const empLeaves = st.leaveRequests.filter(r => r.salespersonId === emp.id);
    const empTasks = st.tasks.filter(t => t.salespersonId === emp.id);
    const empMsgs = (st.chats && st.chats[emp.id]) || [];

    return `
      <!-- Employee Executive Banner -->
      <div class="card card-dark between mb-16">
        <div class="row">
          ${S.avatarHtml(emp.id, 'avatar-lg')}
          <div>
            <div class="row" style="gap:8px">
              <h2 style="font-size:23px">${D.esc(emp.name)} — Complete Profile</h2>
              <span class="badge ${status.badge}"><span class="dot ${status.dot}"></span>${D.esc(status.label)}</span>
            </div>
            <small>${D.esc(emp.department)} · ${D.esc(emp.email)} · Joined ${D.fmtDate(emp.joiningDate)}</small>
          </div>
        </div>
        <div class="row">
          ${isAdmin ? `<button type="button" class="btn-sm btn-green" onclick="IKAN_MGMT.openEditEmployeeModal('${D.esc(emp.id)}')">Edit Profile &amp; Photo</button>` : ''}
          <input type="date" value="${D.esc(selDate)}" style="color:var(--navy-900)" onchange="IKAN_MGMT.selectTravelCalDate('dashDate','dashCalYm',this.value)">
          <select style="color:var(--navy-900)" onchange="IKAN_APP.setFilter('selectedYear', this.value)">
            ${years.map(y => `<option value="${y}" ${y === yr ? 'selected' : ''}>${y}</option>`).join('')}
          </select>
        </div>
      </div>

      <!-- 4-KPI Summary Strip -->
      <div class="grid-4 mb-16">
        <div class="kpi-card"><span class="kpi-label">Attendance (${D.fmtDate(selDate)})</span><span class="kpi-val">${D.fmtDuration(daySum.credited)}</span><span class="kpi-sub">In: ${dayAtt ? dayAtt.startTime : '—'} · Off ${D.fmtDuration(daySum.office)} / Fld ${D.fmtDuration(daySum.outside)}</span></div>
        <div class="kpi-card"><span class="kpi-label">Travel &amp; Visits</span><span class="kpi-val"><span id="dash-day-km">${route.distanceKm} km</span> · ${empVisitsAll.length}</span><span class="kpi-sub">${todayVisitsCnt} today · ${route.trail.length} route pts on ${D.fmtDate(selDate)}</span></div>
        <div class="kpi-card"><span class="kpi-label">Sales (${yr} · ${D.esc(period)})</span><span class="kpi-val" style="color:var(--blue-500)">${sm.achievement !== null ? sm.achievement.toFixed(1) + '%' : 'Not Entered'}</span><span class="kpi-sub">${sm.totalActual !== null ? D.fmtAed(sm.totalActual) : 'Awaiting upload'}</span></div>
        <div class="kpi-card"><span class="kpi-label">Leave &amp; Open Tasks</span><span class="kpi-val">${lvSum.available}d · ${empTasks.filter(t => !['Completed', 'Cancelled'].includes(t.status)).length}</span><span class="kpi-sub">${lvSum.pendingCount} pending leave · ${empMsgs.length} chat msg(s)</span></div>
      </div>

      <!-- 1. FULL-DAY SAVED DUBAI TRAVEL MAP + TRAVEL CALENDAR + CHRONOLOGICAL TRAVEL LOG -->
      <div class="card mb-16">
        <div class="between mb-12">
          <div>
            <h2>1 · Full-Day Travel Map &amp; Recorded Calendar (${D.fmtDate(selDate)})</h2>
            <small>Select any Year &amp; Month in the calendar — <strong style="color:#15803d">Green dates</strong> have saved travel routes &amp; GPS stops</small>
          </div>
          <div class="row" style="gap:6px">
            ${isAdmin ? `<button type="button" class="btn-sm btn-green" onclick="IKAN_MGMT.openEditRoutePointModal('${D.esc(emp.id)}','${D.esc(selDate)}','new','')">+ Add Location</button>` : ''}
            <button type="button" class="btn-sm" onclick="IKAN_MGMT.exportDayRouteCsv('${D.esc(emp.id)}','${D.esc(selDate)}')">Export Day Route CSV</button>
          </div>
        </div>
        <div class="grid-asymmetric">
          <div>${renderStreetMapSlot('person-full-map', mapPins, 430, true)}</div>
          <div class="stack" style="gap:10px">
            ${renderTravelCalendar(emp.id, selDate, 'dashDate', 'dashCalYm', ctx)}
            <div style="max-height:245px;overflow-y:auto;border:1px solid var(--border);border-radius:12px;padding:12px 14px;background:#fafcff">
              ${(() => {
                const logRows = summarizeTravelLog(route.trail);
                return `
                  <h3 class="mb-12">Chronological Day Travel Log (${logRows.length}${route.trail.length > logRows.length ? ` · ${route.trail.length} GPS pts` : ''})</h3>
                  ${logRows.length ? `
                    <div class="timeline">
                      ${logRows.map((pt, i) => {
                        const tLbl = pt.endTime && pt.endTime !== pt.startTime ? `${pt.startTime}–${pt.endTime}` : (pt.startTime || '#' + (i + 1));
                        const titleTxt = pt.kind === 'visit' ? pt.label : (pt.placeName || pt.label);
                        return `
                          <div class="timeline-row">
                            <span class="timeline-time" style="white-space:nowrap">${D.esc(tLbl)}</span>
                            <span class="dot ${pt.kind === 'visit' ? 'dot-blue' : (pt.insideOffice ? 'dot-green' : 'dot-amber')}"></span>
                            <div>
                              <strong>${D.esc(titleTxt)}</strong>${pt.count > 1 ? ` <span class="badge badge-slate" style="font-size:10.5px">${pt.count} pts</span>` : ''}
                              <small class="place-name" data-lat="${pt.lat}" data-lng="${pt.lng}" style="display:block;color:var(--navy-800);font-weight:600">📍 ${D.esc(pt.placeName || getCachedPlaceName(pt.lat, pt.lng) || 'Loading place name…')}</small>
                              <small style="display:block;font-size:11px">${pt.lat.toFixed(5)}, ${pt.lng.toFixed(5)}</small>
                            </div>
                            <div class="row" style="gap:4px">
                              <a class="btn-sm" target="_blank" rel="noreferrer" href="https://www.google.com/maps?q=${pt.lat},${pt.lng}">Map ↗</a>
                              ${isAdmin ? (pt.kind === 'visit'
                                ? `<button type="button" class="btn-sm btn-primary" onclick="IKAN_MGMT.openEditVisitModal('${D.esc(pt.recordId)}')">Edit</button>`
                                : `<button type="button" class="btn-sm btn-primary" onclick="IKAN_MGMT.openEditRoutePointModal('${D.esc(emp.id)}','${D.esc(selDate)}','${pt.kind}','${pt.kind === 'route' ? pt.routeIdx : D.esc(pt.id)}')">Edit</button>`) : ''}
                            </div>
                          </div>
                        `;
                      }).join('')}
                    </div>
                  ` : `<p class="muted">No GPS route points saved on ${D.fmtDate(selDate)}. Click any <strong style="color:#15803d">green date</strong> in the calendar above to replay a recorded day.</p>`}
                `;
              })()}
            </div>
          </div>
        </div>
      </div>

      <!-- 2. UNIFIED ACTIVITY TIMELINE + ATTENDANCE & FIELD TRIPS -->
      <div class="grid-asymmetric mb-16">
        <div class="card">
          <div class="between mb-12">
            <div><h2>2 · Unified Activity Timeline (${dayAtt ? D.fmtDate(dayAtt.date) : D.fmtDate(selDate)})</h2><small>Start Work, automatic office exits/returns, meetings &amp; End Work</small></div>
            <div class="row" style="gap:6px">
              ${isAdmin ? `<button type="button" class="btn-sm btn-primary" onclick="IKAN_MGMT.openEditAttendanceModal('${dayAtt ? D.esc(dayAtt.id) : ''}')">${dayAtt ? 'Edit Attendance' : '+ Add Attendance'}</button>` : ''}
              ${dayAtt && canApprove ? `<button type="button" class="btn-sm" onclick="IKAN_MGMT.openPersonalAbsenceModal('${dayAtt.id}')">+ Personal Absence</button>` : ''}
            </div>
          </div>
          ${dayAtt && (dayAtt.events || []).length ? `
            <div class="timeline">
              ${dayAtt.events.map(ev => `
                <div class="timeline-row">
                  <span class="timeline-time">${D.esc(ev.time)}</span>
                  <span class="dot ${ev.mode === 'AUTO' ? 'dot-green' : (ev.mode === 'CORRECTION' ? 'dot-amber' : 'dot-blue')}"></span>
                  <div><strong>${D.esc(ev.label)}</strong>${ev.durationMins ? ` <span class="badge badge-slate">${ev.durationMins}m</span>` : ''}</div>
                  <span class="badge ${ev.mode === 'AUTO' ? 'badge-green' : (ev.mode === 'CORRECTION' ? 'badge-amber' : 'badge-blue')}">${D.esc(ev.mode)}</span>
                </div>
              `).join('')}
            </div>
          ` : `<p class="muted">No attendance events recorded on ${D.fmtDate(selDate)}.</p>`}
        </div>

        <div class="card stack" style="align-content:start">
          <h2>Attendance &amp; Field Trips Summary</h2>
          <div class="between" style="padding:4px 0;border-bottom:1px solid #edf2f7"><span>Gross Attendance</span><strong>${D.fmtDuration(daySum.gross)}</strong></div>
          <div class="between" style="padding:4px 0;border-bottom:1px solid #edf2f7"><span>Approved Personal Deductions</span><strong>${D.fmtDuration(daySum.personalDeduction)}</strong></div>
          <div class="between" style="padding:4px 0;border-bottom:1px solid #edf2f7"><span>Credited Attendance</span><strong style="color:var(--green-700)">${D.fmtDuration(daySum.credited)}</strong></div>
          <div class="between" style="padding:4px 0"><span>Field Trips (${daySum.fieldTrips})</span><strong>${daySum.travelKm} km</strong></div>
          ${dayAtt && (dayAtt.fieldTrips || []).length ? dayAtt.fieldTrips.map((tr, tIdx) => `
            <div class="draft-card between">
              <div><strong>TRIP ${String(tr.tripNumber).padStart(2, '0')}</strong> · <small>${D.esc(tr.departTime)} – ${D.esc(tr.returnTime || 'Active')}</small></div>
              ${isAdmin ? `<button type="button" class="btn-sm" onclick="IKAN_MGMT.openEditFieldTripModal('${D.esc(dayAtt.id)}',${tIdx})">Edit</button>` : ''}
            </div>
          `).join('') : ''}
        </div>
      </div>

      <!-- 3. SALES PERFORMANCE (Target, Actual, Remaining, Achievement + Chart + Monthly Breakdown — ZERO SALARY) -->
      <div class="card mb-16">
        <div class="between mb-12">
          <div>
            <h2>3 · Sales Performance — ${D.esc(emp.name.toUpperCase())} (${yr} · ${D.esc(period)})</h2>
            <small>Auto-synced from Accounts Excel upload · ${st.latestSalesUpdateDate ? 'Updated ' + D.fmtDate(st.latestSalesUpdateDate) : 'Pending upload'}</small>
          </div>
          <div class="row" style="gap:6px">
            <select onchange="IKAN_APP.setFilter('salesPeriod', this.value)">
              ${['Full year', 'Q1', 'Q2', 'Q3', 'Q4'].map(p => `<option value="${p}" ${p === period ? 'selected' : ''}>${p}</option>`).join('')}
            </select>
            ${isAdmin ? `<button type="button" class="btn-sm btn-primary" onclick="IKAN_MGMT.openEditSalesModal('${D.esc(emp.id)}','${D.esc(yr)}')">Edit Sales / Targets</button>` : ''}
          </div>
        </div>
        <div class="grid-4 mb-16">
          <div class="kpi-card"><span class="kpi-label">Target</span><span class="kpi-val" style="font-size:20px;color:var(--red-600)">${sm.totalTarget !== null ? D.fmtAed(sm.totalTarget) : 'Not Applicable'}</span></div>
          <div class="kpi-card"><span class="kpi-label">Actual Sales</span><span class="kpi-val" style="font-size:20px">${sm.totalActual !== null ? D.fmtAed(sm.totalActual) : 'Not Entered'}</span></div>
          <div class="kpi-card"><span class="kpi-label">${sm.aboveTarget > 0 ? 'Above Target' : 'Remaining'}</span><span class="kpi-val" style="font-size:20px;color:${sm.aboveTarget > 0 ? 'var(--green-700)' : 'var(--red-600)'}">${sm.aboveTarget > 0 ? '+' + D.fmtAed(sm.aboveTarget) : (sm.remaining !== null ? D.fmtAed(sm.remaining) : '—')}</span></div>
          <div class="kpi-card"><span class="kpi-label">Achievement</span><span class="kpi-val" style="font-size:22px;color:${sm.achievement >= 100 ? 'var(--green-700)' : 'var(--red-600)'}">${sm.achievement !== null ? sm.achievement.toFixed(2) + '%' : '—'}</span></div>
        </div>
        <div class="bar-chart mb-16">
          ${sm.rows.map(r => {
            const tH = r.target ? Math.max(4, Math.round((r.target / maxBar) * 136)) : 0;
            const aH = r.actual !== null ? Math.max(4, Math.round((r.actual / maxBar) * 136)) : 0;
            return `<div class="bar-col"><div class="bar-pair">${tH ? `<span class="bar-stick target" style="height:${tH}px"></span>` : ''}${r.actual !== null ? `<span class="bar-stick actual ${r.achievement >= 100 ? 'highlight' : ''}" style="height:${aH}px"></span>` : `<span class="bar-ne">NE</span>`}</div><span class="bar-lbl">${r.month}</span></div>`;
          }).join('')}
        </div>
        <details>
          <summary style="cursor:pointer;font-weight:700;font-size:13.5px;color:var(--navy-800)">View Monthly Sales Breakdown Table (${sm.recordedMonths} recorded months)</summary>
          <div class="table-wrap mt-12">
            <table>
              <thead><tr><th>Month</th><th>Sales (AED)</th><th>Monthly Target (AED)</th><th>Achievement (%)</th></tr></thead>
              <tbody>
                ${sm.rows.map(r => `<tr><td><strong>${r.monthFull}</strong></td><td>${r.actual !== null ? `<strong>${D.fmtAed(r.actual)}</strong>` : '<span class="muted">Not Entered</span>'}</td><td>${r.target !== null ? D.fmtAed(r.target) : '—'}</td><td>${r.achievement !== null ? `<span class="badge ${r.achievement >= 100 ? 'badge-green' : 'badge-blue'}">${r.achievement.toFixed(2)}%</span>` : '—'}</td></tr>`).join('')}
              </tbody>
            </table>
          </div>
        </details>
      </div>

      <!-- 4. SUBMITTED VISIT REPORTS -->
      <div class="card mb-16">
        <div class="between mb-12">
          <div><h2>4 · Submitted Visit Reports — ${D.esc(emp.name)} (${empVisits.length})</h2><small>All historical &amp; live meetings for ${D.esc(emp.name)}</small></div>
          <input type="text" placeholder="Search company or contact..." style="width:240px" value="${D.esc(ctx.dashVisitQ || '')}" oninput="IKAN_APP.setFilter('dashVisitQ', this.value, true)">
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Company</th><th>Contact</th><th>Meeting Type</th><th>Channel</th><th>GPS</th><th>Action</th></tr></thead>
            <tbody>
              ${empVisits.slice(0, 25).map(v => `
                <tr>
                  <td style="white-space:nowrap">${D.fmtDate(v.date)}</td>
                  <td><strong>${D.esc(v.companyName)}</strong><small style="display:block">${D.esc(v.companyType || '')}</small></td>
                  <td>${D.esc(v.personName || '—')}</td>
                  <td>${D.esc(v.meetingType)}</td>
                  <td><span class="badge ${v.channel === 'Physical' ? 'badge-green' : 'badge-blue'}">${D.esc(v.channel)}</span></td>
                  <td>${v.googleMapsLink ? `<a target="_blank" rel="noreferrer" href="${D.esc(v.googleMapsLink)}">Pin ↗</a>` : '—'}</td>
                  <td><div class="row" style="gap:5px"><button type="button" class="btn-sm" onclick="IKAN_MGMT.viewVisitDetail('${D.esc(v.recordId)}')">View</button>${isAdmin ? `<button type="button" class="btn-sm btn-primary" onclick="IKAN_MGMT.openEditVisitModal('${D.esc(v.recordId)}')">Edit</button>` : ''}</div></td>
                </tr>
              `).join('') || `<tr><td colspan="7" class="muted">No visit reports found.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <!-- 5. LEAVE, TASKS & PRIVATE 1:1 CHAT (ALL ON THE SAME PAGE!) -->
      <div class="grid-3">
        <!-- Leave -->
        <div class="card stack" style="align-content:start">
          <div class="between">
            <h3>5 · Leave (${lvSum.available}d avail)</h3>
            ${isAdmin ? `<button type="button" class="btn-sm btn-green" onclick="IKAN_MGMT.openEditLeaveModal('')">+ Add</button>` : ''}
          </div>
          ${empLeaves.slice(0, 5).map(r => `
            <div class="draft-card">
              <div class="between"><strong>${D.esc(r.type)} (${r.days}d)</strong><span class="badge ${r.status === 'Approved' ? 'badge-green' : (r.status === 'Rejected' ? 'badge-red' : 'badge-amber')}">${D.esc(r.status)}</span></div>
              <small style="display:block">${D.fmtDate(r.startDate)} – ${D.fmtDate(r.endDate)} · ${D.esc(r.reason)}</small>
              ${canApprove && r.status === 'Pending' ? `<div class="row mt-12" style="margin-top:6px;gap:5px"><button type="button" class="btn-sm btn-green" onclick="IKAN_SALES.decideLeave('${r.id}','Approved')">Approve</button><button type="button" class="btn-sm btn-red" onclick="IKAN_SALES.decideLeave('${r.id}','Rejected')">Reject</button></div>` : ''}
            </div>
          `).join('') || `<small class="muted">No leave requests.</small>`}
        </div>

        <!-- Tasks -->
        <div class="card stack" style="align-content:start">
          <h3>6 · Tasks (${empTasks.length})</h3>
          ${canAssign ? `
            <form class="row" style="gap:6px" onsubmit="IKAN_MGMT.createTask(event)">
              <input type="hidden" name="salespersonId" value="${D.esc(emp.id)}">
              <input type="hidden" name="priority" value="High">
              <input type="hidden" name="dueDate" value="${D.todayIso()}">
              <input name="title" required placeholder="Quick assign task..." style="flex:1;padding:6px 9px;font-size:12.5px">
              <button type="submit" class="btn-sm btn-primary">+</button>
            </form>
          ` : ''}
          ${empTasks.slice(0, 5).map(t => `
            <div class="draft-card">
              <div class="between"><strong>${D.esc(t.title)}</strong><span class="badge ${t.status === 'Completed' ? 'badge-green' : 'badge-amber'}">${D.esc(t.status)}</span></div>
              <div class="between" style="margin-top:5px">
                <small>Due ${D.fmtDate(t.dueDate)}</small>
                <div class="row" style="gap:4px">
                  ${canAssign && t.status !== 'Completed' ? `<button type="button" class="btn-sm btn-green" onclick="IKAN_MGMT.updateTaskStatus('${t.id}','Completed')">Done</button>` : ''}
                  ${isAdmin ? `<button type="button" class="btn-sm" onclick="IKAN_MGMT.openEditTaskModal('${t.id}')">Edit</button>` : ''}
                </div>
              </div>
            </div>
          `).join('') || `<small class="muted">No tasks assigned.</small>`}
        </div>

        <!-- Private 1:1 Chat -->
        <div class="card stack" style="align-content:space-between">
          <div class="between">
            <h3>7 · Private 1:1 Chat</h3>
            ${isAdmin && empMsgs.length ? `<button type="button" class="btn-sm btn-red" onclick="IKAN_MGMT.clearChatThread('${D.esc(emp.id)}')">Clear</button>` : ''}
          </div>
          <div class="chat-msgs" style="max-height:210px">
            ${empMsgs.slice(-8).map(m => `
              <div class="chat-bubble ${m.senderRole !== 'salesperson' ? 'me' : 'them'}" style="max-width:92%;padding:8px 11px;font-size:12.5px">
                <div>${D.esc(m.text)}</div>
                <span class="chat-time">${D.esc(m.at)}</span>
              </div>
            `).join('') || `<small class="muted">No messages yet.</small>`}
          </div>
          ${!isOwnerReadOnly ? `
            <form class="row" style="gap:6px" onsubmit="IKAN_MGMT.sendChatMessage(event,'${D.esc(emp.id)}')">
              <input name="text" required placeholder="Message ${D.esc(emp.name)}..." style="flex:1;padding:6px 9px;font-size:12.5px">
              <button type="submit" class="btn-sm btn-red">Send</button>
            </form>
          ` : ''}
        </div>
      </div>
    `;
  }

  // =========================================================
  // SECTION 39 — INDIVIDUAL EMPLOYEE MANAGEMENT PROFILE & UNIFIED TIMELINE
  // =========================================================
  function renderEmployeeProfiles(ctx) {
    const st = D.getState();
    const emps = ctx.showArchivedEmps ? D.getAllEmployees() : D.getActiveEmployees();
    const focusId = ctx.selectedPerson && emps.some(e => e.id === ctx.selectedPerson) ? ctx.selectedPerson : emps[0].id;
    const emp = emps.find(e => e.id === focusId) || emps[0];
    const status = D.getEmployeeStatus(emp.id);
    const rangeMode = ctx.profileRange || 'Daily';
    const refDate = ctx.profileDate || D.todayIso();
    const customFrom = ctx.profileFrom || refDate;
    const customTo = ctx.profileTo || refDate;

    const inRange = iso => {
      if (!iso) return false;
      const d = iso.slice(0, 10);
      if (rangeMode === 'Daily') return d === refDate;
      if (rangeMode === 'Weekly') {
        const end = Date.parse(refDate + 'T00:00:00Z'), start = end - 6 * 86400000, cur = Date.parse(d + 'T00:00:00Z');
        return cur >= start && cur <= end;
      }
      if (rangeMode === 'Monthly') return d.slice(0, 7) === refDate.slice(0, 7);
      if (rangeMode === 'Quarterly') {
        const yr = refDate.slice(0, 4), q = Math.floor((Number(refDate.slice(5, 7)) - 1) / 3);
        const m = Number(d.slice(5, 7)) - 1;
        return d.startsWith(yr) && Math.floor(m / 3) === q;
      }
      if (rangeMode === 'Yearly') return d.slice(0, 4) === refDate.slice(0, 4);
      return d >= customFrom && d <= customTo;
    };

    const empAtt = st.attendance.filter(a => a.salespersonId === emp.id && inRange(a.date)).sort((a, b) => b.date.localeCompare(a.date));
    const empVisits = st.visits.filter(v => v.salespersonId === emp.id && inRange(v.date));
    const allEmpVisits = st.visits.filter(v => v.salespersonId === emp.id);
    const sales = D.getSalesMetrics(emp.id, ctx.selectedYear || '2026', 'Full year');
    const lv = D.getLeaveSummary(emp.id, ctx.leaveYear || D.todayIso().slice(0, 4));
    const empTasks = st.tasks.filter(t => t.salespersonId === emp.id);
    const dayAtt = st.attendance.find(a => a.salespersonId === emp.id && a.date === refDate) || empAtt[0] || null;
    const daySum = D.computeAttendanceSummary(dayAtt);
    const canApprove = ctx.user.role === 'admin' || Boolean(ctx.user.canApproveAttendance);

    return `
      <!-- Employee Selector Bar -->
      <div class="card mb-16">
        <div class="between">
          <div class="row">
            ${emps.map(e => `
              <button type="button" class="${e.id === emp.id ? 'btn-primary' : ''}" onclick="IKAN_APP.setFilter('selectedPerson','${e.id}')">
                ${S.avatarHtml(e.id, 'avatar-sm')}
                <span>${D.esc(e.name)}${e.archived ? ' (Archived)' : ''}</span>
              </button>
            `).join('')}
          </div>
          <label class="row" style="font-size:13px;cursor:pointer">
            <input type="checkbox" ${ctx.showArchivedEmps ? 'checked' : ''} style="width:auto" onchange="IKAN_APP.setFilter('showArchivedEmps', this.checked)">
            Show Archived Employee (Essam)
          </label>
        </div>
      </div>

      <!-- Profile Header & Period Filter -->
      <div class="card card-dark between mb-16">
        <div class="row">
          ${S.avatarHtml(emp.id, 'avatar-lg')}
          <div>
            <div class="row" style="gap:8px">
              <h2 style="font-size:22px">${D.esc(emp.name)}</h2>
              <span class="badge ${emp.archived ? 'badge-slate' : status.badge}">${emp.archived ? 'Inactive / Archived' : D.esc(status.label)}</span>
            </div>
            <small>${D.esc(emp.department)} · ${D.esc(emp.email)} · Joined ${D.fmtDate(emp.joiningDate)}</small>
          </div>
        </div>
        <div class="row">
          ${ctx.user.role === 'admin' ? `<button type="button" class="btn-sm btn-green" onclick="IKAN_MGMT.openEditEmployeeModal('${D.esc(emp.id)}')">Edit Profile &amp; Photo</button>` : ''}
          <select aria-label="Period filter" onchange="IKAN_APP.setFilter('profileRange', this.value)">
            ${['Daily', 'Weekly', 'Monthly', 'Quarterly', 'Yearly', 'Custom'].map(m => `<option ${rangeMode === m ? 'selected' : ''}>${m}</option>`).join('')}
          </select>
          ${rangeMode === 'Custom' ? `
            <input type="date" value="${D.esc(customFrom)}" onchange="IKAN_APP.setFilter('profileFrom', this.value)">
            <input type="date" value="${D.esc(customTo)}" onchange="IKAN_APP.setFilter('profileTo', this.value)">
          ` : `<input type="date" value="${D.esc(refDate)}" onchange="IKAN_APP.setFilter('profileDate', this.value)">`}
        </div>
      </div>

      <!-- Individual Metrics Strip -->
      <div class="grid-4 mb-16">
        <div class="kpi-card"><span class="kpi-label">Credited Attendance</span><span class="kpi-val">${D.fmtDuration(daySum.credited)}</span><span class="kpi-sub">Office ${D.fmtDuration(daySum.office)} · Outside ${D.fmtDuration(daySum.outside)}</span></div>
        <div class="kpi-card"><span class="kpi-label">Visits (${rangeMode})</span><span class="kpi-val">${empVisits.length}</span><span class="kpi-sub">${allEmpVisits.length} lifetime visits recorded</span></div>
        <div class="kpi-card"><span class="kpi-label">Sales (${ctx.selectedYear || '2026'})</span><span class="kpi-val" style="color:var(--blue-500)">${sales.achievement !== null ? sales.achievement.toFixed(1) + '%' : 'Not Entered'}</span><span class="kpi-sub">${sales.totalActual !== null ? D.fmtAed(sales.totalActual) : 'Awaiting accounts upload'}</span></div>
        <div class="kpi-card"><span class="kpi-label">Annual Leave / Tasks</span><span class="kpi-val">${lv.available}d</span><span class="kpi-sub">${empTasks.filter(t => !['Completed', 'Cancelled'].includes(t.status)).length} open task(s)</span></div>
      </div>

      <!-- Unified Activity Timeline + Personal Absence Verification (Sections 20 & 23) -->
      <div class="grid-asymmetric mb-16">
        <div class="card">
          <div class="between mb-12">
            <div><h2>Unified Activity Timeline (${dayAtt ? D.fmtDate(dayAtt.date) : D.fmtDate(refDate)})</h2><small>Chronological manual actions, automatic geofence events &amp; visit reports</small></div>
            <div class="row" style="gap:6px">
              ${ctx.user.role === 'admin' ? `<button type="button" class="btn-sm btn-primary" onclick="IKAN_MGMT.openEditAttendanceModal('${dayAtt ? D.esc(dayAtt.id) : ''}')">${dayAtt ? 'Edit Attendance' : '+ Add Attendance'}</button>` : ''}
              ${dayAtt && canApprove ? `<button type="button" class="btn-sm" onclick="IKAN_MGMT.openPersonalAbsenceModal('${dayAtt.id}')">+ Personal Absence</button>` : ''}
            </div>
          </div>
          ${dayAtt && (dayAtt.events || []).length ? `
            <div class="timeline">
              ${dayAtt.events.map(ev => `
                <div class="timeline-row">
                  <span class="timeline-time">${D.esc(ev.time)}</span>
                  <span class="dot ${ev.mode === 'AUTO' ? 'dot-green' : (ev.mode === 'CORRECTION' ? 'dot-amber' : 'dot-blue')}"></span>
                  <div>
                    <strong>${D.esc(ev.label)}</strong>
                    ${ev.durationMins ? ` <span class="badge badge-slate">${ev.durationMins}m</span>` : ''}
                    ${ev.lat && ev.lng ? ` <a target="_blank" rel="noreferrer" href="https://www.google.com/maps?q=${ev.lat},${ev.lng}" style="font-size:11.5px">Map ↗</a>` : ''}
                  </div>
                  <span class="badge ${ev.mode === 'AUTO' ? 'badge-green' : (ev.mode === 'CORRECTION' ? 'badge-amber' : 'badge-blue')}">${D.esc(ev.mode)}</span>
                </div>
              `).join('')}
            </div>
          ` : `<p class="muted" style="padding:14px 0">No attendance events recorded for ${D.esc(emp.name)} on ${D.fmtDate(refDate)}.</p>`}

          ${dayAtt && (dayAtt.personalDeductions || []).length ? `
            <div style="border-top:1px solid var(--border);margin-top:14px;padding-top:12px">
              <h3 class="mb-12">Personal Absence Adjustments (Section 20)</h3>
              ${dayAtt.personalDeductions.map(p => `
                <div class="draft-card mb-12 between">
                  <div>
                    <strong>${p.durationMins} min · ${D.esc(p.reason)}</strong>
                    <small style="display:block">Explanation: ${D.esc(p.explanation || '—')} · ${p.approvedBy ? 'Approved by ' + D.esc(p.approvedBy) : 'Awaiting approval'}</small>
                  </div>
                  <div class="row" style="gap:6px">
                    <span class="badge ${p.status === 'Approved' ? 'badge-green' : (p.status === 'Rejected' ? 'badge-red' : 'badge-amber')}">${D.esc(p.status)}</span>
                    ${canApprove && p.status === 'Pending' ? `<button type="button" class="btn-sm btn-green" onclick="IKAN_MGMT.decidePersonalAbsence('${dayAtt.id}','${p.id}','Approved')">Approve</button><button type="button" class="btn-sm btn-red" onclick="IKAN_MGMT.decidePersonalAbsence('${dayAtt.id}','${p.id}','Rejected')">Reject</button>` : ''}
                  </div>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>

        <div class="card stack" style="align-content:start">
          <h2>Field Trips &amp; Attendance Summary</h2>
          ${dayAtt && (dayAtt.fieldTrips || []).length ? dayAtt.fieldTrips.map(tr => `
            <div class="draft-card">
              <div class="between"><strong>FIELD TRIP ${String(tr.tripNumber).padStart(2, '0')}</strong><span class="badge ${tr.returnTime ? 'badge-green' : 'badge-blue'}">${tr.returnTime ? 'Closed' : 'Active'}</span></div>
              <small>Departure: ${D.esc(tr.departTime)} · Return: ${D.esc(tr.returnTime || 'In field')} · Est. ${((tr.distanceM || 0) / 1000).toFixed(2)} km</small>
            </div>
          `).join('') : `<p class="muted">No field trips logged on ${D.fmtDate(refDate)}.</p>`}
          <div style="border-top:1px solid var(--border);padding-top:12px">
            <div class="between" style="padding:5px 0"><span>Gross Attendance</span><strong>${D.fmtDuration(daySum.gross)}</strong></div>
            <div class="between" style="padding:5px 0"><span>Approved Personal Deductions</span><strong>${D.fmtDuration(daySum.personalDeduction)}</strong></div>
            <div class="between" style="padding:5px 0"><span>Credited Attendance</span><strong style="color:var(--green-700)">${D.fmtDuration(daySum.credited)}</strong></div>
            <div class="between" style="padding:5px 0"><span>Additional Duration</span><strong>${D.fmtDuration(daySum.additional)}</strong></div>
            <div class="between" style="padding:5px 0"><span>Attendance Shortfall</span><strong>${D.fmtDuration(daySum.shortfall)}</strong></div>
          </div>
        </div>
      </div>

      <!-- Historical Visits in Period -->
      <div class="card">
        <h2 class="mb-12">Submitted Visits for ${D.esc(emp.name)} (${rangeMode}: ${empVisits.length})</h2>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Company</th><th>Type</th><th>Contact</th><th>Meeting Type</th><th>Channel</th><th>Action</th></tr></thead>
            <tbody>
              ${empVisits.slice(0, 40).map(v => `
                <tr>
                  <td style="white-space:nowrap">${D.fmtDate(v.date)}</td>
                  <td><strong>${D.esc(v.companyName)}</strong></td>
                  <td>${D.esc(v.companyType || '—')}</td>
                  <td>${D.esc(v.personName || '—')}</td>
                  <td>${D.esc(v.meetingType)}</td>
                  <td><span class="badge badge-blue">${D.esc(v.channel)}</span></td>
                  <td><button type="button" class="btn-sm" onclick="IKAN_MGMT.viewVisitDetail('${D.esc(v.recordId)}')">Open</button></td>
                </tr>
              `).join('') || `<tr><td colspan="7" class="muted">No visits recorded in this selected period. Try switching to Yearly or viewing all visits.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // =========================================================
  // SECTION 38 — FULL-DAY SAVED TRAVEL ROUTE MAP & LIVE TRACKING
  // =========================================================
  function getDayRouteData(empId, dateIso) {
    const st = D.getState();
    const att = st.attendance.find(a => a.salespersonId === empId && a.date === dateIso) || null;
    const savedPts = (att && Array.isArray(att.routePoints) ? att.routePoints : []).map((p, idx) => ({
      time: p.t || '', lat: Number(p.lat), lng: Number(p.lng), acc: p.acc || 0, insideOffice: Boolean(p.insideOffice),
      label: p.label || (p.insideOffice ? 'IKAN Office' : 'Route point'), placeName: p.placeName || '', kind: 'route', routeIdx: idx
    }));
    const dayLogs = (st.gpsLogs || []).filter(g => g.salespersonId === empId && g.date === dateIso && g.lat && g.lng)
      .slice().reverse().map(g => ({
        id: g.id, time: g.time || '', lat: Number(g.lat), lng: Number(g.lng), acc: g.accuracyM || 0,
        insideOffice: Boolean(g.insideOffice), label: g.label || 'GPS Checkpoint', placeName: g.placeName || '', kind: 'log'
      }));
    const dayVisits = st.visits.filter(v => v.salespersonId === empId && v.date === dateIso && v.latitude && v.longitude)
      .map(v => ({
        time: (v.arrivalTime || (v.timestamp ? v.timestamp.slice(11, 16) : '')), lat: Number(v.latitude), lng: Number(v.longitude),
        acc: 0, insideOffice: false, label: `Visit: ${v.companyName}`, placeName: v.placeName || '', kind: 'visit', recordId: v.recordId
      }));

    const baseTrail = savedPts.length ? savedPts : dayLogs;
    // Only include visit stops on dates that actually have a live Start Work / GPS session (keep map 100% pure for historical visit-only dates)
    const activeDayVisits = (att || baseTrail.length) ? dayVisits : [];
    // If a meeting is linked to a route stop at the same time & spot, keep the Visit pin (no duplicate stacked pins)
    const baseTrailFiltered = baseTrail.filter(p => !activeDayVisits.some(v =>
      String(v.time || '').slice(0, 5) === String(p.time || '').slice(0, 5) &&
      D.distanceMetres(v.lat, v.lng, p.lat, p.lng) < 40
    ));
    const combinedRaw = [...baseTrailFiltered, ...activeDayVisits].filter(p => !isNaN(p.lat) && !isNaN(p.lng));
    combinedRaw.sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));

    // Filter out single low-accuracy teleport spikes (e.g. desktop Wi-Fi ±100m ping mixed with phone ±5m GPS)
    const combined = combinedRaw.filter((pt, i, arr) => {
      if (pt.kind === 'visit' || !pt.acc || pt.acc < 75 || arr.length < 3) return true;
      const prev = arr[i - 1], next = arr[i + 1];
      if (!prev || !next) return true;
      const dPrev = D.distanceMetres(prev.lat, prev.lng, pt.lat, pt.lng);
      const dNext = D.distanceMetres(pt.lat, pt.lng, next.lat, next.lng);
      const dBridge = D.distanceMetres(prev.lat, prev.lng, next.lat, next.lng);
      if (dPrev > 1500 && dNext > 1500 && dBridge < Math.min(dPrev, dNext) * 0.6) return false;
      return true;
    });

    // Compute total travelled distance directly along cleaned chronological points
    let calcDistM = 0;
    if (combined.length >= 2) {
      for (let i = 1; i < combined.length; i++) {
        const d = D.distanceMetres(combined[i - 1].lat, combined[i - 1].lng, combined[i].lat, combined[i].lng);
        if (d < 80000) calcDistM += d;
      }
    } else if (att) {
      calcDistM = Number(att.travelDistanceM || 0);
    }
    return { att, trail: combined, visits: activeDayVisits, logs: dayLogs, distanceKm: Number((calcDistM / 1000).toFixed(2)) };
  }

  // Group consecutive GPS breadcrumbs on the same road/area into clean Chronological Day Travel Log rows
  function summarizeTravelLog(trail) {
    const out = [];
    (trail || []).forEach(pt => {
      const resolvedName = (pt.placeName || getCachedPlaceName(pt.lat, pt.lng) || '').trim();
      const groupKey = pt.kind === 'visit'
        ? ''
        : (pt.insideOffice ? '__OFFICE__' : (resolvedName ? resolvedName.toLowerCase() : ''));
      const prev = out[out.length - 1];
      const canMerge = prev && pt.kind !== 'visit' && prev.kind !== 'visit' && (
        (groupKey && groupKey === prev._key) ||
        (!groupKey && !prev._key && D.distanceMetres(prev.lat, prev.lng, pt.lat, pt.lng) <= 220)
      );
      if (canMerge) {
        prev.endTime = pt.time || prev.endTime;
        prev.count = (prev.count || 1) + 1;
        prev.endLat = pt.lat;
        prev.endLng = pt.lng;
        if (!prev.placeName && resolvedName) prev.placeName = resolvedName;
      } else {
        out.push({ ...pt, placeName: resolvedName || pt.placeName || '', startTime: pt.time || '', endTime: pt.time || '', count: 1, _key: groupKey });
      }
    });
    return out;
  }

  // Interactive Recorded-Dates Travel Calendar (Green = Saved Route Day, Red = Selected Date)
  const TRAVEL_CAL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function getRecordedDatesMap(empId) {
    const st = D.getState();
    const map = new Map();
    const add = (dt, n) => { if (dt && /^\d{4}-\d{2}-\d{2}$/.test(dt)) map.set(dt, (map.get(dt) || 0) + (n || 1)); };
    st.attendance.filter(a => a.salespersonId === empId).forEach(a => add(a.date, (a.routePoints && a.routePoints.length) || 1));
    (st.gpsLogs || []).filter(g => g.salespersonId === empId && g.lat && g.lng).forEach(g => add(g.date, 1));
    return map;
  }
  function shiftTravelCalMonth(calKey, ym, delta) {
    const [y, m] = String(ym || D.todayIso().slice(0, 7)).split('-').map(Number);
    const d = new Date(Date.UTC(y, (m - 1) + delta, 1));
    const nextYm = d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
    global.IKAN_APP.setFilter(calKey, nextYm);
  }
  function selectTravelCalDate(filterKey, calKey, isoDate) {
    global.IKAN_APP.setFilter(calKey, isoDate.slice(0, 7));
    global.IKAN_APP.setFilter(filterKey, isoDate);
  }
  function renderTravelCalendar(empId, selDate, filterKey, calKey, ctx) {
    const recMap = getRecordedDatesMap(empId);
    const today = D.todayIso();
    const activeYm = (ctx && ctx[calKey]) || (selDate || today).slice(0, 7);
    const [yr, mo] = activeYm.split('-').map(Number);
    const firstDow = new Date(Date.UTC(yr, mo - 1, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(yr, mo, 0)).getUTCDate();

    // Available years (every year with recorded data + 2025..2030)
    const yrSet = new Set([2025, 2026, 2027, 2028, 2029, 2030, Number(today.slice(0, 4)), yr]);
    recMap.forEach((_, dt) => yrSet.add(Number(dt.slice(0, 4))));
    const years = [...yrSet].sort((a, b) => b - a);

    // Count recorded days per month in selected year so user immediately sees which months have routes
    const monthCounts = Array(12).fill(0);
    recMap.forEach((_, dt) => {
      if (Number(dt.slice(0, 4)) === yr) monthCounts[Number(dt.slice(5, 7)) - 1]++;
    });

    const cells = [];
    for (let i = 0; i < firstDow; i++) cells.push('<div></div>');
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${yr}-${String(mo).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const cnt = recMap.get(iso) || 0;
      const cls = ['tcal-day', cnt ? 'has-rec' : '', iso === selDate ? 'is-sel' : '', iso === today ? 'is-today' : ''].filter(Boolean).join(' ');
      const tip = cnt ? `${D.fmtDate(iso)}: ${cnt} recorded stop(s) — click to replay` : `${D.fmtDate(iso)}: No route recorded`;
      cells.push(`<button type="button" class="${cls}" title="${D.esc(tip)}" onclick="IKAN_MGMT.selectTravelCalDate('${filterKey}','${calKey}','${iso}')">${day}</button>`);
    }

    const totalRecInMonth = monthCounts[mo - 1];
    return `
      <div class="tcal-box">
        <div class="tcal-head">
          <div class="row" style="gap:4px">
            <button type="button" class="btn-sm" style="padding:3px 8px" title="Previous month" onclick="IKAN_MGMT.shiftTravelCalMonth('${calKey}','${activeYm}',-1)">◀</button>
            <select aria-label="Calendar month" onchange="IKAN_APP.setFilter('${calKey}','${yr}-'+String(this.value).padStart(2,'0'))">
              ${TRAVEL_CAL_MONTHS.map((mn, i) => `<option value="${i + 1}" ${i + 1 === mo ? 'selected' : ''}>${mn}${monthCounts[i] ? ` (${monthCounts[i]}✓)` : ''}</option>`).join('')}
            </select>
            <select aria-label="Calendar year" onchange="IKAN_APP.setFilter('${calKey}',this.value+'-${String(mo).padStart(2,'0')}')">
              ${years.map(y => `<option value="${y}" ${y === yr ? 'selected' : ''}>${y}</option>`).join('')}
            </select>
            <button type="button" class="btn-sm" style="padding:3px 8px" title="Next month" onclick="IKAN_MGMT.shiftTravelCalMonth('${calKey}','${activeYm}',1)">▶</button>
          </div>
          <button type="button" class="btn-sm" style="padding:3px 8px" onclick="IKAN_MGMT.selectTravelCalDate('${filterKey}','${calKey}','${today}')">Today</button>
        </div>
        <div class="tcal-grid">
          ${['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => `<div class="tcal-dow">${d}</div>`).join('')}
          ${cells.join('')}
        </div>
        <div class="tcal-legend">
          <span><i class="tcal-swatch" style="background:#dcfce7;border:1.5px solid #16a34a"></i>Recorded (${totalRecInMonth} in ${TRAVEL_CAL_MONTHS[mo - 1].slice(0, 3)})</span>
          <span><i class="tcal-swatch" style="background:var(--red-600)"></i>Selected</span>
          <span><i class="tcal-swatch" style="background:#f8fafc;border:1px solid #cbd5e1"></i>No Route</span>
        </div>
      </div>
    `;
  }

  function renderLiveTracking(ctx) {
    const st = D.getState();
    const emps = D.getActiveEmployees();
    const selEmp = ctx.liveEmpFilter && emps.some(e => e.id === ctx.liveEmpFilter) ? ctx.liveEmpFilter : emps[0].id;
    const emp = emps.find(e => e.id === selEmp) || emps[0];
    const selDate = ctx.liveDate || D.todayIso();
    const route = getDayRouteData(emp.id, selDate);
    const status = D.getEmployeeStatus(emp.id);

    const mapPins = route.trail.map((pt, idx) => ({
      lat: pt.lat,
      lng: pt.lng,
      label: `${pt.time ? pt.time + ' · ' : ''}${pt.label}`,
      color: pt.kind === 'visit' ? '#2563eb' : (idx === route.trail.length - 1 ? '#ca1933' : '#0f766e')
    }));

    return `
      <!-- Top Employee Selector Bar -->
      <div class="card mb-16">
        <div class="between mb-12">
          <div>
            <h2>Full-Day Travel Map &amp; Recorded Calendar</h2>
            <small>Select an employee, choose any Month &amp; Year in the calendar, and click any <strong style="color:#15803d">green recorded date</strong> to replay their full Dubai route</small>
          </div>
          <div class="row">
            ${ctx.user.role === 'admin' ? `<button type="button" class="btn-sm btn-green" onclick="IKAN_APP.setFilter('adminTab','geofence');IKAN_APP.nav('settings')">Edit Geofence</button>` : ''}
            <button type="button" class="btn-sm" onclick="IKAN_MGMT.exportDayRouteCsv('${D.esc(emp.id)}','${D.esc(selDate)}')">Export Day Route CSV</button>
          </div>
        </div>

        <div class="between" style="gap:12px">
          <div class="row">
            ${emps.map(e => `
              <button type="button" class="${e.id === emp.id ? 'btn-primary' : ''}" onclick="IKAN_APP.setFilter('liveEmpFilter','${e.id}')">
                ${S.avatarHtml(e.id, 'avatar-sm')}<span>${D.esc(e.name)}</span>
              </button>
            `).join('')}
          </div>
          <div class="row">
            <label style="font-size:12.5px;font-weight:700;color:var(--muted)">Selected Date:</label>
            <input type="date" value="${D.esc(selDate)}" onchange="IKAN_MGMT.selectTravelCalDate('liveDate','liveCalYm',this.value)">
          </div>
        </div>
      </div>

      <!-- Full-Day Travel KPI Strip -->
      <div class="grid-4 mb-16">
        <div class="kpi-card"><span class="kpi-label">Current Status (${D.esc(emp.name)})</span><span class="kpi-val" style="font-size:19px">${D.esc(status.label)}</span><span class="kpi-sub">${D.esc(status.detail)}</span></div>
        <div class="kpi-card"><span class="kpi-label">Day Distance Travelled</span><span id="live-day-km" class="kpi-val" style="color:var(--blue-500)">${route.distanceKm} km</span><span class="kpi-sub">Date: ${D.fmtDate(selDate)}</span></div>
        <div class="kpi-card"><span class="kpi-label">Saved Route Points</span><span class="kpi-val">${route.trail.length}</span><span class="kpi-sub">${route.visits.length} geolocated customer visit(s)</span></div>
        <div class="kpi-card"><span class="kpi-label">Field Trips</span><span class="kpi-val">${route.att ? (route.att.fieldTrips || []).length : 0}</span><span class="kpi-sub">${route.att ? `Shift ${route.att.startTime} – ${route.att.endTime || 'Active'}` : 'No shift recorded'}</span></div>
      </div>

      <!-- Interactive OpenStreetMap Full-Day Route Polyline + Travel Calendar + Chronological Travel Log -->
      <div class="grid-asymmetric mb-16">
        <div class="card">
          <div class="between mb-12">
            <div><h3>${D.esc(emp.name)}’s Travel Path — ${D.fmtDate(selDate)}</h3><small>Green circle: IKAN ${Number(st.settings.geofenceRadiusM || 50)}m Office · Blue line: Real road route · Numbered pins: Stops · ▶ Play Route below</small></div>
            <a class="btn-sm" target="_blank" rel="noreferrer" href="${D.esc(st.settings.officeMapsUrl)}">Google Maps ↗</a>
          </div>
          ${renderStreetMapSlot('live-track-map', mapPins, 460, true)}
        </div>

        <div class="stack" style="gap:12px">
          ${renderTravelCalendar(emp.id, selDate, 'liveDate', 'liveCalYm', ctx)}
          <div class="card stack" style="align-content:start;max-height:270px;overflow-y:auto">
            ${(() => {
              const logRows = summarizeTravelLog(route.trail);
              return `
                <div class="between">
                  <h3>Chronological Day Travel Log (${logRows.length}${route.trail.length > logRows.length ? ` · ${route.trail.length} GPS pts` : ''})</h3>
                  <div class="row" style="gap:6px">
                    ${ctx.user.role === 'admin' ? `<button type="button" class="btn-sm btn-green" onclick="IKAN_MGMT.openEditRoutePointModal('${D.esc(emp.id)}','${D.esc(selDate)}','new','')">+ Add Location</button>` : `<small>${D.fmtDate(selDate)}</small>`}
                  </div>
                </div>
                ${logRows.length ? `
                  <div class="timeline">
                    ${logRows.map((pt, i) => {
                      const tLbl = pt.endTime && pt.endTime !== pt.startTime ? `${pt.startTime}–${pt.endTime}` : (pt.startTime || '#' + (i + 1));
                      const titleTxt = pt.kind === 'visit' ? pt.label : (pt.placeName || pt.label);
                      return `
                        <div class="timeline-row">
                          <span class="timeline-time" style="white-space:nowrap">${D.esc(tLbl)}</span>
                          <span class="dot ${pt.kind === 'visit' ? 'dot-blue' : (pt.insideOffice ? 'dot-green' : 'dot-amber')}"></span>
                          <div>
                            <strong>${D.esc(titleTxt)}</strong>${pt.count > 1 ? ` <span class="badge badge-slate" style="font-size:10.5px">${pt.count} pts</span>` : ''}
                            <small class="place-name" data-lat="${pt.lat}" data-lng="${pt.lng}" style="display:block;color:var(--navy-800);font-weight:600">📍 ${D.esc(pt.placeName || getCachedPlaceName(pt.lat, pt.lng) || 'Loading place name…')}</small>
                            <small style="display:block;font-size:11px">${pt.lat.toFixed(5)}, ${pt.lng.toFixed(5)}${pt.acc ? ' · ±' + pt.acc + 'm' : ''}</small>
                          </div>
                          <div class="row" style="gap:4px">
                            <a class="btn-sm" target="_blank" rel="noreferrer" href="https://www.google.com/maps?q=${pt.lat},${pt.lng}">Map ↗</a>
                            ${ctx.user.role === 'admin' ? (
                              pt.kind === 'visit'
                                ? `<button type="button" class="btn-sm btn-primary" onclick="IKAN_MGMT.openEditVisitModal('${D.esc(pt.recordId)}')">Edit</button>`
                                : `<button type="button" class="btn-sm btn-primary" onclick="IKAN_MGMT.openEditRoutePointModal('${D.esc(emp.id)}','${D.esc(selDate)}','${pt.kind}','${pt.kind === 'route' ? pt.routeIdx : D.esc(pt.id)}')">Edit</button>`
                            ) : ''}
                          </div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                ` : `<p class="muted" style="padding:14px 0">No GPS route saved for ${D.esc(emp.name)} on ${D.fmtDate(selDate)}. Click any <strong style="color:#15803d">green date</strong> in the calendar above${ctx.user.role === 'admin' ? ' or click <strong>+ Add Location</strong>' : ''}.</p>`}
              `;
            })()}
          </div>
        </div>
      </div>

      <!-- Field Trips & Recorded Travel Days for Selected Employee ONLY -->
      ${renderFieldTrips(ctx, emp.id)}
    `;
  }

  // =========================================================
  // SECTION 24 & 18 — ATTENDANCE ANALYTICS & FIELD TRIPS
  // =========================================================
  function renderAttendanceAnalytics(ctx) {
    const st = D.getState();
    const emps = D.getActiveEmployees();
    const period = ctx.attPeriod || 'Monthly';
    const refDate = ctx.attDate || D.todayIso();
    const selEmp = ctx.attEmp || 'all';

    const matchPeriod = iso => {
      if (!iso) return false;
      if (period === 'Daily') return iso === refDate;
      if (period === 'Monthly') return iso.slice(0, 7) === refDate.slice(0, 7);
      if (period === 'Yearly') return iso.slice(0, 4) === refDate.slice(0, 4);
      const end = Date.parse(refDate + 'T00:00:00Z'), start = end - 6 * 86400000, cur = Date.parse(iso + 'T00:00:00Z');
      return cur >= start && cur <= end;
    };

    const rows = st.attendance.filter(a => (selEmp === 'all' || a.salespersonId === selEmp) && matchPeriod(a.date)).sort((a, b) => b.date.localeCompare(a.date));
    let totCredited = 0, totOffice = 0, totOutside = 0, totLate = 0, totTrips = 0;
    rows.forEach(a => {
      const s = D.computeAttendanceSummary(a);
      totCredited += s.credited; totOffice += s.office; totOutside += s.outside; totTrips += s.fieldTrips;
      if (a.lateMinutes > 0) totLate++;
    });

    return `
      <div class="card mb-16">
        <div class="between">
          <div class="row">
            <select onchange="IKAN_APP.setFilter('attEmp', this.value)">
              <option value="all">All Active Employees</option>
              ${emps.map(e => `<option value="${e.id}" ${selEmp === e.id ? 'selected' : ''}>${D.esc(e.name)}</option>`).join('')}
            </select>
            <select onchange="IKAN_APP.setFilter('attPeriod', this.value)">
              ${['Daily', 'Weekly', 'Monthly', 'Yearly'].map(p => `<option ${period === p ? 'selected' : ''}>${p}</option>`).join('')}
            </select>
            <input type="date" value="${D.esc(refDate)}" onchange="IKAN_APP.setFilter('attDate', this.value)">
          </div>
          <div class="row">
            ${ctx.user.role === 'admin' ? `<button type="button" class="btn-sm btn-green" onclick="IKAN_MGMT.openEditAttendanceModal('')">+ Add / Correct Attendance</button>` : ''}
            <button type="button" class="btn-sm" onclick="IKAN_MGMT.exportAttendanceCsv()">Export CSV</button>
            <button type="button" class="btn-sm btn-primary" onclick="window.print()">Print / PDF</button>
          </div>
        </div>
      </div>

      <div class="grid-4 mb-16">
        <div class="kpi-card"><span class="kpi-label">Present Shifts</span><span class="kpi-val">${rows.length}</span><span class="kpi-sub">${totLate} late arrival(s) (&gt; 07:15)</span></div>
        <div class="kpi-card"><span class="kpi-label">Credited Hours</span><span class="kpi-val" style="color:var(--green-700)">${D.fmtDuration(totCredited)}</span><span class="kpi-sub">9h 30m standard/day</span></div>
        <div class="kpi-card"><span class="kpi-label">Office / Outside</span><span class="kpi-val" style="font-size:21px">${D.fmtDuration(totOffice)} / ${D.fmtDuration(totOutside)}</span><span class="kpi-sub">Flexible lunch included</span></div>
        <div class="kpi-card"><span class="kpi-label">Field Trips</span><span class="kpi-val">${totTrips}</span><span class="kpi-sub">Auto geofence detected</span></div>
      </div>

      <div class="card">
        <h2 class="mb-12">Attendance Sessions (${period})</h2>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Employee</th><th>Start</th><th>End</th><th>Late</th><th>Office</th><th>Outside</th><th>Trips</th><th>Credited</th><th>Additional / Shortfall</th>${ctx.user.role === 'admin' ? '<th>Admin</th>' : ''}</tr></thead>
            <tbody>
              ${rows.map(a => {
                const emp = D.getAllEmployees().find(e => e.id === a.salespersonId);
                const s = D.computeAttendanceSummary(a);
                return `
                  <tr>
                    <td>${D.fmtDate(a.date)}</td>
                    <td><div class="row" style="gap:7px">${S.avatarHtml(a.salespersonId, 'avatar-sm')}<strong>${D.esc(emp ? emp.name : a.salespersonId)}</strong></div></td>
                    <td>${D.esc(a.startTime)}</td>
                    <td>${D.esc(a.endTime || 'Active')}</td>
                    <td>${a.lateMinutes > 0 ? `<span class="badge badge-red">${D.fmtLate(a.lateMinutes)}</span>` : '<span class="badge badge-green">0</span>'}</td>
                    <td>${D.fmtDuration(s.office)}</td>
                    <td>${D.fmtDuration(s.outside)}</td>
                    <td>${s.fieldTrips}</td>
                    <td><strong>${D.fmtDuration(s.credited)}</strong></td>
                    <td>${s.additional > 0 ? `<span class="badge badge-green">+${D.fmtDuration(s.additional)}</span>` : (s.shortfall > 0 ? `<span class="badge badge-amber">-${D.fmtDuration(s.shortfall)}</span>` : '—')}</td>
                    ${ctx.user.role === 'admin' ? `<td><button type="button" class="btn-sm" onclick="IKAN_MGMT.openEditAttendanceModal('${D.esc(a.id)}')">Edit</button></td>` : ''}
                  </tr>
                `;
              }).join('') || `<tr><td colspan="${ctx.user.role === 'admin' ? 11 : 10}" class="muted">No attendance records in this period yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderFieldTrips(ctx, forcedEmpId) {
    const st = D.getState();
    const emps = D.getActiveEmployees();
    const isLocked = Boolean(forcedEmpId);
    const fEmp = forcedEmpId || ctx.tripEmpFilter || 'all';
    const selEmpObj = fEmp !== 'all' ? emps.find(e => e.id === fEmp) : null;
    const empSuffix = selEmpObj ? ` — ${selEmpObj.name}` : '';
    const trips = [];
    st.attendance.forEach(a => {
      if (fEmp !== 'all' && a.salespersonId !== fEmp) return;
      const emp = D.getAllEmployees().find(e => e.id === a.salespersonId);
      (a.fieldTrips || []).forEach((tr, tIdx) => {
        const linkedVisits = st.visits.filter(v => v.salespersonId === a.salespersonId && v.date === a.date && v.fieldTripNumber === tr.tripNumber);
        trips.push({ attId: a.id, tripIdx: tIdx, date: a.date, empId: a.salespersonId, empName: emp ? emp.name : a.salespersonId, ...tr, visitsCount: linkedVisits.length });
      });
    });

    // Group real recorded geolocated customer visits + GPS attendance days by (employee + date)
    const oLat = Number(st.settings.officeLat || 25.1080264), oLng = Number(st.settings.officeLng || 55.2265437);
    const fMonth = ctx.tripMonthFilter || 'all';
    const fFrom = ctx.tripFrom || '';
    const fTo = ctx.tripTo || '';
    const fSort = ctx.tripSort || 'newest';
    const dayMap = new Map();
    const monthSet = new Set();
    const ensureDay = (date, empId, empName) => {
      if (date && date.length >= 7) monthSet.add(date.slice(0, 7));
      if (fMonth !== 'all' && !(date || '').startsWith(fMonth)) return null;
      if (fFrom && date < fFrom) return null;
      if (fTo && date > fTo) return null;
      const k = date + '|' + empId;
      if (!dayMap.has(k)) dayMap.set(k, { date, empId, empName, visits: [], attPts: 0, attSummary: '' });
      return dayMap.get(k);
    };
    st.attendance.forEach(a => {
      if (fEmp !== 'all' && a.salespersonId !== fEmp) return;
      const pts = (a.routePoints || []).length + (a.lastLat ? 1 : 0);
      if (!pts) return;
      const emp = D.getAllEmployees().find(e => e.id === a.salespersonId);
      const row = ensureDay(a.date, a.salespersonId, emp ? emp.name : a.salespersonId);
      if (row) {
        row.attPts = Math.max(row.attPts, (a.routePoints || []).length || 1);
        row.attDistM = Number(a.travelDistanceM || 0);
        row.attSummary = `Shift ${a.startTime || '—'} – ${a.endTime || 'Active'}${a.lastLocationLabel ? ' · ' + a.lastLocationLabel : ''}`;
        row.visits = st.visits.filter(v => !v.archivedEmployee && v.salespersonId === a.salespersonId && v.date === a.date && v.latitude && v.longitude);
      }
    });
    const availMonths = [...monthSet].sort((a, b) => b.localeCompare(a));
    const fmtYm = ym => {
      const [y, m] = ym.split('-').map(Number);
      return (D.MONTHS[m - 1] || ym) + ' ' + y;
    };
    const histDays = [...dayMap.values()].map(d => {
      const routeData = getDayRouteData(d.empId, d.date);
      const km = routeData.distanceKm || Number(((d.attDistM || 0) / 1000).toFixed(1));
      return { ...d, estKm: Number(km).toFixed(1) };
    }).sort((a, b) => fSort === 'oldest' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date));
    const hasFilter = fMonth !== 'all' || Boolean(fFrom) || Boolean(fTo);
    const empFilterBtns = isLocked ? '' : `
      <div class="row" style="gap:6px">
        <button type="button" class="btn-sm ${fEmp === 'all' ? 'btn-primary' : ''}" onclick="IKAN_APP.setFilter('tripEmpFilter','all')">All Team</button>
        ${emps.map(e => `<button type="button" class="btn-sm ${fEmp === e.id ? 'btn-primary' : ''}" onclick="IKAN_APP.setFilter('tripEmpFilter','${e.id}')">${D.esc(e.name)}</button>`).join('')}
      </div>
    `;

    return `
      <div class="stack">
        ${trips.length ? `
          <div class="card">
            <div class="between mb-12">
              <div><h2>Live Automatic Geofence Field Trips${D.esc(empSuffix)} (${trips.length})</h2><small>Created automatically when ${selEmpObj ? D.esc(selEmpObj.name) : 'an employee'} leaves the ${Number(st.settings.geofenceRadiusM || 50)}m IKAN office boundary and closed on return</small></div>
              ${empFilterBtns}
            </div>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Date</th><th>Employee</th><th>Trip #</th><th>Office Departure</th><th>Office Return</th><th>Duration</th><th>Est. Distance</th><th>Meetings</th><th>Route</th>${ctx.user.role === 'admin' ? '<th>Admin</th>' : ''}</tr></thead>
                <tbody>
                  ${trips.map(tr => `
                    <tr>
                      <td>${D.fmtDate(tr.date)}</td>
                      <td><div class="row" style="gap:7px">${S.avatarHtml(tr.empId, 'avatar-sm')}<strong>${D.esc(tr.empName)}</strong></div></td>
                      <td><strong>FIELD TRIP ${String(tr.tripNumber).padStart(2, '0')}</strong></td>
                      <td>${D.esc(tr.departTime)}</td>
                      <td>${tr.returnTime ? D.esc(tr.returnTime) : '<span class="badge badge-blue">In Field</span>'}</td>
                      <td>${D.fmtDuration(tr.returnTime ? tr.durationMins : D.minsBetween(tr.departTime, D.nowTimeHm()))}</td>
                      <td>${((tr.distanceM || 0) / 1000).toFixed(2)} km</td>
                      <td><span class="badge badge-green">${tr.visitsCount}</span></td>
                      <td><button type="button" class="btn-sm btn-red" onclick="IKAN_APP.setFilter('liveEmpFilter','${tr.empId}');IKAN_MGMT.selectTravelCalDate('liveDate','liveCalYm','${tr.date}');IKAN_APP.nav('live')">▶ Replay</button></td>
                      ${ctx.user.role === 'admin' ? `<td><button type="button" class="btn-sm" onclick="IKAN_MGMT.openEditFieldTripModal('${D.esc(tr.attId)}',${tr.tripIdx})">Edit</button></td>` : ''}
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        ` : `
          <div class="card between" style="padding:13px 16px;background:#f8fbff">
            <div class="row" style="gap:8px">
              <span class="dot dot-green"></span>
              <span style="font-size:13px"><strong>50m Office Geofence Ready${selEmpObj ? ' (' + D.esc(selEmpObj.name) + ')' : ''}:</strong> ${selEmpObj ? D.esc(selEmpObj.name) + ' has no live geofence trip outside' : 'No employee is outside'} the ${Number(st.settings.geofenceRadiusM || 50)}m IKAN office right now — live trips open automatically once <strong>Start Work</strong> is tapped and they leave the office.</span>
            </div>
            ${empFilterBtns}
          </div>
        `}

        <div class="card">
          <div class="between mb-12" style="gap:10px">
            <div>
              <h2>Recorded Field Travel Days${D.esc(empSuffix)} (${histDays.length})</h2>
              <small>Showing ${selEmpObj ? '<strong>' + D.esc(selEmpObj.name) + ' only</strong> — click' : 'all team — click'} any row or button to replay on <strong>Live Map &amp; Routes</strong></small>
            </div>
            <div class="row" style="gap:6px">
              <button type="button" class="btn-sm ${fSort !== 'oldest' ? 'btn-primary' : ''}" onclick="IKAN_APP.setFilter('tripSort','newest')">Latest First ↓</button>
              <button type="button" class="btn-sm ${fSort === 'oldest' ? 'btn-primary' : ''}" onclick="IKAN_APP.setFilter('tripSort','oldest')">Oldest First ↑</button>
            </div>
          </div>

          <div class="row mb-12" style="gap:8px;padding:10px 12px;background:#f6f9fc;border:1px solid var(--border);border-radius:10px">
            <label style="font-size:12px;font-weight:700;color:var(--muted)">Month:</label>
            <select style="padding:6px 10px;font-size:12.5px" onchange="IKAN_APP.setFilter('tripMonthFilter', this.value)">
              <option value="all" ${fMonth === 'all' ? 'selected' : ''}>All Months</option>
              ${availMonths.map(ym => `<option value="${ym}" ${fMonth === ym ? 'selected' : ''}>${D.esc(fmtYm(ym))}</option>`).join('')}
            </select>
            <label style="font-size:12px;font-weight:700;color:var(--muted);margin-left:6px">From:</label>
            <input type="date" value="${D.esc(fFrom)}" style="padding:5px 9px;font-size:12.5px" onchange="IKAN_APP.setFilter('tripFrom', this.value)">
            <label style="font-size:12px;font-weight:700;color:var(--muted)">To:</label>
            <input type="date" value="${D.esc(fTo)}" style="padding:5px 9px;font-size:12.5px" onchange="IKAN_APP.setFilter('tripTo', this.value)">
            ${hasFilter ? `<button type="button" class="btn-sm" onclick="IKAN_APP.setFilter('tripMonthFilter','all');IKAN_APP.setFilter('tripFrom','');IKAN_APP.setFilter('tripTo','')">Clear Filters</button>` : ''}
          </div>

          <div class="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Employee</th><th>Customer Locations Visited / GPS</th><th>Visits</th><th>Est. Travel</th><th>Open In</th></tr></thead>
              <tbody>
                ${histDays.map(d => `
                  <tr style="cursor:pointer" onclick="IKAN_APP.setFilter('liveEmpFilter','${d.empId}');IKAN_MGMT.selectTravelCalDate('liveDate','liveCalYm','${d.date}');IKAN_APP.nav('live')">
                    <td style="white-space:nowrap"><strong>${D.fmtDate(d.date)}</strong></td>
                    <td><div class="row" style="gap:7px">${S.avatarHtml(d.empId, 'avatar-sm')}<strong>${D.esc(d.empName)}</strong></div></td>
                    <td>${d.visits.length ? d.visits.slice(0, 3).map(v => D.esc(v.companyName)).join(' · ') + (d.visits.length > 3 ? ` <span class="muted">+${d.visits.length - 3} more</span>` : '') : `<span class="muted">${D.esc(d.attSummary || (d.attPts + ' GPS point(s)'))}</span>`}</td>
                    <td><span class="badge badge-blue">${d.visits.length}</span></td>
                    <td style="white-space:nowrap">${d.estKm} km</td>
                    <td onclick="event.stopPropagation()">
                      <div class="row" style="gap:5px;flex-wrap:nowrap">
                        <button type="button" class="btn-sm btn-red" onclick="IKAN_APP.setFilter('liveEmpFilter','${d.empId}');IKAN_MGMT.selectTravelCalDate('liveDate','liveCalYm','${d.date}');IKAN_APP.nav('live')">▶ Map</button>
                        ${D.PORTAL_MODE !== 'map' ? `<button type="button" class="btn-sm" onclick="IKAN_APP.setFilter('dashFocus','${d.empId}');IKAN_MGMT.selectTravelCalDate('dashDate','dashCalYm','${d.date}');IKAN_APP.nav('overview')">Dashboard</button>` : ''}
                      </div>
                    </td>
                  </tr>
                `).join('') || `<tr><td colspan="6" class="muted">No recorded field travel days yet${selEmpObj ? ' for ' + D.esc(selEmpObj.name) : ''}. Travel days appear automatically once Start Work is tapped.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================
  // SECTION 25 — VISIT SUBMISSION REPORTS (175 Active + 122 Essam Archived)
  // =========================================================
  function getFilteredVisits(ctx) {
    const st = D.getState();
    const isStaff = ctx.user.role === 'salesperson';
    const q = (ctx.visitSearch || '').trim().toLowerCase();
    const empF = isStaff ? ctx.user.id : (ctx.visitEmp || 'all');
    const chF = ctx.visitChannel || 'all';
    const typeF = ctx.visitCompType || 'all';
    const showArch = !isStaff && Boolean(ctx.includeArchivedVisits);

    let list = st.visits.filter(v => {
      if (!showArch && v.archivedEmployee) return false;
      if (empF !== 'all' && v.salespersonId !== empF) return false;
      if (chF !== 'all' && v.channel !== chF) return false;
      if (typeF !== 'all' && v.companyType !== typeF) return false;
      if (ctx.visitFrom && v.date < ctx.visitFrom) return false;
      if (ctx.visitTo && v.date > ctx.visitTo) return false;
      if (q) {
        const hay = `${v.companyName} ${v.personName} ${v.meetingType} ${v.description} ${v.remarks} ${v.salespersonName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    list.sort((a, b) => ctx.visitSort === 'oldest' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date));
    return list;
  }

  function renderVisitReports(ctx) {
    const st = D.getState();
    const isStaff = ctx.user.role === 'salesperson';
    const list = getFilteredVisits(ctx);
    const activeTotal = st.visits.filter(v => !v.archivedEmployee).length;
    const archivedTotal = st.visits.filter(v => v.archivedEmployee).length;
    const physicalCount = list.filter(v => v.channel === 'Physical').length;
    const onlineCount = list.filter(v => v.channel === 'Online').length;
    const phoneCount = list.filter(v => v.channel === 'Telephone').length;

    return `
      <div class="grid-4 mb-16">
        <div class="kpi-card"><span class="kpi-label">Showing Visits</span><span class="kpi-val">${list.length}</span><span class="kpi-sub">${activeTotal} active · ${archivedTotal} archived (Essam)</span></div>
        <div class="kpi-card"><span class="kpi-label">Physical Visits</span><span class="kpi-val" style="color:var(--green-700)">${physicalCount}</span><span class="kpi-sub">Customer &amp; site visits</span></div>
        <div class="kpi-card"><span class="kpi-label">Online / Telephone</span><span class="kpi-val">${onlineCount} / ${phoneCount}</span><span class="kpi-sub">Non-physical channels separated</span></div>
        <div class="kpi-card"><span class="kpi-label">GPS Verified</span><span class="kpi-val">${list.filter(v => v.latitude && v.longitude).length}</span><span class="kpi-sub">With clickable Google Maps pin</span></div>
      </div>

      <div class="card mb-16">
        <div class="grid-form">
          <div class="field span-2">
            <label>Search Company, Contact, Meeting Type or Notes</label>
            <input type="text" placeholder="Type to search..." value="${D.esc(ctx.visitSearch || '')}" oninput="IKAN_APP.setFilter('visitSearch', this.value, true)">
          </div>
          ${!isStaff ? `
            <div class="field">
              <label>Employee</label>
              <select onchange="IKAN_APP.setFilter('visitEmp', this.value)">
                <option value="all">All Employees</option>
                ${(ctx.includeArchivedVisits ? D.getAllEmployees() : D.getActiveEmployees()).map(e => `<option value="${e.id}" ${ctx.visitEmp === e.id ? 'selected' : ''}>${D.esc(e.name)}</option>`).join('')}
              </select>
            </div>
          ` : ''}
          <div class="field">
            <label>Channel</label>
            <select onchange="IKAN_APP.setFilter('visitChannel', this.value)">
              <option value="all">All Channels</option>
              ${['Physical', 'Online', 'Telephone', 'Internal'].map(c => `<option ${ctx.visitChannel === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>From Date</label>
            <input type="date" value="${D.esc(ctx.visitFrom || '')}" onchange="IKAN_APP.setFilter('visitFrom', this.value)">
          </div>
          <div class="field">
            <label>To Date</label>
            <input type="date" value="${D.esc(ctx.visitTo || '')}" onchange="IKAN_APP.setFilter('visitTo', this.value)">
          </div>
          <div class="field">
            <label>Sort Order</label>
            <select onchange="IKAN_APP.setFilter('visitSort', this.value)">
              <option value="newest" ${ctx.visitSort !== 'oldest' ? 'selected' : ''}>Newest First</option>
              <option value="oldest" ${ctx.visitSort === 'oldest' ? 'selected' : ''}>Oldest First</option>
            </select>
          </div>
          <div class="field">
            <label>Export${ctx.user.role === 'admin' ? ' &amp; Admin' : ''}</label>
            <div class="row" style="gap:6px">
              ${ctx.user.role === 'admin' ? `<button type="button" class="btn-sm btn-green" onclick="IKAN_MGMT.openEditVisitModal('')">+ Add Visit</button>` : ''}
              <button type="button" class="btn-sm" onclick="IKAN_MGMT.exportVisitsCsv()">CSV</button>
              <button type="button" class="btn-sm" onclick="IKAN_MGMT.exportVisitsExcel()">Excel</button>
              <button type="button" class="btn-sm btn-primary" onclick="window.print()">PDF</button>
            </div>
          </div>
        </div>
        ${!isStaff ? `
          <label class="row mt-12" style="font-size:13px;cursor:pointer">
            <input type="checkbox" ${ctx.includeArchivedVisits ? 'checked' : ''} style="width:auto" onchange="IKAN_APP.setFilter('includeArchivedVisits', this.checked)">
            Include ${archivedTotal} Archived Historical Visits (Essam — preserved read-only)
          </label>
        ` : ''}
      </div>

      <div class="card">
        <div class="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Employee</th><th>Company</th><th>Contact</th><th>Meeting Type</th><th>Channel</th><th>GPS</th><th>Details</th></tr></thead>
            <tbody>
              ${list.slice(0, 120).map(v => `
                <tr>
                  <td style="white-space:nowrap">${D.fmtDate(v.date)}</td>
                  <td><div class="row" style="gap:7px">${S.avatarHtml(v.salespersonId, 'avatar-sm')}<strong>${D.esc(v.salespersonName)}</strong></div></td>
                  <td><strong>${D.esc(v.companyName)}${v.attachment ? ' <span title="Has attachment">📎</span>' : ''}</strong><small style="display:block">${D.esc(v.companyType || '—')}</small></td>
                  <td>${D.esc(v.personName || '—')}<small style="display:block">${D.esc(v.designation || '')}</small></td>
                  <td>${D.esc(v.meetingType)}</td>
                  <td><span class="badge ${v.channel === 'Physical' ? 'badge-green' : 'badge-blue'}">${D.esc(v.channel)}</span></td>
                  <td>${v.googleMapsLink ? `<a target="_blank" rel="noreferrer" href="${D.esc(v.googleMapsLink)}">Pin ↗</a>` : '—'}</td>
                  <td><div class="row" style="gap:5px"><button type="button" class="btn-sm" onclick="IKAN_MGMT.viewVisitDetail('${D.esc(v.recordId)}')">View</button>${ctx.user.role === 'admin' ? `<button type="button" class="btn-sm btn-primary" onclick="IKAN_MGMT.openEditVisitModal('${D.esc(v.recordId)}')">Edit</button>` : ''}</div></td>
                </tr>
              `).join('') || `<tr><td colspan="8" class="muted">No matching visit reports found.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function viewVisitDetail(recordId) {
    const u = global.IKAN_APP.getUser();
    const v = D.getState().visits.find(x => x.recordId === recordId);
    if (!v) return;
    const canTask = u && (u.role === 'admin' || Boolean(u.canAssignTasks));
    S.openModal(`${v.companyName} · ${D.fmtDate(v.date)}`, `
      <div class="row mb-12">${S.avatarHtml(v.salespersonId, 'avatar')}<div><strong>${D.esc(v.salespersonName)}</strong><small style="display:block">${D.esc(v.meetingType)} · ${D.esc(v.channel)}</small></div></div>
      <dl class="detail-grid">
        <div class="detail-item"><dt>Company Type</dt><dd>${D.esc(v.companyType || '—')}</dd></div>
        <div class="detail-item"><dt>Contact Person</dt><dd>${D.esc(v.personName || '—')} ${v.designation ? '(' + D.esc(v.designation) + ')' : ''}</dd></div>
        <div class="detail-item"><dt>Phone</dt><dd>${v.contactNumber ? D.esc((v.countryCode || '+971') + ' ' + v.contactNumber) : '—'}</dd></div>
        <div class="detail-item"><dt>Email</dt><dd>${D.esc(v.emailId || '—')}</dd></div>
        <div class="detail-item"><dt>GPS Location</dt><dd>${v.googleMapsLink ? `<a target="_blank" rel="noreferrer" href="${D.esc(v.googleMapsLink)}">${D.esc(v.latitude)}, ${D.esc(v.longitude)} ↗</a>` : 'Not captured'}</dd></div>
        <div class="detail-item"><dt>Field Trip</dt><dd>${v.fieldTripNumber ? 'FIELD TRIP ' + String(v.fieldTripNumber).padStart(2, '0') : '—'}</dd></div>
      </dl>
      <div class="mt-12"><strong style="font-size:12px;color:var(--muted);text-transform:uppercase">Discussion Details</strong><p style="margin-top:4px;white-space:pre-wrap">${D.esc(v.description || '—')}</p></div>
      ${(v.attachment || v.attachmentNote) ? `
        <div class="mt-12" style="padding:12px;border:1px solid var(--border);border-radius:10px;background:#f8fafc">
          <strong style="font-size:12px;color:var(--muted);text-transform:uppercase">📎 Attachment</strong>
          ${v.attachmentNote ? `<p style="margin:6px 0 8px;font-weight:600;color:var(--ink)">${D.esc(v.attachmentNote)}</p>` : ''}
          ${v.attachment && v.attachment.dataUrl ? `
            ${String(v.attachment.type || '').startsWith('image/') ? `<div class="mb-8"><a href="${v.attachment.dataUrl}" download="${D.esc(v.attachment.name || 'attachment.jpg')}" target="_blank" rel="noreferrer"><img src="${v.attachment.dataUrl}" alt="${D.esc(v.attachment.name || 'Attachment')}" style="max-width:100%;max-height:240px;border-radius:8px;border:1px solid var(--border);display:block"></a></div>` : ''}
            <a class="btn-sm btn-primary" style="display:inline-flex;text-decoration:none" href="${v.attachment.dataUrl}" download="${D.esc(v.attachment.name || 'attachment')}">⬇ Download ${D.esc(v.attachment.name || 'Attachment')}${v.attachment.size ? ` (${Math.max(1, Math.round(v.attachment.size / 1024))} KB)` : ''}</a>
          ` : ''}
        </div>
      ` : ''}
      ${v.remarks ? `<div class="mt-12"><strong style="font-size:12px;color:var(--muted);text-transform:uppercase">Remarks</strong><p style="margin-top:4px;white-space:pre-wrap">${D.esc(v.remarks)}</p></div>` : ''}
      ${canTask || (u && u.role === 'admin') ? `
        <div class="between mt-16" style="border-top:1px solid var(--border);padding-top:12px">
          <div>${canTask ? `<button type="button" class="btn-primary btn-sm" onclick="IKAN_MGMT.convertVisitToTask('${D.esc(v.recordId)}')">Convert Follow-Up to Task →</button>` : ''}</div>
          ${u && u.role === 'admin' ? `<div class="row" style="gap:6px"><button type="button" class="btn-sm" onclick="IKAN_MGMT.openEditVisitModal('${D.esc(v.recordId)}')">Edit Visit</button><button type="button" class="btn-sm btn-red" onclick="IKAN_MGMT.deleteVisit('${D.esc(v.recordId)}')">Delete</button></div>` : ''}
        </div>
      ` : ''}
    `);
  }

  // =========================================================
  // SECTION 15 — CENTRALIZED CLIENTS DATABASE (Auto-Updated + Bulk Excel/CSV Upload)
  // =========================================================
  function renderCustomerDatabase(ctx) {
    const st = D.getState();
    const isStaff = ctx.user.role === 'salesperson';
    const canBulk = ['admin', 'manager', 'accounts'].includes(ctx.user.role);
    const emps = D.getActiveEmployees();
    const q = (ctx.custSearch || '').trim().toLowerCase();

    // Build exact salesperson ownership lookup from both explicit assignedTo AND real visit history (so existing cloud records match immediately!)
    const visitRepsByComp = new Map();
    (st.visits || []).forEach(v => {
      if (v.archivedEmployee || !v.companyName || !v.salespersonId) return;
      const k = v.companyName.trim().toLowerCase();
      if (!visitRepsByComp.has(k)) visitRepsByComp.set(k, new Set());
      visitRepsByComp.get(k).add(v.salespersonId.toLowerCase());
    });
    const getCustRepIds = c => {
      const set = new Set();
      if (c.assignedTo) set.add(String(c.assignedTo).trim().toLowerCase());
      if (c.createdBy) {
        const match = emps.find(e => e.id === String(c.createdBy).trim().toLowerCase() || e.name.toLowerCase() === String(c.createdBy).trim().toLowerCase());
        if (match) set.add(match.id);
      }
      const vk = visitRepsByComp.get((c.companyName || '').trim().toLowerCase());
      if (vk) vk.forEach(id => set.add(id));
      return set;
    };

    const allCusts = st.customers || [];
    const fRep = isStaff ? ctx.user.id : (ctx.custRepFilter || 'all');
    const list = allCusts.filter(c => {
      const reps = getCustRepIds(c);
      if (fRep !== 'all' && !reps.has(fRep.toLowerCase())) return false;
      if (q) {
        const hay = `${c.companyName} ${c.companyType} ${(c.contacts || []).map(p => `${p.personName} ${p.contactNumber} ${p.emailId}`).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return `
      <div class="card mb-16">
        <div class="between mb-12" style="gap:10px">
          <div>
            <h2>${isStaff ? `My Clients Directory (${list.length} Companies)` : `Centralized Clients Database (${list.length} Companies)`}</h2>
            <small>${isStaff ? 'Your saved clients — auto-updated whenever you submit a meeting report or add a new client' : 'Auto-updated from Meeting Forms · Bulk-upload Adil, Ajay &amp; Jenny client lists via Excel/CSV anytime'}</small>
          </div>
          <div class="row" style="gap:6px">
            ${canBulk ? `
              <label class="btn-sm btn-green" style="cursor:pointer;display:inline-flex;align-items:center;gap:5px">
                Upload Clients Excel / CSV
                <input type="file" accept=".xlsx,.xls,.csv" style="display:none" onchange="IKAN_MGMT.importClientsFile(this)">
              </label>
            ` : ''}
            <button type="button" class="btn-primary btn-sm" onclick="IKAN_MGMT.openAddClientModal()">+ Add Client</button>
          </div>
        </div>
        <div class="between" style="gap:8px">
          ${!isStaff ? `
            <div class="row" style="gap:6px">
              <button type="button" class="btn-sm ${fRep === 'all' ? 'btn-primary' : ''}" onclick="IKAN_APP.setFilter('custRepFilter','all')">All Clients (${allCusts.length})</button>
              ${emps.map(e => {
                const cnt = allCusts.filter(c => getCustRepIds(c).has(e.id)).length;
                return `<button type="button" class="btn-sm ${fRep === e.id ? 'btn-primary' : ''}" onclick="IKAN_APP.setFilter('custRepFilter','${e.id}')">${D.esc(e.name)} (${cnt})</button>`;
              }).join('')}
            </div>
          ` : `<div></div>`}
          <input type="text" placeholder="Search company, contact, phone or email..." style="width:280px" value="${D.esc(ctx.custSearch || '')}" oninput="IKAN_APP.setFilter('custSearch', this.value, true)">
        </div>
      </div>

      <div class="card">
        <div class="table-wrap">
          <table>
            <thead><tr><th>Company Name</th><th>Company Type</th><th>Primary Contact</th><th>Phone / Email</th>${!isStaff ? '<th>Salesperson</th>' : ''}<th>Visits</th>${ctx.user.role === 'admin' ? '<th>Admin</th>' : ''}</tr></thead>
            <tbody>
              ${list.slice(0, 150).map(c => {
                const p = (c.contacts || [])[0];
                const repIds = [...getCustRepIds(c)];
                const repNames = repIds.map(id => (emps.find(e => e.id === id) || {}).name).filter(Boolean);
                return `
                  <tr>
                    <td><strong>${D.esc(c.companyName)}</strong>${(c.locations || []).length ? ` <a target="_blank" rel="noreferrer" style="font-size:11px" href="https://www.google.com/maps?q=${c.locations[0].lat},${c.locations[0].lng}">Pin ↗</a>` : ''}</td>
                    <td>${D.esc(c.companyType || '—')}</td>
                    <td>${p ? `${D.esc(p.personName)}${p.designation ? `<small style="display:block">${D.esc(p.designation)}</small>` : ''}` : '—'}</td>
                    <td><small style="display:block">${p && p.contactNumber ? D.esc((p.countryCode || '+971') + ' ' + p.contactNumber) : '—'}</small><small style="display:block">${p && p.emailId ? D.esc(p.emailId) : ''}</small></td>
                    ${!isStaff ? `<td>${repNames.length ? repNames.map(n => `<span class="badge badge-slate">${D.esc(n)}</span>`).join(' ') : '<span class="muted">—</span>'}</td>` : ''}
                    <td><span class="badge badge-blue">${c.visitCount || 0}</span></td>
                    ${ctx.user.role === 'admin' ? `<td><button type="button" class="btn-sm" onclick="IKAN_MGMT.openEditCustomerModal('${D.esc(c.id)}')">Edit</button></td>` : ''}
                  </tr>
                `;
              }).join('') || `<tr><td colspan="${(isStaff ? 5 : 6) + (ctx.user.role === 'admin' ? 1 : 0)}" class="muted">No clients match your search.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function openAddClientModal() {
    const u = global.IKAN_APP.getUser();
    if (!u) return;
    const isStaff = u.role === 'salesperson';
    const st = D.getState();
    const emps = D.getActiveEmployees();
    S.openModal('Add New Client', `
      <form onsubmit="IKAN_MGMT.saveQuickClient(event)">
        <div class="grid-2">
          <div class="field span-2"><label>Company / Client Name *</label><input name="companyName" required placeholder="e.g., Emaar Development PJSC"></div>
          <div class="field ${isStaff ? 'span-2' : ''}"><label>Company Type</label><select name="companyType"><option value="">Select type</option>${(st.settings.companyTypes || []).map(t => `<option>${D.esc(t)}</option>`).join('')}</select></div>
          ${!isStaff ? `<div class="field"><label>Assigned Salesperson</label><select name="assignedTo"><option value="">All / Shared</option>${emps.map(e => `<option value="${e.id}">${D.esc(e.name)}</option>`).join('')}</select></div>` : `<input type="hidden" name="assignedTo" value="${D.esc(u.id)}">`}
          <div class="field"><label>Contact Person</label><input name="personName" placeholder="Full name"></div>
          <div class="field"><label>Designation</label><input name="designation" placeholder="e.g., Procurement Manager"></div>
          <div class="field"><label>Phone Number</label><input name="contactNumber" placeholder="+971 5X XXX XXXX"></div>
          <div class="field"><label>Email Address</label><input type="email" name="emailId" placeholder="name@company.com"></div>
        </div>
        <div class="row mt-12" style="justify-content:flex-end">
          <button type="submit" class="btn-green">Save Client</button>
        </div>
      </form>
    `);
  }

  function saveQuickClient(e) {
    e.preventDefault();
    const u = global.IKAN_APP.getUser();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const res = D.upsertCustomerRecord({
      companyName: fd.companyName,
      companyType: fd.companyType,
      assignedTo: fd.assignedTo || (u && u.role === 'salesperson' ? u.id : ''),
      personName: fd.personName,
      designation: fd.designation,
      contactNumber: fd.contactNumber,
      emailId: fd.emailId,
      createdBy: u ? u.name : 'User'
    });
    if (!res) return S.toast('Enter a valid company name.', true);
    D.saveState(`${res.isNew ? 'Added' : 'Updated'} client (${res.cust.companyName})`, u ? (u.role === 'admin' ? 'admin' : u.name) : 'User');
    document.getElementById('ikan-modal').close();
    S.toast(res.isNew ? `Client "${res.cust.companyName}" added to Clients Database!` : `Updated existing client "${res.cust.companyName}" (no duplicate created).`);
    global.IKAN_APP.render();
  }

  // Bulk Excel / CSV Client List Importer (supports single table OR multi-sheet Adil/Ajay/Jenny workbooks!)
  function importClientsFile(input) {
    const file = input && input.files && input.files[0];
    if (!file) return;
    const u = global.IKAN_APP.getUser();
    const emps = D.getActiveEmployees();
    const matchRepId = raw => {
      const s = String(raw || '').trim().toLowerCase();
      if (!s) return '';
      const found = emps.find(e => s.includes(e.name.toLowerCase()) || s === e.id);
      return found ? found.id : '';
    };
    const processRows = (rows, sheetDefaultRep) => {
      let added = 0, updated = 0;
      if (!rows || !rows.length) return { added, updated };
      // Find header row in first 6 rows
      let hIdx = 0;
      for (let i = 0; i < Math.min(6, rows.length); i++) {
        const joined = rows[i].map(c => String(c || '').toLowerCase()).join(' ');
        if (/company|client|customer|account name|party/.test(joined)) { hIdx = i; break; }
      }
      const headers = rows[hIdx].map(c => String(c || '').trim().toLowerCase());
      const findCol = rx => headers.findIndex(h => rx.test(h));
      let cComp = findCol(/company|client|customer|account name|party|firm/);
      if (cComp < 0) cComp = 0;
      const cType = findCol(/type|category|segment|sector|industry/);
      const cPerson = findCol(/contact person|person|contact name|attention|attn|name$/);
      const cDesig = findCol(/designation|title|position|role/);
      const cPhone = findCol(/phone|mobile|tel|whatsapp|contact no|number/);
      const cEmail = findCol(/email|e-mail|mail/);
      const cRep = findCol(/sales|rep|assigned|owner|executive|staff/);

      for (let r = hIdx + 1; r < rows.length; r++) {
        const row = rows[r] || [];
        const comp = String(row[cComp] || '').trim();
        if (!comp || comp.length < 2 || /^(total|grand total|company|client name|customer name|s\.?no)/i.test(comp)) continue;
        const rep = (cRep >= 0 ? matchRepId(row[cRep]) : '') || sheetDefaultRep;
        const res = D.upsertCustomerRecord({
          companyName: comp,
          companyType: cType >= 0 ? row[cType] : '',
          personName: (cPerson >= 0 && cPerson !== cComp) ? row[cPerson] : '',
          designation: cDesig >= 0 ? row[cDesig] : '',
          contactNumber: cPhone >= 0 ? row[cPhone] : '',
          emailId: cEmail >= 0 ? row[cEmail] : '',
          assignedTo: rep,
          createdBy: u ? u.name : 'Bulk Upload'
        });
        if (res) { if (res.isNew) added++; else updated++; }
      }
      return { added, updated };
    };

    const done = (totAdd, totUpd) => {
      input.value = '';
      if (!totAdd && !totUpd) return S.toast('No client rows found in that file. Ensure a Company/Client column exists.', true);
      D.saveState(`Bulk client upload: +${totAdd} new, ${totUpd} updated (${file.name})`, u ? (u.role === 'admin' ? 'admin' : u.name) : 'User');
      S.toast(`Clients uploaded! +${totAdd} new client(s), ${totUpd} updated (auto-deduplicated).`);
      global.IKAN_APP.render();
    };

    if (/\.csv$/i.test(file.name) || !global.XLSX) {
      const reader = new FileReader();
      reader.onload = () => {
        const lines = String(reader.result || '').split(/\r?\n/).filter(Boolean);
        const rows = lines.map(l => l.split(',').map(c => c.replace(/^"|"$/g, '').trim()));
        const r = processRows(rows, matchRepId(file.name));
        done(r.added, r.updated);
      };
      reader.readAsText(file);
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const wb = global.XLSX.read(new Uint8Array(reader.result), { type: 'array' });
          let totAdd = 0, totUpd = 0;
          wb.SheetNames.forEach(sn => {
            const ws = wb.Sheets[sn];
            const rows = global.XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
            const r = processRows(rows, matchRepId(sn) || matchRepId(file.name));
            totAdd += r.added; totUpd += r.updated;
          });
          done(totAdd, totUpd);
        } catch (err) {
          input.value = '';
          S.toast('Could not read Excel file: ' + err.message, true);
        }
      };
      reader.readAsArrayBuffer(file);
    }
  }

  // =========================================================
  // QUOTATION & LPO WORKFLOW (Sales ↔ Accounts ↔ Management + UAE Payment Terms)
  // =========================================================
  function renderQuotationsView(ctx) {
    const st = D.getState();
    const u = ctx.user;
    const isStaff = u.role === 'salesperson';
    const isAccounts = u.role === 'accounts' || u.role === 'admin';
    const isOwnerReadOnly = u.role === 'owner';
    const emps = D.getActiveEmployees();
    const allQuotes = (st.quotations || []).slice().sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
    const fStatus = ctx.quoteStatusFilter || 'all';
    const fEmp = isStaff ? u.id : (ctx.quoteEmpFilter || 'all');
    const quotes = allQuotes.filter(q => {
      if (fEmp !== 'all' && q.salespersonId !== fEmp) return false;
      if (fStatus !== 'all' && q.status !== fStatus) return false;
      return true;
    });

    const scopeQuotes = isStaff ? allQuotes.filter(q => q.salespersonId === u.id) : allQuotes;
    const cReq = scopeQuotes.filter(q => q.status === 'Requested').length;
    const cReady = scopeQuotes.filter(q => q.status === 'Quotation Ready').length;
    const cLpoSub = scopeQuotes.filter(q => q.status === 'LPO Submitted').length;
    const cLpoApp = scopeQuotes.filter(q => q.status === 'LPO Approved').length;

    const statusBadge = s => ({
      'Requested': 'badge-amber',
      'Quotation Ready': 'badge-blue',
      'LPO Submitted': 'badge-slate',
      'LPO Approved': 'badge-green',
      'Clarification Needed': 'badge-red'
    }[s] || 'badge-slate');

    const customers = st.customers || [];
    const prefillClient = ctx.quotePrefillClient || '';
    const preCust = prefillClient ? customers.find(c => c.companyName.toLowerCase() === prefillClient.toLowerCase()) : null;
    const preContact = preCust && preCust.contacts && preCust.contacts[0];

    return `
      <!-- Top KPI Strip -->
      <div class="grid-4 mb-16">
        <div class="kpi-card"><span class="kpi-label">Quotation Requested</span><span class="kpi-val" style="color:var(--amber-700)">${cReq}</span><span class="kpi-sub">Waiting for Accounts</span></div>
        <div class="kpi-card"><span class="kpi-label">Quotation Ready</span><span class="kpi-val" style="color:var(--blue-500)">${cReady}</span><span class="kpi-sub">Sent to Sales → Client</span></div>
        <div class="kpi-card"><span class="kpi-label">LPO / PO Submitted</span><span class="kpi-val">${cLpoSub}</span><span class="kpi-sub">Awaiting Accounts terms check</span></div>
        <div class="kpi-card"><span class="kpi-label">LPO Approved</span><span class="kpi-val" style="color:var(--green-700)">${cLpoApp}</span><span class="kpi-sub">Terms verified &amp; ready</span></div>
      </div>

      ${isStaff ? `
        <!-- Salesperson Request Quotation Form (Searchable Client Dropdown + Free Typing!) -->
        <form class="card mb-16" onsubmit="IKAN_MGMT.submitQuotationRequest(event)">
          <div class="between mb-12">
            <div>
              <h2>+ Request Quotation from Accounts Department</h2>
              <small>Pick any saved client from the dropdown (auto-fills contact) OR type a new client name (auto-saved to Clients Database)</small>
            </div>
            <button type="button" class="btn-sm" onclick="IKAN_APP.setFilter('chatChannel','accounts');IKAN_APP.nav('chat')">💬 Chat with Accounts</button>
          </div>
          <div class="grid-form">
            <div class="field span-2">
              <label>Client / Company Name * (Select from dropdown or type new)</label>
              <input name="companyName" list="ikan-quote-clients" required placeholder="Start typing or pick client..." value="${D.esc(prefillClient)}" onchange="IKAN_MGMT.autofillQuoteClient(this.form, this.value)">
              <datalist id="ikan-quote-clients">${customers.map(c => `<option value="${D.esc(c.companyName)}"></option>`).join('')}</datalist>
            </div>
            <div class="field">
              <label>Contact Person</label>
              <input name="contactPerson" placeholder="Client contact name" value="${D.esc(preContact ? preContact.personName : '')}">
            </div>
            <div class="field">
              <label>Phone / Email</label>
              <input name="contactInfo" placeholder="+971 / email" value="${D.esc(preContact ? [preContact.contactNumber ? (preContact.countryCode || '+971') + ' ' + preContact.contactNumber : '', preContact.emailId || ''].filter(Boolean).join(' · ') : '')}">
            </div>
            <div class="field span-2">
              <label>Requested Payment Terms &amp; Conditions *</label>
              <select name="paymentTerms" required onchange="const o=this.form.elements.otherPaymentTerms;if(o)o.style.display=this.value==='Other'?'block':'none'">
                ${D.PAYMENT_TERMS.map(t => `<option value="${D.esc(t)}">${D.esc(t)}</option>`).join('')}
              </select>
              <input name="otherPaymentTerms" placeholder="Specify custom payment terms..." style="display:none;margin-top:6px">
            </div>
            <div class="field span-2">
              <label>Delivery Location / Project Name</label>
              <input name="projectName" placeholder="e.g., Creek Harbour Tower 4 / Al Quoz Warehouse">
            </div>
            <div class="field span-4">
              <label>Items / Products, Quantities &amp; Quotation Details *</label>
              <textarea name="itemsSummary" required placeholder="List products, quantities, sizes, or special pricing notes for Accounts..."></textarea>
            </div>
          </div>
          <div class="between mt-12">
            <small class="muted">Accounts will receive this request immediately and reply with your Quotation No. &amp; Amount.</small>
            <button type="submit" class="btn-green btn-lg">Send Quotation Request to Accounts →</button>
          </div>
        </form>
      ` : ''}

      <!-- Quotations & LPO Tracker Table -->
      <div class="card">
        <div class="between mb-12" style="gap:10px">
          <div>
            <h2>Quotations &amp; LPO Tracker (${quotes.length})</h2>
            <small>Complete Sales → Accounts → Client → LPO &amp; Payment Terms workflow</small>
          </div>
          <div class="row" style="gap:6px">
            ${!isStaff ? `
              <select style="padding:6px 10px;font-size:12.5px" onchange="IKAN_APP.setFilter('quoteEmpFilter', this.value)">
                <option value="all" ${fEmp === 'all' ? 'selected' : ''}>All Salespersons</option>
                ${emps.map(e => `<option value="${e.id}" ${fEmp === e.id ? 'selected' : ''}>${D.esc(e.name)}</option>`).join('')}
              </select>
            ` : ''}
            <select style="padding:6px 10px;font-size:12.5px" onchange="IKAN_APP.setFilter('quoteStatusFilter', this.value)">
              <option value="all" ${fStatus === 'all' ? 'selected' : ''}>All Statuses</option>
              ${['Requested', 'Quotation Ready', 'LPO Submitted', 'LPO Approved', 'Clarification Needed'].map(s => `<option value="${s}" ${fStatus === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="table-wrap">
          <table>
            <thead><tr><th>Ref &amp; Date</th><th>Sales</th><th>Client &amp; Project</th><th>Quote No. / Amount</th><th>LPO / PO No.</th><th>Payment Terms</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${quotes.map(q => `
                <tr>
                  <td style="white-space:nowrap"><strong>${D.esc(q.refNo)}</strong><small style="display:block">${D.fmtDate(q.date)}</small></td>
                  <td><div class="row" style="gap:6px">${S.avatarHtml(q.salespersonId, 'avatar-sm')}<strong>${D.esc(q.salespersonName)}</strong></div></td>
                  <td>
                    <strong>${D.esc(q.companyName)}</strong>
                    <small style="display:block">${D.esc(q.projectName || q.itemsSummary.slice(0, 55))}</small>
                  </td>
                  <td style="white-space:nowrap">
                    ${q.quotationNo ? `<strong>${D.esc(q.quotationNo)}</strong><small style="display:block">${q.quotationAmount ? D.fmtAed(q.quotationAmount) : ''}</small>` : '<span class="muted">Pending</span>'}
                  </td>
                  <td style="white-space:nowrap">
                    ${q.lpoNo ? `<strong>${D.esc(q.lpoNo)}</strong><small style="display:block">${q.lpoDate ? D.fmtDate(q.lpoDate) : ''}</small>` : '<span class="muted">—</span>'}
                  </td>
                  <td><span class="badge badge-slate">${D.esc(q.finalPaymentTerms || q.paymentTerms || '—')}</span></td>
                  <td><span class="badge ${statusBadge(q.status)}">${D.esc(q.status)}</span></td>
                  <td>
                    <div class="row" style="gap:5px;flex-wrap:nowrap">
                      <button type="button" class="btn-sm" onclick="IKAN_MGMT.viewQuotationDetail('${D.esc(q.id)}')">View</button>
                      ${isAccounts && q.status === 'Requested' ? `<button type="button" class="btn-sm btn-green" onclick="IKAN_MGMT.openProvideQuotationModal('${D.esc(q.id)}')">Send Quote</button>` : ''}
                      ${isStaff && (q.status === 'Quotation Ready' || q.status === 'Clarification Needed') ? `<button type="button" class="btn-sm btn-primary" onclick="IKAN_MGMT.openSubmitLpoModal('${D.esc(q.id)}')">Submit LPO / PO</button>` : ''}
                      ${isAccounts && q.status === 'LPO Submitted' ? `<button type="button" class="btn-sm btn-green" onclick="IKAN_MGMT.openAccountsLpoReviewModal('${D.esc(q.id)}')">Verify LPO</button>` : ''}
                      ${!isOwnerReadOnly ? `<button type="button" class="btn-sm" title="Open Accounts Chat" onclick="IKAN_APP.setFilter('chatRep','${q.salespersonId}');IKAN_APP.setFilter('chatChannel','accounts');IKAN_APP.nav('chat')">💬</button>` : ''}
                    </div>
                  </td>
                </tr>
              `).join('') || `<tr><td colspan="8" class="muted">No quotation or LPO requests yet.${isStaff ? ' Use the form above to send your first request to Accounts!' : ''}</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function autofillQuoteClient(form, val) {
    if (!form || !val) return;
    const cust = (D.getState().customers || []).find(c => c.companyName.trim().toLowerCase() === String(val).trim().toLowerCase());
    if (!cust) return;
    const p = (cust.contacts || [])[0];
    if (p) {
      if (form.elements.contactPerson && !form.elements.contactPerson.value) form.elements.contactPerson.value = p.personName || '';
      if (form.elements.contactInfo && !form.elements.contactInfo.value) {
        form.elements.contactInfo.value = [p.contactNumber ? (p.countryCode || '+971') + ' ' + p.contactNumber : '', p.emailId || ''].filter(Boolean).join(' · ');
      }
      S.toast(`Auto-filled saved contact for ${cust.companyName}`);
    }
  }

  function submitQuotationRequest(e) {
    e.preventDefault();
    const u = global.IKAN_APP.getUser();
    if (!u) return;
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const st = D.getState();
    st.quotations = st.quotations || [];
    const terms = fd.paymentTerms === 'Other' && fd.otherPaymentTerms ? fd.otherPaymentTerms.trim() : fd.paymentTerms;
    const num = String(st.quotations.length + 1).padStart(3, '0');
    const rec = {
      id: D.uid('qt'),
      refNo: 'QT-' + D.todayIso().slice(2, 4) + '-' + num,
      date: D.todayIso(),
      salespersonId: u.id,
      salespersonName: u.name,
      companyName: fd.companyName.trim(),
      contactPerson: (fd.contactPerson || '').trim(),
      contactInfo: (fd.contactInfo || '').trim(),
      projectName: (fd.projectName || '').trim(),
      itemsSummary: fd.itemsSummary.trim(),
      paymentTerms: terms,
      finalPaymentTerms: '',
      quotationNo: '',
      quotationAmount: '',
      accountsNotes: '',
      lpoNo: '',
      lpoDate: '',
      lpoRemarks: '',
      status: 'Requested',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    st.quotations.unshift(rec);
    // Auto-save new client into centralized Clients Database (zero duplicates!)
    D.upsertCustomerRecord({
      companyName: rec.companyName,
      personName: rec.contactPerson,
      contactNumber: rec.contactInfo.includes('@') ? '' : rec.contactInfo,
      emailId: rec.contactInfo.includes('@') ? rec.contactInfo : '',
      assignedTo: u.id,
      createdBy: u.name
    });
    D.addNotification('management', '', `${u.name} requested quotation for ${rec.companyName} (${terms})`);
    D.saveState(`Quotation requested (${rec.refNo} · ${rec.companyName})`, u.name);
    global.IKAN_APP.setFilter('quotePrefillClient', '');
    S.toast(`Quotation request ${rec.refNo} sent to Accounts!`);
    global.IKAN_APP.render();
  }

  function openProvideQuotationModal(qId) {
    const q = (D.getState().quotations || []).find(x => x.id === qId);
    if (!q) return;
    S.openModal(`Send Quotation — ${q.refNo} (${q.companyName})`, `
      <form onsubmit="IKAN_MGMT.saveProvidedQuotation(event,'${D.esc(q.id)}')">
        <div class="mb-12" style="background:#f6f9fc;padding:10px 12px;border-radius:9px;font-size:13px">
          <strong>Requested by ${D.esc(q.salespersonName)}:</strong> ${D.esc(q.itemsSummary)}<br>
          <small>Requested Terms: <strong>${D.esc(q.paymentTerms)}</strong></small>
        </div>
        <div class="grid-2">
          <div class="field"><label>Quotation Number *</label><input name="quotationNo" required placeholder="e.g., IKAN-Q-2026-412" value="${D.esc(q.quotationNo)}"></div>
          <div class="field"><label>Quotation Amount (AED)</label><input name="quotationAmount" type="number" step="0.01" placeholder="e.g., 45000" value="${D.esc(q.quotationAmount)}"></div>
          <div class="field span-2">
            <label>Approved Quotation Payment Terms *</label>
            <select name="paymentTerms">
              ${D.PAYMENT_TERMS.map(t => `<option value="${D.esc(t)}" ${q.paymentTerms === t ? 'selected' : ''}>${D.esc(t)}</option>`).join('')}
            </select>
          </div>
          <div class="field span-2"><label>Accounts Notes / Validity / Conditions</label><textarea name="accountsNotes" placeholder="Quotation validity, delivery lead time, or payment terms note...">${D.esc(q.accountsNotes)}</textarea></div>
        </div>
        <div class="row mt-12" style="justify-content:flex-end">
          <button type="submit" class="btn-green">Mark Quotation Ready &amp; Send to ${D.esc(q.salespersonName)}</button>
        </div>
      </form>
    `);
  }

  function saveProvidedQuotation(e, qId) {
    e.preventDefault();
    const u = global.IKAN_APP.getUser();
    const q = (D.getState().quotations || []).find(x => x.id === qId);
    if (!q) return;
    const fd = Object.fromEntries(new FormData(e.target).entries());
    q.quotationNo = fd.quotationNo.trim();
    q.quotationAmount = fd.quotationAmount ? Number(fd.quotationAmount) : '';
    q.paymentTerms = fd.paymentTerms || q.paymentTerms;
    q.accountsNotes = (fd.accountsNotes || '').trim();
    q.status = 'Quotation Ready';
    q.quotedBy = u ? u.name : 'Accounts';
    q.updatedAt = new Date().toISOString();
    D.addNotification('salesperson', q.salespersonId, `Quotation ${q.quotationNo} is ready for ${q.companyName}!`);
    D.saveState(`Quotation ${q.quotationNo} sent to ${q.salespersonName}`, u ? (u.role === 'admin' ? 'admin' : u.name) : 'Accounts');
    document.getElementById('ikan-modal').close();
    S.toast(`Quotation ${q.quotationNo} sent to ${q.salespersonName}!`);
    global.IKAN_APP.render();
  }

  function openSubmitLpoModal(qId) {
    const q = (D.getState().quotations || []).find(x => x.id === qId);
    if (!q) return;
    S.openModal(`Submit Client LPO / PO — ${q.companyName}`, `
      <form onsubmit="IKAN_MGMT.saveClientLpo(event,'${D.esc(q.id)}')">
        <div class="mb-12" style="background:#f6f9fc;padding:10px 12px;border-radius:9px;font-size:13px">
          <strong>Quotation:</strong> ${D.esc(q.quotationNo || q.refNo)} ${q.quotationAmount ? '· ' + D.fmtAed(q.quotationAmount) : ''}<br>
          ${q.accountsNotes ? `<small>Accounts Note: ${D.esc(q.accountsNotes)}</small>` : ''}
        </div>
        <div class="grid-2">
          <div class="field"><label>Client LPO / PO Number *</label><input name="lpoNo" required placeholder="e.g., PO-2026-8891" value="${D.esc(q.lpoNo)}"></div>
          <div class="field"><label>LPO / PO Date *</label><input type="date" name="lpoDate" required value="${D.esc(q.lpoDate || D.todayIso())}"></div>
          <div class="field span-2">
            <label>Final Client Payment Terms &amp; Conditions *</label>
            <select name="finalPaymentTerms" required onchange="const o=this.form.elements.otherLpoTerms;if(o)o.style.display=this.value==='Other'?'block':'none'">
              ${D.PAYMENT_TERMS.map(t => `<option value="${D.esc(t)}" ${(q.finalPaymentTerms || q.paymentTerms) === t ? 'selected' : ''}>${D.esc(t)}</option>`).join('')}
            </select>
            <input name="otherLpoTerms" placeholder="Specify custom terms (e.g., 30% advance + 70% PDC 45 days)..." style="display:none;margin-top:6px">
          </div>
          <div class="field span-2"><label>Delivery / Cheque / Cash Remarks for Accounts</label><textarea name="lpoRemarks" placeholder="e.g., Client handing over CDC cheque on site delivery...">${D.esc(q.lpoRemarks)}</textarea></div>
        </div>
        <div class="row mt-12" style="justify-content:flex-end">
          <button type="submit" class="btn-green">Transfer Client LPO / PO to Accounts →</button>
        </div>
      </form>
    `);
  }

  function saveClientLpo(e, qId) {
    e.preventDefault();
    const u = global.IKAN_APP.getUser();
    const q = (D.getState().quotations || []).find(x => x.id === qId);
    if (!q) return;
    const fd = Object.fromEntries(new FormData(e.target).entries());
    q.lpoNo = fd.lpoNo.trim();
    q.lpoDate = fd.lpoDate || D.todayIso();
    q.finalPaymentTerms = fd.finalPaymentTerms === 'Other' && fd.otherLpoTerms ? fd.otherLpoTerms.trim() : fd.finalPaymentTerms;
    q.lpoRemarks = (fd.lpoRemarks || '').trim();
    q.status = 'LPO Submitted';
    q.updatedAt = new Date().toISOString();
    D.addNotification('management', '', `${q.salespersonName} submitted LPO ${q.lpoNo} for ${q.companyName} (${q.finalPaymentTerms})`);
    D.saveState(`LPO ${q.lpoNo} transferred to Accounts (${q.companyName})`, u ? u.name : 'Sales');
    document.getElementById('ikan-modal').close();
    S.toast(`Client LPO ${q.lpoNo} transferred to Accounts for payment terms verification!`);
    global.IKAN_APP.render();
  }

  function openAccountsLpoReviewModal(qId) {
    const q = (D.getState().quotations || []).find(x => x.id === qId);
    if (!q) return;
    S.openModal(`Verify Client LPO & Payment Terms — ${q.companyName}`, `
      <form onsubmit="IKAN_MGMT.saveAccountsLpoDecision(event,'${D.esc(q.id)}')">
        <div class="mb-12" style="background:#f6f9fc;padding:12px;border-radius:10px;font-size:13px;line-height:1.55">
          <strong>Client:</strong> ${D.esc(q.companyName)} · <strong>Sales:</strong> ${D.esc(q.salespersonName)}<br>
          <strong>Quotation:</strong> ${D.esc(q.quotationNo || q.refNo)} ${q.quotationAmount ? '· ' + D.fmtAed(q.quotationAmount) : ''}<br>
          <strong>Client LPO / PO:</strong> ${D.esc(q.lpoNo)} (${D.fmtDate(q.lpoDate)})<br>
          <strong>Payment Terms:</strong> <span class="badge badge-blue">${D.esc(q.finalPaymentTerms || q.paymentTerms)}</span><br>
          ${q.lpoRemarks ? `<strong>Sales Remarks:</strong> ${D.esc(q.lpoRemarks)}` : ''}
        </div>
        <div class="field">
          <label>Accounts Decision *</label>
          <select name="decision" required>
            <option value="LPO Approved">LPO Approved — Payment Terms Verified &amp; Ready for Delivery</option>
            <option value="Clarification Needed">Clarification Needed — Request Terms / Cheque / Cash Confirmation</option>
          </select>
        </div>
        <div class="field"><label>Accounts Remarks / Payment Condition Note</label><textarea name="accountsNotes" placeholder="e.g., Approved for 30-day PDC upon invoice / Please collect 50% advance first...">${D.esc(q.accountsNotes)}</textarea></div>
        <div class="row mt-12" style="justify-content:flex-end">
          <button type="submit" class="btn-green">Save Decision &amp; Notify ${D.esc(q.salespersonName)}</button>
        </div>
      </form>
    `);
  }

  function saveAccountsLpoDecision(e, qId) {
    e.preventDefault();
    const u = global.IKAN_APP.getUser();
    const q = (D.getState().quotations || []).find(x => x.id === qId);
    if (!q) return;
    const fd = Object.fromEntries(new FormData(e.target).entries());
    q.status = fd.decision;
    q.accountsNotes = (fd.accountsNotes || '').trim();
    q.approvedBy = u ? u.name : 'Accounts';
    q.updatedAt = new Date().toISOString();
    D.addNotification('salesperson', q.salespersonId, `LPO ${q.lpoNo} (${q.companyName}): ${q.status}${q.accountsNotes ? ' — ' + q.accountsNotes : ''}`);
    D.addNotification('management', '', `Accounts marked LPO ${q.lpoNo} (${q.companyName}) as ${q.status}`);
    D.saveState(`Accounts ${q.status} LPO ${q.lpoNo}`, u ? (u.role === 'admin' ? 'admin' : u.name) : 'Accounts');
    document.getElementById('ikan-modal').close();
    S.toast(`Updated ${q.lpoNo} → ${q.status}`);
    global.IKAN_APP.render();
  }

  function viewQuotationDetail(qId) {
    const u = global.IKAN_APP.getUser();
    const q = (D.getState().quotations || []).find(x => x.id === qId);
    if (!q) return;
    S.openModal(`${q.refNo} — ${q.companyName}`, `
      <dl class="detail-grid">
        <div class="detail-item"><dt>Status</dt><dd><strong>${D.esc(q.status)}</strong></dd></div>
        <div class="detail-item"><dt>Salesperson</dt><dd>${D.esc(q.salespersonName)}</dd></div>
        <div class="detail-item"><dt>Client Contact</dt><dd>${D.esc(q.contactPerson || '—')} ${q.contactInfo ? '· ' + D.esc(q.contactInfo) : ''}</dd></div>
        <div class="detail-item"><dt>Project / Delivery</dt><dd>${D.esc(q.projectName || '—')}</dd></div>
        <div class="detail-item"><dt>Quotation No. &amp; Amount</dt><dd>${D.esc(q.quotationNo || 'Pending')} ${q.quotationAmount ? '· ' + D.fmtAed(q.quotationAmount) : ''}</dd></div>
        <div class="detail-item"><dt>Client LPO / PO</dt><dd>${q.lpoNo ? D.esc(q.lpoNo) + (q.lpoDate ? ' (' + D.fmtDate(q.lpoDate) + ')' : '') : 'Not received yet'}</dd></div>
        <div class="detail-item"><dt>Requested Terms</dt><dd>${D.esc(q.paymentTerms || '—')}</dd></div>
        <div class="detail-item"><dt>Final LPO Terms</dt><dd>${D.esc(q.finalPaymentTerms || '—')}</dd></div>
        <div class="detail-item" style="grid-column:1/-1"><dt>Items &amp; Quotation Request Details</dt><dd>${D.esc(q.itemsSummary)}</dd></div>
        ${q.lpoRemarks ? `<div class="detail-item" style="grid-column:1/-1"><dt>Sales LPO Remarks</dt><dd>${D.esc(q.lpoRemarks)}</dd></div>` : ''}
        ${q.accountsNotes ? `<div class="detail-item" style="grid-column:1/-1"><dt>Accounts Notes</dt><dd>${D.esc(q.accountsNotes)}</dd></div>` : ''}
      </dl>
      ${u && u.role === 'admin' ? `<div class="row mt-16" style="justify-content:flex-end"><button type="button" class="btn-sm btn-red" onclick="IKAN_MGMT.deleteQuotation('${D.esc(q.id)}')">Delete Record</button></div>` : ''}
    `);
  }

  function deleteQuotation(qId) {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    if (!confirm('Delete this quotation/LPO record?')) return;
    const st = D.getState();
    st.quotations = (st.quotations || []).filter(x => x.id !== qId);
    D.saveState(`Deleted quotation ${qId}`, 'admin');
    document.getElementById('ikan-modal').close();
    S.toast('Record deleted.'); global.IKAN_APP.render();
  }

  // =========================================================
  // SECTION 40 — SALES PERFORMANCE DASHBOARD (Matches User Screenshot — ZERO SALARY)
  // =========================================================
  function renderSalesPerformance(ctx) {
    const st = D.getState();
    const isStaff = ctx.user.role === 'salesperson';
    const years = [...new Set([...(D.SUPPORTED_YEARS || ['2025', '2026', '2027', '2028', '2029', '2030']), ...Object.keys(st.salesData || {})])].sort();
    const yr = ctx.selectedYear || (years.includes('2026') ? '2026' : years[years.length - 1]);
    const period = ctx.salesPeriod || 'Full year';
    const emps = isStaff ? [D.getAllEmployees().find(e => e.id === ctx.user.id)] : D.getAllEmployees();
    const focusId = isStaff ? ctx.user.id : (ctx.salesEmp || D.getActiveEmployees()[0].id);
    const emp = D.getAllEmployees().find(e => e.id === focusId) || D.getActiveEmployees()[0];
    const m = D.getSalesMetrics(emp.id, yr, period);

    const maxBar = Math.max(1, ...m.rows.map(r => Math.max(Number(r.actual || 0), Number(r.target || 0))));

    // Team Comparison (Management only)
    const teamCompare = !isStaff ? D.getActiveEmployees().map(e => ({ emp: e, m: D.getSalesMetrics(e.id, yr, period) })) : [];

    return `
      <!-- Clean Filter Bar (Matching Previous IKAN Sales Performance Layout — No Salary!) -->
      <div class="card mb-16">
        <div class="between mb-12">
          <div class="row">
            ${S.avatarHtml(emp.id, 'avatar')}
            <div>
              <h2>Sales Performance · ${D.esc(emp.name.toUpperCase())}</h2>
              <small>${st.latestSalesUpdateDate ? `Latest accounts update: ${D.fmtDate(st.latestSalesUpdateDate)} · Totals calculated strictly from monthly actuals` : 'Awaiting Accounts Excel upload from /accounts/'}</small>
            </div>
          </div>
          <div class="row">
            ${!isStaff ? `
              <div class="field" style="margin:0">
                <label>Salesperson</label>
                <select onchange="IKAN_APP.setFilter('salesEmp', this.value)">
                  ${emps.map(e => `<option value="${e.id}" ${e.id === emp.id ? 'selected' : ''}>${D.esc(e.name.toUpperCase())}${e.archived ? ' (Archived)' : ''}</option>`).join('')}
                </select>
              </div>
            ` : ''}
            <div class="field" style="margin:0">
              <label>Year</label>
              <select onchange="IKAN_APP.setFilter('selectedYear', this.value)">
                ${years.map(y => `<option value="${y}" ${y === yr ? 'selected' : ''}>${y}</option>`).join('')}
              </select>
            </div>
            <div class="field" style="margin:0">
              <label>Sales period</label>
              <select onchange="IKAN_APP.setFilter('salesPeriod', this.value)">
                ${['Full year', 'Q1', 'Q2', 'Q3', 'Q4'].map(p => `<option value="${p}" ${p === period ? 'selected' : ''}>${p}</option>`).join('')}
              </select>
            </div>
          </div>
        </div>

        ${m.warnings.length ? `
          <div class="mb-12" style="background:var(--amber-100);border:1px solid #fcd34d;color:var(--amber-700);padding:9px 12px;border-radius:9px;font-size:12.5px">
            <strong>Accounting Discrepancy Notice:</strong> ${D.esc(m.warnings[0])}
          </div>
        ` : ''}

        <!-- 4 Clean KPI Cards (Target, Actual sales, Remaining, Achievement — ZERO SALARY) -->
        <div class="grid-4">
          <div class="kpi-card">
            <span class="kpi-label">Target</span>
            <span class="kpi-val" style="font-size:21px;color:var(--red-600)">${m.totalTarget !== null ? D.fmtAed(m.totalTarget) : 'Not Applicable'}</span>
            <span class="kpi-sub">${D.esc(period)} (${yr})</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Actual sales</span>
            <span class="kpi-val" style="font-size:21px;color:var(--navy-900)">${m.totalActual !== null ? D.fmtAed(m.totalActual) : 'Not Entered'}</span>
            <span class="kpi-sub">${m.recordedMonths} recorded month(s)</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">${m.aboveTarget > 0 ? 'Above target' : 'Remaining'}</span>
            <span class="kpi-val" style="font-size:21px;color:${m.aboveTarget > 0 ? 'var(--green-700)' : 'var(--red-600)'}">${m.aboveTarget > 0 ? '+' + D.fmtAed(m.aboveTarget) : (m.remaining !== null ? D.fmtAed(m.remaining) : '—')}</span>
            <span class="kpi-sub">${m.aboveTarget > 0 ? 'Target exceeded' : 'To reach target'}</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Achievement</span>
            <span class="kpi-val" style="font-size:24px;color:${m.achievement !== null && m.achievement >= 100 ? 'var(--green-700)' : 'var(--red-600)'}">${m.achievement !== null ? m.achievement.toFixed(2) + '%' : 'Not Applicable'}</span>
            <span class="kpi-sub">Actual / Target × 100</span>
          </div>
        </div>
      </div>

      <!-- Visual Monthly Chart -->
      <div class="card mb-16">
        <div class="between mb-12">
          <h3>Monthly Target vs. Actual Sales (${D.esc(emp.name)} · ${yr})</h3>
          <div class="row" style="font-size:12px"><span class="badge badge-slate">Light: Target</span><span class="badge badge-blue">Navy: Actual</span></div>
        </div>
        <div class="bar-chart">
          ${m.rows.map(r => {
            const tH = r.target ? Math.max(4, Math.round((r.target / maxBar) * 136)) : 0;
            const aH = r.actual !== null ? Math.max(4, Math.round((r.actual / maxBar) * 136)) : 0;
            return `
              <div class="bar-col" title="${r.monthFull}: Actual ${D.fmtAed(r.actual)} / Target ${D.fmtAed(r.target)}">
                <div class="bar-pair">
                  ${tH ? `<span class="bar-stick target" style="height:${tH}px"></span>` : ''}
                  ${r.actual !== null ? `<span class="bar-stick actual ${r.achievement >= 100 ? 'highlight' : ''}" style="height:${aH}px"></span>` : `<span class="bar-ne">NE</span>`}
                </div>
                <span class="bar-lbl">${r.month}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <!-- Monthly Sales Breakdown Table -->
      <div class="card mb-16">
        <div class="between mb-12">
          <h3>Monthly sales breakdown (${D.esc(emp.name.toUpperCase())} · ${yr})</h3>
          ${ctx.user.role === 'admin' ? `<button type="button" class="btn-sm btn-primary" onclick="IKAN_MGMT.openEditSalesModal('${D.esc(emp.id)}','${D.esc(yr)}')">Edit Sales / Targets</button>` : ''}
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Month</th><th>Sales (AED)</th><th>Monthly Target (AED)</th><th>Achievement (%)</th></tr></thead>
            <tbody>
              ${m.rows.map(r => `
                <tr>
                  <td><strong>${r.monthFull}</strong></td>
                  <td>${r.actual !== null ? `<strong>${D.fmtAed(r.actual)}</strong>` : '<span class="muted">Not Entered</span>'}</td>
                  <td>${r.target !== null ? D.fmtAed(r.target) : '<span class="muted">Not Applicable</span>'}</td>
                  <td>${r.achievement !== null ? `<span class="badge ${r.achievement >= 100 ? 'badge-green' : 'badge-blue'}">${r.achievement.toFixed(2)}%</span>` : '—'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      ${!isStaff ? `
        <div class="card">
          <h3 class="mb-12">Active Team Comparison (${yr} · ${D.esc(period)})</h3>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Salesperson</th><th>Months</th><th>Actual Sales (AED)</th><th>Target (AED)</th><th>Remaining (AED)</th><th>Achievement</th></tr></thead>
              <tbody>
                ${teamCompare.map(tc => `
                  <tr>
                    <td><div class="row" style="gap:8px">${S.avatarHtml(tc.emp.id, 'avatar-sm')}<strong>${D.esc(tc.emp.name)}</strong></div></td>
                    <td>${tc.m.recordedMonths}</td>
                    <td><strong>${D.fmtAed(tc.m.totalActual)}</strong></td>
                    <td>${tc.m.totalTarget !== null ? D.fmtAed(tc.m.totalTarget) : 'Not Applicable'}</td>
                    <td>${tc.m.remaining !== null ? D.fmtAed(tc.m.remaining) : '—'}</td>
                    <td>${tc.m.achievement !== null ? `<span class="badge ${tc.m.achievement >= 100 ? 'badge-green' : 'badge-blue'}">${tc.m.achievement.toFixed(2)}%</span>` : '—'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      ` : ''}
    `;
  }

  // =========================================================
  // SECTION 41 — TASK MANAGEMENT (Kanban)
  // =========================================================
  function renderTasksView(ctx) {
    const st = D.getState();
    const isStaff = ctx.user.role === 'salesperson';
    const canAssign = ctx.user.role === 'admin' || Boolean(ctx.user.canAssignTasks);
    const today = D.todayIso();
    const list = st.tasks.filter(t => isStaff ? t.salespersonId === ctx.user.id : true);

    const cols = ['Pending', 'In Progress', 'Completed'];

    return `
      ${canAssign ? `
        <form class="card mb-16" onsubmit="IKAN_MGMT.createTask(event)">
          <h2 class="mb-12">Assign New Task</h2>
          <div class="grid-form">
            <div class="field span-2"><label>Task Title / Description *</label><input name="title" required placeholder="e.g., Follow up material submittal with consultant"></div>
            <div class="field"><label>Assign To *</label><select name="salespersonId" required>${D.getActiveEmployees().map(e => `<option value="${e.id}">${D.esc(e.name)}</option>`).join('')}</select></div>
            <div class="field"><label>Priority</label><select name="priority"><option>High</option><option selected>Medium</option><option>Low</option></select></div>
            <div class="field"><label>Due Date *</label><input type="date" name="dueDate" required value="${D.todayIso()}"></div>
            <div class="field span-2"><label>Instructions / Customer</label><input name="instructions" placeholder="Optional instructions or linked customer"></div>
            <div class="field"><button type="submit" class="btn-primary" style="width:100%">Create Task</button></div>
          </div>
        </form>
      ` : ''}

      <div class="kanban">
        ${cols.map(col => {
          const items = list.filter(t => t.status === col);
          return `
            <div class="kanban-col">
              <div class="kanban-head"><span>${col}</span><span class="badge badge-slate">${items.length}</span></div>
              ${items.map(t => {
                const emp = D.getAllEmployees().find(e => e.id === t.salespersonId);
                const overdue = col !== 'Completed' && t.dueDate && t.dueDate < today;
                const canUpdate = isStaff || canAssign;
                return `
                  <div class="kanban-card">
                    <div class="between mb-12" style="margin-bottom:6px">
                      <span class="badge ${t.priority === 'High' ? 'badge-red' : (t.priority === 'Medium' ? 'badge-amber' : 'badge-slate')}">${D.esc(t.priority)}</span>
                      ${overdue ? '<span class="badge badge-red">Overdue</span>' : `<small>Due ${D.fmtDate(t.dueDate)}</small>`}
                    </div>
                    <strong style="display:block;margin-bottom:4px">${D.esc(t.title)}</strong>
                    ${t.instructions ? `<small style="display:block;margin-bottom:6px">${D.esc(t.instructions)}</small>` : ''}
                    <div class="between" style="border-top:1px solid #edf2f7;padding-top:8px;margin-top:6px">
                      <div class="row" style="gap:6px">${S.avatarHtml(t.salespersonId, 'avatar-sm')}<small><strong>${D.esc(emp ? emp.name : t.salespersonId)}</strong></small></div>
                      <div class="row" style="gap:5px">
                        ${canUpdate && col !== 'Completed' ? `
                          ${col === 'Pending' ? `<button type="button" class="btn-sm" onclick="IKAN_MGMT.updateTaskStatus('${t.id}','In Progress')">Start</button>` : ''}
                          <button type="button" class="btn-sm btn-green" onclick="IKAN_MGMT.updateTaskStatus('${t.id}','Completed')">Done</button>
                        ` : ''}
                        ${ctx.user.role === 'admin' ? `<button type="button" class="btn-sm" onclick="IKAN_MGMT.openEditTaskModal('${t.id}')">Edit</button><button type="button" class="btn-sm btn-red" onclick="IKAN_MGMT.deleteTask('${t.id}')">Del</button>` : ''}
                      </div>
                    </div>
                  </div>
                `;
              }).join('') || `<small class="muted">No ${col.toLowerCase()} tasks.</small>`}
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // =========================================================
  // SECTION 42 — SALES MEETING REVIEW
  // =========================================================
  function renderSalesMeetingReview(ctx) {
    const st = D.getState();
    const canConduct = ctx.user.role === 'admin' || Boolean(ctx.user.canConductReviews);
    const yr = ctx.selectedYear || '2026';

    return `
      ${canConduct ? `
        <form class="card mb-16" onsubmit="IKAN_MGMT.saveMeetingReview(event)">
          <div class="between mb-12">
            <div><h2>New Sales Meeting Review</h2><small>Automatically captures live attendance, visit counts &amp; sales achievement for the selected period</small></div>
          </div>
          <div class="grid-form">
            <div class="field"><label>Review Date *</label><input type="date" name="reviewDate" required value="${D.todayIso()}"></div>
            <div class="field"><label>Salesperson *</label><select name="salespersonId" required><option value="all">Full Sales Team</option>${D.getActiveEmployees().map(e => `<option value="${e.id}">${D.esc(e.name)}</option>`).join('')}</select></div>
            <div class="field"><label>Reporting Period</label><input type="text" name="period" value="Monthly Review · ${yr}"></div>
            <div class="field"><label>Next Review Date</label><input type="date" name="nextReviewDate"></div>
            <div class="field span-2"><label>Discussion Notes *</label><textarea name="notes" required placeholder="Pipeline progress, key client feedback, project submittals..."></textarea></div>
            <div class="field span-2"><label>Management Decisions &amp; Action Item</label><textarea name="actionItem" placeholder="Optional action item (check below to convert directly into an assigned task)"></textarea></div>
          </div>
          <div class="between mt-12">
            <label class="row" style="font-size:13px;cursor:pointer"><input type="checkbox" name="createTask" style="width:auto"> Convert Action Item into an Assigned Task automatically</label>
            <button type="submit" class="btn-primary">Save Review Record</button>
          </div>
        </form>
      ` : ''}

      <div class="card">
        <h2 class="mb-12">Sales Meeting Review History (${st.reviews.length})</h2>
        <div class="stack">
          ${st.reviews.map(r => `
            <div class="draft-card">
              <div class="between mb-12" style="margin-bottom:6px">
                <strong>${D.fmtDate(r.reviewDate)} · ${D.esc(r.scopeLabel)}</strong>
                <span class="badge badge-blue">${D.esc(r.period)}</span>
              </div>
              <small style="display:block;margin-bottom:6px">Auto Snapshot: ${D.esc(r.autoSnapshot)}</small>
              <p style="font-size:13.5px;margin-bottom:6px"><strong>Notes:</strong> ${D.esc(r.notes)}</p>
              ${r.actionItem ? `<p style="font-size:13.5px"><strong>Decisions / Action:</strong> ${D.esc(r.actionItem)}</p>` : ''}
              <div class="between">
                <small class="muted">Recorded by ${D.esc(r.conductedBy)}${r.nextReviewDate ? ' · Next review: ' + D.fmtDate(r.nextReviewDate) : ''}</small>
                ${ctx.user.role === 'admin' ? `<div class="row" style="gap:6px"><button type="button" class="btn-sm" onclick="IKAN_MGMT.openEditReviewModal('${D.esc(r.id)}')">Edit</button><button type="button" class="btn-sm btn-red" onclick="IKAN_MGMT.deleteReview('${D.esc(r.id)}')">Delete</button></div>` : ''}
              </div>
            </div>
          `).join('') || `<p class="muted">No sales meeting reviews recorded yet.</p>`}
        </div>
      </div>
    `;
  }

  // =========================================================
  // SECTION 43 — CLEAN AUTO-SCALING WIDE-SCREEN OFFICE TV DISPLAY
  // (ZERO privacy disclaimers, ZERO resolution labels, ZERO phone/email/salary/Admin)
  // =========================================================
  let TV_ROTATE_TIMER = null;
  let TV_CLOCK_TIMER = null;
  let TV_PAUSED = false;
  let TV_SLIDE = 0;

  function stopTvTimers() {
    if (TV_ROTATE_TIMER) { clearInterval(TV_ROTATE_TIMER); TV_ROTATE_TIMER = null; }
    if (TV_CLOCK_TIMER) { clearInterval(TV_CLOCK_TIMER); TV_CLOCK_TIMER = null; }
  }

  function startTvTimers() {
    stopTvTimers();
    const sec = Math.max(8, Number(D.getState().settings.tvRotationSeconds || 20));
    TV_CLOCK_TIMER = setInterval(() => {
      const el = document.getElementById('tv-live-clock');
      if (el) el.textContent = D.nowTimeHms();
    }, 1000);
    TV_ROTATE_TIMER = setInterval(() => {
      if (!TV_PAUSED && global.IKAN_APP && global.IKAN_APP.getPage() === 'tv') {
        TV_SLIDE = (TV_SLIDE + 1) % 2;
        global.IKAN_APP.render();
      }
    }, sec * 1000);
  }

  function renderTvDisplay(ctx) {
    startTvTimers();
    const st = D.getState();
    const emps = D.getActiveEmployees();
    const today = D.todayIso();
    const yr = '2026';

    let inOffice = 0, inField = 0, onLeave = 0, done = 0;
    let teamActual = 0, teamTarget = 0;
    const cards = emps.map(emp => {
      const status = D.getEmployeeStatus(emp.id);
      if (status.code === 'office') inOffice++;
      else if (status.code === 'field') inField++;
      else if (status.code === 'leave') onLeave++;
      else if (status.code === 'done') done++;

      const mToday = st.visits.filter(v => v.salespersonId === emp.id && v.date === today).length;
      const s = D.getSalesMetrics(emp.id, yr, 'Full year');
      if (s.totalActual !== null) teamActual += s.totalActual;
      if (s.totalTarget !== null) teamTarget += s.totalTarget;
      return { emp, status, mToday, sales: s };
    });

    const todayMeetingsTotal = st.visits.filter(v => !v.archivedEmployee && v.date === today).length;
    const teamAchPct = teamTarget > 0 ? ((teamActual / teamTarget) * 100).toFixed(1) + '%' : '—';
    const upcomingLeave = st.leaveRequests.filter(r => r.status === 'Approved' && r.endDate >= today).sort((a, b) => a.startDate.localeCompare(b.startDate)).slice(0, 4);

    return `
      <div class="tv-screen">
        <!-- Top Header -->
        <div class="between">
          <div class="row" style="gap:16px">
            <div class="logo-box">${S.logoHtml(34)}</div>
            <div>
              <h1 style="font-size:clamp(22px,2.2vw,36px)">IKAN Sales Team Overview</h1>
              <small style="font-size:clamp(13px,1vw,17px)">${D.fmtDateFull(today)}</small>
            </div>
          </div>
          <div class="row" style="gap:16px">
            <div style="text-align:right">
              <div id="tv-live-clock" style="font-size:clamp(26px,2.8vw,44px);font-weight:800;font-variant-numeric:tabular-nums;letter-spacing:1px">${D.nowTimeHms()}</div>
              <small>UAE Time</small>
            </div>
            <div class="row no-print" style="gap:8px">
              ${ctx.user.role === 'admin' ? `<button type="button" class="topbar-btn" onclick="IKAN_MGMT.openEditTvModal()">Edit TV</button>` : ''}
              <button type="button" class="topbar-btn" onclick="IKAN_MGMT.toggleTvPause()">${TV_PAUSED ? 'Resume' : 'Pause'}</button>
              <button type="button" class="topbar-btn" onclick="document.documentElement.requestFullscreen && document.documentElement.requestFullscreen()">Fullscreen</button>
              ${D.PORTAL_MODE !== 'tv' ? `<button type="button" class="topbar-btn" onclick="IKAN_APP.nav('overview')">Exit TV</button>` : `<button type="button" class="topbar-btn" onclick="IKAN_APP.logout()">Sign Out</button>`}
            </div>
          </div>
        </div>

        <!-- KPI Strip -->
        <div class="grid-4" style="gap:clamp(12px,1.4vw,24px)">
          <div class="tv-card"><small style="text-transform:uppercase;letter-spacing:1px">In Office</small><div class="tv-kpi" style="color:#4ade80">${inOffice}</div></div>
          <div class="tv-card"><small style="text-transform:uppercase;letter-spacing:1px">In Field</small><div class="tv-kpi" style="color:#60a5fa">${inField}</div></div>
          <div class="tv-card"><small style="text-transform:uppercase;letter-spacing:1px">Today’s Meetings</small><div class="tv-kpi">${todayMeetingsTotal}</div></div>
          <div class="tv-card"><small style="text-transform:uppercase;letter-spacing:1px">Team Sales (${yr})</small><div class="tv-kpi" style="color:#f87171">${teamAchPct}</div></div>
        </div>

        <!-- Rotating Main Board -->
        ${TV_SLIDE === 0 ? `
          <div class="grid-3" style="gap:clamp(14px,1.6vw,28px);flex:1;align-items:stretch">
            ${cards.map(c => {
              const totalEmpVisits = st.visits.filter(v => v.salespersonId === c.emp.id && (v.date || '').startsWith(yr)).length;
              return `
              <div class="tv-card" style="display:flex;flex-direction:column;justify-content:space-between;gap:20px">
                <div class="between">
                  <div class="row" style="gap:14px">
                    ${S.avatarHtml(c.emp.id, 'avatar-lg')}
                    <div>
                      <h2 style="font-size:clamp(22px,2vw,34px)">${D.esc(c.emp.name)}</h2>
                      <span class="badge ${c.status.badge}" style="margin-top:6px;font-size:13px;padding:4px 11px"><span class="dot ${c.status.dot}"></span>${D.esc(c.status.label)}</span>
                    </div>
                  </div>
                </div>

                <div class="grid-2" style="gap:12px">
                  <div style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.08);border-radius:12px;padding:14px 16px">
                    <small style="display:block;text-transform:uppercase;letter-spacing:0.6px">Today’s Visits</small>
                    <strong style="font-size:clamp(26px,2.4vw,42px);color:#fff">${c.mToday}</strong>
                  </div>
                  <div style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.08);border-radius:12px;padding:14px 16px">
                    <small style="display:block;text-transform:uppercase;letter-spacing:0.6px">${yr} Total Visits</small>
                    <strong style="font-size:clamp(26px,2.4vw,42px);color:#93c5fd">${totalEmpVisits}</strong>
                  </div>
                </div>

                <div>
                  <div class="between" style="margin-bottom:8px">
                    <small style="font-size:clamp(13px,1vw,16px)">${yr} Sales Achievement</small>
                    <strong style="font-size:clamp(22px,1.9vw,32px);color:#fff">${c.sales.achievement !== null ? c.sales.achievement.toFixed(1) + '%' : '—'}</strong>
                  </div>
                  <div class="progress" style="height:14px;background:rgba(255,255,255,0.12)">
                    <div class="progress-fill ${c.sales.achievement >= 100 ? 'green' : 'red'}" style="width:${Math.min(100, Math.round(c.sales.achievement || 0))}%"></div>
                  </div>
                  <div class="between" style="margin-top:8px">
                    <small>${c.sales.totalActual !== null ? D.fmtAed(c.sales.totalActual) : 'Awaiting upload'}</small>
                    <small>${c.sales.totalTarget !== null ? 'Target: ' + D.fmtAed(c.sales.totalTarget) : ''}</small>
                  </div>
                </div>
              </div>
              `;
            }).join('')}
          </div>
        ` : `
          <div class="grid-2" style="gap:clamp(14px,1.6vw,28px);flex:1">
            <div class="tv-card">
              <h2 style="font-size:clamp(18px,1.5vw,26px);margin-bottom:16px">Sales Achievement (${yr})</h2>
              <div class="stack" style="gap:16px">
                ${cards.map(c => `
                  <div>
                    <div class="between" style="margin-bottom:6px">
                      <div class="row">${S.avatarHtml(c.emp.id, 'avatar-sm')}<strong>${D.esc(c.emp.name)}</strong></div>
                      <strong>${c.sales.achievement !== null ? c.sales.achievement.toFixed(1) + '%' : '—'}</strong>
                    </div>
                    <div class="progress" style="height:11px;background:rgba(255,255,255,0.12)">
                      <div class="progress-fill ${c.sales.achievement >= 100 ? 'green' : ''}" style="width:${Math.min(100, Math.round(c.sales.achievement || 0))}%"></div>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
            <div class="tv-card">
              <h2 style="font-size:clamp(18px,1.5vw,26px);margin-bottom:16px">Upcoming Approved Vacations</h2>
              ${upcomingLeave.length ? upcomingLeave.map(r => {
                const emp = D.getAllEmployees().find(e => e.id === r.salespersonId);
                return `<div class="between" style="padding:12px 0;border-bottom:1px solid rgba(255,255,255,0.1)"><div class="row">${S.avatarHtml(r.salespersonId, 'avatar-sm')}<strong>${D.esc(emp ? emp.name : r.salespersonId)}</strong></div><span>${D.fmtDate(r.startDate)} – ${D.fmtDate(r.endDate)} (${r.days}d)</span></div>`;
              }).join('') : `<p style="color:#9eb7d0;font-size:16px;padding-top:16px">All team members scheduled on duty.</p>`}
            </div>
          </div>
        `}

        <!-- Clean Slide Indicators -->
        <div class="between">
          <small>${st.latestSalesUpdateDate ? 'Sales updated ' + D.fmtDate(st.latestSalesUpdateDate) : 'IKAN Centralized Dashboard'} · ${onLeave} on leave · ${done} completed</small>
          <div class="tv-dots">
            <button type="button" class="tv-dot ${TV_SLIDE === 0 ? 'active' : ''}" onclick="IKAN_MGMT.setTvSlide(0)" aria-label="Slide 1"></button>
            <button type="button" class="tv-dot ${TV_SLIDE === 1 ? 'active' : ''}" onclick="IKAN_MGMT.setTvSlide(1)" aria-label="Slide 2"></button>
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================
  // SECTION 47 — HIDDEN ADMIN SETTINGS (Strictly role === 'admin')
  // =========================================================
  function renderAdminSettings(ctx) {
    if (ctx.user.role !== 'admin') return `<div class="card"><p class="muted">Authorized administrator access required.</p></div>`;
    const st = D.getState();
    const tab = ctx.adminTab || 'cloud';

    return `
      <div class="seg-tabs mb-16">
        ${[['cloud', 'Cloud Sync & Backup'], ['geofence', 'Office Geofence & Shift'], ['employees', 'Employees & Aliases'], ['leave', 'HR Leave Balances'], ['dropdowns', 'Company & Meeting Types'], ['passwords', 'Passwords & Audit']].map(([k, lbl]) => `
          <button type="button" class="${tab === k ? 'active' : ''}" onclick="IKAN_APP.setFilter('adminTab','${k}')">${lbl}</button>
        `).join('')}
      </div>

      ${tab === 'cloud' ? `
        <form class="card mb-16" onsubmit="IKAN_MGMT.saveCloudConfig(event)">
          <h2 class="mb-12">Google Sheets / Apps Script Central Database</h2>
          <div class="field">
            <label>Apps Script Web App URL (/exec)</label>
            <input name="appsScriptUrl" value="${D.esc(st.settings.appsScriptUrl || '')}" placeholder="https://script.google.com/macros/s/.../exec">
          </div>
          <div class="row mt-12">
            <button type="submit" class="btn-primary">Save Cloud URL</button>
            <button type="button" class="btn-green" onclick="IKAN_MGMT.manualCloudPush()">Push Local → Cloud</button>
            <button type="button" onclick="IKAN_MGMT.manualCloudPull()">Pull Cloud → Local</button>
            <button type="button" onclick="IKAN_MGMT.downloadBackupJson()">Export JSON Backup</button>
            <label class="btn-sm" style="border:1px solid var(--border);background:#fff;cursor:pointer;display:inline-flex;align-items:center">Import JSON Backup<input type="file" accept=".json" style="display:none" onchange="IKAN_MGMT.importBackupJson(this.files[0])"></label>
            <button type="button" class="btn-red" onclick="IKAN_MGMT.adminClearTestData()">🧹 Clear Test Data (Keep Visit Reports)</button>
          </div>
          <small style="display:block;margin-top:10px">Last sync: <strong>${D.esc(st.lastSyncAt || 'Not synced yet')}</strong>${st.lastSyncError ? ' · ' + D.esc(st.lastSyncError) : ''}</small>
        </form>
      ` : ''}

      ${tab === 'geofence' ? `
        <form class="card" onsubmit="IKAN_MGMT.saveGeofenceConfig(event)">
          <h2 class="mb-12">Office Geofence, Shift &amp; GPS Retention</h2>
          <div class="grid-form">
            <div class="field"><label>Office Latitude</label><input name="officeLat" type="number" step="any" value="${st.settings.officeLat}"></div>
            <div class="field"><label>Office Longitude</label><input name="officeLng" type="number" step="any" value="${st.settings.officeLng}"></div>
            <div class="field"><label>Geofence Radius (m)</label><input name="geofenceRadiusM" type="number" value="${st.settings.geofenceRadiusM}"></div>
            <div class="field"><label>GPS Accuracy Threshold (m)</label><input name="gpsAccuracyThresholdM" type="number" value="${st.settings.gpsAccuracyThresholdM}"></div>
            <div class="field"><label>Shift Start</label><input name="shiftStart" value="${D.esc(st.settings.shiftStart)}"></div>
            <div class="field"><label>Shift End</label><input name="shiftEnd" value="${D.esc(st.settings.shiftEnd)}"></div>
            <div class="field"><label>Morning Grace (mins)</label><input name="graceMinutes" type="number" value="${st.settings.graceMinutes}"></div>
            <div class="field"><label>GPS Retention (days)</label><input name="gpsRetentionDays" type="number" value="${st.settings.gpsRetentionDays}"></div>
          </div>
          <button type="submit" class="btn-primary mt-12">Save Policy Settings</button>
        </form>
      ` : ''}

      ${tab === 'employees' ? `
        <div class="card mb-16">
          <h2 class="mb-12">Employee Profiles, Photos &amp; Excel Sheet Aliases</h2>
          <div class="table-wrap mb-16">
            <table>
              <thead><tr><th>Employee</th><th>Email</th><th>Joining Date</th><th>Status</th><th>Excel Aliases</th><th>Action</th></tr></thead>
              <tbody>
                ${st.employees.map(e => `
                  <tr>
                    <td><div class="row" style="gap:7px">${S.avatarHtml(e.id, 'avatar-sm')}<strong>${D.esc(e.name)}</strong></div></td>
                    <td>${D.esc(e.email)}</td>
                    <td>${D.fmtDate(e.joiningDate)}</td>
                    <td><span class="badge ${e.active !== false && !e.archived ? 'badge-green' : 'badge-slate'}">${e.active !== false && !e.archived ? 'Active' : 'Archived'}</span></td>
                    <td><code>${D.esc((e.aliases || []).join(', '))}</code></td>
                    <td><button type="button" class="btn-sm btn-primary" onclick="IKAN_MGMT.openEditEmployeeModal('${D.esc(e.id)}')">Edit / Photo</button></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          <form onsubmit="IKAN_MGMT.addNewEmployee(event)">
            <h3 class="mb-12">Add New Sales Employee</h3>
            <div class="grid-form">
              <div class="field"><label>Name *</label><input name="name" required></div>
              <div class="field"><label>Email *</label><input name="email" type="email" required></div>
              <div class="field"><label>Joining Date</label><input name="joiningDate" type="date" value="${D.todayIso()}"></div>
              <div class="field"><button type="submit" class="btn-primary" style="width:100%">Add Employee</button></div>
            </div>
          </form>
        </div>
      ` : ''}

      ${tab === 'leave' ? `
        <form class="card" onsubmit="IKAN_MGMT.saveLeaveBalances(event)">
          <h2 class="mb-12">HR Opening Leave Balances</h2>
          <div class="grid-3">
            ${D.getActiveEmployees().map(e => {
              const b = st.leaveBalances[e.id] || { entitlement: 30, carryForward: 0, usedOpening: 0, hrConfirmed: false };
              return `
                <div class="draft-card">
                  <strong style="display:block;margin-bottom:8px">${D.esc(e.name)}</strong>
                  <div class="field"><label>Annual Entitlement</label><input type="number" name="ent_${e.id}" value="${b.entitlement}"></div>
                  <div class="field"><label>Carry-Forward (max 15)</label><input type="number" max="15" name="cf_${e.id}" value="${b.carryForward}"></div>
                  <div class="field"><label>Already Used</label><input type="number" name="used_${e.id}" value="${b.usedOpening}"></div>
                </div>
              `;
            }).join('')}
          </div>
          <button type="submit" class="btn-primary mt-12">Confirm HR Leave Balances</button>
        </form>
      ` : ''}

      ${tab === 'dropdowns' ? `
        <form class="card mb-16" onsubmit="IKAN_MGMT.saveCompanyTypes(event)">
          <h2 class="mb-12">Configurable Company Types (One per line)</h2>
          <textarea name="companyTypes" style="min-height:160px">${D.esc((st.settings.companyTypes || []).join('\n'))}</textarea>
          <button type="submit" class="btn-primary mt-12">Save Company Types</button>
        </form>
        <form class="card" onsubmit="IKAN_MGMT.saveMeetingTypes(event)">
          <h2 class="mb-12">Configurable Meeting Types by Category (One per line)</h2>
          <div class="grid-2">
            ${(st.settings.meetingCategories || []).map((g, idx) => `
              <div class="field">
                <label>${D.esc(g.group)}</label>
                <textarea name="mtg_grp_${idx}" style="min-height:110px">${D.esc((g.items || []).join('\n'))}</textarea>
              </div>
            `).join('')}
          </div>
          <button type="submit" class="btn-primary mt-12">Save Meeting Types</button>
        </form>
      ` : ''}

      ${tab === 'passwords' ? `
        <form class="card mb-16" onsubmit="IKAN_MGMT.savePasswordChange(event)">
          <h2 class="mb-12">Update Account Password</h2>
          <div class="grid-3">
            <div class="field"><label>Account</label><select name="acct">${Object.keys(st.passwords).map(k => `<option value="${k}">${k === 'ikan_sysadmin' ? 'Administrator (Hidden)' : k}</option>`).join('')}</select></div>
            <div class="field"><label>New Password *</label><input type="password" name="newPw" required minlength="4"></div>
            <div class="field"><label>&nbsp;</label><button type="submit" class="btn-primary" style="width:100%">Update Password</button></div>
          </div>
        </form>
        <div class="card">
          <h2 class="mb-12">Audit History (${st.auditLog.length})</h2>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Timestamp</th><th>Actor</th><th>Action</th></tr></thead>
              <tbody>
                ${st.auditLog.slice(0, 50).map(a => `<tr><td>${D.esc(a.at)}</td><td><strong>${D.esc(a.actor)}</strong></td><td>${D.esc(a.action)}</td></tr>`).join('') || `<tr><td colspan="3" class="muted">No audit entries yet.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      ` : ''}
    `;
  }

  // =========================================================
  // MANAGEMENT ACTIONS & EXPORTS
  // =========================================================
  function openEmployeeProfile(empId) {
    global.IKAN_APP.setFilter('selectedPerson', empId, true);
    global.IKAN_APP.nav('profiles');
  }

  function openPersonalAbsenceModal(attId) {
    S.openModal('Log Verified Personal Absence (Section 20)', `
      <form onsubmit="IKAN_MGMT.submitPersonalAbsence(event,'${attId}')">
        <div class="grid-2">
          <div class="field"><label>Duration (minutes) *</label><input type="number" name="durationMins" required min="5" value="60"></div>
          <div class="field"><label>Reason *</label><input name="reason" required placeholder="e.g., Personal home visit"></div>
        </div>
        <div class="field"><label>Employee Explanation</label><input name="explanation" placeholder="Employee note or context"></div>
        <button type="submit" class="btn-primary">Submit for Approval</button>
      </form>
    `);
  }

  function submitPersonalAbsence(e, attId) {
    e.preventDefault();
    const u = global.IKAN_APP.getUser();
    const att = D.getState().attendance.find(a => a.id === attId);
    if (!att) return;
    const fd = Object.fromEntries(new FormData(e.target).entries());
    att.personalDeductions = att.personalDeductions || [];
    att.personalDeductions.push({ id: D.uid('pad'), durationMins: Number(fd.durationMins), reason: fd.reason.trim(), explanation: (fd.explanation || '').trim(), status: 'Pending', approvedBy: '', approvedAt: '' });
    D.saveState(`Personal absence adjustment (${fd.durationMins}m) logged for verification`, u.role === 'admin' ? 'admin' : u.name);
    document.getElementById('ikan-modal').close();
    S.toast('Personal absence adjustment recorded.');
    global.IKAN_APP.render();
  }

  function decidePersonalAbsence(attId, padId, decision) {
    const u = global.IKAN_APP.getUser();
    if (!u || (u.role !== 'admin' && !u.canApproveAttendance)) return S.toast('Not permitted.', true);
    const att = D.getState().attendance.find(a => a.id === attId);
    const rec = att && (att.personalDeductions || []).find(p => p.id === padId);
    if (!rec) return;
    rec.status = decision;
    rec.approvedBy = u.role === 'admin' ? 'Administrator' : u.name;
    rec.approvedAt = D.nowTimeHm() + ' UAE';
    att.events.push({ time: D.nowTimeHm(), label: `Personal absence (${rec.durationMins}m) ${decision}`, mode: 'CORRECTION', durationMins: rec.durationMins, status: decision });
    D.saveState(`Personal absence ${decision} (${rec.durationMins}m)`, u.role === 'admin' ? 'admin' : u.name);
    S.toast(`Personal absence ${decision.toLowerCase()}.`);
    global.IKAN_APP.render();
  }

  function convertVisitToTask(recordId) {
    const u = global.IKAN_APP.getUser();
    const v = D.getState().visits.find(x => x.recordId === recordId);
    if (!v || !u) return;
    D.getState().tasks.unshift({
      id: D.uid('tsk'), salespersonId: v.salespersonId, title: `Follow-up: ${v.companyName} (${v.personName || v.meetingType})`,
      priority: 'High', dueDate: D.todayIso(), instructions: v.remarks || v.description, status: 'Pending', createdAt: new Date().toISOString()
    });
    D.addNotification('salesperson', v.salespersonId, `New follow-up task assigned for ${v.companyName}`);
    D.saveState(`Converted visit (${v.companyName}) into task`, u.role === 'admin' ? 'admin' : u.name);
    document.getElementById('ikan-modal').close();
    S.toast(`Task created for ${v.salespersonName}!`);
    global.IKAN_APP.nav('tasks');
  }

  function createTask(e) {
    e.preventDefault();
    const u = global.IKAN_APP.getUser();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    D.getState().tasks.unshift({ id: D.uid('tsk'), salespersonId: fd.salespersonId, title: fd.title.trim(), priority: fd.priority, dueDate: fd.dueDate, instructions: (fd.instructions || '').trim(), status: 'Pending', createdAt: new Date().toISOString() });
    D.addNotification('salesperson', fd.salespersonId, `New task assigned: ${fd.title.trim()}`);
    D.saveState(`Task assigned: ${fd.title.trim()}`, u.role === 'admin' ? 'admin' : u.name);
    S.toast('Task assigned.');
    global.IKAN_APP.render();
  }

  function updateTaskStatus(id, status) {
    const u = global.IKAN_APP.getUser();
    const t = D.getState().tasks.find(x => x.id === id);
    if (!t) return;
    t.status = status;
    D.saveState(`Task "${t.title}" marked ${status}`, u.role === 'admin' ? 'admin' : u.name);
    S.toast(`Task marked ${status}.`);
    global.IKAN_APP.render();
  }

  function saveMeetingReview(e) {
    e.preventDefault();
    const u = global.IKAN_APP.getUser();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const st = D.getState();
    const emp = fd.salespersonId === 'all' ? null : D.getAllEmployees().find(x => x.id === fd.salespersonId);
    const visitsCount = st.visits.filter(v => !v.archivedEmployee && (!emp || v.salespersonId === emp.id)).length;
    const autoSnapshot = `${visitsCount} active visits recorded · Latest sales sync: ${st.latestSalesUpdateDate || 'Pending'}`;
    st.reviews.unshift({
      id: D.uid('rev'), reviewDate: fd.reviewDate, scopeLabel: emp ? emp.name : 'Full Sales Team',
      period: fd.period, nextReviewDate: fd.nextReviewDate || '', notes: fd.notes.trim(), actionItem: (fd.actionItem || '').trim(),
      autoSnapshot, conductedBy: u.role === 'admin' ? 'Administrator' : u.name
    });
    if (fd.createTask && fd.actionItem && emp) {
      st.tasks.unshift({ id: D.uid('tsk'), salespersonId: emp.id, title: fd.actionItem.trim(), priority: 'High', dueDate: fd.nextReviewDate || D.todayIso(), instructions: 'Created from Sales Meeting Review', status: 'Pending', createdAt: new Date().toISOString() });
    }
    D.saveState(`Sales meeting review recorded (${emp ? emp.name : 'Team'})`, u.role === 'admin' ? 'admin' : u.name);
    S.toast('Sales meeting review saved.');
    global.IKAN_APP.render();
  }

  function downloadFile(filename, mime, content) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: mime }));
    a.download = filename;
    a.click();
  }

  function exportVisitsCsv() {
    const list = getFilteredVisits(global.IKAN_APP.getCtx());
    const head = ['Date', 'Salesperson', 'Company', 'Company Type', 'Contact', 'Designation', 'Phone', 'Email', 'Meeting Type', 'Channel', 'Description', 'Remarks', 'Google Maps'];
    const rows = [head, ...list.map(v => [v.date, v.salespersonName, v.companyName, v.companyType, v.personName, v.designation, `${v.countryCode} ${v.contactNumber}`.trim(), v.emailId, v.meetingType, v.channel, v.description, v.remarks, v.googleMapsLink])];
    const csv = rows.map(r => r.map(c => `"${String(c || '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    downloadFile(`IKAN-Visit-Reports-${D.todayIso()}.csv`, 'text/csv;charset=utf-8;', csv);
  }

  function exportVisitsExcel() {
    const list = getFilteredVisits(global.IKAN_APP.getCtx());
    if (global.XLSX) {
      const ws = global.XLSX.utils.json_to_sheet(list.map(v => ({ Date: v.date, Salesperson: v.salespersonName, Company: v.companyName, CompanyType: v.companyType, Contact: v.personName, MeetingType: v.meetingType, Channel: v.channel, Description: v.description, Remarks: v.remarks })));
      const wb = global.XLSX.utils.book_new();
      global.XLSX.utils.book_append_sheet(wb, ws, 'Visit Reports');
      global.XLSX.writeFile(wb, `IKAN-Visit-Reports-${D.todayIso()}.xlsx`);
    } else exportVisitsCsv();
  }

  function exportAttendanceCsv() {
    const rows = [['Date', 'Employee', 'Start', 'End', 'Late (min)', 'Office (min)', 'Outside (min)', 'Credited (min)'], ...D.getState().attendance.map(a => {
      const s = D.computeAttendanceSummary(a);
      return [a.date, a.salespersonId, a.startTime, a.endTime || '', a.lateMinutes || 0, s.office, s.outside, s.credited];
    })];
    downloadFile(`IKAN-Attendance-${D.todayIso()}.csv`, 'text/csv;charset=utf-8;', rows.map(r => r.join(',')).join('\r\n'));
  }

  function toggleTvPause() { TV_PAUSED = !TV_PAUSED; global.IKAN_APP.render(); }
  function setTvSlide(i) { TV_SLIDE = i; global.IKAN_APP.render(); }

  // Admin Settings Actions
  function saveCloudConfig(e) { e.preventDefault(); D.getState().settings.appsScriptUrl = e.target.elements.appsScriptUrl.value.trim(); D.saveState('Updated Cloud Sync URL', 'admin'); S.toast('Cloud URL saved.'); global.IKAN_APP.render(); }
  async function manualCloudPush() { const r = await D.pushSyncPayload(true); S.toast(r.message, !r.ok); global.IKAN_APP.render(); }
  async function manualCloudPull() { const r = await D.pullSyncPayload(false); S.toast(r.message, !r.ok); global.IKAN_APP.render(); }
  function downloadBackupJson() { downloadFile(`IKAN-Central-Backup-${D.todayIso()}.json`, 'application/json', JSON.stringify(D.getState(), null, 2)); }
  function saveGeofenceConfig(e) {
    e.preventDefault();
    const s = D.getState().settings, f = e.target.elements;
    s.officeLat = Number(f.officeLat.value); s.officeLng = Number(f.officeLng.value); s.geofenceRadiusM = Number(f.geofenceRadiusM.value);
    s.gpsAccuracyThresholdM = Number(f.gpsAccuracyThresholdM.value); s.shiftStart = f.shiftStart.value; s.shiftEnd = f.shiftEnd.value;
    s.graceMinutes = Number(f.graceMinutes.value); s.gpsRetentionDays = Number(f.gpsRetentionDays.value);
    D.saveState('Updated geofence & shift policy', 'admin'); S.toast('Policy settings saved.'); global.IKAN_APP.render();
  }
  function addNewEmployee(e) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const id = fd.name.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!id) return;
    const st = D.getState();
    st.employees.push({ id, name: fd.name.trim(), email: fd.email.trim(), joiningDate: fd.joiningDate || D.todayIso(), department: 'Sales Department', active: true, aliases: [id] });
    st.passwords[id] = 'ikan123';
    st.leaveBalances[id] = { entitlement: 30, carryForward: 0, usedOpening: 0, hrConfirmed: false };
    D.saveState(`Added employee ${fd.name.trim()}`, 'admin'); S.toast(`Added ${fd.name.trim()} (initial password: ikan123).`); global.IKAN_APP.render();
  }
  function saveLeaveBalances(e) {
    e.preventDefault();
    const st = D.getState(), f = e.target.elements;
    D.getActiveEmployees().forEach(emp => {
      st.leaveBalances[emp.id] = { entitlement: Number(f['ent_' + emp.id].value || 30), carryForward: Math.min(15, Number(f['cf_' + emp.id].value || 0)), usedOpening: Number(f['used_' + emp.id].value || 0), hrConfirmed: true };
    });
    D.saveState('Confirmed HR opening leave balances', 'admin'); S.toast('HR leave balances confirmed.'); global.IKAN_APP.render();
  }
  function saveCompanyTypes(e) {
    e.preventDefault();
    const lines = e.target.elements.companyTypes.value.split('\n').map(x => x.trim()).filter(Boolean);
    if (lines.length) { D.getState().settings.companyTypes = lines; D.saveState('Updated company types list', 'admin'); S.toast('Company types updated.'); }
  }
  function saveMeetingTypes(e) {
    e.preventDefault();
    const cats = D.getState().settings.meetingCategories || [];
    cats.forEach((g, idx) => {
      const el = e.target.elements['mtg_grp_' + idx];
      if (el) { const lines = el.value.split('\n').map(x => x.trim()).filter(Boolean); if (lines.length) g.items = lines; }
    });
    D.saveState('Updated meeting types categories', 'admin'); S.toast('Meeting types updated.');
  }

  // Full Hidden Admin Edit Modals (Employees + Photo, Visits, Attendance, Customers, Sales, Tasks)
  let TEMP_PHOTO_B64 = '';
  function handleAdminPhotoPick(input) {
    const f = input.files && input.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = 180; c.height = 180;
        const ctx2 = c.getContext('2d');
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2, sy = Math.max(0, (img.height - side) * 0.22);
        ctx2.drawImage(img, sx, sy, side, side, 0, 0, 180, 180);
        TEMP_PHOTO_B64 = c.toDataURL('image/jpeg', 0.84);
        const prev = document.getElementById('adm-photo-preview');
        if (prev) prev.src = TEMP_PHOTO_B64;
        S.toast('New photo ready — click Save Employee.');
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(f);
  }

  function openEditEmployeeModal(empId) {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const e = D.getAllEmployees().find(x => x.id === empId);
    if (!e) return;
    TEMP_PHOTO_B64 = '';
    const curSrc = e.customPhoto || (D.ASSETS && D.ASSETS['photo_' + e.id]) || '';
    S.openModal(`Edit Employee · ${e.name}`, `
      <form onsubmit="IKAN_MGMT.saveEditedEmployee(event,'${D.esc(e.id)}')">
        <div class="row mb-16">
          ${curSrc ? `<img id="adm-photo-preview" class="avatar avatar-lg" src="${curSrc}" alt="${D.esc(e.name)}">` : ''}
          <div class="field" style="margin:0;flex:1"><label>Upload / Replace Photo</label><input type="file" accept="image/*" onchange="IKAN_MGMT.handleAdminPhotoPick(this)"></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Name *</label><input name="name" required value="${D.esc(e.name)}"></div>
          <div class="field"><label>Email *</label><input name="email" type="email" required value="${D.esc(e.email)}"></div>
          <div class="field"><label>Joining Date</label><input name="joiningDate" type="date" value="${D.esc(e.joiningDate || '')}"></div>
          <div class="field"><label>Status</label><select name="status"><option value="active" ${e.active !== false && !e.archived ? 'selected' : ''}>Active</option><option value="archived" ${e.active === false || e.archived ? 'selected' : ''}>Inactive / Archived</option></select></div>
        </div>
        <div class="field"><label>Excel Sheet Aliases (comma separated)</label><input name="aliases" value="${D.esc((e.aliases || []).join(', '))}"></div>
        <button type="submit" class="btn-primary">Save Employee Changes</button>
      </form>
    `);
  }

  function saveEditedEmployee(e, empId) {
    e.preventDefault();
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const emp = D.getAllEmployees().find(x => x.id === empId);
    if (!emp) return;
    const fd = Object.fromEntries(new FormData(e.target).entries());
    emp.name = fd.name.trim();
    emp.email = fd.email.trim();
    emp.joiningDate = fd.joiningDate || emp.joiningDate;
    emp.active = fd.status === 'active';
    emp.archived = fd.status !== 'active';
    emp.aliases = fd.aliases.split(',').map(x => x.trim()).filter(Boolean);
    if (TEMP_PHOTO_B64) { emp.customPhoto = TEMP_PHOTO_B64; TEMP_PHOTO_B64 = ''; }
    D.saveState(`Edited employee profile: ${emp.name}`, 'admin');
    document.getElementById('ikan-modal').close();
    S.toast(`Saved changes for ${emp.name}.`);
    global.IKAN_APP.render();
  }

  function openEditVisitModal(recordId) {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const st = D.getState();
    const isNew = !recordId;
    const v = isNew ? {
      recordId: '', date: D.todayIso(), salespersonId: D.getActiveEmployees()[0].id,
      companyName: '', companyType: '', personName: '', designation: '',
      contactNumber: '', emailId: '', latitude: '', longitude: '',
      meetingType: 'Existing Customer Meeting', description: '', attachmentNote: '', remarks: ''
    } : st.visits.find(x => x.recordId === recordId);
    if (!v) return;
    S.openModal(isNew ? 'Add Visit Report (On Behalf of Salesperson)' : `Edit Visit Report · ${v.companyName}`, `
      <form onsubmit="IKAN_MGMT.saveEditedVisit(event,'${D.esc(v.recordId)}')">
        <div class="grid-2">
          <div class="field"><label>Date</label><input type="date" name="date" value="${D.esc(v.date)}"></div>
          <div class="field"><label>Salesperson</label><select name="salespersonId">${D.getAllEmployees().map(e => `<option value="${e.id}" ${e.id === v.salespersonId ? 'selected' : ''}>${D.esc(e.name)}</option>`).join('')}</select></div>
          <div class="field"><label>Company Name</label><input name="companyName" placeholder="Company name" value="${D.esc(v.companyName)}"></div>
          <div class="field"><label>Company Type</label><input name="companyType" value="${D.esc(v.companyType || '')}"></div>
          <div class="field"><label>Contact Person</label><input name="personName" value="${D.esc(v.personName || '')}"></div>
          <div class="field"><label>Designation</label><input name="designation" value="${D.esc(v.designation || '')}"></div>
          <div class="field"><label>Phone</label><input name="contactNumber" value="${D.esc(v.contactNumber || '')}"></div>
          <div class="field"><label>Email</label><input name="emailId" value="${D.esc(v.emailId || '')}"></div>
          <div class="field"><label>GPS Latitude</label><input name="latitude" value="${D.esc(v.latitude || '')}" placeholder="e.g., 25.108026"></div>
          <div class="field"><label>GPS Longitude</label><input name="longitude" value="${D.esc(v.longitude || '')}" placeholder="e.g., 55.226544"></div>
          <div class="field span-2"><label>Meeting Type</label><input name="meetingType" value="${D.esc(v.meetingType || '')}"></div>
        </div>
        <div class="field"><label>Description</label><textarea name="description">${D.esc(v.description || '')}</textarea></div>
        <div class="field"><label>Attachment Description</label><input name="attachmentNote" value="${D.esc(v.attachmentNote || '')}" placeholder="Optional note about attachment"></div>
        <div class="field"><label>Remarks</label><textarea name="remarks" style="min-height:55px">${D.esc(v.remarks || '')}</textarea></div>
        <button type="submit" class="btn-primary">${isNew ? 'Add Visit Report' : 'Save Visit Changes'}</button>
      </form>
    `);
  }

  function saveEditedVisit(e, recordId) {
    e.preventDefault();
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const st = D.getState();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const emp = D.getAllEmployees().find(x => x.id === fd.salespersonId) || D.getActiveEmployees()[0];
    const isNew = !recordId;
    let v = isNew ? null : st.visits.find(x => x.recordId === recordId);
    if (isNew) {
      v = {
        recordId: D.uid('visit'), id: st.visits.length,
        salespersonId: emp.id, salespersonName: emp.name, archivedEmployee: Boolean(emp.archived),
        countryCode: '+971', attachment: null, timestamp: new Date().toISOString()
      };
      st.visits.unshift(v);
    }
    if (!v) return;
    v.date = fd.date || D.todayIso();
    if (emp) { v.salespersonId = emp.id; v.salespersonName = emp.name; v.archivedEmployee = Boolean(emp.archived); }
    v.companyName = (fd.companyName || '').trim() || 'General Visit';
    v.companyType = (fd.companyType || '').trim();
    v.personName = (fd.personName || '').trim();
    v.designation = (fd.designation || '').trim();
    v.contactNumber = (fd.contactNumber || '').trim();
    v.emailId = (fd.emailId || '').trim();
    v.meetingType = (fd.meetingType || '').trim() || 'Existing Customer Meeting';
    v.channel = D.classifyChannel(v.meetingType);
    v.latitude = (fd.latitude || '').trim();
    v.longitude = (fd.longitude || '').trim();
    v.googleMapsLink = (v.latitude && v.longitude) ? `https://www.google.com/maps?q=${v.latitude},${v.longitude}` : '';
    v.description = (fd.description || '').trim();
    v.attachmentNote = (fd.attachmentNote || '').trim();
    v.remarks = (fd.remarks || '').trim();
    D.upsertCustomerFromVisit(v);
    D.saveState(`${isNew ? 'Added' : 'Edited'} visit report: ${v.companyName} (${v.date})`, 'admin');
    document.getElementById('ikan-modal').close();
    S.toast(isNew ? 'Visit report added.' : 'Visit report updated.');
    global.IKAN_APP.render();
  }

  function deleteVisit(recordId) {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const st = D.getState();
    const v = st.visits.find(x => x.recordId === recordId);
    if (!v || !confirm(`Delete visit report for "${v.companyName}" (${v.date})?`)) return;
    st.visits = st.visits.filter(x => x.recordId !== recordId);
    D.saveState(`Deleted visit report: ${v.companyName} (${v.date})`, 'admin');
    document.getElementById('ikan-modal').close();
    S.toast('Visit report deleted.');
    global.IKAN_APP.render();
  }

  function openEditAttendanceModal(attId) {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const st = D.getState();
    const a = attId ? st.attendance.find(x => x.id === attId) : null;
    S.openModal(a ? `Edit Attendance · ${a.date}` : 'Add / Correct Attendance Record', `
      <form onsubmit="IKAN_MGMT.saveEditedAttendance(event,'${D.esc(attId || '')}')">
        <div class="grid-2">
          <div class="field"><label>Employee *</label><select name="salespersonId" ${a ? 'disabled' : ''}>${D.getActiveEmployees().map(e => `<option value="${e.id}" ${a && a.salespersonId === e.id ? 'selected' : ''}>${D.esc(e.name)}</option>`).join('')}</select></div>
          <div class="field"><label>Date *</label><input type="date" name="date" required value="${D.esc(a ? a.date : D.todayIso())}"></div>
          <div class="field"><label>Start Time (HH:MM) *</label><input type="time" name="startTime" required value="${D.esc(a ? a.startTime : '07:00')}"></div>
          <div class="field"><label>End Time (HH:MM)</label><input type="time" name="endTime" value="${D.esc(a ? (a.endTime || '') : '16:30')}"></div>
        </div>
        <div class="field"><label>Correction Reason *</label><input name="reason" required placeholder="e.g., Forgotten checkout corrected" value="${D.esc(a && a.correctionReason ? a.correctionReason : '')}"></div>
        <div class="between mt-12">
          ${a ? `<button type="button" class="btn-red btn-sm" onclick="IKAN_MGMT.deleteAttendance('${D.esc(a.id)}')">Delete Record</button>` : '<span></span>'}
          <button type="submit" class="btn-primary">Save Attendance</button>
        </div>
      </form>
    `);
  }

  function saveEditedAttendance(e, attId) {
    e.preventDefault();
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const st = D.getState();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const lateMins = D.calcLateMinutes(fd.startTime, st.settings);
    if (attId) {
      const a = st.attendance.find(x => x.id === attId);
      if (!a) return;
      a.date = fd.date; a.startTime = fd.startTime; a.endTime = fd.endTime || ''; a.lateMinutes = lateMins;
      a.correctedByAdmin = true; a.correctionReason = fd.reason.trim();
      a.events = a.events || [];
      a.events.push({ time: D.nowTimeHm(), label: `Attendance corrected (${fd.startTime}–${fd.endTime || 'Active'}): ${fd.reason.trim()}`, mode: 'CORRECTION', status: 'Approved' });
      D.saveState(`Corrected attendance for ${a.salespersonId} (${a.date})`, 'admin');
    } else {
      st.attendance.unshift({
        id: D.uid('att'), salespersonId: fd.salespersonId, date: fd.date, startTime: fd.startTime, endTime: fd.endTime || '',
        lateMinutes: lateMins, workLocation: 'In office', fieldTrips: [], detectedStops: [], personalDeductions: [],
        events: [{ time: fd.startTime, label: `Attendance recorded (${fd.reason.trim()})`, mode: 'CORRECTION', status: 'Approved' }],
        outsideMinutes: 0, travelDistanceM: 0, correctedByAdmin: true, correctionReason: fd.reason.trim()
      });
      D.saveState(`Added attendance record for ${fd.salespersonId} (${fd.date})`, 'admin');
    }
    document.getElementById('ikan-modal').close();
    S.toast('Attendance record saved.');
    global.IKAN_APP.render();
  }

  function deleteAttendance(attId) {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const st = D.getState();
    if (!confirm('Delete this attendance record?')) return;
    st.attendance = st.attendance.filter(x => x.id !== attId);
    D.saveState(`Deleted attendance record ${attId}`, 'admin');
    document.getElementById('ikan-modal').close();
    S.toast('Attendance deleted.');
    global.IKAN_APP.render();
  }

  function openEditCustomerModal(custId) {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const st = D.getState();
    const c = custId ? st.customers.find(x => x.id === custId) : null;
    const p = (c && c.contacts && c.contacts[0]) || {};
    S.openModal(c ? `Edit Customer · ${c.companyName}` : 'Add Customer Company', `
      <form onsubmit="IKAN_MGMT.saveEditedCustomer(event,'${D.esc(custId || '')}')">
        <div class="grid-2">
          <div class="field"><label>Company Name *</label><input name="companyName" required value="${D.esc(c ? c.companyName : '')}"></div>
          <div class="field"><label>Company Type</label><input name="companyType" value="${D.esc(c ? (c.companyType || '') : '')}"></div>
          <div class="field"><label>Primary Contact</label><input name="personName" value="${D.esc(p.personName || '')}"></div>
          <div class="field"><label>Designation</label><input name="designation" value="${D.esc(p.designation || '')}"></div>
          <div class="field"><label>Phone</label><input name="contactNumber" value="${D.esc(p.contactNumber || '')}"></div>
          <div class="field"><label>Email</label><input name="emailId" value="${D.esc(p.emailId || '')}"></div>
        </div>
        <div class="between mt-12">
          ${c ? `<button type="button" class="btn-red btn-sm" onclick="IKAN_MGMT.deleteCustomer('${D.esc(c.id)}')">Delete Customer</button>` : '<span></span>'}
          <button type="submit" class="btn-primary">Save Customer</button>
        </div>
      </form>
    `);
  }

  function saveEditedCustomer(e, custId) {
    e.preventDefault();
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const st = D.getState();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    let c = custId ? st.customers.find(x => x.id === custId) : null;
    if (!c) {
      c = { id: D.uid('cust'), companyName: fd.companyName.trim(), companyType: fd.companyType.trim(), contacts: [], locations: [], createdBy: 'Administrator', createdDate: D.todayIso(), visitCount: 0, lastVisitDate: '' };
      st.customers.push(c);
    } else {
      c.companyName = fd.companyName.trim();
      c.companyType = fd.companyType.trim();
    }
    if (fd.personName.trim()) {
      const contact = { personName: fd.personName.trim(), designation: fd.designation.trim(), countryCode: '+971', contactNumber: fd.contactNumber.trim(), emailId: fd.emailId.trim() };
      if (c.contacts && c.contacts.length) c.contacts[0] = contact; else c.contacts = [contact];
    }
    st.customers.sort((a, b) => a.companyName.localeCompare(b.companyName));
    D.saveState(`Saved customer: ${c.companyName}`, 'admin');
    document.getElementById('ikan-modal').close();
    S.toast('Customer saved.');
    global.IKAN_APP.render();
  }

  function deleteCustomer(custId) {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const st = D.getState();
    if (!confirm('Delete this customer from the directory?')) return;
    st.customers = st.customers.filter(x => x.id !== custId);
    D.saveState(`Deleted customer ${custId}`, 'admin');
    document.getElementById('ikan-modal').close();
    S.toast('Customer deleted.');
    global.IKAN_APP.render();
  }

  function openEditSalesModal(empId, yr) {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const st = D.getState();
    const emp = D.getAllEmployees().find(e => e.id === empId);
    const rec = (st.salesData[yr] && st.salesData[yr][empId]) || D.createEmptySalesRec();
    S.openModal(`Edit Sales & Targets · ${emp ? emp.name : empId} (${yr})`, `
      <form onsubmit="IKAN_MGMT.saveEditedSales(event,'${D.esc(empId)}','${D.esc(yr)}')">
        <div class="field"><label>Annual Target (AED)</label><input type="number" step="0.01" name="annualTarget" value="${rec.annualTarget !== null ? rec.annualTarget : ''}" placeholder="Leave blank if N/A"></div>
        <div class="grid-3" style="gap:10px">
          ${D.MONTHS.map((m, i) => `
            <div class="field" style="margin:0">
              <label>${m} Actual (AED)</label>
              <input type="number" step="0.01" name="ma_${i}" value="${rec.monthlyActuals[i] !== null ? rec.monthlyActuals[i] : ''}" placeholder="Not Entered">
            </div>
          `).join('')}
        </div>
        <button type="submit" class="btn-primary mt-16">Save Sales Adjustments</button>
      </form>
    `);
  }

  function saveEditedSales(e, empId, yr) {
    e.preventDefault();
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const st = D.getState();
    if (!st.salesData[yr]) st.salesData[yr] = D.createEmptySalesYear(st.employees);
    const rec = st.salesData[yr][empId] || D.createEmptySalesRec();
    const f = e.target.elements;
    const ann = f.annualTarget.value.trim();
    rec.annualTarget = ann === '' ? null : Number(ann);
    if (rec.annualTarget !== null) {
      const qT = Number((rec.annualTarget / 4).toFixed(2)), mT = Number((rec.annualTarget / 12).toFixed(2));
      rec.quarterlyTargets = [qT, qT, qT, qT];
      rec.monthlyTargets = Array(12).fill(mT);
    }
    for (let i = 0; i < 12; i++) {
      const v = f['ma_' + i].value.trim();
      rec.monthlyActuals[i] = v === '' ? null : Number(v);
    }
    st.salesData[yr][empId] = rec;
    st.latestSalesUpdateDate = D.todayIso();
    D.saveState(`Edited ${yr} sales figures for ${empId}`, 'admin');
    document.getElementById('ikan-modal').close();
    S.toast('Sales figures updated.');
    global.IKAN_APP.render();
  }

  function openEditTaskModal(taskId) {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const t = D.getState().tasks.find(x => x.id === taskId);
    if (!t) return;
    S.openModal('Edit Task', `
      <form onsubmit="IKAN_MGMT.saveEditedTask(event,'${D.esc(t.id)}')">
        <div class="field"><label>Title *</label><input name="title" required value="${D.esc(t.title)}"></div>
        <div class="grid-3">
          <div class="field"><label>Assigned To</label><select name="salespersonId">${D.getActiveEmployees().map(e => `<option value="${e.id}" ${e.id === t.salespersonId ? 'selected' : ''}>${D.esc(e.name)}</option>`).join('')}</select></div>
          <div class="field"><label>Priority</label><select name="priority">${['High', 'Medium', 'Low'].map(p => `<option ${p === t.priority ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
          <div class="field"><label>Due Date</label><input type="date" name="dueDate" value="${D.esc(t.dueDate || '')}"></div>
        </div>
        <div class="field"><label>Instructions</label><input name="instructions" value="${D.esc(t.instructions || '')}"></div>
        <button type="submit" class="btn-primary">Save Task</button>
      </form>
    `);
  }

  function saveEditedTask(e, taskId) {
    e.preventDefault();
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const t = D.getState().tasks.find(x => x.id === taskId);
    if (!t) return;
    const fd = Object.fromEntries(new FormData(e.target).entries());
    t.title = fd.title.trim(); t.salespersonId = fd.salespersonId; t.priority = fd.priority; t.dueDate = fd.dueDate; t.instructions = fd.instructions.trim();
    D.saveState(`Edited task: ${t.title}`, 'admin');
    document.getElementById('ikan-modal').close();
    S.toast('Task updated.');
    global.IKAN_APP.render();
  }

  function deleteTask(taskId) {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const st = D.getState();
    if (!confirm('Delete this task?')) return;
    st.tasks = st.tasks.filter(x => x.id !== taskId);
    D.saveState(`Deleted task ${taskId}`, 'admin');
    S.toast('Task deleted.');
    global.IKAN_APP.render();
  }

  function deleteGpsLog(id) {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const st = D.getState();
    st.gpsLogs = st.gpsLogs.filter(g => g.id !== id);
    D.saveState(`Deleted GPS checkpoint ${id}`, 'admin');
    S.toast('GPS checkpoint removed.');
    global.IKAN_APP.render();
  }

  function openEditFieldTripModal(attId, tripIdx) {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const att = D.getState().attendance.find(a => a.id === attId);
    const tr = att && (att.fieldTrips || [])[tripIdx];
    if (!tr) return;
    S.openModal(`Edit FIELD TRIP ${String(tr.tripNumber).padStart(2, '0')}`, `
      <form onsubmit="IKAN_MGMT.saveEditedFieldTrip(event,'${D.esc(attId)}',${tripIdx})">
        <div class="grid-3">
          <div class="field"><label>Departure Time *</label><input type="time" name="departTime" required value="${D.esc(tr.departTime || '')}"></div>
          <div class="field"><label>Return Time</label><input type="time" name="returnTime" value="${D.esc(tr.returnTime || '')}"></div>
          <div class="field"><label>Distance (km)</label><input type="number" step="0.01" name="distanceKm" value="${((tr.distanceM || 0) / 1000).toFixed(2)}"></div>
        </div>
        <div class="between mt-12">
          <button type="button" class="btn-red btn-sm" onclick="IKAN_MGMT.deleteFieldTrip('${D.esc(attId)}',${tripIdx})">Delete Trip</button>
          <button type="submit" class="btn-primary">Save Field Trip</button>
        </div>
      </form>
    `);
  }

  function saveEditedFieldTrip(e, attId, tripIdx) {
    e.preventDefault();
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const att = D.getState().attendance.find(a => a.id === attId);
    const tr = att && (att.fieldTrips || [])[tripIdx];
    if (!tr) return;
    const fd = Object.fromEntries(new FormData(e.target).entries());
    tr.departTime = fd.departTime;
    tr.returnTime = fd.returnTime || '';
    tr.durationMins = tr.returnTime ? D.minsBetween(tr.departTime, tr.returnTime) : 0;
    tr.distanceM = Math.round(Number(fd.distanceKm || 0) * 1000);
    D.saveState(`Edited field trip ${tr.tripNumber} (${att.date})`, 'admin');
    document.getElementById('ikan-modal').close();
    S.toast('Field trip updated.');
    global.IKAN_APP.render();
  }

  function deleteFieldTrip(attId, tripIdx) {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const att = D.getState().attendance.find(a => a.id === attId);
    if (!att || !confirm('Delete this field trip?')) return;
    att.fieldTrips.splice(tripIdx, 1);
    D.saveState(`Deleted field trip on ${att.date}`, 'admin');
    document.getElementById('ikan-modal').close();
    S.toast('Field trip deleted.');
    global.IKAN_APP.render();
  }

  function openEditReviewModal(revId) {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const r = D.getState().reviews.find(x => x.id === revId);
    if (!r) return;
    S.openModal('Edit Sales Meeting Review', `
      <form onsubmit="IKAN_MGMT.saveEditedReview(event,'${D.esc(r.id)}')">
        <div class="grid-2">
          <div class="field"><label>Review Date *</label><input type="date" name="reviewDate" required value="${D.esc(r.reviewDate)}"></div>
          <div class="field"><label>Period</label><input name="period" value="${D.esc(r.period || '')}"></div>
        </div>
        <div class="field"><label>Discussion Notes *</label><textarea name="notes" required>${D.esc(r.notes || '')}</textarea></div>
        <div class="field"><label>Action Item</label><textarea name="actionItem" style="min-height:60px">${D.esc(r.actionItem || '')}</textarea></div>
        <button type="submit" class="btn-primary">Save Review</button>
      </form>
    `);
  }

  function saveEditedReview(e, revId) {
    e.preventDefault();
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const r = D.getState().reviews.find(x => x.id === revId);
    if (!r) return;
    const fd = Object.fromEntries(new FormData(e.target).entries());
    r.reviewDate = fd.reviewDate; r.period = fd.period.trim(); r.notes = fd.notes.trim(); r.actionItem = fd.actionItem.trim();
    D.saveState(`Edited sales meeting review (${r.reviewDate})`, 'admin');
    document.getElementById('ikan-modal').close();
    S.toast('Review updated.');
    global.IKAN_APP.render();
  }

  function deleteReview(revId) {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const st = D.getState();
    if (!confirm('Delete this review record?')) return;
    st.reviews = st.reviews.filter(x => x.id !== revId);
    D.saveState(`Deleted sales meeting review ${revId}`, 'admin');
    S.toast('Review deleted.');
    global.IKAN_APP.render();
  }

  function openEditLeaveModal(lvId) {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const r = lvId ? D.getState().leaveRequests.find(x => x.id === lvId) : null;
    S.openModal(r ? 'Edit Leave Request' : 'Add Leave Request (Admin)', `
      <form onsubmit="IKAN_MGMT.saveEditedLeave(event,'${D.esc(lvId || '')}')">
        <div class="grid-2">
          <div class="field"><label>Employee *</label><select name="salespersonId" ${r ? 'disabled' : ''}>${D.getActiveEmployees().map(e => `<option value="${e.id}" ${r && r.salespersonId === e.id ? 'selected' : ''}>${D.esc(e.name)}</option>`).join('')}</select></div>
          <div class="field"><label>Leave Type *</label><select name="type">${['Annual Leave', 'Vacation', 'Sick Leave', 'Emergency Leave', 'Unpaid Leave'].map(t => `<option ${r && r.type === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
          <div class="field"><label>Start Date *</label><input type="date" name="startDate" required value="${D.esc(r ? r.startDate : D.todayIso())}"></div>
          <div class="field"><label>End Date *</label><input type="date" name="endDate" required value="${D.esc(r ? r.endDate : D.todayIso())}"></div>
          <div class="field"><label>Status</label><select name="status">${['Pending', 'Approved', 'Rejected'].map(s => `<option ${r && r.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
          <div class="field"><label>Reason *</label><input name="reason" required value="${D.esc(r ? r.reason : '')}"></div>
        </div>
        <div class="between mt-12">
          ${r ? `<button type="button" class="btn-red btn-sm" onclick="IKAN_MGMT.deleteLeave('${D.esc(r.id)}')">Delete</button>` : '<span></span>'}
          <button type="submit" class="btn-primary">Save Leave</button>
        </div>
      </form>
    `);
  }

  function saveEditedLeave(e, lvId) {
    e.preventDefault();
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const st = D.getState();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const days = D.calendarDays(fd.startDate, fd.endDate);
    if (days <= 0) return S.toast('Invalid date range.', true);
    if (lvId) {
      const r = st.leaveRequests.find(x => x.id === lvId);
      if (!r) return;
      r.type = fd.type; r.startDate = fd.startDate; r.endDate = fd.endDate; r.days = days; r.status = fd.status; r.reason = fd.reason.trim();
      D.saveState(`Edited leave request ${lvId}`, 'admin');
    } else {
      st.leaveRequests.unshift({ id: D.uid('lv'), salespersonId: fd.salespersonId, type: fd.type, startDate: fd.startDate, endDate: fd.endDate, days, reason: fd.reason.trim(), handover: '', status: fd.status, createdAt: new Date().toISOString() });
      D.saveState(`Added leave request for ${fd.salespersonId} (${days}d)`, 'admin');
    }
    document.getElementById('ikan-modal').close();
    S.toast('Leave record saved.');
    global.IKAN_APP.render();
  }

  function deleteLeave(lvId) {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const st = D.getState();
    if (!confirm('Delete this leave request?')) return;
    st.leaveRequests = st.leaveRequests.filter(x => x.id !== lvId);
    D.saveState(`Deleted leave request ${lvId}`, 'admin');
    document.getElementById('ikan-modal').close();
    S.toast('Leave request deleted.');
    global.IKAN_APP.render();
  }

  function openEditTvModal() {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const sec = D.getState().settings.tvRotationSeconds || 20;
    S.openModal('Edit Office TV Display Settings', `
      <form onsubmit="IKAN_MGMT.saveTvSettings(event)">
        <div class="field"><label>Slide Rotation Interval (seconds)</label><input type="number" name="tvRotationSeconds" min="8" max="120" value="${sec}"></div>
        <button type="submit" class="btn-primary">Save TV Settings</button>
      </form>
    `);
  }

  function saveTvSettings(e) {
    e.preventDefault();
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    D.getState().settings.tvRotationSeconds = Math.max(8, Number(e.target.elements.tvRotationSeconds.value || 20));
    D.saveState('Updated Office TV rotation settings', 'admin');
    document.getElementById('ikan-modal').close();
    S.toast('Office TV settings updated.');
    global.IKAN_APP.render();
  }

  // =========================================================
  // REAL INTERACTIVE LEAFLET / OPENSTREETMAP + REAL ROAD ROUTING + ROUTE PLAYBACK ENGINE
  // =========================================================
  let PENDING_MAPS = [];
  const PLAYBACK_CTRL = {};

  function stopAllPlaybacks() {
    Object.keys(PLAYBACK_CTRL).forEach(k => {
      if (PLAYBACK_CTRL[k] && PLAYBACK_CTRL[k].timer) clearInterval(PLAYBACK_CTRL[k].timer);
      delete PLAYBACK_CTRL[k];
    });
  }

  function renderStreetMapSlot(domId, pins, height, fullTrail) {
    if (!global.L) return S.renderGeoMap(pins, { height: height || 320 });
    const st = D.getState();
    const oLat = Number(st.settings.officeLat || 25.1080264);
    const oLng = Number(st.settings.officeLng || 55.2265437);
    const validPins = (pins || []).filter(p => p.lat && p.lng && !isNaN(Number(p.lat)) && !isNaN(Number(p.lng)));
    const gmapsSample = validPins.length <= 10 ? validPins : [
      validPins[0],
      ...Array.from({ length: 8 }, (_, i) => validPins[Math.floor(((i + 1) / 9) * (validPins.length - 1))]),
      validPins[validPins.length - 1]
    ];
    const gmapsStops = gmapsSample.map(p => [Number(p.lat), Number(p.lng)]);
    const gmapsDirUrl = gmapsStops.length > 1
      ? 'https://www.google.com/maps/dir/' + gmapsStops.map(([la, ln]) => `${la.toFixed(6)},${ln.toFixed(6)}`).join('/')
      : (gmapsStops.length === 1 ? `https://www.google.com/maps?q=${gmapsStops[0][0].toFixed(6)},${gmapsStops[0][1].toFixed(6)}` : st.settings.officeMapsUrl);

    PENDING_MAPS.push({ domId, pins: validPins, height: height || 320, fullTrail: Boolean(fullTrail) });
    return `
      <div>
        <div id="${domId}" class="leaflet-host" style="height:${height || 320}px"></div>
        ${fullTrail ? `
          <div class="between" style="margin-top:10px;padding:10px 12px;background:#f4f8fc;border:1px solid var(--border);border-radius:11px;gap:10px">
            <div class="row" style="gap:7px">
              <button type="button" id="${domId}-playbtn" class="btn-sm btn-red" onclick="IKAN_MGMT.toggleRoutePlayback('${domId}')" ${validPins.length ? '' : 'disabled'}>▶ Play Route</button>
              <button type="button" id="${domId}-spdbtn" class="btn-sm" onclick="IKAN_MGMT.cyclePlaybackSpeed('${domId}')" ${validPins.length ? '' : 'disabled'}>1×</button>
              <button type="button" class="btn-sm" onclick="IKAN_MGMT.resetRoutePlayback('${domId}')" ${validPins.length ? '' : 'disabled'}>↺</button>
            </div>
            <input type="range" id="${domId}-slider" min="0" max="100" value="0" style="flex:1;min-width:120px;padding:0;border:0;background:transparent" oninput="IKAN_MGMT.scrubRoutePlayback('${domId}', this.value)" ${validPins.length ? '' : 'disabled'}>
            <div class="row" style="gap:8px">
              <small id="${domId}-info" style="font-weight:700;color:var(--navy-800)">${validPins.length ? 'Ready to replay route' : 'No points on this date'}</small>
              <a class="btn-sm" target="_blank" rel="noreferrer" href="${D.esc(gmapsDirUrl)}">Google Maps Route ↗</a>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function makeNumberedIcon(text, bg) {
    return global.L.divIcon({
      className: '',
      html: `<div style="width:26px;height:26px;border-radius:50%;background:${bg};color:#fff;font-weight:800;font-size:11px;display:flex;align-items:center;justify-content:center;border:2.5px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.32)">${text}</div>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13]
    });
  }

  function mountLeafletMaps() {
    stopAllPlaybacks();
    if (!global.L || !PENDING_MAPS.length) { PENDING_MAPS = []; return; }
    const st = D.getState();
    const oLat = Number(st.settings.officeLat || 25.1080264);
    const oLng = Number(st.settings.officeLng || 55.2265437);
    const radM = Number(st.settings.geofenceRadiusM || 50);
    const batch = PENDING_MAPS.slice();
    PENDING_MAPS = [];

    batch.forEach(({ domId, pins, fullTrail }) => {
      const el = document.getElementById(domId);
      if (!el) return;
      try {
        const osm = global.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' });
        const esriSat = global.L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: '© Esri Satellite' });
        const map = global.L.map(el, { scrollWheelZoom: false, layers: [osm] }).setView([oLat, oLng], 12);
        global.L.control.layers({ 'Street Map': osm, 'Satellite': esriSat }, null, { position: 'topright' }).addTo(map);

        // IKAN Office 50m Geofence Reference Marker (never prepended as a fake route waypoint!)
        global.L.circle([oLat, oLng], { radius: radM, color: '#16a34a', fillColor: '#16a34a', fillOpacity: 0.16, weight: 2 }).addTo(map);
        global.L.marker([oLat, oLng], { icon: makeNumberedIcon('O', '#0f766e') })
          .bindPopup('<strong>IKAN Office</strong><br>Geofence: ' + radM + 'm').addTo(map);

        const waypoints = [];
        const limit = fullTrail ? 250 : 14;
        const cleanPins = pins.slice(0, limit);
        const stepPin = cleanPins.length > 14 ? Math.ceil(cleanPins.length / 10) : 1;
        cleanPins.forEach((p, idx) => {
          const ll = [Number(p.lat), Number(p.lng)];
          // Deduplicate consecutive identical coordinates for cleaner routing
          const prev = waypoints[waypoints.length - 1];
          if (!prev || D.distanceMetres(prev[0], prev[1], ll[0], ll[1]) > 15) waypoints.push(ll);
          const isFirst = idx === 0;
          const isLast = idx === cleanPins.length - 1;
          const isVisit = String(p.label || '').includes('Visit:');
          if (!fullTrail || isFirst || isLast || isVisit || idx % stepPin === 0) {
            const badgeTxt = isFirst && fullTrail ? 'S' : (isLast && fullTrail ? 'E' : String(idx + 1));
            const bg = isFirst && fullTrail ? '#16a34a' : (isLast && fullTrail ? '#ca1933' : (p.color || '#2563eb'));
            global.L.marker(ll, { icon: makeNumberedIcon(badgeTxt, bg) })
              .bindPopup(`<strong>${D.esc(p.label || 'Stop ' + (idx + 1))}</strong><br><small>${ll[0].toFixed(5)}, ${ll[1].toFixed(5)}</small><br><a target="_blank" rel="noreferrer" href="https://www.google.com/maps?q=${ll[0]},${ll[1]}">Open in Google Maps ↗</a>`)
              .addTo(map);
          }
        });

        if (waypoints.length === 1) {
          map.setView(waypoints[0], 15);
          const infoEl = document.getElementById(domId + '-info');
          if (infoEl) infoEl.textContent = '1 recorded point · 0.0 km';
        } else if (waypoints.length > 1) {
          // Draw initial fallback line immediately while OSRM road geometry loads
          let routeCasing = global.L.polyline(waypoints, { color: '#0b1f34', weight: 6, opacity: 0.22 }).addTo(map);
          let routeLine = global.L.polyline(waypoints, { color: '#2563eb', weight: 3.5, dashArray: '7 6', opacity: 0.85 }).addTo(map);
          map.fitBounds(waypoints, { padding: [32, 32], maxZoom: 15 });

          // Setup Playback Controller (starts with raw waypoints, upgrades automatically to real road coords!)
          const ctrl = {
            map, path: waypoints, index: 0, speed: 1, timer: null,
            marker: null, trailLine: null, totalKm: 0, driveMin: 0
          };
          if (fullTrail) PLAYBACK_CTRL[domId] = ctrl;

          // Fetch REAL Road-Snapped Driving Route from OSRM (follows Sheikh Zayed Rd / Al Khail Rd / Dubai streets!)
          const sampleWps = waypoints.length <= 22 ? waypoints : [
            waypoints[0],
            ...Array.from({ length: 18 }, (_, i) => waypoints[Math.floor(((i + 1) / 19) * (waypoints.length - 1))]),
            waypoints[waypoints.length - 1]
          ];
          const coordStr = sampleWps.map(([la, ln]) => `${ln.toFixed(6)},${la.toFixed(6)}`).join(';');
          fetch(`https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`)
            .then(r => r.json())
            .then(data => {
              if (!data || data.code !== 'Ok' || !data.routes || !data.routes[0]) return;
              const r0 = data.routes[0];
              const roadCoords = r0.geometry.coordinates.map(([ln, la]) => [la, ln]);
              if (roadCoords.length > 1) {
                map.removeLayer(routeCasing);
                map.removeLayer(routeLine);
                routeCasing = global.L.polyline(roadCoords, { color: '#0b1f34', weight: 7, opacity: 0.26 }).addTo(map);
                routeLine = global.L.polyline(roadCoords, { color: '#2563eb', weight: 4.2, opacity: 0.92 }).addTo(map);
                map.fitBounds(routeLine.getBounds(), { padding: [30, 30], maxZoom: 15 });
                ctrl.path = roadCoords;
                ctrl.totalKm = Number((r0.distance / 1000).toFixed(1));
                ctrl.driveMin = Math.max(1, Math.round(r0.duration / 60));
                const infoEl = document.getElementById(domId + '-info');
                if (infoEl) infoEl.textContent = `Road route: ${ctrl.totalKm} km · ~${ctrl.driveMin} min drive`;
                if (domId === 'live-track-map') {
                  const kpiKm = document.getElementById('live-day-km');
                  if (kpiKm) kpiKm.textContent = `${ctrl.totalKm} km`;
                } else if (domId === 'person-full-map') {
                  const dashKm = document.getElementById('dash-day-km');
                  if (dashKm) dashKm.textContent = `${ctrl.totalKm} km`;
                }
              }
            })
            .catch(() => { /* offline fallback already drawn cleanly */ });
        }
      } catch (e) { console.warn('Map init:', e); }
    });
    hydratePlaceNames();
  }

  // Automatic English Place-Name Reverse Geocoding (OpenStreetMap Nominatim + localStorage cache)
  const PLACE_CACHE_KEY = 'ikan_place_cache_v1';
  let PLACE_CACHE = null;
  function loadPlaceCache() {
    if (PLACE_CACHE) return PLACE_CACHE;
    try { PLACE_CACHE = JSON.parse(localStorage.getItem(PLACE_CACHE_KEY) || '{}') || {}; }
    catch { PLACE_CACHE = {}; }
    return PLACE_CACHE;
  }
  function savePlaceCache() {
    try { localStorage.setItem(PLACE_CACHE_KEY, JSON.stringify(PLACE_CACHE || {})); } catch {}
  }
  function coordCacheKey(lat, lng) { return Number(lat).toFixed(4) + ',' + Number(lng).toFixed(4); }
  function getCachedPlaceName(lat, lng) {
    const la = Number(lat), ln = Number(lng);
    if (isNaN(la) || isNaN(ln)) return '';
    const st = D.getState();
    const oLat = Number(st.settings.officeLat || 25.1080264), oLng = Number(st.settings.officeLng || 55.2265437);
    const radM = Number(st.settings.geofenceRadiusM || 50);
    if (D.distanceMetres(la, ln, oLat, oLng) <= Math.max(radM, 60)) return 'IKAN Office, Dubai';
    return loadPlaceCache()[coordCacheKey(la, ln)] || '';
  }
  function formatNominatimAddress(data) {
    if (!data) return '';
    const a = data.address || {};
    const parts = [
      a.building || a.amenity || a.shop || a.office || a.mall || a.road || a.pedestrian || a.residential,
      a.neighbourhood || a.suburb || a.quarter || a.city_district,
      a.city || a.town || a.emirate || a.state
    ].filter(Boolean);
    const uniq = [];
    parts.forEach(p => { if (!uniq.some(u => u.toLowerCase() === String(p).toLowerCase())) uniq.push(String(p)); });
    if (uniq.length) return uniq.slice(0, 3).join(', ');
    if (data.display_name) return String(data.display_name).split(',').slice(0, 3).map(s => s.trim()).join(', ');
    return '';
  }
  let HYDRATE_TOKEN = 0;
  function hydratePlaceNames() {
    const nodes = Array.from(document.querySelectorAll('.place-name[data-lat][data-lng]'));
    if (!nodes.length) return;
    const token = ++HYDRATE_TOKEN;
    const toFetch = [];
    const seen = new Set();
    nodes.forEach(el => {
      const lat = Number(el.getAttribute('data-lat')), lng = Number(el.getAttribute('data-lng'));
      if (isNaN(lat) || isNaN(lng)) return;
      const cached = getCachedPlaceName(lat, lng);
      if (cached) { el.textContent = '📍 ' + cached; return; }
      const k = coordCacheKey(lat, lng);
      if (!seen.has(k) && toFetch.length < 15) { seen.add(k); toFetch.push({ k, lat, lng }); }
    });
    if (!toFetch.length) return;
    (async () => {
      for (const item of toFetch) {
        if (token !== HYDRATE_TOKEN) return;
        try {
          const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${item.lat.toFixed(6)}&lon=${item.lng.toFixed(6)}&zoom=17&addressdetails=1&accept-language=en`;
          const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
          if (res.ok) {
            const json = await res.json();
            const nice = formatNominatimAddress(json);
            if (nice) {
              loadPlaceCache()[item.k] = nice;
              savePlaceCache();
              document.querySelectorAll('.place-name[data-lat][data-lng]').forEach(el => {
                if (coordCacheKey(el.getAttribute('data-lat'), el.getAttribute('data-lng')) === item.k) {
                  el.textContent = '📍 ' + nice;
                }
              });
            }
          }
        } catch {}
        await new Promise(r => setTimeout(r, 380));
      }
      // Replace any still-unresolved placeholders cleanly
      document.querySelectorAll('.place-name[data-lat][data-lng]').forEach(el => {
        if (el.textContent.includes('Loading place name')) el.textContent = '📍 Dubai, UAE';
      });
    })();
  }

  function renderPlaybackFrame(domId) {
    const ctrl = PLAYBACK_CTRL[domId];
    if (!ctrl || !ctrl.path || !ctrl.path.length) return;
    const pt = ctrl.path[Math.min(ctrl.index, ctrl.path.length - 1)];
    if (!ctrl.marker) {
      ctrl.marker = global.L.circleMarker(pt, { radius: 9, color: '#fff', weight: 3, fillColor: '#ca1933', fillOpacity: 1 }).addTo(ctrl.map);
      ctrl.trailLine = global.L.polyline([pt], { color: '#ca1933', weight: 4.5, opacity: 0.95 }).addTo(ctrl.map);
    } else {
      ctrl.marker.setLatLng(pt);
      ctrl.trailLine.setLatLngs(ctrl.path.slice(0, ctrl.index + 1));
    }
    const pct = Math.round((ctrl.index / Math.max(1, ctrl.path.length - 1)) * 100);
    const slider = document.getElementById(domId + '-slider');
    if (slider) slider.value = pct;
    const infoEl = document.getElementById(domId + '-info');
    if (infoEl) infoEl.textContent = `Replaying ${pct}%${ctrl.totalKm ? ` · ${ctrl.totalKm} km` : ''}`;
  }

  function toggleRoutePlayback(domId) {
    const ctrl = PLAYBACK_CTRL[domId];
    if (!ctrl || ctrl.path.length < 2) return;
    const btn = document.getElementById(domId + '-playbtn');
    if (ctrl.timer) {
      clearInterval(ctrl.timer); ctrl.timer = null;
      if (btn) btn.textContent = '▶ Play Route';
      return;
    }
    if (ctrl.index >= ctrl.path.length - 1) ctrl.index = 0;
    if (btn) btn.textContent = '⏸ Pause';
    const stepSize = Math.max(1, Math.round((ctrl.path.length / 80) * ctrl.speed));
    ctrl.timer = setInterval(() => {
      ctrl.index = Math.min(ctrl.path.length - 1, ctrl.index + stepSize);
      renderPlaybackFrame(domId);
      if (ctrl.index >= ctrl.path.length - 1) {
        clearInterval(ctrl.timer); ctrl.timer = null;
        if (btn) btn.textContent = '▶ Replay';
      }
    }, 65);
  }

  function cyclePlaybackSpeed(domId) {
    const ctrl = PLAYBACK_CTRL[domId];
    if (!ctrl) return;
    ctrl.speed = ctrl.speed === 1 ? 2 : (ctrl.speed === 2 ? 4 : 1);
    const btn = document.getElementById(domId + '-spdbtn');
    if (btn) btn.textContent = ctrl.speed + '×';
    if (ctrl.timer) { toggleRoutePlayback(domId); toggleRoutePlayback(domId); }
  }

  function resetRoutePlayback(domId) {
    const ctrl = PLAYBACK_CTRL[domId];
    if (!ctrl) return;
    if (ctrl.timer) { clearInterval(ctrl.timer); ctrl.timer = null; }
    ctrl.index = 0;
    renderPlaybackFrame(domId);
    const btn = document.getElementById(domId + '-playbtn');
    if (btn) btn.textContent = '▶ Play Route';
  }

  function scrubRoutePlayback(domId, pctVal) {
    const ctrl = PLAYBACK_CTRL[domId];
    if (!ctrl || !ctrl.path.length) return;
    ctrl.index = Math.round((Number(pctVal) / 100) * (ctrl.path.length - 1));
    renderPlaybackFrame(domId);
  }

  function exportDayRouteCsv(empId, dateIso) {
    const r = getDayRouteData(empId, dateIso);
    const rows = [['Date', 'Time', 'Type', 'Location / Label', 'Latitude', 'Longitude', 'Accuracy (m)', 'Google Maps'], ...r.trail.map(pt => [
      dateIso, pt.time, pt.kind, pt.label, pt.lat, pt.lng, pt.acc || '', `https://www.google.com/maps?q=${pt.lat},${pt.lng}`
    ])];
    downloadFile(`IKAN-Travel-Route-${empId}-${dateIso}.csv`, 'text/csv;charset=utf-8;', rows.map(x => x.map(c => `"${String(c || '').replace(/"/g, '""')}"`).join(',')).join('\r\n'));
  }

  // =========================================================
  // PRODUCTS & TECHNICAL DOCUMENT LIBRARY (IKAN & AquaMix TDS/MSDS)
  // =========================================================
  function renderProductsLibrary(ctx) {
    const st = D.getState();
    const canManage = ctx.user.role === 'admin' || ctx.user.role === 'manager';
    const isAdmin = ctx.user.role === 'admin';
    const brandF = ctx.prodBrand || 'All';
    const catF = ctx.prodCat || 'All';
    const q = (ctx.prodSearch || '').trim().toLowerCase();
    const prods = (st.products || []).filter(p => {
      if (brandF !== 'All' && p.brand !== brandF) return false;
      if (catF !== 'All' && p.category !== catF) return false;
      if (q && !`${p.name} ${p.sku} ${p.brand} ${p.category} ${p.description}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const cats = ['All', ...new Set((st.products || []).map(p => p.category).filter(Boolean))];

    return `
      <div class="card mb-16">
        <div class="between mb-12">
          <div>
            <h2>IKAN &amp; AquaMix Technical Library (${prods.length})</h2>
            <small>Product catalog with instant TDS, Method Statement, MSDS &amp; Brochure links for customer meetings</small>
          </div>
          ${canManage ? `<button type="button" class="btn-red btn-sm" onclick="IKAN_APP.setFilter('showAddProd', !IKAN_APP.getCtx().showAddProd)">${ctx.showAddProd ? 'Close Form' : '+ Add Product / Upload Doc'}</button>` : ''}
        </div>

        ${canManage && ctx.showAddProd ? `
          <div class="grid-2 mb-16" style="background:#f7fafd;border:1.5px solid var(--navy-800);border-radius:14px;padding:16px">
            <form onsubmit="IKAN_MGMT.addProduct(event)">
              <h3 class="mb-12">Add New Product</h3>
              <div class="grid-2" style="gap:10px">
                <div class="field"><label>Product Name *</label><input name="name" required placeholder="e.g., IKAN FlexiBond"></div>
                <div class="field"><label>SKU</label><input name="sku" placeholder="IK-FB-25"></div>
                <div class="field"><label>Brand *</label><select name="brand"><option>IKAN</option><option>AquaMix</option><option>Other</option></select></div>
                <div class="field"><label>Category *</label><select name="category"><option>Tile Adhesive</option><option>Sealer</option><option>Grout</option><option>Epoxy</option><option>Waterproofing</option><option>Other</option></select></div>
              </div>
              <div class="field"><label>Description</label><textarea name="description" style="min-height:56px" placeholder="Technical summary..."></textarea></div>
              <button type="submit" class="btn-primary btn-sm">Add Product</button>
            </form>
            <form onsubmit="IKAN_MGMT.addProductDoc(event)">
              <h3 class="mb-12">Attach Document (TDS / MSDS / Brochure)</h3>
              <div class="field"><label>Select Product *</label><select name="prodId" required>${(st.products || []).map(p => `<option value="${D.esc(p.id)}">${D.esc(p.name)}</option>`).join('')}</select></div>
              <div class="grid-2" style="gap:10px">
                <div class="field"><label>Doc Type *</label><select name="docType"><option>TDS</option><option>Method Statement</option><option>MSDS</option><option>Brochure</option></select></div>
                <div class="field"><label>Document Title *</label><input name="docName" required placeholder="Product TDS.pdf"></div>
              </div>
              <div class="field"><label>Document Link (Google Drive / PDF URL)</label><input name="docUrl" type="url" placeholder="https://drive.google.com/..."></div>
              <button type="submit" class="btn-green btn-sm">Attach Document</button>
            </form>
          </div>
        ` : ''}

        <div class="row">
          <div class="seg-tabs">
            ${['All', 'IKAN', 'AquaMix'].map(b => `<button type="button" class="${brandF === b ? 'active' : ''}" onclick="IKAN_APP.setFilter('prodBrand','${b}')">${b}</button>`).join('')}
          </div>
          <select onchange="IKAN_APP.setFilter('prodCat', this.value)">
            ${cats.map(c => `<option ${catF === c ? 'selected' : ''}>${D.esc(c)}</option>`).join('')}
          </select>
          <input type="text" placeholder="Search product or SKU..." style="width:240px" value="${D.esc(ctx.prodSearch || '')}" oninput="IKAN_APP.setFilter('prodSearch', this.value, true)">
        </div>
      </div>

      <div class="grid-3">
        ${prods.map(p => `
          <div class="prod-card">
            <div>
              <div class="between mb-12" style="margin-bottom:8px">
                <span class="badge ${p.brand === 'IKAN' ? 'badge-red' : 'badge-blue'}">${D.esc(p.brand)}</span>
                <small><strong>${D.esc(p.category)}</strong>${p.sku ? ' · ' + D.esc(p.sku) : ''}</small>
              </div>
              <h3 style="margin-bottom:6px">${D.esc(p.name)}</h3>
              <small style="display:block;line-height:1.45">${D.esc(p.description || '')}</small>
            </div>
            <div>
              <div class="row" style="gap:6px;padding-top:10px;border-top:1px solid #edf2f7">
                ${(p.docs || []).map(doc => doc.url ? `<a class="doc-chip" target="_blank" rel="noreferrer" href="${D.esc(doc.url)}">PDF · ${D.esc(doc.type)}: ${D.esc(doc.name)} ↗</a>` : `<span class="doc-chip">PDF · ${D.esc(doc.type)}: ${D.esc(doc.name)}</span>`).join('') || '<small class="muted">No documents attached yet</small>'}
              </div>
              ${isAdmin ? `<div class="row mt-12" style="gap:6px"><button type="button" class="btn-sm" onclick="IKAN_MGMT.openEditProductModal('${D.esc(p.id)}')">Edit</button><button type="button" class="btn-sm btn-red" onclick="IKAN_MGMT.deleteProduct('${D.esc(p.id)}')">Del</button></div>` : ''}
            </div>
          </div>
        `).join('') || `<div class="card"><p class="muted">No products match your filters.</p></div>`}
      </div>
    `;
  }

  function addProduct(e) {
    e.preventDefault();
    const u = global.IKAN_APP.getUser();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    D.getState().products.unshift({ id: D.uid('prod'), brand: fd.brand, category: fd.category, name: fd.name.trim(), sku: (fd.sku || '').trim(), description: (fd.description || '').trim(), docs: [] });
    D.saveState(`Added product: ${fd.name.trim()}`, u.role === 'admin' ? 'admin' : u.name);
    S.toast(`Added product ${fd.name.trim()}.`);
    global.IKAN_APP.render();
  }

  function addProductDoc(e) {
    e.preventDefault();
    const u = global.IKAN_APP.getUser();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const p = D.getState().products.find(x => x.id === fd.prodId);
    if (!p) return;
    p.docs = p.docs || [];
    p.docs.push({ id: D.uid('doc'), type: fd.docType, name: fd.docName.trim(), url: (fd.docUrl || '').trim() });
    D.saveState(`Attached ${fd.docType} to ${p.name}`, u.role === 'admin' ? 'admin' : u.name);
    S.toast(`Document attached to ${p.name}.`);
    global.IKAN_APP.render();
  }

  function openEditProductModal(prodId) {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const p = D.getState().products.find(x => x.id === prodId);
    if (!p) return;
    S.openModal(`Edit Product · ${p.name}`, `
      <form onsubmit="IKAN_MGMT.saveEditedProduct(event,'${D.esc(p.id)}')">
        <div class="grid-2">
          <div class="field"><label>Name *</label><input name="name" required value="${D.esc(p.name)}"></div>
          <div class="field"><label>SKU</label><input name="sku" value="${D.esc(p.sku || '')}"></div>
          <div class="field"><label>Brand</label><select name="brand">${['IKAN', 'AquaMix', 'Other'].map(b => `<option ${p.brand === b ? 'selected' : ''}>${b}</option>`).join('')}</select></div>
          <div class="field"><label>Category</label><input name="category" value="${D.esc(p.category || '')}"></div>
        </div>
        <div class="field"><label>Description</label><textarea name="description">${D.esc(p.description || '')}</textarea></div>
        <button type="submit" class="btn-primary">Save Product</button>
      </form>
    `);
  }

  function saveEditedProduct(e, prodId) {
    e.preventDefault();
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const p = D.getState().products.find(x => x.id === prodId);
    if (!p) return;
    const fd = Object.fromEntries(new FormData(e.target).entries());
    p.name = fd.name.trim(); p.sku = fd.sku.trim(); p.brand = fd.brand; p.category = fd.category.trim(); p.description = fd.description.trim();
    D.saveState(`Edited product: ${p.name}`, 'admin');
    document.getElementById('ikan-modal').close();
    S.toast('Product updated.');
    global.IKAN_APP.render();
  }

  function deleteProduct(prodId) {
    if (global.IKAN_APP.getUser().role !== 'admin' || !confirm('Delete this product?')) return;
    const st = D.getState();
    st.products = st.products.filter(x => x.id !== prodId);
    D.saveState(`Deleted product ${prodId}`, 'admin');
    S.toast('Product deleted.');
    global.IKAN_APP.render();
  }

  // =========================================================
  // PRIVATE 1:1 INDIVIDUAL TEAM CHATS (Synced via Central Google Sheet)
  // =========================================================
  function renderIndividualChats(ctx) {
    const st = D.getState();
    const isStaff = ctx.user.role === 'salesperson';
    const isOwnerReadOnly = ctx.user.role === 'owner';
    const activeEmps = D.getActiveEmployees();
    const store = st.chats || {};
    const focusId = isStaff ? ctx.user.id : (ctx.chatRep && activeEmps.some(e => e.id === ctx.chatRep) ? ctx.chatRep : activeEmps[0].id);
    const emp = activeEmps.find(e => e.id === focusId) || activeEmps[0];
    const msgs = store[emp.id] || [];
    const status = D.getEmployeeStatus(emp.id);

    return `
      <div class="${isStaff ? '' : 'chat-shell'}">
        ${!isStaff ? `
          <div class="card chat-list" style="align-content:start">
            <h3 class="mb-12">Team Members (Private 1:1)</h3>
            ${activeEmps.map(r => {
              const rMsgs = store[r.id] || [];
              const last = rMsgs[rMsgs.length - 1];
              const stR = D.getEmployeeStatus(r.id);
              return `
                <button type="button" class="rep-pill ${r.id === emp.id ? 'active' : ''}" onclick="IKAN_APP.setFilter('chatRep','${r.id}')">
                  <div class="row" style="gap:9px;min-width:0">
                    ${S.avatarHtml(r.id, 'avatar-sm')}
                    <div style="min-width:0">
                      <strong style="display:block;font-size:13.5px">${D.esc(r.name)}</strong>
                      <small style="display:block;overflow:hidden;text-overflow:ellipsis;max-width:165px">${last ? D.esc(last.text) : D.esc(stR.label)}</small>
                    </div>
                  </div>
                  <span class="dot ${stR.dot}"></span>
                </button>
              `;
            }).join('')}
          </div>
        ` : ''}

        <div class="card chat-thread">
          <div class="between" style="padding-bottom:12px;border-bottom:1px solid var(--border)">
            <div class="row">
              ${isStaff ? `<span class="avatar-initials">MG</span>` : S.avatarHtml(emp.id, 'avatar')}
              <div>
                <strong>${isStaff ? 'Management Team' : D.esc(emp.name)}</strong>
                <small style="display:block">${isStaff ? 'Private 1:1 thread with IKAN Management' : `Private 1:1 thread · ${D.esc(status.label)}`}</small>
              </div>
            </div>
            <div class="row" style="gap:8px">
              ${ctx.user.role === 'admin' && msgs.length ? `<button type="button" class="btn-sm btn-red" onclick="IKAN_MGMT.clearChatThread('${D.esc(emp.id)}','management')">Clear Chat</button>` : ''}
              <span class="badge ${status.badge}"><span class="dot ${status.dot}"></span>${D.esc(status.label)}</span>
            </div>
          </div>

          <div class="chat-msgs">
            ${msgs.length ? msgs.map(m => {
              const isMine = isStaff ? m.senderRole === 'salesperson' : m.senderRole !== 'salesperson';
              return `
                <div class="chat-bubble ${isMine ? 'me' : 'them'}">
                  <div class="between" style="gap:8px;margin-bottom:2px">
                    <span style="font-weight:700;font-size:11px;opacity:0.75">${D.esc(m.senderName)}</span>
                    ${ctx.user.role === 'admin' ? `<button type="button" style="border:0;background:transparent;color:inherit;opacity:0.7;padding:0 3px;font-size:11px" onclick="IKAN_MGMT.deleteChatMessage('${D.esc(emp.id)}','${D.esc(m.id)}','management')">×</button>` : ''}
                  </div>
                  <div>${D.esc(m.text)}</div>
                  <span class="chat-time">${D.esc(m.at)}</span>
                </div>
              `;
            }).join('') : `<p class="muted" style="text-align:center;padding:42px 0">No messages yet. Send a private message below — synced automatically across devices.</p>`}
          </div>

          ${!isOwnerReadOnly ? `
            <form class="row" style="padding-top:12px;border-top:1px solid var(--border)" onsubmit="IKAN_MGMT.sendChatMessage(event,'${D.esc(emp.id)}','management')">
              <input name="text" required placeholder="Type a private message..." style="flex:1">
              <button type="submit" class="btn-red">Send ➤</button>
            </form>
          ` : `<small class="muted">View-only access.</small>`}
        </div>
      </div>
    `;
  }

  function sendChatMessage(e, empId, channel) {
    e.preventDefault();
    const u = global.IKAN_APP.getUser();
    const inp = e.target.elements.text;
    const text = (inp.value || '').trim();
    if (!text || !u) return;
    const st = D.getState();
    const ch = channel === 'accounts' || u.role === 'accounts' ? 'accounts' : 'management';
    const storeKey = ch === 'accounts' ? 'accountsChats' : 'chats';
    st[storeKey] = st[storeKey] || {};
    st[storeKey][empId] = st[storeKey][empId] || [];
    st[storeKey][empId].push({
      id: D.uid('msg'),
      senderRole: u.role === 'salesperson' ? 'salesperson' : (u.role === 'accounts' ? 'accounts' : 'management'),
      senderName: u.role === 'admin' ? (ch === 'accounts' ? 'Accounts' : 'Management') : u.name,
      text,
      at: D.fmtDate(D.todayIso()) + ' ' + D.nowTimeHm()
    });
    if (st[storeKey][empId].length > 150) st[storeKey][empId] = st[storeKey][empId].slice(-150);
    if (u.role === 'salesperson') D.addNotification('management', '', `New ${ch} chat message from ${u.name}`);
    else D.addNotification('salesperson', empId, `New chat message from ${ch === 'accounts' ? 'Accounts' : 'Management'}`);
    D.saveState(`Chat message (${ch} · ${empId})`, u.role === 'admin' ? 'admin' : u.name);
    inp.value = '';
    global.IKAN_APP.render();
  }
  function savePasswordChange(e) {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    D.getState().passwords[fd.acct] = fd.newPw;
    D.saveState(`Updated password for ${fd.acct === 'ikan_sysadmin' ? 'Administrator' : fd.acct}`, 'admin');
    e.target.reset(); S.toast('Password updated.');
  }

  // Admin Full Edit for Chronological Day Travel Log & Locations
  function openEditRoutePointModal(empId, dateIso, kind, refId) {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const st = D.getState();
    let pt = { time: D.nowTimeHm(), label: '', lat: st.settings.officeLat, lng: st.settings.officeLng, insideOffice: false };
    if (kind === 'route') {
      const att = st.attendance.find(a => a.salespersonId === empId && a.date === dateIso);
      const r = att && att.routePoints && att.routePoints[Number(refId)];
      if (r) pt = { time: r.t || '', label: r.label || '', lat: r.lat, lng: r.lng, insideOffice: Boolean(r.insideOffice) };
    } else if (kind === 'log') {
      const g = (st.gpsLogs || []).find(x => x.id === refId);
      if (g) pt = { time: g.time || '', label: g.label || '', lat: g.lat, lng: g.lng, insideOffice: Boolean(g.insideOffice) };
    }
    S.openModal(kind === 'new' ? `Add Location to Travel Log (${D.fmtDate(dateIso)})` : `Edit Travel Location (${D.fmtDate(dateIso)})`, `
      <form onsubmit="IKAN_MGMT.saveRoutePoint(event,'${D.esc(empId)}','${D.esc(dateIso)}','${D.esc(kind)}','${D.esc(refId)}')">
        <div class="grid-2">
          <div class="field"><label>Time (HH:MM) *</label><input type="time" name="time" required value="${D.esc(pt.time)}"></div>
          <div class="field"><label>Zone</label><select name="insideOffice"><option value="false" ${!pt.insideOffice ? 'selected' : ''}>Outside / Field Location</option><option value="true" ${pt.insideOffice ? 'selected' : ''}>Inside IKAN Office</option></select></div>
          <div class="field span-2"><label>Location Name / Label *</label><input name="label" required placeholder="e.g., Al Quoz — Emaar Site" value="${D.esc(pt.label)}"></div>
          <div class="field"><label>Latitude *</label><input type="number" step="any" name="lat" required value="${pt.lat}"></div>
          <div class="field"><label>Longitude *</label><input type="number" step="any" name="lng" required value="${pt.lng}"></div>
        </div>
        <div class="between mt-12">
          ${kind !== 'new' ? `<button type="button" class="btn-red btn-sm" onclick="IKAN_MGMT.deleteRoutePoint('${D.esc(empId)}','${D.esc(dateIso)}','${D.esc(kind)}','${D.esc(refId)}')">Delete Location</button>` : '<span></span>'}
          <button type="submit" class="btn-primary">Save Location</button>
        </div>
      </form>
    `);
  }

  function saveRoutePoint(e, empId, dateIso, kind, refId) {
    e.preventDefault();
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const st = D.getState();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const lat = Number(fd.lat), lng = Number(fd.lng);
    const inside = fd.insideOffice === 'true';
    const dist = D.distanceMetres(lat, lng, Number(st.settings.officeLat), Number(st.settings.officeLng));

    if (kind === 'log') {
      const g = (st.gpsLogs || []).find(x => x.id === refId);
      if (g) { g.time = fd.time; g.label = fd.label.trim(); g.lat = lat.toFixed(6); g.lng = lng.toFixed(6); g.insideOffice = inside; g.distanceM = dist; }
    } else {
      let att = st.attendance.find(a => a.salespersonId === empId && a.date === dateIso);
      if (!att) {
        att = { id: D.uid('att'), salespersonId: empId, date: dateIso, startTime: fd.time, endTime: '', lateMinutes: D.calcLateMinutes(fd.time, st.settings), workLocation: inside ? 'In office' : 'Field', fieldTrips: [], detectedStops: [], personalDeductions: [], routePoints: [], events: [], outsideMinutes: 0, travelDistanceM: 0 };
        st.attendance.unshift(att);
      }
      att.routePoints = att.routePoints || [];
      const rec = { t: fd.time, lat, lng, acc: 10, insideOffice: inside, distM: dist, label: fd.label.trim() };
      if (kind === 'route' && att.routePoints[Number(refId)]) att.routePoints[Number(refId)] = rec;
      else att.routePoints.push(rec);
      att.routePoints.sort((a, b) => String(a.t).localeCompare(String(b.t)));
      att.lastLat = lat.toFixed(6); att.lastLng = lng.toFixed(6); att.lastLocationLabel = fd.label.trim();
    }
    D.saveState(`Edited travel route location (${empId}, ${dateIso}): ${fd.label.trim()}`, 'admin');
    document.getElementById('ikan-modal').close();
    S.toast('Travel log location saved.');
    global.IKAN_APP.render();
  }

  function deleteRoutePoint(empId, dateIso, kind, refId) {
    if (global.IKAN_APP.getUser().role !== 'admin' || !confirm('Remove this location from the travel log?')) return;
    const st = D.getState();
    if (kind === 'log') {
      st.gpsLogs = (st.gpsLogs || []).filter(g => g.id !== refId);
    } else if (kind === 'route') {
      const att = st.attendance.find(a => a.salespersonId === empId && a.date === dateIso);
      if (att && att.routePoints) att.routePoints.splice(Number(refId), 1);
    }
    D.saveState(`Deleted travel route location (${empId}, ${dateIso})`, 'admin');
    document.getElementById('ikan-modal').close();
    S.toast('Location removed from travel log.');
    global.IKAN_APP.render();
  }

  function deleteChatMessage(empId, msgId, channel) {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const st = D.getState();
    const k = channel === 'accounts' ? 'accountsChats' : 'chats';
    if (st[k] && st[k][empId]) st[k][empId] = st[k][empId].filter(m => m.id !== msgId);
    D.saveState(`Deleted ${channel || 'management'} chat message (${empId})`, 'admin');
    global.IKAN_APP.render();
  }

  function clearChatThread(empId, channel) {
    if (global.IKAN_APP.getUser().role !== 'admin' || !confirm(`Clear all messages in ${empId}'s ${channel || 'management'} chat thread?`)) return;
    const st = D.getState();
    const k = channel === 'accounts' ? 'accountsChats' : 'chats';
    st[k] = st[k] || {};
    st[k][empId] = [];
    D.saveState(`Cleared ${channel || 'management'} chat thread (${empId})`, 'admin');
    S.toast('Chat thread cleared.');
    global.IKAN_APP.render();
  }

  function importBackupJson(file) {
    if (!file || global.IKAN_APP.getUser().role !== 'admin') return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.visits)) throw new Error('Invalid IKAN backup file.');
        Object.assign(D.getState(), parsed);
        D.saveState(`Restored full JSON backup (${file.name})`, 'admin');
        S.toast('JSON backup restored and synced to cloud.');
        global.IKAN_APP.render();
      } catch (err) { S.toast('Import failed: ' + err.message, true); }
    };
    reader.readAsText(file);
  }

  // =========================================================
  // STANDALONE PER-PERSON MANUAL ENTRY PORTALS (/adil-manual/, /ajay-manual/, /jenny-manual/)
  // + ADMIN QUICK MANUAL ENTRY FORM
  // Private Draft Mode (Hidden from Management until "End Trip & Publish to Management Dashboard")
  // Editable Scroll-Down Times, Editable Route Stops + Live Map Preview, Route-Linked Meetings (+ Attachment),
  // Apply-Only Leave (2025-2030, NO Edit/Delete), NO Sales Performance
  // =========================================================
  const MANUAL_DRAFT_KEY = D.IS_PRACTICE ? 'ikan_training_manual_drafts_v1' : 'ikan_manual_drafts_v1';
  let HELPER_ATTACHMENT = null;
  let HELPER_SELECTED_STOP_ID = '';

  function isManualAllowed(empId) {
    const u = global.IKAN_APP && global.IKAN_APP.getUser();
    if (!u) return false;
    if (u.role === 'admin') return true;
    return u.role === 'manual_helper' && u.id === empId;
  }

  function manualActorLabel(empId) {
    const u = global.IKAN_APP && global.IKAN_APP.getUser();
    if (u && u.role === 'admin') return 'admin';
    const emp = D.getAllEmployees().find(e => e.id === empId);
    return emp ? emp.name : (u ? u.name : 'Manual');
  }

  function loadAllManualDrafts() {
    try { return JSON.parse(localStorage.getItem(MANUAL_DRAFT_KEY) || '{}') || {}; } catch { return {}; }
  }
  function saveAllManualDrafts(map) {
    try { localStorage.setItem(MANUAL_DRAFT_KEY, JSON.stringify(map || {})); } catch {}
  }

  function getManualDraft(empId, dateIso) {
    const key = `${empId}|${dateIso}`;
    const all = loadAllManualDrafts();
    if (all[key]) return all[key];
    // If already published on Management for this date, load as clean published view so user can review/edit & re-publish
    const st = D.getState();
    const att = st.attendance.find(a => a.salespersonId === empId && a.date === dateIso);
    const visits = st.visits.filter(v => v.salespersonId === empId && v.date === dateIso);
    if (att || visits.length) {
      const stops = ((att && att.routePoints) || []).map((p, i) => ({
        id: p.id || `stp-${i}-${Date.now()}`, t: p.t || '09:00', lat: Number(p.lat), lng: Number(p.lng),
        insideOffice: Boolean(p.insideOffice), distM: p.distM || 0, placeName: p.placeName || '', label: p.label || p.placeName || 'Stop'
      }));
      const meetings = visits.map(v => {
        const matched = stops.find(s => v.latitude && v.longitude && String(s.t || '').slice(0, 5) === String(v.arrivalTime || '').slice(0, 5) && D.distanceMetres(s.lat, s.lng, Number(v.latitude), Number(v.longitude)) < 60);
        return {
          id: v.recordId, linkedStopId: matched ? matched.id : '',
          companyName: v.companyName || '', companyType: v.companyType || '',
          personName: v.personName || '', designation: v.designation || '',
          countryCode: v.countryCode || '+971', contactNumber: v.contactNumber || '', emailId: v.emailId || '',
          meetingType: v.meetingType || 'Existing Customer Meeting',
          description: v.description || '', attachment: v.attachment || null,
          attachmentNote: v.attachmentNote || '', remarks: v.remarks || ''
        };
      });
      return {
        empId, date: dateIso,
        startTime: (att && att.startTime) || '07:00',
        endTime: (att && att.endTime) || '',
        workLocation: (att && att.workLocation) || 'In office',
        stops, meetings, dirty: false, publishedAt: 'Live on Management Dashboard'
      };
    }
    return {
      empId, date: dateIso,
      startTime: '07:00', endTime: '', workLocation: 'In office',
      stops: [], meetings: [], dirty: false, publishedAt: ''
    };
  }

  function saveManualDraft(empId, dateIso, draft) {
    const key = `${empId}|${dateIso}`;
    const all = loadAllManualDrafts();
    draft.stops = (draft.stops || []).slice().sort((a, b) => String(a.t || '').localeCompare(String(b.t || '')));
    all[key] = draft;
    saveAllManualDrafts(all);
  }

  function parseCoordsOrUrl(text) {
    const s = String(text || '').trim();
    if (!s) return null;
    const m = s.match(/(-?\d{1,2}\.\d{3,8})\s*,\s*(-?\d{1,3}\.\d{3,8})/);
    if (m) {
      const lat = Number(m[1]), lng = Number(m[2]);
      if (!isNaN(lat) && !isNaN(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
    }
    return null;
  }

  function renderTimeDropdowns(prefix, hhmm, allowBlank) {
    const clean = String(hhmm || '').trim();
    const parts = /^\d{2}:\d{2}/.test(clean) ? clean.slice(0, 5).split(':') : ['', ''];
    const curH = parts[0], curM = parts[1];
    const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
    const mins = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
    return `
      <div style="display:grid;grid-template-columns:1fr auto 1fr;gap:6px;align-items:center">
        <select name="${prefix}_h" aria-label="${prefix} hour" style="padding:8px 6px">
          ${allowBlank ? `<option value="" ${!curH ? 'selected' : ''}>Not Ended</option>` : ''}
          ${hours.map(h => `<option value="${h}" ${h === curH ? 'selected' : ''}>${h}</option>`).join('')}
        </select>
        <strong style="color:var(--muted)">:</strong>
        <select name="${prefix}_m" aria-label="${prefix} minute" style="padding:8px 6px">
          ${allowBlank ? `<option value="" ${!curH ? 'selected' : ''}>--</option>` : ''}
          ${mins.map(m => `<option value="${m}" ${m === curM ? 'selected' : ''}>${m}</option>`).join('')}
        </select>
      </div>
    `;
  }

  function readTimeDropdowns(fd, prefix, fallback) {
    const h = String(fd[prefix + '_h'] || '').trim();
    const m = String(fd[prefix + '_m'] || '').trim();
    if (!h) return fallback || '';
    return `${h}:${m || '00'}`;
  }

  function renderManualDateDropdowns(prefix, defaultIso) {
    const iso = (defaultIso || D.todayIso()).slice(0, 10);
    const [yy, mm, dd] = iso.split('-').map(Number);
    const years = [2025, 2026, 2027, 2028, 2029, 2030];
    const days = Array.from({ length: 31 }, (_, i) => i + 1);
    return `
      <div style="display:grid;grid-template-columns:64px 1fr 78px;gap:5px">
        <select name="${prefix}_d" aria-label="${prefix} day" style="padding:8px 5px">
          ${days.map(d => `<option value="${String(d).padStart(2, '0')}" ${d === dd ? 'selected' : ''}>${String(d).padStart(2, '0')}</option>`).join('')}
        </select>
        <select name="${prefix}_m" aria-label="${prefix} month" style="padding:8px 5px">
          ${D.MONTHS.map((m, i) => `<option value="${String(i + 1).padStart(2, '0')}" ${(i + 1) === mm ? 'selected' : ''}>${m}</option>`).join('')}
        </select>
        <select name="${prefix}_y" aria-label="${prefix} year" style="padding:8px 5px">
          ${years.map(y => `<option value="${y}" ${y === yy ? 'selected' : ''}>${y}</option>`).join('')}
        </select>
      </div>
    `;
  }

  function readManualDateDropdowns(fd, prefix) {
    const y = Number(fd[prefix + '_y'] || D.todayIso().slice(0, 4));
    const m = Number(fd[prefix + '_m'] || D.todayIso().slice(5, 7));
    const maxD = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const d = Math.min(maxD, Math.max(1, Number(fd[prefix + '_d'] || 1)));
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  function calcStopsDistanceM(stops) {
    let totalM = 0;
    for (let i = 1; i < (stops || []).length; i++) {
      const d = D.distanceMetres(Number(stops[i - 1].lat), Number(stops[i - 1].lng), Number(stops[i].lat), Number(stops[i].lng));
      if (d < 120000) totalM += d;
    }
    return Math.round(totalM);
  }

  function recalcHelperRouteStats(att) {
    if (!att) return;
    const st = D.getState();
    const oLat = Number(st.settings.officeLat || 25.1080264);
    const oLng = Number(st.settings.officeLng || 55.2265437);
    const pts = (att.routePoints || []).slice().sort((a, b) => String(a.t || '').localeCompare(String(b.t || '')));
    att.routePoints = pts;
    att.travelDistanceM = calcStopsDistanceM(pts);
    if (pts.length) {
      const last = pts[pts.length - 1];
      att.lastLat = Number(last.lat).toFixed(6);
      att.lastLng = Number(last.lng).toFixed(6);
      att.lastLocationLabel = last.placeName || last.label || 'Field Location';
      att.lastGpsAt = (last.t || D.nowTimeHm()) + ' UAE';
      att.insideOffice = Boolean(last.insideOffice);
      att.workLocation = att.endTime ? 'Work Completed' : (last.insideOffice ? 'In office' : 'Field');
    }
    const isOffPt = p => Boolean(p.insideOffice) || D.distanceMetres(oLat, oLng, Number(p.lat), Number(p.lng)) <= Number(st.settings.geofenceRadiusM || 50) + 15;
    pts.forEach(p => { p.insideOffice = isOffPt(p); });

    // Build accurate multi-trip Field Trips with exact office departure times & per-trip distance!
    const trips = [];
    let cur = null;
    let prevTripPt = null;
    pts.forEach((p, idx) => {
      const next = pts[idx + 1];
      const isOff = p.insideOffice;
      const isExplicitExit = p.eventType === 'exit' || /^Left IKAN Office/i.test(String(p.label || ''));
      const isImplicitExit = isOff && !cur && next && !next.insideOffice && p.eventType !== 'return' && !/^Returned to IKAN Office/i.test(String(p.label || ''));

      if (!cur && (isExplicitExit || isImplicitExit)) {
        cur = { tripNumber: trips.length + 1, departTime: (p.t || att.startTime || '09:00').slice(0, 5), returnTime: '', distanceM: 0, durationMins: 0 };
        trips.push(cur);
        prevTripPt = p;
        return;
      }
      if (!isOff) {
        if (!cur) {
          cur = { tripNumber: trips.length + 1, departTime: (p.t || att.startTime || '09:00').slice(0, 5), returnTime: '', distanceM: 0, durationMins: 0 };
          trips.push(cur);
          prevTripPt = p;
        } else {
          const step = D.distanceMetres(Number(prevTripPt.lat), Number(prevTripPt.lng), Number(p.lat), Number(p.lng));
          if (step < 120000) cur.distanceM += Math.round(step);
          prevTripPt = p;
        }
      } else if (cur && !cur.returnTime) {
        const step = prevTripPt ? D.distanceMetres(Number(prevTripPt.lat), Number(prevTripPt.lng), Number(p.lat), Number(p.lng)) : 0;
        if (step < 120000) cur.distanceM += Math.round(step);
        cur.returnTime = (p.t || D.nowTimeHm()).slice(0, 5);
        cur.durationMins = D.minsBetween(cur.departTime, cur.returnTime);
        cur = null;
        prevTripPt = null;
      }
    });
    if (cur && att.endTime && !cur.returnTime) {
      cur.returnTime = att.endTime.slice(0, 5);
      cur.durationMins = D.minsBetween(cur.departTime, cur.returnTime);
    }
    att.fieldTrips = trips;
    att.outsideMinutes = trips.reduce((s, tr) => s + (tr.returnTime ? D.minsBetween(tr.departTime, tr.returnTime) : D.minsBetween(tr.departTime, att.endTime || D.nowTimeHm())), 0);
  }

  function renderManualWorkForm(ctx, empId, isStandalone) {
    const st = D.getState();
    const emps = D.getActiveEmployees();
    const emp = emps.find(e => e.id === empId) || emps[0];
    const selDate = ctx.helperDate || D.todayIso();
    const draft = getManualDraft(emp.id, selDate);
    const routePts = draft.stops || [];
    const draftMeetings = draft.meetings || [];
    const draftDistKm = (calcStopsDistanceM(routePts) / 1000).toFixed(2);
    const empLeaves = st.leaveRequests.filter(r => r.salespersonId === emp.id);
    const companyTypes = st.settings.companyTypes || [];
    const mtgGroups = st.settings.meetingCategories || [];
    const customers = st.customers || [];

    // Build chronological preview map pins — upgrade any stop that has a linked Meeting into a Visit pin!
    const mapPins = routePts.map((pt, idx) => {
      const linked = draftMeetings.filter(m => m.linkedStopId === pt.id);
      const lbl = linked.length
        ? `${pt.t ? pt.t + ' · ' : ''}Visit: ${linked.map(m => m.companyName || 'Meeting').join(' / ')}`
        : `${pt.t ? pt.t + ' · ' : ''}${pt.label || pt.placeName || 'Stop'}`;
      return {
        lat: Number(pt.lat), lng: Number(pt.lng), label: lbl,
        color: linked.length ? '#2563eb' : (pt.insideOffice ? '#15803d' : (idx === routePts.length - 1 ? '#ca1933' : '#0f766e'))
      };
    });

    const hasDraftChanges = Boolean(draft.dirty);
    const isPublished = Boolean(draft.publishedAt) && !hasDraftChanges;
    const statusBadgeHtml = isPublished
      ? `<span class="badge badge-green">✅ Published on Management Dashboard</span>`
      : `<span class="badge badge-amber">🟡 DRAFT — Hidden from Management until End Trip</span>`;

    return `
      ${D.IS_PRACTICE ? `
      <div class="card mb-16" style="padding:12px 16px;background:#faf5ff;border:1.5px solid #c084fc">
        <div class="between" style="gap:10px;flex-wrap:wrap">
          <div style="font-size:13px;color:#581c87">
            <strong>🧪 TRAINING / PRACTICE FORM (100% Separate)</strong> — Anything you enter or publish here goes ONLY to the <strong>Training Management Dashboard</strong> on this browser. It will <strong>NEVER</strong> affect the live portal or live Google Sheet!
          </div>
        </div>
      </div>
      ` : ''}
      <!-- Top Header Banner -->
      <div class="card card-dark between mb-16" style="gap:12px">
        <div class="row" style="gap:12px">
          ${S.avatarHtml(emp.id, 'avatar-lg')}
          <div>
            <h2 style="font-size:21px;margin:0">${D.esc(emp.name.toUpperCase())} — Manual Daily Entry &amp; Route Form</h2>
            <small>Build your full day in private Draft — nothing appears on Management Dashboard until you press <strong>End Trip &amp; Publish</strong></small>
          </div>
        </div>
        ${!isStandalone ? `
          <div class="row" style="gap:8px">
            ${emps.map(e => `
              <button type="button" class="${e.id === emp.id ? 'btn-green' : ''}" style="${e.id !== emp.id ? 'background:rgba(255,255,255,0.12);color:#fff;border-color:rgba(255,255,255,0.25)' : ''}" onclick="IKAN_APP.setFilter('helperEmp','${e.id}')">
                ${S.avatarHtml(e.id, 'avatar-sm')}<span>${D.esc(e.name)}</span>
              </button>
            `).join('')}
          </div>
        ` : statusBadgeHtml}
      </div>

      <!-- Working Date & Draft Status Bar -->
      <div class="card mb-16" style="padding:12px 16px;background:${isPublished ? '#f0fdf4' : '#fffbeb'};border-color:${isPublished ? '#86efac' : '#fcd34d'}">
        <div class="between" style="gap:10px;flex-wrap:wrap">
          <div class="row" style="gap:10px">
            <label style="font-size:13px;font-weight:700;color:var(--navy-900)">Working Date:</label>
            <input type="date" value="${D.esc(selDate)}" min="2025-01-01" max="2030-12-31" onchange="IKAN_APP.setFilter('helperDate', this.value)" style="width:auto">
            ${statusBadgeHtml}
          </div>
          ${!isStandalone ? `
            <div class="row" style="gap:6px">
              <button type="button" class="btn-sm" onclick="IKAN_APP.setFilter('liveEmpFilter','${emp.id}');IKAN_MGMT.selectTravelCalDate('liveDate','liveCalYm','${selDate}');IKAN_APP.nav('live')">View ${D.esc(emp.name)} on Map →</button>
              <button type="button" class="btn-sm btn-primary" onclick="IKAN_APP.setFilter('dashFocus','${emp.id}');IKAN_APP.nav('overview')">View ${D.esc(emp.name)} Dashboard →</button>
            </div>
          ` : `<small style="color:#78350f;font-weight:600">${isPublished ? 'Published to Management Dashboard (any new edit becomes a Draft until re-published)' : 'Private Draft — Management Dashboard will NOT update until you tap End Trip & Publish below'}</small>`}
        </div>
      </div>

      <!-- 1. ATTENDANCE & SHIFT (SCROLL-DOWN START TIME & END TIME — SAVED IN DRAFT) -->
      <form class="card mb-16" id="helper-att-form" onsubmit="IKAN_MGMT.saveHelperAttendance(event,'${emp.id}','${D.esc(selDate)}')">
        <div class="between mb-12" style="gap:10px">
          <div>
            <h2>1 · Attendance &amp; Shift (${D.esc(emp.name)} · ${D.fmtDate(selDate)})</h2>
            <small>Scroll to set Start Time &amp; End Time — saves in Draft until you tap <strong>End Trip &amp; Publish</strong> in the evening</small>
          </div>
          ${!isStandalone ? `<button type="button" class="btn-sm btn-red" onclick="IKAN_MGMT.adminDeleteDayRecord('${emp.id}','${D.esc(selDate)}')">🗑 Delete Day Shift &amp; Draft</button>` : ''}
        </div>
        <div class="grid-form" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">
          <div class="field">
            <label>Start Time (Scroll Hour : Min)</label>
            ${renderTimeDropdowns('start', draft.startTime || '07:00', false)}
          </div>
          <div class="field">
            <label>End Time (Scroll Hour : Min)</label>
            ${renderTimeDropdowns('end', draft.endTime || '', true)}
          </div>
          <div class="field" style="justify-content:end">
            <label>&nbsp;</label>
            <button type="submit" class="btn-primary">💾 Save Draft Time</button>
          </div>
        </div>
      </form>

      <!-- 2. MANUAL MAP ROUTE BUILDER (SAVED IN DRAFT · MULTI-TRIP OFFICE EXIT/RETURN + LIVE MAP PREVIEW) -->
      <div class="card mb-16">
        <div class="between mb-12" style="gap:10px;flex-wrap:wrap">
          <div>
            <h2>2 · Manual Map Route &amp; Stops (${routePts.length} stop${routePts.length === 1 ? '' : 's'}${Number(draftDistKm) > 0 ? ' · ' + draftDistKm + ' km' : ''})</h2>
            <small>Pick the Time below, then tap <strong>🚪 Left Office</strong> (go out), <strong>📍 Find &amp; Add Stop</strong>, or <strong>🏢 Returned to Office</strong> — supports multiple field trips per day!</small>
          </div>
          <div class="row" style="gap:6px">
            <button type="button" class="btn-sm btn-green" onclick="IKAN_MGMT.helperAddOfficeStop('${emp.id}','${D.esc(selDate)}','exit')">🚪 Left Office (Go Out)</button>
            <button type="button" class="btn-sm btn-red" onclick="IKAN_MGMT.helperAddOfficeStop('${emp.id}','${D.esc(selDate)}','return')">🏢 Returned to Office</button>
          </div>
        </div>

        <form id="helper-stop-form" class="row mb-12" style="gap:8px;align-items:end;flex-wrap:wrap" onsubmit="IKAN_MGMT.helperAddRouteStop(event,'${emp.id}','${D.esc(selDate)}')">
          <div class="field" style="width:155px;margin:0">
            <label>Time (Scroll)</label>
            ${renderTimeDropdowns('stop', D.nowTimeHm(), false)}
          </div>
          <div class="field" style="flex:1;min-width:240px;margin:0">
            <label>Location / Area Name OR Google Maps Link / GPS</label>
            <input type="text" name="placeQuery" placeholder="e.g., Business Bay Dubai  OR  Sharjah Industrial Area  OR  25.1865, 55.2744">
          </div>
          <div class="field" style="width:200px;margin:0">
            <label>Stop Note (Optional)</label>
            <input type="text" name="stopLabel" placeholder="e.g., Client visit / Site stop">
          </div>
          <button type="submit" class="btn-primary" style="height:40px">📍 Find &amp; Add Stop</button>
        </form>

        ${routePts.length ? `
          <div class="timeline mb-12">
            ${routePts.map((pt, idx) => {
              const linked = draftMeetings.filter(m => m.linkedStopId === pt.id);
              return `
                <div class="timeline-row">
                  <span class="timeline-time">${D.esc(pt.t || '#' + (idx + 1))}</span>
                  <span class="dot ${linked.length ? 'dot-blue' : (pt.insideOffice ? 'dot-green' : 'dot-amber')}"></span>
                  <div>
                    <strong>Stop ${idx + 1} · ${D.esc(pt.label || pt.placeName || 'Stop')}</strong>
                    ${linked.map(m => ` <span class="badge badge-green">✅ Meeting: ${D.esc(m.companyName || 'Visit')}</span>`).join('')}
                    <small style="display:block">${D.esc(pt.placeName || '')} (${Number(pt.lat).toFixed(5)}, ${Number(pt.lng).toFixed(5)})</small>
                  </div>
                  <div class="row" style="gap:5px">
                    ${!pt.insideOffice ? `<button type="button" class="btn-sm btn-green" onclick="IKAN_MGMT.selectStopForMeeting('${D.esc(pt.id)}')">+ Meeting Here</button>` : ''}
                    <button type="button" class="btn-sm btn-primary" onclick="IKAN_MGMT.openHelperEditStopModal('${emp.id}','${D.esc(selDate)}',${idx})">✎ Edit</button>
                    <button type="button" class="btn-sm btn-red" onclick="IKAN_MGMT.helperRemoveRouteStop('${emp.id}','${D.esc(selDate)}',${idx})">Remove</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : `<p class="muted mb-12" style="margin-top:4px">No route stops added yet for ${D.esc(emp.name)} on ${D.fmtDate(selDate)}. Tap <strong>+ Start at IKAN Office</strong> or type a location above.</p>`}

        <div style="border-top:1px solid var(--border);padding-top:12px">
          <div class="between mb-8">
            <strong style="font-size:13px;color:var(--navy-900)">Live Draft Map Preview (${D.esc(emp.name)} · ${D.fmtDate(selDate)})</strong>
            <small class="muted">Preview only — published to Management Dashboard when you tap End Trip below</small>
          </div>
          ${renderStreetMapSlot('helper-route-map', mapPins, 330, true)}
        </div>
      </div>

      <!-- 3. MEETING / VISIT REPORT FORM (LINKS DIRECTLY TO ANY ROUTE STOP IN DRAFT — ZERO * REQUIRED) -->
      <div class="card mb-16" id="helper-meeting-section">
        <form id="helper-meeting-form" onsubmit="IKAN_MGMT.saveHelperMeeting(event,'${emp.id}','${D.esc(selDate)}')">
          <div class="between mb-12">
            <div>
              <h2>3 · Meeting / Visit Report (${D.esc(emp.name)})</h2>
              <small>Pick which Route Stop this meeting happened at so it appears in the exact right spot &amp; time on the Map!</small>
            </div>
            <span class="badge badge-blue">${draftMeetings.length} meeting(s) in Draft</span>
          </div>

          <div class="mb-12" style="padding:12px 14px;border:1.5px solid #93c5fd;border-radius:10px;background:#f0f7ff">
            <div class="grid-form" style="gap:10px">
              <div class="field" style="margin:0">
                <label style="color:var(--navy-900);font-weight:700">⏰ Meeting Time (Scroll)</label>
                ${renderTimeDropdowns('mtgTime', (() => { const s = routePts.find(p => p.id === HELPER_SELECTED_STOP_ID); return (s && s.t) || D.nowTimeHm(); })(), false)}
              </div>
              <div class="field span-2" style="margin:0">
                <label style="color:var(--navy-900);font-weight:700">🗺️ Location / Area OR Google Maps Link (Auto-adds to Map!)</label>
                <input type="text" name="meetingLocation" placeholder="e.g., Business Bay Dubai  OR  paste Google Maps link / 25.1865, 55.2744">
              </div>
              <div class="field" style="margin:0">
                <label style="color:var(--navy-900);font-weight:700">📍 Or Link Existing Stop</label>
                <select name="linkedStopId" id="helper-linked-stop-select">
                  <option value="">Auto from Location / No Pin</option>
                  ${routePts.map((pt, idx) => `
                    <option value="${D.esc(pt.id)}" ${HELPER_SELECTED_STOP_ID === pt.id ? 'selected' : ''}>Stop ${idx + 1} (${D.esc(pt.t || '--:--')}) · ${D.esc(pt.label || pt.placeName || 'Stop')}</option>
                  `).join('')}
                </select>
              </div>
            </div>
            <small class="muted" style="display:block;margin-top:6px">Enter <strong>Meeting Time + Location / Google Maps Link</strong> and it will automatically pin on the Map in exact time order — OR simply pick an existing stop from the dropdown!</small>
          </div>

          <div class="grid-form">
            <div class="field">
              <label>Company Name</label>
              <input type="text" name="companyName" list="helper-cust-list" placeholder="Search or enter company..." onchange="IKAN_MGMT.helperAutofillClient(this.form, this.value)">
              <datalist id="helper-cust-list">${customers.map(c => `<option value="${D.esc(c.companyName)}"></option>`).join('')}</datalist>
            </div>
            <div class="field">
              <label>Company Type</label>
              <select name="companyType">
                <option value="">Select type</option>
                ${companyTypes.map(t => `<option>${D.esc(t)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>Person Name</label>
              <input type="text" name="personName" placeholder="Contact person">
            </div>
            <div class="field">
              <label>Designation</label>
              <input type="text" name="designation" placeholder="Designation">
            </div>

            <div class="field">
              <label>Country Code</label>
              <input type="text" name="countryCode" value="+971">
            </div>
            <div class="field">
              <label>Contact Number</label>
              <input type="tel" name="contactNumber" placeholder="Phone number">
            </div>
            <div class="field">
              <label>Email Address</label>
              <input type="email" name="emailId" placeholder="name@company.com">
            </div>
            <div class="field">
              <label>Meeting Type</label>
              <select name="meetingType">
                ${mtgGroups.map(g => `<optgroup label="${D.esc(g.group)}">${g.items.map(it => `<option value="${D.esc(it)}" ${it === 'Existing Customer Meeting' ? 'selected' : ''}>${D.esc(it)}</option>`).join('')}</optgroup>`).join('')}
              </select>
            </div>

            <div class="field span-4">
              <label>Description / Details</label>
              <textarea name="description" placeholder="Key technical, project, or commercial discussion details..."></textarea>
            </div>

            <div class="field span-2">
              <label>Attachment (Image / PNG / PDF / Excel / Word)</label>
              <input type="file" id="helper-attach-input" accept="image/*,.pdf,.xls,.xlsx,.csv,.doc,.docx" onchange="IKAN_MGMT.handleHelperAttachment(this.files && this.files[0])">
              ${HELPER_ATTACHMENT ? `
                <div class="row mt-8" style="gap:8px;padding:6px 10px;border:1px solid var(--border);border-radius:8px;background:#f8fafc;align-items:center">
                  ${String(HELPER_ATTACHMENT.type || '').startsWith('image/') && HELPER_ATTACHMENT.dataUrl ? `<img src="${HELPER_ATTACHMENT.dataUrl}" alt="Preview" style="width:34px;height:34px;object-fit:cover;border-radius:5px">` : `<span>📎</span>`}
                  <div style="flex:1;min-width:0"><strong style="font-size:12px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${D.esc(HELPER_ATTACHMENT.name)}</strong><small class="muted">${Math.max(1, Math.round((HELPER_ATTACHMENT.size || 0) / 1024))} KB</small></div>
                  <button type="button" class="btn-sm btn-ghost" onclick="IKAN_MGMT.clearHelperAttachment()">✕ Remove</button>
                </div>
              ` : `<small class="muted">Optional · Photos, business cards, LPO, PDF, Excel, Word (max 1.5 MB)</small>`}
            </div>
            <div class="field span-2">
              <label>Attachment Description (What is this file?)</label>
              <input type="text" name="attachmentNote" placeholder="e.g., Site photo, Business card, LPO, BOQ...">
            </div>

            <div class="field span-4">
              <label>Remarks</label>
              <textarea name="remarks" style="min-height:55px" placeholder="Follow-up notes or next steps"></textarea>
            </div>
          </div>
          <div class="between mt-12">
            <small class="muted">Added to Draft only — published to Management when you press <strong>End Trip &amp; Publish</strong></small>
            <button type="submit" class="btn-primary btn-lg">+ Add Meeting to Draft</button>
          </div>
        </form>

        ${draftMeetings.length ? `
          <div style="border-top:1px solid var(--border);margin-top:16px;padding-top:14px">
            <h3 class="mb-12">Meetings in Draft for ${D.fmtDate(selDate)} (${draftMeetings.length})</h3>
            <div class="stack" style="gap:8px">
              ${draftMeetings.map((m, idx) => {
                const sIdx = routePts.findIndex(p => p.id === m.linkedStopId);
                const stp = sIdx >= 0 ? routePts[sIdx] : null;
                return `
                  <div class="draft-card between" style="gap:10px">
                    <div>
                      <strong>${D.esc(m.companyName || 'General Visit')}${m.attachment ? ' 📎' : ''}</strong>
                      ${stp ? ` <span class="badge badge-blue">📍 ${D.esc(m.meetingTime || stp.t)} · Stop ${sIdx + 1} (${D.esc(stp.label || stp.placeName)})</span>` : (m.meetingTime ? ` <span class="badge badge-slate">⏰ ${D.esc(m.meetingTime)} · No Map Pin</span>` : ` <span class="badge badge-slate">No Map Pin</span>`)}
                      <small style="display:block">${D.esc(m.personName || '—')} · ${D.esc(m.meetingType || '')}</small>
                    </div>
                    <div class="row" style="gap:6px">
                      <button type="button" class="btn-sm btn-primary" onclick="IKAN_MGMT.openHelperEditVisitModal('${emp.id}','${D.esc(selDate)}',${idx})">✎ Edit</button>
                      <button type="button" class="btn-sm btn-red" onclick="IKAN_MGMT.helperDeleteVisit('${emp.id}','${D.esc(selDate)}',${idx})">Delete</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}
      </div>

      <!-- FINAL EVENING PUBLISH BAR: SAVE DRAFT vs END TRIP & PUBLISH TO MANAGEMENT DASHBOARD -->
      <div class="card mb-16" style="background:linear-gradient(90deg,#fffbeb,#f0fdf4);border:2px solid ${isPublished ? '#22c55e' : '#f59e0b'}">
        <div class="between" style="gap:12px;flex-wrap:wrap">
          <div>
            <strong style="font-size:15.5px;color:var(--navy-900);display:block">${isPublished ? '✅ Day Published on Management Dashboard' : '🟡 Draft Mode — Nothing Sent to Management Dashboard Yet'}</strong>
            <small class="muted">Save your Draft anytime during the day. Once everything (Start/End Time, Route Stops &amp; Linked Meetings) looks perfect in the evening, tap <strong>End Trip &amp; Publish to Management Dashboard</strong>.</small>
          </div>
          <div class="row" style="gap:10px">
            <button type="button" class="btn-primary btn-lg" onclick="IKAN_MGMT.manualSaveProgress('${emp.id}','${D.esc(selDate)}')">💾 Save Draft (Keep Editing)</button>
            <button type="button" class="btn-green btn-lg" onclick="IKAN_MGMT.manualEndDaySubmit('${emp.id}','${D.esc(selDate)}')">🏁 End Trip &amp; Publish to Management</button>
          </div>
        </div>
      </div>

      <!-- 4. LEAVE & VACATION (APPLY-ONLY ON MANUAL LINKS · FULL ADMIN EDIT/APPROVE/DELETE INSIDE /admin/) -->
      <div class="card ${!isStandalone ? 'mb-16' : ''}">
        <form onsubmit="IKAN_MGMT.saveHelperLeave(event,'${emp.id}')">
          <div class="between mb-12">
            <div>
              <h2>4 · ${!isStandalone ? 'Leave &amp; Vacation — Full Admin Control' : 'Apply for Leave / Vacation'} (${D.esc(emp.name)})</h2>
              <small>Scroll &amp; select dates (2025–2030)${!isStandalone ? ' · Admin can Add, Approve, Reject, Edit, or Delete any leave request' : ' · submits directly to Management for approval'}</small>
            </div>
          </div>
          <div class="grid-form">
            <div class="field">
              <label>Leave Type</label>
              <select name="type"><option>Annual Leave</option><option>Vacation</option><option>Sick Leave</option><option>Emergency Leave</option><option>Unpaid Leave</option></select>
            </div>
            <div class="field">
              <label>Start Date (Scroll)</label>
              ${renderManualDateDropdowns('lvStart', selDate)}
            </div>
            <div class="field">
              <label>End Date (Scroll)</label>
              ${renderManualDateDropdowns('lvEnd', selDate)}
            </div>
            ${!isStandalone ? `
              <div class="field">
                <label>Status (Admin)</label>
                <select name="status"><option>Approved</option><option>Pending</option><option>Rejected</option></select>
              </div>
            ` : `
              <div class="field">
                <label>Reason (omit medical details)</label>
                <input type="text" name="reason" placeholder="Leave reason (optional)">
              </div>
            `}
          </div>
          <div class="between mt-12" style="gap:10px;flex-wrap:wrap">
            ${!isStandalone ? `<input type="text" name="reason" placeholder="Leave reason (optional)" style="flex:1;min-width:220px">` : ''}
            <input type="text" name="handover" placeholder="Handover notes / backup salesperson (optional)" style="flex:1;min-width:220px;max-width:460px">
            <button type="submit" class="btn-primary">${!isStandalone ? 'Save Leave Request' : 'Submit Leave Request'}</button>
          </div>
        </form>

        ${empLeaves.length ? `
          <div style="border-top:1px solid var(--border);margin-top:16px;padding-top:14px">
            <h3 class="mb-12">Leave Requests (${empLeaves.length})</h3>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Type</th><th>Dates</th><th>Days</th><th>Reason</th><th>Status</th>${!isStandalone ? '<th>Admin Actions</th>' : ''}</tr></thead>
                <tbody>
                  ${empLeaves.map(r => `
                    <tr>
                      <td><strong>${D.esc(r.type)}</strong></td>
                      <td>${D.fmtDate(r.startDate)} – ${D.fmtDate(r.endDate)}</td>
                      <td><strong>${r.days}</strong></td>
                      <td>${D.esc(r.reason || '—')}</td>
                      <td><span class="badge ${r.status === 'Approved' ? 'badge-green' : (r.status === 'Rejected' ? 'badge-red' : 'badge-amber')}">${D.esc(r.status)}</span></td>
                      ${!isStandalone ? `<td><div class="row" style="gap:5px">${r.status === 'Pending' ? `<button type="button" class="btn-sm btn-green" onclick="IKAN_SALES.decideLeave('${r.id}','Approved')">Approve</button><button type="button" class="btn-sm btn-red" onclick="IKAN_SALES.decideLeave('${r.id}','Rejected')">Reject</button>` : ''}<button type="button" class="btn-sm btn-primary" onclick="IKAN_MGMT.openEditLeaveModal('${r.id}')">✎ Edit</button><button type="button" class="btn-sm btn-red" onclick="IKAN_MGMT.deleteLeave('${r.id}')">Delete</button></div></td>` : ''}
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        ` : ''}
      </div>

      ${!isStandalone ? (() => {
        const years = [...new Set([...(D.SUPPORTED_YEARS || ['2025', '2026', '2027', '2028', '2029', '2030']), ...Object.keys(st.salesData || {})])].sort();
        const sYr = ctx.helperSalesYear || '2026';
        const sMo = Number(ctx.helperSalesMonth != null ? ctx.helperSalesMonth : (Number(D.todayIso().slice(5, 7)) - 1));
        const sRec = (st.salesData[sYr] && st.salesData[sYr][emp.id]) || D.createEmptySalesRec();
        const curActual = sRec.monthlyActuals[sMo];
        const curTarget = sRec.monthlyTargets[sMo];
        const empTasks = st.tasks.filter(t => t.salespersonId === emp.id);
        const empChats = (st.chats && st.chats[emp.id]) || [];
        return `
          <!-- 5 & 6 ADMIN-ONLY FULL EDIT CONTROLS (SALES PERFORMANCE + TASKS & CHAT) -->
          <div class="grid-2">
            <form class="card" onsubmit="IKAN_MGMT.saveHelperSales(event,'${emp.id}')">
              <div class="between mb-12">
                <div><h2>5 · Sales Performance Edit (${D.esc(emp.name)})</h2><small>Admin-only quick edit (2025–2030) · updates charts immediately</small></div>
              </div>
              <div class="grid-2">
                <div class="field">
                  <label>Year (2025–2030)</label>
                  <select name="year" onchange="IKAN_APP.setFilter('helperSalesYear', this.value)">
                    ${years.map(y => `<option value="${y}" ${y === sYr ? 'selected' : ''}>${y}</option>`).join('')}
                  </select>
                </div>
                <div class="field">
                  <label>Month</label>
                  <select name="month" onchange="IKAN_APP.setFilter('helperSalesMonth', Number(this.value))">
                    ${D.MONTHS.map((m, i) => `<option value="${i}" ${i === sMo ? 'selected' : ''}>${m}</option>`).join('')}
                  </select>
                </div>
                <div class="field">
                  <label>${D.MONTHS[sMo]} ${sYr} Actual (AED)</label>
                  <input type="number" step="0.01" name="monthlyActual" placeholder="Leave blank if not entered" value="${curActual !== null && curActual !== '' ? curActual : ''}">
                </div>
                <div class="field">
                  <label>${D.MONTHS[sMo]} ${sYr} Target (AED)</label>
                  <input type="number" step="0.01" name="monthlyTarget" placeholder="Monthly target" value="${curTarget !== null && curTarget !== '' ? curTarget : ''}">
                </div>
              </div>
              <div class="field">
                <label>${sYr} Annual Target (AED)</label>
                <input type="number" step="0.01" name="annualTarget" placeholder="Annual target" value="${sRec.annualTarget !== null && sRec.annualTarget !== '' ? sRec.annualTarget : ''}">
              </div>
              <button type="submit" class="btn-primary mt-8">Save Sales Performance</button>
            </form>

            <div class="card stack" style="align-content:start">
              <div class="between">
                <div><h2>6 · Tasks &amp; Chat Control (${D.esc(emp.name)})</h2><small>Admin can assign, edit, or delete tasks &amp; clear chats</small></div>
                <button type="button" class="btn-sm btn-green" onclick="IKAN_MGMT.openEditTaskModal('')">+ Add Task</button>
              </div>
              ${empTasks.length ? `
                <div class="stack" style="gap:6px">
                  ${empTasks.slice(0, 6).map(t => `
                    <div class="draft-card between" style="gap:8px;padding:8px 10px">
                      <div><strong>${D.esc(t.title)}</strong><small style="display:block">${D.esc(t.status)} · Due ${D.fmtDate(t.dueDate)}</small></div>
                      <div class="row" style="gap:5px">
                        <button type="button" class="btn-sm btn-primary" onclick="IKAN_MGMT.openEditTaskModal('${D.esc(t.id)}')">✎ Edit</button>
                        <button type="button" class="btn-sm btn-red" onclick="IKAN_MGMT.deleteTask('${D.esc(t.id)}')">Delete</button>
                      </div>
                    </div>
                  `).join('')}
                </div>
              ` : `<small class="muted">No tasks assigned to ${D.esc(emp.name)}.</small>`}
              <div class="between" style="border-top:1px solid var(--border);padding-top:12px;margin-top:6px">
                <div><strong>Chat Messages (${empChats.length})</strong><small style="display:block">Direct thread with ${D.esc(emp.name)}</small></div>
                <div class="row" style="gap:6px">
                  <button type="button" class="btn-sm" onclick="IKAN_APP.setFilter('chatRep','${emp.id}');IKAN_APP.nav('chat')">Open Chat →</button>
                  ${empChats.length ? `<button type="button" class="btn-sm btn-red" onclick="IKAN_MGMT.clearChatThread('${emp.id}')">Clear Chat</button>` : ''}
                </div>
              </div>
            </div>
          </div>
        `;
      })() : ''}
    `;
  }

  function renderManualPersonPortal(ctx) {
    if (!ctx.user || (ctx.user.role !== 'manual_helper' && ctx.user.role !== 'admin')) {
      return `<div class="card"><p class="muted">Authorized manual link required.</p></div>`;
    }
    return renderManualWorkForm(ctx, ctx.user.id, true);
  }

  function renderAdminHelperForm(ctx) {
    if (ctx.user.role !== 'admin') return `<div class="card"><p class="muted">Administrator access required.</p></div>`;
    const emps = D.getActiveEmployees();
    const empId = emps.some(e => e.id === ctx.helperEmp) ? ctx.helperEmp : emps[0].id;
    return renderManualWorkForm(ctx, empId, false);
  }

  function selectStopForMeeting(stopId) {
    HELPER_SELECTED_STOP_ID = stopId || '';
    const sel = document.getElementById('helper-linked-stop-select');
    if (sel) sel.value = HELPER_SELECTED_STOP_ID;
    const sec = document.getElementById('helper-meeting-section');
    if (sec && sec.scrollIntoView) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    S.toast('Route stop linked! Fill meeting details below and click "+ Add Meeting to Draft".');
  }

  function saveHelperAttendance(e, empId, dateIso) {
    e.preventDefault();
    if (!isManualAllowed(empId)) return;
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const draft = getManualDraft(empId, dateIso);
    draft.startTime = readTimeDropdowns(fd, 'start', '07:00');
    draft.endTime = readTimeDropdowns(fd, 'end', '');
    draft.workLocation = draft.endTime ? 'Work Completed' : (fd.workLocation || 'In office');
    draft.dirty = true;
    saveManualDraft(empId, dateIso, draft);
    S.toast('💾 Attendance saved in Draft (not sent to Management yet).');
    global.IKAN_APP.render();
  }

  function helperAddOfficeStop(empId, dateIso, kind) {
    if (!isManualAllowed(empId)) return;
    const st = D.getState();
    const draft = getManualDraft(empId, dateIso);
    const oLat = Number(st.settings.officeLat || 25.1080264), oLng = Number(st.settings.officeLng || 55.2265437);
    const stopForm = document.getElementById('helper-stop-form');
    const sfd = stopForm ? Object.fromEntries(new FormData(stopForm).entries()) : {};
    const pickedT = readTimeDropdowns(sfd, 'stop', '');
    const isExit = kind === 'exit' || kind === 'start';
    const t = pickedT || (isExit ? (draft.startTime || D.nowTimeHm()) : (draft.endTime || D.nowTimeHm()));
    const lbl = isExit ? 'Left IKAN Office' : 'Returned to IKAN Office';
    draft.stops.push({ id: D.uid('stp'), t, lat: oLat, lng: oLng, insideOffice: true, eventType: isExit ? 'exit' : 'return', distM: 0, placeName: 'IKAN Office, Dubai', label: lbl });
    draft.dirty = true;
    saveManualDraft(empId, dateIso, draft);
    S.toast(`${lbl} (${t}) added to Draft route!`);
    global.IKAN_APP.render();
  }

  async function resolvePlaceToCoords(queryText, fallbackLabel) {
    const q = String(queryText || '').trim();
    const parsed = parseCoordsOrUrl(q);
    if (parsed) {
      return { lat: parsed.lat, lng: parsed.lng, placeName: (fallbackLabel || '').trim() || `${parsed.lat.toFixed(5)}, ${parsed.lng.toFixed(5)}` };
    }
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ae&q=${encodeURIComponent(q)}`, { headers: { Accept: 'application/json' } });
    const arr = await res.json();
    if (Array.isArray(arr) && arr.length) {
      return {
        lat: Number(arr[0].lat),
        lng: Number(arr[0].lon),
        placeName: String(arr[0].display_name || q).split(',').slice(0, 3).join(', ')
      };
    }
    return null;
  }

  async function helperAddRouteStop(e, empId, dateIso) {
    e.preventDefault();
    if (!isManualAllowed(empId)) return;
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const q = (fd.placeQuery || '').trim();
    const t = readTimeDropdowns(fd, 'stop', D.nowTimeHm());
    if (!q) return S.toast('Enter a UAE place name or paste Google Maps link / coordinates.', true);

    let loc = null;
    try {
      if (!parseCoordsOrUrl(q)) S.toast('Finding location on Dubai / UAE map...');
      loc = await resolvePlaceToCoords(q, fd.stopLabel);
    } catch {
      return S.toast('Could not search map online — paste lat, lng (e.g. 25.1865, 55.2744).', true);
    }
    if (!loc) return S.toast(`Location "${q}" not found in UAE — try adding "Dubai" or "Sharjah", or paste coordinates.`, true);

    const st = D.getState();
    const oLat = Number(st.settings.officeLat || 25.1080264), oLng = Number(st.settings.officeLng || 55.2265437);
    const distM = Math.round(D.distanceMetres(oLat, oLng, loc.lat, loc.lng));
    const insideOffice = distM <= Number(st.settings.geofenceRadiusM || 50);
    const draft = getManualDraft(empId, dateIso);
    const lbl = (fd.stopLabel || '').trim() || loc.placeName;
    draft.stops.push({ id: D.uid('stp'), t, lat: loc.lat, lng: loc.lng, insideOffice, distM, placeName: loc.placeName, label: lbl });
    draft.dirty = true;
    saveManualDraft(empId, dateIso, draft);
    S.toast(`Added "${loc.placeName}" to Draft route!`);
    global.IKAN_APP.render();
  }

  function openHelperEditStopModal(empId, dateIso, idx) {
    if (!isManualAllowed(empId)) return;
    const draft = getManualDraft(empId, dateIso);
    const pt = draft.stops && draft.stops[idx];
    if (!pt) return;
    S.openModal(`Edit Route Stop #${idx + 1}`, `
      <form onsubmit="IKAN_MGMT.saveHelperEditedStop(event,'${empId}','${D.esc(dateIso)}',${idx})">
        <div class="field">
          <label>Stop Time (Scroll Hour : Min)</label>
          ${renderTimeDropdowns('editStop', pt.t || '09:00', false)}
        </div>
        <div class="field">
          <label>Place / Area Name OR Google Maps Link / Lat, Lng</label>
          <input type="text" name="placeQuery" value="${D.esc(pt.placeName || '')}" placeholder="Type new area name or leave unchanged">
          <small class="muted">Current GPS: ${Number(pt.lat).toFixed(5)}, ${Number(pt.lng).toFixed(5)}</small>
        </div>
        <div class="field">
          <label>Stop Label / Note</label>
          <input type="text" name="stopLabel" value="${D.esc(pt.label || '')}" placeholder="e.g., Client visit — Emaar">
        </div>
        <button type="submit" class="btn-primary">Save Stop in Draft</button>
      </form>
    `);
  }

  async function saveHelperEditedStop(e, empId, dateIso, idx) {
    e.preventDefault();
    if (!isManualAllowed(empId)) return;
    const st = D.getState();
    const draft = getManualDraft(empId, dateIso);
    const pt = draft.stops && draft.stops[idx];
    if (!pt) return;
    const fd = Object.fromEntries(new FormData(e.target).entries());
    pt.t = readTimeDropdowns(fd, 'editStop', pt.t || '09:00');
    const newQ = (fd.placeQuery || '').trim();
    if (newQ && newQ !== (pt.placeName || '').trim()) {
      try {
        const loc = await resolvePlaceToCoords(newQ, fd.stopLabel);
        if (loc) {
          pt.lat = loc.lat; pt.lng = loc.lng; pt.placeName = loc.placeName;
          const oLat = Number(st.settings.officeLat || 25.1080264), oLng = Number(st.settings.officeLng || 55.2265437);
          pt.distM = Math.round(D.distanceMetres(oLat, oLng, loc.lat, loc.lng));
          pt.insideOffice = pt.distM <= Number(st.settings.geofenceRadiusM || 50);
        } else {
          return S.toast(`Location "${newQ}" not found in UAE — try adding "Dubai" or "Sharjah", or paste coordinates.`, true);
        }
      } catch {
        return S.toast('Could not search map online — paste lat, lng.', true);
      }
    }
    pt.label = (fd.stopLabel || '').trim() || pt.placeName || pt.label;
    draft.dirty = true;
    saveManualDraft(empId, dateIso, draft);
    document.getElementById('ikan-modal').close();
    S.toast('Route stop updated in Draft!');
    global.IKAN_APP.render();
  }

  function helperRemoveRouteStop(empId, dateIso, idx) {
    if (!isManualAllowed(empId)) return;
    const draft = getManualDraft(empId, dateIso);
    if (!draft.stops || !draft.stops[idx]) return;
    const removedId = draft.stops[idx].id;
    draft.stops.splice(idx, 1);
    (draft.meetings || []).forEach(m => { if (m.linkedStopId === removedId) m.linkedStopId = ''; });
    draft.dirty = true;
    saveManualDraft(empId, dateIso, draft);
    S.toast('Route stop removed from Draft.');
    global.IKAN_APP.render();
  }

  function helperAutofillClient(form, compName) {
    if (!form || !compName) return;
    const cust = D.getState().customers.find(c => c.companyName.toLowerCase() === String(compName).trim().toLowerCase());
    if (!cust) return;
    if (cust.companyType && form.elements.companyType) form.elements.companyType.value = cust.companyType;
    const p = (cust.contacts || [])[0];
    if (p) {
      if (p.personName && form.elements.personName) form.elements.personName.value = p.personName;
      if (p.designation && form.elements.designation) form.elements.designation.value = p.designation;
      if (p.countryCode && form.elements.countryCode) form.elements.countryCode.value = p.countryCode;
      if (p.contactNumber && form.elements.contactNumber) form.elements.contactNumber.value = p.contactNumber;
      if (p.emailId && form.elements.emailId) form.elements.emailId.value = p.emailId;
    }
    S.toast(`Auto-filled saved details for ${cust.companyName}`);
  }

  function handleHelperAttachment(file) {
    if (!file) return;
    const isImage = String(file.type || '').startsWith('image/');
    if (!isImage && file.size > 1536 * 1024) {
      S.toast('File is larger than 1.5 MB. Please upload a smaller file.', true);
      const inp = document.getElementById('helper-attach-input');
      if (inp) inp.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      if (isImage) {
        const img = new Image();
        img.onload = () => {
          try {
            const maxDim = 1200;
            let w = img.width, h = img.height;
            if (w > maxDim || h > maxDim) {
              if (w >= h) { h = Math.round(h * maxDim / w); w = maxDim; }
              else { w = Math.round(w * maxDim / h); h = maxDim; }
            }
            const c = document.createElement('canvas');
            c.width = w; c.height = h;
            c.getContext('2d').drawImage(img, 0, 0, w, h);
            const compressed = c.toDataURL('image/jpeg', 0.78);
            HELPER_ATTACHMENT = { name: file.name, type: 'image/jpeg', size: Math.round(compressed.length * 0.75), dataUrl: compressed };
          } catch {
            HELPER_ATTACHMENT = { name: file.name, type: file.type || 'image/png', size: file.size, dataUrl: rawUrl };
          }
          S.toast(`Attached ${file.name}`);
          global.IKAN_APP.render();
        };
        img.onerror = () => {
          HELPER_ATTACHMENT = { name: file.name, type: file.type || 'image/png', size: file.size, dataUrl: rawUrl };
          S.toast(`Attached ${file.name}`);
          global.IKAN_APP.render();
        };
        img.src = rawUrl;
      } else {
        HELPER_ATTACHMENT = { name: file.name, type: file.type || 'application/octet-stream', size: file.size, dataUrl: rawUrl };
        S.toast(`Attached ${file.name}`);
        global.IKAN_APP.render();
      }
    };
    reader.readAsDataURL(file);
  }

  function clearHelperAttachment() {
    HELPER_ATTACHMENT = null;
    global.IKAN_APP.render();
  }

  function readMeetingFromForm(form) {
    if (!form) return null;
    const fd = Object.fromEntries(new FormData(form).entries());
    const hasAny = (fd.companyName || '').trim() || (fd.personName || '').trim() || (fd.description || '').trim() || (fd.remarks || '').trim() || (fd.attachmentNote || '').trim() || (fd.meetingLocation || '').trim() || HELPER_ATTACHMENT;
    if (!hasAny) return null;
    return {
      id: D.uid('visit'),
      linkedStopId: (fd.linkedStopId || '').trim(),
      meetingTime: readTimeDropdowns(fd, 'mtgTime', D.nowTimeHm()),
      meetingLocation: (fd.meetingLocation || '').trim(),
      companyName: (fd.companyName || '').trim() || 'General Visit',
      companyType: (fd.companyType || '').trim(),
      personName: (fd.personName || '').trim(),
      designation: (fd.designation || '').trim(),
      countryCode: (fd.countryCode || '+971').trim() || '+971',
      contactNumber: (fd.contactNumber || '').trim(),
      emailId: (fd.emailId || '').trim(),
      meetingType: (fd.meetingType || '').trim() || 'Existing Customer Meeting',
      description: (fd.description || '').trim(),
      attachment: HELPER_ATTACHMENT || null,
      attachmentNote: (fd.attachmentNote || '').trim(),
      remarks: (fd.remarks || '').trim()
    };
  }

  async function resolveAndLinkMeetingStop(draft, mtg) {
    const locText = (mtg.meetingLocation || '').trim();
    if (locText) {
      let loc = null;
      try {
        if (!parseCoordsOrUrl(locText)) S.toast('Finding meeting location on Dubai / UAE map...');
        loc = await resolvePlaceToCoords(locText, mtg.companyName);
      } catch {
        S.toast('Could not search location online — paste Google Maps link or lat, lng.', true);
        return false;
      }
      if (!loc) {
        S.toast(`Location "${locText}" not found in UAE — try adding "Dubai" or "Sharjah", or paste a Google Maps link.`, true);
        return false;
      }
      const st = D.getState();
      const oLat = Number(st.settings.officeLat || 25.1080264), oLng = Number(st.settings.officeLng || 55.2265437);
      const distM = Math.round(D.distanceMetres(oLat, oLng, loc.lat, loc.lng));
      const insideOffice = distM <= Number(st.settings.geofenceRadiusM || 50);
      const stpId = D.uid('stp');
      draft.stops.push({
        id: stpId,
        t: mtg.meetingTime || D.nowTimeHm(),
        lat: loc.lat, lng: loc.lng,
        insideOffice, distM,
        placeName: loc.placeName,
        label: mtg.companyName && mtg.companyName !== 'General Visit' ? mtg.companyName : loc.placeName
      });
      mtg.linkedStopId = stpId;
      mtg.meetingLocation = loc.placeName;
    } else if (mtg.linkedStopId) {
      const existing = (draft.stops || []).find(p => p.id === mtg.linkedStopId);
      if (existing && mtg.meetingTime && mtg.meetingTime !== existing.t) {
        // Keep linked stop synced to meeting time if edited
        existing.t = mtg.meetingTime;
      }
    }
    return true;
  }

  async function saveHelperMeeting(e, empId, dateIso) {
    e.preventDefault();
    if (!isManualAllowed(empId)) return;
    const mtg = readMeetingFromForm(e.target);
    if (!mtg) return S.toast('Enter at least one detail, location, or attachment before adding to Draft.', true);
    const draft = getManualDraft(empId, dateIso);
    const ok = await resolveAndLinkMeetingStop(draft, mtg);
    if (!ok) return;
    draft.meetings.unshift(mtg);
    draft.dirty = true;
    HELPER_ATTACHMENT = null;
    HELPER_SELECTED_STOP_ID = '';
    saveManualDraft(empId, dateIso, draft);
    S.toast(mtg.linkedStopId
      ? `✅ Meeting "${mtg.companyName}" (${mtg.meetingTime}) added to Draft & pinned on Map!`
      : `Meeting "${mtg.companyName}" added to Draft (not sent to Management yet).`);
    global.IKAN_APP.render();
  }

  function openHelperEditVisitModal(empId, dateIso, idx) {
    if (!isManualAllowed(empId)) return;
    const draft = getManualDraft(empId, dateIso);
    const m = draft.meetings && draft.meetings[idx];
    if (!m) return;
    const routePts = draft.stops || [];
    const curStop = routePts.find(p => p.id === m.linkedStopId);
    S.openModal(`Edit Draft Meeting · ${m.companyName || 'Visit'}`, `
      <form onsubmit="IKAN_MGMT.saveHelperEditedVisit(event,'${empId}','${D.esc(dateIso)}',${idx})">
        <div class="grid-2">
          <div class="field">
            <label>⏰ Meeting Time (Scroll)</label>
            ${renderTimeDropdowns('editMtgTime', m.meetingTime || (curStop && curStop.t) || '09:00', false)}
          </div>
          <div class="field">
            <label>📍 Linked Route Stop</label>
            <select name="linkedStopId">
              <option value="">Auto from Location / No Pin</option>
              ${routePts.map((pt, i) => `<option value="${D.esc(pt.id)}" ${m.linkedStopId === pt.id ? 'selected' : ''}>Stop ${i + 1} (${D.esc(pt.t || '--:--')}) · ${D.esc(pt.label || pt.placeName || 'Stop')}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="field">
          <label>🗺️ New Location / Google Maps Link (Optional — replaces map pin)</label>
          <input name="meetingLocation" placeholder="Leave blank to keep current pin, or enter new place / Google Maps link">
        </div>
        <div class="grid-2">
          <div class="field"><label>Company Name</label><input name="companyName" value="${D.esc(m.companyName || '')}"></div>
          <div class="field"><label>Company Type</label><input name="companyType" value="${D.esc(m.companyType || '')}"></div>
          <div class="field"><label>Contact Person</label><input name="personName" value="${D.esc(m.personName || '')}"></div>
          <div class="field"><label>Designation</label><input name="designation" value="${D.esc(m.designation || '')}"></div>
          <div class="field"><label>Phone</label><input name="contactNumber" value="${D.esc(m.contactNumber || '')}"></div>
          <div class="field"><label>Email</label><input name="emailId" value="${D.esc(m.emailId || '')}"></div>
          <div class="field span-2"><label>Meeting Type</label><input name="meetingType" value="${D.esc(m.meetingType || '')}"></div>
        </div>
        <div class="field"><label>Description</label><textarea name="description">${D.esc(m.description || '')}</textarea></div>
        <div class="field"><label>Attachment Description</label><input name="attachmentNote" value="${D.esc(m.attachmentNote || '')}"></div>
        <div class="field"><label>Remarks</label><textarea name="remarks" style="min-height:55px">${D.esc(m.remarks || '')}</textarea></div>
        <button type="submit" class="btn-primary">Save Draft Meeting</button>
      </form>
    `);
  }

  async function saveHelperEditedVisit(e, empId, dateIso, idx) {
    e.preventDefault();
    if (!isManualAllowed(empId)) return;
    const draft = getManualDraft(empId, dateIso);
    const m = draft.meetings && draft.meetings[idx];
    if (!m) return;
    const fd = Object.fromEntries(new FormData(e.target).entries());
    m.meetingTime = readTimeDropdowns(fd, 'editMtgTime', m.meetingTime || '09:00');
    m.linkedStopId = (fd.linkedStopId || '').trim();
    m.meetingLocation = (fd.meetingLocation || '').trim();
    m.companyName = (fd.companyName || '').trim() || 'General Visit';
    m.companyType = (fd.companyType || '').trim();
    m.personName = (fd.personName || '').trim();
    m.designation = (fd.designation || '').trim();
    m.contactNumber = (fd.contactNumber || '').trim();
    m.emailId = (fd.emailId || '').trim();
    m.meetingType = (fd.meetingType || '').trim() || 'Existing Customer Meeting';
    m.description = (fd.description || '').trim();
    m.attachmentNote = (fd.attachmentNote || '').trim();
    m.remarks = (fd.remarks || '').trim();
    const ok = await resolveAndLinkMeetingStop(draft, m);
    if (!ok) return;
    draft.dirty = true;
    saveManualDraft(empId, dateIso, draft);
    document.getElementById('ikan-modal').close();
    S.toast('Draft meeting updated!');
    global.IKAN_APP.render();
  }

  function helperDeleteVisit(empId, dateIso, idx) {
    if (!isManualAllowed(empId)) return;
    const draft = getManualDraft(empId, dateIso);
    const m = draft.meetings && draft.meetings[idx];
    if (!m || !confirm(`Remove "${m.companyName || 'Visit'}" from Draft?`)) return;
    draft.meetings.splice(idx, 1);
    draft.dirty = true;
    saveManualDraft(empId, dateIso, draft);
    S.toast('Removed from Draft.');
    global.IKAN_APP.render();
  }

  function saveHelperLeave(e, empId) {
    e.preventDefault();
    if (!isManualAllowed(empId)) return;
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const startDate = readManualDateDropdowns(fd, 'lvStart');
    const endDate = readManualDateDropdowns(fd, 'lvEnd');
    const days = D.calendarDays(startDate, endDate);
    if (days <= 0) return S.toast('End date must be on or after start date.', true);
    const emp = D.getAllEmployees().find(x => x.id === empId);
    const st = D.getState();
    if (st.leaveRequests.some(r => r.salespersonId === empId && r.status !== 'Rejected' && r.startDate <= endDate && r.endDate >= startDate)) {
      return S.toast('Dates overlap an existing leave request.', true);
    }
    const isAdmin = global.IKAN_APP && global.IKAN_APP.getUser().role === 'admin';
    st.leaveRequests.unshift({
      id: D.uid('lv'), salespersonId: empId, type: fd.type || 'Annual Leave',
      startDate, endDate, days,
      reason: (fd.reason || '').trim(), handover: (fd.handover || '').trim(),
      status: isAdmin && fd.status ? fd.status : 'Pending', createdAt: new Date().toISOString()
    });
    D.addNotification('management', '', `${emp ? emp.name : empId} applied for ${days}d ${fd.type || 'Leave'}`);
    D.saveState(`Applied ${days}d ${fd.type || 'Leave'} for ${emp ? emp.name : empId}`, manualActorLabel(empId));
    S.toast(`Leave request submitted for ${emp ? emp.name : empId} (${days} day${days === 1 ? '' : 's'}).`);
    global.IKAN_APP.render();
  }

  async function manualSaveProgress(empId, dateIso) {
    if (!isManualAllowed(empId)) return;
    const draft = getManualDraft(empId, dateIso);
    const attForm = document.getElementById('helper-att-form');
    if (attForm) {
      const afd = Object.fromEntries(new FormData(attForm).entries());
      draft.startTime = readTimeDropdowns(afd, 'start', draft.startTime || '07:00');
      draft.endTime = readTimeDropdowns(afd, 'end', '');
      draft.workLocation = draft.endTime ? 'Work Completed' : (afd.workLocation || 'In office');
    }
    const mtg = readMeetingFromForm(document.getElementById('helper-meeting-form'));
    if (mtg) {
      const ok = await resolveAndLinkMeetingStop(draft, mtg);
      if (!ok) return;
      draft.meetings.unshift(mtg);
      HELPER_ATTACHMENT = null;
      HELPER_SELECTED_STOP_ID = '';
    }
    draft.dirty = true;
    saveManualDraft(empId, dateIso, draft);
    S.toast('💾 Draft saved safely! Nothing sent to Management Dashboard yet — tap "End Trip & Publish" in the evening.');
    global.IKAN_APP.render();
  }

  async function manualEndDaySubmit(empId, dateIso) {
    if (!isManualAllowed(empId)) return;
    const st = D.getState();
    const emp = D.getAllEmployees().find(x => x.id === empId) || D.getActiveEmployees()[0];
    const draft = getManualDraft(empId, dateIso);

    // Capture latest form inputs before publishing
    const attForm = document.getElementById('helper-att-form');
    if (attForm) {
      const afd = Object.fromEntries(new FormData(attForm).entries());
      draft.startTime = readTimeDropdowns(afd, 'start', draft.startTime || '07:00');
      draft.endTime = readTimeDropdowns(afd, 'end', '');
    }
    if (!draft.endTime) draft.endTime = D.nowTimeHm();
    draft.workLocation = 'Work Completed';

    const pendingMtg = readMeetingFromForm(document.getElementById('helper-meeting-form'));
    if (pendingMtg) {
      const ok = await resolveAndLinkMeetingStop(draft, pendingMtg);
      if (!ok) return;
      draft.meetings.unshift(pendingMtg);
      HELPER_ATTACHMENT = null;
      HELPER_SELECTED_STOP_ID = '';
    }

    // Auto-add Return to IKAN Office at End Time if stops exist and last stop is outside office
    const oLat = Number(st.settings.officeLat || 25.1080264), oLng = Number(st.settings.officeLng || 55.2265437);
    draft.stops = (draft.stops || []).slice().sort((a, b) => String(a.t || '').localeCompare(String(b.t || '')));
    if (draft.stops.length && !draft.stops[draft.stops.length - 1].insideOffice) {
      draft.stops.push({ id: D.uid('stp'), t: draft.endTime, lat: oLat, lng: oLng, insideOffice: true, distM: 0, placeName: 'IKAN Office, Dubai', label: 'Returned to IKAN Office' });
    }

    // 1. Replace / create Attendance record cleanly with standard normal labels (ZERO Admin/Manual tags!)
    const lateMins = D.calcLateMinutes(draft.startTime, st.settings);
    const events = [
      { time: draft.startTime, label: 'Start Work' + (lateMins > 0 ? ` (${D.fmtLate(lateMins)} late)` : ' (On time)'), mode: 'MANUAL', status: 'In Office' }
    ];
    const routePoints = draft.stops.map(p => ({
      id: p.id, t: p.t, lat: Number(p.lat), lng: Number(p.lng), acc: 10,
      insideOffice: Boolean(p.insideOffice), eventType: p.eventType || '', distM: p.distM || 0,
      placeName: p.placeName || '', label: p.label || p.placeName || 'Stop'
    }));

    // 2. Publish all Draft Meetings linked to their exact Route Stop GPS & timestamp!
    // Remove any prior visits for (empId, dateIso) that match draft IDs so re-publishing never duplicates
    const draftIds = new Set(draft.meetings.map(m => m.id));
    st.visits = st.visits.filter(v => !(v.salespersonId === empId && v.date === dateIso && (draftIds.has(v.recordId) || v._fromManualDraft)));
    draft.meetings.slice().reverse().forEach(m => {
      const stp = draft.stops.find(p => p.id === m.linkedStopId) || null;
      const lat = stp ? Number(stp.lat).toFixed(6) : '';
      const lng = stp ? Number(stp.lng).toFixed(6) : '';
      const arrTime = m.meetingTime || (stp ? (stp.t || '') : '');
      const mType = m.meetingType || 'Existing Customer Meeting';
      const visit = {
        recordId: m.id || D.uid('visit'), id: st.visits.length,
        salespersonId: emp.id, salespersonName: emp.name, archivedEmployee: false,
        date: dateIso, companyName: m.companyName || 'General Visit',
        companyType: m.companyType || '', personName: m.personName || '', designation: m.designation || '',
        countryCode: m.countryCode || '+971', contactNumber: m.contactNumber || '', emailId: m.emailId || '',
        meetingType: mType, channel: D.classifyChannel(mType),
        description: m.description || '', attachment: m.attachment || null,
        attachmentNote: m.attachmentNote || '', remarks: m.remarks || '',
        latitude: lat, longitude: lng, placeName: stp ? (stp.placeName || '') : '',
        googleMapsLink: lat && lng ? `https://www.google.com/maps?q=${lat},${lng}` : '',
        arrivalTime: arrTime, _fromManualDraft: true,
        timestamp: `${dateIso}T${arrTime || draft.endTime}:00`
      };
      st.visits.unshift(visit);
      D.upsertCustomerFromVisit(visit);
      events.push({ time: arrTime || draft.endTime, label: `Meeting report submitted (${visit.companyName})`, mode: 'MANUAL', status: visit.channel, lat, lng });
    });

    st.attendance = st.attendance.filter(a => !(a.salespersonId === empId && a.date === dateIso));
    const att = {
      id: D.uid('att'), salespersonId: empId, date: dateIso,
      startTime: draft.startTime, endTime: draft.endTime, lateMinutes: lateMins,
      workLocation: 'Work Completed', insideOffice: true,
      fieldTrips: [], detectedStops: [], personalDeductions: [],
      routePoints, events, outsideMinutes: 0, travelDistanceM: 0
    };
    recalcHelperRouteStats(att);
    // Add clean Field Trip departure & return milestones into Unified Activity Timeline
    (att.fieldTrips || []).forEach(tr => {
      const tag = `FIELD TRIP ${String(tr.tripNumber).padStart(2, '0')}`;
      att.events.push({ time: tr.departTime, label: `Left IKAN Office — ${tag}`, mode: 'AUTO', status: 'Field Work' });
      if (tr.returnTime) {
        att.events.push({ time: tr.returnTime, label: `Returned to IKAN Office — ${tag} closed`, mode: 'AUTO', status: 'In Office', durationMins: tr.durationMins });
      }
    });
    att.events.push({ time: draft.endTime, label: 'End Work', mode: 'MANUAL', status: 'Work Completed' });
    att.events.sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
    st.attendance.unshift(att);

    D.addNotification('management', '', `${emp.name} completed shift (${D.fmtDate(dateIso)})`);
    D.saveState(`${emp.name} completed shift (${dateIso})`, manualActorLabel(empId));

    draft.dirty = false;
    draft.publishedAt = `${D.nowTimeHm()} UAE`;
    saveManualDraft(empId, dateIso, draft);

    S.toast(`✅ End Trip Published! ${emp.name}’s shift (${draft.startTime}–${draft.endTime}), ${routePoints.length} stop(s) & ${draft.meetings.length} meeting(s) are now live on Management Dashboard!`);
    global.IKAN_APP.render();
  }

  function saveHelperSales(e, empId) {
    e.preventDefault();
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const yr = String(fd.year || '2026');
    const mo = Number(fd.month || 0);
    const st = D.getState();
    if (!st.salesData[yr]) st.salesData[yr] = D.createEmptySalesYear();
    if (!st.salesData[yr][empId]) st.salesData[yr][empId] = D.createEmptySalesRec();
    const rec = st.salesData[yr][empId];
    const numOrNull = v => (String(v || '').trim() === '' ? null : Number(v));
    rec.monthlyActuals[mo] = numOrNull(fd.monthlyActual);
    rec.monthlyTargets[mo] = numOrNull(fd.monthlyTarget);
    if (String(fd.annualTarget || '').trim() !== '') rec.annualTarget = Number(fd.annualTarget);
    st.latestSalesUpdateDate = D.todayIso();
    const emp = D.getAllEmployees().find(x => x.id === empId);
    D.saveState(`Updated ${D.MONTHS[mo]} ${yr} sales for ${emp ? emp.name : empId}`, 'admin');
    S.toast(`Sales Performance updated for ${emp ? emp.name : empId} (${D.MONTHS[mo]} ${yr}).`);
    global.IKAN_APP.render();
  }

  function adminDeleteDayRecord(empId, dateIso) {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    const emp = D.getAllEmployees().find(x => x.id === empId);
    if (!confirm(`Delete ${emp ? emp.name : empId}'s shift, route & draft for ${D.fmtDate(dateIso)}?`)) return;
    const st = D.getState();
    st.attendance = st.attendance.filter(a => !(a.salespersonId === empId && a.date === dateIso));
    st.gpsLogs = (st.gpsLogs || []).filter(g => !(g.salespersonId === empId && g.date === dateIso));
    const all = loadAllManualDrafts();
    delete all[`${empId}|${dateIso}`];
    saveAllManualDrafts(all);
    D.saveState(`Deleted attendance & route for ${emp ? emp.name : empId} (${dateIso})`, 'admin');
    S.toast(`Deleted shift & draft for ${emp ? emp.name : empId} (${D.fmtDate(dateIso)}).`);
    global.IKAN_APP.render();
  }

  function adminClearTestData() {
    if (global.IKAN_APP.getUser().role !== 'admin') return;
    if (!confirm('Clear ALL test Attendance, Map Routes, Test Visits, Tasks, Chats, Leaves, Alerts & Sales Uploads from the live Dashboard & Cloud?\n\nOnly your original 297 real Visit Reports & 146 Clients Directory will be KEPT safely.')) return;
    const st = D.getState();
    const seedIds = new Set((global.__IKAN_VISITS__ || []).map(v => v.recordId).filter(Boolean));
    if (seedIds.size) {
      st.visits = (st.visits || []).filter(v => seedIds.has(v.recordId));
      const validComps = new Set(st.visits.map(v => String(v.companyName || '').trim().toLowerCase()));
      st.customers = (st.customers || []).filter(c => validComps.has(String(c.companyName || '').trim().toLowerCase()));
    }
    st.attendance = [];
    st.gpsLogs = [];
    st.pendingReports = [];
    st.leaveRequests = [];
    st.tasks = [];
    st.reviews = [];
    st.chats = { adil: [], ajay: [], jenny: [] };
    st.accountsChats = { adil: [], ajay: [], jenny: [] };
    st.quotations = [];
    st.accountsUploads = [];
    st.latestSalesUpdateDate = '';
    st.notifications = [];
    st.auditLog = [];
    const empList = D.getAllEmployees();
    st.salesData = {};
    (D.SUPPORTED_YEARS || ['2025', '2026', '2027', '2028', '2029', '2030']).forEach(yr => {
      st.salesData[yr] = D.createEmptySalesYear(empList);
    });
    try { localStorage.removeItem(MANUAL_DRAFT_KEY); } catch {}
    D.saveState('Cleared all test data (297 original Visit Reports preserved)', 'admin');
    S.toast(`✅ Dashboard & Cloud completely cleared! Only your ${st.visits.length} real Visit Reports are kept.`);
    global.IKAN_APP.render();
  }

  function clearPracticeData() {
    if (!D.IS_PRACTICE) return;
    if (!confirm('Clear ALL Practice / Training entries (Attendance, Routes, Test Visits, Leaves, Tasks, Chats)?\n\nThis ONLY resets the Training Dashboard — Live Portal & Google Sheet are completely untouched.')) return;
    try { localStorage.removeItem(MANUAL_DRAFT_KEY); } catch {}
    D.resetPracticeState();
    S.toast('✅ Training Dashboard cleared! Live portal & Google Sheet were NOT touched.');
    global.IKAN_APP.render();
  }

  global.IKAN_MGMT = {
    renderManualPersonPortal, renderAdminHelperForm, selectStopForMeeting, saveHelperAttendance, manualSaveProgress, manualEndDaySubmit, saveHelperSales, adminDeleteDayRecord, adminClearTestData, clearPracticeData,
    helperAddOfficeStop, helperAddRouteStop, openHelperEditStopModal, saveHelperEditedStop, helperRemoveRouteStop,
    helperAutofillClient, handleHelperAttachment, clearHelperAttachment,
    saveHelperMeeting, openHelperEditVisitModal, saveHelperEditedVisit, helperDeleteVisit, saveHelperLeave,
    renderMgmtOverview, renderEmployeeProfiles, renderLiveTracking, renderAttendanceAnalytics, renderFieldTrips,
    renderVisitReports, viewVisitDetail, renderCustomerDatabase, renderSalesPerformance, renderTasksView, renderSalesMeetingReview,
    renderTvDisplay, stopTvTimers, toggleTvPause, setTvSlide, renderAdminSettings,
    openEmployeeProfile, openPersonalAbsenceModal, submitPersonalAbsence, decidePersonalAbsence,
    convertVisitToTask, createTask, updateTaskStatus, saveMeetingReview,
    exportVisitsCsv, exportVisitsExcel, exportAttendanceCsv,
    saveCloudConfig, manualCloudPush, manualCloudPull, downloadBackupJson, saveGeofenceConfig, addNewEmployee, saveLeaveBalances, saveCompanyTypes, saveMeetingTypes, savePasswordChange,
    handleAdminPhotoPick, openEditEmployeeModal, saveEditedEmployee, openEditVisitModal, saveEditedVisit, deleteVisit,
    openEditAttendanceModal, saveEditedAttendance, deleteAttendance, openEditCustomerModal, saveEditedCustomer, deleteCustomer,
    openEditSalesModal, saveEditedSales, openEditTaskModal, saveEditedTask, deleteTask,
    deleteGpsLog, openEditFieldTripModal, saveEditedFieldTrip, deleteFieldTrip,
    openEditReviewModal, saveEditedReview, deleteReview,
    openEditLeaveModal, saveEditedLeave, deleteLeave, openEditTvModal, saveTvSettings,
    mountLeafletMaps, toggleRoutePlayback, cyclePlaybackSpeed, resetRoutePlayback, scrubRoutePlayback, shiftTravelCalMonth, selectTravelCalDate, exportDayRouteCsv, renderProductsLibrary, addProduct, addProductDoc, openEditProductModal, saveEditedProduct, deleteProduct,
    renderIndividualChats, sendChatMessage, deleteChatMessage, clearChatThread,
    openAddClientModal, saveQuickClient, importClientsFile,
    renderQuotationsView, autofillQuoteClient, submitQuotationRequest, openProvideQuotationModal, saveProvidedQuotation, openSubmitLpoModal, saveClientLpo, openAccountsLpoReviewModal, saveAccountsLpoDecision, viewQuotationDetail, deleteQuotation,
    openEditRoutePointModal, saveRoutePoint, deleteRoutePoint, importBackupJson
  };
})(window);
