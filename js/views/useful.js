import { escapeHtml, safeUrl, formatAgeLegalBadge, renderSummaryHtml, renderShareButton } from "../utils.js";
import { renderHobbyIconTile } from "../icons.js";
import { MINI_QUIZZES } from "./quiz.js";

const GUIDE_LEVEL_ORDER = { start: 0, further: 1, advanced: 3, tool: 4 };
const GUIDE_LEVEL_LABELS = { start: "Start here", further: "Go further", advanced: "Advanced", tool: "Tool" };
const MAX_HOBBY_GUIDES = 5;
// One row of an area on a wide screen; the rest is behind "Show all".
const USEFUL_PREVIEW = 4;
const USEFUL_CARRY_SHOWN = 3;
const USEFUL_RELATED = 4;
// Easy first picks before anything is ticked; the first three that exist are shown.
const USEFUL_STARTER_IDS = ["laundry-care", "online-safety", "home-cooking", "daily-walking", "personal-budgeting"];
const FORUM_OR_WIKI_RE = /^https?:\/\/([a-z0-9-]+\.)*(reddit|wikipedia)\.(com|org)\//i;

// A few of a hobby's own resources, start and further first.
function pickHobbyGuides(resources) {
  const rank = (r) => (FORUM_OR_WIKI_RE.test(r.url) ? 5 : (GUIDE_LEVEL_ORDER[r.level] ?? 2));
  return [...(resources || [])].sort((a, b) => rank(a) - rank(b)).slice(0, MAX_HOBBY_GUIDES);
}

function fromHobby(hobby, doc) {
  return {
    id: hobby.id,
    name: hobby.name,
    tagline: hobby.tagline,
    summary: hobby.summary,
    checklist: doc?.checklists?.[hobby.id] || [],
    resources: pickHobbyGuides(hobby.resources),
    ageLegal: hobby.ageLegal,
    hobby,
  };
}

function fromEntry(entry) {
  return { ...entry, checklist: entry.checklist || [], resources: entry.resources || [], hobby: null };
}

// Everything in the Useful section: Daily-life hobbies plus the Useful-only entries.
export function getUsefulItems(hobbies, doc) {
  return [
    ...hobbies.filter((h) => h.dailyLife).map((h) => fromHobby(h, doc)),
    ...(doc?.entries || []).map(fromEntry),
  ].sort((a, b) => a.name.localeCompare(b.name));
}

export function getUsefulProgress(item, state) {
  const ticked = new Set(state.usefulDone?.[item.id] || []);
  return { done: item.checklist.filter((c) => ticked.has(c.id)).length, total: item.checklist.length };
}

// Name matches first, so "car" finds car maintenance before clothes care.
export function searchUsefulItems(items, query) {
  const terms = String(query || "").toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return items;
  const rank = (item) => {
    const name = item.name.toLowerCase();
    const words = name.split(/[^a-z0-9]+/);
    if (terms.every((t) => words.includes(t))) return 0;
    if (terms.every((t) => name.includes(t))) return 1;
    return terms.every((t) => `${name} ${item.tagline}`.toLowerCase().includes(t)) ? 2 : 3;
  };
  return items.filter((item) => {
    const text = [item.name, item.tagline, item.summary, ...item.checklist.map((c) => c.text)].join(" ").toLowerCase();
    return terms.every((t) => text.includes(t));
  }).map((item) => [rank(item), item]).sort((a, b) => a[0] - b[0]).map(([, item]) => item);
}

// The Useful quiz already names the areas in plain words.
export function usefulAreaLabel(id) {
  const step = MINI_QUIZZES.useful.steps.find((s) => s.field === "areas");
  const found = step?.options.find((o) => o.val === id);
  if (found) return found.label;
  return id ? id.charAt(0).toUpperCase() + id.slice(1) : "";
}

// Areas in the order data/useful.json lists them, each with its most basic skill first.
export function groupUsefulByArea(items, areas) {
  if (!areas) return [{ id: "", label: "", items }];
  const byId = new Map(items.map((item) => [item.id, item]));
  const groups = Object.entries(areas).map(([id, ids]) => ({
    id, label: usefulAreaLabel(id), items: ids.map((itemId) => byId.get(itemId)).filter(Boolean),
  }));
  const listed = new Set(Object.values(areas).flat());
  const rest = items.filter((item) => !listed.has(item.id));
  if (rest.length) groups.push({ id: "other", label: "Other", items: rest });
  return groups.filter((group) => group.items.length);
}

// The skill being worked on goes last, which is what puts it first under "Carry on".
// Ticking from "Carry on" itself passes bump: false, so the cards stay where they are.
export function setUsefulTick(state, id, itemId, on, { bump = true } = {}) {
  const rest = (state.usefulDone[id] || []).filter((x) => x !== itemId);
  const next = on ? [...rest, itemId] : rest;
  if (bump || !next.length) delete state.usefulDone[id];
  if (next.length) state.usefulDone[id] = next;
}

export function getNextUsefulStep(item, state) {
  const ticked = new Set(state.usefulDone?.[item.id] || []);
  return item.checklist.find((c) => !ticked.has(c.id)) || null;
}

// Started but not finished, latest first.
export function getStartedUseful(items, state) {
  const byId = new Map(items.map((item) => [item.id, item]));
  return Object.keys(state.usefulDone || {}).reverse()
    .map((id) => byId.get(id))
    .filter((item) => {
      if (!item) return false;
      const { done, total } = getUsefulProgress(item, state);
      return done > 0 && done < total;
    });
}

export function getUsefulStarters(items) {
  const byId = new Map(items.map((item) => [item.id, item]));
  return USEFUL_STARTER_IDS.map((id) => byId.get(id)).filter((item) => item?.checklist.length).slice(0, 3);
}

function renderUsefulBar(done, total) {
  return `<span class="useful-bar" aria-hidden="true"><span style="width:${Math.round((done / total) * 100)}%"></span></span>`;
}

function renderUsefulCount(done, total) {
  if (!done) return "";
  if (done === total) return `<span class="useful-count is-done">✓ Done</span>`;
  return `<span class="useful-count tabular"><span aria-hidden="true">${done}/${total}</span><span class="sr-only">, ${done} of ${total} ticked</span></span>`;
}

function renderUsefulTile(item, state, line = item.tagline) {
  const { done, total } = getUsefulProgress(item, state);
  return `
    <button type="button" class="useful-tile ${done && done === total ? "is-done" : ""}" data-open-useful="${escapeHtml(item.id)}">
      ${renderHobbyIconTile(item.hobby || item, "icon-tile-sm")}
      <span class="useful-tile-text">
        <span class="useful-tile-head"><span class="useful-tile-name">${escapeHtml(item.name)}${(state.shortlisted || []).includes(item.id) ? `<span class="useful-tile-saved" aria-hidden="true">★</span><span class="sr-only">, saved</span>` : ""}</span>${renderUsefulCount(done, total)}</span>
        <span class="useful-tile-line">${escapeHtml(line)}</span>
        ${done ? renderUsefulBar(done, total) : ""}
      </span>
    </button>`;
}

function renderUsefulCarryCard(item, state) {
  const { done, total } = getUsefulProgress(item, state);
  const step = getNextUsefulStep(item, state);
  return `
    <div class="useful-carry-card">
      <button type="button" class="useful-carry-head" data-open-useful="${escapeHtml(item.id)}">
        ${renderHobbyIconTile(item.hobby || item, "icon-tile-xs")}
        <span class="useful-tile-name">${escapeHtml(item.name)}</span>${renderUsefulCount(done, total)}
      </button>
      ${renderUsefulBar(done, total)}
      <label class="useful-carry-next">
        <input type="checkbox" data-carry-tick="${escapeHtml(item.id)}" data-tick-item="${escapeHtml(step.id)}" />
        <span><span class="useful-next">Next</span> ${escapeHtml(step.text)}</span>
      </label>
    </div>`;
}

// "Carry on" once something is started, three easy starters before anything is ticked.
function renderUsefulTop(items, state, allStarted) {
  const started = getStartedUseful(items, state);
  if (started.length) {
    const shown = allStarted ? started : started.slice(0, USEFUL_CARRY_SHOWN);
    return `
      <section class="useful-block" id="useful-carry" aria-labelledby="useful-carry-title">
        <div class="hairline-group-head">
          <h2 id="useful-carry-title">Carry on</h2>
          ${started.length > USEFUL_CARRY_SHOWN
    ? `<button type="button" class="btn btn-sm btn-ghost useful-head-action" data-useful-carry-more aria-expanded="${Boolean(allStarted)}">${allStarted ? "Show fewer" : `Show all ${started.length}`}</button>`
    : ""}
        </div>
        <div class="useful-carry-grid">${shown.map((item) => renderUsefulCarryCard(item, state)).join("")}</div>
      </section>`;
  }
  if (items.some((item) => getUsefulProgress(item, state).done)) return "";
  const starters = getUsefulStarters(items);
  if (!starters.length) return "";
  return `
    <section class="useful-block" id="useful-starters" aria-labelledby="useful-starters-title">
      <div class="hairline-group-head"><h2 id="useful-starters-title">New here? Start with one of these</h2></div>
      <p class="useful-hint">Each skill is a short checklist. Tick what you can already do, you may be further along than you think.</p>
      <div class="useful-carry-grid">${starters.map((item) => renderUsefulTile(item, state, `First: ${item.checklist[0].text}`)).join("")}</div>
    </section>`;
}

function renderUsefulGroup(group, state, preview) {
  const total = group.items.length;
  const finished = group.items.filter((item) => {
    const p = getUsefulProgress(item, state);
    return p.total && p.done === p.total;
  }).length;
  const more = preview && total > USEFUL_PREVIEW;
  const shown = more ? group.items.slice(0, USEFUL_PREVIEW) : group.items;
  const grid = `<div class="useful-grid">${shown.map((item) => renderUsefulTile(item, state)).join("")}</div>`;
  if (!group.label) return grid;
  const id = escapeHtml(group.id);
  return `
    <section class="useful-block" id="useful-group-${id}" aria-labelledby="useful-group-title-${id}">
      <div class="hairline-group-head">
        <h2 id="useful-group-title-${id}">${escapeHtml(group.label)}</h2>
        ${finished ? `<span class="useful-head-note tabular">${finished} of ${total} done</span>` : ""}
        ${more ? `<button type="button" class="btn btn-sm btn-ghost useful-head-action" data-useful-area="${id}" aria-label="Show all ${total} in ${escapeHtml(group.label)}">Show all ${total}</button>` : ""}
      </div>
      ${grid}
    </section>`;
}

// `view` holds what is chosen on screen: the areas from data/useful.json, the
// picked area ("" is all) and whether every started skill is shown.
export function renderUsefulResults(root, items, state, query, { areas = null, area = "", allStarted = false } = {}) {
  const list = root.querySelector("#useful-list");
  if (!list) return;
  const searching = Boolean(String(query || "").trim());
  const found = searchUsefulItems(items, query);
  // Search results are one list, best match first; browsing is grouped by area.
  let groups = groupUsefulByArea(found, searching ? null : areas);
  if (area && searching) {
    const inArea = new Set(areas?.[area] || []);
    groups = [{ id: "", label: "", items: found.filter((item) => inArea.has(item.id)) }];
  } else if (area) groups = groups.filter((group) => group.id === area);
  const status = root.querySelector("[data-useful-count]");
  const matches = groups.reduce((sum, group) => sum + group.items.length, 0);
  if (status) status.textContent = searching ? `${matches} ${matches === 1 ? "skill" : "skills"} found` : "";
  if (!groups.some((group) => group.items.length)) {
    list.innerHTML = area && found.length
      ? `<div class="bench-empty">Nothing in ${escapeHtml(usefulAreaLabel(area))} matches that. <button type="button" class="btn btn-sm" data-useful-area="">Search everything (${found.length})</button></div>`
      : `<p class="bench-empty">Nothing matches that search. Try a simpler word, like “cook” or “bike”.</p>`;
    return;
  }
  const overview = !area && !searching;
  list.innerHTML = (overview ? renderUsefulTop(items, state, allStarted) : "")
    + groups.map((group) => renderUsefulGroup(group, state, overview && Boolean(areas))).join("");
}

export function renderUsefulView(root, items, state, query = "", view = {}) {
  if (!root) return;
  const done = items.reduce((sum, item) => sum + getUsefulProgress(item, state).done, 0);
  const area = view.area || "";
  const chips = view.areas
    ? [{ id: "", label: "All" }, ...groupUsefulByArea(items, view.areas)].map((group) => `
        <button type="button" class="chip ${area === group.id ? "active" : ""}" data-useful-area="${escapeHtml(group.id)}" aria-pressed="${area === group.id}">${escapeHtml(group.label)}</button>`).join("")
    : "";
  root.innerHTML = `
    <div class="useful-wrap">
      <header class="view-bar">
        <div class="view-bar-title">
          <h1>Useful</h1>
          <span class="view-bar-meta tabular">Things worth knowing how to do · ${items.length} skills${done ? ` · ${done} ticked` : ""}</span>
        </div>
        <div class="view-bar-actions">
          <div class="search-wrap view-search">
            <span class="search-icon" aria-hidden="true">⌕</span>
            <input id="useful-search" type="search" aria-label="Search useful skills" value="${escapeHtml(query)}" placeholder="Search useful skills…" autocomplete="off" />
          </div>
        </div>
      </header>
      ${chips ? `<div class="useful-chips" id="useful-chips" role="group" aria-label="Choose an area">${chips}</div>` : ""}
      <p class="sr-only" role="status" data-useful-count></p>
      <div class="useful-list" id="useful-list"></div>
    </div>`;
  renderUsefulResults(root, items, state, query, view);
  // On a phone the chips scroll sideways: keep the chosen one in sight.
  const strip = root.querySelector("#useful-chips");
  const active = strip?.querySelector?.(".chip.active");
  if (active) strip.scrollLeft = active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2;
}

// Others from the same area still to do, starting from the one after this.
export function getRelatedUseful(item, items, areas, state) {
  const group = areas && groupUsefulByArea(items, areas).find((g) => g.items.some((x) => x.id === item.id));
  if (!group) return { area: "", related: [] };
  const at = group.items.findIndex((x) => x.id === item.id);
  const related = [...group.items.slice(at + 1), ...group.items.slice(0, at)].filter((x) => {
    const { done, total } = getUsefulProgress(x, state);
    return !total || done < total;
  }).slice(0, USEFUL_RELATED);
  return { area: group.label, related };
}

// The Useful page of one item, shown in the side panel. `hobbyLabel` names the
// button to the hobby page, or is empty when there is none to offer.
export function renderUsefulDrawer(item, state, hobbyLabel = "", { items = [], areas = null } = {}) {
  const headerEl = document.getElementById("drawer-header-content");
  const bodyEl = document.getElementById("drawer-body");
  const footerEl = document.getElementById("drawer-footer");
  if (!item || !headerEl || !bodyEl || !footerEl) return;

  const ticked = new Set(state.usefulDone?.[item.id] || []);
  const { done, total } = getUsefulProgress(item, state);
  const next = done ? getNextUsefulStep(item, state) : null;
  const { area, related } = getRelatedUseful(item, items, areas, state);

  headerEl.innerHTML = `
    <div class="drawer-head-row">
      ${renderHobbyIconTile(item.hobby || item, "icon-tile-lg")}
      <div class="drawer-head-text">
        <div class="card-domain">Useful${area ? ` · ${escapeHtml(area)}` : ""}</div>
        <h2 class="useful-title">${escapeHtml(item.name)}</h2>
        <p class="useful-tagline">${escapeHtml(item.tagline)}</p>
        <div class="drawer-head-actions">
          ${item.hobby && hobbyLabel ? `<button type="button" class="btn btn-sm" data-open-hobby-page="${escapeHtml(item.id)}">${escapeHtml(hobbyLabel)}</button>` : ""}
          ${renderShareButton("useful", item.id)}
        </div>
      </div>
    </div>`;

  const allDoneHtml = total && done === total
    ? `<p class="useful-alldone">All ticked. Nice work.${related[0] ? ` <button type="button" class="btn btn-sm" data-open-useful="${escapeHtml(related[0].id)}">Next: ${escapeHtml(related[0].name)}</button>` : ""}</p>`
    : "";

  const checklistHtml = total
    ? `<div class="drawer-section">
        <h3>You should be able to <span class="tabular">(${done}/${total})</span></h3>
        <div class="useful-bar useful-bar-lg ${done === total ? "is-done" : ""}" role="progressbar" aria-label="Ticked" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><span style="width:${Math.round((done / total) * 100)}%"></span></div>
        ${allDoneHtml}
        <ul class="useful-checklist">${item.checklist.map((c) => `
          <li><label><input type="checkbox" id="useful-tick-${escapeHtml(c.id)}" data-useful-tick="${escapeHtml(c.id)}" ${ticked.has(c.id) ? "checked" : ""} /><span>${next?.id === c.id ? `<span class="useful-next">Next</span> ` : ""}${escapeHtml(c.text)}</span></label></li>`).join("")}
        </ul>
      </div>`
    : "";

  const guidesHtml = item.resources.map((r) => {
    const url = safeUrl(r.url);
    if (!url) return "";
    const level = GUIDE_LEVEL_LABELS[r.level];
    return `<li><a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.label)}</a>${level ? ` <span class="micro-badge">${level}</span>` : ""}</li>`;
  }).join("");

  const ageLegalHtml = item.ageLegal?.note
    ? `<div class="age-legal-note"><span class="badge badge-legal">${escapeHtml(formatAgeLegalBadge(item.ageLegal))}</span><p>${escapeHtml(item.ageLegal.note)}</p></div>`
    : "";

  const relatedHtml = related.length
    ? `<div class="drawer-section">
        <h3>More in ${escapeHtml(area)}</h3>
        <div class="related-grid">${related.map((x) => `
          <button type="button" class="related-card" data-open-useful="${escapeHtml(x.id)}"><strong>${escapeHtml(x.name)}</strong><span>${escapeHtml(x.tagline)}</span></button>`).join("")}
        </div>
      </div>`
    : "";

  const note = state.notes && Object.hasOwn(state.notes, item.id) ? state.notes[item.id] : "";

  bodyEl.innerHTML = `
    ${renderSummaryHtml(item.summary, "useful-summary")}
    ${ageLegalHtml}
    ${checklistHtml}
    ${guidesHtml ? `<div class="drawer-section"><h3>Guides</h3><ul class="useful-guides">${guidesHtml}</ul></div>` : ""}
    <div class="drawer-section">
      <h3>Your note</h3>
      <textarea id="useful-note-input" aria-label="Your note" rows="3" placeholder="Anything you want to remember…">${escapeHtml(note)}</textarea>
    </div>
    ${relatedHtml}`;

  // The same Save as on hobby and topic pages: one list, shown on My Bench.
  const saved = state.shortlisted.includes(item.id);
  footerEl.innerHTML = `
    <div class="drawer-footer-primary">
      <button type="button" class="btn btn-sm ${saved ? "btn-primary" : ""}" data-drawer-action="star">${saved ? "★ Saved" : "☆ Save"}</button>
    </div>`;
}
