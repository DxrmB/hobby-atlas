import {
  DOMAIN_META, SUBDOMAINS, COST_LABELS, COST_ORDER, SETTING_LABELS,
  SETUP_LABELS, SETUP_SHORT, SETUP_ORDER, SESSION_LABELS, SESSION_SHORT,
  LEARNING_CURVE_LABELS, CEILING_LABELS, DAILY_LIFE_LABEL, DAILY_LIFE_BADGE,
  WEATHER_LABELS, ACCESS_LABELS, formatAgeLegalBadge,
  escapeHtml, safeUrl, domainColor, formatShortDate,
} from "../utils.js";
import { renderHobbyIconTile, renderDomainIcon } from "../icons.js";
import { isValidLocation, isShopLocation, buildMapLinks, formatDistance, formatRadius, NEARBY_RADII_KM } from "../location.js";
import { getHobbyCostBreakdown, getHobbyGearTiers, getHobbyMomentum } from "../engine.js";

export const EXPLORE_PAGE_SIZE = 48;

export function renderDomainStrip(container, _allHobbies, _state, activeDomain) {
  if (!container) return;
  const allChip = `<button class="chip ${activeDomain === "all" ? "active" : ""}" data-domain-chip="all" aria-pressed="${activeDomain === "all"}">All domains</button>`;
  const domChips = Object.entries(DOMAIN_META).map(([dom, meta]) => {
    return `<button class="chip chip-domain ${activeDomain === dom ? "active" : ""}" data-domain-chip="${escapeHtml(dom)}" aria-pressed="${activeDomain === dom}" style="--c:${meta.color}"><span class="domain-chip-icon" aria-hidden="true">${renderDomainIcon(dom)}</span><span>${escapeHtml(meta.short)}</span></button>`;
  }).join("");
  container.innerHTML = allChip + domChips;
}

export function renderSubdomainStrip(container, allHobbies, activeDomain, activeSub = "all") {
  if (!container) return;
  const groups = SUBDOMAINS[activeDomain];
  container.classList.toggle("hidden", !groups);
  if (!groups) { container.innerHTML = ""; return; }
  const inDomain = allHobbies.filter((h) => h.domain === activeDomain);
  const chip = (value, label, count) => `<button class="chip ${activeSub === value ? "active" : ""}" data-subdomain-chip="${escapeHtml(value)}" aria-pressed="${activeSub === value}">${escapeHtml(label)} <span class="chip-count">${count}</span></button>`;
  container.style.setProperty("--c", domainColor(activeDomain));
  container.innerHTML = chip("all", `All ${DOMAIN_META[activeDomain].short}`, inDomain.length)
    + groups.map((name) => chip(name, name, inDomain.filter((h) => h.subdomain === name).length)).join("");
}

const COST_FILTER_LABELS = { free: "Free", "low-or-free": "< €30", "moderate-or-less": "< €150", low: "Low (<€30)", moderate: "Moderate", high: "High (€150+)" };
const SOCIAL_FILTER_LABELS = { solo: "Solo-friendly", group: "Social / group" };
const STATUS_FILTER_LABELS = {
  active: "Active Stack",
  shortlisted: "Shortlisted",
  tried: "Tried",
  untried: "Untried",
  dismissed: "Dismissed",
  "all-active": "All Active",
};
const YIELD_FILTER_LABELS = { wear: "to wear", eat: "to eat or drink", display: "to display", give: "to give or sell", skill: "a skill" };
const capitalise = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function renderActiveFilterPills(container, filters, allHobbies = []) {
  const pills = [];
  if (filters.query) pills.push({ key: "query", label: `Search: "${filters.query}"` });
  if (filters.status && filters.status !== "remaining") pills.push({ key: "status", label: `Status: ${STATUS_FILTER_LABELS[filters.status] || capitalise(filters.status)}` });
  if (filters.domain !== "all") pills.push({ key: "domain", label: filters.domain });
  if (filters.subdomain && filters.subdomain !== "all") pills.push({ key: "subdomain", label: filters.subdomain });
  if (filters.dailyLife) pills.push({ key: "dailyLife", label: DAILY_LIFE_LABEL });
  if (filters.yields && filters.yields !== "all") pills.push({ key: "yields", label: `Result: ${YIELD_FILTER_LABELS[filters.yields] || filters.yields}` });
  if (filters.onTheGo) pills.push({ key: "onTheGo", label: "On the go" });
  if (filters.owned) pills.push({ key: "owned", label: "Nothing to buy" });
  if (filters.setting !== "all") pills.push({ key: "setting", label: SETTING_LABELS[filters.setting] || filters.setting });
  if (filters.cost !== "all") pills.push({ key: "cost", label: `Budget: ${COST_FILTER_LABELS[filters.cost] || filters.cost}` });
  if (filters.budget) pills.push({ key: "budget", label: `Have €${filters.budget} to start` });
  if (filters.noMonthly) pills.push({ key: "noMonthly", label: "No monthly fees" });
  if (filters.location && filters.location !== "all") {
    const locLabels = { anywhere: "Do anywhere", venue: "Needs a venue", "has-nearby": "Find Nearby ready" };
    pills.push({ key: "location", label: locLabels[filters.location] || filters.location });
  }
  if (filters.weather && filters.weather !== "all") pills.push({ key: "weather", label: `Weather: ${WEATHER_LABELS[filters.weather] || filters.weather}` });
  if (filters.access && filters.access !== "all") pills.push({ key: "access", label: ACCESS_LABELS[filters.access] || filters.access });
  if (filters.social !== "all") pills.push({ key: "social", label: SOCIAL_FILTER_LABELS[filters.social] || filters.social });
  if (filters.commitment !== "all") pills.push({ key: "commitment", label: `Commitment: ${capitalise(filters.commitment)}` });
  if (filters.energy !== "all") pills.push({ key: "energy", label: `Energy: ${capitalise(filters.energy)}` });
  if (filters.mentalLoad !== "all") pills.push({ key: "mentalLoad", label: `Mental load: ${capitalise(filters.mentalLoad)}` });
  if (filters.setup && filters.setup !== "all") pills.push({ key: "setup", label: `Setup: ${SETUP_SHORT[filters.setup] || filters.setup}` });
  if (filters.session && filters.session !== "all") pills.push({ key: "session", label: `Session: ${SESSION_SHORT[filters.session] || filters.session}` });
  if (filters.learningCurve && filters.learningCurve !== "all") pills.push({ key: "learningCurve", label: `Curve: ${LEARNING_CURVE_LABELS[filters.learningCurve] || filters.learningCurve}` });
  if (filters.skillCeiling && filters.skillCeiling !== "all") pills.push({ key: "skillCeiling", label: `Ceiling: ${CEILING_LABELS[filters.skillCeiling] || filters.skillCeiling}` });
  if (filters.tag) pills.push({ key: "tag", label: `#${filters.tag}` });
  if (filters.similarTo) {
    const src = allHobbies.find((h) => h.id === filters.similarTo);
    pills.push({ key: "similarTo", label: `Similar to: ${src ? src.name : filters.similarTo}` });
  }

  container.innerHTML = pills.map(
    (p) => `<button class="chip active" data-clear-filter="${escapeHtml(p.key)}" title="Remove filter">${escapeHtml(p.label)} ✕</button>`
  ).join("");
}

// Shown in place of the cost tier while a budget is entered.
function startupCostParts(h) {
  const c = h.costBreakdown;
  if (!Number.isFinite(c?.startupEurMin)) return null;
  const from = c.startupEurMax > c.startupEurMin ? "From " : "";
  const fee = c.monthlyEurMin > 0 ? `${c.monthlyEurMax > c.monthlyEurMin ? "From " : ""}€${c.monthlyEurMin}/mo fee` : "";
  return { start: `${from}€${c.startupEurMin} to start`, fee };
}

export function renderOwnItems(container, items, owned = []) {
  if (!container) return;
  const set = new Set(owned);
  container.innerHTML = items.map(
    (it) => `<button type="button" class="chip ${set.has(it.id) ? "active" : ""}" data-own-item="${escapeHtml(it.id)}" aria-pressed="${set.has(it.id)}">${escapeHtml(it.label)}</button>`
  ).join("");
}

export function renderCardHtml(item, state, showStartup = false) {
  const { hobby: h, quizMatch, affinity } = item;
  const isStarred = state.shortlisted.includes(h.id);
  const isActive = (state.active || []).includes(h.id);
  const isTried = state.tried.includes(h.id);
  const isCompared = (state.compare || []).includes(h.id);
  const rating = state.ratings[h.id] || 0;
  const domShort = DOMAIN_META[h.domain]?.short || h.domain;

  const matchBadge = quizMatch ? `<span class="badge badge-match" title="${escapeHtml(quizMatch.reasons.join(" · "))}">${quizMatch.score}%</span>` : "";
  const activeBadge = isActive ? `<span class="badge badge-active">Active</span>` : "";
  const startup = showStartup ? startupCostParts(h) : null;
  const costBadge = startup
    ? `<span class="badge tabular">${escapeHtml(startup.start)}</span>${startup.fee ? `<span class="badge tabular">${escapeHtml(startup.fee)}</span>` : ""}`
    : h.cost === "free" ? `<span class="badge badge-free">Free</span>` : `<span class="badge">${escapeHtml(COST_LABELS[h.cost] || h.cost)}</span>`;
  const venueBadge = h.location?.required ? `<span class="badge badge-venue" title="${escapeHtml(`Needs: ${h.location.venue}`)}">Venue</span>` : "";
  const legalBadge = h.ageLegal ? `<span class="badge badge-legal" title="${escapeHtml(h.ageLegal.note)}">${escapeHtml(formatAgeLegalBadge(h.ageLegal))}</span>` : "";
  const reasonBanner = affinity && !isStarred && !isActive ? `<div class="card-reason">${escapeHtml(affinity.reason)}</div>` : "";

  return `
    <article class="card ${isStarred ? "shortlisted" : ""} ${isActive ? "is-active-stack" : ""} ${isCompared ? "compared" : ""}" data-hobby-id="${escapeHtml(h.id)}" style="--c:${domainColor(h.domain)}">
      <div class="card-body">
        <div class="card-top">
          <div class="card-identity">
            ${renderHobbyIconTile(h)}
            <span class="card-domain">${escapeHtml(domShort)}</span>
          </div>
          <div class="card-top-right">
            ${activeBadge}
            ${matchBadge}
            <div class="card-actions">
              <button class="icon-btn ${isCompared ? "compared" : ""}" data-action="compare" title="Compare side-by-side" aria-label="Compare" aria-pressed="${isCompared}">⇄</button>
              <button class="icon-btn ${isTried ? "tried" : ""}" data-action="tried" title="Mark Tried (✓)" aria-label="Mark tried" aria-pressed="${isTried}">✓</button>
              <button class="icon-btn dismiss" data-action="dismiss" title="Dismiss (✕)" aria-label="Dismiss">✕</button>
            </div>
            <button class="icon-btn card-star-pin ${isStarred ? "starred" : ""}" data-action="star" title="Shortlist (★)" aria-label="Shortlist" aria-pressed="${isStarred}">★</button>
          </div>
        </div>
        <div class="card-heading">
          <h3 class="card-title"><button type="button" class="card-primary-btn">${escapeHtml(h.name)}</button></h3>
          <p class="card-tagline">${escapeHtml(h.tagline)}</p>
        </div>
        ${reasonBanner}
        <div class="card-bottom">
          <div class="card-meta">
            ${h.dailyLife ? DAILY_LIFE_BADGE : ""}
            ${costBadge}
            <span class="badge">${escapeHtml(SETTING_LABELS[h.setting] || h.setting)}</span>
            ${venueBadge}
            ${legalBadge}
            ${h.setup && h.setup !== "quick" ? `<span class="badge">${escapeHtml(SETUP_SHORT[h.setup] || h.setup)}</span>` : ""}
            ${h.session && h.session !== "flexible" ? `<span class="badge tabular">${escapeHtml(SESSION_SHORT[h.session] || h.session)}</span>` : ""}
            ${h.learningCurve && h.skillCeiling ? `<span class="badge badge-curve" title="Learning curve → Skill ceiling">Curve: ${escapeHtml(LEARNING_CURVE_LABELS[h.learningCurve] || h.learningCurve)} → Ceiling: ${escapeHtml(CEILING_LABELS[h.skillCeiling] || h.skillCeiling)}</span>` : ""}
            ${rating ? `<span class="badge" style="color:var(--star)">★ ${rating}/5</span>` : ""}
          </div>
        </div>
      </div>
    </article>`;
}

export function renderListHtml(items, state, showStartup = false) {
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

    const statusChips = [];
    if (isActive) statusChips.push(`<span class="list-tag is-active">Active</span>`);
    if (h.location?.required) statusChips.push(`<span class="list-tag" title="${escapeHtml(`Needs: ${h.location.venue}`)}">Venue</span>`);
    if (h.ageLegal) statusChips.push(`<span class="list-tag is-legal" title="${escapeHtml(h.ageLegal.note)}">${escapeHtml(formatAgeLegalBadge(h.ageLegal))}</span>`);
    if (rating) statusChips.push(`<span class="list-tag is-rating tabular">★ ${rating}/5</span>`);
    if (showMatch && quizMatch) {
      statusChips.push(`<span class="badge badge-match tabular" title="${escapeHtml((quizMatch.reasons || []).join(" · "))}">${quizMatch.score}%</span>`);
    }

    const secondaryParts = [
      ...effortNotes.map((t) => `<span class="list-tag">${escapeHtml(t)}</span>`),
      ...statusChips,
    ];

    const startup = showStartup ? startupCostParts(h) : null;
    const costCell = startup
      ? `<div class="list-cost-line tabular">${escapeHtml(startup.start)}</div>${startup.fee ? `<div class="list-cost-line tabular">${escapeHtml(startup.fee)}</div>` : ""}`
      : h.cost === "free" ? '<span class="list-cost-free">Free</span>' : escapeHtml(COST_LABELS[h.cost] || h.cost);

    const rowClasses = ["hobby-list-row"];
    if (isStarred) rowClasses.push("shortlisted");
    if (isActive) rowClasses.push("is-active-stack");
    if (isCompared) rowClasses.push("compared");

    return `
      <article class="${rowClasses.join(" ")}" data-hobby-id="${escapeHtml(h.id)}" style="--c:${domainColor(h.domain)}">
        <div class="list-col-hobby">
          ${renderHobbyIconTile(h, "icon-tile-sm")}
          <div class="list-hobby-text">
            <div class="list-hobby-title"><button type="button" class="card-primary-btn">${escapeHtml(h.name)}</button></div>
            ${h.dailyLife ? DAILY_LIFE_BADGE : ""}
            <div class="list-hobby-tagline">${escapeHtml(h.tagline)}</div>
          </div>
        </div>
        <div class="list-col-domain">
          <span class="card-domain"><span class="domain-dot" style="background:${domainColor(h.domain)}"></span>${escapeHtml(domShort)}</span>
        </div>
        <div class="list-col-cost">
          ${costCell}
        </div>
        <div class="list-col-setting">
          ${escapeHtml(SETTING_LABELS[h.setting] || h.setting)}
        </div>
        <div class="list-col-effort">
          <div class="list-effort-main" title="Learning curve → Skill ceiling">Curve: ${escapeHtml(curveLabel)} → Ceiling: ${escapeHtml(ceilLabel)}</div>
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

export function renderCatalog(gridEl, emptyEl, items, state, _allHobbies = [], limit = null, moreEl = null, showStartup = false) {
  if (items.length === 0) {
    gridEl.innerHTML = "";
    gridEl.className = "hobby-grid";
    emptyEl.classList.remove("hidden");
    if (moreEl) { moreEl.innerHTML = ""; moreEl.classList.add("hidden"); }
    return;
  }
  emptyEl.classList.add("hidden");
  const visibleItems = Number.isFinite(limit) && limit > 0 ? items.slice(0, limit) : items;
  if (state.viewLayout === "list") {
    gridEl.className = "";
    gridEl.innerHTML = renderListHtml(visibleItems, state, showStartup);
  } else {
    gridEl.className = "hobby-grid";
    gridEl.innerHTML = visibleItems.map((it) => renderCardHtml(it, state, showStartup)).join("");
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

export function renderNearbyResultsHtml(nearbyState, prefs = {}) {
  const unit = prefs.distanceUnit === "mi" ? "mi" : "km";
  const radiusKm = Number(prefs.nearbyRadiusKm) || 25;
  const placeWord = nearbyState?.kind === "shop" ? "shops" : "venues";
  if (!nearbyState) return "";
  if (nearbyState.status === "loading") {
    return `<p class="nearby-msg">Searching OpenStreetMap nearby…</p>`;
  }
  if (nearbyState.status === "error") {
    return `<p class="nearby-msg is-err">${escapeHtml(nearbyState.message || `Could not load nearby ${placeWord} right now. Use the map links above instead.`)}</p>`;
  }
  if (nearbyState.status === "done") {
    const venues = nearbyState.venues || [];
    if (!venues.length) {
      return `<p class="nearby-msg">No matching ${placeWord} found within ${escapeHtml(formatRadius(radiusKm, unit))} on OpenStreetMap. Try Google Maps or OpenStreetMap links above.</p>`;
    }
    return `<div class="nearby-list">${venues.map((v) => {
      const siteUrl = safeUrl(v.website);
      const osmUrl = safeUrl(v.osmUrl);
      const mapsUrl = safeUrl(v.mapsUrl);
      const linkHref = siteUrl || mapsUrl || osmUrl;
      return `
        <div class="nearby-row">
          <div class="nearby-row-main">
            ${linkHref ? `<a class="nearby-name" href="${escapeHtml(linkHref)}" target="_blank" rel="noopener noreferrer">${escapeHtml(v.name)} ↗</a>` : `<span class="nearby-name">${escapeHtml(v.name)}</span>`}
            ${v.address ? `<span class="nearby-addr">${escapeHtml(v.address)}</span>` : ""}
          </div>
          <div class="nearby-row-right">
            <span class="badge tabular">${escapeHtml(formatDistance(v.distanceKm, unit))}</span>
            ${mapsUrl ? `<a class="nearby-map-link" href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener noreferrer" title="Open in Google Maps">Map</a>` : ""}
          </div>
        </div>`;
    }).join("")}</div>`;
  }
  return "";
}

const RESOURCE_LEVELS = [["start", "Start here"], ["further", "Go further"], ["advanced", "Advanced"], ["tool", "Tools & sites"]];

export function renderDetailDrawer(hobby, allHobbies, state, nearbyState = null, interestsData = null, pairsData = null, { discoverable = true, checklist = null } = {}) {
  const headerEl = document.getElementById("drawer-header-content");
  const bodyEl = document.getElementById("drawer-body");
  const footerEl = document.getElementById("drawer-footer");
  if (!hobby || !headerEl || !bodyEl || !footerEl) return;

  const isStarred = state.shortlisted.includes(hobby.id);
  const isActive = (state.active || []).includes(hobby.id);
  const isTried = state.tried.includes(hobby.id);
  const isDismissed = state.dismissed.includes(hobby.id);
  const isCompared = (state.compare || []).includes(hobby.id);
  const rating = state.ratings[hobby.id] || 0;
  const note = state.notes[hobby.id] || "";
  const sessions = state.sessions.filter((s) => s.hobbyId === hobby.id);
  const costInfo = getHobbyCostBreakdown(hobby);

  headerEl.innerHTML = `
    <div class="drawer-head-row">
      ${renderHobbyIconTile(hobby, "icon-tile-lg")}
      <div class="drawer-head-text">
        <div class="card-domain" style="margin-bottom:3px">
          <span class="domain-dot" style="background:${domainColor(hobby.domain)}"></span>${escapeHtml(hobby.domain)}${hobby.subdomain ? ` · ${escapeHtml(hobby.subdomain)}` : ""}
          ${isActive ? ` <span class="badge badge-active">Active</span>` : ""}
        </div>
        ${hobby.dailyLife ? DAILY_LIFE_BADGE : ""}
        <h2 style="margin:0;font-family:var(--font-display);font-weight:400;font-size:1.52rem;letter-spacing:-0.015em;line-height:1.15">${escapeHtml(hobby.name)}</h2>
        <p style="margin:4px 0 0;color:var(--text-secondary);font-size:0.88rem">${escapeHtml(hobby.tagline)}</p>
        <div class="drawer-head-actions">
          ${discoverable ? `<button type="button" class="btn btn-sm" data-find-similar="${escapeHtml(hobby.id)}">Find Similar</button>` : ""}
          ${checklist ? `<button type="button" class="btn btn-sm" data-open-useful="${escapeHtml(hobby.id)}">Useful checklist <span class="tabular">${checklist.done}/${checklist.total}</span></button>` : ""}
        </div>
      </div>
    </div>`;

  let nearbyHtml = "";
  if (hobby.location) {
    const userLoc = isValidLocation(state.location) ? state.location : null;
    const isShop = isShopLocation(hobby.location);
    const links = buildMapLinks(hobby.location, userLoc);
    const osmHref = safeUrl(links.openStreetMap);
    const gmapHref = safeUrl(links.googleMaps);
    const canQueryOsm = Boolean(userLoc && Array.isArray(hobby.location.osmTags) && hobby.location.osmTags.length);
    const heading = isShop ? "Where to buy supplies" : "Find Nearby";
    const reqBadge = isShop
      ? `<span class="badge">Supplies shop</span>`
      : hobby.location.required
        ? `<span class="badge badge-venue">Venue needed</span>`
        : `<span class="badge">Optional venue</span>`;
    const btnLabel = isShop ? "Find shops near me" : "Find near me";
    const primaryState = nearbyState && ("primary" in nearbyState || "supplies" in nearbyState) ? nearbyState.primary : nearbyState;
    const suppliesState = nearbyState?.supplies ?? null;
    nearbyHtml = `
      <div class="drawer-section nearby-card${isShop ? " nearby-supplies-card" : ""}">
        <div class="nearby-head">
          <div class="nearby-title-wrap">
            <h3>${heading}</h3>
            ${reqBadge}
          </div>
          <button type="button" class="btn btn-sm btn-ghost" data-open-location-modal="1">${userLoc ? escapeHtml(userLoc.label) : "Set location"}</button>
        </div>
        <p class="nearby-venue-desc">${escapeHtml(hobby.location.venue)}</p>
        ${canQueryOsm ? `
        <div class="nearby-prefs">
          <label>Within
            <select id="nearby-radius" class="select-inline select-compact" aria-label="Search radius">
              ${NEARBY_RADII_KM.map((km) => `<option value="${km}"${km === (state.nearbyRadiusKm || 25) ? " selected" : ""}>${escapeHtml(formatRadius(km, state.distanceUnit))}</option>`).join("")}
            </select>
          </label>
          <label>Units
            <select id="nearby-unit" class="select-inline select-compact" aria-label="Distance units">
              <option value="km"${state.distanceUnit !== "mi" ? " selected" : ""}>km</option>
              <option value="mi"${state.distanceUnit === "mi" ? " selected" : ""}>miles</option>
            </select>
          </label>
        </div>` : ""}
        <div class="pill-group">
          ${canQueryOsm ? `<button type="button" class="btn btn-sm btn-primary" data-find-nearby="${escapeHtml(hobby.id)}" data-nearby-target="primary">${btnLabel}</button>` : ""}
          ${gmapHref ? `<a class="btn btn-sm" href="${escapeHtml(gmapHref)}" target="_blank" rel="noopener noreferrer">Google Maps ↗</a>` : ""}
          ${osmHref ? `<a class="btn btn-sm" href="${escapeHtml(osmHref)}" target="_blank" rel="noopener noreferrer">OpenStreetMap ↗</a>` : ""}
        </div>
        <div id="nearby-results" class="nearby-results" aria-live="polite">${renderNearbyResultsHtml(primaryState ? { ...primaryState, kind: isShop ? "shop" : "venue" } : null, state)}</div>
      </div>`;

    if (!isShop && hobby.location.supplies) {
      const sup = hobby.location.supplies;
      const supLinks = buildMapLinks(sup, userLoc);
      const supOsmHref = safeUrl(supLinks.openStreetMap);
      const supGmapHref = safeUrl(supLinks.googleMaps);
      const canQuerySup = Boolean(userLoc && Array.isArray(sup.osmTags) && sup.osmTags.length);
      nearbyHtml += `
      <div class="drawer-section nearby-card nearby-supplies-card">
        <div class="nearby-head">
          <div class="nearby-title-wrap">
            <h3>Where to buy supplies</h3>
            <span class="badge">Supplies shop</span>
          </div>
          ${!canQueryOsm ? `<button type="button" class="btn btn-sm btn-ghost" data-open-location-modal="1">${userLoc ? escapeHtml(userLoc.label) : "Set location"}</button>` : ""}
        </div>
        <p class="nearby-venue-desc">${escapeHtml(sup.label)}</p>
        <div class="pill-group">
          ${canQuerySup ? `<button type="button" class="btn btn-sm btn-primary" data-find-nearby="${escapeHtml(hobby.id)}" data-nearby-target="supplies">Find shops near me</button>` : ""}
          ${supGmapHref ? `<a class="btn btn-sm" href="${escapeHtml(supGmapHref)}" target="_blank" rel="noopener noreferrer">Google Maps ↗</a>` : ""}
          ${supOsmHref ? `<a class="btn btn-sm" href="${escapeHtml(supOsmHref)}" target="_blank" rel="noopener noreferrer">OpenStreetMap ↗</a>` : ""}
        </div>
        <div id="nearby-supplies-results" class="nearby-results" aria-live="polite">${renderNearbyResultsHtml(suppliesState ? { ...suppliesState, kind: "shop" } : null, state)}</div>
      </div>`;
    }
  }

  const linkPills = (list) => {
    const html = list.map((r) => {
      const href = safeUrl(r.url);
      return href ? `<a class="btn btn-sm" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.label)} ↗</a>` : "";
    }).join("");
    return html ? `<div class="pill-group">${html}</div>` : "";
  };
  const resources = hobby.resources || [];
  const hasLevels = resources.some((r) => RESOURCE_LEVELS.some(([id]) => r.level === id));
  const resourceGroups = hasLevels
    ? [...RESOURCE_LEVELS, [undefined, "Also"]].map(([id, label]) => {
        const pills = linkPills(resources.filter((r) => (id ? r.level === id : !RESOURCE_LEVELS.some(([l]) => r.level === l))));
        return pills ? `<h4 class="drawer-subhead">${label}</h4>${pills}` : "";
      }).join("")
    : linkPills(resources);

  const gearTiers = getHobbyGearTiers(hobby);
  const gearHtml = [["Start with", gearTiers.starter], ["Skip or borrow", gearTiers.skipOrBorrow], ["Upgrade later", gearTiers.upgrade]]
    .filter(([, items]) => items.length)
    .map(([label, items]) => `<h4 class="drawer-subhead">${label}</h4><ul class="drawer-list">${items.map((g) => `<li>${escapeHtml(g)}</li>`).join("")}</ul>`)
    .join("");

  const momentum = getHobbyMomentum(hobby);
  const goingHtml = `<div class="drawer-section">
      <h3>Getting Going</h3>
      <h4 class="drawer-subhead">Typical week</h4>
      <p class="drawer-text">${escapeHtml(momentum.typicalWeek)}</p>
      <h4 class="drawer-subhead">First milestone</h4>
      <p class="drawer-text">${escapeHtml(momentum.firstMilestone)}</p>
      <h4 class="drawer-subhead">Next steps</h4>
      <ul class="drawer-list">${momentum.nextSteps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ul>
    </div>`;

  const quickPeekSteps = hobby.firstTenMinutes || [];
  const quickPeekHtml = quickPeekSteps.length
    ? `<details class="drawer-peek">
        <summary>Quick start peek (${quickPeekSteps.length} steps)</summary>
        <ol class="drawer-peek-list">${quickPeekSteps.map((step) => `<li>${escapeHtml(step)}</li>`).join("")}</ol>
      </details>`
    : "";

  const hobbyById = new Map(allHobbies.map((h) => [h.id, h]));
  const relatedHobbies = (hobby.related || []).map((id) => hobbyById.get(id)).filter(Boolean);
  const relatedHtml = relatedHobbies.length
    ? relatedHobbies.map((rh) => {
        const metaParts = [COST_LABELS[rh.cost] || rh.cost];
        if (rh.location?.required) metaParts.push("Venue");
        else if (rh.setup === "prep" || rh.setup === "heavy") metaParts.push(SETUP_SHORT[rh.setup] || rh.setup);
        else if (rh.session && rh.session !== "flexible") metaParts.push(SESSION_SHORT[rh.session] || rh.session);
        return `<button class="related-card" data-open-related="${escapeHtml(rh.id)}"><strong>${escapeHtml(rh.name)}</strong><span>${escapeHtml(metaParts.join(" · "))}</span></button>`;
      }).join("")
    : `<span style="color:var(--muted);font-size:0.82rem">No linked hobbies yet.</span>`;

  const pairsHtml = (pairsData?.[hobby.id] || []).map((pair) => {
    const other = hobbyById.get(pair.id);
    return other ? `<button type="button" class="related-card pair-card" data-open-related="${escapeHtml(other.id)}"><strong>${escapeHtml(other.name)}</strong><span>${escapeHtml(pair.idea)}</span></button>` : "";
  }).join("");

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

  const starsHtml = [1, 2, 3, 4, 5].map((n) => `<button class="star-btn ${n <= rating ? "filled" : ""}" data-rate="${n}" title="Rate ${n}/5" aria-label="Rate ${n} stars" aria-pressed="${n === rating}">★</button>`).join("");
  const sessionHistoryHtml = sessions.length
    ? sessions.slice(0, 5).map((s) => `<div class="session-row"><span><strong>${formatShortDate(s.date)}</strong> · ${s.minutes}m${s.note ? ` — ${escapeHtml(s.note)}` : ""}</span>${s.rating ? `<span style="color:var(--star)">★ ${s.rating}</span>` : ""}</div>`).join("")
    : `<span style="font-size:0.8rem;color:var(--muted)">No sessions logged yet.</span>`;

  const ageLegalHtml = hobby.ageLegal
    ? `<div class="age-legal-note"><span class="badge badge-legal">${escapeHtml(formatAgeLegalBadge(hobby.ageLegal))}</span><p>${escapeHtml(hobby.ageLegal.note)}</p></div>`
    : "";
  const weatherAccessBoxes = [
    hobby.weather ? `<div class="spec-box"><div class="spec-k">Weather</div><div class="spec-v">${escapeHtml(WEATHER_LABELS[hobby.weather] || hobby.weather)}</div></div>` : "",
    typeof hobby.needsCar === "boolean" ? `<div class="spec-box"><div class="spec-k">Getting there</div><div class="spec-v">${escapeHtml(hobby.needsCar ? ACCESS_LABELS.car : ACCESS_LABELS["no-car"])}</div></div>` : "",
  ].join("");

  bodyEl.innerHTML = `
    <p style="margin:0;color:var(--text-secondary);font-size:0.9rem">${escapeHtml(hobby.summary)}</p>
    ${ageLegalHtml}
    <div class="spec-grid">
      <div class="spec-box"><div class="spec-k">Cost to start</div><div class="spec-v">${escapeHtml(costInfo.startup)}</div></div>
      <div class="spec-box"><div class="spec-k">Setting</div><div class="spec-v">${escapeHtml(SETTING_LABELS[hobby.setting] || hobby.setting)}</div></div>
      <div class="spec-box"><div class="spec-k">Setup</div><div class="spec-v">${escapeHtml(SETUP_LABELS[hobby.setup] || hobby.setup || "Quick (<10m)")}</div></div>
      <div class="spec-box"><div class="spec-k">Session</div><div class="spec-v">${escapeHtml(SESSION_LABELS[hobby.session] || hobby.session || "Flexible")}</div></div>
      <div class="spec-box"><div class="spec-k">Learning Curve</div><div class="spec-v">${escapeHtml(LEARNING_CURVE_LABELS[hobby.learningCurve] || hobby.learningCurve || "Easy")}</div></div>
      <div class="spec-box"><div class="spec-k">Skill Ceiling</div><div class="spec-v">${escapeHtml(CEILING_LABELS[hobby.skillCeiling] || hobby.skillCeiling)}</div></div>
      ${weatherAccessBoxes}
    </div>
    <p class="drawer-text"><strong>Monthly:</strong> ${escapeHtml(costInfo.monthly)}${costInfo.note ? ` · ${escapeHtml(costInfo.note)}` : ""}</p>
    ${nearbyHtml}
    ${resourceGroups ? `<div class="drawer-section"><h3>Guides &amp; Links</h3>${resourceGroups}</div>` : ""}
    ${gearHtml ? `<div class="drawer-section"><h3>Gear</h3>${gearHtml}</div>` : ""}
    ${quickPeekHtml}
    ${goingHtml}
    <div class="drawer-section">
      <h3>Rating &amp; Notes</h3>
      <div class="rating-row" role="group" aria-label="Your rating">${starsHtml}<span style="font-size:0.78rem;color:var(--muted);margin-left:6px">${rating ? `${rating}/5` : "Unrated"}</span></div>
      <textarea id="drawer-note-input" aria-label="Personal note" rows="3" placeholder="Write a quick personal note (thoughts, local spots, links, observations)...">${escapeHtml(note)}</textarea>
    </div>
    <div class="drawer-section">
      <div style="display:flex;align-items:center;justify-content:space-between"><h3>Session Log (${sessions.length})</h3><button class="btn btn-sm btn-primary" data-open-log="${escapeHtml(hobby.id)}">+ Log Session</button></div>
      ${sessionHistoryHtml}
    </div>
    ${pairsHtml ? `<div class="drawer-section"><h3>Pairs well with</h3>${pairsHtml}</div>` : ""}
    <div class="drawer-section">
      <h3>Related Hobbies</h3>
      <div class="related-grid">${relatedHtml}</div>
    </div>
    ${relatedInterestsHtml}
    <div class="drawer-section"><h3>Tags</h3><div class="pill-group">${(hobby.tags || []).map((t) => allHobbies.some((o) => o.id !== hobby.id && (o.tags || []).includes(t))
      ? `<button type="button" class="chip" data-filter-tag="${escapeHtml(t)}" title="Show all hobbies tagged ${escapeHtml(t)}">#${escapeHtml(t)}</button>`
      : `<span class="badge">#${escapeHtml(t)}</span>`).join("")}</div></div>`;

  footerEl.innerHTML = `
    <div class="drawer-footer-primary">
      <button type="button" class="btn btn-sm ${isActive ? "btn-solid" : ""}" data-drawer-action="active" title="Add to your Active Stack">${isActive ? "● Active" : "○ Set Active"}</button>
      <button type="button" class="btn btn-sm ${isStarred ? "btn-primary" : ""}" data-drawer-action="star">${isStarred ? "★ Shortlisted" : "☆ Shortlist"}</button>
    </div>
    <div class="drawer-footer-more-wrap">
      <button type="button" class="btn btn-sm drawer-footer-more-btn" data-drawer-more-toggle="1" aria-haspopup="menu" aria-expanded="false" aria-controls="drawer-footer-menu" aria-label="More actions">⋯</button>
      <div id="drawer-footer-menu" class="drawer-footer-secondary" role="group" aria-label="More hobby actions">
        <button type="button" class="btn btn-sm ${isTried ? "btn-ok" : ""}" data-drawer-action="tried">${isTried ? "✓ Tried" : "Mark Tried"}</button>
        <button type="button" class="btn btn-sm ${isCompared ? "btn-primary" : ""}" data-drawer-action="compare">${isCompared ? "⇄ In Compare" : "⇄ Compare"}</button>
        <button type="button" class="btn btn-sm ${isDismissed ? "" : "btn-danger"} drawer-footer-dismiss" data-drawer-action="dismiss">${isDismissed ? "Restore" : "✕ Dismiss"}</button>
      </div>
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
    <td role="columnheader" style="min-width:170px">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px">
        <div class="table-hobby-cell">
          ${renderHobbyIconTile(h, "icon-tile-sm")}
          <div>
            <strong style="font-family:var(--font-sans);font-size:0.92rem;font-weight:650">${escapeHtml(h.name)}</strong>
            <div style="font-size:0.74rem;color:var(--muted);margin-top:2px">${escapeHtml(DOMAIN_META[h.domain]?.short || h.domain)}</div>
          </div>
        </div>
        <button class="icon-btn dismiss" data-compare-remove="${escapeHtml(h.id)}" title="Remove from compare" aria-label="Remove ${escapeHtml(h.name)} from compare">✕</button>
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
          ${row("Venue", (h) => `<td>${h.location ? (h.location.kind === "shop" ? `Supplies (${escapeHtml(h.location.venue)})` : h.location.required ? `Required (${escapeHtml(h.location.venue)})` : `Optional (${escapeHtml(h.location.venue)})`) : "Anywhere"}</td>`)}
          ${row("Setup", (h) => {
            const best = (SETUP_ORDER[h.setup] ?? 9) === minSetup && hobbies.length > 1;
            return `<td class="${best ? "compare-best" : ""}">${escapeHtml(SETUP_LABELS[h.setup] || h.setup || "Quick (<10m)")}</td>`;
          })}
          ${row("Session", (h) => `<td>${escapeHtml(SESSION_LABELS[h.session] || h.session || "Flexible (drop-in)")}</td>`)}
          ${row("Learning Curve", (h) => `<td>${escapeHtml(LEARNING_CURVE_LABELS[h.learningCurve] || h.learningCurve || "Easy")}</td>`)}
          ${row("Setting", (h) => `<td>${escapeHtml(SETTING_LABELS[h.setting] || h.setting)}</td>`)}
          ${row("Commitment", (h) => `<td style="text-transform:capitalize">${escapeHtml(h.commitment)}</td>`)}
          ${row("Physical Energy", (h) => `<td style="text-transform:capitalize">${escapeHtml(h.energy)}</td>`)}
          ${row("Mental Load", (h) => `<td style="text-transform:capitalize">${escapeHtml(h.mentalLoad)}</td>`)}
          ${row("Social Mode", (h) => `<td style="text-transform:capitalize">${escapeHtml(h.social)}</td>`)}
          ${row("Skill Ceiling", (h) => `<td style="text-transform:capitalize">${escapeHtml(h.skillCeiling)}</td>`)}
          ${row("Gear", (h) => `<td>${escapeHtml(getHobbyGearTiers(h).starter.join(", "))}</td>`)}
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
