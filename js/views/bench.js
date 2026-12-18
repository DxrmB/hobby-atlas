import {
  escapeHtml, formatShortDate, formatEur, COST_LABELS, SETUP_SHORT, SESSION_SHORT,
  LEARNING_CURVE_LABELS, DOMAIN_META, PROJECT_STATUS_LABELS, domainColor,
} from "../utils.js";
import { renderHobbyIconTile, renderDomainIcon } from "../icons.js";
import {
  getTopRecommendations, computeActivityStats, computeMonthlyRecap,
  computeStackBalance, getHobbyMomentum,
} from "../engine.js";

function renderHeatmapHtml(sessions) {
  const minsByDate = new Map();
  for (const s of sessions) minsByDate.set(s.date, (minsByDate.get(s.date) || 0) + (Number(s.minutes) || 0));

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(today);
  start.setDate(today.getDate() - 83);

  const cols = [];
  for (let w = 0; w < 12; w++) {
    const cells = [];
    for (let d = 0; d < 7; d++) {
      const dt = new Date(start);
      dt.setDate(start.getDate() + w * 7 + d);
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
      const mins = minsByDate.get(iso) || 0;
      const level = mins <= 0 ? 0 : mins <= 10 ? 1 : mins <= 25 ? 2 : mins <= 50 ? 3 : 4;
      cells.push(`<div class="heat-cell" data-level="${level}" title="${iso}: ${mins} min"></div>`);
    }
    cols.push(`<div class="heat-col">${cells.join("")}</div>`);
  }
  return `<div class="heatmap" aria-label="12-week session activity heatmap">${cols.join("")}</div>`;
}

function renderDomainCoverageHtml(allHobbies, state) {
  const byId = new Map(allHobbies.map((h) => [h.id, h]));
  const minsByDomain = new Map();
  for (const s of state.sessions) {
    const h = byId.get(s.hobbyId);
    if (h) minsByDomain.set(h.domain, (minsByDomain.get(h.domain) || 0) + (Number(s.minutes) || 0));
  }

  return Object.entries(DOMAIN_META).map(([dom, meta]) => {
    const items = allHobbies.filter((h) => h.domain === dom && !state.dismissed.includes(h.id));
    const triedCount = items.filter((h) => state.tried.includes(h.id)).length;
    const starCount = items.filter((h) => state.shortlisted.includes(h.id)).length;
    const mins = minsByDomain.get(dom) || 0;
    const pct = items.length ? Math.round((triedCount / items.length) * 100) : 0;

    return `
      <button type="button" class="domain-cov-row" data-bench-domain="${escapeHtml(dom)}" style="--c:${meta.color}">
        <span class="domain-cov-name"><span class="domain-chip-icon" aria-hidden="true">${renderDomainIcon(dom)}</span>${escapeHtml(meta.short)}</span>
        <span class="domain-cov-track"><span class="domain-cov-fill" style="width:${pct}%;background:${meta.color}"></span></span>
        <span class="hairline-meta tabular">${pct}%${starCount ? ` · ★${starCount}` : ""}${mins ? ` · ${mins}m` : ""}</span>
      </button>`;
  }).join("");
}

function renderInProgressHtml(allHobbies, state) {
  const byId = new Map(allHobbies.map((h) => [h.id, h]));
  const entries = [];
  for (const [id, doneArr] of Object.entries(state.stepsDone || {})) {
    const h = byId.get(id);
    if (!h || state.dismissed.includes(id)) continue;
    const steps = h.firstTenMinutes || [];
    const done = new Set((doneArr || []).filter((i) => i >= 0 && i < steps.length));
    if (done.size === 0 || done.size >= steps.length) continue;
    const nextIdx = steps.findIndex((_, i) => !done.has(i));
    entries.push({ hobby: h, doneCount: done.size, total: steps.length, nextIdx, nextText: steps[nextIdx] || "" });
  }
  if (!entries.length) return "";
  return `
    <section class="bench-section">
      <div class="hairline-group-head">
        <h2>In Progress (${entries.length})</h2>
        <span class="bench-note">Pick up where you left off</span>
      </div>
      <div class="hairline-list">
        ${entries.map((e) => `
          <div class="hairline-row bench-row">
            <div class="hairline-main" data-open-hobby="${escapeHtml(e.hobby.id)}" tabindex="0" role="button">
              <div class="hairline-title-line">
                ${renderHobbyIconTile(e.hobby, "icon-tile-xs")}
                <span class="hairline-title">${escapeHtml(e.hobby.name)}</span>
                <span class="badge tabular">${e.doneCount}/${e.total}</span>
              </div>
              <span class="hairline-sub"><strong>Next:</strong> ${escapeHtml(e.nextText)}</span>
            </div>
            <div class="hairline-right">
              <button type="button" class="btn btn-sm btn-primary" data-complete-step="${escapeHtml(e.hobby.id)}" data-step-idx="${e.nextIdx}">✓ Step ${e.nextIdx + 1}</button>
              <button type="button" class="btn btn-sm btn-ghost" data-open-hobby="${escapeHtml(e.hobby.id)}">Open</button>
            </div>
          </div>`).join("")}
      </div>
    </section>`;
}

function renderMonthlyMosaicHtml(recap) {
  const cells = (recap.mosaicCells || []).map((c) => {
    const color = c.domain && c.minutes > 0 ? domainColor(c.domain) : "";
    const title = c.minutes > 0 ? `${c.date}: ${c.minutes}m (${c.domain})` : `${c.date}: Quiet day`;
    const style = color ? `style="background:${color};border-color:transparent"` : "";
    return `<div class="mosaic-cell ${c.minutes > 0 ? "is-active" : ""}" ${style} title="${escapeHtml(title)}"></div>`;
  }).join("");
  const topDomLabel = recap.topDomain ? (DOMAIN_META[recap.topDomain]?.short || recap.topDomain) : "—";
  const topDomainsLegend = (recap.byDomain || []).slice(0, 4).map((d) => `
    <span class="mosaic-legend-item">
      <span class="domain-dot" style="background:${domainColor(d.domain)}"></span>
      <span>${escapeHtml(DOMAIN_META[d.domain]?.short || d.domain)} <span class="tabular">${d.minutes}m</span></span>
    </span>`).join("");

  return `
    <div class="mosaic-card">
      <div class="mosaic-grid" aria-label="30-day visual activity mosaic">${cells}</div>
      <div class="mosaic-stats">
        <span><strong class="tabular">${recap.activeDays}</strong> active ${recap.activeDays === 1 ? "day" : "days"}</span>
        <span><strong class="tabular">${recap.sessions}</strong> ${recap.sessions === 1 ? "session" : "sessions"}</span>
        <span><strong class="tabular">${recap.minutes}m</strong> in ${escapeHtml(recap.monthLabel)}</span>
        <span>Top: <strong>${escapeHtml(topDomLabel)}</strong></span>
      </div>
      ${topDomainsLegend ? `<div class="mosaic-legend">${topDomainsLegend}</div>` : ""}
    </div>`;
}

function renderActiveStackHtml(activeHobbies, pausedHobbies, state) {
  const balance = computeStackBalance(activeHobbies);
  const softCap = 5;
  const overCap = activeHobbies.length > softCap;

  const balanceHtml = `
    <div class="stack-balance-bar">
      <span class="stack-balance-pill ${balance.calmScreenFree > 0 ? "is-met" : ""}">Calm &amp; screen-free: <strong class="tabular">${balance.calmScreenFree}</strong></span>
      <span class="stack-balance-pill ${balance.activeOutdoor > 0 ? "is-met" : ""}">Active / outdoor: <strong class="tabular">${balance.activeOutdoor}</strong></span>
      <span class="stack-balance-pill ${balance.deepCreative > 0 ? "is-met" : ""}">Deep / creative: <strong class="tabular">${balance.deepCreative}</strong></span>
    </div>`;

  const stackListHtml = activeHobbies.length
    ? `<div class="hairline-list">${activeHobbies.map((h) => {
        const momentum = getHobbyMomentum(h);
        const doneFirst = new Set(state.stepsDone?.[h.id] || []);
        const doneNext = new Set(state.nextStepsDone?.[h.id] || []);
        const firstSteps = h.firstTenMinutes || [];
        let promptLabel = "First step";
        let promptText = firstSteps[0] || "";
        let btnHtml = "";
        const nextFirstIdx = firstSteps.findIndex((_, i) => !doneFirst.has(i));
        if (nextFirstIdx >= 0) {
          promptText = firstSteps[nextFirstIdx];
          btnHtml = `<button type="button" class="btn btn-sm" data-complete-step="${escapeHtml(h.id)}" data-step-idx="${nextFirstIdx}">✓ Step ${nextFirstIdx + 1}</button>`;
        } else {
          const nextFollowIdx = momentum.nextSteps.findIndex((_, i) => !doneNext.has(i));
          if (nextFollowIdx >= 0) {
            promptLabel = "Next small step";
            promptText = momentum.nextSteps[nextFollowIdx];
            btnHtml = `<button type="button" class="btn btn-sm" data-complete-next-step="${escapeHtml(h.id)}" data-next-step-idx="${nextFollowIdx}">✓ Done</button>`;
          } else {
            promptLabel = "Week 4+";
            promptText = momentum.typicalWeek;
          }
        }
        return `
          <div class="hairline-row bench-row">
            <div class="hairline-main" data-open-hobby="${escapeHtml(h.id)}" tabindex="0" role="button">
              <div class="hairline-title-line">
                ${renderHobbyIconTile(h, "icon-tile-xs")}
                <span class="hairline-title">${escapeHtml(h.name)}</span>
                <span class="badge badge-active">Active</span>
                <span class="hairline-meta">${escapeHtml(momentum.typicalWeek)}</span>
              </div>
              ${promptText ? `<span class="hairline-sub"><strong>${escapeHtml(promptLabel)}:</strong> ${escapeHtml(promptText)}</span>` : ""}
            </div>
            <div class="hairline-right">
              ${btnHtml}
              <button type="button" class="btn btn-sm btn-primary" data-open-log="${escapeHtml(h.id)}">+ Log</button>
              <button type="button" class="btn btn-sm btn-ghost" data-stack-pause="${escapeHtml(h.id)}" title="Move to Paused">Pause</button>
            </div>
          </div>`;
      }).join("")}</div>`
    : `<p class="bench-empty">Pick 2–4 hobbies to keep in your active rotation. Open any hobby and click <strong>○ Set Active</strong>.</p>`;

  const pausedHtml = pausedHobbies.length
    ? `<div class="paused-strip">
        <span class="spec-k" style="margin-right:4px">Paused (${pausedHobbies.length}):</span>
        ${pausedHobbies.map((h) => `
          <span class="paused-chip">
            <button type="button" class="paused-chip-name" data-open-hobby="${escapeHtml(h.id)}">${escapeHtml(h.name)}</button>
            <button type="button" class="paused-chip-resume" data-stack-resume="${escapeHtml(h.id)}" title="Resume in Active Stack" aria-label="Resume ${escapeHtml(h.name)}">↺</button>
          </span>`).join("")}
      </div>`
    : "";

  return `
    <section class="bench-section">
      <div class="hairline-group-head">
        <h2>Active Stack (<span class="tabular">${activeHobbies.length}/${softCap}</span>)</h2>
        <span class="bench-note">${overCap ? "Consider pausing one to stay focused" : "Your current rotation + next small steps"}</span>
      </div>
      ${balanceHtml}
      ${stackListHtml}
      ${pausedHtml}
    </section>`;
}

function renderProjectsSectionHtml(allHobbies, state) {
  const byId = new Map(allHobbies.map((h) => [h.id, h]));
  const openProjects = (state.projects || []).filter((p) => p.status !== "done");
  const doneCount = (state.projects || []).filter((p) => p.status === "done").length;

  return `
    <section class="bench-section">
      <div class="hairline-group-head">
        <h2>Projects &amp; Milestones (${openProjects.length})</h2>
        <div class="pill-group">
          ${doneCount ? `<span class="bench-note tabular">${doneCount} completed</span>` : ""}
          <button type="button" class="btn btn-sm" data-open-add-project="">+ Add Project</button>
        </div>
      </div>
      ${openProjects.length
        ? `<div class="hairline-list">${openProjects.map((p) => {
            const h = byId.get(p.hobbyId);
            return `
              <div class="hairline-row bench-row">
                <div class="hairline-main">
                  <div class="hairline-title-line">
                    <button type="button" class="mini-status-chip is-proj-${escapeHtml(p.status)}" data-project-cycle="${escapeHtml(p.id)}" title="Click to advance status">${escapeHtml(PROJECT_STATUS_LABELS[p.status] || p.status)}</button>
                    <span class="hairline-title">${escapeHtml(p.title)}</span>
                    ${h ? `<span class="hairline-meta">${escapeHtml(h.name)}</span>` : ""}
                  </div>
                  ${p.milestone ? `<span class="hairline-sub"><strong>Milestone:</strong> ${escapeHtml(p.milestone)}</span>` : ""}
                </div>
                <div class="hairline-actions">
                  ${h ? `<button type="button" class="btn btn-sm btn-ghost" data-open-hobby="${escapeHtml(h.id)}">Open</button>` : ""}
                  <button type="button" class="icon-btn dismiss" data-project-delete="${escapeHtml(p.id)}" title="Delete project" aria-label="Delete project">✕</button>
                </div>
              </div>`;
          }).join("")}</div>`
        : `<p class="bench-empty">Track small tangible goals (like "Learn 3 chords" or "Finish one linocut print") inside any hobby or with <strong>+ Add Project</strong>.</p>`}
    </section>`;
}

function renderGearTrackerHtml(allHobbies, state) {
  const byId = new Map(allHobbies.map((h) => [h.id, h]));
  const items = state.gearInventory || [];
  const owned = items.filter((g) => g.status === "owned");
  const wishlist = items.filter((g) => g.status === "wishlist");
  const totalSpent = owned.reduce((sum, g) => sum + (Number(g.price) || 0), 0);
  const wishlistCost = wishlist.reduce((sum, g) => sum + (Number(g.price) || 0), 0);
  const budget = state.hobbyBudget;
  const budgetPct = budget && budget > 0 ? Math.min(100, Math.round((totalSpent / budget) * 100)) : 0;

  return `
    <section class="bench-section">
      <div class="hairline-group-head">
        <h2>Gear Inventory &amp; Budget</h2>
        <div class="pill-group">
          <button type="button" class="btn btn-sm btn-ghost" data-edit-budget="1">${budget !== null ? `Budget: ${formatEur(budget)}` : "Set Budget"}</button>
          <button type="button" class="btn btn-sm" data-open-add-gear="">+ Add Gear</button>
        </div>
      </div>
      <div class="gear-summary-strip">
        <span><strong class="tabular">${owned.length}</strong> owned</span>
        <span><strong class="tabular">${wishlist.length}</strong> wishlisted${wishlistCost ? ` (${formatEur(wishlistCost)})` : ""}</span>
        <span>Spent: <strong class="tabular">${formatEur(totalSpent)}</strong>${budget !== null ? ` / ${formatEur(budget)}` : ""}</span>
      </div>
      ${budget !== null ? `<div class="progress-track" style="margin-bottom:10px"><div class="progress-fill ${totalSpent > budget ? "is-over" : ""}" style="width:${budgetPct}%"></div></div>` : ""}
      ${items.length
        ? `<div class="hairline-list">${items.slice(0, 12).map((g) => {
            const h = g.hobbyId ? byId.get(g.hobbyId) : null;
            return `
              <div class="hairline-row bench-row">
                <div class="hairline-main">
                  <div class="hairline-title-line">
                    <button type="button" class="mini-status-chip ${g.status === "owned" ? "is-owned" : "is-wish"}" data-gear-toggle="${escapeHtml(g.id)}">${g.status === "owned" ? "✓ Owned" : "Wishlist"}</button>
                    <span class="hairline-title">${escapeHtml(g.name)}</span>
                    ${h ? `<span class="hairline-meta">${escapeHtml(h.name)}</span>` : ""}
                  </div>
                  ${g.note ? `<span class="hairline-sub">${escapeHtml(g.note)}</span>` : ""}
                </div>
                <div class="hairline-right">
                  ${g.price !== null ? `<span class="hairline-meta tabular">${formatEur(g.price)}</span>` : ""}
                  <button type="button" class="icon-btn dismiss" data-gear-delete="${escapeHtml(g.id)}" title="Remove gear item" aria-label="Remove gear item">✕</button>
                </div>
              </div>`;
          }).join("")}</div>`
        : `<p class="bench-empty">Log gear you already own or want to buy to unlock <em>Ready with my gear</em> filtering in Explore.</p>`}
    </section>`;
}

export function renderBenchView(container, allHobbies, state, sessionFilter = "all", interestsData = null) {
  const byId = new Map(allHobbies.map((h) => [h.id, h]));
  const active = (state.active || []).map((id) => byId.get(id)).filter(Boolean);
  const paused = (state.paused || []).map((id) => byId.get(id)).filter(Boolean);
  const shortlisted = state.shortlisted.map((id) => byId.get(id)).filter(Boolean);
  const tried = state.tried.map((id) => byId.get(id)).filter(Boolean);
  const totalMinutes = state.sessions.reduce((sum, s) => sum + (Number(s.minutes) || 0), 0);
  const stats = computeActivityStats(state.sessions);
  const recap = computeMonthlyRecap(state.sessions, allHobbies);
  const cozy = state.cozyMode === true;
  const recs = getTopRecommendations(allHobbies, state, 6, interestsData);

  const renderRows = (items, emptyMsg, { showLog = true } = {}) => {
    if (!items.length) return `<p class="bench-empty">${escapeHtml(emptyMsg)}</p>`;
    return `<div class="hairline-list">${items.map((h) => {
      const rating = state.ratings[h.id] || 0;
      const isAct = (state.active || []).includes(h.id);
      const sessCount = state.sessions.filter((s) => s.hobbyId === h.id).length;
      const meta = [COST_LABELS[h.cost] || h.cost];
      if (h.setup === "prep" || h.setup === "heavy") meta.push(SETUP_SHORT[h.setup] || h.setup);
      else if (h.session && h.session !== "flexible") meta.push(SESSION_SHORT[h.session] || h.session);
      else if (h.learningCurve) meta.push(`${LEARNING_CURVE_LABELS[h.learningCurve] || h.learningCurve} start`);
      if (sessCount) meta.push(`${sessCount} sess`);
      return `
        <div class="hairline-row bench-row" data-open-hobby="${escapeHtml(h.id)}" tabindex="0" role="button" aria-label="${escapeHtml(h.name)}">
          <div class="hairline-main">
            <div class="hairline-title-line">
              ${renderHobbyIconTile(h, "icon-tile-xs")}
              <span class="hairline-title">${escapeHtml(h.name)}</span>
              ${isAct ? `<span class="badge badge-active">Active</span>` : ""}
              ${rating ? `<span class="bench-stars tabular">★ ${rating}</span>` : ""}
            </div>
            <span class="hairline-sub">${escapeHtml(h.tagline)}</span>
          </div>
          <div class="hairline-right">
            <span class="hairline-meta tabular">${escapeHtml(meta.join(" · "))}</span>
            ${showLog ? `<button type="button" class="btn btn-sm btn-primary" data-open-log="${escapeHtml(h.id)}">+ Log</button>` : ""}
          </div>
        </div>`;
    }).join("")}</div>`;
  };

  const sessionHobbyIds = [...new Set(state.sessions.map((s) => s.hobbyId))];
  const visibleSessions = sessionFilter === "all"
    ? state.sessions
    : state.sessions.filter((s) => s.hobbyId === sessionFilter);

  const sessionsFilterHtml = sessionHobbyIds.length > 1
    ? `<select id="bench-session-filter" class="select-inline select-compact" aria-label="Filter logged sessions by hobby">
        <option value="all" ${sessionFilter === "all" ? "selected" : ""}>All hobbies (${state.sessions.length})</option>
        ${sessionHobbyIds.map((id) => {
          const h = byId.get(id);
          const count = state.sessions.filter((s) => s.hobbyId === id).length;
          return `<option value="${escapeHtml(id)}" ${sessionFilter === id ? "selected" : ""}>${escapeHtml(h ? h.name : id)} (${count})</option>`;
        }).join("")}
      </select>`
    : "";

  const sessionsHtml = visibleSessions.length
    ? `<div class="hairline-list">${visibleSessions.slice(0, 30).map((s) => {
        const h = byId.get(s.hobbyId);
        const qtyStr = s.quantity && s.unit ? ` · ${escapeHtml(s.quantity)} ${escapeHtml(s.unit)}` : "";
        return `<div class="hairline-row bench-row">
          <div class="hairline-main">
            <div class="hairline-title-line">
              <span class="hairline-title">${escapeHtml(h ? h.name : s.hobbyId)}</span>
              <span class="hairline-meta tabular">${formatShortDate(s.date)} · ${s.minutes}m${qtyStr}</span>
              ${s.rating ? `<span class="bench-stars tabular">★ ${s.rating}</span>` : ""}
            </div>
            ${s.note ? `<span class="hairline-sub">${escapeHtml(s.note)}</span>` : ""}
          </div>
          <div class="hairline-actions">
            <button type="button" class="icon-btn" data-edit-session="${escapeHtml(s.id)}" title="Edit session" aria-label="Edit session">✎</button>
            <button type="button" class="icon-btn dismiss" data-delete-session="${escapeHtml(s.id)}" title="Delete session" aria-label="Delete session">✕</button>
          </div>
        </div>`;
      }).join("")}</div>`
    : `<p class="bench-empty">No sessions logged yet. Open any hobby and use <strong>+ Log Session</strong> or the session timer.</p>`;

  const recsHtml = recs.length
    ? `<div class="hairline-list">${recs.map(({ hobby: h, reason }) => `
        <div class="hairline-row bench-row" data-open-hobby="${escapeHtml(h.id)}" tabindex="0" role="button" aria-label="${escapeHtml(h.name)}">
          <div class="hairline-main">
            <div class="hairline-title-line">
              ${renderHobbyIconTile(h, "icon-tile-xs")}
              <span class="hairline-title">${escapeHtml(h.name)}</span>
              <span class="micro-badge">${escapeHtml(reason)}</span>
            </div>
            <span class="hairline-sub">${escapeHtml(h.tagline)}</span>
          </div>
          <div class="hairline-right">
            <span class="hairline-meta tabular">${escapeHtml(COST_LABELS[h.cost] || h.cost)}${h.setup && h.setup !== "quick" ? ` · ${escapeHtml(SETUP_SHORT[h.setup] || h.setup)}` : (h.learningCurve ? ` · ${escapeHtml(LEARNING_CURVE_LABELS[h.learningCurve] || h.learningCurve)} start` : "")}</span>
          </div>
        </div>`).join("")}</div>`
    : `<p class="bench-empty">Shortlist or rate at least one hobby to see related suggestions.</p>`;

  const headerMeta = cozy
    ? `${recap.activeDays} active ${recap.activeDays === 1 ? "day" : "days"} in ${escapeHtml(recap.monthLabel)} · quiet weeks welcome`
    : `${stats.currentStreak}d streak · ${stats.last7Minutes}m last 7d`;

  container.innerHTML = `
    <div class="bench-wrap">
      <header class="view-bar">
        <div class="view-bar-title">
          <h1>My Bench</h1>
          <span class="view-bar-meta tabular">${headerMeta}</span>
        </div>
        <div class="view-bar-actions">
          <button type="button" class="btn btn-sm btn-primary" data-open-picker="1">Pick for Me</button>
          <button type="button" class="btn btn-sm ${cozy ? "btn-primary" : ""}" data-toggle-cozy="1" aria-pressed="${cozy}">${cozy ? "Streak-Free: On" : "Streak-Free Mode"}</button>
          <button type="button" class="btn btn-sm" data-export-shortlist="1">Copy Shortlist</button>
        </div>
      </header>

      <div class="stat-strip">
        <div class="stat-strip-item"><span class="stat-strip-v" style="color:var(--accent)">${active.length}</span><span class="stat-strip-k">Active</span></div>
        <div class="stat-strip-item"><span class="stat-strip-v" style="color:var(--star)">${shortlisted.length}</span><span class="stat-strip-k">Shortlisted</span></div>
        <div class="stat-strip-item"><span class="stat-strip-v" style="color:var(--ok)">${tried.length}</span><span class="stat-strip-k">Tried</span></div>
        <div class="stat-strip-item"><span class="stat-strip-v">${state.sessions.length}</span><span class="stat-strip-k">Sessions</span></div>
        <div class="stat-strip-item"><span class="stat-strip-v">${totalMinutes}m</span><span class="stat-strip-k">Total time</span></div>
      </div>

      ${renderActiveStackHtml(active, paused, state)}

      ${renderInProgressHtml(allHobbies, state)}

      <div class="bench-overview-grid">
        <section class="bench-section">
          <div class="hairline-group-head">
            <h2>Domain Coverage</h2>
            <span class="bench-note">Click to filter Explore</span>
          </div>
          <div class="domain-cov-list">${renderDomainCoverageHtml(allHobbies, state)}</div>
        </section>
        <section class="bench-section">
          <div class="hairline-group-head">
            <h2>${cozy ? "30-Day Hobby Mosaic" : "12-Week Activity"}</h2>
            <span class="bench-note">${cozy ? `${recap.hobbiesCount} ${recap.hobbiesCount === 1 ? "hobby" : "hobbies"} this month` : `Best streak: ${stats.longestStreak}d`}</span>
          </div>
          ${cozy ? renderMonthlyMosaicHtml(recap) : `${renderHeatmapHtml(state.sessions)}<div style="margin-top:12px">${renderMonthlyMosaicHtml(recap)}</div>`}
        </section>
      </div>

      ${renderProjectsSectionHtml(allHobbies, state)}

      ${renderGearTrackerHtml(allHobbies, state)}

      <section class="bench-section">
        <div class="hairline-group-head"><h2>Shortlisted (${shortlisted.length})</h2></div>
        ${renderRows(shortlisted, "Nothing shortlisted yet. Star hobbies in Explore or swipe right in Triage.")}
      </section>

      <section class="bench-section">
        <div class="hairline-group-head">
          <h2>Related Suggestions</h2>
          <span class="bench-note">Based on your active stack, shortlist, ratings, sessions, and interests</span>
        </div>
        ${recsHtml}
      </section>

      <section class="bench-section">
        <div class="hairline-group-head"><h2>Tried (${tried.length})</h2></div>
        ${renderRows(tried, "Mark hobbies with ✓ once you have tried them.")}
      </section>

      <section class="bench-section">
        <div class="hairline-group-head"><h2>Recent Sessions</h2>${sessionsFilterHtml}</div>
        ${sessionsHtml}
      </section>
    </div>`;
}
