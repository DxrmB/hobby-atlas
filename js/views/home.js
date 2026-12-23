// The Home screen: three doors, what you have on the go, and a few ideas for today.
import { escapeHtml, safeUrl, splitSafety } from "../utils.js";
import { renderIcon, renderHobbyIconTile } from "../icons.js";
import { getStartedUseful, getNextUsefulStep, getUsefulProgress } from "./useful.js";
import { getInterestState, INTEREST_FORMAT_LABELS } from "./interests.js";

export const HOME_TIMES = [
  { id: "any", label: "Any time" },
  { id: "short", label: "10 minutes" },
  { id: "hour", label: "An hour" },
  { id: "long", label: "An afternoon" },
];

const HOME_DOORS = [
  { go: "explore", icon: "sparkles", title: "Something fun", line: "Hobbies to try" },
  { go: "useful", icon: "wrench", title: "Something useful", line: "Skills worth knowing" },
  { go: "interests", icon: "compass", title: "Something to be curious about", line: "Things to watch, hear or read" },
];

// Familiar, gentle ideas that are offered before anything else. Edit freely.
const HOME_FRIENDLY_HOBBIES = new Set([
  "daily-walking", "daily-reading", "crosswords", "word-games", "lichess", "nonograms", "photography",
  "urban-sketching", "poetry", "paper-airplanes", "knot-tying", "clothing-mending", "pressed-flowers",
  "herb-windowsill-gardening", "cloud-spotting", "naked-eye-astronomy", "merlin-bird-id", "inaturalist",
  "entomology", "stone-skipping", "forest-bathing", "geocaching", "home-workouts", "podcast-listening",
  "music-digging-albums", "micro-fiction-drabbles", "decluttering-organising", "classic-card-games",
  "book-clubs", "hosting-dinner-parties", "thrift-value-hunting", "street-art-hunting", "volunteering",
  "butterfly-watching",
]);
const HOME_FRIENDLY_SKILLS = new Set([
  "home-cooking", "laundry-care", "online-safety", "daily-walking", "personal-budgeting", "home-cleaning",
  "first-aid", "household-diy-fixes", "food-shopping-meal-planning", "study-skills", "clothing-mending",
]);

// What fits each amount of time, going by how long a go lasts and how long it takes to set up.
const HOME_HOBBY_FITS = {
  any: (h) => h.setup !== "heavy",
  short: (h) => h.session === "flexible" && h.setup === "quick",
  hour: (h) => (h.session === "flexible" || h.session === "short") && h.setup !== "heavy",
  long: (h) => h.session === "block" || h.session === "half-day",
};
// Picks carry no running time, so this goes by what kind of thing they are.
const HOME_PICK_FITS = {
  any: ["article", "essay", "newsletter", "video-essay", "podcast", "documentary", "film", "live-feed", "oral-history"],
  short: ["article", "essay", "newsletter"],
  hour: ["video-essay", "podcast"],
  long: ["documentary", "film", "book"],
};
const HOME_REFERENCE_RE = /^https?:\/\/([a-z0-9-]+\.)*(wikipedia|reddit)\.(com|org)\//i;
const HOME_SESSION_WORDS = {
  flexible: "Stop whenever you like",
  short: "30–60 minutes a go",
  block: "1–3 hours a go",
  "half-day": "Half a day",
  "full-day": "A whole day",
};
const HOME_CARRY_HOBBIES = 3;
const HOME_CARRY_SKILLS = 2;
const HOME_CARRY_PICKS = 2;

// A fixed scramble of a string: the same day gives the same order, the next day another.
function homeHash(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  return (hash ^ (hash >>> 13)) >>> 0;
}

function orderForDay(items, day, keyOf, rankOf) {
  return items
    .map((item) => ({ item, rank: rankOf(item), hash: homeHash(`${day}|${keyOf(item)}`) }))
    .sort((a, b) => a.rank - b.rank || a.hash - b.hash)
    .map((x) => x.item);
}

// Free, no club or car needed, gentle to start and nothing needing a safety warning.
export function homeHobbyPool(hobbies, state, time = "any") {
  const skip = new Set([...(state.dismissed || []), ...(state.tried || []), ...(state.active || []), ...(state.shortlisted || [])]);
  const fits = HOME_HOBBY_FITS[time] || HOME_HOBBY_FITS.any;
  return hobbies.filter((h) => !skip.has(h.id) && h.cost === "free" && h.learningCurve === "easy"
    && !h.location?.required && !h.needsCar && !h.ageLegal && fits(h) && !splitSafety(h.summary).note);
}

// Skills with a checklist, nothing ticked yet, that can be begun at home.
export function homeSkillPool(items, state) {
  const dismissed = new Set(state.dismissed || []);
  return items.filter((item) => item.checklist.length && !dismissed.has(item.id) && !item.ageLegal
    && !item.hobby?.location?.required && !getUsefulProgress(item, state).done);
}

// One openable pick per topic, never a list of more sources or something to join.
export function homePickPool(interests, state, time = "any") {
  const is = getInterestState(state);
  const formats = HOME_PICK_FITS[time] || HOME_PICK_FITS.any;
  const seen = new Set([...is.finished, ...is.opened, ...is.savedLinks.map((l) => l.url)]);
  return (interests?.interests || []).filter((it) => !is.dismissed.includes(it.id)).map((interest) => ({
    interest,
    picks: (interest.starterPicks || []).filter((p) => {
      const url = safeUrl(p.url);
      return url && !p.hub && formats.includes(p.format) && !seen.has(url) && !HOME_REFERENCE_RE.test(url);
    }),
  })).filter((topic) => topic.picks.length);
}

// The three ideas on screen. They stay put for the day: `kept` holds what is
// showing, so saving or opening one does not swap it for another under you.
export function chooseHomeIdeas({ hobbies, usefulItems, interests, state, day, time = "any", offset = 0, kept = null }) {
  const key = `${day}|${time}|${offset}`;
  const prev = kept?.key === key ? kept : null;
  const at = (list) => (list.length ? list[offset % list.length] : null);

  const gone = new Set(state.dismissed || []);
  let hobby = prev?.hobbyId ? hobbies.find((h) => h.id === prev.hobbyId && !gone.has(h.id)) || null : null;
  hobby ||= at(orderForDay(homeHobbyPool(hobbies, state, time), day, (h) => h.id,
    (h) => (HOME_FRIENDLY_HOBBIES.has(h.id) ? 0 : 1)));

  let skill = prev?.skillId ? usefulItems.find((x) => {
    if (x.id !== prev.skillId || gone.has(x.id)) return false;
    const { done, total } = getUsefulProgress(x, state);
    return done < total;
  }) || null : null;
  skill ||= at(orderForDay(homeSkillPool(usefulItems, state).filter((x) => x.id !== hobby?.id), day, (x) => x.id,
    (x) => (HOME_FRIENDLY_SKILLS.has(x.id) ? 0 : 1)));

  const is = getInterestState(state);
  let pick = null;
  if (prev?.url) {
    const interest = (interests?.interests || []).find((it) => it.id === prev.interestId);
    const found = interest?.starterPicks?.find((p) => safeUrl(p.url) === prev.url);
    if (found && !is.dismissed.includes(interest.id) && !is.finished.includes(prev.url)) pick = { interest, pick: found, url: prev.url };
  }
  if (!pick) {
    // Topics you follow or are curious about first, then the easy ones.
    const rank = ({ interest }) => (is.following.includes(interest.id) || is.curious.includes(interest.id) ? 0
      : interest.theme === "casual" ? 1 : 2);
    const topic = at(orderForDay(homePickPool(interests, state, time), day, (t) => t.interest.id, rank));
    if (topic) {
      const first = orderForDay(topic.picks, day, (p) => p.url, () => 0)[0];
      pick = { interest: topic.interest, pick: first, url: safeUrl(first.url) };
    }
  }

  return {
    hobby,
    skill,
    pick,
    kept: { key, hobbyId: hobby?.id || null, skillId: skill?.id || null, interestId: pick?.interest.id || null, url: pick?.url || null },
  };
}

// What the person already has on the go: their hobbies, part-done checklists and queued picks.
export function getHomeCarryOn({ hobbies, usefulItems, state }) {
  const byId = new Map(hobbies.map((h) => [h.id, h]));
  const active = (state.active || []).filter((id) => byId.has(id));
  const saved = (state.shortlisted || []).filter((id) => byId.has(id) && !active.includes(id));
  const own = [
    ...active.map((id) => ({ hobby: byId.get(id), why: "You’re doing this" })),
    ...saved.map((id) => ({ hobby: byId.get(id), why: "On your shortlist" })),
  ];
  const skills = getStartedUseful(usefulItems, state);
  const picks = getInterestState(state).savedLinks.filter((l) => !l.done && safeUrl(l.url));
  return {
    hobbies: own.slice(0, HOME_CARRY_HOBBIES),
    skills: skills.slice(0, HOME_CARRY_SKILLS),
    picks: picks.slice(0, HOME_CARRY_PICKS),
    total: own.length + skills.length + picks.length,
  };
}

function renderCarryRow(attrs, tile, name, line) {
  return `<li><button type="button" class="home-row" ${attrs}>
      ${tile}
      <span class="home-row-text"><span class="home-row-name">${escapeHtml(name)}</span><span class="home-row-line">${escapeHtml(line)}</span></span>
      <span class="home-chevron" aria-hidden="true">›</span>
    </button></li>`;
}

function renderCarryOn(carry, state, interests) {
  if (!carry.total) return "";
  const topicName = (id) => interests?.interests?.find((it) => it.id === id)?.name || "";
  const rows = [
    ...carry.hobbies.map(({ hobby, why }) => renderCarryRow(
      `data-open-hobby="${escapeHtml(hobby.id)}"`, renderHobbyIconTile(hobby, "icon-tile-sm"), hobby.name, why,
    )),
    ...carry.skills.map((item) => renderCarryRow(
      `data-open-useful="${escapeHtml(item.id)}"`, renderHobbyIconTile(item.hobby || item, "icon-tile-sm"), item.name,
      `Next: ${getNextUsefulStep(item, state)?.text || "carry on"}`,
    )),
    ...carry.picks.map((link) => {
      const url = safeUrl(link.url);
      const line = [INTEREST_FORMAT_LABELS[link.format] || link.format, topicName(link.interestId), "in your queue"].filter(Boolean).join(" · ");
      return `<li><a class="home-row" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" data-int-pick-link data-pick-url="${escapeHtml(url)}">
          <span class="hobby-icon-tile icon-tile-sm">${renderIcon("book")}</span>
          <span class="home-row-text"><span class="home-row-name">${escapeHtml(link.title)}</span><span class="home-row-line">${escapeHtml(line)}</span></span>
          <span class="home-chevron" aria-hidden="true">↗</span>
        </a></li>`;
    }),
  ].join("");
  return `
    <section class="home-block" aria-labelledby="home-carry-title">
      <div class="home-block-head">
        <h2 id="home-carry-title">Carry on</h2>
        <button type="button" class="btn btn-sm btn-ghost" data-home-go="bench">See all in My Bench</button>
      </div>
      <ul class="home-rows">${rows}</ul>
    </section>`;
}

function renderIdeaCard({ kind, tile, title, line, meta = "", actions }) {
  return `
    <article class="home-idea">
      <p class="home-idea-kind">${escapeHtml(kind)}</p>
      <div class="home-idea-head">${tile}<h3>${escapeHtml(title)}</h3></div>
      <p class="home-idea-line">${escapeHtml(line)}</p>
      ${meta ? `<p class="home-idea-meta">${escapeHtml(meta)}</p>` : ""}
      <div class="home-idea-actions">${actions}</div>
    </article>`;
}

function renderIdeas({ hobby, skill, pick }, state, time, waiting) {
  const cards = [];
  if (hobby) {
    cards.push(renderIdeaCard({
      kind: "Something fun",
      tile: renderHobbyIconTile(hobby, "icon-tile-sm"),
      title: hobby.name,
      line: hobby.tagline,
      meta: ["Free", HOME_SESSION_WORDS[hobby.session]].filter(Boolean).join(" · "),
      actions: `<button type="button" class="btn btn-sm btn-primary" data-open-hobby="${escapeHtml(hobby.id)}" aria-label="How to start: ${escapeHtml(hobby.name)}">How to start</button>`,
    }));
  }
  if (skill) {
    const { done } = getUsefulProgress(skill, state);
    const step = getNextUsefulStep(skill, state);
    cards.push(renderIdeaCard({
      kind: "Something useful",
      tile: renderHobbyIconTile(skill.hobby || skill, "icon-tile-sm"),
      title: skill.name,
      line: step ? `${done ? "Next" : "First step"}: ${step.text}` : skill.tagline,
      meta: "A short checklist, one step at a time",
      actions: `<button type="button" class="btn btn-sm btn-primary" data-open-useful="${escapeHtml(skill.id)}" aria-label="See the checklist: ${escapeHtml(skill.name)}">See the checklist</button>`,
    }));
  }
  if (pick) {
    cards.push(renderIdeaCard({
      kind: "Something to be curious about",
      tile: `<span class="hobby-icon-tile icon-tile-sm">${renderIcon("compass")}</span>`,
      title: pick.pick.title,
      line: pick.pick.note || pick.interest.tagline,
      meta: `${INTEREST_FORMAT_LABELS[pick.pick.format] || pick.pick.format} · ${pick.interest.name}`,
      actions: `<a class="btn btn-sm btn-primary" href="${escapeHtml(pick.url)}" target="_blank" rel="noopener noreferrer" data-int-pick-link data-pick-url="${escapeHtml(pick.url)}" aria-label="Open ${escapeHtml(pick.pick.title)}">Open ↗</a>
        <button type="button" class="btn btn-sm btn-ghost" data-int-open="${escapeHtml(pick.interest.id)}" aria-label="About this topic: ${escapeHtml(pick.interest.name)}">About this topic</button>`,
    }));
  } else if (waiting.interests) {
    cards.push(`<div class="home-idea home-idea-wait">Finding something to read or watch…</div>`);
  }
  if (waiting.data) return `<p class="home-wait">Finding some ideas…</p>`;
  if (!cards.length) return `<p class="home-wait">Nothing fits that just now. Try another amount of time.</p>`;
  const nothingFun = !hobby && time !== "any" ? `<p class="home-wait">No new hobby fits that just now. Try another amount of time.</p>` : "";
  return `<div class="home-ideas">${cards.join("")}</div>${nothingFun}`;
}

export function renderHomeView(root, {
  state, hobbies = [], usefulItems = [], interests = null, time = "any", ideas = null, loading = {},
}) {
  if (!root) return;
  const doors = HOME_DOORS.map((d) => `
    <li><button type="button" class="home-door" data-home-go="${d.go}">
      <span class="home-door-icon">${renderIcon(d.icon)}</span>
      <span class="home-door-text"><span class="home-door-title">${escapeHtml(d.title)}</span><span class="home-door-line">${escapeHtml(d.line)}</span></span>
      <span class="home-chevron" aria-hidden="true">›</span>
    </button></li>`).join("");
  const carry = getHomeCarryOn({ hobbies, usefulItems, state });
  const chips = HOME_TIMES.map((t) => `<button type="button" class="chip ${t.id === time ? "active" : ""}" data-home-time="${t.id}" aria-pressed="${t.id === time}">${escapeHtml(t.label)}</button>`).join("");
  root.innerHTML = `
    <div class="home-wrap">
      <header class="home-head">
        <h1>What do you fancy doing?</h1>
      </header>
      <ul class="home-doors">${doors}</ul>
      <button type="button" class="home-quiz" data-home-go="quiz">
        <span>${state.quiz ? "See your quiz matches" : "Not sure? Answer a few questions"}</span>
        <span class="home-chevron" aria-hidden="true">→</span>
      </button>
      ${renderCarryOn(carry, state, interests)}
      <section class="home-block" aria-labelledby="home-ideas-title">
        <div class="home-block-head">
          <h2 id="home-ideas-title">Ideas for today</h2>
          ${loading.data ? "" : `<button type="button" class="btn btn-sm" data-home-shuffle>↻ Show me others</button>`}
        </div>
        <p class="home-times-label" id="home-times-label">How long have you got?</p>
        <div class="home-times" role="group" aria-labelledby="home-times-label">${chips}</div>
        ${renderIdeas(ideas || { hobby: null, skill: null, pick: null }, state, time, loading)}
      </section>
    </div>`;
}
