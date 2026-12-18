import { escapeHtml, formatShortDate, COST_LABELS, DOMAIN_META, domainColor } from "../utils.js";
import { getTopRecommendations, computeActivityStats } from "../engine.js";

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
      <button type="button" class="domain-cov-row" data-bench-domain="${escapeHtml(dom)}">
        <span class="domain-cov-name"><span class="domain-dot" style="background:${meta.color}"></span>${escapeHtml(meta.short)}</span>
        <span class="domain-cov-track"><span class="domain-cov-fill" style="width:${pct}%;background:${meta.color}"></span></span>
        <span class="hairline-meta tabular">${triedCount}/${items.length}${starCount ? ` · ★${starCount}` : ""}${mins ? ` · ${mins}m` : ""}</span>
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
                <span class="domain-dot" style="background:${domainColor(e.hobby.domain)}"></span>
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

export function renderBenchView(container, allHobbies, state, sessionFilter = "all") {
  const byId = new Map(allHobbies.map((h) => [h.id, h]));
  const shortlisted = state.shortlisted.map((id) => byId.get(id)).filter(Boolean);
  const tried = state.tried.map((id) => byId.get(id)).filter(Boolean);
  const totalMinutes = state.sessions.reduce((sum, s) => sum + (Number(s.minutes) || 0), 0);
  const stats = computeActivityStats(state.sessions);
  const recs = getTopRecommendations(allHobbies, state, 6);

  const renderRows = (items, emptyMsg, { showLog = true } = {}) => {
    if (!items.length) return `<p class="bench-empty">${escapeHtml(emptyMsg)}</p>`;
    return `<div class="hairline-list">${items.map((h) => {
      const rating = state.ratings[h.id] || 0;
      const sessCount = state.sessions.filter((s) => s.hobbyId === h.id).length;
      const meta = [COST_LABELS[h.cost] || h.cost, `${h.setupMinutes}m setup`];
      if (sessCount) meta.push(`${sessCount} sess`);
      return `
        <div class="hairline-row bench-row" data-open-hobby="${escapeHtml(h.id)}" tabindex="0" role="button" aria-label="${escapeHtml(h.name)}">
          <div class="hairline-main">
            <div class="hairline-title-line">
              <span class="domain-dot" style="background:${domainColor(h.domain)}"></span>
              <span class="hairline-title">${escapeHtml(h.name)}</span>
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
        return `<div class="hairline-row bench-row">
          <div class="hairline-main">
            <div class="hairline-title-line">
              <span class="hairline-title">${escapeHtml(h ? h.name : s.hobbyId)}</span>
              <span class="hairline-meta tabular">${formatShortDate(s.date)} · ${s.minutes}m</span>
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
              <span class="domain-dot" style="background:${domainColor(h.domain)}"></span>
              <span class="hairline-title">${escapeHtml(h.name)}</span>
              <span class="micro-badge">${escapeHtml(reason)}</span>
            </div>
            <span class="hairline-sub">${escapeHtml(h.tagline)}</span>
          </div>
          <div class="hairline-right">
            <span class="hairline-meta tabular">${escapeHtml(COST_LABELS[h.cost] || h.cost)} · ${h.setupMinutes}m</span>
          </div>
        </div>`).join("")}</div>`
    : `<p class="bench-empty">Shortlist or rate at least one hobby to see related suggestions.</p>`;

  container.innerHTML = `
    <div class="bench-wrap">
      <header class="view-bar">
        <div class="view-bar-title">
          <h1>My Bench</h1>
          <span class="view-bar-meta tabular">${stats.currentStreak}d streak · ${stats.last7Minutes}m last 7d</span>
        </div>
        <div class="view-bar-actions">
          <button type="button" class="btn btn-sm" data-export-shortlist="1">Copy Shortlist</button>
        </div>
      </header>

      <div class="stat-strip">
        <div class="stat-strip-item"><span class="stat-strip-v" style="color:var(--star)">${shortlisted.length}</span><span class="stat-strip-k">Shortlisted</span></div>
        <div class="stat-strip-item"><span class="stat-strip-v" style="color:var(--ok)">${tried.length}</span><span class="stat-strip-k">Tried</span></div>
        <div class="stat-strip-item"><span class="stat-strip-v">${state.sessions.length}</span><span class="stat-strip-k">Sessions</span></div>
        <div class="stat-strip-item"><span class="stat-strip-v">${totalMinutes}m</span><span class="stat-strip-k">Total time</span></div>
      </div>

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
            <h2>12-Week Activity</h2>
            <span class="bench-note">Best streak: ${stats.longestStreak}d</span>
          </div>
          ${renderHeatmapHtml(state.sessions)}
        </section>
      </div>

      <section class="bench-section">
        <div class="hairline-group-head"><h2>Shortlisted (${shortlisted.length})</h2></div>
        ${renderRows(shortlisted, "Nothing shortlisted yet. Star hobbies in Explore or swipe right in Triage.")}
      </section>

      <section class="bench-section">
        <div class="hairline-group-head">
          <h2>Related Suggestions</h2>
          <span class="bench-note">Based on your shortlist, ratings, and sessions</span>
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
