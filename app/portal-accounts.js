/* IKAN Accounts Department Portal (Sections 27–36)
 * One Excel File. One Submission. Complete Automatic Sales Updates.
 * Zero GPS or confidential attendance information shown here.
 */
(function (global) {
  'use strict';

  const D = global.IKAN_DATA;
  const S = global.IKAN_SALES;

  let CURRENT_PREVIEW = null;
  let REPORT_DATE = D.todayIso();

  function renderAccountsPortal(ctx) {
    const st = D.getState();
    const isAdmin = ctx.user.role === 'admin';
    const uploads = st.accountsUploads || [];

    return `
      <!-- Simple Accounts Header Banner -->
      <div class="card card-dark between mb-16">
        <div>
          <h2 style="font-size:21px">Accounts Sales Update Portal</h2>
          <small>One Excel File. One Submission. Complete Automatic Sales Updates — upload your existing workbook as-is.</small>
        </div>
        <div class="row" style="gap:14px">
          <div style="text-align:right">
            <small style="display:block">Latest Sales Update Date</small>
            <strong style="font-size:17px">${st.latestSalesUpdateDate ? D.fmtDate(st.latestSalesUpdateDate) : 'No uploads yet'}</strong>
          </div>
          <button type="button" class="btn-green" onclick="IKAN_APP.nav('sales')">View Sales Performance →</button>
        </div>
      </div>

      <!-- Step 1: Upload Existing Excel Report -->
      <div class="card mb-16">
        <div class="between mb-12">
          <div>
            <h2>Upload Existing Excel Sales Report</h2>
            <small>Supports your original multi-sheet workbook (<code>Jenny's Sales</code>, <code>Adils'Sales</code>, <code>Ajay' s'Sales</code>, <code>Essam's Sales</code>)</small>
          </div>
          <div class="row">
            <label style="font-size:12.5px;color:var(--muted)">Report Date:</label>
            <input type="date" id="acc-report-date" value="${D.esc(REPORT_DATE)}" onchange="IKAN_ACCOUNTS.setReportDate(this.value)">
          </div>
        </div>

        <label class="dropzone" id="acc-dropzone" style="display:block"
          ondragover="event.preventDefault();this.classList.add('drag')"
          ondragleave="this.classList.remove('drag')"
          ondrop="event.preventDefault();this.classList.remove('drag');IKAN_ACCOUNTS.handleFile(event.dataTransfer.files[0])">
          <input type="file" id="acc-excel-input" accept=".xlsx,.xls,.xlsm" style="display:none" onchange="IKAN_ACCOUNTS.handleFile(this.files[0])">
          <div style="font-size:16px;font-weight:700;color:var(--navy-900);margin-bottom:4px">Click to Select or Drop Accounts Excel File (.xlsx / .xls)</div>
          <small>Original format accepted directly — blank cells remain “Not Entered”, cumulative monthly snapshots never double-count.</small>
        </label>
      </div>

      <!-- Step 2: Automatic Import Preview (Section 30) -->
      ${CURRENT_PREVIEW ? renderPreviewPanel(CURRENT_PREVIEW) : ''}

      <!-- Live Uploaded Sales Performance Summary (appears automatically once Excel is uploaded) -->
      ${st.latestSalesUpdateDate ? (() => {
        const yrs = Object.keys(st.salesData || { '2026': 1 }).sort();
        const yr = yrs.includes('2026') ? '2026' : yrs[yrs.length - 1];
        const emps = D.getActiveEmployees();
        return `
          <div class="card mb-16">
            <div class="between mb-12">
              <div>
                <h2>Sales Performance Overview (${D.esc(yr)})</h2>
                <small>Auto-updated from your Excel upload (${D.fmtDate(st.latestSalesUpdateDate)}) — click <strong>Full Charts &amp; Monthly Breakdown</strong> for details</small>
              </div>
              <button type="button" class="btn-primary btn-sm" onclick="IKAN_APP.nav('sales')">Full Charts &amp; Monthly Breakdown →</button>
            </div>
            <div class="grid-3">
              ${emps.map(e => {
                const sm = D.getSalesMetrics(e.id, yr, 'Full year');
                return `
                  <div class="kpi-card" style="cursor:pointer" onclick="IKAN_APP.setFilter('salesEmp','${e.id}');IKAN_APP.nav('sales')">
                    <div class="between mb-8">
                      <div class="row" style="gap:7px">${S.avatarHtml(e.id, 'avatar-sm')}<strong>${D.esc(e.name)}</strong></div>
                      <span class="badge ${sm.achievement !== null && sm.achievement >= 100 ? 'badge-green' : 'badge-blue'}">${sm.achievement !== null ? sm.achievement.toFixed(1) + '%' : '—'}</span>
                    </div>
                    <span class="kpi-val" style="font-size:19px">${sm.totalActual !== null ? D.fmtAed(sm.totalActual) : 'Not Entered'}</span>
                    <span class="kpi-sub">Target: ${sm.totalTarget !== null ? D.fmtAed(sm.totalTarget) : '—'} · ${sm.recordedMonths} mo</span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `;
      })() : ''}

      <!-- Step 3: Upload History (Section 35) -->
      <div class="card">
        <div class="between mb-12">
          <h2>Accounts Upload History (${uploads.length})</h2>
          <small>Complete audit trail of submitted Excel snapshots</small>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Upload Date &amp; Time</th><th>Filename</th><th>Report Date</th><th>Years</th><th>Uploaded By</th>
                <th>Employees</th><th>New / Revised</th><th>Status</th>${isAdmin ? '<th>Restore</th>' : ''}
              </tr>
            </thead>
            <tbody>
              ${uploads.map(u => `
                <tr>
                  <td style="white-space:nowrap">${D.fmtDate(u.uploadDate)} ${D.esc(u.uploadTime)}</td>
                  <td><strong>${D.esc(u.filename)}</strong></td>
                  <td>${D.fmtDate(u.reportDate)}</td>
                  <td>${D.esc(u.reportingYears)}</td>
                  <td>${D.esc(u.uploadedBy)}</td>
                  <td>${u.employeesUpdated}</td>
                  <td><span class="badge badge-green">${u.newRecords} new</span> <span class="badge badge-blue">${u.revisedRecords} rev</span></td>
                  <td><span class="badge ${u.status === 'Successfully Updated' ? 'badge-green' : (u.status === 'Duplicate File' ? 'badge-amber' : 'badge-blue')}">${D.esc(u.status)}</span></td>
                  ${isAdmin ? `<td><div class="row" style="gap:5px">${u.previousSalesSnapshot ? `<button type="button" class="btn-sm" onclick="IKAN_ACCOUNTS.restoreVersion('${u.id}')">Rollback</button>` : ''}<button type="button" class="btn-sm btn-red" onclick="IKAN_ACCOUNTS.deleteUploadLog('${u.id}')">Del</button></div></td>` : ''}
                </tr>
              `).join('') || `<tr><td colspan="${isAdmin ? 9 : 8}" class="muted">No Excel reports uploaded yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderPreviewPanel(p) {
    return `
      <div class="card mb-16" style="border:2px solid var(--navy-800)">
        <div class="between mb-16">
          <div>
            <h2>Automatic Import Preview · ${D.esc(p.filename)}</h2>
            <small>Report Date: <strong>${D.fmtDate(p.reportDate)}</strong> · Years Detected: <strong>${D.esc(p.yearsDetected.join(', '))}</strong> · Matched ${p.employeesMatched}/${p.employeesDetected} sheets</small>
          </div>
          <button type="button" class="btn-sm btn-ghost" onclick="IKAN_ACCOUNTS.clearPreview()">Discard Preview</button>
        </div>

        <div class="grid-4 mb-16">
          <div class="kpi-card"><span class="kpi-label">New Records</span><span class="kpi-val" style="color:var(--green-700)">${p.counts.newCount}</span></div>
          <div class="kpi-card"><span class="kpi-label">Revised Records</span><span class="kpi-val" style="color:var(--blue-500)">${p.counts.revisedCount}</span></div>
          <div class="kpi-card"><span class="kpi-label">Unchanged</span><span class="kpi-val">${p.counts.unchangedCount}</span></div>
          <div class="kpi-card"><span class="kpi-label">Missing (Not Entered)</span><span class="kpi-val">${p.counts.missingCount}</span></div>
        </div>

        ${p.formulaIssues && p.formulaIssues.length ? `
          <div class="mb-16" style="background:#fff5f5;border:1.5px solid #fca5a5;color:#7f1d1d;padding:13px 15px;border-radius:11px;font-size:13px">
            <div class="between mb-8">
              <strong>⚠ Excel Formula &amp; Calculation Check — ${p.formulaIssues.length} Mismatch / Issue(s) Found in Your Excel File</strong>
              <span class="badge badge-red">Review Before Submitting</span>
            </div>
            <small style="display:block;color:#991b1b;margin-bottom:10px">We checked every formula, total row, quarterly sum, target, and achievement % inside your Excel workbook. The portal uses the exact monthly figures so your dashboard stays accurate, and highlights any Excel formula errors below so Accounts can fix them:</small>
            <div class="table-wrap" style="background:#fff">
              <table>
                <thead><tr><th>Employee / Sheet</th><th>Cell &amp; Formula</th><th>Issue Type</th><th>Calculation Details</th></tr></thead>
                <tbody>
                  ${p.formulaIssues.map(fi => `
                    <tr>
                      <td style="white-space:nowrap"><strong>${D.esc(fi.employee)}</strong>${fi.year ? ` (${D.esc(fi.year)})` : ''}<small style="display:block">${D.esc(fi.sheet)}</small></td>
                      <td style="white-space:nowrap"><code>${D.esc(fi.cell)}</code>${fi.formula ? `<small style="display:block;font-family:monospace;color:var(--muted)">${D.esc(fi.formula)}</small>` : ''}</td>
                      <td style="white-space:nowrap"><span class="badge ${fi.severity === 'error' ? 'badge-red' : 'badge-amber'}">${D.esc(fi.type)}</span></td>
                      <td>${D.esc(fi.detail)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        ` : `
          <div class="mb-16" style="background:var(--green-100);border:1px solid #86efac;color:var(--green-700);padding:10px 14px;border-radius:10px;font-size:13px;font-weight:600">
            ✅ Excel Formula &amp; Calculation Check Passed — Zero formula errors or calculation mismatches found across all sheets.
          </div>
        `}

        ${p.warnings.length ? `
          <div class="mb-16" style="background:var(--amber-100);border:1px solid #fcd34d;color:var(--amber-700);padding:12px 14px;border-radius:10px;font-size:13px">
            <strong style="display:block;margin-bottom:5px">Validation Warnings (${p.warnings.length}) — Existing figures preserved cleanly until you confirm:</strong>
            <ul style="margin:0;padding-left:18px">${p.warnings.map(w => `<li>${D.esc(w)}</li>`).join('')}</ul>
          </div>
        ` : ''}

        <!-- Extracted Employee Summary Table (with existing employee photos!) -->
        <div class="table-wrap mb-16">
          <table>
            <thead><tr><th>Employee</th><th>Worksheet</th><th>Year</th><th>Months Found</th><th>Actual Sales (AED)</th><th>Annual Target (AED)</th><th>Achievement</th></tr></thead>
            <tbody>
              ${p.employeeSummaries.map(es => `
                <tr>
                  <td><div class="row" style="gap:8px">${S.avatarHtml(es.employeeId, 'avatar-sm')}<strong>${D.esc(es.employeeName)}</strong>${es.archived ? '<span class="badge badge-slate">Archived</span>' : ''}</div></td>
                  <td><code>${D.esc(es.sheetName)}</code></td>
                  <td><strong>${D.esc(es.year)}</strong></td>
                  <td>${es.recordedMonths} / 12</td>
                  <td><strong>${D.fmtAed(es.actualTotal)}</strong></td>
                  <td>${D.fmtAed(es.annualTarget)}</td>
                  <td>${es.achievement !== null ? `<span class="badge ${es.achievement >= 100 ? 'badge-green' : 'badge-blue'}">${es.achievement.toFixed(2)}%</span>` : '—'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        ${p.changes.length ? `
          <details class="mb-16">
            <summary style="cursor:pointer;font-weight:650;font-size:13.5px;color:var(--navy-800)">Inspect ${p.changes.length} New / Revised Monthly Values (Previous vs. New)</summary>
            <div class="table-wrap mt-12">
              <table>
                <thead><tr><th>Employee</th><th>Period</th><th>Change</th><th>Previous (AED)</th><th>New Value (AED)</th></tr></thead>
                <tbody>
                  ${p.changes.slice(0, 60).map(ch => `
                    <tr>
                      <td><strong>${D.esc(ch.employee)}</strong></td>
                      <td>${D.esc(ch.month)} ${D.esc(ch.year)}</td>
                      <td><span class="badge ${ch.kind === 'New' ? 'badge-green' : 'badge-blue'}">${ch.kind}</span></td>
                      <td>${D.fmtNum(ch.prev)}</td>
                      <td><strong>${D.fmtNum(ch.next)}</strong></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </details>
        ` : ''}

        <div class="between">
          <small class="muted">Submitting automatically updates Sales Employee Portal, Management Dashboard, and Office TV Display.</small>
          <button type="button" class="btn-green btn-lg" onclick="IKAN_ACCOUNTS.confirmSubmit()">SUBMIT &amp; UPDATE ALL SALES RECORDS</button>
        </div>
      </div>
    `;
  }

  function setReportDate(val) {
    REPORT_DATE = val || D.todayIso();
    if (CURRENT_PREVIEW) { CURRENT_PREVIEW.reportDate = REPORT_DATE; global.IKAN_APP.render(); }
  }

  function handleFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        CURRENT_PREVIEW = global.IKAN_EXCEL.parseWorkbookBuffer(ev.target.result, file.name, REPORT_DATE);
        if (!CURRENT_PREVIEW.ok) {
          S.toast('No matching employee sheets found in this workbook.', true);
          CURRENT_PREVIEW = null;
        } else {
          S.toast(`Extracted ${CURRENT_PREVIEW.employeesMatched} employee sheets — review preview below.`);
        }
        global.IKAN_APP.render();
      } catch (err) {
        S.toast('Excel parse error: ' + err.message, true);
      }
    };
    reader.readAsArrayBuffer(file);
  }

  function confirmSubmit() {
    if (!CURRENT_PREVIEW) return;
    try {
      const rec = global.IKAN_EXCEL.commitParsedImport(CURRENT_PREVIEW, global.IKAN_APP.getUser());
      CURRENT_PREVIEW = null;
      S.toast(`All sales dashboards updated! (${rec.newRecords} new, ${rec.revisedRecords} revised)`);
      global.IKAN_APP.render();
    } catch (err) {
      S.toast('Submit failed: ' + err.message, true);
    }
  }

  function clearPreview() { CURRENT_PREVIEW = null; global.IKAN_APP.render(); }

  function restoreVersion(uploadId) {
    const u = global.IKAN_APP.getUser();
    if (!u || u.role !== 'admin') return;
    const st = D.getState();
    const rec = st.accountsUploads.find(x => x.id === uploadId);
    if (!rec || !rec.previousSalesSnapshot) return;
    st.salesData = JSON.parse(JSON.stringify(rec.previousSalesSnapshot));
    D.saveState(`Admin restored sales data to snapshot before ${rec.filename}`, 'admin');
    S.toast('Previous approved sales version restored.');
    global.IKAN_APP.render();
  }

  function deleteUploadLog(uploadId) {
    const u = global.IKAN_APP.getUser();
    if (!u || u.role !== 'admin' || !confirm('Remove this upload history entry?')) return;
    const st = D.getState();
    st.accountsUploads = st.accountsUploads.filter(x => x.id !== uploadId);
    D.saveState(`Deleted accounts upload history entry ${uploadId}`, 'admin');
    S.toast('Upload log removed.');
    global.IKAN_APP.render();
  }

  global.IKAN_ACCOUNTS = {
    renderAccountsPortal, setReportDate, handleFile, confirmSubmit, clearPreview, restoreVersion, deleteUploadLog
  };
})(window);
