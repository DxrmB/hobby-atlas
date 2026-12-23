import { escapeHtml, safeUrl, domainColor, SETUP_SHORT, LEARNING_CURVE_LABELS, renderShareButton } from "../utils.js";

export const INTEREST_FORMAT_LABELS = {
  podcast: "Podcast",
  documentary: "Documentary",
  "video-essay": "Video",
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
  light: "Light",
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

export function countKnown(data, ids) {
  const known = new Set(data.interests.map((it) => it.id));
  return ids.filter((id) => known.has(id)).length;
}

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

// The four ways to take something in; picks are grouped and chosen by these.
export const INTEREST_PICK_KINDS = [
  { id: "watch", label: "Watch", more: "to watch" },
  { id: "listen", label: "Listen", more: "to listen to" },
  { id: "read", label: "Read", more: "to read" },
  { id: "join", label: "Join", more: "to join" },
];
const INTEREST_KIND_BY_FORMAT = {
  "video-essay": "watch", documentary: "watch", film: "watch",
  podcast: "listen",
  article: "read", essay: "read", book: "read", newsletter: "read", "oral-history": "read",
  community: "join",
};
// Picks remembered as opened, done or already suggested; the oldest drop off.
const MAX_REMEMBERED_PICKS = 1000;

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
    opened: Array.isArray(raw?.opened) ? raw.opened : [],
    finished: Array.isArray(raw?.finished) ? raw.finished : [],
    offered: Array.isArray(raw?.offered) ? raw.offered : [],
  };
}

// Live feeds are radio, cameras or live text, so go by what the pick says it is.
export function interestPickKind(pick) {
  if (pick.format === "live-feed") {
    const text = `${pick.title} ${pick.note || ""}`;
    if (/\bradio\b/i.test(text)) return "listen";
    return /\b(cams?|cameras?|dives?|live flights)\b/i.test(text) ? "watch" : "read";
  }
  return INTEREST_KIND_BY_FORMAT[pick.format] || "read";
}

function finishedPickUrls(is) {
  return new Set([...is.finished, ...is.savedLinks.filter((l) => l.done).map((l) => l.url)]);
}

export function interestPickStatus(url, state) {
  const is = getInterestState(state);
  if (finishedPickUrls(is).has(url)) return "finished";
  return is.opened.includes(url) ? "opened" : "";
}

function withRecent(list, url) {
  return [...(list || []).filter((u) => u !== url), url].slice(-MAX_REMEMBERED_PICKS);
}

export function markInterestOpened(s, url) {
  s.interests.opened = withRecent(s.interests.opened, url);
}

export function setInterestFinished(s, url, done) {
  s.interests.finished = done
    ? withRecent(s.interests.finished, url)
    : (s.interests.finished || []).filter((u) => u !== url);
  for (const link of s.interests.savedLinks || []) if (link.url === url) link.done = done;
}

// A suggestion was shown; `reset` lists picks that may come round again.
export function rememberInterestOffer(s, url, reset = []) {
  const again = new Set(reset);
  s.interests.offered = withRecent((s.interests.offered || []).filter((u) => !again.has(u)), url);
}

// Listings and books are poor answers to "what can I open right now?", so they go last.
function isSlowPick(pick) { return Boolean(pick.hub) || pick.format === "book"; }
// A film's Wikipedia page or a library record is nothing to watch or listen to.
function isReferenceUrl(url) { return /^https?:\/\/([a-z0-9-]+\.)*(wikipedia|openlibrary)\.org\//i.test(url); }

function interestCandidates(interest, kind) {
  const out = [];
  for (const pick of interest.starterPicks || []) {
    const own = interestPickKind(pick);
    const url = safeUrl(pick.url);
    if (!url || own === "join" || (kind !== "any" && own !== kind)) continue;
    if (own !== "read" && isReferenceUrl(url)) continue;
    out.push({ url, slow: isSlowPick(pick) });
  }
  return out;
}

// One pick for a spare moment from `topics`: followed and curious ones first, then the
// easy ones, then the rest. Nothing comes round again until everything has had a turn.
export function chooseInterestPick(topics, state, kind, { current = null, rand = Math.random } = {}) {
  const is = getInterestState(state);
  const done = finishedPickUrls(is);
  const tierOf = (it) => (is.following.includes(it.id) || is.curious.includes(it.id) ? 0 : it.theme === "casual" ? 1 : 2);
  const pool = topics
    .filter((it) => !is.dismissed.includes(it.id))
    .map((it) => ({ id: it.id, tier: tierOf(it), picks: interestCandidates(it, kind) }));

  const search = (excluded) => {
    for (const tier of [0, 1, 2]) {
      for (const slow of [false, true]) {
        let found = [];
        for (const topic of pool) {
          const next = topic.tier === tier && topic.picks.find((c) => c.slow === slow && !excluded.has(c.url));
          if (next) found.push({ interestId: topic.id, url: next.url });
        }
        if (!found.length) continue;
        // Change topic from one suggestion to the next where there is a choice.
        if (found.length > 1) found = found.filter((c) => c.interestId !== current?.interestId);
        return { kind, ...found[Math.min(found.length - 1, Math.floor(rand() * found.length))] };
      }
    }
    return null;
  };

  const seen = new Set([...done, ...is.offered, ...is.opened, ...is.savedLinks.map((l) => l.url)]);
  const fresh = search(seen);
  if (fresh) return { ...fresh, reset: [] };
  const again = search(new Set([...done, current?.url])) || search(done);
  return again ? { ...again, reset: pool.flatMap((t) => t.picks.map((c) => c.url)) } : null;
}

// Topics linked to the ones you follow or are curious about.
export function interestsForYou(data, state, limit = 4) {
  const is = getInterestState(state);
  const byId = new Map((data?.interests || []).map((it) => [it.id, it]));
  const mine = new Set([...is.following, ...is.curious, ...is.dismissed]);
  const found = new Map();
  for (const [ids, weight] of [[is.following, 2], [is.curious, 1]]) {
    for (const id of ids) {
      const source = byId.get(id);
      for (const rel of source?.relatedInterests || []) {
        if (mine.has(rel) || !byId.has(rel)) continue;
        const entry = found.get(rel) || { interest: byId.get(rel), because: source, score: 0 };
        entry.score += weight;
        found.set(rel, entry);
      }
    }
  }
  return [...found.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}

// The pick to put in front of a newcomer: something to press play on, then something short to read.
export function interestStartPick(interest, state) {
  const done = finishedPickUrls(getInterestState(state));
  const open = (interest.starterPicks || []).filter((p) => safeUrl(p.url) && !p.hub && !done.has(safeUrl(p.url)));
  return open.find((p) => ["video-essay", "documentary", "podcast"].includes(p.format) && !isReferenceUrl(safeUrl(p.url)))
    || open.find((p) => p.format !== "book" && interestPickKind(p) !== "join" && !isReferenceUrl(safeUrl(p.url)))
    || open[0]
    || null;
}

function renderPickQueueButton(interest, pick, url, isSaved) {
  return `<button type="button" class="btn btn-sm ${isSaved ? "btn-primary" : "btn-ghost"}" data-int-save-pick="${escapeHtml(interest.id)}" data-pick-title="${escapeHtml(pick.title)}" data-pick-url="${escapeHtml(url)}" data-pick-format="${escapeHtml(pick.format || "article")}" aria-pressed="${isSaved}" aria-label="${isSaved ? "Remove from queue" : "Add to queue"}: ${escapeHtml(pick.title)}" title="${isSaved ? "Remove from queue" : "Save to queue"}">${isSaved ? "✓ Queued" : "+ Queue"}</button>`;
}

function renderPickDoneButton(title, url, status) {
  const done = status === "finished";
  return `<button type="button" class="btn btn-sm ${done ? "btn-ok" : ""}" data-int-pick-done data-pick-url="${escapeHtml(url)}" aria-pressed="${done}" aria-label="${done ? "Done" : "Mark done"}: ${escapeHtml(title)}">${done ? "✓ Done" : "Mark done"}</button>`;
}

function pickLinkAttrs(url) {
  return `href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" data-int-pick-link data-pick-url="${escapeHtml(url)}"`;
}

// One pick in the topic panel; `lead` is the highlighted "start here" one.
function renderInterestPickHtml(interest, pick, state, { lead = "" } = {}) {
  const url = safeUrl(pick.url);
  const status = url ? interestPickStatus(url, state) : "";
  const isSaved = Boolean(url) && getInterestState(state).savedLinks.some((l) => l.interestId === interest.id && l.url === url);
  const meta = [INTEREST_FORMAT_LABELS[pick.format] || pick.format, pick.hub ? "More sources" : "", status === "opened" ? "✓ Opened" : ""].filter(Boolean).join(" · ");
  const actions = [
    lead && url ? `<a class="btn btn-sm btn-solid" ${pickLinkAttrs(url)} aria-label="Open ${escapeHtml(pick.title)}">Open ↗</a>` : "",
    status ? renderPickDoneButton(pick.title, url, status) : "",
    url && (status !== "finished" || isSaved) ? renderPickQueueButton(interest, pick, url, isSaved) : "",
  ].join("");
  const title = lead || !url
    ? `<strong>${escapeHtml(pick.title)}</strong>`
    : `<a ${pickLinkAttrs(url)}>${escapeHtml(pick.title)}&nbsp;↗</a>`;
  return `
    <div class="int-pick-row ${lead ? "is-lead" : ""} ${status === "finished" ? "is-finished" : ""}">
      ${lead ? `<h3 class="int-lead-label">${escapeHtml(lead)}</h3>` : ""}
      <div class="int-pick-top">
        ${title}
        ${lead ? "" : `<div class="int-pick-actions">${actions}</div>`}
      </div>
      <p class="int-pick-meta">${escapeHtml(meta)}</p>
      ${pick.note ? `<p>${escapeHtml(pick.note)}</p>` : ""}
      ${lead ? `<div class="int-pick-actions">${actions}</div>` : ""}
    </div>`;
}

function renderInterestPickGroups(interest, state, lead, openGroups) {
  return INTEREST_PICK_KINDS.map((kind) => {
    const picks = (interest.starterPicks || [])
      .filter((p) => p !== lead && interestPickKind(p) === kind.id)
      .sort((a, b) => Number(Boolean(a.hub)) - Number(Boolean(b.hub)));
    if (!picks.length) return "";
    const rows = (list) => `<div class="int-picks-list">${list.map((p) => renderInterestPickHtml(interest, p, state)).join("")}</div>`;
    // Never hide just one behind "more".
    const shown = picks.length > 4 ? 3 : picks.length;
    const rest = picks.slice(shown);
    return `
      <div class="drawer-section">
        <h3>${kind.label}</h3>
        ${rows(picks.slice(0, shown))}
        ${rest.length ? `<details class="int-more" data-int-group="${kind.id}" ${openGroups.has(kind.id) ? "open" : ""}><summary>${rest.length} more ${kind.more}</summary>${rows(rest)}</details>` : ""}
      </div>`;
  }).join("");
}

// The suggestion on screen: { kind, interestId, url }.
export function renderInterestChoiceHtml(data, choice, state) {
  const interest = (data?.interests || []).find((x) => x.id === choice?.interestId);
  const pick = interest?.starterPicks?.find((p) => safeUrl(p.url) === choice.url);
  const status = interest ? getInterestStatus(interest.id, state) : "dismissed";
  if (!pick || status === "dismissed") return "";
  const theme = (data.themes || []).find((t) => t.id === interest.theme);
  const why = status === "following" ? "You follow this"
    : status === "curious" ? "You're curious about this"
      : interest.theme === "casual" ? "An easy one to start with" : "Something different";
  const url = choice.url;
  const pickStatus = interestPickStatus(url, state);
  const isSaved = getInterestState(state).savedLinks.some((l) => l.interestId === interest.id && l.url === url);
  return `
    <div class="int-now-card">
      <p class="int-now-why">
        <span class="domain-dot" style="background:${theme?.color || "var(--accent)"}"></span>
        <button type="button" class="int-queue-parent int-now-topic" data-int-open="${escapeHtml(interest.id)}" aria-label="Open topic: ${escapeHtml(interest.name)}">${escapeHtml(interest.name)} ›</button>
        <span>${escapeHtml(why)}</span>
      </p>
      <h3 class="int-now-title">${escapeHtml(pick.title)}</h3>
      <p class="int-now-note"><span class="badge">${escapeHtml(INTEREST_FORMAT_LABELS[pick.format] || pick.format)}</span> ${escapeHtml(pick.note || "")}</p>
      <div class="int-pick-actions">
        <a class="btn btn-sm btn-solid" ${pickLinkAttrs(url)} aria-label="Open ${escapeHtml(pick.title)}">Open ↗</a>
        <button type="button" class="btn btn-sm" data-int-another>Another</button>
        ${pickStatus !== "finished" || isSaved ? renderPickQueueButton(interest, pick, url, isSaved) : ""}
        ${pickStatus ? renderPickDoneButton(pick.title, url, pickStatus) : ""}
      </div>
    </div>`;
}

function renderInterestNowHtml(data, f, state, choice) {
  const links = getInterestState(state).savedLinks;
  const waiting = links.filter((l) => !l.done).length;
  const theme = f.theme !== "all" ? (data.themes || []).find((t) => t.id === f.theme) : null;
  const card = renderInterestChoiceHtml(data, choice, state);
  const kinds = INTEREST_PICK_KINDS.filter((k) => k.id !== "join").map((k) => {
    const on = Boolean(card) && choice.kind === k.id;
    return `<button type="button" class="btn int-now-kind ${on ? "active" : ""}" data-int-kind="${k.id}" aria-pressed="${on}">${k.label}</button>`;
  }).join("");
  return `
    <section class="int-now" aria-labelledby="int-now-title">
      <div class="int-now-head">
        <div>
          <h2 id="int-now-title">Got some free time?</h2>
          <p>One good thing ${theme ? `from ${escapeHtml(theme.short)} ` : ""}to open right now.</p>
        </div>
        ${links.length ? `<button type="button" class="btn btn-sm int-now-queue" data-int-queue-open>Your queue${waiting ? ` <span class="nav-pill tabular">${waiting}</span>` : ""}</button>` : ""}
      </div>
      <div class="int-now-kinds" role="group" aria-label="What do you feel like?">
        ${kinds}
        <button type="button" class="btn btn-sm btn-primary" data-int-random title="Anything: watch, listen or read">Pick for Me</button>
      </div>
      ${card}
    </section>`;
}

function renderInterestForYouHtml(data, f, state) {
  const narrowed = f.status !== "active" || f.theme !== "all" || f.tone !== "all" || f.format !== "all" || f.query.trim();
  const found = narrowed ? [] : interestsForYou(data, state);
  if (!found.length) return "";
  return `
    <section class="int-foryou" aria-labelledby="int-foryou-title">
      <h2 id="int-foryou-title">For you</h2>
      <div class="int-foryou-list">
        ${found.map(({ interest, because }) => `<button type="button" class="related-card" data-int-for-you data-int-open="${escapeHtml(interest.id)}">
          <strong>${escapeHtml(interest.name)}</strong>
          <span>Like ${escapeHtml(because.name)}</span>
        </button>`).join("")}
      </div>
    </section>`;
}

function renderInterestQueueHtml(links, intById, themeMap, state) {
  const open = links.filter((l) => !l.done);
  const done = links.filter((l) => l.done);
  const opened = new Set(getInterestState(state).opened);
  const topic = (l) => {
    const parent = intById.get(l.interestId);
    const theme = parent ? themeMap.get(parent.theme) : null;
    return parent ? `<button type="button" class="int-queue-parent" data-int-open="${escapeHtml(parent.id)}"><span class="domain-dot" style="background:${theme?.color || "var(--accent)"}"></span>${escapeHtml(parent.name)}</button>` : "";
  };
  const format = (l) => `<span class="badge">${escapeHtml(INTEREST_FORMAT_LABELS[l.format] || l.format)}</span>`;
  const doneBtn = (l) => `<button type="button" class="btn btn-sm ${l.done ? "btn-ok" : ""}" data-int-link-done="${escapeHtml(l.id)}" aria-pressed="${l.done}" aria-label="${l.done ? "Done" : "Mark done"}: ${escapeHtml(l.title)}">${l.done ? "✓ Done" : "Mark done"}</button>`;
  const removeBtn = (l) => `<button type="button" class="icon-btn dismiss" data-int-link-remove="${escapeHtml(l.id)}" title="Remove from queue" aria-label="Remove from queue: ${escapeHtml(l.title)}">✕</button>`;

  const head = `
    <div class="int-queue-head">
      <button type="button" class="btn btn-sm btn-ghost" data-int-queue-back>← All topics</button>
      <h2>Your queue</h2>
    </div>`;
  const bulkBar = links.length
    ? `<div class="int-queue-bar">
        <span class="hairline-meta tabular">${open.length} to check out · ${done.length} done</span>
        <div class="pill-group">
          ${open.length > 0 ? '<button type="button" class="btn btn-sm btn-ghost" data-int-queue-mark-all>Mark all done</button>' : ""}
          ${done.length > 0 ? '<button type="button" class="btn btn-sm btn-ghost" data-int-queue-clear-done>Clear done</button>' : ""}
        </div>
      </div>`
    : "";
  const next = open[0];
  const nextUrl = next ? safeUrl(next.url) : "";
  const nextHtml = next
    ? `<div class="int-now-card int-queue-next">
        <p class="int-lead-label">Up next</p>
        <h3 class="int-now-title">${escapeHtml(next.title)}</h3>
        <p class="int-now-why">${format(next)} ${topic(next)} ${opened.has(next.url) ? "<span>✓ Opened</span>" : ""}</p>
        <div class="int-pick-actions">
          ${nextUrl ? `<a class="btn btn-sm btn-solid" ${pickLinkAttrs(nextUrl)} aria-label="Open ${escapeHtml(next.title)}">Open ↗</a>` : ""}
          ${doneBtn(next)}
          ${open.length > 1 ? `<button type="button" class="btn btn-sm" data-int-queue-later="${escapeHtml(next.id)}" aria-label="Later: ${escapeHtml(next.title)}">Later</button>` : ""}
          ${removeBtn(next)}
        </div>
      </div>`
    : "";
  const rows = [...open.slice(1), ...done].map((l) => {
    const url = safeUrl(l.url);
    const title = url
      ? `<a ${pickLinkAttrs(url)} class="hairline-title ${l.done ? "is-done-link" : ""}">${escapeHtml(l.title)}&nbsp;↗</a>`
      : `<span class="hairline-title ${l.done ? "is-done-link" : ""}">${escapeHtml(l.title)}</span>`;
    return `
      <div class="hairline-row int-queue-row ${l.done ? "is-done" : ""}">
        <div class="hairline-main">
          <div class="hairline-title-line">${title} ${format(l)}</div>
          ${topic(l)}
          ${!l.done && opened.has(l.url) ? '<span class="hairline-meta">✓ Opened</span>' : ""}
        </div>
        <div class="hairline-right">${doneBtn(l)}${removeBtn(l)}</div>
      </div>`;
  }).join("");
  return `${head}${bulkBar}${nextHtml}${rows ? `<div class="hairline-list int-queue-list">${rows}</div>` : ""}`;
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
  const fmtCount = (it.formats || []).length;
  const hobbyCount = (it.relatedHobbies || []).length;
  const metaParts = [];
  if (fmtCount) metaParts.push(`${fmtCount} format${fmtCount === 1 ? "" : "s"}`);
  if (hobbyCount) metaParts.push(`${hobbyCount} hobb${hobbyCount === 1 ? "y" : "ies"}`);

  return `
    <div class="hairline-row int-row ${it.umbrella ? "is-umbrella" : ""} ${status === "following" ? "is-following" : ""} ${status === "curious" ? "is-curious" : ""} ${status === "dismissed" ? "is-dismissed" : ""}" data-int-open="${escapeHtml(it.id)}">
      <div class="hairline-main">
        <div class="hairline-title-line">
          ${showThemeDot ? `<span class="domain-dot" style="background:${theme?.color || "var(--accent)"}"></span>` : ""}
          <span class="hairline-title"><button type="button" class="card-primary-btn" aria-label="Open ${escapeHtml(it.name)}">${escapeHtml(it.name)}</button></span>
          ${it.umbrella ? '<span class="micro-badge">Hub</span>' : ""}
          ${hasNote ? '<span class="micro-dot" title="Has note" role="img" aria-label="Has note"></span>' : ""}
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
  const formats = (it.formats || []).map((f) => INTEREST_FORMAT_LABELS[f] || f);
  const metaParts = formats.slice(0, 3);
  if (formats.length > 3) metaParts.push(`+${formats.length - 3}`);

  return `
    <article class="int-card ${it.umbrella ? "is-umbrella" : ""} ${status === "following" ? "is-following" : ""} ${status === "curious" ? "is-curious" : ""} ${status === "dismissed" ? "is-dismissed" : ""}" data-int-open="${escapeHtml(it.id)}" style="--c:${theme?.color || "var(--accent)"}">
      <div class="int-card-top">
        <span class="int-theme-label">
          <span class="domain-dot" style="background:${theme?.color || "var(--accent)"}"></span>
          ${escapeHtml(theme?.short || it.theme)}
          ${it.umbrella ? '<span class="micro-badge">Hub</span>' : ""}
          ${hasNote ? '<span class="micro-dot" title="Has note" role="img" aria-label="Has note"></span>' : ""}
        </span>
        <div class="hairline-actions" role="group" aria-label="Track ${escapeHtml(it.name)}">${renderStatusActions(it, status)}</div>
      </div>
      <h3 class="int-card-title"><button type="button" class="card-primary-btn" aria-label="Open ${escapeHtml(it.name)}">${escapeHtml(it.name)}</button></h3>
      <p class="int-card-tagline">${escapeHtml(it.tagline)}</p>
      <div class="int-card-foot">${escapeHtml(metaParts.join(" · "))}</div>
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
  const forYouEl = root.querySelector("[data-int-foryou]");
  if (forYouEl) forYouEl.innerHTML = renderInterestForYouHtml(data, f, state);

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
    });

    const openCount = links.filter((l) => !l.done).length;
    if (summaryEl) summaryEl.textContent = `${openCount} to check out · ${links.length - openCount} done`;
    if (gridEl) {
      gridEl.className = "int-queue-wrap";
      gridEl.innerHTML = renderInterestQueueHtml(links, intById, themeMap, state);
    }
    if (emptyEl) {
      emptyEl.textContent = is.savedLinks.length
        ? "No saved links match these filters."
        : "Nothing saved yet. Tap + Queue on anything and it waits for you here.";
      emptyEl.classList.toggle("hidden", links.length > 0);
    }
    return;
  }

  const items = filterInterests(data, f, state);
  const layout = f.layout === "grid" ? "grid" : "list";

  if (summaryEl) {
    // Read out as someone types or filters, so the result count comes first.
    const narrowed = f.query.trim() || ["theme", "tone", "format"].some((k) => f[k] !== "all") || f.status !== "active";
    const shown = narrowed ? `${items.length} ${items.length === 1 ? "topic" : "topics"} shown · ` : "";
    summaryEl.textContent = `${shown}${countKnown(data, is.following)} following · ${countKnown(data, is.curious)} curious · ${is.savedLinks.length} saved`;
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

export function countActiveInterestPanelFilters(f) {
  const def = createInterestFilters();
  let n = 0;
  for (const k of ["status", "tone", "format"]) if (f[k] !== def[k]) n += 1;
  return n;
}

export function renderInterestsView(root, data, f, state, ui = {}) {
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
  const filtersOpen = Boolean(ui?.filtersOpen);
  const panelFilterCount = countActiveInterestPanelFilters(f);
  const inQueue = f.status === "queue";
  const canReset = hasActiveInterestFilters(inQueue ? { ...f, status: "active" } : f);

  const statusCounts = {
    active: activeCount,
    following: countKnown(data, is.following),
    curious: countKnown(data, is.curious),
    queue: is.savedLinks.filter((l) => !l.done).length,
    dismissed: countKnown(data, is.dismissed),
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
    return `<button type="button" class="seg-btn ${active ? "active" : ""}" data-int-status-tab="${o.id}" aria-pressed="${active}">${o.label}${o.id !== "active" && cnt ? ` <span class="tabular">${cnt}</span>` : ""}</button>`;
  }).join("");

  root.innerHTML = `
    <div class="int-wrap">
      <header class="view-bar">
        <div class="view-bar-title">
          <h1>Curious</h1>
          <span class="view-bar-meta tabular">Something to watch, hear or read · ${activeCount} topics</span>
        </div>
        <div class="view-bar-actions">
          <div class="search-wrap view-search">
            <span class="search-icon" aria-hidden="true">⌕</span>
            <input id="int-search" type="search" aria-label="Search interests" value="${escapeHtml(f.query)}" placeholder="Search topics or rabbit holes…" autocomplete="off" />
            <kbd class="search-hint">/</kbd>
          </div>
        </div>
      </header>

      ${inQueue || f.status === "dismissed" ? "" : renderInterestNowHtml(data, f, state, ui?.choice)}

      <div class="int-strip-row" role="group" aria-label="Filter interests by theme">${themeChips}</div>
      ${activeTheme ? `<p class="int-theme-desc">${escapeHtml(activeTheme.description)}</p>` : ""}

      ${inQueue ? "" : `<div class="int-mobile-filter-row">
        <button type="button" class="btn btn-sm" data-int-filters-toggle="1" aria-expanded="${filtersOpen}" aria-controls="int-filters-panel">
          <span>Filters</span>
          ${panelFilterCount > 0 ? `<span class="nav-pill tabular">${panelFilterCount}</span>` : ""}
        </button>
        ${canReset ? '<button type="button" class="btn btn-sm btn-ghost" data-int-reset>Reset</button>' : ""}
      </div>`}

      <div id="int-filters-panel" class="int-toolbar int-filters-panel${filtersOpen && !inQueue ? " is-open" : ""}">
        <div class="segmented" role="group" aria-label="Filter by status">${statusTabs}</div>
        <div class="int-toolbar-right">
          ${inQueue ? "" : `<select id="int-tone" class="select-inline select-compact" aria-label="Filter by tone">
            <option value="all" ${f.tone === "all" ? "selected" : ""}>Tone: Any</option>
            ${allTones.map((t) => `<option value="${escapeHtml(t)}" ${f.tone === t ? "selected" : ""}>${escapeHtml(INTEREST_TONE_LABELS[t] || t)}</option>`).join("")}
          </select>`}
          <select id="int-format" class="select-inline select-compact" aria-label="Filter by format">
            <option value="all" ${f.format === "all" ? "selected" : ""}>Format: Any</option>
            ${allFormats.map((fm) => `<option value="${escapeHtml(fm)}" ${f.format === fm ? "selected" : ""}>${escapeHtml(INTEREST_FORMAT_LABELS[fm] || fm)}</option>`).join("")}
          </select>
          ${inQueue ? "" : `<select id="int-sort" class="select-inline select-compact" aria-label="Sort interests">
            <option value="curated" ${f.sort === "curated" ? "selected" : ""}>Sort: Curated</option>
            <option value="following" ${f.sort === "following" ? "selected" : ""}>Sort: Saved first</option>
            <option value="alpha" ${f.sort === "alpha" ? "selected" : ""}>Sort: A → Z</option>
          </select>
          <div class="segmented" role="group" aria-label="Interests layout">
            <button type="button" class="seg-btn ${layout === "list" ? "active" : ""}" data-int-layout="list" aria-pressed="${layout === "list"}">List</button>
            <button type="button" class="seg-btn ${layout === "grid" ? "active" : ""}" data-int-layout="grid" aria-pressed="${layout === "grid"}">Grid</button>
          </div>`}
          ${canReset ? '<button type="button" class="btn btn-sm btn-ghost int-desktop-reset" data-int-reset>Reset</button>' : ""}
        </div>
      </div>

      <span class="sr-only" data-int-summary aria-live="polite"></span>
      <div data-int-foryou></div>
      ${inQueue ? "" : '<h2 class="sr-only">All topics</h2>'}
      <div data-int-grid></div>
      <div class="empty-state hidden" data-int-empty>No interests match these filters. Clear a filter or switch status.</div>
    </div>`;

  renderInterestsResults(root, data, f, state);
}

export function renderInterestDrawer(interest, data, allHobbies, state, { openGroups = new Set() } = {}) {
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
    <p style="margin:4px 0 0;color:var(--text-secondary);font-size:0.9rem">${escapeHtml(interest.tagline)}</p>
    <div class="drawer-head-actions">${renderShareButton("interest", interest.id)}</div>`;

  const toneBadges = (interest.tones || []).map((t) => `<span class="badge">${escapeHtml(INTEREST_TONE_LABELS[t] || t)}</span>`).join("");

  const rabbitHtml = (interest.rabbitHoles || []).map((rh) => `<li>
      <span>${escapeHtml(rh)}</span>
      <a href="${escapeHtml(`https://duckduckgo.com/?q=${encodeURIComponent(rh)}`)}" target="_blank" rel="noopener noreferrer" aria-label="Search the web: ${escapeHtml(rh)}">Search ↗</a>
    </li>`).join("");

  const lead = interestStartPick(interest, state);
  const finished = finishedPickUrls(is);
  const begun = (interest.starterPicks || []).some((p) => finished.has(safeUrl(p.url)));
  const leadHtml = lead ? renderInterestPickHtml(interest, lead, state, { lead: begun ? "Try next" : "Start with this" }) : "";
  const groupsHtml = renderInterestPickGroups(interest, state, lead, openGroups);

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

  body.innerHTML = `
    <div class="drawer-section">
      <div class="pill-group" style="margin-bottom:6px">${toneBadges}</div>
      <p style="margin:0;color:var(--text-secondary);font-size:0.9rem;line-height:1.58">${escapeHtml(interest.summary)}</p>
    </div>

    ${leadHtml}

    ${groupsHtml}

    ${rabbitHtml ? `<div class="drawer-section"><h3>Rabbit Holes</h3><ul class="int-rabbit-list">${rabbitHtml}</ul></div>` : ""}

    <div class="drawer-section">
      <h3>Notes</h3>
      <textarea id="int-note-input" aria-label="Notes" rows="3" placeholder="Jot down a podcast, book, theory, or thread to check out later..." data-int-note-id="${escapeHtml(interest.id)}">${escapeHtml(noteVal)}</textarea>
    </div>

    ${relIntsHtml}
    ${relHobbiesHtml}`;

  footer.innerHTML = `
    <div class="pill-group">
      <button type="button" class="btn btn-sm ${status === "following" ? "btn-solid" : ""}" data-int-status="following" data-int-id="${escapeHtml(interest.id)}" aria-pressed="${status === "following"}">${status === "following" ? "✓ Following" : "+ Follow"}</button>
      <button type="button" class="btn btn-sm ${status === "curious" ? "btn-primary" : ""}" data-int-status="curious" data-int-id="${escapeHtml(interest.id)}" aria-pressed="${status === "curious"}">${status === "curious" ? "★ Curious" : "☆ Curious"}</button>
    </div>
    <div class="pill-group">
      <button type="button" class="btn btn-sm ${status === "dismissed" ? "" : "btn-danger"}" data-int-status="dismissed" data-int-id="${escapeHtml(interest.id)}">${status === "dismissed" ? "Restore" : "Dismiss"}</button>
    </div>`;
}
