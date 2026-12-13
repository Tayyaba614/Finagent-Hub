let latestAnalysisData = null;
let selectedAgentFilter = "all";
let selectedTransaction = null;
let auditTrailEntries = [];

document.addEventListener("DOMContentLoaded", () => {
  const fileInput = document.getElementById("fileInput");
  const runBtn = document.getElementById("runAnalysisBtn");
  const askForm = document.getElementById("askForm");
  const openTeamBtn = document.getElementById("openTeamBtn");
  const closeTeamBtn = document.getElementById("closeTeamBtn");
  const teamModal = document.getElementById("teamModal");
  const showAllAgentsBtn = document.getElementById("showAllAgentsBtn");
  const downloadReportBtn = document.getElementById("downloadReportBtn");
  const copyReportBtn = document.getElementById("copyReportBtn");
  const exportPdfBtn = document.getElementById("exportPdfBtn");
  const txSearchInput = document.getElementById("txSearchInput");
  const txTypeFilter = document.getElementById("txTypeFilter");
  const reconStatusFilter = document.getElementById("reconStatusFilter");

  // Step 2: What-If Cash Forecast controls
  const simExpenseSlider = document.getElementById("simExpenseSlider");
  const simExtraIncomeInput = document.getElementById("simExtraIncomeInput");
  const resetForecastBtn = document.getElementById("resetForecastBtn");

  // 7-View Switcher
  document.querySelectorAll("#viewNav .view-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetView = btn.getAttribute("data-view");
      document.querySelectorAll("#viewNav .view-btn").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      document.querySelectorAll(".view-panel").forEach((panel) => {
        panel.classList.toggle("active", panel.id === `view-${targetView}`);
      });
    });
  });

  if (fileInput) fileInput.addEventListener("change", handleFileSelection);
  if (runBtn) runBtn.addEventListener("click", handleRunAnalysis);
  if (askForm) askForm.addEventListener("submit", handleAskQuestion);

  if (openTeamBtn && teamModal) {
    openTeamBtn.addEventListener("click", () => {
      teamModal.classList.remove("hidden");
      teamModal.setAttribute("aria-hidden", "false");
    });
  }
  if (closeTeamBtn && teamModal) {
    closeTeamBtn.addEventListener("click", closeTeamModal);
  }
  if (teamModal) {
    teamModal.addEventListener("click", (e) => {
      if (e.target === teamModal) closeTeamModal();
    });
  }

  document.querySelectorAll(".agent-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      const agentKey = tab.getAttribute("data-agent") || "all";
      selectedAgentFilter = agentKey;
      updateAgentTabStates();
      renderAgentLogs(latestAnalysisData?.agent_logs || []);
    });
  });

  if (showAllAgentsBtn) {
    showAllAgentsBtn.addEventListener("click", () => {
      selectedAgentFilter = "all";
      updateAgentTabStates();
      renderAgentLogs(latestAnalysisData?.agent_logs || []);
    });
  }

  if (txSearchInput) {
    txSearchInput.addEventListener("input", () => {
      renderTransactions(latestAnalysisData?.transactions || []);
    });
  }
  if (txTypeFilter) {
    txTypeFilter.addEventListener("change", () => {
      renderTransactions(latestAnalysisData?.transactions || []);
    });
  }
  if (reconStatusFilter) {
    reconStatusFilter.addEventListener("change", () => {
      renderTransactions(latestAnalysisData?.transactions || []);
    });
  }

  if (simExpenseSlider) {
    simExpenseSlider.addEventListener("input", updateWhatIfForecast);
  }
  if (simExtraIncomeInput) {
    simExtraIncomeInput.addEventListener("input", updateWhatIfForecast);
  }
  if (resetForecastBtn) {
    resetForecastBtn.addEventListener("click", () => {
      if (simExpenseSlider) simExpenseSlider.value = "0";
      if (simExtraIncomeInput) simExtraIncomeInput.value = "0";
      updateWhatIfForecast();
    });
  }

  if (downloadReportBtn) {
    downloadReportBtn.addEventListener("click", handleDownloadReport);
  }
  if (copyReportBtn) {
    copyReportBtn.addEventListener("click", handleCopyReport);
  }
  if (exportPdfBtn) {
    exportPdfBtn.addEventListener("click", handleExportPdf);
  }

  document.querySelectorAll(".qa-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const askInput = document.getElementById("askInput");
      const question = chip.getAttribute("data-q") || "";
      if (askInput && question) {
        askInput.value = question;
        askInput.focus();
      }
    });
  });

  updateWhatIfForecast();
  loadLatestAnalysis();
});

function closeTeamModal() {
  const teamModal = document.getElementById("teamModal");
  if (!teamModal) return;
  teamModal.classList.add("hidden");
  teamModal.setAttribute("aria-hidden", "true");
}

function getApiBase() {
  if (typeof APP_CONFIG !== "undefined" && APP_CONFIG.API_BASE_URL) {
    return APP_CONFIG.API_BASE_URL.replace(/\/$/, "");
  }
  return "";
}

function showStatus(message, isError = false) {
  const banner = document.getElementById("statusBanner");
  if (!banner) return;
  banner.textContent = message;
  banner.classList.toggle("error", Boolean(isError));
  banner.classList.remove("hidden");
}

function handleFileSelection(event) {
  const files = Array.from(event.target.files || []);
  const label = document.getElementById("selectedFilesLabel");
  if (!label) return;
  if (!files.length) {
    label.textContent = "No files selected";
  } else if (files.length === 1) {
    label.textContent = `1 file(s): ${files[0].name}`;
  } else {
    label.textContent = `${files.length} file(s) selected`;
  }
}

async function handleRunAnalysis() {
  const fileInput = document.getElementById("fileInput");
  const runBtn = document.getElementById("runAnalysisBtn");
  const files = Array.from(fileInput?.files || []);

  if (!files.length) {
    showStatus("Please choose at least one financial document first.", true);
    return;
  }

  const formData = new FormData();
  files.forEach((file) => formData.append("files", file));

  try {
    if (runBtn) {
      runBtn.disabled = true;
      runBtn.textContent = "Running Agents...";
    }
    showStatus("Multi-agent supervisor workflow is analyzing your documents...");

    const res = await fetch(`${getApiBase()}/api/analyze`, {
      method: "POST",
      body: formData
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || data.error || "Analysis failed.");
    }

    renderDashboardState(data);
    showStatus("Multi-agent analysis completed across all views.");
  } catch (err) {
    showStatus(`Error: ${err.message}`, true);
  } finally {
    if (runBtn) {
      runBtn.disabled = false;
      runBtn.textContent = "Run Multi-Agent Analysis";
    }
  }
}

async function loadLatestAnalysis() {
  try {
    const res = await fetch(`${getApiBase()}/api/latest`);
    if (!res.ok) return;
    const data = await res.json();
    if (data && (data.metrics || data.agent_logs || data.report || data.flags || data.transactions)) {
      renderDashboardState(data);
    }
  } catch (_) {
    // Initial state before first analysis run
  }
}

function renderDashboardState(data) {
  latestAnalysisData = data || {};
  const metrics = data.metrics || {};

  const docsCount = Number(metrics.documents_analyzed ?? data.documents_analyzed ?? 0);
  const income = Number(metrics.total_income ?? 0);
  const expense = Number(metrics.total_expense ?? 0);
  const net = Number(metrics.net_cash_flow ?? (income - expense));
  const flags = Array.isArray(data.flags) ? data.flags : [];
  const transactions = Array.isArray(data.transactions) ? data.transactions : [];

  setText("kpiDocsCount", docsCount.toLocaleString());
  setText("kpiIncome", `Rs. ${income.toLocaleString()}`);
  setText("kpiExpense", `Rs. ${expense.toLocaleString()}`);
  setText("kpiNetCashFlow", `Rs. ${net.toLocaleString()}`);
  setText("kpiFlaggedCount", flags.length.toLocaleString());

  renderRiskGaugeAndBars(metrics, income, expense, net, flags);
  updateAgentTabStates(data.agent_logs || []);
  renderAgentLogs(data.agent_logs || []);
  renderFlags(flags);
  renderAuditTrail();
  renderTransactions(transactions);
  renderVendors(transactions);

  const reportText =
    data.report || data.audit_report || "No audit report generated yet.";
  setText("auditReportContent", reportText);

  if (window.FinAgentCharts && typeof window.FinAgentCharts.renderFinancialChart === "function") {
    window.FinAgentCharts.renderFinancialChart({
      total_income: income,
      total_expense: expense,
      net_cash_flow: net
    });
  }

  updateWhatIfForecast();
}

function updateWhatIfForecast() {
  const metrics = latestAnalysisData?.metrics || {};
  const baseIncome = Number(metrics.total_income ?? 0);
  const baseExpense = Number(metrics.total_expense ?? 0);

  const pct = Number(document.getElementById("simExpenseSlider")?.value || 0);
  const extraIncome = Number(document.getElementById("simExtraIncomeInput")?.value || 0);

  setText("simExpensePctLabel", `${pct > 0 ? `+${pct}` : pct}%`);

  const simIncome = Math.max(0, baseIncome + extraIncome);
  const simExpense = Math.max(0, baseExpense * (1 + pct / 100));
  const simNet = simIncome - simExpense;

  const runwayText =
    simExpense > 0 && simNet > 0
      ? `${(simNet / simExpense).toFixed(1)}x burn`
      : simExpense > 0
        ? `${Math.max(0, simIncome / simExpense).toFixed(1)} mos cover`
        : "N/A";

  setText("simOutExpense", `Rs. ${Math.round(simExpense).toLocaleString()}`);
  setText("simOutNet", `Rs. ${Math.round(simNet).toLocaleString()}`);
  setText("simOutRunway", runwayText);
}

function renderRiskGaugeAndBars(metrics, income, expense, net, flags) {
  const pendingCount = flags.filter((f) => (f.status || "Pending Review") === "Pending Review").length;
  const computedScore = Math.min(96, Math.max(35, 96 - pendingCount * 6 - Math.max(0, flags.length - pendingCount) * 2));
  const score = Number(metrics.health_score ?? metrics.audit_health_score ?? computedScore);
  const riskLabel =
    metrics.risk_level ||
    (score >= 75 ? "Low Risk" : score >= 55 ? "Moderate Risk" : "Elevated Risk");

  const runwayLabel =
    expense > 0 && net > 0
      ? `${(net / expense).toFixed(1)}x burn buffer`
      : expense > 0
        ? "Tight burn"
        : "N/A";
  setText("runwayValueText", runwayLabel);

  const ring = document.getElementById("gaugeRing");
  if (ring) {
    const color = score >= 75 ? "#10b981" : score >= 55 ? "#f59e0b" : "#f43f5e";
    const deg = Math.round((Math.max(0, Math.min(100, score)) / 100) * 360);
    ring.style.background = `conic-gradient(${color} ${deg}deg, rgba(148, 163, 184, 0.14) ${deg}deg 360deg)`;
  }

  const badge = document.getElementById("riskLevelBadge");
  if (badge) {
    badge.textContent = riskLabel;
    if (score >= 75) {
      badge.style.background = "rgba(16, 185, 129, 0.15)";
      badge.style.color = "#6ee7b7";
      badge.style.borderColor = "rgba(16, 185, 129, 0.32)";
    } else if (score >= 55) {
      badge.style.background = "rgba(245, 158, 11, 0.15)";
      badge.style.color = "#fcd34d";
      badge.style.borderColor = "rgba(245, 158, 11, 0.32)";
    } else {
      badge.style.background = "rgba(244, 63, 94, 0.15)";
      badge.style.color = "#fda4af";
      badge.style.borderColor = "rgba(244, 63, 94, 0.32)";
    }
  }

  setText("healthScoreVal", String(score));

  const maxFlow = Math.max(income, expense, 1);
  const ratioPct = income > 0 ? Math.min(100, Math.round((expense / income) * 100)) : 0;
  const netPct = Math.min(100, Math.max(0, Math.round((Math.abs(net) / maxFlow) * 100)));

  setText("barIncomeLabel", `Rs. ${income.toLocaleString()}`);
  setText("barExpenseLabel", `Rs. ${expense.toLocaleString()}`);
  setText("barNetLabel", `Rs. ${net.toLocaleString()}`);
  setText("barRatioLabel", `${ratioPct}%`);

  const incFill = document.getElementById("barIncomeFill");
  const expFill = document.getElementById("barExpenseFill");
  const netFill = document.getElementById("barNetFill");
  const ratioFill = document.getElementById("barRatioFill");

  if (incFill) incFill.style.width = `${Math.round((income / maxFlow) * 100)}%`;
  if (expFill) expFill.style.width = `${Math.round((expense / maxFlow) * 100)}%`;
  if (netFill) netFill.style.width = `${netPct}%`;
  if (ratioFill) ratioFill.style.width = `${ratioPct}%`;
}

function normalizeAgentKey(name = "") {
  const lower = String(name).toLowerCase();
  if (lower.includes("supervisor")) return "supervisor";
  if (lower.includes("extract")) return "extraction";
  if (lower.includes("valid")) return "validation";
  if (lower.includes("analy")) return "analysis";
  if (lower.includes("anomal")) return "anomaly";
  if (lower.includes("report")) return "reporting";
  return lower.trim();
}

function updateAgentTabStates(logs = latestAnalysisData?.agent_logs || []) {
  const completedSet = new Set(
    (Array.isArray(logs) ? logs : []).map((item) =>
      normalizeAgentKey(item.agent || item.name || item.step || "")
    )
  );

  document.querySelectorAll(".agent-tab").forEach((tab) => {
    const key = tab.getAttribute("data-agent");
    tab.classList.toggle("completed-tab", completedSet.has(key));
    tab.classList.toggle("active-tab", selectedAgentFilter === key);
  });
}

function renderAgentLogs(logs) {
  const container = document.getElementById("agentLogsContainer");
  if (!container) return;

  const list = Array.isArray(logs) ? logs : [];
  const filtered =
    selectedAgentFilter === "all"
      ? list
      : list.filter(
          (item) =>
            normalizeAgentKey(item.agent || item.name || item.step || "") ===
            selectedAgentFilter
        );

  if (!filtered.length) {
    container.innerHTML = `<div style="color:#94a3b8;font-size:13px;">No agent logs available for this selection yet.</div>`;
    return;
  }

  container.innerHTML = filtered
    .map((entry) => {
      const agentName = escapeHtml(entry.agent || entry.name || "Agent");
      const message = escapeHtml(entry.message || entry.detail || entry.summary || "");
      const status = escapeHtml(entry.status || "Completed");
      return `
        <div style="background:#091120;border:1px solid rgba(148,163,184,0.16);border-left:3px solid #3b82f6;border-radius:12px;padding:12px 14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;">
            <strong style="color:#93c5fd;">${agentName}</strong>
            <span style="font-size:11px;font-weight:700;color:#6ee7b7;background:rgba(16,185,129,0.15);border:1px solid rgba(16,185,129,0.28);padding:2px 9px;border-radius:999px;">${status}</span>
          </div>
          <div style="font-size:13px;color:#cbd5e1;">${message}</div>
        </div>
      `;
    })
    .join("");
}

function getFlagBadgeStyle(status) {
  if (status === "Approved") {
    return "background:rgba(16,185,129,0.15);color:#6ee7b7;border:1px solid rgba(16,185,129,0.32);";
  }
  if (status === "Dismissed") {
    return "background:rgba(148,163,184,0.16);color:#cbd5e1;border:1px solid rgba(148,163,184,0.28);";
  }
  return "background:rgba(245,158,11,0.15);color:#fcd34d;border:1px solid rgba(245,158,11,0.32);";
}

function getFlagBorderColor(status) {
  if (status === "Approved") return "#10b981";
  if (status === "Dismissed") return "#64748b";
  return "#f59e0b";
}

function renderFlags(flags) {
  const container = document.getElementById("flagsContainer");
  if (!container) return;

  if (!flags.length) {
    container.innerHTML = `<div style="color:#94a3b8;font-size:13px;">No anomalies or validation flags found.</div>`;
    return;
  }

  container.innerHTML = flags
    .map((flag, idx) => {
      const id = escapeHtml(flag.id ?? idx);
      const title = escapeHtml(flag.title || flag.type || "Flagged Item");
      const reason = escapeHtml(flag.reason || flag.message || flag.description || "");
      const evidence = escapeHtml(flag.evidence || "");
      const status = flag.status || "Pending Review";

      return `
        <div class="flag-item" style="background:#091120;border:1px solid rgba(148,163,184,0.16);border-left:4px solid ${getFlagBorderColor(status)};border-radius:12px;padding:13px 15px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:5px;">
            <strong style="color:#f1f5f9;">${title}</strong>
            <span class="flag-status-badge" data-flag-id="${id}" style="font-size:11.5px;font-weight:700;padding:2px 10px;border-radius:999px;${getFlagBadgeStyle(status)}">${escapeHtml(status)}</span>
          </div>
          <p style="font-size:13px;color:#94a3b8;margin-bottom:4px;">${reason}</p>
          ${evidence ? `<div style="font-size:12px;color:#64748b;margin-bottom:8px;">Evidence: ${evidence}</div>` : ""}
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
            <input type="text" data-flag-note-id="${id}" class="input-dark flag-note-input" placeholder="Reviewer note (optional)..." style="flex:1;min-width:150px;padding:6px 9px;" />
            <select data-flag-id="${id}" class="flag-status-select select-dark" style="padding:6px 9px;font-size:12.5px;">
              <option value="Pending Review" ${status === "Pending Review" ? "selected" : ""}>Pending Review</option>
              <option value="Approved" ${status === "Approved" ? "selected" : ""}>Approved</option>
              <option value="Dismissed" ${status === "Dismissed" ? "selected" : ""}>Dismissed</option>
            </select>
            <button type="button" onclick="saveFlagStatus('${id}')" class="btn btn-primary btn-sm">Save Status</button>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderAuditTrail() {
  const container = document.getElementById("auditTrailContainer");
  if (!container) return;
  if (!auditTrailEntries.length) {
    container.innerHTML = `<div class="trail-item">No status decisions logged yet in this session.</div>`;
    return;
  }
  container.innerHTML = auditTrailEntries
    .map(
      (entry) =>
        `<div class="trail-item"><strong style="color:#f1f5f9;">Flag #${escapeHtml(entry.flagId)}</strong> → <span style="color:#93c5fd;font-weight:700;">${escapeHtml(entry.status)}</span>${entry.note ? ` — <em>${escapeHtml(entry.note)}</em>` : ""}</div>`
    )
    .join("");
}

async function saveFlagStatus(flagId) {
  const escapedId = CSS.escape(String(flagId));
  const select = document.querySelector(`.flag-status-select[data-flag-id="${escapedId}"]`);
  const noteInput = document.querySelector(`.flag-note-input[data-flag-note-id="${escapedId}"]`);
  if (!select) return;
  const newStatus = select.value;
  const noteText = (noteInput?.value || "").trim();

  try {
    const res = await fetch(`${getApiBase()}/api/flags/${encodeURIComponent(flagId)}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus, note: noteText })
    });
    if (res.ok) {
      const payload = await res.json().catch(() => ({}));
      const savedStatus = payload.status || newStatus;
      select.value = savedStatus;
      if (noteInput) noteInput.value = "";

      const badge = document.querySelector(`.flag-status-badge[data-flag-id="${escapedId}"]`);
      if (badge) {
        badge.textContent = savedStatus;
        badge.setAttribute(
          "style",
          `font-size:11.5px;font-weight:700;padding:2px 10px;border-radius:999px;${getFlagBadgeStyle(savedStatus)}`
        );
      }

      const card = select.closest(".flag-item");
      if (card) {
        card.style.borderLeftColor = getFlagBorderColor(savedStatus);
      }

      if (Array.isArray(latestAnalysisData?.flags)) {
        latestAnalysisData.flags = latestAnalysisData.flags.map((item, idx) =>
          String(item.id ?? idx) === String(flagId) ? { ...item, status: savedStatus } : item
        );
      }

      auditTrailEntries.unshift({ flagId, status: savedStatus, note: noteText });
      renderAuditTrail();

      const metrics = latestAnalysisData?.metrics || {};
      const income = Number(metrics.total_income ?? 0);
      const expense = Number(metrics.total_expense ?? 0);
      const net = Number(metrics.net_cash_flow ?? (income - expense));
      renderRiskGaugeAndBars(metrics, income, expense, net, latestAnalysisData?.flags || []);
      showStatus(`Flag status updated to "${savedStatus}".`);
    } else {
      showStatus("Could not update flag status on server.", true);
    }
  } catch (_) {
    showStatus("Network error while saving flag status.", true);
  }
}

function getReconLabel(tx) {
  if (tx.recon_status || tx.reconciliation_status) {
    return String(tx.recon_status || tx.reconciliation_status);
  }
  const source = String(tx.source || tx.file_name || tx.file || tx.document || "");
  return source ? "Matched" : "Unmatched";
}

function renderTransactions(transactions) {
  const tbody = document.getElementById("transactionsTableBody");
  if (!tbody) return;

  const list = Array.isArray(transactions) ? transactions : [];

  // Step 1: Update Reconciliation Summary Cards
  const summary = latestAnalysisData?.reconciliation_summary || null;
  const matchedTotal = summary
    ? Number(summary.matched_count || 0)
    : list.filter((t) => getReconLabel(t).toLowerCase() === "matched").length;
  const unmatchedItems = list.filter((t) => getReconLabel(t).toLowerCase() !== "matched");
  const unmatchedTotal = summary ? Number(summary.unmatched_count || 0) : unmatchedItems.length;
  const rate = summary
    ? Number(summary.reconciliation_rate || 0)
    : list.length
      ? Math.round((matchedTotal / list.length) * 100)
      : 0;
  const unmatchedExposure = summary
    ? Number(summary.unmatched_amount || 0)
    : unmatchedItems.reduce((acc, t) => acc + Math.abs(Number(t.amount || 0)), 0);

  setText("reconMatchedCount", matchedTotal.toLocaleString());
  setText("reconUnmatchedCount", unmatchedTotal.toLocaleString());
  setText("reconRateVal", `${rate}%`);
  setText("reconUnmatchedAmt", `Rs. ${unmatchedExposure.toLocaleString()}`);

  const q = (document.getElementById("txSearchInput")?.value || "").toLowerCase().trim();
  const typeFilter = document.getElementById("txTypeFilter")?.value || "ALL";
  const reconFilter = document.getElementById("reconStatusFilter")?.value || "ALL";

  const filtered = list.filter((tx) => {
    const txType = String(tx.type || tx.entry_type || "");
    const desc = String(tx.description || tx.narration || tx.merchant || "");
    const source = String(tx.source || tx.file_name || tx.file || tx.document || "");
    const note = String(tx.recon_note || "");
    const date = String(tx.date || tx.tx_date || "");
    const recon = getReconLabel(tx);
    const matchesType = typeFilter === "ALL" || txType.toLowerCase() === typeFilter.toLowerCase();
    const matchesRecon = reconFilter === "ALL" || recon.toLowerCase() === reconFilter.toLowerCase();
    const matchesQuery =
      !q ||
      desc.toLowerCase().includes(q) ||
      source.toLowerCase().includes(q) ||
      note.toLowerCase().includes(q) ||
      txType.toLowerCase().includes(q) ||
      date.toLowerCase().includes(q) ||
      recon.toLowerCase().includes(q);
    return matchesType && matchesRecon && matchesQuery;
  });

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="6" style="color:#94a3b8;">No matching transactions found.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((tx, idx) => {
      const date = escapeHtml(tx.date || tx.tx_date || "—");
      const desc = escapeHtml(tx.description || tx.narration || tx.merchant || "Entry");
      const source = escapeHtml(tx.source || tx.file_name || tx.file || tx.document || "Uploaded File");
      const txType = escapeHtml(tx.type || tx.entry_type || "Entry");
      const rawAmt = Number(tx.amount ?? 0);
      const amtText = `Rs. ${Math.abs(rawAmt).toLocaleString()}`;
      const amtColor = txType.toLowerCase().includes("credit") || txType.toLowerCase().includes("income") || rawAmt > 0 ? "#6ee7b7" : "#fda4af";
      const recon = escapeHtml(getReconLabel(tx));
      const reconColor = recon.toLowerCase() === "matched" ? "#6ee7b7" : "#fcd34d";

      return `
        <tr onclick="inspectTransactionRow(${idx})" style="cursor:pointer;">
          <td>${date}</td>
          <td>${desc}</td>
          <td style="color:#94a3b8;">${source}</td>
          <td>${txType}</td>
          <td style="font-weight:700;color:${amtColor};">${amtText}</td>
          <td style="font-weight:700;color:${reconColor};">${recon}</td>
        </tr>
      `;
    })
    .join("");

  window.__filteredTransactions = filtered;
  if (!selectedTransaction || !filtered.includes(selectedTransaction)) {
    inspectTransactionRow(0);
  }
}

function renderVendors(transactions) {
  const tbody = document.getElementById("vendorsTableBody");
  if (!tbody) return;
  const list = Array.isArray(transactions) ? transactions : [];
  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="4" style="color:#94a3b8;">Run analysis to view vendor spend summary.</td></tr>`;
    return;
  }

  const map = new Map();
  list.forEach((tx) => {
    const rawName = String(tx.vendor || tx.merchant || tx.description || tx.narration || "General Entry").trim();
    const key = rawName.split("—")[0].split("-")[0].trim() || "General Entry";
    const amt = Math.abs(Number(tx.amount ?? 0));
    const current = map.get(key) || { name: key, count: 0, total: 0 };
    current.count += 1;
    current.total += amt;
    map.set(key, current);
  });

  const rows = Array.from(map.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, 10);

  tbody.innerHTML = rows
    .map((v) => {
      const pattern = v.count > 1 ? "Recurring / Repeat" : "Single Entry";
      const patternColor = v.count > 1 ? "#fcd34d" : "#93c5fd";
      return `
        <tr>
          <td>${escapeHtml(v.name)}</td>
          <td>${v.count}</td>
          <td style="font-weight:700;">Rs. ${v.total.toLocaleString()}</td>
          <td style="font-weight:700;color:${patternColor};">${pattern}</td>
        </tr>
      `;
    })
    .join("");
}

window.inspectTransactionRow = function (idx) {
  const list = Array.isArray(window.__filteredTransactions) ? window.__filteredTransactions : [];
  const tx = list[idx];
  if (!tx) return;
  selectedTransaction = tx;

  const date = tx.date || tx.tx_date || "—";
  const desc = tx.description || tx.narration || tx.merchant || "Entry";
  const txType = tx.type || tx.entry_type || "Entry";
  const amtText = `${txType} · Rs. ${Math.abs(Number(tx.amount ?? 0)).toLocaleString()}`;
  const reconNote = tx.recon_note || (getReconLabel(tx) === "Matched" ? "Verified entry" : "Unmatched entry");

  setText("inspDate", String(date));
  setText("inspDesc", String(desc));
  setText("inspAmount", amtText);
  setText("inspReconNote", String(reconNote));
};

async function handleAskQuestion(event) {
  event.preventDefault();
  const input = document.getElementById("askInput");
  const answerBox = document.getElementById("askAnswerBox");
  const submitBtn = document.getElementById("askSubmitBtn");
  const question = input?.value.trim();

  if (!question || !answerBox) return;

  try {
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Thinking...";
    }
    answerBox.textContent = "Analyzing latest financial data...";

    const res = await fetch(`${getApiBase()}/api/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || data.error || "Failed to get answer.");
    }

    answerBox.textContent =
      data.answer || data.response || "No answer returned for this question.";
  } catch (err) {
    answerBox.textContent = `Error: ${err.message}`;
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = "Ask AI";
    }
  }
}

function handleDownloadReport() {
  const reportEl = document.getElementById("auditReportContent");
  const content = (reportEl?.textContent || "").trim();
  if (!content || content === "No audit report generated yet.") {
    showStatus("Please run analysis first so an audit report is available to download.", true);
    return;
  }

  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const timestamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `FinAgent_Hub_Audit_Report_${timestamp}.md`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  showStatus("Audit report downloaded successfully.");
}

async function handleCopyReport() {
  const reportEl = document.getElementById("auditReportContent");
  const content = (reportEl?.textContent || "").trim();
  if (!content || content === "No audit report generated yet.") {
    showStatus("No audit report available to copy.", true);
    return;
  }

  try {
    await navigator.clipboard.writeText(content);
    showStatus("Audit report copied to clipboard.");
  } catch (_) {
    showStatus("Clipboard copy was blocked by browser permissions.", true);
  }
}

function handleExportPdf() {
  const reportEl = document.getElementById("auditReportContent");
  const reportText = (reportEl?.textContent || "").trim();
  if (!reportText || reportText === "No audit report generated yet.") {
    showStatus("Please run analysis first so an audit report is available for PDF export.", true);
    return;
  }

  const metrics = latestAnalysisData?.metrics || {};
  const income = Number(metrics.total_income ?? 0).toLocaleString();
  const expense = Number(metrics.total_expense ?? 0).toLocaleString();
  const net = Number(metrics.net_cash_flow ?? (Number(metrics.total_income ?? 0) - Number(metrics.total_expense ?? 0))).toLocaleString();
  const docsCount = Number(metrics.documents_analyzed ?? latestAnalysisData?.documents_analyzed ?? 0);
  const flagsCount = Array.isArray(latestAnalysisData?.flags) ? latestAnalysisData.flags.length : 0;
  const reconSummary = latestAnalysisData?.reconciliation_summary;
  const reconLine = reconSummary
    ? `Matched: ${reconSummary.matched_count} · Unmatched: ${reconSummary.unmatched_count} (${reconSummary.reconciliation_rate}%)`
    : "Standard ledger audit";

  const generatedOn = new Date().toLocaleString();
  const printWin = window.open("", "_blank", "width=920,height=720");
  if (!printWin) {
    showStatus("Pop-up blocked by browser. Allow pop-ups to export PDF.", true);
    return;
  }

  printWin.document.write(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>FinAgent Hub — Executive Audit Report</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 28px; line-height: 1.5; }
    .header { border-bottom: 2px solid #1e3a8a; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; }
    .title { font-size: 22px; font-weight: 700; color: #0f172a; }
    .sub { font-size: 12px; color: #475569; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
    .box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; background: #f8fafc; }
    .label { font-size: 11px; color: #64748b; text-transform: uppercase; }
    .val { font-size: 15px; font-weight: 700; color: #0f172a; margin-top: 2px; }
    pre { white-space: pre-wrap; font-family: Consolas, monospace; font-size: 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 14px; }
    .footer { margin-top: 20px; padding-top: 10px; border-top: 1px solid #cbd5e1; font-size: 11.5px; color: #475569; }
    @media print { body { margin: 14px; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="title">FinAgent Hub — Executive Audit Report</div>
      <div class="sub">Reconciliation: ${escapeHtml(reconLine)} · Flagged Items: ${flagsCount}</div>
    </div>
    <div class="sub">Generated: ${escapeHtml(generatedOn)}</div>
  </div>

  <div class="grid">
    <div class="box"><div class="label">Documents</div><div class="val">${docsCount}</div></div>
    <div class="box"><div class="label">Total Income</div><div class="val">Rs. ${income}</div></div>
    <div class="box"><div class="label">Total Expense</div><div class="val">Rs. ${expense}</div></div>
    <div class="box"><div class="label">Net Cash Flow</div><div class="val">Rs. ${net}</div></div>
  </div>

  <pre>${escapeHtml(reportText)}</pre>

  <div class="footer">
    <strong>Project Team:</strong> Tania Ramzan (BSM-23-12, Team Leader) · Tayyaba Iftikhar (BSM-23-23) · Mantasha (BSM-23-25)
  </div>
</body>
</html>`);
  printWin.document.close();
  printWin.focus();
  setTimeout(() => {
    printWin.print();
  }, 250);
  showStatus("PDF print view opened. Select 'Save as PDF' to export.");
}

function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}