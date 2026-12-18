import { escapeHtml } from "../utils.js";

export const DIRECTORY_PAGE_SIZE = 48;

export function createDirectoryFilters() {
  return { query: "", cats: [], tier: null, persona: null, sort: "az", layout: "list", limit: DIRECTORY_PAGE_SIZE };
}

export function formatUsd(usd) {
  const n = Number(usd) || 0;
  return n <= 0 ? "Free" : `$${n.toLocaleString("en-US")}`;
}

/** Maps a USD startup cost onto the Atlas cost tiers (low < 30, moderate 30–150, high 150+). */
export function directoryCostToAtlasTier(usd) {
  const n = Number(usd) || 0;
  if (n <= 0) return "free";
  if (n < 30) return "low";
  if (n < 150) return "moderate";
  return "high";
}

export function safeSubreddit(sub) {
  return /^r\/[A-Za-z0-9_]{2,40}$/.test(String(sub)) ? String(sub) : "";
}

export function filterDirectory(dir, f) {
  const q = (f.query || "").trim().toLowerCase();
  const cats = new Set(f.cats || []);
  let items = dir.hobbies.filter((h) => {
    if (cats.size && !cats.has(h.cat)) return false;
    if (f.tier && h.tier !== f.tier) return false;
    if (q && !h.name.toLowerCase().includes(q)) return false;
    return true;
  });
  const sorters = {
    az: (a, b) => a.name.localeCompare(b.name),
    cheap: (a, b) => a.usd - b.usd || a.name.localeCompare(b.name),
    pricey: (a, b) => b.usd - a.usd || a.name.localeCompare(b.name),
  };
  if (f.sort === "shuffle") {
    // Deterministic per-session shuffle so re-renders do not reorder results.
    const seed = Number(f.seed) || 1;
    const rank = (name) => {
      let n = seed;
      for (const ch of name) n = (Math.imul(n, 31) + ch.charCodeAt(0)) >>> 0;
      return n;
    };
    items = [...items].sort((a, b) => rank(a.name) - rank(b.name));
  } else {
    items = [...items].sort(sorters[f.sort] || sorters.az);
  }
  return items;
}

/** Builds a custom-hobby record (same shape main.js saves from the Add form) from a directory entry. */
export function directoryToCustomHobby(entry, dir, id = `custom-${Date.now()}`) {
  const cat = dir.categories.find((c) => c.id === entry.cat);
  const costTier = directoryCostToAtlasTier(entry.usd);
  const subs = (entry.subs || []).map(safeSubreddit).filter(Boolean);
  const catName = cat ? cat.name : "Hobby";
  const firstSteps = [];
  if (entry.tip) firstSteps.push(`Budget tip: ${entry.tip}`);
  if (entry.channels && entry.channels.length) {
    firstSteps.push(`Look up beginner videos from ${entry.channels.join(", ")}.`);
  } else {
    firstSteps.push(`Search for a beginner video or guide to ${entry.name}.`);
  }
  firstSteps.push("Write down the 3 cheapest ways to try it this week.");
  if (firstSteps.length < 3) firstSteps.push("Decide whether to shortlist or dismiss it.");

  return {
    id,
    name: entry.name,
    tagline: `${catName} · about ${formatUsd(entry.usd).toLowerCase() === "free" ? "$0" : formatUsd(entry.usd)} to start`,
    domain: cat ? cat.domain : "Making, Fixing & Craft",
    setting: cat ? cat.setting : "indoors",
    social: "either",
    cost: costTier,
    setupMinutes: costTier === "free" ? 5 : 15,
    sessionMinutes: [15, 60],
    commitment: "light",
    energy: cat && cat.id === "sport" ? "high" : "low",
    mentalLoad: "medium",
    skillCeiling: "deep",
    tags: ["directory", ...(cat ? [cat.id] : [])],
    summary: `${entry.name} is listed under ${catName} in the hobby directory. Typical startup cost is ${formatUsd(entry.usd)}. ${cat ? cat.description : ""}`.trim(),
    firstTenMinutes: firstSteps,
    gear: ["Check starter kit"],
    resources: subs.map((s) => ({ label: s, url: `https://www.reddit.com/${s}/` })),
    related: [],
    source: "directory",
  };
}

function personaPanelHtml(dir, personaName) {
  const p = dir.personas.find((x) => x.name === personaName);
  if (!p) return "";
  const catNames = p.categories
    .map((id) => dir.categories.find((c) => c.id === id)?.name)
    .filter(Boolean)
    .join(" · ");
  return `<div class="dir-persona-panel" role="status">
    <div class="dir-persona-head">
      <strong>${escapeHtml(p.name)}</strong>
      <span class="dir-persona-cats">${escapeHtml(catNames)}</span>
    </div>
    <p><span class="dir-persona-k">Drive</span> ${escapeHtml(p.drive)}</p>
    <p><span class="dir-persona-k">As a kid</span> ${escapeHtml(p.childhood)}${p.counterweight ? ` · <span class="dir-persona-k" style="min-width:0;margin-left:6px">Offsets</span> ${escapeHtml(p.counterweight)}` : ""}</p>
    <p><span class="dir-persona-k">Gives</span> ${escapeHtml(p.gives)}</p>
  </div>`;
}

function costBarsHtml(dir, items, activeTier) {
  // Distribution of the current (category/search-filtered) results across tiers, ignoring the tier filter itself.
  const counts = new Map(dir.tiers.map((t) => [t.id, 0]));
  for (const h of items) counts.set(h.tier, (counts.get(h.tier) || 0) + 1);
  const max = Math.max(1, ...counts.values());
  return dir.tiers.map((t) => {
    const n = counts.get(t.id) || 0;
    const pct = Math.round((n / max) * 100);
    return `<button type="button" class="dir-bar ${activeTier === t.id ? "active" : ""}" data-dir-tier="${escapeHtml(t.id)}" aria-pressed="${activeTier === t.id}" title="${n} hobbies · ${escapeHtml(t.label)}">
      <span class="dir-bar-row">
        <span class="dir-bar-l">${escapeHtml(t.label)}</span>
        <span class="dir-bar-n tabular">${n}</span>
      </span>
      <span class="dir-bar-track"><span class="dir-bar-fill" style="width:${Math.max(pct, n ? 4 : 0)}%"></span></span>
    </button>`;
  }).join("");
}

function entryActionHtml(entry, ownedNames) {
  const inAtlas = entry.atlasId || ownedNames.has(entry.name.toLowerCase());
  if (entry.atlasId) return `<button type="button" class="btn btn-sm" data-dir-open="${escapeHtml(entry.atlasId)}">Open</button>`;
  if (inAtlas) return `<span class="badge badge-free">In Atlas ✓</span>`;
  return `<button type="button" class="btn btn-sm btn-primary" data-dir-add="${escapeHtml(entry.name)}">+ Add</button>`;
}

function rowHtml(entry, dir, ownedNames) {
  const cat = dir.categories.find((c) => c.id === entry.cat);
  const subs = (entry.subs || []).map(safeSubreddit).filter(Boolean).slice(0, 2);
  const subsHtml = subs.length
    ? `<span class="dir-subs-inline">${subs.map((s) => `<a href="https://www.reddit.com/${s}/" target="_blank" rel="noopener noreferrer">${escapeHtml(s)}</a>`).join("")}</span>`
    : "";
  return `<div class="hairline-row dir-row">
    <div class="hairline-main">
      <div class="hairline-title-line">
        <span class="domain-dot" style="background:${cat ? cat.color : "var(--accent)"}"></span>
        <span class="hairline-title">${escapeHtml(entry.name)}</span>
        <span class="dir-row-cat">${escapeHtml(cat ? cat.name : "")}</span>
        ${subsHtml}
      </div>
      ${entry.tip ? `<span class="hairline-sub">${escapeHtml(entry.tip)}</span>` : ""}
    </div>
    <div class="hairline-right">
      <span class="badge ${entry.usd <= 0 ? "badge-free" : ""} tabular">${escapeHtml(formatUsd(entry.usd))}</span>
      <div class="hairline-actions">${entryActionHtml(entry, ownedNames)}</div>
    </div>
  </div>`;
}

function cardHtml(entry, dir, ownedNames) {
  const cat = dir.categories.find((c) => c.id === entry.cat);
  const subs = (entry.subs || []).map(safeSubreddit).filter(Boolean).slice(0, 2);
  const subsHtml = subs.length
    ? `<div class="dir-subs">${subs.map((s) => `<a href="https://www.reddit.com/${s}/" target="_blank" rel="noopener noreferrer">${escapeHtml(s)}</a>`).join("")}</div>`
    : "";
  const tipHtml = entry.tip ? `<p class="dir-tip">${escapeHtml(entry.tip)}</p>` : "";
  return `<article class="dir-card" style="--c:${cat ? cat.color : "var(--accent)"}">
    <div class="dir-card-top">
      <h3 class="dir-card-title">${escapeHtml(entry.name)}</h3>
      <span class="badge ${entry.usd <= 0 ? "badge-free" : ""} tabular">${escapeHtml(formatUsd(entry.usd))}</span>
    </div>
    <div class="dir-card-cat"><span class="domain-dot" style="background:${cat ? cat.color : "var(--accent)"}"></span>${escapeHtml(cat ? cat.name : "")}</div>
    ${tipHtml}
    ${subsHtml}
    <div class="dir-card-actions">${entryActionHtml(entry, ownedNames)}</div>
  </article>`;
}

export function renderDirectoryResults(container, dir, filters, state) {
  if (!container) return;
  const items = filterDirectory(dir, filters);
  const shown = items.slice(0, filters.limit);
  const ownedNames = new Set((state.custom || []).map((c) => String(c.name || "").trim().toLowerCase()));
  const layout = filters.layout === "grid" ? "grid" : "list";
  const bars = container.querySelector("[data-dir-bars]");
  if (bars) {
    const barItems = filterDirectory(dir, { ...filters, tier: null });
    bars.innerHTML = costBarsHtml(dir, barItems, filters.tier);
  }
  const summary = container.querySelector("[data-dir-summary]");
  if (summary) summary.textContent = `Showing ${shown.length} of ${items.length} hobbies`;
  const grid = container.querySelector("[data-dir-grid]");
  if (grid) {
    if (!shown.length) {
      grid.className = "";
      grid.innerHTML = `<div class="empty-state">No hobbies match. Try a different search or clear a filter.</div>`;
    } else if (layout === "grid") {
      grid.className = "dir-grid";
      grid.innerHTML = shown.map((e) => cardHtml(e, dir, ownedNames)).join("");
    } else {
      grid.className = "hairline-list";
      grid.innerHTML = shown.map((e) => rowHtml(e, dir, ownedNames)).join("");
    }
  }
  const more = container.querySelector("[data-dir-more-wrap]");
  if (more) {
    more.innerHTML = items.length > shown.length
      ? `<button type="button" class="btn btn-sm" data-dir-more>Show ${Math.min(DIRECTORY_PAGE_SIZE, items.length - shown.length)} more</button>`
      : "";
  }
}

export function renderDirectoryView(container, dir, filters, state) {
  if (!dir) {
    container.innerHTML = `<div class="empty-state">Loading the directory…</div>`;
    return;
  }
  const s = dir.stats;
  const layout = filters.layout === "grid" ? "grid" : "list";
  const personaChips = dir.personas.map((p) =>
    `<button type="button" class="chip ${filters.persona === p.name ? "active" : ""}" data-dir-persona="${escapeHtml(p.name)}">${escapeHtml(p.name.replace(/^The /, ""))}</button>`
  ).join("");
  const catChips = dir.categories.map((c) =>
    `<button type="button" class="chip ${filters.cats.includes(c.id) ? "active" : ""}" data-dir-cat="${escapeHtml(c.id)}" title="${escapeHtml(c.description)}"><span class="domain-dot" style="background:${c.color}"></span>${escapeHtml(c.name)} <span class="tabular" style="opacity:.65">${c.count}</span></button>`
  ).join("");
  // Cost bars reflect every filter except tier so they stay useful as a selector.
  const barItems = filterDirectory(dir, { ...filters, tier: null });
  const sortOpts = [["az", "A → Z"], ["cheap", "Cheapest"], ["pricey", "Priciest"], ["shuffle", "Shuffled"]]
    .map(([v, l]) => `<option value="${v}" ${filters.sort === v ? "selected" : ""}>Sort: ${l}</option>`).join("");
  const hasFilters = Boolean(filters.query || filters.cats.length || filters.tier || filters.persona);

  container.innerHTML = `<div class="dir-wrap">
    <header class="view-bar">
      <div class="view-bar-title">
        <h1>Directory</h1>
        <span class="view-bar-meta tabular">${s.count} hobbies · ${s.free} free · $${s.medianUsd} median · $${Math.round(s.meanUsd)} mean</span>
      </div>
      <div class="view-bar-actions">
        <div class="search-wrap view-search">
          <span class="search-icon" aria-hidden="true">⌕</span>
          <input id="dir-search" type="search" placeholder="Search ${s.count} hobbies…" value="${escapeHtml(filters.query)}" autocomplete="off" aria-label="Search the directory" />
          <kbd class="search-hint">/</kbd>
        </div>
        <button type="button" class="btn btn-sm" data-dir-random title="Jump to a random hobby from these results">Surprise me</button>
      </div>
    </header>

    <div class="dir-filter-block">
      <div class="dir-chips-row">
        <span class="dir-row-label">Personas</span>
        <div class="dir-chips" aria-label="Hobby personas">${personaChips}</div>
      </div>
      ${personaPanelHtml(dir, filters.persona)}
      <div class="dir-chips-row">
        <span class="dir-row-label">Categories</span>
        <div class="dir-chips" aria-label="Categories">${catChips}</div>
      </div>
    </div>

    <div class="dir-cost" aria-label="Startup cost">
      <div class="dir-bars" data-dir-bars>${costBarsHtml(dir, barItems, filters.tier)}</div>
    </div>

    <div class="dir-toolbar">
      <span class="dir-summary tabular" data-dir-summary></span>
      <div class="dir-toolbar-right">
        <select id="dir-sort" class="select-inline select-compact" aria-label="Sort directory">${sortOpts}</select>
        <div class="segmented" role="group" aria-label="Directory layout">
          <button type="button" class="seg-btn ${layout === "list" ? "active" : ""}" data-dir-layout="list" aria-pressed="${layout === "list"}">List</button>
          <button type="button" class="seg-btn ${layout === "grid" ? "active" : ""}" data-dir-layout="grid" aria-pressed="${layout === "grid"}">Grid</button>
        </div>
        ${hasFilters ? '<button type="button" class="btn btn-sm btn-ghost" data-dir-reset>Reset</button>' : ""}
      </div>
    </div>

    <div id="dir-results" data-dir-results>
      <div data-dir-grid></div>
      <div class="dir-more" data-dir-more-wrap></div>
    </div>
    <p class="photo-note">Costs are approximate USD starting guides. Hobbies added to your Atlas get editable default details.</p>
  </div>`;
  renderDirectoryResults(container, dir, filters, state);
}
