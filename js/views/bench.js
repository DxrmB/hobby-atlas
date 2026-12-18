import { escapeHtml, formatShortDate, COST_LABELS, DOMAIN_META, domainColor, coverStyle, coverGlyph, coverImg } from "../utils.js";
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
      <button type="button" class="domain-cov-card" data-bench-domain="${escapeHtml(dom)}">
        <div class="domain-cov-top">
          <span style="display:inline-flex;align-items:center;gap:7px"><span class="domain-dot" style="background:${meta.color}"></span>${escapeHtml(meta.short)}</span>
          <span class="tabular" style="font-family:var(--font-mono);font-size:0.74rem;color:var(--muted)">${triedCount}/${items.length}</span>
        </div>
        <div class="domain-cov-track"><div class="domain-cov-fill" style="width:${pct}%;background:${meta.color}"></div></div>
        <div class="domain-cov-meta">
          <span>${starCount} shortlisted</span>
          <span>${mins}m logged</span>
        </div>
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
      <div class="section-head"><h2>In Progress (${entries.length})</h2><span style="font-size:0.78rem;color:var(--muted)">Hobbies with partial action steps completed</span></div>
      <div class="inprogress-grid">
        ${entries.map((e) => `
          <div class="inprogress-card">
            <div class="inprogress-top">
              <strong style="font-size:0.9rem">${escapeHtml(e.hobby.name)}</strong>
              <span class="badge tabular">${e.doneCount}/${e.total} steps</span>
            </div>
            <div class="domain-cov-track"><div class="domain-cov-fill" style="width:${Math.round((e.doneCount / e.total) * 100)}%;background:${domainColor(e.hobby.domain)}"></div></div>
            <div class="inprogress-next"><strong>Next:</strong> ${escapeHtml(e.nextText)}</div>
            <div class="pill-group">
              <button type="button" class="btn btn-sm btn-primary" data-complete-step="${escapeHtml(e.hobby.id)}" data-step-idx="${e.nextIdx}">✓ Done Step ${e.nextIdx + 1}</button>
              <button type="button" class="btn btn-sm" data-open-hobby="${escapeHtml(e.hobby.id)}">Open</button>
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

  const renderMiniList = (items, emptyMsg) => {
    if (!items.length) return `<p style="margin:0;color:var(--muted);font-size:0.86rem">${escapeHtml(emptyMsg)}</p>`;
    return `<div class="hobby-grid">${items.map((h) => {
      const rating = state.ratings[h.id] || 0;
      const sessCount = state.sessions.filter((s) => s.hobbyId === h.id).length;
      const domShort = DOMAIN_META[h.domain]?.short || h.domain;
      return `
        <article class="card" data-open-hobby="${escapeHtml(h.id)}" tabindex="0" role="button" aria-label="${escapeHtml(h.name)}">
          <div class="card-cover" style="${coverStyle(h)}">
            <span class="cover-glyph" aria-hidden="true">${coverGlyph(h)}</span>${coverImg(h)}
            <span class="card-domain"><span class="domain-dot" style="background:${domainColor(h.domain)}"></span>${escapeHtml(domShort)}</span>
          </div>
          <div class="card-body">
            <div class="card-heading">
              <h3 class="card-title">${escapeHtml(h.name)}</h3>
              <p class="card-tagline">${escapeHtml(h.tagline)}</p>
            </div>
            <div class="card-meta">
              <span class="badge">${escapeHtml(COST_LABELS[h.cost] || h.cost)}</span>
              <span class="badge tabular">${h.setupMinutes}m setup</span>
              ${sessCount ? `<span class="badge tabular">${sessCount} session${sessCount > 1 ? "s" : ""}</span>` : ""}
              ${rating ? `<span class="badge" style="color:var(--star)">★ ${rating}/5</span>` : ""}
            </div>
            <button class="btn btn-sm btn-primary" data-open-log="${escapeHtml(h.id)}">+ Log</button>
          </div>
        </article>`;
    }).join("")}</div>`;
  };

  const sessionHobbyIds = [...new Set(state.sessions.map((s) => s.hobbyId))];
  const visibleSessions = sessionFilter === "all"
    ? state.sessions
    : state.sessions.filter((s) => s.hobbyId === sessionFilter);

  const sessionsFilterHtml = sessionHobbyIds.length > 1
    ? `<select id="bench-session-filter" class="select-inline" aria-label="Filter logged sessions by hobby">
        <option value="all" ${sessionFilter === "all" ? "selected" : ""}>All hobbies (${state.sessions.length})</option>
        ${sessionHobbyIds.map((id) => {
          const h = byId.get(id);
          const count = state.sessions.filter((s) => s.hobbyId === id).length;
          return `<option value="${escapeHtml(id)}" ${sessionFilter === id ? "selected" : ""}>${escapeHtml(h ? h.name : id)} (${count})</option>`;
        }).join("")}
      </select>`
    : "";

  const sessionsHtml = visibleSessions.length
    ? visibleSessions.slice(0, 30).map((s) => {
        const h = byId.get(s.hobbyId);
        return `<div class="session-row"><div><strong>${escapeHtml(h ? h.name : s.hobbyId)}</strong><span style="color:var(--muted);margin-left:8px">${formatShortDate(s.date)} · ${s.minutes}m</span>${s.note ? `<div style="font-size:0.78rem;color:var(--text-secondary);margin-top:2px">${escapeHtml(s.note)}</div>` : ""}</div><div class="pill-group" style="flex-shrink:0">${s.rating ? `<span class="badge" style="color:var(--star)">★ ${s.rating}/5</span>` : ""}<button class="icon-btn" data-edit-session="${escapeHtml(s.id)}" title="Edit session" aria-label="Edit session">✎</button><button class="icon-btn dismiss" data-delete-session="${escapeHtml(s.id)}" title="Delete session" aria-label="Delete session">✕</button></div></div>`;
      }).join("")
    : `<p style="margin:0;color:var(--muted);font-size:0.86rem">No sessions logged yet. Open any hobby and use <strong>+ Log Session</strong> or the session timer.</p>`;

  const recsHtml = recs.length
    ? `<div class="hobby-grid">${recs.map(({ hobby: h, reason }) => {
        const domShort = DOMAIN_META[h.domain]?.short || h.domain;
        return `
          <article class="card" data-open-hobby="${escapeHtml(h.id)}" tabindex="0" role="button" aria-label="${escapeHtml(h.name)}">
            <div class="card-cover" style="${coverStyle(h)}">
              <span class="cover-glyph" aria-hidden="true">${coverGlyph(h)}</span>${coverImg(h)}
              <span class="card-domain"><span class="domain-dot" style="background:${domainColor(h.domain)}"></span>${escapeHtml(domShort)}</span>
            </div>
            <div class="card-body">
              <div class="card-heading">
                <h3 class="card-title">${escapeHtml(h.name)}</h3>
                <p class="card-tagline">${escapeHtml(h.tagline)}</p>
              </div>
              <div class="card-reason">${escapeHtml(reason)}</div>
              <div class="card-meta">
                <span class="badge">${escapeHtml(COST_LABELS[h.cost] || h.cost)}</span>
                <span class="badge tabular">${h.setupMinutes}m setup</span>
              </div>
            </div>
          </article>`;
      }).join("")}</div>`
    : `<p style="margin:0;color:var(--muted);font-size:0.86rem">Shortlist or rate at least one hobby to see related suggestions.</p>`;

  container.innerHTML = `
    <div class="bench-wrap">
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-val" style="color:var(--star)">${shortlisted.length}</div><div class="kpi-label">Shortlisted</div></div>
        <div class="kpi-card"><div class="kpi-val" style="color:var(--ok)">${tried.length}</div><div class="kpi-label">Tried</div></div>
        <div class="kpi-card"><div class="kpi-val">${state.sessions.length}</div><div class="kpi-label">Sessions (${stats.last7Minutes}m last 7d)</div></div>
        <div class="kpi-card"><div class="kpi-val">${totalMinutes}m</div><div class="kpi-label">Total Time (${stats.currentStreak}d streak)</div></div>
      </div>
      ${renderInProgressHtml(allHobbies, state)}
      <section class="bench-section">
        <div class="section-head"><h2>Domain Coverage</h2><span style="font-size:0.78rem;color:var(--muted)">Select a domain to filter Explore</span></div>
        <div class="domain-coverage-grid">${renderDomainCoverageHtml(allHobbies, state)}</div>
      </section>
      <section class="bench-section"><div class="section-head"><h2>12-Week Activity</h2><span style="font-size:0.78rem;color:var(--muted)">Best streak: ${stats.longestStreak} day${stats.longestStreak === 1 ? "" : "s"} · Hover squares to inspect minutes</span></div>${renderHeatmapHtml(state.sessions)}</section>
      <section class="bench-section"><div class="section-head"><h2>Shortlisted (${shortlisted.length})</h2><button class="btn btn-sm" data-export-shortlist="1">Copy Shortlist Markdown</button></div>${renderMiniList(shortlisted, "Nothing shortlisted yet. Star hobbies in Explore or swipe right in Triage.")}</section>
      <section class="bench-section"><div class="section-head"><h2>Related Suggestions</h2><span style="font-size:0.78rem;color:var(--muted)">Based on your shortlist, ratings, and logged sessions</span></div>${recsHtml}</section>
      <section class="bench-section"><div class="section-head"><h2>Tried (${tried.length})</h2></div>${renderMiniList(tried, "Mark hobbies with ✓ once you have tried them.")}</section>
      <section class="bench-section"><div class="section-head"><h2>Recent Sessions</h2>${sessionsFilterHtml}</div><div style="display:flex;flex-direction:column;gap:7px">${sessionsHtml}</div></section>
    </div>`;
}
