import {
  DOMAIN_META, COST_LABELS, COST_ORDER, SETTING_LABELS, COMMITMENT_LABELS, GEAR_LABELS,
  SETUP_LABELS, SETUP_SHORT, SETUP_ORDER, SESSION_LABELS, SESSION_SHORT,
  LEARNING_CURVE_LABELS, CEILING_LABELS, PROJECT_STATUS_LABELS,
  escapeHtml, safeUrl, domainColor, formatTimer, formatShortDate, formatEur,
} from "../utils.js";
import { renderHobbyIconTile, renderDomainIcon } from "../icons.js";
import {
  QUICK_PRESETS, getHobbyCostBreakdown, getHobbyGearTiers, getHobbyMomentum,
  getOwnedGearContext, findSharedGearMatches,
} from "../engine.js";

export const EXPLORE_PAGE_SIZE = 48;

export function renderPresets(container, activePresetId, savedPresets = []) {
  const builtInHtml = QUICK_PRESETS.map(
    (p) => `<button class="chip ${activePresetId === p.id ? "active" : ""}" data-preset="${escapeHtml(p.id)}" title="${escapeHtml(p.desc)}">${escapeHtml(p.label)}</button>`
  ).join("");
  const savedHtml = savedPresets.map(
    (p) => `<span class="chip saved-preset-chip ${activePresetId === p.id ? "active" : ""}"><button type="button" style="background:none;border:none;padding:0;cursor:pointer;color:inherit;font:inherit" data-saved-preset="${escapeHtml(p.id)}">${escapeHtml(p.label)}</button><button type="button" class="preset-del" data-delete-preset="${escapeHtml(p.id)}" title="Delete saved view" aria-label="Delete ${escapeHtml(p.label)}">✕</button></span>`
  ).join("");
  container.innerHTML = builtInHtml + savedHtml + `<button class="btn btn-ghost btn-sm" id="reset-filters-inline">Reset</button>`;
}

export function renderDomainStrip(container, _allHobbies, _state, activeDomain) {
  if (!container) return;
  const allChip = `<button class="chip ${activeDomain === "all" ? "active" : ""}" data-domain-chip="all">All domains</button>`;
  const domChips = Object.entries(DOMAIN_META).map(([dom, meta]) => {
    return `<button class="chip chip-domain ${activeDomain === dom ? "active" : ""}" data-domain-chip="${escapeHtml(dom)}" style="--c:${meta.color}"><span class="domain-chip-icon" aria-hidden="true">${renderDomainIcon(dom)}</span><span>${escapeHtml(meta.short)}</span></button>`;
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
    ([tag]) => `<button class="chip ${activeTag === tag ? "active" : ""}" data-tag="${escapeHtml(tag)}">#${escapeHtml(tag)}</button>`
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
  if (filters.setup && filters.setup !== "all") pills.push({ key: "setup", label: `Setup: ${SETUP_SHORT[filters.setup] || filters.setup}` });
  if (filters.session && filters.session !== "all") pills.push({ key: "session", label: `Session: ${SESSION_SHORT[filters.session] || filters.session}` });
  if (filters.learningCurve && filters.learningCurve !== "all") pills.push({ key: "learningCurve", label: `Curve: ${LEARNING_CURVE_LABELS[filters.learningCurve] || filters.learningCurve}` });
  if (filters.ceiling !== "all") pills.push({ key: "ceiling", label: `Ceiling: ${CEILING_LABELS[filters.ceiling] || filters.ceiling}` });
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

export function renderCardHtml(item, state, gearCtx = null, allHobbies = null) {
  const { hobby: h, quizMatch, affinity } = item;
  const isStarred = state.shortlisted.includes(h.id);
  const isActive = (state.active || []).includes(h.id);
  const isTried = state.tried.includes(h.id);
  const isCompared = (state.compare || []).includes(h.id);
  const rating = state.ratings[h.id] || 0;
  const domShort = DOMAIN_META[h.domain]?.short || h.domain;

  const matchBadge = quizMatch ? `<span class="badge badge-match" title="${escapeHtml(quizMatch.reasons.join(" · "))}">${quizMatch.score}%</span>` : "";
  const activeBadge = isActive ? `<span class="badge badge-active">Active</span>` : "";
  const costBadge = h.cost === "free" ? `<span class="badge badge-free">Free</span>` : `<span class="badge">${escapeHtml(COST_LABELS[h.cost] || h.cost)}</span>`;
  const shared = gearCtx ? findSharedGearMatches(h, allHobbies || [], state, gearCtx) : null;
  const ownedGearBadge = shared && (shared.hasExplicitOwned || shared.matched.length > 0)
    ? `<span class="badge badge-owned" title="Shared gear: ${escapeHtml(shared.matched.join(", ") || "owned")}">Gear ready</span>`
    : "";
  const reasonBanner = affinity && !isStarred && !isActive ? `<div class="card-reason">${escapeHtml(affinity.reason)}</div>` : "";

  return `
    <article class="card ${isStarred ? "shortlisted" : ""} ${isActive ? "is-active-stack" : ""} ${isCompared ? "compared" : ""}" data-hobby-id="${escapeHtml(h.id)}" style="--c:${domainColor(h.domain)}" tabindex="0" role="button" aria-label="${escapeHtml(h.name)}">
      <div class="card-body">
        <div class="card-top">
          <div class="card-identity">
            ${renderHobbyIconTile(h)}
            <span class="card-domain">${escapeHtml(domShort)}</span>
          </div>
          <div class="card-top-right">
            ${activeBadge}
            ${matchBadge}
            <button class="icon-btn card-star-pin ${isStarred ? "starred" : ""}" data-action="star" title="Shortlist (★)" aria-label="Shortlist" aria-pressed="${isStarred}">★</button>
          </div>
        </div>
        <div class="card-heading">
          <h3 class="card-title">${escapeHtml(h.name)}</h3>
          <p class="card-tagline">${escapeHtml(h.tagline)}</p>
        </div>
        ${reasonBanner}
        <div class="card-bottom">
          <div class="card-meta">
            ${costBadge}
            <span class="badge">${escapeHtml(SETTING_LABELS[h.setting] || h.setting)}</span>
            ${h.setup && h.setup !== "quick" ? `<span class="badge">${escapeHtml(SETUP_SHORT[h.setup] || h.setup)}</span>` : ""}
            ${h.session && h.session !== "flexible" ? `<span class="badge tabular">${escapeHtml(SESSION_SHORT[h.session] || h.session)}</span>` : ""}
            ${h.learningCurve && h.skillCeiling ? `<span class="badge">${escapeHtml(LEARNING_CURVE_LABELS[h.learningCurve] || h.learningCurve)} → ${escapeHtml(CEILING_LABELS[h.skillCeiling] || h.skillCeiling)}</span>` : ""}
            ${ownedGearBadge}
            ${rating ? `<span class="badge" style="color:var(--star)">★ ${rating}/5</span>` : ""}
          </div>
          <div class="card-actions">
            <button class="icon-btn ${isCompared ? "compared" : ""}" data-action="compare" title="Compare side-by-side" aria-label="Compare" aria-pressed="${isCompared}">⇄</button>
            <button class="icon-btn ${isTried ? "tried" : ""}" data-action="tried" title="Mark Tried (✓)" aria-label="Mark tried" aria-pressed="${isTried}">✓</button>
            <button class="icon-btn dismiss" data-action="dismiss" title="Dismiss (✕)" aria-label="Dismiss">✕</button>
          </div>
        </div>
      </div>
    </article>`;
}

export function renderListHtml(items, state, gearCtx = null, allHobbies = null) {
  const showMatch = Boolean(state.quiz);
  const rows = items.map(({ hobby: h, quizMatch }) => {
    const isStarred = state.shortlisted.includes(h.id);
    const isActive = (state.active || []).includes(h.id);
    const isTried = state.tried.includes(h.id);
    const isCompared = (state.compare || []).includes(h.id);
    const rating = state.ratings[h.id] || 0;
    const domShort = DOMAIN_META[h.domain]?.short || h.domain;

    const curveLabel = LEARNING_CURVE_LABELS[h.learningCurve] || h.learningCurve || "Easy";
    const ceilLabel = CEILING_LABELS[h.skillCeiling] || h.skillCeiling || "Deep";
    const effortNotes = [];
    if (h.setup === "prep" || h.setup === "heavy") effortNotes.push(SETUP_SHORT[h.setup] || h.setup);
    if (h.session && h.session !== "flexible") effortNotes.push(SESSION_SHORT[h.session] || h.session);
    if (h.mentalLoad === "high") effortNotes.push("High focus");
    if (h.energy && h.energy !== "low") effortNotes.push("Physical");
    if (h.commitment === "light") effortNotes.push("Routine");
    else if (h.commitment === "ongoing") effortNotes.push("Ongoing");

    const shared = gearCtx ? findSharedGearMatches(h, allHobbies || [], state, gearCtx) : null;
    const statusChips = [];
    if (isActive) statusChips.push(`<span class="list-tag is-active">Active</span>`);
    if (shared && (shared.hasExplicitOwned || shared.matched.length > 0)) {
      statusChips.push(`<span class="list-tag is-owned" title="Shared gear: ${escapeHtml(shared.matched.join(", ") || "owned")}">Gear ready</span>`);
    }
    if (rating) statusChips.push(`<span class="list-tag is-rating tabular">★ ${rating}/5</span>`);
    if (showMatch && quizMatch) {
      statusChips.push(`<span class="badge badge-match tabular" title="${escapeHtml((quizMatch.reasons || []).join(" · "))}">${quizMatch.score}%</span>`);
    }

    const secondaryParts = [
      ...effortNotes.map((t) => `<span class="list-tag">${escapeHtml(t)}</span>`),
      ...statusChips,
    ];

    const rowClasses = ["hobby-list-row"];
    if (isStarred) rowClasses.push("shortlisted");
    if (isActive) rowClasses.push("is-active-stack");
    if (isCompared) rowClasses.push("compared");

    return `
      <article class="${rowClasses.join(" ")}" data-hobby-id="${escapeHtml(h.id)}" style="--c:${domainColor(h.domain)}" tabindex="0" role="button" aria-label="${escapeHtml(h.name)}">
        <div class="list-col-hobby">
          ${renderHobbyIconTile(h, "icon-tile-sm")}
          <div class="list-hobby-text">
            <div class="list-hobby-title">${escapeHtml(h.name)}</div>
            <div class="list-hobby-tagline">${escapeHtml(h.tagline)}</div>
          </div>
        </div>
        <div class="list-col-domain">
          <span class="card-domain"><span class="domain-dot" style="background:${domainColor(h.domain)}"></span>${escapeHtml(domShort)}</span>
        </div>
        <div class="list-col-cost">
          ${h.cost === "free" ? '<span class="list-cost-free">Free</span>' : escapeHtml(COST_LABELS[h.cost] || h.cost)}
        </div>
        <div class="list-col-setting">
          ${escapeHtml(SETTING_LABELS[h.setting] || h.setting)}
        </div>
        <div class="list-col-effort">
          <div class="list-effort-main">${escapeHtml(curveLabel)} → ${escapeHtml(ceilLabel)}</div>
          ${secondaryParts.length ? `<div class="list-effort-tags">${secondaryParts.join("")}</div>` : ""}
        </div>
        <div class="list-col-actions card-actions">
          <button class="icon-btn ${isCompared ? "compared" : ""}" data-action="compare" title="Compare side-by-side" aria-label="Compare" aria-pressed="${isCompared}">⇄</button>
          <button class="icon-btn ${isStarred ? "starred" : ""}" data-action="star" title="Shortlist (★)" aria-label="Shortlist" aria-pressed="${isStarred}">★</button>
          <button class="icon-btn ${isTried ? "tried" : ""}" data-action="tried" title="Mark Tried (✓)" aria-label="Mark tried" aria-pressed="${isTried}">✓</button>
          <button class="icon-btn dismiss" data-action="dismiss" title="Dismiss (✕)" aria-label="Dismiss">✕</button>
        </div>
      </article>`;
  }).join("");

  return `
    <div class="hobby-list" role="region" aria-label="Hobbies list">
      <div class="hobby-list-head" aria-hidden="true">
        <div>Hobby</div>
        <div>Domain</div>
        <div>Cost</div>
        <div>Setting</div>
        <div>Effort &amp; Time</div>
        <div style="text-align:right">Actions</div>
      </div>
      ${rows}
    </div>`;
}

export function renderCatalog(gridEl, emptyEl, items, state, allHobbies = [], limit = null, moreEl = null) {
  if (items.length === 0) {
    gridEl.innerHTML = "";
    gridEl.className = "hobby-grid";
    emptyEl.classList.remove("hidden");
    if (moreEl) { moreEl.innerHTML = ""; moreEl.classList.add("hidden"); }
    return;
  }
  emptyEl.classList.add("hidden");
  const visibleItems = Number.isFinite(limit) && limit > 0 ? items.slice(0, limit) : items;
  const hasGearSignals = (state.gearInventory || []).some((g) => g.status === "owned") || (state.active || []).length > 0 || (state.tried || []).length > 0;
  const gearCtx = hasGearSignals ? getOwnedGearContext(allHobbies.length ? allHobbies : items.map((x) => x.hobby), state) : null;
  if (state.viewLayout === "list") {
    gridEl.className = "";
    gridEl.innerHTML = renderListHtml(visibleItems, state, gearCtx, allHobbies);
  } else {
    gridEl.className = "hobby-grid";
    gridEl.innerHTML = visibleItems.map((it) => renderCardHtml(it, state, gearCtx, allHobbies)).join("");
  }
  if (moreEl) {
    const remaining = items.length - visibleItems.length;
    if (remaining > 0) {
      const nextStep = Math.min(EXPLORE_PAGE_SIZE, remaining);
      moreEl.innerHTML = `
        <span class="explore-more-count tabular">Showing ${visibleItems.length} of ${items.length}</span>
        <div class="pill-group">
          <button type="button" class="btn btn-sm" data-explore-more>Show ${nextStep} more (${remaining} left)</button>
          <button type="button" class="btn btn-sm btn-ghost" data-explore-all>Show all</button>
        </div>`;
      moreEl.classList.remove("hidden");
    } else {
      moreEl.innerHTML = "";
      moreEl.classList.add("hidden");
    }
  }
}

export function renderDetailDrawer(hobby, allHobbies, state, timerState, interestsData = null) {
  const headerEl = document.getElementById("drawer-header-content");
  const bodyEl = document.getElementById("drawer-body");
  const footerEl = document.getElementById("drawer-footer");
  if (!hobby || !headerEl || !bodyEl || !footerEl) return;

  const isStarred = state.shortlisted.includes(hobby.id);
  const isActive = (state.active || []).includes(hobby.id);
  const isPaused = (state.paused || []).includes(hobby.id);
  const isTried = state.tried.includes(hobby.id);
  const isDismissed = state.dismissed.includes(hobby.id);
  const isCompared = (state.compare || []).includes(hobby.id);
  const rating = state.ratings[hobby.id] || 0;
  const note = state.notes[hobby.id] || "";
  const doneSteps = new Set(state.stepsDone[hobby.id] || []);
  const doneNextSteps = new Set(state.nextStepsDone?.[hobby.id] || []);
  const sessions = state.sessions.filter((s) => s.hobbyId === hobby.id);
  const projects = (state.projects || []).filter((p) => p.hobbyId === hobby.id);
  const gearItems = (state.gearInventory || []).filter((g) => g.hobbyId === hobby.id);
  const costInfo = getHobbyCostBreakdown(hobby);
  const gearTiers = getHobbyGearTiers(hobby);
  const momentum = getHobbyMomentum(hobby);
  const shared = findSharedGearMatches(hobby, allHobbies, state);

  headerEl.innerHTML = `
    <div class="drawer-head-row">
      ${renderHobbyIconTile(hobby, "icon-tile-lg")}
      <div class="drawer-head-text">
        <div class="card-domain" style="margin-bottom:3px">
          <span class="domain-dot" style="background:${domainColor(hobby.domain)}"></span>${escapeHtml(hobby.domain)}
          ${isActive ? ` <span class="badge badge-active">Active</span>` : (isPaused ? ` <span class="badge">Paused</span>` : "")}
        </div>
        <h2 style="margin:0;font-family:var(--font-display);font-weight:400;font-size:1.52rem;letter-spacing:-0.015em;line-height:1.15">${escapeHtml(hobby.name)}</h2>
        <p style="margin:4px 0 0;color:var(--text-secondary);font-size:0.88rem">${escapeHtml(hobby.tagline)}</p>
      </div>
    </div>`;

  const stepsHtml = (hobby.firstTenMinutes || []).map((step, idx) => {
    const checked = doneSteps.has(idx);
    return `<li class="step-item" style="${checked ? "opacity:0.65;text-decoration:line-through" : ""}"><input type="checkbox" data-step-idx="${idx}" ${checked ? "checked" : ""} aria-label="Step ${idx + 1}" style="width:auto;margin-top:3px;cursor:pointer" /><span><strong>Step ${idx + 1}:</strong> ${escapeHtml(step)}</span></li>`;
  }).join("");

  const nextStepsHtml = momentum.nextSteps.map((step, idx) => {
    const checked = doneNextSteps.has(idx);
    return `<li class="step-item" style="${checked ? "opacity:0.65;text-decoration:line-through" : ""}"><input type="checkbox" data-next-step-idx="${idx}" ${checked ? "checked" : ""} aria-label="Follow-up step ${idx + 1}" style="width:auto;margin-top:3px;cursor:pointer" /><span>${escapeHtml(step)}</span></li>`;
  }).join("");

  const gearHtml = (hobby.gear || []).map((g) => `<span class="badge">${escapeHtml(g)}</span>`).join("");
  const sharedHintHtml = shared.matched.length > 0
    ? `<div class="shared-gear-note">Uses gear overlapping your owned/tried hobbies: <strong>${escapeHtml(shared.matched.join(", "))}</strong></div>`
    : "";

  const gearTiersHtml = `
    <div class="gear-tiers-grid">
      <div class="gear-tier-box is-skip">
        <div class="gear-tier-k">Skip or borrow first</div>
        <ul>${gearTiers.skipOrBorrow.map((x) => `<li>${escapeHtml(x)}</li>`).join("") || "<li>None</li>"}</ul>
      </div>
      <div class="gear-tier-box is-starter">
        <div class="gear-tier-k">Budget starter</div>
        <ul>${gearTiers.starter.map((x) => `<li>${escapeHtml(x)}</li>`).join("") || "<li>None</li>"}</ul>
      </div>
      <div class="gear-tier-box is-upgrade">
        <div class="gear-tier-k">Worth upgrading later</div>
        <ul>${gearTiers.upgrade.map((x) => `<li>${escapeHtml(x)}</li>`).join("") || "<li>Optional</li>"}</ul>
      </div>
    </div>`;

  const gearInvHtml = gearItems.length
    ? `<div class="drawer-mini-list">${gearItems.map((g) => {
        const href = safeUrl(g.url);
        const nameHtml = href ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(g.name)} ↗</a>` : escapeHtml(g.name);
        return `
          <div class="drawer-mini-row">
            <div class="drawer-mini-main">
              <button type="button" class="mini-status-chip ${g.status === "owned" ? "is-owned" : "is-wish"}" data-gear-toggle="${escapeHtml(g.id)}" title="Toggle owned / wishlist">${g.status === "owned" ? "✓ Owned" : "Wishlist"}</button>
              <span class="drawer-mini-title">${nameHtml}</span>
              ${g.price !== null ? `<span class="hairline-meta tabular">${formatEur(g.price)}</span>` : ""}
            </div>
            <button type="button" class="icon-btn dismiss" data-gear-delete="${escapeHtml(g.id)}" title="Remove gear item" aria-label="Remove gear item">✕</button>
          </div>`;
      }).join("")}</div>`
    : `<p class="drawer-empty-hint">Track tools you already own or want to buy.</p>`;

  const projectsHtml = projects.length
    ? `<div class="drawer-mini-list">${projects.map((p) => `
        <div class="drawer-mini-row">
          <div class="drawer-mini-main">
            <button type="button" class="mini-status-chip is-proj-${escapeHtml(p.status)}" data-project-cycle="${escapeHtml(p.id)}" title="Cycle status">${escapeHtml(PROJECT_STATUS_LABELS[p.status] || p.status)}</button>
            <span class="drawer-mini-title">${escapeHtml(p.title)}${p.milestone ? ` <span class="hairline-meta">· ${escapeHtml(p.milestone)}</span>` : ""}</span>
          </div>
          <button type="button" class="icon-btn dismiss" data-project-delete="${escapeHtml(p.id)}" title="Delete project" aria-label="Delete project">✕</button>
        </div>`).join("")}</div>`
    : `<p class="drawer-empty-hint">Add a concrete mini-project or milestone to work toward.</p>`;

  const resourcesHtml = (hobby.resources || []).map((r) => {
    const href = safeUrl(r.url);
    return href ? `<a class="btn btn-sm" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.label)} ↗</a>` : "";
  }).join("");

  const hobbyById = new Map(allHobbies.map((h) => [h.id, h]));
  const relatedHobbies = (hobby.related || []).map((id) => hobbyById.get(id)).filter(Boolean);
  const relatedHtml = relatedHobbies.length
    ? relatedHobbies.map((rh) => {
        const metaParts = [COST_LABELS[rh.cost] || rh.cost];
        if (rh.setup === "prep" || rh.setup === "heavy") metaParts.push(SETUP_SHORT[rh.setup] || rh.setup);
        else if (rh.session && rh.session !== "flexible") metaParts.push(SESSION_SHORT[rh.session] || rh.session);
        else if (rh.learningCurve) metaParts.push(`${LEARNING_CURVE_LABELS[rh.learningCurve] || rh.learningCurve} start`);
        return `<button class="related-card" data-open-related="${escapeHtml(rh.id)}"><strong>${escapeHtml(rh.name)}</strong><span>${escapeHtml(metaParts.join(" · "))}</span></button>`;
      }).join("")
    : `<span style="color:var(--muted);font-size:0.82rem">No linked hobbies yet.</span>`;

  const themeMap = new Map((interestsData?.themes || []).map((t) => [t.id, t]));
  const relatedInterests = (interestsData?.interests || []).filter((it) => (it.relatedHobbies || []).includes(hobby.id));
  const relatedInterestsHtml = relatedInterests.length
    ? `<div class="drawer-section">
        <h3>Related Interests</h3>
        <div class="related-grid">
          ${relatedInterests.map((ri) => {
            const rt = themeMap.get(ri.theme);
            return `<button type="button" class="related-card" data-open-interest="${escapeHtml(ri.id)}">
              <strong>${escapeHtml(ri.name)}</strong>
              <span><span class="domain-dot" style="background:${rt?.color || "var(--accent)"};display:inline-block;width:7px;height:7px;margin-right:5px;vertical-align:middle"></span>${escapeHtml(rt?.short || ri.theme)}</span>
            </button>`;
          }).join("")}
        </div>
      </div>`
    : "";

  const timerActive = timerState.hobbyId === hobby.id;
  const displaySec = timerActive ? timerState.remaining : timerState.defaultMinutes * 60;
  const elapsedSec = timerActive ? Math.max(0, timerState.totalSeconds - timerState.remaining) : 0;
  const elapsedMins = Math.max(1, Math.round(elapsedSec / 60));

  const starsHtml = [1, 2, 3, 4, 5].map((n) => `<button class="star-btn ${n <= rating ? "filled" : ""}" data-rate="${n}" title="Rate ${n}/5" aria-label="Rate ${n} stars">★</button>`).join("");
  const sessionHistoryHtml = sessions.length
    ? sessions.slice(0, 5).map((s) => {
        const qtyStr = s.quantity && s.unit ? ` · ${escapeHtml(s.quantity)} ${escapeHtml(s.unit)}` : "";
        return `<div class="session-row"><span><strong>${formatShortDate(s.date)}</strong> · ${s.minutes}m${qtyStr} ${s.note ? `— ${escapeHtml(s.note)}` : ""}</span>${s.rating ? `<span style="color:var(--star)">★ ${s.rating}</span>` : ""}</div>`;
      }).join("")
    : `<span style="font-size:0.8rem;color:var(--muted)">No sessions logged yet.</span>`;

  bodyEl.innerHTML = `
    <p style="margin:0;color:var(--text-secondary);font-size:0.9rem">${escapeHtml(hobby.summary)}</p>
    <div class="spec-grid">
      <div class="spec-box"><div class="spec-k">Cost Tier</div><div class="spec-v">${escapeHtml(COST_LABELS[hobby.cost] || hobby.cost)}</div></div>
      <div class="spec-box"><div class="spec-k">Setup</div><div class="spec-v">${escapeHtml(SETUP_LABELS[hobby.setup] || hobby.setup || "Quick (<10m)")}</div></div>
      <div class="spec-box"><div class="spec-k">Session</div><div class="spec-v">${escapeHtml(SESSION_LABELS[hobby.session] || hobby.session || "Flexible (drop-in)")}</div></div>
      <div class="spec-box"><div class="spec-k">Learning Curve</div><div class="spec-v">${escapeHtml(LEARNING_CURVE_LABELS[hobby.learningCurve] || hobby.learningCurve || "Easy")}</div></div>
      <div class="spec-box"><div class="spec-k">Skill Ceiling</div><div class="spec-v">${escapeHtml(CEILING_LABELS[hobby.skillCeiling] || hobby.skillCeiling)}</div></div>
      <div class="spec-box"><div class="spec-k">Setting</div><div class="spec-v">${escapeHtml(SETTING_LABELS[hobby.setting] || hobby.setting)}</div></div>
      <div class="spec-box"><div class="spec-k">Commitment</div><div class="spec-v">${escapeHtml(COMMITMENT_LABELS[hobby.commitment] || hobby.commitment)}</div></div>
      <div class="spec-box"><div class="spec-k">Energy</div><div class="spec-v">${escapeHtml(hobby.energy)}</div></div>
      <div class="spec-box"><div class="spec-k">Mental Load</div><div class="spec-v">${escapeHtml(hobby.mentalLoad)}</div></div>
    </div>
    <div class="cost-breakdown-bar">
      <div class="cost-breakdown-item"><span class="spec-k">Est. startup</span><strong class="tabular">${escapeHtml(costInfo.startup)}</strong></div>
      <div class="cost-breakdown-item"><span class="spec-k">Est. monthly</span><strong class="tabular">${escapeHtml(costInfo.monthly)}</strong></div>
      <div class="cost-breakdown-item cost-breakdown-wide"><span class="spec-k">Typical week</span><span>${escapeHtml(momentum.typicalWeek)}</span></div>
      ${costInfo.note ? `<p class="cost-breakdown-note">${escapeHtml(costInfo.note)}</p>` : ""}
    </div>
    <div class="drawer-section">
      <div style="display:flex;align-items:center;justify-content:space-between"><h3>First 10 Minutes (Action Plan)</h3><span class="tabular" style="font-size:0.75rem;color:var(--muted)">${doneSteps.size}/${(hobby.firstTenMinutes || []).length} done</span></div>
      <ul class="step-list">${stepsHtml}</ul>
    </div>
    <div class="drawer-section">
      <div style="display:flex;align-items:center;justify-content:space-between"><h3>Beyond Day One (Weeks 2–4)</h3><span class="tabular" style="font-size:0.75rem;color:var(--muted)">${doneNextSteps.size}/${momentum.nextSteps.length} done</span></div>
      <div class="milestone-callout"><span class="spec-k">First milestone</span><strong>${escapeHtml(momentum.firstMilestone)}</strong></div>
      <ul class="step-list">${nextStepsHtml}</ul>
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
    <div class="drawer-section">
      <h3>Gear Breakdown</h3>
      <div class="pill-group" style="margin-bottom:8px">${gearHtml}</div>
      ${sharedHintHtml}
      ${gearTiersHtml}
    </div>
    <div class="drawer-section">
      <div style="display:flex;align-items:center;justify-content:space-between"><h3>My Gear &amp; Wishlist (${gearItems.length})</h3><button type="button" class="btn btn-sm" data-open-add-gear="${escapeHtml(hobby.id)}">+ Add Gear</button></div>
      ${gearInvHtml}
    </div>
    <div class="drawer-section">
      <div style="display:flex;align-items:center;justify-content:space-between"><h3>Projects &amp; Milestones (${projects.length})</h3><button type="button" class="btn btn-sm" data-open-add-project="${escapeHtml(hobby.id)}">+ Add Project</button></div>
      ${projectsHtml}
    </div>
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
    ${relatedInterestsHtml}
    <div class="drawer-section"><h3>Tags</h3><div class="pill-group">${(hobby.tags || []).map((t) => `<span class="badge">#${escapeHtml(t)}</span>`).join("")}</div></div>`;

  footerEl.innerHTML = `
    <div class="pill-group">
      <button class="btn btn-sm ${isActive ? "btn-solid" : ""}" data-drawer-action="active" title="Add to your Active Stack (3–5 hobbies)">${isActive ? "● Active" : "○ Set Active"}</button>
      <button class="btn btn-sm ${isPaused ? "btn-primary" : ""}" data-drawer-action="paused">${isPaused ? "⏸ Paused" : "Pause"}</button>
      <button class="btn btn-sm ${isStarred ? "btn-primary" : ""}" data-drawer-action="star">${isStarred ? "★ Shortlisted" : "☆ Shortlist"}</button>
      <button class="btn btn-sm ${isTried ? "btn-ok" : ""}" data-drawer-action="tried">${isTried ? "✓ Tried" : "Mark Tried"}</button>
      <button class="btn btn-sm ${isCompared ? "btn-primary" : ""}" data-drawer-action="compare">${isCompared ? "⇄ In Compare" : "⇄ Compare"}</button>
    </div>
    <div class="pill-group">
      <button class="btn btn-sm ${isDismissed ? "" : "btn-danger"}" data-drawer-action="dismiss">${isDismissed ? "Restore" : "✕ Dismiss"}</button>
    </div>`;
}

export function renderCompareModalBody(container, hobbies, state) {
  if (!hobbies.length) {
    container.innerHTML = `<div class="empty-state">Select 2 to 4 hobbies with the ⇄ button to compare them side by side.</div>`;
    return;
  }
  const minSetup = Math.min(...hobbies.map((h) => SETUP_ORDER[h.setup] ?? 9));
  const minCost = Math.min(...hobbies.map((h) => COST_ORDER[h.cost] ?? 9));

  const headerCols = hobbies.map((h) => `
    <td style="min-width:170px">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px">
        <div class="table-hobby-cell">
          ${renderHobbyIconTile(h, "icon-tile-sm")}
          <div>
            <strong style="font-family:var(--font-sans);font-size:0.92rem;font-weight:650">${escapeHtml(h.name)}</strong>
            <div style="font-size:0.74rem;color:var(--muted);margin-top:2px">${escapeHtml(DOMAIN_META[h.domain]?.short || h.domain)}</div>
          </div>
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
          ${row("Startup Cost", (h) => `<td class="tabular">${escapeHtml(getHobbyCostBreakdown(h).startup)}</td>`)}
          ${row("Monthly Cost", (h) => `<td class="tabular">${escapeHtml(getHobbyCostBreakdown(h).monthly)}</td>`)}
          ${row("Setup", (h) => {
            const best = (SETUP_ORDER[h.setup] ?? 9) === minSetup && hobbies.length > 1;
            return `<td class="${best ? "compare-best" : ""}">${escapeHtml(SETUP_LABELS[h.setup] || h.setup || "Quick (<10m)")}</td>`;
          })}
          ${row("Session", (h) => `<td>${escapeHtml(SESSION_LABELS[h.session] || h.session || "Flexible (drop-in)")}</td>`)}
          ${row("Learning Curve", (h) => `<td>${escapeHtml(LEARNING_CURVE_LABELS[h.learningCurve] || h.learningCurve || "Easy")}</td>`)}
          ${row("Typical Week", (h) => `<td>${escapeHtml(getHobbyMomentum(h).typicalWeek)}</td>`)}
          ${row("Setting", (h) => `<td>${escapeHtml(SETTING_LABELS[h.setting] || h.setting)}</td>`)}
          ${row("Commitment", (h) => `<td style="text-transform:capitalize">${escapeHtml(h.commitment)}</td>`)}
          ${row("Physical Energy", (h) => `<td style="text-transform:capitalize">${escapeHtml(h.energy)}</td>`)}
          ${row("Mental Load", (h) => `<td style="text-transform:capitalize">${escapeHtml(h.mentalLoad)}</td>`)}
          ${row("Social Mode", (h) => `<td style="text-transform:capitalize">${escapeHtml(h.social)}</td>`)}
          ${row("Skill Ceiling", (h) => `<td style="text-transform:capitalize">${escapeHtml(h.skillCeiling)}</td>`)}
          ${row("Gear", (h) => `<td>${escapeHtml((h.gear || []).join(", "))}</td>`)}
          ${row("Skip / Borrow", (h) => `<td>${escapeHtml(getHobbyGearTiers(h).skipOrBorrow[0] || "—")}</td>`)}
          ${row("First Step", (h) => `<td>${escapeHtml(h.firstTenMinutes?.[0] || "—")}</td>`)}
          ${row("First Milestone", (h) => `<td>${escapeHtml(getHobbyMomentum(h).firstMilestone)}</td>`)}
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
