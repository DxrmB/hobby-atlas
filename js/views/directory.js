import { escapeHtml } from "../utils.js";

export const DIRECTORY_PAGE_SIZE = 48;

export function createDirectoryFilters() {
  return { query: "", cats: [], tier: null, persona: null, sort: "az", limit: DIRECTORY_PAGE_SIZE };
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
    <strong>${escapeHtml(p.name)}</strong>
    <p><span class="dir-persona-k">Drive</span> ${escapeHtml(p.drive)}</p>
    <p><span class="dir-persona-k">As a kid</span> ${escapeHtml(p.childhood)}</p>
    ${p.counterweight ? `<p><span class="dir-persona-k">Offsets</span> ${escapeHtml(p.counterweight)}</p>` : ""}
    <p><span class="dir-persona-k">Gives you</span> ${escapeHtml(p.gives)}</p>
    <p class="dir-persona-cats">Showing: ${escapeHtml(catNames)}</p>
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
      <span class="dir-bar-n tabular">${n}</span>
      <span class="dir-bar-track"><span class="dir-bar-fill" style="height:${Math.max(pct, n ? 4 : 0)}%"></span></span>
      <span class="dir-bar-l">${escapeHtml(t.label)}</span>
    </button>`;
  }).join("");
}

function cardHtml(entry, dir, ownedNames) {
  const cat = dir.categories.find((c) => c.id === entry.cat);
  const inAtlas = entry.atlasId || ownedNames.has(entry.name.toLowerCase());
  const subs = (entry.subs || []).map(safeSubreddit).filter(Boolean).slice(0, 2);
  const subsHtml = subs.length
    ? `<div class="dir-subs">${subs.map((s) => `<a href="https://www.reddit.com/${s}/" target="_blank" rel="noopener noreferrer">${escapeHtml(s)}</a>`).join("")}</div>`
    : "";
  const tipHtml = entry.tip ? `<p class="dir-tip">${escapeHtml(entry.tip)}</p>` : "";
  let action;
  if (entry.atlasId) action = `<button type="button" class="btn btn-sm" data-dir-open="${escapeHtml(entry.atlasId)}">Open in Atlas</button>`;
  else if (inAtlas) action = `<span class="badge badge-free">In your Atlas ✓</span>`;
  else action = `<button type="button" class="btn btn-sm btn-primary" data-dir-add="${escapeHtml(entry.name)}">+ Add to Atlas</button>`;
  return `<article class="dir-card" style="--c:${cat ? cat.color : "var(--accent)"}">
    <div class="dir-card-top">
      <h3 class="dir-card-title">${escapeHtml(entry.name)}</h3>
      <span class="badge ${entry.usd <= 0 ? "badge-free" : ""} tabular">${escapeHtml(formatUsd(entry.usd))}</span>
    </div>
    <div class="dir-card-cat"><span class="domain-dot" style="background:${cat ? cat.color : "var(--accent)"}"></span>${escapeHtml(cat ? cat.name : "")}</div>
    ${tipHtml}
    ${subsHtml}
    <div class="dir-card-actions">${action}</div>
  </article>`;
}

export function renderDirectoryResults(container, dir, filters, state) {
  if (!container) return;
  const items = filterDirectory(dir, filters);
  const shown = items.slice(0, filters.limit);
  const ownedNames = new Set((state.custom || []).map((c) => String(c.name || "").trim().toLowerCase()));
  const bars = container.querySelector("[data-dir-bars]");
  if (bars) {
    const barItems = filterDirectory(dir, { ...filters, tier: null });
    bars.innerHTML = costBarsHtml(dir, barItems, filters.tier);
  }
  const summary = container.querySelector("[data-dir-summary]");
  if (summary) summary.textContent = `Showing ${shown.length} of ${items.length} hobbies`;
  const grid = container.querySelector("[data-dir-grid]");
  if (grid) {
    grid.innerHTML = shown.length
      ? shown.map((e) => cardHtml(e, dir, ownedNames)).join("")
      : `<div class="empty-state">No hobbies match. Try a different search or clear a filter.</div>`;
  }
  const more = container.querySelector("[data-dir-more-wrap]");
  if (more) {
    more.innerHTML = items.length > shown.length
      ? `<button type="button" class="btn" data-dir-more>Show ${Math.min(DIRECTORY_PAGE_SIZE, items.length - shown.length)} more</button>`
      : "";
  }
}

export function renderDirectoryView(container, dir, filters, state) {
  if (!dir) {
    container.innerHTML = `<div class="empty-state">Loading the directory…</div>`;
    return;
  }
  const s = dir.stats;
  const personaChips = dir.personas.map((p) =>
    `<button type="button" class="chip ${filters.persona === p.name ? "active" : ""}" data-dir-persona="${escapeHtml(p.name)}">${escapeHtml(p.name.replace(/^The /, ""))}</button>`
  ).join("");
  const catChips = dir.categories.map((c) =>
    `<button type="button" class="chip ${filters.cats.includes(c.id) ? "active" : ""}" data-dir-cat="${escapeHtml(c.id)}" title="${escapeHtml(c.description)}"><span class="domain-dot" style="background:${c.color}"></span>${escapeHtml(c.name)} <span class="tabular" style="opacity:.65">${c.count}</span></button>`
  ).join("");
  // Cost bars reflect every filter except tier so they stay useful as a selector.
  const barItems = filterDirectory(dir, { ...filters, tier: null });
  const sortOpts = [["az", "A → Z"], ["cheap", "Cheapest first"], ["pricey", "Priciest first"], ["shuffle", "Shuffled"]]
    .map(([v, l]) => `<option value="${v}" ${filters.sort === v ? "selected" : ""}>Sort: ${l}</option>`).join("");

  container.innerHTML = `<div class="dir-wrap">
    <section class="dir-hero">
      <p class="eyebrow">${s.count} hobbies · ${dir.categories.length} categories · startup costs in USD</p>
      <h2 class="dir-title">The wider world of hobbies</h2>
      <p class="hero-sub">The Atlas catalog is a hand-picked set of low-friction hobbies with action steps. This directory is the broad map: browse everything, see what it costs to start, and add anything that catches your eye to your Atlas.</p>
      <div class="kpi-grid dir-kpis">
        <div class="kpi-card"><div class="kpi-val">${s.count}</div><div class="kpi-label">Hobbies listed</div></div>
        <div class="kpi-card"><div class="kpi-val">${s.free}</div><div class="kpi-label">Free to start</div></div>
        <div class="kpi-card"><div class="kpi-val">$${s.medianUsd}</div><div class="kpi-label">Median startup cost</div></div>
        <div class="kpi-card"><div class="kpi-val">$${Math.round(s.meanUsd)}</div><div class="kpi-label">Mean startup cost</div></div>
      </div>
    </section>

    <section class="dir-panel">
      <div class="section-head"><h2>Which kind of person are you?</h2><span class="dir-note">Pick a Hobby Persona to jump to the categories that fit</span></div>
      <div class="dir-chips" aria-label="Hobby personas">${personaChips}</div>
      ${personaPanelHtml(dir, filters.persona)}
    </section>

    <section class="dir-panel">
      <div class="section-head"><h2>Browse</h2><button type="button" class="btn btn-ghost btn-sm" data-dir-reset>Clear all</button></div>
      <div class="dir-chips" aria-label="Categories">${catChips}</div>
      <div class="dir-toolbar">
        <div class="search-wrap dir-search">
          <span class="search-icon" aria-hidden="true">⌕</span>
          <input id="dir-search" type="search" placeholder="Search ${s.count} hobbies…" value="${escapeHtml(filters.query)}" autocomplete="off" aria-label="Search the directory" />
        </div>
        <select id="dir-sort" class="select-inline" aria-label="Sort directory">${sortOpts}</select>
        <button type="button" class="btn" data-dir-random title="Jump to a random hobby from these results">Surprise me</button>
      </div>
      <div class="dir-cost" aria-label="Startup cost">
        <span class="dir-cost-k">Startup cost</span>
        <div class="dir-bars" data-dir-bars>${costBarsHtml(dir, barItems, filters.tier)}</div>
      </div>
      <div class="dir-summary tabular" data-dir-summary></div>
      <div id="dir-results" data-dir-results>
        <div class="dir-grid" data-dir-grid></div>
        <div class="dir-more" data-dir-more-wrap></div>
      </div>
    </section>
    <p class="photo-note">Costs are approximate and rounded; treat them as a starting guide, not a quote. Hobbies added to your Atlas get editable default details you can tweak.</p>
  </div>`;
  renderDirectoryResults(container, dir, filters, state);
}
