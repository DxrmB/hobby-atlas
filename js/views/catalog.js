import {
  DOMAIN_META, COST_LABELS, COST_ORDER, SETTING_LABELS, COMMITMENT_LABELS, GEAR_LABELS,
  escapeHtml, safeUrl, domainColor, coverStyle, coverGlyph, coverImg, formatSession, formatTimer, formatShortDate,
} from "../utils.js";
import { IMAGE_CREDITS } from "../credits.js";
import { QUICK_PRESETS } from "../engine.js";

export function renderPresets(container, activePresetId, savedPresets = []) {
  const builtInHtml = QUICK_PRESETS.map(
    (p) => `<button class="chip ${activePresetId === p.id ? "active" : ""}" data-preset="${escapeHtml(p.id)}" title="${escapeHtml(p.desc)}">${escapeHtml(p.label)}</button>`
  ).join("");
  const savedHtml = savedPresets.map(
    (p) => `<span class="chip saved-preset-chip ${activePresetId === p.id ? "active" : ""}"><button type="button" style="background:none;border:none;padding:0;cursor:pointer;color:inherit;font:inherit" data-saved-preset="${escapeHtml(p.id)}">${escapeHtml(p.label)}</button><button type="button" class="preset-del" data-delete-preset="${escapeHtml(p.id)}" title="Delete saved view" aria-label="Delete ${escapeHtml(p.label)}">✕</button></span>`
  ).join("");
  container.innerHTML = builtInHtml + savedHtml + `<button class="btn btn-ghost btn-sm" id="reset-filters-inline">Reset</button>`;
}

export function renderDomainStrip(container, allHobbies, state, activeDomain) {
  if (!container) return;
  const counts = new Map();
  let activeTotal = 0;
  for (const h of allHobbies) {
    if (state.dismissed.includes(h.id)) continue;
    activeTotal += 1;
    counts.set(h.domain, (counts.get(h.domain) || 0) + 1);
  }
  const allChip = `<button class="chip ${activeDomain === "all" ? "active" : ""}" data-domain-chip="all">All domains <span class="tabular" style="opacity:.65">${activeTotal}</span></button>`;
  const domChips = Object.entries(DOMAIN_META).map(([dom, meta]) => {
    const n = counts.get(dom) || 0;
    return `<button class="chip ${activeDomain === dom ? "active" : ""}" data-domain-chip="${escapeHtml(dom)}"><span class="domain-dot" style="background:${meta.color}"></span>${escapeHtml(meta.short)} <span class="tabular" style="opacity:.65">${n}</span></button>`;
  }).join("");
  container.innerHTML = allChip + domChips;
}

export function renderTagCloud(container, allHobbies, state, activeTag) {
  const counts = new Map();
  for (const h of allHobbies) {
    if (state.dismissed.includes(h.id)) continue;
    for (const t of h.tags || []) counts.set(t, (counts.get(t) || 0) + 1);
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 42);
  container.innerHTML = top.map(
    ([tag, count]) => `<button class="chip ${activeTag === tag ? "active" : ""}" data-tag="${escapeHtml(tag)}">#${escapeHtml(tag)} <span class="tabular" style="opacity:.65">${count}</span></button>`
  ).join("");
}

export function renderActiveFilterPills(container, filters, allHobbies = []) {
  const pills = [];
  if (filters.query) pills.push({ key: "query", label: `Search: "${filters.query}"` });
  if (filters.domain !== "all") pills.push({ key: "domain", label: filters.domain });
  if (filters.setting !== "all") pills.push({ key: "setting", label: SETTING_LABELS[filters.setting] || filters.setting });
  if (filters.cost !== "all") pills.push({ key: "cost", label: `Cost: ${filters.cost}` });
  if (filters.gear && filters.gear !== "all") pills.push({ key: "gear", label: `Gear: ${GEAR_LABELS[filters.gear] || filters.gear}` });
  if (filters.social !== "all") pills.push({ key: "social", label: `Social: ${filters.social}` });
  if (filters.commitment !== "all") pills.push({ key: "commitment", label: COMMITMENT_LABELS[filters.commitment] || filters.commitment });
  if (filters.energy !== "all") pills.push({ key: "energy", label: `Energy: ${filters.energy}` });
  if (filters.mentalLoad !== "all") pills.push({ key: "mentalLoad", label: `Mental: ${filters.mentalLoad}` });
  if (filters.maxSetup < 999) pills.push({ key: "maxSetup", label: `Setup ≤${filters.maxSetup}m` });
  if (filters.maxSession < 999) pills.push({ key: "maxSession", label: `Session ≤${filters.maxSession}m` });
  if (filters.ceiling !== "all") pills.push({ key: "ceiling", label: `Ceiling: ${filters.ceiling}` });
  if (filters.tag) pills.push({ key: "tag", label: `#${filters.tag}` });
  if (filters.similarTo) {
    const src = allHobbies.find((h) => h.id === filters.similarTo);
    pills.push({ key: "similarTo", label: `Similar to: ${src ? src.name : filters.similarTo}` });
  }

  const pillsHtml = pills.map(
    (p) => `<button class="chip active" data-clear-filter="${escapeHtml(p.key)}" title="Remove filter">${escapeHtml(p.label)} ✕</button>`
  ).join("");
  const saveBtn = pills.length > 0 && !filters.preset
    ? `<button type="button" class="btn btn-sm" id="save-filter-view-btn">+ Save View</button>`
    : "";
  container.innerHTML = pillsHtml + saveBtn;
}

export function renderCardHtml(item, state) {
  const { hobby: h, quizMatch, affinity } = item;
  const isStarred = state.shortlisted.includes(h.id);
  const isTried = state.tried.includes(h.id);
  const isCompared = (state.compare || []).includes(h.id);
  const rating = state.ratings[h.id] || 0;
  const domShort = DOMAIN_META[h.domain]?.short || h.domain;

  const matchBadge = quizMatch ? `<span class="badge badge-match" title="${escapeHtml(quizMatch.reasons.join(" · "))}">${quizMatch.score}% match</span>` : "";
  const costBadge = h.cost === "free" ? `<span class="badge badge-free">Free</span>` : `<span class="badge">${escapeHtml(COST_LABELS[h.cost] || h.cost)}</span>`;
  const reasonBanner = affinity && !isStarred ? `<div class="card-reason">${escapeHtml(affinity.reason)}</div>` : "";

  return `
    <article class="card ${isStarred ? "shortlisted" : ""} ${isCompared ? "compared" : ""}" data-hobby-id="${escapeHtml(h.id)}" tabindex="0" role="button" aria-label="${escapeHtml(h.name)}">
      <div class="card-cover" style="${coverStyle(h)}">
        <span class="cover-glyph" aria-hidden="true">${coverGlyph(h)}</span>${coverImg(h)}
        <span class="card-domain"><span class="domain-dot" style="background:${domainColor(h.domain)}"></span>${escapeHtml(domShort)}</span>
        <div class="cover-badges">${matchBadge}${h.cost === "free" ? costBadge : ""}</div>
      </div>
      <div class="card-actions">
        <button class="icon-btn ${isCompared ? "compared" : ""}" data-action="compare" title="Compare side-by-side" aria-label="Compare" aria-pressed="${isCompared}">⇄</button>
        <button class="icon-btn ${isStarred ? "starred" : ""}" data-action="star" title="Shortlist (★)" aria-label="Shortlist" aria-pressed="${isStarred}">★</button>
        <button class="icon-btn ${isTried ? "tried" : ""}" data-action="tried" title="Mark Tried (✓)" aria-label="Mark tried" aria-pressed="${isTried}">✓</button>
        <button class="icon-btn dismiss" data-action="dismiss" title="Dismiss (✕)" aria-label="Dismiss">✕</button>
      </div>
      <div class="card-body">
        <div class="card-heading">
          <h3 class="card-title">${escapeHtml(h.name)}</h3>
          <p class="card-tagline">${escapeHtml(h.tagline)}</p>
        </div>
        ${reasonBanner}
        <div class="card-meta">
          ${h.cost === "free" ? "" : costBadge}
          <span class="badge">${escapeHtml(SETTING_LABELS[h.setting] || h.setting)}</span>
          <span class="badge tabular">${Number(h.setupMinutes)}m setup</span>
          <span class="badge tabular">${formatSession(h.sessionMinutes)}</span>
          ${rating ? `<span class="badge" style="color:var(--star)">★ ${rating}/5</span>` : ""}
        </div>
      </div>
    </article>`;
}

export function renderTableHtml(items, state) {
  const rows = items.map(({ hobby: h, quizMatch }) => {
    const isStarred = state.shortlisted.includes(h.id);
    const isTried = state.tried.includes(h.id);
    const isCompared = (state.compare || []).includes(h.id);
    const domShort = DOMAIN_META[h.domain]?.short || h.domain;
    return `
      <tr data-hobby-id="${escapeHtml(h.id)}" tabindex="0" role="button" aria-label="${escapeHtml(h.name)}">
        <td><div style="font-weight:600">${escapeHtml(h.name)}</div><div style="font-size:0.76rem;color:var(--muted)">${escapeHtml(h.tagline)}</div></td>
        <td><span class="card-domain"><span class="domain-dot" style="background:${domainColor(h.domain)}"></span>${escapeHtml(domShort)}</span></td>
        <td>${h.cost === "free" ? '<span class="badge badge-free">Free</span>' : escapeHtml(COST_LABELS[h.cost] || h.cost)}</td>
        <td>${escapeHtml(SETTING_LABELS[h.setting] || h.setting)}</td>
        <td class="tabular">${Number(h.setupMinutes)}m</td>
        <td class="tabular">${formatSession(h.sessionMinutes)}</td>
        <td>${quizMatch ? `<span class="badge badge-match">${quizMatch.score}%</span>` : "—"}</td>
        <td>
          <div class="card-actions">
            <button class="icon-btn ${isCompared ? "compared" : ""}" data-action="compare" title="Compare" aria-pressed="${isCompared}">⇄</button>
            <button class="icon-btn ${isStarred ? "starred" : ""}" data-action="star" title="Shortlist" aria-pressed="${isStarred}">★</button>
            <button class="icon-btn ${isTried ? "tried" : ""}" data-action="tried" title="Tried" aria-pressed="${isTried}">✓</button>
            <button class="icon-btn dismiss" data-action="dismiss" title="Dismiss">✕</button>
          </div>
        </td>
      </tr>`;
  }).join("");

  return `<div class="table-wrap"><table class="hobby-table"><thead><tr><th>Hobby</th><th>Domain</th><th>Cost</th><th>Setting</th><th>Setup</th><th>Session</th><th>Match</th><th>Actions</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

export function renderCatalog(gridEl, emptyEl, items, state) {
  if (items.length === 0) {
    gridEl.innerHTML = "";
    gridEl.className = "hobby-grid";
    emptyEl.classList.remove("hidden");
    return;
  }
  emptyEl.classList.add("hidden");
  if (state.viewLayout === "table") {
    gridEl.className = "";
    gridEl.innerHTML = renderTableHtml(items, state);
    return;
  }
  gridEl.className = state.viewLayout === "compact" ? "hobby-grid compact" : "hobby-grid";
  gridEl.innerHTML = items.map((it) => renderCardHtml(it, state)).join("");
}

export function renderDetailDrawer(hobby, allHobbies, state, timerState) {
  const headerEl = document.getElementById("drawer-header-content");
  const bodyEl = document.getElementById("drawer-body");
  const footerEl = document.getElementById("drawer-footer");
  if (!hobby || !headerEl || !bodyEl || !footerEl) return;

  const isStarred = state.shortlisted.includes(hobby.id);
  const isTried = state.tried.includes(hobby.id);
  const isDismissed = state.dismissed.includes(hobby.id);
  const isCompared = (state.compare || []).includes(hobby.id);
  const isCustom = hobby.id.startsWith("custom-");
  const rating = state.ratings[hobby.id] || 0;
  const note = state.notes[hobby.id] || "";
  const doneSteps = new Set(state.stepsDone[hobby.id] || []);
  const sessions = state.sessions.filter((s) => s.hobbyId === hobby.id);

  headerEl.innerHTML = `
    <div class="card-domain" style="margin-bottom:5px"><span class="domain-dot" style="background:${domainColor(hobby.domain)}"></span>${escapeHtml(hobby.domain)}</div>
    <h2 style="margin:0;font-family:var(--font-display);font-weight:400;font-size:1.55rem;letter-spacing:-0.015em;line-height:1.15">${escapeHtml(hobby.name)}</h2>
    <p style="margin:4px 0 0;color:var(--text-secondary);font-size:0.88rem">${escapeHtml(hobby.tagline)}</p>`;

  const stepsHtml = (hobby.firstTenMinutes || []).map((step, idx) => {
    const checked = doneSteps.has(idx);
    return `<li class="step-item" style="${checked ? "opacity:0.65;text-decoration:line-through" : ""}"><input type="checkbox" data-step-idx="${idx}" ${checked ? "checked" : ""} aria-label="Step ${idx + 1}" style="width:auto;margin-top:3px;cursor:pointer" /><span><strong>Step ${idx + 1}:</strong> ${escapeHtml(step)}</span></li>`;
  }).join("");

  const gearHtml = (hobby.gear || []).map((g) => `<span class="badge">${escapeHtml(g)}</span>`).join("");
  const resourcesHtml = (hobby.resources || []).map((r) => {
    const href = safeUrl(r.url);
    return href ? `<a class="btn btn-sm" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.label)} ↗</a>` : "";
  }).join("");

  const hobbyById = new Map(allHobbies.map((h) => [h.id, h]));
  const relatedHobbies = (hobby.related || []).map((id) => hobbyById.get(id)).filter(Boolean);
  const relatedHtml = relatedHobbies.length
    ? relatedHobbies.map((rh) => `<button class="related-card" data-open-related="${escapeHtml(rh.id)}"><strong>${escapeHtml(rh.name)}</strong><span>${escapeHtml(COST_LABELS[rh.cost] || rh.cost)} · ${rh.setupMinutes}m setup</span></button>`).join("")
    : `<span style="color:var(--muted);font-size:0.82rem">No linked hobbies yet.</span>`;

  const timerActive = timerState.hobbyId === hobby.id;
  const displaySec = timerActive ? timerState.remaining : timerState.defaultMinutes * 60;
  const elapsedSec = timerActive ? Math.max(0, timerState.totalSeconds - timerState.remaining) : 0;
  const elapsedMins = Math.max(1, Math.round(elapsedSec / 60));

  const starsHtml = [1, 2, 3, 4, 5].map((n) => `<button class="star-btn ${n <= rating ? "filled" : ""}" data-rate="${n}" title="Rate ${n}/5" aria-label="Rate ${n} stars">★</button>`).join("");
  const sessionHistoryHtml = sessions.length
    ? sessions.slice(0, 5).map((s) => `<div class="session-row"><span><strong>${formatShortDate(s.date)}</strong> · ${s.minutes}m ${s.note ? `— ${escapeHtml(s.note)}` : ""}</span>${s.rating ? `<span style="color:var(--star)">★ ${s.rating}</span>` : ""}</div>`).join("")
    : `<span style="font-size:0.8rem;color:var(--muted)">No sessions logged yet.</span>`;

  const credit = IMAGE_CREDITS[hobby.id];
  const photoHtml = credit
    ? `<figure class="drawer-photo">${coverImg(hobby)}<figcaption>Photo: ${escapeHtml(credit.artist)} · ${escapeHtml(credit.license)} · <a href="${escapeHtml(safeUrl(credit.source))}" target="_blank" rel="noopener noreferrer">Source ↗</a></figcaption></figure>`
    : "";

  bodyEl.innerHTML = `
    ${photoHtml}
    <p style="margin:0;color:var(--text-secondary);font-size:0.9rem">${escapeHtml(hobby.summary)}</p>
    <div class="spec-grid">
      <div class="spec-box"><div class="spec-k">Cost</div><div class="spec-v">${escapeHtml(COST_LABELS[hobby.cost] || hobby.cost)}</div></div>
      <div class="spec-box"><div class="spec-k">Setup Friction</div><div class="spec-v tabular">${hobby.setupMinutes} min</div></div>
      <div class="spec-box"><div class="spec-k">Session Length</div><div class="spec-v tabular">${formatSession(hobby.sessionMinutes)}</div></div>
      <div class="spec-box"><div class="spec-k">Setting</div><div class="spec-v">${escapeHtml(SETTING_LABELS[hobby.setting] || hobby.setting)}</div></div>
      <div class="spec-box"><div class="spec-k">Commitment</div><div class="spec-v">${escapeHtml(hobby.commitment)}</div></div>
      <div class="spec-box"><div class="spec-k">Skill Ceiling</div><div class="spec-v">${escapeHtml(hobby.skillCeiling)}</div></div>
    </div>
    <div class="drawer-section">
      <div style="display:flex;align-items:center;justify-content:space-between"><h3>First 10 Minutes (Action Plan)</h3><span class="tabular" style="font-size:0.75rem;color:var(--muted)">${doneSteps.size}/${(hobby.firstTenMinutes || []).length} done</span></div>
      <ul class="step-list">${stepsHtml}</ul>
    </div>
    <div class="drawer-section">
      <div style="display:flex;align-items:center;justify-content:space-between"><h3>Session Timer</h3><button type="button" class="btn btn-ghost btn-sm" data-toggle-sound="1">${state.timerSound !== false ? "Sound: On" : "Sound: Off"}</button></div>
      <div class="timer-box">
        <div>
          <div id="drawer-timer-display" class="timer-display tabular">${formatTimer(displaySec)}</div>
          <div style="font-size:0.74rem;color:var(--muted)">${timerActive && timerState.running ? "Running" : "Select minutes and start"}</div>
        </div>
        <div class="pill-group">
          ${[5, 10, 15, 25].map((m) => `<button class="btn btn-sm ${timerState.defaultMinutes === m && !timerActive ? "btn-primary" : ""}" data-timer-set="${m}">${m}m</button>`).join("")}
          <button class="btn btn-sm btn-solid" data-timer-toggle="${escapeHtml(hobby.id)}">${timerActive && timerState.running ? "Pause" : "Start"}</button>
          ${elapsedSec >= 30 ? `<button class="btn btn-sm btn-ok" data-timer-finish="${elapsedMins}">Log ${elapsedMins}m</button>` : ""}
          ${timerActive ? `<button class="btn btn-sm" data-timer-reset="1">Reset</button>` : ""}
        </div>
      </div>
    </div>
    <div class="drawer-section"><h3>Gear Needed</h3><div class="pill-group">${gearHtml}</div></div>
    ${resourcesHtml ? `<div class="drawer-section"><h3>Links &amp; References</h3><div class="pill-group">${resourcesHtml}</div></div>` : ""}
    <div class="drawer-section">
      <h3>Rating &amp; Notes</h3>
      <div class="rating-row">${starsHtml}<span style="font-size:0.78rem;color:var(--muted);margin-left:6px">${rating ? `${rating}/5` : "Unrated"}</span></div>
      <textarea id="drawer-note-input" rows="3" placeholder="Private notes (progress, scores, links, observations)...">${escapeHtml(note)}</textarea>
    </div>
    <div class="drawer-section">
      <div style="display:flex;align-items:center;justify-content:space-between"><h3>Session Log (${sessions.length})</h3><button class="btn btn-sm btn-primary" data-open-log="${escapeHtml(hobby.id)}">+ Log Session</button></div>
      ${sessionHistoryHtml}
    </div>
    <div class="drawer-section">
      <div style="display:flex;align-items:center;justify-content:space-between"><h3>Related Hobbies</h3><button class="btn btn-sm" data-find-similar="${escapeHtml(hobby.id)}">Find Similar in Explore</button></div>
      <div class="related-grid">${relatedHtml}</div>
    </div>
    <div class="drawer-section"><h3>Tags</h3><div class="pill-group">${(hobby.tags || []).map((t) => `<span class="badge">#${escapeHtml(t)}</span>`).join("")}</div></div>`;

  footerEl.innerHTML = `
    <div class="pill-group">
      <button class="btn btn-sm ${isStarred ? "btn-primary" : ""}" data-drawer-action="star">${isStarred ? "★ Shortlisted" : "☆ Shortlist"}</button>
      <button class="btn btn-sm ${isTried ? "btn-ok" : ""}" data-drawer-action="tried">${isTried ? "✓ Tried" : "Mark Tried"}</button>
      <button class="btn btn-sm ${isCompared ? "btn-primary" : ""}" data-drawer-action="compare">${isCompared ? "⇄ In Compare" : "⇄ Compare"}</button>
    </div>
    <div class="pill-group">
      ${isCustom ? `<button class="btn btn-sm" data-drawer-action="edit-custom">Edit</button><button class="btn btn-danger btn-sm" data-drawer-action="delete-custom">Delete</button>` : ""}
      <button class="btn btn-sm ${isDismissed ? "" : "btn-danger"}" data-drawer-action="dismiss">${isDismissed ? "Restore" : "✕ Dismiss"}</button>
    </div>`;
}

export function renderCompareModalBody(container, hobbies, state) {
  if (!hobbies.length) {
    container.innerHTML = `<div class="empty-state">Select 2 to 4 hobbies with the ⇄ button to compare them side by side.</div>`;
    return;
  }
  const minSetup = Math.min(...hobbies.map((h) => Number(h.setupMinutes) || 999));
  const minCost = Math.min(...hobbies.map((h) => COST_ORDER[h.cost] ?? 9));

  const headerCols = hobbies.map((h) => `
    <td style="min-width:170px">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:6px">
        <div>
          <strong style="font-family:var(--font-display);font-size:1.05rem;font-weight:400">${escapeHtml(h.name)}</strong>
          <div style="font-size:0.74rem;color:var(--muted);margin-top:2px">${escapeHtml(DOMAIN_META[h.domain]?.short || h.domain)}</div>
        </div>
        <button class="icon-btn dismiss" data-compare-remove="${escapeHtml(h.id)}" title="Remove from compare" aria-label="Remove">✕</button>
      </div>
    </td>`).join("");

  const row = (label, fn) => `<tr><th>${escapeHtml(label)}</th>${hobbies.map(fn).join("")}</tr>`;
  const isStarred = (id) => state.shortlisted.includes(id);

  container.innerHTML = `
    <div style="overflow-x:auto">
      <table class="compare-table">
        <thead><tr><th>Hobby</th>${headerCols}</tr></thead>
        <tbody>
          ${row("Cost", (h) => {
            const best = (COST_ORDER[h.cost] ?? 9) === minCost && hobbies.length > 1;
            return `<td class="${best ? "compare-best" : ""}">${escapeHtml(COST_LABELS[h.cost] || h.cost)}</td>`;
          })}
          ${row("Setup Time", (h) => {
            const best = Number(h.setupMinutes) === minSetup && hobbies.length > 1;
            return `<td class="tabular ${best ? "compare-best" : ""}">${Number(h.setupMinutes)} min</td>`;
          })}
          ${row("Session", (h) => `<td class="tabular">${formatSession(h.sessionMinutes)}</td>`)}
          ${row("Setting", (h) => `<td>${escapeHtml(SETTING_LABELS[h.setting] || h.setting)}</td>`)}
          ${row("Commitment", (h) => `<td style="text-transform:capitalize">${escapeHtml(h.commitment)}</td>`)}
          ${row("Physical Energy", (h) => `<td style="text-transform:capitalize">${escapeHtml(h.energy)}</td>`)}
          ${row("Mental Load", (h) => `<td style="text-transform:capitalize">${escapeHtml(h.mentalLoad)}</td>`)}
          ${row("Social Mode", (h) => `<td style="text-transform:capitalize">${escapeHtml(h.social)}</td>`)}
          ${row("Skill Ceiling", (h) => `<td style="text-transform:capitalize">${escapeHtml(h.skillCeiling)}</td>`)}
          ${row("Gear", (h) => `<td>${escapeHtml((h.gear || []).join(", "))}</td>`)}
          ${row("First Step", (h) => `<td>${escapeHtml(h.firstTenMinutes?.[0] || "—")}</td>`)}
          ${row("Actions", (h) => `
            <td>
              <div class="pill-group">
                <button class="btn btn-sm btn-primary" data-compare-open="${escapeHtml(h.id)}">Open</button>
                <button class="btn btn-sm" data-compare-star="${escapeHtml(h.id)}">${isStarred(h.id) ? "★ Saved" : "☆ Shortlist"}</button>
              </div>
            </td>`)}
        </tbody>
      </table>
    </div>`;
}
