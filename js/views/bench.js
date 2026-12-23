import {
  escapeHtml, safeUrl, formatShortDate, COST_LABELS, SETUP_SHORT, SESSION_SHORT,
  LEARNING_CURVE_LABELS,
} from "../utils.js";
import { renderHobbyIconTile } from "../icons.js";
import { getTopRecommendations, buildShoppingList } from "../engine.js";
import { getStartedUseful, getNextUsefulStep, getUsefulProgress } from "./useful.js";
import { getInterestState, savedTopicIds, INTEREST_FORMAT_LABELS } from "./interests.js";

const BENCH_QUEUE_SHOWN = 5;

function renderHeatmapHtml(sessions) {
  const minsByDate = new Map();
  for (const s of sessions) minsByDate.set(s.date, (minsByDate.get(s.date) || 0) + (Number(s.minutes) || 0));

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(today);
  start.setDate(today.getDate() - 83);

  const cols = [];
  for (let w = 0; w < 12; w++) {
    const cells = [];
    for (let d = 0; d < 7; d++) {
      const dt = new Date(start);
      dt.setDate(start.getDate() + w * 7 + d);
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
      const mins = minsByDate.get(iso) || 0;
      const level = mins <= 0 ? 0 : mins <= 10 ? 1 : mins <= 25 ? 2 : mins <= 50 ? 3 : 4;
      cells.push(`<div class="heat-cell" data-level="${level}" title="${iso}: ${mins} min"></div>`);
    }
    cols.push(`<div class="heat-col">${cells.join("")}</div>`);
  }
  return `<div class="heatmap" role="img" aria-label="12-week session activity heatmap">${cols.join("")}</div>`;
}

// The checklist of a daily-life hobby, on the hobby's own row: progress and the way in.
function renderBenchChecklistLink(item, state) {
  const { done, total } = getUsefulProgress(item, state);
  if (!done) return "";
  const step = getNextUsefulStep(item, state);
  const line = step ? `${done} of ${total} ticked · Next: ${step.text}` : `All ${total} ticked`;
  return `<button type="button" class="bench-check" data-open-useful="${escapeHtml(item.id)}">${escapeHtml(line)}</button>`;
}

// One Useful skill: the next step and how far along it is, once something is ticked.
function renderBenchSkillRow(item, state) {
  const { done, total } = getUsefulProgress(item, state);
  const step = done ? getNextUsefulStep(item, state) : null;
  const line = step ? `Next: ${step.text}` : item.tagline;
  const count = !done ? "" : done === total ? "✓ Done" : `${done} of ${total}`;
  return `
        <div class="hairline-row bench-row ${step ? "has-check" : ""}" data-open-useful="${escapeHtml(item.id)}">
          <div class="hairline-main">
            <div class="hairline-title-line">
              ${renderHobbyIconTile(item.hobby || item, "icon-tile-xs")}
              <span class="hairline-title"><button type="button" class="card-primary-btn">${escapeHtml(item.name)}</button></span>
              ${state.tried.includes(item.id) ? `<span class="badge">✓ Tried</span>` : ""}
            </div>
            <span class="hairline-sub">${escapeHtml(line)}</span>
          </div>
          ${count ? `<div class="hairline-right"><span class="hairline-meta tabular">${count}</span></div>` : ""}
        </div>`;
}

// Checklists from Useful that are started but not finished.
function renderBenchSkillsHtml(started, state) {
  if (!started.length) return "";
  return `
    <section class="bench-section">
      <div class="hairline-group-head"><h2>Checklists you’ve started (${started.length})</h2></div>
      <div class="hairline-list">${started.map((item) => renderBenchSkillRow(item, state)).join("")}</div>
    </section>`;
}

// Skills saved from Useful that have no For fun hobby of their own.
function renderBenchSavedSkillsHtml(skills, state, action = "") {
  if (!skills.length) return "";
  return `
    <section class="bench-section">
      <div class="hairline-group-head"><h2>Saved skills (${skills.length})</h2>${action}</div>
      <div class="hairline-list">${skills.map((item) => renderBenchSkillRow(item, state)).join("")}</div>
    </section>`;
}

// Picks saved from Curious and not marked done yet.
function renderBenchQueueHtml(queued, interestsData) {
  if (!queued.length) return "";
  const topics = new Map((interestsData?.interests || []).map((it) => [it.id, it]));
  const rest = queued.length - BENCH_QUEUE_SHOWN;
  return `
    <section class="bench-section">
      <div class="hairline-group-head">
        <h2>To watch, hear or read (${queued.length})</h2>
        <button type="button" class="btn btn-sm btn-ghost bench-head-action" data-bench-go="queue">All saved links</button>
      </div>
      <div class="hairline-list">${queued.slice(0, BENCH_QUEUE_SHOWN).map((link) => {
        const url = safeUrl(link.url);
        const topic = topics.get(link.interestId);
        return `
        <div class="hairline-row bench-row bench-pick">
          <div class="hairline-main">
            ${url
    ? `<a class="hairline-title" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" data-int-pick-link data-pick-url="${escapeHtml(url)}">${escapeHtml(link.title)}&nbsp;↗</a>`
    : `<span class="hairline-title">${escapeHtml(link.title)}</span>`}
            <span class="bench-pick-meta">
              <span class="badge">${escapeHtml(INTEREST_FORMAT_LABELS[link.format] || link.format)}</span>
              ${topic ? `<button type="button" class="int-queue-parent" data-int-open="${escapeHtml(topic.id)}">${escapeHtml(topic.name)}</button>` : ""}
            </span>
          </div>
          <div class="hairline-right">
            <button type="button" class="btn btn-sm" data-int-pick-done data-pick-url="${escapeHtml(link.url)}" aria-label="Mark done: ${escapeHtml(link.title)}">Mark done</button>
          </div>
        </div>`;
      }).join("")}</div>
      ${rest > 0 ? `<p class="shop-note">And ${rest} more saved.</p>` : ""}
    </section>`;
}

// Topics saved from Curious.
function renderBenchTopicsHtml(topics) {
  if (!topics.length) return "";
  return `
    <section class="bench-section">
      <div class="hairline-group-head"><h2>Saved topics (${topics.length})</h2></div>
      <div class="hairline-list">${topics.map((it) => `
        <div class="hairline-row bench-row" data-int-open="${escapeHtml(it.id)}">
          <div class="hairline-main">
            <span class="hairline-title"><button type="button" class="card-primary-btn">${escapeHtml(it.name)}</button></span>
            <span class="hairline-sub">${escapeHtml(it.tagline)}</span>
          </div>
        </div>`).join("")}</div>
    </section>`;
}

// A list opened from a friend's "?list=" link. Nothing is saved until a button is pressed.
function renderSharedListHtml(shared, state) {
  if (!shared) return "";
  const count = shared.length;
  if (!count) {
    return `
    <section class="bench-shared" aria-labelledby="bench-shared-title">
      <h2 id="bench-shared-title">That shared list is empty</h2>
      <p>None of the hobbies in the link are in this version of Otium.</p>
      <div class="bench-actions"><button type="button" class="btn btn-sm" data-list-close>OK</button></div>
    </section>`;
  }
  const saved = new Set(state.shortlisted);
  const missing = shared.filter((h) => !saved.has(h.id)).length;
  return `
    <section class="bench-shared" aria-labelledby="bench-shared-title">
      <h2 id="bench-shared-title">A friend shared ${count} ${count === 1 ? "hobby" : "hobbies"} with you</h2>
      <p>${missing ? "Have a look. Nothing is saved unless you add it." : "You have saved all of these."}</p>
      <ul class="bench-shared-list">${shared.map((h) => `
        <li>
          ${renderHobbyIconTile(h, "icon-tile-sm")}
          <span class="bench-shared-text">
            <button type="button" class="bench-shared-name" data-open-hobby="${escapeHtml(h.id)}">${escapeHtml(h.name)}</button>
            <span class="bench-shared-line">${escapeHtml(h.tagline)}</span>
          </span>
          ${saved.has(h.id)
    ? `<span class="bench-shared-saved">★ Saved</span>`
    : `<button type="button" class="btn btn-sm" data-list-add="${escapeHtml(h.id)}" aria-label="Save ${escapeHtml(h.name)}">☆ Save</button>`}
        </li>`).join("")}
      </ul>
      <div class="bench-actions">
        ${missing > 1 ? `<button type="button" class="btn btn-sm btn-solid" data-list-add-all>Save all ${missing}</button>` : ""}
        <button type="button" class="btn btn-sm ${missing ? "btn-ghost" : ""}" data-list-close>${missing ? "No thanks" : "Done"}</button>
      </div>
    </section>`;
}

// Shown instead of a page of empty sections.
function renderBenchStartHtml(state) {
  return `
    <section class="bench-start" aria-labelledby="bench-start-title">
      <h2 id="bench-start-title">Nothing saved yet</h2>
      <p>This is where the things you want to come back to are kept. Press ☆ on any hobby, skill or topic to save it here.</p>
      <div class="bench-actions">
        <button type="button" class="btn btn-solid" data-bench-go="quiz">${state.quiz ? "See your quiz matches" : "Answer a few questions"}</button>
        <button type="button" class="btn" data-bench-go="explore">Browse hobbies</button>
        <button type="button" class="btn" data-bench-go="picker">Pick one for me</button>
      </div>
    </section>`;
}

function renderShoppingHtml(shortlisted, shopping) {
  if (!shopping || !shortlisted.length) return "";
  const { items, nothing, total } = buildShoppingList(shortlisted, shopping);
  const names = (list) => escapeHtml(list.map((h) => h.name).join(", "));
  const monthly = shortlisted.filter((h) => h.costBreakdown?.monthlyEurMax > 0);
  const listHtml = items.length
    ? `<div class="hairline-list">${items.map((r) => `
        <div class="hairline-row shop-row">
          <div class="hairline-main">
            <span class="shop-label">${escapeHtml(r.label)}</span>
            <span class="shop-for">For ${names(r.hobbies)}</span>
          </div>
          <span class="hairline-meta tabular">€${escapeHtml(r.eur)}</span>
        </div>`).join("")}
        <div class="hairline-row shop-row shop-total">
          <span>Estimated total</span>
          <span class="tabular">€${escapeHtml(total)}</span>
        </div>
      </div>`
    : "";
  return `
    <section class="bench-section">
      <div class="hairline-group-head">
        <h2>Starter shopping list</h2>
        <span class="bench-note">For what you saved · prices are rough estimates</span>
      </div>
      ${listHtml}
      ${nothing.length ? `<p class="shop-note">Nothing to buy for: ${names(nothing)}</p>` : ""}
      ${monthly.length ? `
        <p class="shop-note">Ongoing monthly costs, not in the total:</p>
        <ul class="shop-note">${monthly.map((h) => `<li>${escapeHtml(h.name)}: ${escapeHtml(h.costBreakdown.monthly)}</li>`).join("")}</ul>` : ""}
    </section>`;
}

// `extra.usefulItems` lists the Useful skills; `extra.shared` holds the hobbies of
// a friend's list while one is being looked at, and is null otherwise.
export function renderBenchView(container, allHobbies, state, sessionFilter = "all", interestsData = null, shopping = null, noSuggest = new Set(), { usefulItems = [], shared = null } = {}) {
  const byId = new Map(allHobbies.map((h) => [h.id, h]));
  const active = (state.active || []).map((id) => byId.get(id)).filter(Boolean);
  const shortlisted = state.shortlisted.map((id) => byId.get(id)).filter(Boolean);
  // A saved thing that lives only in Useful is listed as a skill, not as a hobby.
  const skillById = new Map(usefulItems.map((item) => [item.id, item]));
  const savedSkills = state.shortlisted.map((id) => skillById.get(id))
    .filter((item) => item && (!item.hobby || noSuggest.has(item.id)));
  const savedHobbies = shortlisted.filter((h) => !savedSkills.some((item) => item.id === h.id));
  const tried = state.tried.map((id) => byId.get(id)).filter(Boolean);
  const totalMinutes = state.sessions.reduce((sum, s) => sum + (Number(s.minutes) || 0), 0);
  const started = getStartedUseful(usefulItems, state);
  // Each thing is listed once, in the first of these that fits it.
  const listed = new Set();
  const take = (list) => list.filter((x) => !listed.has(x.id) && listed.add(x.id));
  const doingRows = take(active);
  const savedRows = take(savedHobbies);
  const skillRows = take(savedSkills);
  const triedRows = take(tried);
  const startedRows = take(started);
  const recs = getTopRecommendations(allHobbies, state, 6, interestsData, new Set([...noSuggest, ...listed]));
  const queued = getInterestState(state).savedLinks.filter((l) => !l.done);
  const savedTopics = new Set(savedTopicIds(state));
  const topics = (interestsData?.interests || []).filter((it) => savedTopics.has(it.id));
  // Stars alone fill the page only when they lead to a suggestion.
  const empty = !(active.length || shortlisted.length || savedSkills.length || tried.length || state.sessions.length
    || started.length || queued.length || savedTopics.size || recs.length);
  const canShare = shortlisted.some((h) => !h.isCustom);
  // The picker only draws on For fun hobbies that are not hidden.
  const canPick = [...active, ...shortlisted].some((h) => !noSuggest.has(h.id) && !(state.dismissed || []).includes(h.id));

  const renderRows = (items, section) => {
    return `<div class="hairline-list">${items.map((h) => {
      const rating = state.ratings[h.id] || 0;
      const sessCount = state.sessions.filter((s) => s.hobbyId === h.id).length;
      // Something you are doing needs no price or setup time beside it.
      const meta = section === "doing" ? [] : [COST_LABELS[h.cost] || h.cost];
      if (section !== "doing") {
        if (h.location?.required) meta.push("Venue");
        else if (h.setup === "prep" || h.setup === "heavy") meta.push(SETUP_SHORT[h.setup] || h.setup);
        else if (h.session && h.session !== "flexible") meta.push(SESSION_SHORT[h.session] || h.session);
      }
      if (sessCount) meta.push(`done ${sessCount}×`);
      // The other lists it belongs to, since it only appears here.
      const badges = [
        section === "doing" && state.shortlisted.includes(h.id) ? "★ Saved" : "",
        section !== "tried" && state.tried.includes(h.id) ? "✓ Tried" : "",
      ].filter(Boolean);
      const skill = skillById.get(h.id);
      const check = skill ? renderBenchChecklistLink(skill, state) : "";
      return `
        <div class="hairline-row bench-row ${check ? "has-check" : ""}" data-open-hobby="${escapeHtml(h.id)}">
          <div class="hairline-main">
            <div class="hairline-title-line">
              ${renderHobbyIconTile(h, "icon-tile-xs")}
              <span class="hairline-title"><button type="button" class="card-primary-btn">${escapeHtml(h.name)}</button></span>
              ${badges.map((text) => `<span class="badge">${text}</span>`).join("")}
              ${rating ? `<span class="bench-stars tabular">★ ${rating}</span>` : ""}
            </div>
            ${check || `<span class="hairline-sub">${escapeHtml(h.tagline)}</span>`}
          </div>
          <div class="hairline-right">
            ${meta.length ? `<span class="hairline-meta tabular">${escapeHtml(meta.join(" · "))}</span>` : ""}
            <button type="button" class="btn btn-sm btn-primary" data-open-log="${escapeHtml(h.id)}" aria-label="I did it today: ${escapeHtml(h.name)}">I did it today</button>
          </div>
        </div>`;
    }).join("")}</div>`;
  };

  const sessionHobbyIds = [...new Set(state.sessions.map((s) => s.hobbyId))];
  // Deleting a hobby's last session must not leave the list filtered to nothing.
  const filter = sessionHobbyIds.includes(sessionFilter) ? sessionFilter : "all";
  const visibleSessions = filter === "all"
    ? state.sessions
    : state.sessions.filter((s) => s.hobbyId === filter);

  const sessionsFilterHtml = sessionHobbyIds.length > 1
    ? `<select id="bench-session-filter" class="select-inline select-compact" aria-label="Filter logged sessions by hobby">
        <option value="all" ${filter === "all" ? "selected" : ""}>All hobbies (${state.sessions.length})</option>
        ${sessionHobbyIds.map((id) => {
          const h = byId.get(id);
          const count = state.sessions.filter((s) => s.hobbyId === id).length;
          return `<option value="${escapeHtml(id)}" ${filter === id ? "selected" : ""}>${escapeHtml(h ? h.name : id)} (${count})</option>`;
        }).join("")}
      </select>`
    : "";

  const sessionsHtml = `<div class="hairline-list">${visibleSessions.slice(0, 30).map((s) => {
        const h = byId.get(s.hobbyId);
        return `<div class="hairline-row bench-row">
          <div class="hairline-main">
            <div class="hairline-title-line">
              <span class="hairline-title">${escapeHtml(h ? h.name : s.hobbyId)}</span>
              <span class="hairline-meta tabular">${formatShortDate(s.date)} · ${s.minutes}m</span>
              ${s.rating ? `<span class="bench-stars tabular">★ ${s.rating}</span>` : ""}
            </div>
            ${s.note ? `<span class="hairline-sub">${escapeHtml(s.note)}</span>` : ""}
          </div>
          <div class="hairline-actions">
            <button type="button" class="icon-btn" data-edit-session="${escapeHtml(s.id)}" title="Edit session" aria-label="Edit ${escapeHtml(h ? h.name : s.hobbyId)} session, ${escapeHtml(formatShortDate(s.date))}">✎</button>
            <button type="button" class="icon-btn dismiss" data-delete-session="${escapeHtml(s.id)}" title="Delete session" aria-label="Delete ${escapeHtml(h ? h.name : s.hobbyId)} session, ${escapeHtml(formatShortDate(s.date))}">✕</button>
          </div>
        </div>`;
      }).join("")}</div>`;

  const recsHtml = recs.length
    ? `<div class="hairline-list">${recs.map(({ hobby: h, reason }) => `
        <div class="hairline-row bench-row" data-open-hobby="${escapeHtml(h.id)}">
          <div class="hairline-main">
            <div class="hairline-title-line">
              ${renderHobbyIconTile(h, "icon-tile-xs")}
              <span class="hairline-title"><button type="button" class="card-primary-btn">${escapeHtml(h.name)}</button></span>
              <span class="micro-badge">${escapeHtml(reason)}</span>
            </div>
            <span class="hairline-sub">${escapeHtml(h.tagline)}</span>
          </div>
          <div class="hairline-right">
            <span class="hairline-meta tabular">${escapeHtml(COST_LABELS[h.cost] || h.cost)}${h.location?.required ? " · Venue" : (h.learningCurve ? ` · ${escapeHtml(LEARNING_CURVE_LABELS[h.learningCurve] || h.learningCurve)} start` : "")}</span>
          </div>
        </div>`).join("")}</div>`
    : "";

  // Numbers only earn their space once sessions are being logged.
  const stats = state.sessions.length ? [
    { v: active.length, k: "Doing", color: "var(--accent)" },
    { v: savedHobbies.length + savedSkills.length, k: "Saved", color: "var(--star)" },
    { v: tried.length, k: "Tried", color: "var(--ok)" },
    { v: state.sessions.length, k: "Times done" },
    { v: `${totalMinutes}m`, k: "Total time" },
  ].filter((stat) => stat.v) : [];
  const section = (title, body, action = "") => `
      <section class="bench-section">
        <div class="hairline-group-head"><h2>${title}</h2>${action}</div>
        ${body}
      </section>`;

  // "Share my list" sits on the first section that holds something saved.
  const shareButton = canShare ? `<button type="button" class="btn btn-sm bench-head-action" data-share-list>Share my list</button>` : "";
  const shareOn = savedRows.length ? "saved" : doingRows.length ? "doing" : "skills";

  const savedHtml = empty ? "" : [
    stats.length ? `<div class="stat-strip">${stats.map((stat) => `<div class="stat-strip-item"><span class="stat-strip-v"${stat.color ? ` style="color:${stat.color}"` : ""}>${stat.v}</span><span class="stat-strip-k">${stat.k}</span></div>`).join("")}</div>` : "",
    doingRows.length ? section(`Doing now (<span class="tabular">${doingRows.length}</span>)`, renderRows(doingRows, "doing"), shareOn === "doing" ? shareButton : "") : "",
    savedRows.length ? section(`Saved hobbies (${savedRows.length})`, renderRows(savedRows, "saved"), shareButton) : "",
    renderBenchSavedSkillsHtml(skillRows, state, shareOn === "skills" ? shareButton : ""),
    renderBenchSkillsHtml(startedRows, state),
    renderBenchQueueHtml(queued, interestsData),
    renderBenchTopicsHtml(topics),
    renderShoppingHtml(shortlisted, shopping),
    recsHtml ? section("You might also like", recsHtml, `<span class="bench-note">Based on what you’ve saved and rated</span>`) : "",
    triedRows.length ? section(`Tried (${triedRows.length})`, renderRows(triedRows, "tried")) : "",
    state.sessions.length ? section("Recently done", sessionsHtml, sessionsFilterHtml) : "",
    state.sessions.length
      ? section("12-Week Activity", renderHeatmapHtml(state.sessions), `<span class="bench-note">Quiet weeks are always fine</span>`)
      : "",
  ].join("");

  container.innerHTML = `
    <div class="bench-wrap">
      <header class="view-bar">
        <div class="view-bar-title">
          <h1>My Bench</h1>
          <span class="view-bar-meta">The things you’ve saved, kept in this browser</span>
        </div>
        ${canPick ? `<div class="view-bar-actions">
          <button type="button" class="btn btn-sm btn-primary" data-open-picker="bench">Pick for Me</button>
        </div>` : ""}
      </header>
      ${renderSharedListHtml(shared, state)}
      ${empty && !shared ? renderBenchStartHtml(state) : ""}
      ${savedHtml}
    </div>`;
}
