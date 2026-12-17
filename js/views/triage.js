import { COST_LABELS, SETTING_LABELS, escapeHtml, domainColor, formatSession, coverImg } from "../utils.js";

export function getTriageQueue(filteredItems, state) {
  return filteredItems.map((it) => it.hobby).filter(
    (h) => !state.dismissed.includes(h.id) && !state.shortlisted.includes(h.id) && !state.tried.includes(h.id) && !state.skipped.includes(h.id)
  );
}

export function renderTriageView(container, filteredItems, allHobbies, state) {
  const queue = getTriageQueue(filteredItems, state);
  const totalPool = allHobbies.length;
  const decided = new Set([...state.dismissed, ...state.shortlisted, ...state.tried]).size;
  const pct = totalPool ? Math.round((decided / totalPool) * 100) : 0;

  if (queue.length === 0) {
    container.innerHTML = `
      <div class="triage-wrap">
        <div class="triage-header">
          <div><h2 style="margin:0;font-size:1.15rem">Rapid Triage Deck</h2><span style="font-size:0.82rem;color:var(--muted)">${decided} / ${totalPool} total hobbies sorted (${pct}%)</span></div>
          ${state.skipped.length ? `<button class="btn btn-primary" data-triage-reset-skipped="1">Bring Back ${state.skipped.length} Skipped</button>` : ""}
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        <div class="empty-state">
          <h3 style="margin:0 0 6px;color:var(--text)">Queue cleared!</h3>
          <p style="margin:0 0 14px">Every hobby matching your current filters has been shortlisted, dismissed, tried, or skipped.</p>
          <div class="pill-group" style="justify-content:center">
            ${state.skipped.length ? `<button class="btn btn-primary" data-triage-reset-skipped="1">Review ${state.skipped.length} Skipped</button>` : ""}
            <button class="btn" data-switch-view="explore">Back to Explore</button>
            <button class="btn" data-switch-view="bench">View My Bench (${state.shortlisted.length})</button>
          </div>
        </div>
      </div>`;
    return;
  }

  const current = queue[0];
  container.innerHTML = `
    <div class="triage-wrap">
      <div class="triage-header">
        <div><h2 style="margin:0;font-size:1.15rem">Rapid Triage Deck</h2><span style="font-size:0.82rem;color:var(--muted)">${queue.length} left in current filter · ${decided}/${totalPool} sorted overall</span></div>
        <div class="pill-group">
          <button class="btn btn-sm" data-triage-undo="1" title="Undo last action (Z)">Undo <kbd>Z</kbd></button>
          <button class="btn btn-sm" data-triage-detail="${escapeHtml(current.id)}">Full Details</button>
        </div>
      </div>
      <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
      <div class="triage-stage">
        <article id="triage-card" class="triage-card" data-triage-id="${escapeHtml(current.id)}">
          <div class="triage-photo">${coverImg(current)}</div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <span class="card-domain"><span class="domain-dot" style="background:${domainColor(current.domain)}"></span>${escapeHtml(current.domain)}</span>
            <div class="pill-group">
              ${current.cost === "free" ? '<span class="badge badge-free">Free</span>' : `<span class="badge">${escapeHtml(COST_LABELS[current.cost] || current.cost)}</span>`}
              <span class="badge">${escapeHtml(SETTING_LABELS[current.setting] || current.setting)}</span>
              <span class="badge tabular">${current.setupMinutes}m setup</span>
              <span class="badge tabular">${formatSession(current.sessionMinutes)}</span>
            </div>
          </div>
          <div><h3 class="triage-title">${escapeHtml(current.name)}</h3><p style="margin:4px 0 0;color:var(--text-secondary);font-size:0.95rem">${escapeHtml(current.tagline)}</p></div>
          <p style="margin:0;color:var(--muted);font-size:0.9rem;line-height:1.55">${escapeHtml(current.summary)}</p>
          <div style="background:var(--bg);border:1px solid var(--border);border-radius:10px;padding:12px 14px">
            <div style="font-size:0.74rem;text-transform:uppercase;letter-spacing:0.05em;color:var(--muted);margin-bottom:6px">First 10 Minutes</div>
            <div style="font-size:0.84rem;color:var(--text-secondary)">1. ${escapeHtml(current.firstTenMinutes[0])}</div>
            <div style="font-size:0.84rem;color:var(--text-secondary);margin-top:3px">2. ${escapeHtml(current.firstTenMinutes[1])}</div>
          </div>
          <div class="pill-group">
            <span class="badge">Gear: ${escapeHtml((current.gear || []).join(", "))}</span>
            ${(current.tags || []).slice(0, 4).map((t) => `<span class="badge">#${escapeHtml(t)}</span>`).join("")}
          </div>
        </article>
      </div>
      <div class="triage-controls">
        <button class="triage-btn pass" data-triage-act="dismiss"><span>✕ Pass</span><kbd>←</kbd></button>
        <button class="triage-btn skip" data-triage-act="skip"><span>↓ Later</span><kbd>↓</kbd></button>
        <button class="triage-btn tried" data-triage-act="tried"><span>✓ Tried It</span><kbd>↑</kbd></button>
        <button class="triage-btn save" data-triage-act="shortlist"><span>★ Shortlist</span><kbd>→</kbd></button>
      </div>
      <p style="text-align:center;margin:0;font-size:0.78rem;color:var(--muted)">Tip: Use arrow keys or swipe left/right on touchscreens. Triage respects any filters set in Explore.</p>
    </div>`;
}
