import {
  COST_LABELS, SETTING_LABELS, SETUP_SHORT, SESSION_SHORT,
  LEARNING_CURVE_LABELS, escapeHtml, domainColor,
} from "../utils.js";
import { renderHobbyIconTile } from "../icons.js";

export function getTriageQueue(filteredItems, state) {
  return filteredItems.map((it) => it.hobby).filter(
    (h) => !state.dismissed.includes(h.id) && !state.shortlisted.includes(h.id) && !state.tried.includes(h.id) && !state.skipped.includes(h.id)
  );
}

export function renderTriageView(container, filteredItems, allHobbies, state, hasActiveFilters = false) {
  const queue = getTriageQueue(filteredItems, state);
  const totalPool = allHobbies.length;
  const decided = new Set([...state.dismissed, ...state.shortlisted, ...state.tried]).size;
  const pct = totalPool ? Math.round((decided / totalPool) * 100) : 0;

  if (queue.length === 0) {
    container.innerHTML = `
      <div class="triage-wrap">
        <header class="view-bar triage-bar">
          <div class="view-bar-title">
            <h1>Triage</h1>
            <span class="view-bar-meta tabular">${pct}% sorted</span>
          </div>
          <div class="view-bar-actions">
            ${hasActiveFilters ? `<button class="btn btn-sm" data-triage-clear-filters="1">Clear Filters</button>` : ""}
            ${state.skipped.length ? `<button class="btn btn-primary btn-sm" data-triage-reset-skipped="1">Bring Back ${state.skipped.length} Skipped</button>` : ""}
          </div>
        </header>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        <div class="empty-state">
          <h3 style="margin:0 0 6px;color:var(--text)">Queue cleared</h3>
          <p style="margin:0 0 14px">All hobbies matching the current filters have been shortlisted, dismissed, tried, or deferred.</p>
          <div class="pill-group" style="justify-content:center">
            ${hasActiveFilters ? `<button class="btn btn-sm" data-triage-clear-filters="1">Clear Filters</button>` : ""}
            ${state.skipped.length ? `<button class="btn btn-primary btn-sm" data-triage-reset-skipped="1">Review ${state.skipped.length} Skipped</button>` : ""}
            <button class="btn btn-sm" data-switch-view="explore">Back to Explore</button>
            <button class="btn btn-sm" data-switch-view="bench">Open My Bench (${state.shortlisted.length})</button>
          </div>
        </div>
      </div>`;
    return;
  }

  const current = queue[0];
  const metaItems = [
    current.cost === "free" ? '<span class="badge badge-free">Free</span>' : escapeHtml(COST_LABELS[current.cost] || current.cost),
    escapeHtml(SETTING_LABELS[current.setting] || current.setting),
  ];
  if (current.setup && current.setup !== "quick") metaItems.push(escapeHtml(SETUP_SHORT[current.setup] || current.setup));
  if (current.session && current.session !== "flexible") metaItems.push(escapeHtml(SESSION_SHORT[current.session] || current.session));
  if (current.learningCurve) metaItems.push(`${escapeHtml(LEARNING_CURVE_LABELS[current.learningCurve] || current.learningCurve)} start`);

  container.innerHTML = `
    <div class="triage-wrap">
      <header class="view-bar triage-bar">
        <div class="view-bar-title">
          <h1>Triage</h1>
          <span class="view-bar-meta tabular">${pct}% sorted</span>
        </div>
        <div class="view-bar-actions">
          ${hasActiveFilters ? `<button class="btn btn-sm" data-triage-clear-filters="1">Clear Filters</button>` : ""}
          <button class="btn btn-sm btn-ghost" data-triage-undo="1" title="Undo last action (Z)">Undo <kbd>Z</kbd></button>
          <button class="btn btn-sm ${(state.compare || []).includes(current.id) ? "btn-primary" : ""}" data-triage-compare="${escapeHtml(current.id)}">${(state.compare || []).includes(current.id) ? "⇄ Compared" : "⇄ Compare"}</button>
          <button class="btn btn-sm" data-triage-detail="${escapeHtml(current.id)}">Details</button>
        </div>
      </header>
      <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
      <div class="triage-stage">
        <article id="triage-card" class="triage-card" data-triage-id="${escapeHtml(current.id)}">
          <div class="triage-top-line">
            <span class="card-domain"><span class="domain-dot" style="background:${domainColor(current.domain)}"></span>${escapeHtml(current.domain)}</span>
            <span class="triage-meta-inline tabular">${metaItems.join(' <span class="dot-sep">·</span> ')}</span>
          </div>
          <div class="triage-heading-row">
            ${renderHobbyIconTile(current, "icon-tile-lg")}
            <div class="triage-heading">
              <h3 class="triage-title">${escapeHtml(current.name)}</h3>
              <p class="triage-tagline">${escapeHtml(current.tagline)}</p>
            </div>
          </div>
          <p class="triage-summary">${escapeHtml(current.summary)}</p>
          <div class="triage-steps">
            <div class="triage-steps-k">First 10 Minutes</div>
            <div>1. ${escapeHtml(current.firstTenMinutes[0])}</div>
            <div>2. ${escapeHtml(current.firstTenMinutes[1])}</div>
          </div>
          <div class="triage-foot-meta">
            <span>Gear: ${escapeHtml((current.gear || []).join(", "))}</span>
            ${(current.tags || []).slice(0, 3).map((t) => `<span class="triage-tag">#${escapeHtml(t)}</span>`).join("")}
          </div>
        </article>
      </div>
      <div class="triage-controls">
        <button class="triage-btn pass" data-triage-act="dismiss"><span>✕ Pass</span><kbd>←</kbd></button>
        <button class="triage-btn skip" data-triage-act="skip"><span>↓ Later</span><kbd>↓</kbd></button>
        <button class="triage-btn tried" data-triage-act="tried"><span>✓ Tried</span><kbd>↑</kbd></button>
        <button class="triage-btn save" data-triage-act="shortlist"><span>★ Shortlist</span><kbd>→</kbd></button>
      </div>
      <p class="triage-hint">Arrow keys or swipe left/right · Respects active Explore filters</p>
    </div>`;
}
