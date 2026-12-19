import { escapeHtml, safeUrl, domainColor, SETUP_SHORT, LEARNING_CURVE_LABELS } from "../utils.js";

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
  { id: "active", label: "All" },
  { id: "following", label: "Following" },
  { id: "curious", label: "Curious" },
  { id: "queue", label: "Queue" },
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
    layout: "list",
  };
}

export function getInterestState(state) {
  const raw = state?.interests;
  return {
    following: Array.isArray(raw?.following) ? raw.following : [],
    curious: Array.isArray(raw?.curious) ? raw.curious : [],
    dismissed: Array.isArray(raw?.dismissed) ? raw.dismissed : [],
    notes: raw?.notes && typeof raw.notes === "object" ? raw.notes : {},
    savedLinks: Array.isArray(raw?.savedLinks) ? raw.savedLinks : [],
    ratings: raw?.ratings && typeof raw.ratings === "object" ? raw.ratings : {},
    custom: Array.isArray(raw?.custom) ? raw.custom : [],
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
  return Object.keys(def).some((k) => k !== "sort" && k !== "layout" && f[k] !== def[k]);
}

function renderStatusActions(it, status) {
  const isFollowing = status === "following";
  const isCurious = status === "curious";
  const isDismissed = status === "dismissed";
  if (isDismissed) {
    return `<button type="button" class="btn btn-sm btn-ghost" data-int-status="dismissed" data-int-id="${escapeHtml(it.id)}" aria-pressed="true" title="Restore topic">↺ Restore</button>`;
  }
  return `
    <button type="button" class="icon-btn ${isCurious ? "starred" : ""}" data-int-status="curious" data-int-id="${escapeHtml(it.id)}" aria-pressed="${isCurious}" title="${isCurious ? "Remove Curious" : "Mark Curious"}" aria-label="${isCurious ? "Remove Curious" : "Mark Curious"}: ${escapeHtml(it.name)}">${isCurious ? "★" : "☆"}</button>
    <button type="button" class="int-follow-btn ${isFollowing ? "active" : ""}" data-int-status="following" data-int-id="${escapeHtml(it.id)}" aria-pressed="${isFollowing}" title="${isFollowing ? "Unfollow" : "Follow"}" aria-label="${isFollowing ? "Unfollow" : "Follow"} ${escapeHtml(it.name)}">${isFollowing ? "✓" : "+"}</button>`;
}

export function renderInterestRowHtml(it, themeMap, state, showThemeDot = false) {
  const theme = themeMap.get(it.theme);
  const status = getInterestStatus(it.id, state);
  const is = getInterestState(state);
  const hasNote = Boolean(is.notes[it.id]?.trim());
  const rating = Number(is.ratings[it.id]) || 0;
  const fmtCount = (it.formats || []).length;
  const hobbyCount = (it.relatedHobbies || []).length;
  const metaParts = [];
  if (fmtCount) metaParts.push(`${fmtCount} format${fmtCount === 1 ? "" : "s"}`);
  if (hobbyCount) metaParts.push(`${hobbyCount} hobb${hobbyCount === 1 ? "y" : "ies"}`);

  return `
    <div class="hairline-row int-row ${it.umbrella ? "is-umbrella" : ""} ${status === "following" ? "is-following" : ""} ${status === "curious" ? "is-curious" : ""} ${status === "dismissed" ? "is-dismissed" : ""}" data-int-open="${escapeHtml(it.id)}" tabindex="0" role="button" aria-label="Open ${escapeHtml(it.name)}">
      <div class="hairline-main">
        <div class="hairline-title-line">
          ${showThemeDot ? `<span class="domain-dot" style="background:${theme?.color || "var(--accent)"}"></span>` : ""}
          <span class="hairline-title">${escapeHtml(it.name)}</span>
          ${it.umbrella ? '<span class="micro-badge">Hub</span>' : ""}
          ${it.isCustom ? '<span class="micro-badge">Custom</span>' : ""}
          ${rating ? `<span class="bench-stars tabular">★ ${rating}</span>` : ""}
          ${hasNote ? '<span class="micro-dot" title="Has note" aria-label="Has note"></span>' : ""}
        </div>
        <span class="hairline-sub">${escapeHtml(it.tagline)}</span>
      </div>
      <div class="hairline-right">
        <span class="hairline-meta tabular">${escapeHtml(metaParts.join(" · "))}</span>
        <div class="hairline-actions" role="group" aria-label="Track ${escapeHtml(it.name)}">${renderStatusActions(it, status)}</div>
      </div>
    </div>`;
}

export function renderInterestCardHtml(it, themeMap, state) {
  const theme = themeMap.get(it.theme);
  const status = getInterestStatus(it.id, state);
  const is = getInterestState(state);
  const hasNote = Boolean(is.notes[it.id]?.trim());
  const rating = Number(is.ratings[it.id]) || 0;
  const hobbyCount = (it.relatedHobbies || []).length;
  const fmtCount = (it.formats || []).length;
  const metaParts = [];
  if (fmtCount) metaParts.push(`${fmtCount} format${fmtCount === 1 ? "" : "s"}`);
  if (hobbyCount) metaParts.push(`${hobbyCount} hobb${hobbyCount === 1 ? "y" : "ies"}`);

  return `
    <article class="int-card ${it.umbrella ? "is-umbrella" : ""} ${status === "following" ? "is-following" : ""} ${status === "curious" ? "is-curious" : ""} ${status === "dismissed" ? "is-dismissed" : ""}" data-int-open="${escapeHtml(it.id)}" tabindex="0" role="button" aria-label="Open ${escapeHtml(it.name)}">
      <div class="int-card-top">
        <span class="int-theme-label">
          <span class="domain-dot" style="background:${theme?.color || "var(--accent)"}"></span>
          ${escapeHtml(theme?.short || it.theme)}
          ${it.umbrella ? '<span class="micro-badge">Hub</span>' : ""}
          ${it.isCustom ? '<span class="micro-badge">Custom</span>' : ""}
          ${rating ? `<span class="bench-stars tabular">★ ${rating}</span>` : ""}
          ${hasNote ? '<span class="micro-dot" title="Has note"></span>' : ""}
        </span>
        <div class="hairline-actions" role="group" aria-label="Track ${escapeHtml(it.name)}">${renderStatusActions(it, status)}</div>
      </div>
      <h3 class="int-card-title">${escapeHtml(it.name)}</h3>
      <p class="int-card-tagline">${escapeHtml(it.tagline)}</p>
      <div class="int-card-foot">
        <span class="hairline-meta tabular">${escapeHtml(metaParts.join(" · "))}</span>
      </div>
    </article>`;
}

export function renderInterestsResults(root, data, f, state) {
  if (!root || !data) return;
  const themeMap = new Map((data.themes || []).map((t) => [t.id, t]));
  const intById = new Map((data.interests || []).map((x) => [x.id, x]));
  const summaryEl = root.querySelector("[data-int-summary]");
  const gridEl = root.querySelector("[data-int-grid]");
  const emptyEl = root.querySelector("[data-int-empty]");
  const is = getInterestState(state);

  if (f.status === "queue") {
    const q = (f.query || "").trim().toLowerCase();
    const links = is.savedLinks.filter((l) => {
      if (f.format && f.format !== "all" && l.format !== f.format) return false;
      const parent = intById.get(l.interestId);
      if (f.theme && f.theme !== "all" && parent?.theme !== f.theme) return false;
      if (q) {
        const hay = `${l.title} ${l.format} ${parent?.name || ""}`.toLowerCase();
        if (!q.split(/\s+/).filter(Boolean).every((t) => hay.includes(t))) return false;
      }
      return true;
    }).sort((a, b) => Number(a.done) - Number(b.done));

    const openCount = links.filter((l) => !l.done).length;
    const doneCount = links.filter((l) => l.done).length;
    if (summaryEl) summaryEl.textContent = `${openCount} to check out · ${doneCount} done`;
    if (gridEl) {
      gridEl.className = "int-queue-wrap";
      const bulkBar = links.length
        ? `<div class="int-queue-bar">
            <span class="hairline-meta tabular">${openCount} to check out · ${doneCount} done</span>
            <div class="pill-group">
              ${openCount > 0 ? '<button type="button" class="btn btn-sm" data-int-queue-mark-all>Mark all done</button>' : ""}
              ${doneCount > 0 ? '<button type="button" class="btn btn-sm btn-ghost" data-int-queue-clear-done>Clear done</button>' : ""}
              <button type="button" class="btn btn-sm btn-ghost" data-int-queue-export-md>Copy Markdown</button>
            </div>
          </div>`
        : "";
      const rowsHtml = links.map((l) => {
        const parent = intById.get(l.interestId);
        const pt = parent ? themeMap.get(parent.theme) : null;
        const url = safeUrl(l.url);
        const fmt = INTEREST_FORMAT_LABELS[l.format] || l.format;
        const titleHtml = url
          ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" class="hairline-title ${l.done ? "is-done-link" : ""}">${escapeHtml(l.title)} ↗</a>`
          : `<span class="hairline-title ${l.done ? "is-done-link" : ""}">${escapeHtml(l.title)}</span>`;
        return `
          <div class="hairline-row int-queue-row ${l.done ? "is-done" : ""}">
            <div class="hairline-main">
              <div class="hairline-title-line">
                ${titleHtml}
                <span class="badge">${escapeHtml(fmt)}</span>
              </div>
              ${parent ? `<button type="button" class="int-queue-parent" data-int-open="${escapeHtml(parent.id)}"><span class="domain-dot" style="background:${pt?.color || "var(--accent)"}"></span>${escapeHtml(parent.name)}</button>` : ""}
            </div>
            <div class="hairline-right">
              <button type="button" class="btn btn-sm ${l.done ? "btn-ok" : ""}" data-int-link-done="${escapeHtml(l.id)}" aria-pressed="${l.done}">${l.done ? "✓ Done" : "Mark done"}</button>
              <button type="button" class="icon-btn dismiss" data-int-link-remove="${escapeHtml(l.id)}" title="Remove from queue" aria-label="Remove from queue">✕</button>
            </div>
          </div>`;
      }).join("");
      gridEl.innerHTML = `${bulkBar}<div class="hairline-list int-queue-list">${rowsHtml}</div>`;
    }
    if (emptyEl) {
      emptyEl.textContent = is.savedLinks.length
        ? "No saved links match these filters."
        : "Your reading & watch queue is empty. Open any interest and bookmark a Starter Pick.";
      emptyEl.classList.toggle("hidden", links.length > 0);
    }
    return;
  }

  const items = filterInterests(data, f, state);
  const layout = f.layout === "grid" ? "grid" : "list";

  if (summaryEl) {
    summaryEl.textContent = `${is.following.length} following · ${is.curious.length} curious · ${is.savedLinks.length} saved`;
  }
  if (gridEl) {
    if (layout === "grid") {
      gridEl.className = "int-grid";
      gridEl.innerHTML = items.map((it) => renderInterestCardHtml(it, themeMap, state)).join("");
    } else if (f.sort === "curated" && f.theme === "all") {
      gridEl.className = "int-groups";
      const groups = new Map();
      for (const it of items) {
        if (!groups.has(it.theme)) groups.set(it.theme, []);
        groups.get(it.theme).push(it);
      }
      gridEl.innerHTML = [...groups.entries()].map(([tid, list]) => {
        const theme = themeMap.get(tid);
        return `
          <section class="int-group">
            <div class="hairline-group-head">
              <span class="domain-dot" style="background:${theme?.color || "var(--accent)"}"></span>
              <h3>${escapeHtml(theme?.name || tid)}</h3>
            </div>
            <div class="hairline-list">
              ${list.map((it) => renderInterestRowHtml(it, themeMap, state, false)).join("")}
            </div>
          </section>`;
      }).join("");
    } else {
      gridEl.className = "hairline-list";
      gridEl.innerHTML = items.map((it) => renderInterestRowHtml(it, themeMap, state, f.theme === "all")).join("");
    }
  }
  if (emptyEl) {
    emptyEl.textContent = "No interests match these filters. Clear a filter or switch status.";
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
  const dismissedSet = new Set(is.dismissed);
  const activeCount = data.interests.filter((it) => !dismissedSet.has(it.id)).length;
  const allTones = [...new Set(data.interests.flatMap((it) => it.tones || []))].sort();
  const allFormats = [...new Set(data.interests.flatMap((it) => it.formats || []))].sort();
  const activeTheme = f.theme !== "all" ? data.themes.find((t) => t.id === f.theme) : null;
  const layout = f.layout === "grid" ? "grid" : "list";

  const statusCounts = {
    active: activeCount,
    following: is.following.length,
    curious: is.curious.length,
    queue: is.savedLinks.filter((l) => !l.done).length,
    dismissed: is.dismissed.length,
  };

  const themeChips = [
    `<button type="button" class="chip ${f.theme === "all" ? "active" : ""}" data-int-theme="all" aria-pressed="${f.theme === "all"}">All</button>`,
    ...data.themes.map((t) => {
      const active = f.theme === t.id;
      return `<button type="button" class="chip ${active ? "active" : ""}" data-int-theme="${escapeHtml(t.id)}" aria-pressed="${active}"><span class="domain-dot" style="background:${t.color}"></span>${escapeHtml(t.short)}</button>`;
    }),
  ].join("");

  const statusTabs = INTEREST_STATUS_OPTIONS.map((o) => {
    const active = f.status === o.id;
    const cnt = statusCounts[o.id] ?? 0;
    return `<button type="button" class="seg-btn ${active ? "active" : ""}" data-int-status-tab="${o.id}" aria-pressed="${active}">${o.label}${o.id !== "active" && cnt ? ` <span class="tabular" style="opacity:.65">${cnt}</span>` : ""}</button>`;
  }).join("");

  root.innerHTML = `
    <div class="int-wrap">
      <header class="view-bar">
        <div class="view-bar-title">
          <h1>Interests</h1>
          <span class="view-bar-meta">Passive curiosity &amp; rabbit holes</span>
        </div>
        <div class="view-bar-actions">
          <div class="search-wrap view-search">
            <span class="search-icon" aria-hidden="true">⌕</span>
            <input id="int-search" type="search" value="${escapeHtml(f.query)}" placeholder="Search topics or rabbit holes…" autocomplete="off" />
            <kbd class="search-hint">/</kbd>
          </div>
          <button type="button" class="btn btn-sm" data-int-random>Surprise me</button>
          <button type="button" class="btn btn-sm btn-ghost" data-int-export-md title="Copy followed & curious interests as Markdown">Copy</button>
          <button type="button" class="btn btn-sm btn-primary" data-int-new>+ New</button>
        </div>
      </header>

      <div class="int-strip-row" role="group" aria-label="Filter interests by theme">${themeChips}</div>
      ${activeTheme ? `<p class="int-theme-desc">${escapeHtml(activeTheme.description)}</p>` : ""}

      <div class="int-toolbar">
        <div class="segmented" role="group" aria-label="Filter by status">${statusTabs}</div>
        <div class="int-toolbar-right">
          <select id="int-tone" class="select-inline select-compact" aria-label="Filter by tone">
            <option value="all" ${f.tone === "all" ? "selected" : ""}>Tone: Any</option>
            ${allTones.map((t) => `<option value="${escapeHtml(t)}" ${f.tone === t ? "selected" : ""}>${escapeHtml(INTEREST_TONE_LABELS[t] || t)}</option>`).join("")}
          </select>
          <select id="int-format" class="select-inline select-compact" aria-label="Filter by format">
            <option value="all" ${f.format === "all" ? "selected" : ""}>Format: Any</option>
            ${allFormats.map((fm) => `<option value="${escapeHtml(fm)}" ${f.format === fm ? "selected" : ""}>${escapeHtml(INTEREST_FORMAT_LABELS[fm] || fm)}</option>`).join("")}
          </select>
          <select id="int-sort" class="select-inline select-compact" aria-label="Sort interests">
            <option value="curated" ${f.sort === "curated" ? "selected" : ""}>Sort: Curated</option>
            <option value="following" ${f.sort === "following" ? "selected" : ""}>Sort: Saved first</option>
            <option value="alpha" ${f.sort === "alpha" ? "selected" : ""}>Sort: A → Z</option>
          </select>
          <div class="segmented" role="group" aria-label="Interests layout">
            <button type="button" class="seg-btn ${layout === "list" ? "active" : ""}" data-int-layout="list" aria-pressed="${layout === "list"}">List</button>
            <button type="button" class="seg-btn ${layout === "grid" ? "active" : ""}" data-int-layout="grid" aria-pressed="${layout === "grid"}">Grid</button>
          </div>
          ${hasActiveInterestFilters(f) ? '<button type="button" class="btn btn-sm btn-ghost" data-int-reset>Reset</button>' : ""}
        </div>
      </div>

      <span class="sr-only" data-int-summary></span>
      <div data-int-grid aria-live="polite"></div>
      <div class="empty-state hidden" data-int-empty>No interests match these filters. Clear a filter or switch status.</div>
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
      ${interest.umbrella ? '<span class="micro-badge">Hub Guide</span>' : ""}
      <span class="badge">${interest.cadence === "news-driven" ? "News-driven" : "Timeless"}</span>
    </div>
    <h2 style="margin:0;font-family:var(--font-display);font-weight:400;font-size:1.68rem;line-height:1.12;letter-spacing:-0.015em">${escapeHtml(interest.name)}</h2>
    <p style="margin:4px 0 0;color:var(--text-secondary);font-size:0.9rem">${escapeHtml(interest.tagline)}</p>`;

  const toneBadges = (interest.tones || []).map((t) => `<span class="badge">${escapeHtml(INTEREST_TONE_LABELS[t] || t)}</span>`).join("");
  const formatBadges = (interest.formats || []).map((fm) => `<span class="badge">${escapeHtml(INTEREST_FORMAT_LABELS[fm] || fm)}</span>`).join("");

  const rabbitHtml = (interest.rabbitHoles || []).map((rh) => `<li>${escapeHtml(rh)}</li>`).join("");

  const savedUrls = new Set(is.savedLinks.filter((l) => l.interestId === interest.id).map((l) => l.url));
  const picksHtml = (interest.starterPicks || []).map((p) => {
    const url = safeUrl(p.url);
    const fmt = INTEREST_FORMAT_LABELS[p.format] || p.format;
    const isSaved = Boolean(url && savedUrls.has(url));
    const titleHtml = url
      ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(p.title)} ↗</a>`
      : `<strong>${escapeHtml(p.title)}</strong>`;
    const saveBtnHtml = url
      ? `<button type="button" class="btn btn-sm ${isSaved ? "btn-primary" : "btn-ghost"}" data-int-save-pick="${escapeHtml(interest.id)}" data-pick-title="${escapeHtml(p.title)}" data-pick-url="${escapeHtml(url)}" data-pick-format="${escapeHtml(p.format || "article")}" aria-pressed="${isSaved}" title="${isSaved ? "Remove from queue" : "Save to queue"}">${isSaved ? "✓ Queued" : "+ Queue"}</button>`
      : "";
    return `
      <div class="int-pick-row">
        <div class="int-pick-top">
          ${titleHtml}
          <div class="int-pick-actions">
            <span class="badge">${escapeHtml(fmt)}</span>
            ${saveBtnHtml}
          </div>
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
            <span><span class="domain-dot" style="background:${domainColor(h.domain)};display:inline-block;width:7px;height:7px;margin-right:5px;vertical-align:middle"></span>${escapeHtml(h.domain.split(",")[0])}${h.setup && h.setup !== "quick" ? ` · ${escapeHtml(SETUP_SHORT[h.setup] || h.setup)}` : (h.learningCurve ? ` · ${escapeHtml(LEARNING_CURVE_LABELS[h.learningCurve] || h.learningCurve)} start` : "")}</span>
          </button>`).join("")}
        </div>
      </div>`
    : "";

  const rating = Number(is.ratings[interest.id]) || 0;
  const intStarsHtml = [1, 2, 3, 4, 5].map((n) => `<button type="button" class="star-btn ${n <= rating ? "filled" : ""}" data-int-rate="${n}" title="Rate ${n}/5" aria-label="Rate ${n} stars">★</button>`).join("");

  body.innerHTML = `
    <div class="drawer-section">
      <div class="pill-group" style="margin-bottom:6px">${toneBadges}${interest.isCustom ? '<span class="micro-badge">Custom</span>' : ""}</div>
      <p style="margin:0;color:var(--text-secondary);font-size:0.9rem;line-height:1.58">${escapeHtml(interest.summary)}</p>
    </div>

    ${formatBadges ? `<div class="drawer-section"><h3>Best Formats</h3><div class="pill-group">${formatBadges}</div></div>` : ""}

    ${rabbitHtml ? `<div class="drawer-section"><h3>Rabbit Holes</h3><ul class="int-rabbit-list">${rabbitHtml}</ul></div>` : ""}

    ${picksHtml ? `<div class="drawer-section"><h3>Starter Picks</h3><div class="int-picks-list">${picksHtml}</div></div>` : ""}

    <div class="drawer-section">
      <h3>Interest Rating &amp; Notes</h3>
      <div class="rating-row">${intStarsHtml}<span style="font-size:0.78rem;color:var(--muted);margin-left:6px">${rating ? `${rating}/5` : "Unrated"}</span></div>
      <textarea id="int-note-input" rows="3" placeholder="Jot down a podcast, book, theory, or thread to check out later..." data-int-note-id="${escapeHtml(interest.id)}">${escapeHtml(noteVal)}</textarea>
    </div>

    ${relIntsHtml}
    ${relHobbiesHtml}`;

  footer.innerHTML = `
    <div class="pill-group">
      <button type="button" class="btn btn-sm ${status === "following" ? "btn-solid" : ""}" data-int-status="following" data-int-id="${escapeHtml(interest.id)}" aria-pressed="${status === "following"}">${status === "following" ? "✓ Following" : "+ Follow"}</button>
      <button type="button" class="btn btn-sm ${status === "curious" ? "btn-primary" : ""}" data-int-status="curious" data-int-id="${escapeHtml(interest.id)}" aria-pressed="${status === "curious"}">${status === "curious" ? "★ Curious" : "☆ Curious"}</button>
    </div>
    <div class="pill-group">
      ${interest.isCustom ? `<button type="button" class="btn btn-sm btn-danger" data-int-delete-custom="${escapeHtml(interest.id)}">Delete</button>` : ""}
      <button type="button" class="btn btn-sm ${status === "dismissed" ? "" : "btn-danger"}" data-int-status="dismissed" data-int-id="${escapeHtml(interest.id)}">${status === "dismissed" ? "Restore" : "Dismiss"}</button>
    </div>`;
}
