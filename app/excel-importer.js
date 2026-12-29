/* IKAN Accounts Department Excel Importer (Sections 27–36)
 * Parses the EXACT existing Accounts Excel report format (Sales Report - Till Nov 25-12-2026.xlsx)
 * Zero template modification required!
 */
(function (global) {
  'use strict';

  const D = global.IKAN_DATA;

  const MONTH_MAP = {
    jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2,
    apr: 3, april: 3, may: 4, jun: 5, june: 5,
    jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8,
    oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11
  };

  function cleanKey(str) {
    return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function fnvHash(bytes) {
    let h = 2166136261;
    for (let i = 0; i < bytes.length; i++) {
      h ^= bytes[i];
      h = Math.imul(h, 16777619);
    }
    return 'fnv-' + (h >>> 0).toString(16).padStart(8, '0') + '-' + bytes.length;
  }

  function matchEmployeeFromSheetName(sheetName) {
    const clean = cleanKey(sheetName);
    const emps = D.getAllEmployees();
    for (const emp of emps) {
      const names = [emp.id, emp.name, ...(emp.aliases || [])].map(cleanKey).filter(Boolean);
      if (names.some(n => clean === n || clean.startsWith(n) || clean.includes(n))) {
        return emp;
      }
    }
    return null;
  }

  function cellNum(ws, r, c) {
    const addr = global.XLSX.utils.encode_cell({ r, c });
    const cell = ws[addr];
    if (!cell || cell.v === undefined || cell.v === null || cell.v === '') return null;
    if (typeof cell.v === 'number' && !isNaN(cell.v)) return cell.v;
    const cleaned = String(cell.v).replace(/[,\s]/g, '');
    if (!cleaned || cleaned === '-') return null;
    const n = Number(cleaned);
    return isNaN(n) ? null : n;
  }

  function cellStr(ws, r, c) {
    const addr = global.XLSX.utils.encode_cell({ r, c });
    const cell = ws[addr];
    return cell && cell.v !== undefined && cell.v !== null ? String(cell.v).trim() : '';
  }

  function cellFormula(ws, r, c) {
    const addr = global.XLSX.utils.encode_cell({ r, c });
    const cell = ws[addr];
    return cell && cell.f ? '=' + String(cell.f).trim() : '';
  }

  function cellError(ws, r, c) {
    const addr = global.XLSX.utils.encode_cell({ r, c });
    const cell = ws[addr];
    if (!cell) return '';
    if (cell.t === 'e') return cell.w || String(cell.v || '#ERROR!');
    const s = cell.v !== undefined && cell.v !== null ? String(cell.v).trim() : '';
    if (/^#(REF|DIV\/0|VALUE|NAME\?|N\/A|NUM|NULL)!?$/i.test(s)) return s;
    return '';
  }

  function cellAddr(r, c) {
    return global.XLSX.utils.encode_cell({ r, c });
  }

  function parseWorkbookBuffer(arrayBuffer, filename, reportDateIso) {
    if (!global.XLSX) throw new Error('Excel parser library (SheetJS) is not loaded.');
    const u8 = new Uint8Array(arrayBuffer);
    const checksum = fnvHash(u8);
    const wb = global.XLSX.read(u8, { type: 'array', cellFormula: true, cellDates: true });
    const st = D.getState();

    // Check duplicate file upload by checksum
    const duplicateOf = (st.accountsUploads || []).find(u => u.checksum === checksum && u.status === 'Successfully Updated');

    const parsedSheets = [];
    const unmatchedSheets = [];
    const globalWarnings = [];
    const formulaIssues = [];
    const yearsDetected = new Set();
    const monthsDetected = new Set();

    wb.SheetNames.forEach(sheetName => {
      const ws = wb.Sheets[sheetName];
      const emp = matchEmployeeFromSheetName(sheetName);
      if (!emp) {
        unmatchedSheets.push(sheetName);
        globalWarnings.push(`Unmatched worksheet "${sheetName}" — configure an alias in Settings if needed.`);
        return;
      }

      const ref = ws['!ref'] ? global.XLSX.utils.decode_range(ws['!ref']) : { s: { r: 0, c: 0 }, e: { r: 0, c: 0 } };
      // 0. Scan every cell in this worksheet for Excel formula errors (#REF!, #DIV/0!, #VALUE!, #NAME?, #N/A, #NUM!)
      for (let r = ref.s.r; r <= ref.e.r; r++) {
        for (let c = ref.s.c; c <= ref.e.c; c++) {
          const errTxt = cellError(ws, r, c);
          if (errTxt) {
            const addr = cellAddr(r, c);
            const f = cellFormula(ws, r, c);
            formulaIssues.push({
              severity: 'error',
              employee: emp.name,
              sheet: sheetName,
              year: '',
              cell: addr,
              formula: f,
              type: 'Excel Formula Error',
              detail: `Cell ${addr} returned ${errTxt}${f ? ' (' + f + ')' : ''}.`
            });
          }
        }
      }

      const byYear = {};
      const yearAudit = {};
      let curYear = null;
      let curQuarter = null;
      let qOffset = 0;

      for (let r = ref.s.r; r <= ref.e.r; r++) {
        const colA = cellStr(ws, r, 0);
        const colB = cellStr(ws, r, 1);

        // 1. Detect Year Title Row (e.g., "Jenny's Sales Report 2026" or "Essam's Sales Report 2025 (Joined on April 2025)")
        const yrMatch = colA.match(/\b(20\d{2})\b/);
        if (yrMatch && /report|sales/i.test(colA)) {
          curYear = yrMatch[1];
          curQuarter = null;
          qOffset = 0;
          yearsDetected.add(curYear);
          if (!byYear[curYear]) byYear[curYear] = D.createEmptySalesRec();
          if (!yearAudit[curYear]) yearAudit[curYear] = { totalRow: null, quarters: {} };
          continue;
        }

        // 2. Detect Quarter Header Row ("Quarter 1" .. "Quarter 4")
        const qMatch = colA.match(/Quarter\s*([1-4])/i);
        if (qMatch && curYear) {
          curQuarter = Number(qMatch[1]);
          qOffset = 0;
          continue;
        }

        // 3. Detect Total Row ("Total")
        if (/^total\b/i.test(colA) && curYear && byYear[curYear]) {
          // Workbook puts annual target in Col E (index 4), or Col D (index 3) if merged D:E (Essam 2025)
          const totTargetE = cellNum(ws, r, 4);
          const totTargetD = cellNum(ws, r, 3);
          const totTarget = totTargetE !== null ? totTargetE : totTargetD;
          const targetCol = totTargetE !== null ? 4 : 3;
          if (totTarget !== null && totTarget > 0) byYear[curYear].annualTarget = totTarget;
          yearAudit[curYear].totalRow = {
            r,
            actualC: cellNum(ws, r, 2), actualFormula: cellFormula(ws, r, 2),
            targetVal: totTarget, targetAddr: cellAddr(r, targetCol), targetFormula: cellFormula(ws, r, targetCol),
            remG: cellNum(ws, r, 6), remFormula: cellFormula(ws, r, 6),
            achH: cellNum(ws, r, 7), achFormula: cellFormula(ws, r, 7)
          };
          curQuarter = null;
          continue;
        }

        // 4. Parse up to 3 Month rows inside current Quarter
        if (curYear && curQuarter && qOffset < 3) {
          const rec = byYear[curYear];
          let mIdx = null;
          const bKey = colB.toLowerCase().replace(/[^a-z]/g, '');
          if (bKey && MONTH_MAP[bKey] !== undefined) {
            mIdx = MONTH_MAP[bKey];
          } else if (colB === '' || colB.match(/^\d/)) {
            // Blank month label in row 42 of Q4 -> infer 3rd month of quarter (Dec)
            mIdx = (curQuarter - 1) * 3 + qOffset;
          }

          if (mIdx !== null && mIdx >= 0 && mIdx <= 11) {
            // First row of the quarter holds the merged Quarterly Target (Col E), Actual (Col F), Remaining (Col G), Achievement (Col H)
            if (qOffset === 0) {
              const qTarget = cellNum(ws, r, 4);
              const rawE = cellStr(ws, r, 4);
              if (qTarget === null && rawE && rawE !== '-' && !cellError(ws, r, 4)) {
                formulaIssues.push({
                  severity: 'warn', employee: emp.name, sheet: sheetName, year: curYear,
                  cell: cellAddr(r, 4), formula: cellFormula(ws, r, 4),
                  type: 'Invalid Target Value',
                  detail: `Q${curQuarter} target cell ${cellAddr(r, 4)} has non-numeric text "${rawE}".`
                });
              }
              if (qTarget !== null && qTarget > 0) {
                rec.quarterlyTargets[curQuarter - 1] = qTarget;
                const mTarget = Number((qTarget / 3).toFixed(2));
                const qBase = (curQuarter - 1) * 3;
                rec.monthlyTargets[qBase] = mTarget;
                rec.monthlyTargets[qBase + 1] = mTarget;
                rec.monthlyTargets[qBase + 2] = mTarget;
              }
              yearAudit[curYear].quarters[curQuarter] = {
                r,
                qTarget,
                qActualF: cellNum(ws, r, 5), qActualFormula: cellFormula(ws, r, 5),
                qRemG: cellNum(ws, r, 6), qRemFormula: cellFormula(ws, r, 6),
                qAchH: cellNum(ws, r, 7), qAchFormula: cellFormula(ws, r, 7)
              };
            }

            const saleVal = cellNum(ws, r, 2);
            const rawC = cellStr(ws, r, 2);
            if (saleVal === null && rawC && rawC !== '-' && !cellError(ws, r, 2)) {
              formulaIssues.push({
                severity: 'warn', employee: emp.name, sheet: sheetName, year: curYear,
                cell: cellAddr(r, 2), formula: cellFormula(ws, r, 2),
                type: 'Invalid Sales Value',
                detail: `${D.MONTHS[mIdx]} ${curYear} cell ${cellAddr(r, 2)} contains non-numeric text "${rawC}" (ignored by Excel SUM).`
              });
            }
            if (saleVal !== null) {
              rec.monthlyActuals[mIdx] = Number(saleVal.toFixed(2));
              monthsDetected.add(`${D.MONTHS[mIdx]} ${curYear}`);
            }
            qOffset++;
          }
        }
      }

      // Cross-validate targets, totals, quarterly formulas & achievement % per year (Section 32)
      Object.keys(byYear).forEach(yr => {
        const rec = byYear[yr];
        const aud = yearAudit[yr] || { totalRow: null, quarters: {} };
        const qVals = rec.quarterlyTargets.filter(v => v !== null);
        const qSum = qVals.reduce((s, v) => s + v, 0);
        const monthlySum = rec.monthlyActuals.reduce((s, v) => s + (v !== null ? v : 0), 0);
        const hasAnyActual = rec.monthlyActuals.some(v => v !== null);

        // Check 1: Sum of Quarterly Targets vs Workbook Annual Target
        if (rec.annualTarget !== null && qVals.length > 0 && Math.abs(rec.annualTarget - qSum) > 5) {
          const tAddr = aud.totalRow ? aud.totalRow.targetAddr : 'Total Target';
          const tForm = aud.totalRow ? aud.totalRow.targetFormula : '';
          const msg = `${emp.name} (${yr}): Sum of quarterly targets (AED ${D.fmtNum(qSum)}) differs from workbook Annual Target (AED ${D.fmtNum(rec.annualTarget)}). Both preserved for confirmation.`;
          rec.warnings.push(msg);
          globalWarnings.push(msg);
          formulaIssues.push({
            severity: 'warn', employee: emp.name, sheet: sheetName, year: yr,
            cell: tAddr, formula: tForm,
            type: 'Annual Target Mismatch',
            detail: `Excel ${tAddr} shows AED ${D.fmtNum(rec.annualTarget)}, but Q1–Q4 targets add up to AED ${D.fmtNum(qSum)} (diff: AED ${D.fmtNum(Math.abs(rec.annualTarget - qSum))}).`
          });
        }
        if (rec.annualTarget === null && qSum > 0) rec.annualTarget = qSum;

        // Check 2: Workbook Total Row Actual Sales vs Exact Sum of Jan-Dec Months
        if (aud.totalRow && aud.totalRow.actualC !== null && hasAnyActual && Math.abs(aud.totalRow.actualC - monthlySum) > 1) {
          const cAddr = cellAddr(aud.totalRow.r, 2);
          formulaIssues.push({
            severity: 'error', employee: emp.name, sheet: sheetName, year: yr,
            cell: cAddr, formula: aud.totalRow.actualFormula,
            type: 'Annual Total Formula Mismatch',
            detail: `Excel Total ${cAddr} shows AED ${D.fmtNum(aud.totalRow.actualC)}, but all recorded months (${yr}) sum to AED ${D.fmtNum(monthlySum)} (missing/diff: AED ${D.fmtNum(Math.abs(monthlySum - aud.totalRow.actualC))}). Portal uses exact monthly sum.`
          });
        }

        // Check 3: Annual Total Remaining (Col G) & Achievement % (Col H)
        if (aud.totalRow && aud.totalRow.actualC !== null && aud.totalRow.targetVal) {
          const expRem = aud.totalRow.targetVal - aud.totalRow.actualC;
          if (aud.totalRow.remG !== null && Math.abs(aud.totalRow.remG - expRem) > 2) {
            const gAddr = cellAddr(aud.totalRow.r, 6);
            formulaIssues.push({
              severity: 'warn', employee: emp.name, sheet: sheetName, year: yr,
              cell: gAddr, formula: aud.totalRow.remFormula,
              type: 'Remaining Target Mismatch',
              detail: `Excel ${gAddr} shows AED ${D.fmtNum(aud.totalRow.remG)}, expected Target − Actual = AED ${D.fmtNum(expRem)}.`
            });
          }
          if (aud.totalRow.achH !== null) {
            const expRatio = aud.totalRow.actualC / aud.totalRow.targetVal;
            const excelPct = aud.totalRow.achH <= 5 ? aud.totalRow.achH * 100 : aud.totalRow.achH;
            const expPct = expRatio * 100;
            if (Math.abs(excelPct - expPct) > 0.6) {
              const hAddr = cellAddr(aud.totalRow.r, 7);
              formulaIssues.push({
                severity: 'warn', employee: emp.name, sheet: sheetName, year: yr,
                cell: hAddr, formula: aud.totalRow.achFormula,
                type: 'Achievement % Mismatch',
                detail: `Excel ${hAddr} shows ${excelPct.toFixed(1)}%, expected ${expPct.toFixed(1)}%.`
              });
            }
          }
        }

        // Check 4: Each Quarter's Actual (Col F), Remaining (Col G) & Achievement % (Col H)
        [1, 2, 3, 4].forEach(q => {
          const qa = aud.quarters[q];
          if (!qa) return;
          const qBase = (q - 1) * 3;
          const qMonths = [rec.monthlyActuals[qBase], rec.monthlyActuals[qBase + 1], rec.monthlyActuals[qBase + 2]];
          const qHas = qMonths.some(v => v !== null);
          const qActualSum = qMonths.reduce((s, v) => s + (v !== null ? v : 0), 0);
          if (qa.qActualF !== null && qHas && Math.abs(qa.qActualF - qActualSum) > 1) {
            const fAddr = cellAddr(qa.r, 5);
            formulaIssues.push({
              severity: 'error', employee: emp.name, sheet: sheetName, year: yr,
              cell: fAddr, formula: qa.qActualFormula,
              type: `Q${q} Actual Sum Mismatch`,
              detail: `Excel ${fAddr} shows AED ${D.fmtNum(qa.qActualF)}, but Q${q} months add up to AED ${D.fmtNum(qActualSum)} (diff: AED ${D.fmtNum(Math.abs(qa.qActualF - qActualSum))}).`
            });
          }
          if (qa.qTarget && qa.qActualF !== null && qa.qRemG !== null) {
            const expQRem = qa.qTarget - qa.qActualF;
            if (Math.abs(qa.qRemG - expQRem) > 2) {
              const gAddr = cellAddr(qa.r, 6);
              formulaIssues.push({
                severity: 'warn', employee: emp.name, sheet: sheetName, year: yr,
                cell: gAddr, formula: qa.qRemFormula,
                type: `Q${q} Remaining Mismatch`,
                detail: `Excel ${gAddr} shows AED ${D.fmtNum(qa.qRemG)}, expected Q${q} Target − Actual = AED ${D.fmtNum(expQRem)}.`
              });
            }
          }
          if (qa.qTarget && qa.qActualF !== null && qa.qAchH !== null) {
            const excelPct = qa.qAchH <= 5 ? qa.qAchH * 100 : qa.qAchH;
            const expPct = (qa.qActualF / qa.qTarget) * 100;
            if (Math.abs(excelPct - expPct) > 0.6) {
              const hAddr = cellAddr(qa.r, 7);
              formulaIssues.push({
                severity: 'warn', employee: emp.name, sheet: sheetName, year: yr,
                cell: hAddr, formula: qa.qAchFormula,
                type: `Q${q} Achievement % Mismatch`,
                detail: `Excel ${hAddr} shows ${excelPct.toFixed(1)}%, expected ${expPct.toFixed(1)}%.`
              });
            }
          }
        });
      });

      parsedSheets.push({ sheetName, employee: emp, byYear });
    });

    // Build diff summary (New / Revised / Unchanged / Missing) against current stored STATE.salesData
    let newCount = 0, revisedCount = 0, unchangedCount = 0, missingCount = 0;
    const changes = [];
    const employeeSummaries = [];

    parsedSheets.forEach(({ sheetName, employee, byYear }) => {
      Object.keys(byYear).sort().forEach(yr => {
        const inc = byYear[yr];
        const prev = (st.salesData[yr] && st.salesData[yr][employee.id]) || D.createEmptySalesRec();
        let empActual = 0, empMonths = 0;

        for (let m = 0; m < 12; m++) {
          const oldVal = prev.monthlyActuals[m];
          const newVal = inc.monthlyActuals[m];
          if (newVal === null) {
            missingCount++;
            continue;
          }
          empActual += newVal;
          empMonths++;
          if (oldVal === null || oldVal === undefined) {
            newCount++;
            changes.push({ employee: employee.name, year: yr, month: D.MONTHS[m], kind: 'New', prev: null, next: newVal });
          } else if (Math.abs(Number(oldVal) - Number(newVal)) > 0.009) {
            revisedCount++;
            changes.push({ employee: employee.name, year: yr, month: D.MONTHS[m], kind: 'Revised', prev: Number(oldVal), next: newVal });
          } else {
            unchangedCount++;
          }
        }

        const target = inc.annualTarget;
        const ach = (target && empMonths > 0) ? (empActual / target) * 100 : null;
        employeeSummaries.push({
          employeeId: employee.id,
          employeeName: employee.name,
          archived: Boolean(employee.archived),
          sheetName,
          year: yr,
          recordedMonths: empMonths,
          actualTotal: empMonths > 0 ? empActual : null,
          annualTarget: target,
          achievement: ach,
          warnings: inc.warnings
        });
      });
    });

    // Check if older reportDate is being uploaded over a newer approved upload
    const latestPrevDate = st.latestSalesUpdateDate || '';
    const effectiveReportDate = reportDateIso || D.todayIso();
    const isOlderSnapshot = Boolean(latestPrevDate && effectiveReportDate < latestPrevDate);
    if (isOlderSnapshot) {
      globalWarnings.push(`Selected report date (${D.fmtDate(effectiveReportDate)}) is older than the latest approved upload (${D.fmtDate(latestPrevDate)}). Confirm before overwriting.`);
    }
    if (duplicateOf) {
      globalWarnings.push(`Duplicate file detected: identical workbook was already submitted on ${D.fmtDate(duplicateOf.uploadDate)} by ${duplicateOf.uploadedBy}.`);
    }

    return {
      ok: parsedSheets.length > 0,
      filename,
      checksum,
      reportDate: effectiveReportDate,
      yearsDetected: [...yearsDetected].sort(),
      monthsDetected: [...monthsDetected],
      employeesDetected: parsedSheets.length + unmatchedSheets.length,
      employeesMatched: parsedSheets.length,
      unmatchedSheets,
      duplicateOf: duplicateOf || null,
      isOlderSnapshot,
      counts: { newCount, revisedCount, unchangedCount, missingCount },
      warnings: globalWarnings,
      formulaIssues,
      employeeSummaries,
      changes,
      parsedSheets
    };
  }

  function commitParsedImport(preview, uploadedByUser) {
    if (!preview || !preview.ok) throw new Error('Invalid Excel preview.');
    const st = D.getState();

    // Save pre-commit snapshot for Admin rollback/restore (Section 35)
    const previousSalesSnapshot = JSON.parse(JSON.stringify(st.salesData));

    preview.parsedSheets.forEach(({ employee, byYear }) => {
      Object.keys(byYear).forEach(yr => {
        if (!st.salesData[yr]) st.salesData[yr] = D.createEmptySalesYear(st.employees);
        const inc = byYear[yr];
        const targetRec = st.salesData[yr][employee.id] || D.createEmptySalesRec();
        // Snapshot update: never add cumulative amounts together; preserve blank months as null unless newly populated
        if (inc.annualTarget !== null) targetRec.annualTarget = inc.annualTarget;
        for (let q = 0; q < 4; q++) {
          if (inc.quarterlyTargets[q] !== null) targetRec.quarterlyTargets[q] = inc.quarterlyTargets[q];
        }
        for (let m = 0; m < 12; m++) {
          if (inc.monthlyTargets[m] !== null) targetRec.monthlyTargets[m] = inc.monthlyTargets[m];
          if (inc.monthlyActuals[m] !== null) targetRec.monthlyActuals[m] = inc.monthlyActuals[m];
        }
        targetRec.warnings = inc.warnings || [];
        st.salesData[yr][employee.id] = targetRec;
      });
    });

    if (!st.latestSalesUpdateDate || preview.reportDate >= st.latestSalesUpdateDate) {
      st.latestSalesUpdateDate = preview.reportDate;
    }

    const status = preview.duplicateOf
      ? 'Duplicate File'
      : (preview.counts.revisedCount > 0 ? 'Revised Report' : 'Successfully Updated');

    const uploadRec = {
      id: D.uid('upl'),
      uploadDate: D.todayIso(),
      uploadTime: D.nowTimeHm() + ' UAE',
      filename: preview.filename,
      checksum: preview.checksum,
      reportDate: preview.reportDate,
      reportingYears: preview.yearsDetected.join(', '),
      uploadedBy: uploadedByUser.role === 'admin' ? 'Accounts' : uploadedByUser.name,
      employeesUpdated: preview.employeesMatched,
      newRecords: preview.counts.newCount,
      revisedRecords: preview.counts.revisedCount,
      unchangedRecords: preview.counts.unchangedCount,
      warningsCount: preview.warnings.length,
      warnings: preview.warnings,
      status,
      previousSalesSnapshot
    };

    st.accountsUploads.unshift(uploadRec);
    D.addNotification('management', '', `Accounts sales report uploaded (${preview.filename} · ${preview.counts.newCount} new, ${preview.counts.revisedCount} revised)`);
    D.saveState(`Accounts Excel submitted: ${preview.filename} (${status})`, uploadedByUser.role === 'admin' ? 'admin' : uploadedByUser.name);
    return uploadRec;
  }

  global.IKAN_EXCEL = {
    parseWorkbookBuffer,
    commitParsedImport
  };
})(window);
