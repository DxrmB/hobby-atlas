import { escapeHtml, safeUrl, formatAgeLegalBadge, renderSummaryHtml, renderShareButton } from "../utils.js";
import { renderHobbyIconTile } from "../icons.js";

const GUIDE_LEVEL_ORDER = { start: 0, further: 1, advanced: 3, tool: 4 };
const GUIDE_LEVEL_LABELS = { start: "Start here", further: "Go further", advanced: "Advanced", tool: "Tool" };
const MAX_HOBBY_GUIDES = 5;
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

export function searchUsefulItems(items, query) {
  const terms = String(query || "").toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return items;
  return items.filter((item) => {
    const text = [item.name, item.tagline, item.summary, ...item.checklist.map((c) => c.text)].join(" ").toLowerCase();
    return terms.every((t) => text.includes(t));
  });
}

export function renderUsefulResults(root, items, state, query) {
  const list = root.querySelector("#useful-list");
  if (!list) return;
  const found = searchUsefulItems(items, query);
  list.innerHTML = found.length
    ? `<div class="hairline-list">${found.map((item) => {
        const { done, total } = getUsefulProgress(item, state);
        return `
        <div class="hairline-row bench-row" data-open-useful="${escapeHtml(item.id)}" tabindex="0" role="button">
          <div class="hairline-main">
            <div class="hairline-title-line">
              ${renderHobbyIconTile(item.hobby || item, "icon-tile-xs")}
              <span class="hairline-title">${escapeHtml(item.name)}</span>
              ${total && done === total ? `<span class="badge badge-active">Done</span>` : ""}
            </div>
            <span class="hairline-sub">${escapeHtml(item.tagline)}</span>
          </div>
          <div class="hairline-right">
            ${total ? `<span class="hairline-meta tabular">${done}/${total}</span>` : ""}
          </div>
        </div>`;
      }).join("")}</div>`
    : `<p class="bench-empty">Nothing matches that search.</p>`;
}

export function renderUsefulView(root, items, state, query = "") {
  if (!root) return;
  const progress = items.map((item) => getUsefulProgress(item, state));
  const done = progress.reduce((sum, p) => sum + p.done, 0);
  root.innerHTML = `
    <div class="bench-wrap">
      <header class="view-bar">
        <div class="view-bar-title">
          <h1>Useful</h1>
          <span class="view-bar-meta tabular">Things to learn because you will need them · ${items.length} total · ${done} ticked</span>
        </div>
        <div class="view-bar-actions">
          <div class="search-wrap view-search">
            <span class="search-icon" aria-hidden="true">⌕</span>
            <input id="useful-search" type="search" aria-label="Search useful skills" value="${escapeHtml(query)}" placeholder="Search useful skills…" autocomplete="off" />
          </div>
        </div>
      </header>
      <div id="useful-list"></div>
    </div>`;
  renderUsefulResults(root, items, state, query);
}

// The Useful page of one item, shown in the side panel. `hobbyLabel` names the
// button to the hobby page, or is empty when there is none to offer.
export function renderUsefulDrawer(item, state, hobbyLabel = "") {
  const headerEl = document.getElementById("drawer-header-content");
  const bodyEl = document.getElementById("drawer-body");
  const footerEl = document.getElementById("drawer-footer");
  if (!item || !headerEl || !bodyEl || !footerEl) return;

  const ticked = new Set(state.usefulDone?.[item.id] || []);
  const { done, total } = getUsefulProgress(item, state);

  headerEl.innerHTML = `
    <div class="drawer-head-row">
      ${renderHobbyIconTile(item.hobby || item, "icon-tile-lg")}
      <div class="drawer-head-text">
        <div class="card-domain">Useful</div>
        <h2 class="useful-title">${escapeHtml(item.name)}</h2>
        <p class="useful-tagline">${escapeHtml(item.tagline)}</p>
        <div class="drawer-head-actions">
          ${item.hobby && hobbyLabel ? `<button type="button" class="btn btn-sm" data-open-hobby-page="${escapeHtml(item.id)}">${escapeHtml(hobbyLabel)}</button>` : ""}
          ${renderShareButton("useful", item.id)}
        </div>
      </div>
    </div>`;

  const checklistHtml = total
    ? `<div class="drawer-section">
        <h3>You should be able to <span class="tabular">(${done}/${total})</span></h3>
        <ul class="useful-checklist">${item.checklist.map((c) => `
          <li><label><input type="checkbox" id="useful-tick-${escapeHtml(c.id)}" data-useful-tick="${escapeHtml(c.id)}" ${ticked.has(c.id) ? "checked" : ""} /><span>${escapeHtml(c.text)}</span></label></li>`).join("")}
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

  bodyEl.innerHTML = `
    ${renderSummaryHtml(item.summary, "useful-summary")}
    ${ageLegalHtml}
    ${checklistHtml}
    ${guidesHtml ? `<div class="drawer-section"><h3>Guides</h3><ul class="useful-guides">${guidesHtml}</ul></div>` : ""}`;

  footerEl.innerHTML = "";
}
