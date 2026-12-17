import { escapeHtml, formatShortDate, COST_LABELS, domainColor, coverStyle, coverGlyph, coverImg } from "../utils.js";
import { getTopRecommendations } from "../engine.js";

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

export function renderBenchView(container, allHobbies, state) {
  const byId = new Map(allHobbies.map((h) => [h.id, h]));
  const shortlisted = state.shortlisted.map((id) => byId.get(id)).filter(Boolean);
  const tried = state.tried.map((id) => byId.get(id)).filter(Boolean);
  const totalMinutes = state.sessions.reduce((sum, s) => sum + (Number(s.minutes) || 0), 0);
  const recs = getTopRecommendations(allHobbies, state, 6);

  const renderMiniList = (items, emptyMsg) => {
    if (!items.length) return `<p style="margin:0;color:var(--muted);font-size:0.86rem">${escapeHtml(emptyMsg)}</p>`;
    return `<div class="hobby-grid">${items.map((h) => {
      const rating = state.ratings[h.id] || 0;
      const sessCount = state.sessions.filter((s) => s.hobbyId === h.id).length;
      return `<article class="card" data-open-hobby="${escapeHtml(h.id)}"><div class="card-cover" style="${coverStyle(h)}"><span class="cover-glyph" aria-hidden="true">${coverGlyph(h)}</span>${coverImg(h)}<span class="card-domain"><span class="domain-dot" style="background:${domainColor(h.domain)}"></span>${escapeHtml(h.domain)}</span></div><div class="card-body"><div class="card-heading"><h3 class="card-title">${escapeHtml(h.name)}</h3><p class="card-tagline">${escapeHtml(h.tagline)}</p></div><div class="card-meta"><span class="badge">${escapeHtml(COST_LABELS[h.cost] || h.cost)}</span><span class="badge tabular">${h.setupMinutes}m setup</span>${sessCount ? `<span class="badge tabular">${sessCount} session${sessCount > 1 ? "s" : ""}</span>` : ""}${rating ? `<span class="badge" style="color:var(--star)">★ ${rating}/5</span>` : ""}</div><button class="btn btn-sm btn-primary" data-open-log="${escapeHtml(h.id)}">+ Log</button></div></article>`;
    }).join("")}</div>`;
  };

  const sessionsHtml = state.sessions.length
    ? state.sessions.slice(0, 20).map((s) => {
        const h = byId.get(s.hobbyId);
        return `<div class="session-row"><div><strong>${escapeHtml(h ? h.name : s.hobbyId)}</strong><span style="color:var(--muted);margin-left:8px">${formatShortDate(s.date)} · ${s.minutes}m</span>${s.note ? `<div style="font-size:0.78rem;color:var(--text-secondary);margin-top:2px">${escapeHtml(s.note)}</div>` : ""}</div><div class="pill-group" style="flex-shrink:0">${s.rating ? `<span class="badge" style="color:var(--star)">★ ${s.rating}/5</span>` : ""}<button class="icon-btn dismiss" data-delete-session="${escapeHtml(s.id)}" title="Delete session">✕</button></div></div>`;
      }).join("")
    : `<p style="margin:0;color:var(--muted);font-size:0.86rem">No sessions logged yet. Open any hobby and click <strong>+ Log Session</strong> or run the Focus Timer.</p>`;

  const recsHtml = recs.length
    ? `<div class="hobby-grid">${recs.map(({ hobby: h, reason }) => `<article class="card" data-open-hobby="${escapeHtml(h.id)}"><div class="card-top"><span class="card-domain"><span class="domain-dot" style="background:${domainColor(h.domain)}"></span>${escapeHtml(h.domain)}</span><span class="badge">${escapeHtml(COST_LABELS[h.cost] || h.cost)}</span></div><div><h3 class="card-title">${escapeHtml(h.name)}</h3><p class="card-tagline">${escapeHtml(h.tagline)}</p></div><div class="card-reason">${escapeHtml(reason)}</div></article>`).join("")}</div>`
    : `<p style="margin:0;color:var(--muted);font-size:0.86rem">Shortlist or rate at least 1 hobby to unlock local tag-and-graph recommendations.</p>`;

  container.innerHTML = `
    <div class="bench-wrap">
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-val" style="color:var(--star)">${shortlisted.length}</div><div class="kpi-label">Shortlisted</div></div>
        <div class="kpi-card"><div class="kpi-val" style="color:var(--ok)">${tried.length}</div><div class="kpi-label">Hobbies Tried</div></div>
        <div class="kpi-card"><div class="kpi-val">${state.sessions.length}</div><div class="kpi-label">Sessions Logged</div></div>
        <div class="kpi-card"><div class="kpi-val">${totalMinutes}m</div><div class="kpi-label">Total Time Invested</div></div>
      </div>
      <section class="bench-section"><div class="section-head"><h2>12-Week Activity</h2><span style="font-size:0.78rem;color:var(--muted)">Hover squares to inspect daily minutes</span></div>${renderHeatmapHtml(state.sessions)}</section>
      <section class="bench-section"><div class="section-head"><h2>Shortlisted (${shortlisted.length})</h2><button class="btn btn-sm" data-export-shortlist="1">Copy Shortlist Markdown</button></div>${renderMiniList(shortlisted, "Nothing shortlisted yet. Star hobbies in Explore or swipe right in Triage.")}</section>
      <section class="bench-section"><div class="section-head"><h2>Because You Liked...</h2><span style="font-size:0.78rem;color:var(--muted)">Computed locally from your shortlist, ratings & graph</span></div>${recsHtml}</section>
      <section class="bench-section"><div class="section-head"><h2>Tried (${tried.length})</h2></div>${renderMiniList(tried, "Mark hobbies with ✓ once you've tried them.")}</section>
      <section class="bench-section"><div class="section-head"><h2>Recent Session Log</h2></div><div style="display:flex;flex-direction:column;gap:7px">${sessionsHtml}</div></section>
    </div>`;
}
