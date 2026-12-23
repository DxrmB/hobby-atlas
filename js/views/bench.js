import {
  escapeHtml, formatShortDate, COST_LABELS, SETUP_SHORT, SESSION_SHORT,
  LEARNING_CURVE_LABELS,
} from "../utils.js";
import { renderHobbyIconTile } from "../icons.js";
import { getTopRecommendations, buildShoppingList } from "../engine.js";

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
  return `<div class="heatmap" role="img" aria-label="12-week session activity heatmap">${cols.join("")}</div>`;
}

function renderActiveStackHtml(activeHobbies) {
  const stackListHtml = activeHobbies.length
    ? `<div class="hairline-list">${activeHobbies.map((h) => `
        <div class="hairline-row bench-row">
          <div class="hairline-main" data-open-hobby="${escapeHtml(h.id)}" tabindex="0" role="button">
            <div class="hairline-title-line">
              ${renderHobbyIconTile(h, "icon-tile-xs")}
              <span class="hairline-title">${escapeHtml(h.name)}</span>
              <span class="badge badge-active">Active</span>
            </div>
            <span class="hairline-sub">${escapeHtml(h.tagline)}</span>
          </div>
          <div class="hairline-right">
            <button type="button" class="btn btn-sm btn-primary" data-open-log="${escapeHtml(h.id)}">+ Log</button>
          </div>
        </div>`).join("")}</div>`
    : `<p class="bench-empty">Pick a few hobbies to keep in your current rotation. Open any hobby and click <strong>○ Set Active</strong>.</p>`;

  return `
    <section class="bench-section">
      <div class="hairline-group-head">
        <h2>Active (<span class="tabular">${activeHobbies.length}</span>)</h2>
        <span class="bench-note">What you're currently exploring</span>
      </div>
      ${stackListHtml}
    </section>`;
}

function renderShoppingHtml(shortlisted, shopping) {
  if (!shopping || !shortlisted.length) return "";
  const { items, nothing, total } = buildShoppingList(shortlisted, shopping);
  const names = (list) => escapeHtml(list.map((h) => h.name).join(", "));
  const monthly = shortlisted.filter((h) => h.costBreakdown?.monthlyEurMax > 0);
  const listHtml = items.length
    ? `<div class="hairline-list">${items.map((r) => `
        <div class="hairline-row shop-row">
          <div class="hairline-main">
            <span class="shop-label">${escapeHtml(r.label)}</span>
            <span class="shop-for">For ${names(r.hobbies)}</span>
          </div>
          <span class="hairline-meta tabular">€${escapeHtml(r.eur)}</span>
        </div>`).join("")}
        <div class="hairline-row shop-row shop-total">
          <span>Estimated total</span>
          <span class="tabular">€${escapeHtml(total)}</span>
        </div>
      </div>`
    : "";
  return `
    <section class="bench-section">
      <div class="hairline-group-head">
        <h2>Starter shopping list</h2>
        <span class="bench-note">For your shortlist · prices are rough estimates</span>
      </div>
      ${listHtml}
      ${nothing.length ? `<p class="shop-note">Nothing to buy for: ${names(nothing)}</p>` : ""}
      ${monthly.length ? `
        <p class="shop-note">Ongoing monthly costs, not in the total:</p>
        <ul class="shop-note">${monthly.map((h) => `<li>${escapeHtml(h.name)}: ${escapeHtml(h.costBreakdown.monthly)}</li>`).join("")}</ul>` : ""}
    </section>`;
}

export function renderBenchView(container, allHobbies, state, sessionFilter = "all", interestsData = null, shopping = null, noSuggest = new Set()) {
  const byId = new Map(allHobbies.map((h) => [h.id, h]));
  const active = (state.active || []).map((id) => byId.get(id)).filter(Boolean);
  const shortlisted = state.shortlisted.map((id) => byId.get(id)).filter(Boolean);
  const tried = state.tried.map((id) => byId.get(id)).filter(Boolean);
  const totalMinutes = state.sessions.reduce((sum, s) => sum + (Number(s.minutes) || 0), 0);
  const recs = getTopRecommendations(allHobbies, state, 6, interestsData, noSuggest);

  const renderRows = (items, emptyMsg, { showLog = true } = {}) => {
    if (!items.length) return `<p class="bench-empty">${escapeHtml(emptyMsg)}</p>`;
    return `<div class="hairline-list">${items.map((h) => {
      const rating = state.ratings[h.id] || 0;
      const isAct = (state.active || []).includes(h.id);
      const sessCount = state.sessions.filter((s) => s.hobbyId === h.id).length;
      const meta = [COST_LABELS[h.cost] || h.cost];
      if (h.location?.required) meta.push("Venue");
      else if (h.setup === "prep" || h.setup === "heavy") meta.push(SETUP_SHORT[h.setup] || h.setup);
      else if (h.session && h.session !== "flexible") meta.push(SESSION_SHORT[h.session] || h.session);
      if (sessCount) meta.push(`${sessCount} sess`);
      return `
        <div class="hairline-row bench-row" data-open-hobby="${escapeHtml(h.id)}">
          <div class="hairline-main">
            <div class="hairline-title-line">
              ${renderHobbyIconTile(h, "icon-tile-xs")}
              <span class="hairline-title"><button type="button" class="card-primary-btn">${escapeHtml(h.name)}</button></span>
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
    : `<p class="bench-empty">No sessions logged yet. Open any hobby and click <strong>+ Log Session</strong>.</p>`;

  const recsHtml = recs.length
    ? `<div class="hairline-list">${recs.map(({ hobby: h, reason }) => `
        <div class="hairline-row bench-row" data-open-hobby="${escapeHtml(h.id)}">
          <div class="hairline-main">
            <div class="hairline-title-line">
              ${renderHobbyIconTile(h, "icon-tile-xs")}
              <span class="hairline-title"><button type="button" class="card-primary-btn">${escapeHtml(h.name)}</button></span>
              <span class="micro-badge">${escapeHtml(reason)}</span>
            </div>
            <span class="hairline-sub">${escapeHtml(h.tagline)}</span>
          </div>
          <div class="hairline-right">
            <span class="hairline-meta tabular">${escapeHtml(COST_LABELS[h.cost] || h.cost)}${h.location?.required ? " · Venue" : (h.learningCurve ? ` · ${escapeHtml(LEARNING_CURVE_LABELS[h.learningCurve] || h.learningCurve)} start` : "")}</span>
          </div>
        </div>`).join("")}</div>`
    : `<p class="bench-empty">Shortlist or rate at least one hobby to see related suggestions.</p>`;

  container.innerHTML = `
    <div class="bench-wrap">
      <header class="view-bar">
        <div class="view-bar-title">
          <h1>My Bench</h1>
          <span class="view-bar-meta">Your saved hobbies, notes &amp; sessions</span>
        </div>
        <div class="view-bar-actions">
          <button type="button" class="btn btn-sm btn-primary" data-open-picker="bench">Pick for Me</button>
        </div>
      </header>

      <div class="stat-strip">
        <div class="stat-strip-item"><span class="stat-strip-v" style="color:var(--accent)">${active.length}</span><span class="stat-strip-k">Active</span></div>
        <div class="stat-strip-item"><span class="stat-strip-v" style="color:var(--star)">${shortlisted.length}</span><span class="stat-strip-k">Shortlisted</span></div>
        <div class="stat-strip-item"><span class="stat-strip-v" style="color:var(--ok)">${tried.length}</span><span class="stat-strip-k">Tried</span></div>
        <div class="stat-strip-item"><span class="stat-strip-v">${state.sessions.length}</span><span class="stat-strip-k">Sessions</span></div>
        <div class="stat-strip-item"><span class="stat-strip-v">${totalMinutes}m</span><span class="stat-strip-k">Total time</span></div>
      </div>

      ${renderActiveStackHtml(active)}

      <section class="bench-section">
        <div class="hairline-group-head"><h2>Shortlisted (${shortlisted.length})</h2></div>
        ${renderRows(shortlisted, "Nothing shortlisted yet. Star hobbies in For fun.")}
      </section>

      ${renderShoppingHtml(shortlisted, shopping)}

      <section class="bench-section">
        <div class="hairline-group-head">
          <h2>Related Suggestions</h2>
          <span class="bench-note">Based on your active stack, shortlist, ratings &amp; interests</span>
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

      ${state.sessions.length ? `
        <section class="bench-section">
          <div class="hairline-group-head">
            <h2>12-Week Activity</h2>
            <span class="bench-note">Quiet weeks are always fine</span>
          </div>
          ${renderHeatmapHtml(state.sessions)}
        </section>` : ""}
    </div>`;
}
