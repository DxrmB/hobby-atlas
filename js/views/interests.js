import { escapeHtml, safeUrl, domainColor } from "../utils.js";

export const INTEREST_FORMAT_LABELS = {
  podcast: "Podcast",
  documentary: "Documentary",
  "video-essay": "Video Essay",
  book: "Book",
  essay: "Essay",
  article: "Article",
  film: "Film",
  newsletter: "Newsletter",
  "live-feed": "Live Feed",
  community: "Community",
  "oral-history": "Oral History",
};

export const INTEREST_TONE_LABELS = {
  awe: "Awe",
  analytical: "Analytical",
  dark: "Dark",
  eerie: "Eerie",
  psychological: "Psychological",
  mythic: "Mythic",
  historical: "Historical",
  dramatic: "Dramatic",
  nostalgic: "Nostalgic",
  cozy: "Cozy",
  aesthetic: "Aesthetic",
};

export const INTEREST_STATUS_OPTIONS = [
  { id: "active", label: "Active" },
  { id: "following", label: "Following" },
  { id: "curious", label: "Curious" },
  { id: "unmarked", label: "Unmarked" },
  { id: "dismissed", label: "Dismissed" },
];

export function createInterestFilters() {
  return {
    query: "",
    theme: "all",
    tone: "all",
    format: "all",
    status: "active",
    sort: "curated",
  };
}

export function getInterestState(state) {
  const raw = state?.interests;
  return {
    following: Array.isArray(raw?.following) ? raw.following : [],
    curious: Array.isArray(raw?.curious) ? raw.curious : [],
    dismissed: Array.isArray(raw?.dismissed) ? raw.dismissed : [],
    notes: raw?.notes && typeof raw.notes === "object" ? raw.notes : {},
  };
}

export function getInterestStatus(interestId, state) {
  const is = getInterestState(state);
  if (is.dismissed.includes(interestId)) return "dismissed";
  if (is.following.includes(interestId)) return "following";
  if (is.curious.includes(interestId)) return "curious";
  return "none";
}

export function filterInterests(data, f, state) {
  if (!data || !Array.isArray(data.interests)) return [];
  const q = (f.query || "").trim().toLowerCase();
  const terms = q ? q.split(/\s+/).filter(Boolean) : [];
  const is = getInterestState(state);
  const themeOrder = new Map((data.themes || []).map((t, i) => [t.id, i]));

  const items = data.interests.filter((it) => {
    const status = getInterestStatus(it.id, state);
    if (f.status === "active" && status === "dismissed") return false;
    if (f.status === "following" && status !== "following") return false;
    if (f.status === "curious" && status !== "curious") return false;
    if (f.status === "unmarked" && status !== "none") return false;
    if (f.status === "dismissed" && status !== "dismissed") return false;

    if (f.theme && f.theme !== "all" && it.theme !== f.theme) return false;
    if (f.tone && f.tone !== "all" && !(it.tones || []).includes(f.tone)) return false;
    if (f.format && f.format !== "all" && !(it.formats || []).includes(f.format)) return false;

    if (terms.length > 0) {
      const hay = [
        it.name,
        it.tagline,
        it.summary,
        it.theme,
        ...(it.tones || []),
        ...(it.formats || []),
        ...(it.rabbitHoles || []),
        ...(it.starterPicks || []).map((p) => `${p.title} ${p.note}`),
      ].join(" ").toLowerCase();
      if (!terms.every((t) => hay.includes(t))) return false;
    }
    return true;
  });

  if (f.sort === "alpha") {
    items.sort((a, b) => a.name.localeCompare(b.name));
  } else if (f.sort === "following") {
    const rank = (id) => (is.following.includes(id) ? 0 : is.curious.includes(id) ? 1 : 2);
    items.sort((a, b) => rank(a.id) - rank(b.id) || (b.umbrella ? 1 : 0) - (a.umbrella ? 1 : 0) || a.name.localeCompare(b.name));
  } else {
    items.sort((a, b) => {
      const ta = themeOrder.get(a.theme) ?? 99;
      const tb = themeOrder.get(b.theme) ?? 99;
      if (ta !== tb) return ta - tb;
      if (Boolean(a.umbrella) !== Boolean(b.umbrella)) return a.umbrella ? -1 : 1;
      return 0;
    });
  }
  return items;
}

export function hasActiveInterestFilters(f) {
  const def = createInterestFilters();
  return Object.keys(def).some((k) => k !== "sort" && f[k] !== def[k]);
}

function interestCoverStyle(it, themeMap) {
  const color = themeMap.get(it.theme)?.color || "var(--accent)";
  let n = 11;
  for (const ch of String(it.id)) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  const x = 14 + (n % 60);
  const y = 12 + ((n >>> 6) % 44);
  return `--c:${color};--x:${x}%;--y:${y}%;--x2:${100 - x}%;--y2:${100 - y + 8}%`;
}

export function renderInterestCardHtml(it, themeMap, state) {
  const theme = themeMap.get(it.theme);
  const status = getInterestStatus(it.id, state);
  const is = getInterestState(state);
  const hasNote = Boolean(is.notes[it.id]?.trim());
  const toneLabels = (it.tones || []).slice(0, 3).map((t) => `<span class="badge">${escapeHtml(INTEREST_TONE_LABELS[t] || t)}</span>`).join("");
  const formatSummary = (it.formats || []).slice(0, 3).map((fm) => INTEREST_FORMAT_LABELS[fm] || fm).join(" · ");
  const hobbyCount = (it.relatedHobbies || []).length;

  return `
    <article class="int-card ${it.umbrella ? "is-umbrella" : ""} ${status === "following" ? "is-following" : ""} ${status === "curious" ? "is-curious" : ""} ${status === "dismissed" ? "is-dismissed" : ""}" data-int-open="${escapeHtml(it.id)}" tabindex="0" role="button" aria-label="Open ${escapeHtml(it.name)}">
      <div class="int-card-accent" style="${interestCoverStyle(it, themeMap)}"></div>
      <div class="int-card-body">
        <div class="int-card-meta">
          <span class="int-theme-label">
            <span class="domain-dot" style="background:${theme?.color || "var(--accent)"}"></span>
            ${escapeHtml(theme?.short || it.theme)}
          </span>
          <div class="pill-group" style="gap:4px">
            ${it.umbrella ? '<span class="badge int-badge-umbrella">Umbrella</span>' : ""}
            ${hasNote ? '<span class="badge" title="Has note">Note</span>' : ""}
          </div>
        </div>
        <h3 class="int-card-title">${escapeHtml(it.name)}</h3>
        <p class="int-card-tagline">${escapeHtml(it.tagline)}</p>
        <div class="int-card-tags">${toneLabels}</div>
        <div class="int-card-foot">
          <span class="int-formats">${escapeHtml(formatSummary)}${hobbyCount ? ` · ${hobbyCount} hobb${hobbyCount === 1 ? "y" : "ies"}` : ""}</span>
          <div class="int-card-actions" role="group" aria-label="Track ${escapeHtml(it.name)}">
            <button type="button" class="btn btn-sm ${status === "following" ? "btn-solid" : ""}" data-int-status="following" data-int-id="${escapeHtml(it.id)}" aria-pressed="${status === "following"}" title="Follow topic">Follow</button>
            <button type="button" class="btn btn-sm ${status === "curious" ? "btn-primary" : ""}" data-int-status="curious" data-int-id="${escapeHtml(it.id)}" aria-pressed="${status === "curious"}" title="Save as curious">Curious</button>
            <button type="button" class="icon-btn ${status === "dismissed" ? "" : "dismiss"}" data-int-status="dismissed" data-int-id="${escapeHtml(it.id)}" aria-pressed="${status === "dismissed"}" title="${status === "dismissed" ? "Restore topic" : "Dismiss topic"}" aria-label="${status === "dismissed" ? "Restore" : "Dismiss"} ${escapeHtml(it.name)}">${status === "dismissed" ? "↺" : "✕"}</button>
          </div>
        </div>
      </div>
    </article>`;
}

export function renderInterestsResults(root, data, f, state) {
  if (!root || !data) return;
  const themeMap = new Map((data.themes || []).map((t) => [t.id, t]));
  const items = filterInterests(data, f, state);
  const summaryEl = root.querySelector("[data-int-summary]");
  const gridEl = root.querySelector("[data-int-grid]");
  const emptyEl = root.querySelector("[data-int-empty]");
  const is = getInterestState(state);
  const activeCount = data.interests.length - data.interests.filter((it) => is.dismissed.includes(it.id)).length;

  if (summaryEl) {
    summaryEl.textContent = `Showing ${items.length} of ${activeCount} active topics (${is.following.length} following · ${is.curious.length} curious)`;
  }
  if (gridEl) {
    gridEl.innerHTML = items.map((it) => renderInterestCardHtml(it, themeMap, state)).join("");
  }
  if (emptyEl) {
    emptyEl.classList.toggle("hidden", items.length > 0);
  }
}

export function renderInterestsView(root, data, f, state) {
  if (!root) return;
  if (!data || !Array.isArray(data.interests)) {
    root.innerHTML = `<div class="empty-state">Loading interests catalog...</div>`;
    return;
  }

  const is = getInterestState(state);
  const activeCount = data.interests.filter((it) => !is.dismissed.includes(it.id)).length;
  const allTones = [...new Set(data.interests.flatMap((it) => it.tones || []))].sort();
  const allFormats = [...new Set(data.interests.flatMap((it) => it.formats || []))].sort();
  const activeTheme = f.theme !== "all" ? data.themes.find((t) => t.id === f.theme) : null;

  const themeChips = [
    `<button type="button" class="domain-chip ${f.theme === "all" ? "active" : ""}" data-int-theme="all" aria-pressed="${f.theme === "all"}">All Themes <span class="chip-count tabular">${activeCount}</span></button>`,
    ...data.themes.map((t) => {
      const cnt = data.interests.filter((it) => it.theme === t.id && !is.dismissed.includes(it.id)).length;
      const active = f.theme === t.id;
      return `<button type="button" class="domain-chip ${active ? "active" : ""}" data-int-theme="${escapeHtml(t.id)}" aria-pressed="${active}"><span class="domain-dot" style="background:${t.color}"></span>${escapeHtml(t.short)} <span class="chip-count tabular">${cnt}</span></button>`;
    }),
  ].join("");

  root.innerHTML = `
    <div class="int-wrap">
      <section class="hero int-hero">
        <div class="hero-top">
          <div class="hero-copy">
            <p class="eyebrow">${data.interests.length} topics · ${data.themes.length} themes · passive curiosity</p>
            <h1>An atlas of <span class="accent-em">curious</span> interests.</h1>
            <p class="hero-sub">Topics to read, watch, or listen to—no gear or setup required. Follow favorites, keep quick notes, and jump straight into related active hobbies.</p>
          </div>
          <div class="hero-controls">
            <div class="hero-stats" aria-label="Interest counts">
              <div class="hero-stat"><div class="hero-stat-v tabular">${activeCount}</div><div class="hero-stat-k">Active</div></div>
              <div class="hero-stat"><div class="hero-stat-v tabular">${is.following.length}</div><div class="hero-stat-k">Following</div></div>
              <div class="hero-stat"><div class="hero-stat-v tabular">${is.curious.length}</div><div class="hero-stat-k">Curious</div></div>
            </div>
            <div class="search-wrap hero-search">
              <span class="search-icon" aria-hidden="true">⌕</span>
              <input id="int-search" type="search" value="${escapeHtml(f.query)}" placeholder="Search topics, rabbit holes, or formats..." autocomplete="off" />
              <kbd class="search-hint">/</kbd>
            </div>
          </div>
        </div>
        <div class="domain-strip" role="group" aria-label="Filter interests by theme">${themeChips}</div>
        ${activeTheme ? `<p class="int-theme-desc"><strong>${escapeHtml(activeTheme.name)}:</strong> ${escapeHtml(activeTheme.description)}</p>` : ""}
      </section>

      <section class="int-panel">
        <div class="int-toolbar">
          <select id="int-status" class="select-inline" aria-label="Filter by status">
            ${INTEREST_STATUS_OPTIONS.map((o) => `<option value="${o.id}" ${f.status === o.id ? "selected" : ""}>Status: ${o.label}</option>`).join("")}
          </select>
          <select id="int-tone" class="select-inline" aria-label="Filter by tone">
            <option value="all" ${f.tone === "all" ? "selected" : ""}>Any Tone</option>
            ${allTones.map((t) => `<option value="${escapeHtml(t)}" ${f.tone === t ? "selected" : ""}>${escapeHtml(INTEREST_TONE_LABELS[t] || t)}</option>`).join("")}
          </select>
          <select id="int-format" class="select-inline" aria-label="Filter by format">
            <option value="all" ${f.format === "all" ? "selected" : ""}>Any Format</option>
            ${allFormats.map((fm) => `<option value="${escapeHtml(fm)}" ${f.format === fm ? "selected" : ""}>${escapeHtml(INTEREST_FORMAT_LABELS[fm] || fm)}</option>`).join("")}
          </select>
          <select id="int-sort" class="select-inline" aria-label="Sort interests">
            <option value="curated" ${f.sort === "curated" ? "selected" : ""}>Sort: Curated</option>
            <option value="following" ${f.sort === "following" ? "selected" : ""}>Sort: Following First</option>
            <option value="alpha" ${f.sort === "alpha" ? "selected" : ""}>Sort: A → Z</option>
          </select>
          <div class="pill-group" style="margin-left:auto">
            <button type="button" class="btn btn-sm" data-int-random>Surprise me</button>
            ${hasActiveInterestFilters(f) ? '<button type="button" class="btn btn-sm btn-ghost" data-int-reset>Clear filters</button>' : ""}
          </div>
        </div>
        <div class="dir-summary tabular" data-int-summary></div>
        <div class="int-grid" data-int-grid aria-live="polite"></div>
        <div class="empty-state hidden" data-int-empty>No interests match these filters. Clear a filter or switch status.</div>
      </section>
    </div>`;

  renderInterestsResults(root, data, f, state);
}

export function renderInterestDrawer(interest, data, allHobbies, state) {
  const themeMap = new Map((data?.themes || []).map((t) => [t.id, t]));
  const theme = themeMap.get(interest.theme);
  const status = getInterestStatus(interest.id, state);
  const is = getInterestState(state);
  const noteVal = is.notes[interest.id] || "";

  const header = document.getElementById("drawer-header-content");
  const body = document.getElementById("drawer-body");
  const footer = document.getElementById("drawer-footer");
  if (!header || !body || !footer) return;

  header.innerHTML = `
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:5px;flex-wrap:wrap">
      <span class="domain-dot" style="background:${theme?.color || "var(--accent)"}"></span>
      <span style="font-size:0.78rem;font-weight:600;color:var(--muted)">${escapeHtml(theme?.name || interest.theme)}</span>
      ${interest.umbrella ? '<span class="badge int-badge-umbrella">Umbrella Guide</span>' : ""}
      <span class="badge">${interest.cadence === "news-driven" ? "News-driven" : "Timeless"}</span>
    </div>
    <h2 style="margin:0;font-family:var(--font-display);font-weight:400;font-size:1.72rem;line-height:1.12;letter-spacing:-0.015em">${escapeHtml(interest.name)}</h2>
    <p style="margin:4px 0 0;color:var(--text-secondary);font-size:0.9rem">${escapeHtml(interest.tagline)}</p>`;

  const toneBadges = (interest.tones || []).map((t) => `<span class="badge">${escapeHtml(INTEREST_TONE_LABELS[t] || t)}</span>`).join("");
  const formatBadges = (interest.formats || []).map((fm) => `<span class="badge">${escapeHtml(INTEREST_FORMAT_LABELS[fm] || fm)}</span>`).join("");

  const rabbitHtml = (interest.rabbitHoles || []).map((rh) => `<li>${escapeHtml(rh)}</li>`).join("");

  const picksHtml = (interest.starterPicks || []).map((p) => {
    const url = safeUrl(p.url);
    const fmt = INTEREST_FORMAT_LABELS[p.format] || p.format;
    const titleHtml = url
      ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(p.title)} ↗</a>`
      : `<strong>${escapeHtml(p.title)}</strong>`;
    return `
      <div class="int-pick-row">
        <div class="int-pick-top">
          ${titleHtml}
          <span class="badge">${escapeHtml(fmt)}</span>
        </div>
        ${p.note ? `<p>${escapeHtml(p.note)}</p>` : ""}
      </div>`;
  }).join("");

  const intById = new Map((data?.interests || []).map((x) => [x.id, x]));
  const relInts = (interest.relatedInterests || []).map((id) => intById.get(id)).filter(Boolean);
  const relIntsHtml = relInts.length
    ? `<div class="drawer-section">
        <h3>Related Interests</h3>
        <div class="related-grid">
          ${relInts.map((ri) => {
            const rt = themeMap.get(ri.theme);
            return `<button type="button" class="related-card" data-int-open-rel="${escapeHtml(ri.id)}">
              <strong>${escapeHtml(ri.name)}</strong>
              <span><span class="domain-dot" style="background:${rt?.color || "var(--accent)"};display:inline-block;width:7px;height:7px;margin-right:5px;vertical-align:middle"></span>${escapeHtml(rt?.short || ri.theme)}</span>
            </button>`;
          }).join("")}
        </div>
      </div>`
    : "";

  const hobbyById = new Map((allHobbies || []).map((h) => [h.id, h]));
  const relHobbies = (interest.relatedHobbies || []).map((id) => hobbyById.get(id)).filter(Boolean);
  const relHobbiesHtml = relHobbies.length
    ? `<div class="drawer-section">
        <h3>Try an Active Hobby</h3>
        <div class="related-grid">
          ${relHobbies.map((h) => `<button type="button" class="related-card" data-open-hobby="${escapeHtml(h.id)}">
            <strong>${escapeHtml(h.name)}</strong>
            <span><span class="domain-dot" style="background:${domainColor(h.domain)};display:inline-block;width:7px;height:7px;margin-right:5px;vertical-align:middle"></span>${escapeHtml(h.domain.split(",")[0])} · ${h.setupMinutes}m setup</span>
          </button>`).join("")}
        </div>
      </div>`
    : "";

  body.innerHTML = `
    <div class="drawer-section">
      <div class="pill-group" style="margin-bottom:8px">${toneBadges}</div>
      <p style="margin:0;color:var(--text-secondary);font-size:0.9rem;line-height:1.58">${escapeHtml(interest.summary)}</p>
    </div>

    <div class="drawer-section">
      <h3>Best Formats</h3>
      <div class="pill-group">${formatBadges}</div>
    </div>

    <div class="drawer-section">
      <h3>Rabbit Holes</h3>
      <ul class="int-rabbit-list">${rabbitHtml}</ul>
    </div>

    <div class="drawer-section">
      <h3>Starter Picks</h3>
      <div class="int-picks-list">${picksHtml}</div>
    </div>

    <div class="drawer-section">
      <h3>Your Notes</h3>
      <textarea id="int-note-input" rows="3" placeholder="Jot down a podcast, book, theory, or thread to check out later..." data-int-note-id="${escapeHtml(interest.id)}">${escapeHtml(noteVal)}</textarea>
    </div>

    ${relIntsHtml}
    ${relHobbiesHtml}`;

  footer.innerHTML = `
    <div class="pill-group">
      <button type="button" class="btn btn-sm ${status === "following" ? "btn-solid" : ""}" data-int-status="following" data-int-id="${escapeHtml(interest.id)}" aria-pressed="${status === "following"}">${status === "following" ? "✓ Following" : "Follow"}</button>
      <button type="button" class="btn btn-sm ${status === "curious" ? "btn-primary" : ""}" data-int-status="curious" data-int-id="${escapeHtml(interest.id)}" aria-pressed="${status === "curious"}">${status === "curious" ? "★ Curious" : "Mark Curious"}</button>
    </div>
    <button type="button" class="btn btn-sm ${status === "dismissed" ? "" : "btn-danger"}" data-int-status="dismissed" data-int-id="${escapeHtml(interest.id)}">${status === "dismissed" ? "Restore" : "Dismiss"}</button>`;
}
