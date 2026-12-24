// The Home screen: one search, three doors, what you have on the go, and a few ideas for today.
import { escapeHtml, safeUrl, splitSafety } from "../utils.js";
import { renderIcon, renderHobbyIconTile } from "../icons.js";
import { getStartedUseful, getNextUsefulStep, getUsefulProgress, searchUsefulItems } from "./useful.js";
import { getInterestState, savedTopicIds, interestPickKind, INTEREST_FORMAT_LABELS, filterInterests, createInterestFilters } from "./interests.js";
import { prepareSearch, searchSupport } from "../search.js";

export const HOME_TIMES = [
  { id: "any", label: "Any time" },
  { id: "short", label: "10 minutes" },
  { id: "hour", label: "An hour" },
  { id: "long", label: "An afternoon" },
];

const HOME_BORED = /\b(bored|boredom)\b|^((this|everything|life) is |so |i am |im |i'm )?boring[\s?!.]*$|^(nothing to do|(something|anything|things)( fun)? to do( today| tonight| now)?|what now|what (can|should) i do( today| tonight| now)?)[\s?!.]*$|^((i (want|need)( to)?|find me|give me|help me find) )?((try |learn |find |start )?(something|anything) (new|different)|(try |find |start )?(a )?new hobby|(a )?hobby|(i )?need a hobby)[\s?!.]*$|^(i am |im |i'm )?(not sure|no idea)( what (to do|i want( to do)?))?[\s?!.]*$|^(dunno|idk)[\s?!.]*$|^i (dont|don't|do not) know what (to do|i want( to do)?)[\s?!.]*$/i;
const HOME_LEISURE = /\b(something|anything|stuff|things)\s+to\s+(watch|read|listen)\b|\b(watch|read|listen)\b.*\b(tonight|today)\b/i;

// Sentences that say what someone is after instead of naming it.
const HOME_ASK_LEAD = /^(please )?(i (want|need|would like)( to)?|id like( to)?|can you|find me|give me|show me|looking for) /;
const HOME_ASK_TRAIL = /( (please|tonight|today|now|right now|this evening))+$/;
const HOME_ASK_TRAVEL = / (on|for|during) (the |a |my )?(school )?(bus|train|commute|car journey|long journey|journey|way home|way to school|way into town)( home| to school| journey| ride| into town)?$/;
const HOME_ASK_KIND = /^(something|anything|stuff|things?)( good| fun| new| nice)? to (listen|listen to|hear|watch|read)$/;
// What may stand in front of "on the bus".
const HOME_ASK_MOVING = /^$|^(bored|im bored|(something|anything|stuff|things?)( good| fun)?( to (do|listen|listen to|hear|watch|read))?|to (do|listen|listen to|watch|read)|listen|listen to|podcasts?|music|what (can|should) i do)$/;
const HOME_ASK_DEEP = /^(what (can|could|should) i )?(get|be|become) (really |very |properly |actually )?(good|great|better) at( something| anything)?$|^(something|a skill|a hobby) (to|i can) (master|(get|become) (really |very |properly )?(good|great) at)$/;
const HOME_ASK_AT = /^(get|become|be) (really |very |properly )?(good|better) at (?!something$|anything$)/;
const HOME_ASK_SPARE = /^((i have|ive|ive got|got|have got|i got)( got)? )?(a spare |an? |one |1 |half an )?(hour|(5|10|15|20|30|45|five|ten|a few|few) (min|mins|minutes)|afternoon)( free| spare| to (kill|fill|spare))?$/;
// A free day with nothing named: a few longer ideas.
const HOME_ASK_DAY = /^((what (can|could|should) (i|we) do|(something|things?)( fun| good)? to do|ideas?( for)?) (on |at |for |this |the )?(a |the )?(weekend|saturday|sunday|day off)|(weekend|saturday|sunday|day off) (ideas?|plans|activities)|(on |for )?(my |a )day off)$/;
const HOME_ASK_MORNING = /^((what (can|could|should) i do|something( fun)? (to do|for)|ideas?( for)?) )?((on|in|for) )?((a|the|this) )?(((saturday|sunday|weekend) )?mornings?( before (school|work))?|before (school|work))$/;
// Leaving home is a list of skills, not a hobby to search for.
const HOME_ASK_MOVING_OUT = /^((i am|im) )?(moving out|moving into (my )?(own |first |new )?(place|flat|apartment|house)|living (on my own|alone) for the first time|(my )?first (flat|apartment))( of home)?( soon| next (week|month|year))?$/;
const MOVING_OUT_SKILLS = ["home-cooking", "personal-budgeting", "laundry-care", "home-cleaning", "bills-and-tax", "household-diy-fixes"];
// "What should I learn before moving out" asks for the same list.
const HOME_ASK_MOVING_LEARN = /^(what|which|things|skills)( [a-z]+){0,6}? (move|moving|moves) out( of home)?( soon| next (week|month|year))?$/;
// Money worries are answered with skills, not hobbies.
const HOME_ASK_MONEY = /\b((stress(ed)?|worr(y|ied|ying)|anxious|struggling)( (out|sick))?( (about|with|over))? (money|bills|rent|debt)|(money|debt) (worries|problems|stress|troubles?)|in debt)\b/;
const MONEY_SKILLS = ["personal-budgeting", "bills-and-tax", "food-shopping-meal-planning"];
const CHILD_QUERY = /\b(kids?|child|children|toddlers?|grand(son|daughter|children|kids?)|\d{1,2} ?(year|yr)s? ?old)\b/i;
// Someone who wants to do something gets hobbies and skills before things to read about it.
const HOME_DOING = /^(how (do|can) i |how to |i want to |id like to )?(learn|cook|make|fix|grow|build|play|join)\b|\b(near (me|us)|nearby)\b/i;
const HOME_ASK_TIMES = [
  ["short", /\b(5|10|15|five|ten|few) (min|mins|minutes)\b/],
  ["hour", /\bhour\b|\b(20|30|45) (min|mins|minutes)\b/],
  ["long", /\b(afternoon|all day|weekend)\b/],
];
const HOME_KIND_WORDS = { listen: "listen to", watch: "watch", read: "read" };
const HOME_READY_SHOWN = 3;
// Things that can be worked at for years without much money, offered to someone who wants to get good.
const HOME_DEEP_HOBBIES = new Set([
  "lichess", "drawing", "photography", "home-cooking", "songwriting", "juggling", "coding-side-projects",
  "urban-sketching", "making-videos", "calisthenics-skills",
]);
const HOME_DEEP_SHOWN = 4;
const HOME_MOVING_SHOWN = 3;

// What a sentence is asking for, or null when it should be searched as words.
export function readHomeAsk(typed) {
  const plain = String(typed || "").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim()
    .replace(HOME_ASK_LEAD, "").replace(HOME_ASK_TRAIL, "");
  if (!plain) return null;
  const moving = ` ${plain}`.match(HOME_ASK_TRAVEL);
  if (moving) {
    const rest = ` ${plain}`.slice(0, moving.index).trim();
    if (HOME_ASK_MOVING.test(rest)) {
      const kind = /\bwatch\b/.test(rest) ? "watch" : /\bread\b/.test(rest) ? "read" : "listen";
      return { type: "kind", kind, moving: moving[4] };
    }
  }
  const wanted = HOME_ASK_KIND.exec(plain);
  if (wanted) {
    const kind = wanted[3].startsWith("watch") ? "watch" : wanted[3] === "read" ? "read" : "listen";
    return { type: "kind", kind, moving: "" };
  }
  if (HOME_ASK_DEEP.test(plain)) return { type: "deep" };
  if (HOME_ASK_AT.test(plain)) return { type: "words", words: plain.replace(HOME_ASK_AT, "") };
  if (HOME_ASK_DAY.test(plain)) return { type: "bored", time: "long" };
  if (HOME_ASK_MORNING.test(plain)) return { type: "bored", time: "any" };
  if (HOME_ASK_MONEY.test(plain)) return { type: "money" };
  if (HOME_ASK_MOVING_LEARN.test(plain)) return { type: "movingOut" };
  if (HOME_ASK_MOVING_OUT.test(plain)) return { type: "movingOut" };
  if (HOME_ASK_SPARE.test(plain) || /\b(bored|boredom)\b/.test(plain)) {
    return { type: "bored", time: HOME_ASK_TIMES.find(([, re]) => re.test(plain))?.[0] || "any" };
  }
  return null;
}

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
  "butterfly-watching",
]);
const HOME_FRIENDLY_SKILLS = new Set([
  "home-cooking", "laundry-care", "online-safety", "daily-walking", "personal-budgeting", "home-cleaning",
  "first-aid", "household-diy-fixes", "food-shopping-meal-planning", "study-skills", "clothing-mending",
]);

// What fits each amount of time, going by how long a go lasts and how long it takes to set up.
const HOME_HOBBY_FITS = {
  // Something for an ordinary evening; whole afternoons have their own button.
  any: (h) => h.setup !== "heavy" && (h.session === "flexible" || h.session === "short"),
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
const HOME_CARRY_TOPICS = 2;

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

// Skills with a checklist, not saved and nothing ticked yet, that can be begun at home.
export function homeSkillPool(items, state) {
  const skip = new Set([...(state.dismissed || []), ...(state.shortlisted || [])]);
  return items.filter((item) => item.checklist.length && !skip.has(item.id) && !item.ageLegal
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

// A few picks to open straight away, one per topic: ones you follow, then the easy ones.
export function homeReadyPicks(interests, state, kind, day = "") {
  const is = getInterestState(state);
  const seen = new Set([...is.finished, ...is.opened]);
  const rank = (it) => (is.following.includes(it.id) || is.curious.includes(it.id) ? 0 : it.theme === "casual" ? 1 : 2);
  const topics = (interests?.interests || []).filter((it) => !is.dismissed.includes(it.id)).map((interest) => ({
    interest,
    pick: (interest.starterPicks || []).find((p) => {
      const url = safeUrl(p.url);
      // For listening, podcasts: radio streams and audio books do not travel well.
      return url && !p.hub && p.format !== "book" && (kind === "listen" ? p.format === "podcast" : interestPickKind(p) === kind)
        && !seen.has(url) && !HOME_REFERENCE_RE.test(url);
    }),
  })).filter((topic) => topic.pick);
  return orderForDay(topics, day, (t) => t.interest.id, (t) => rank(t.interest))
    .slice(0, HOME_READY_SHOWN).map((t) => ({ interest: t.interest, pick: t.pick, url: safeUrl(t.pick.url) }));
}

// Hobby rows for a sentence: `all` is how For fun would be filtered to show the rest.
function homeAskSection({ hobbies, state, day, label, fits, friendly, shown, preset }) {
  const gone = new Set(state.dismissed || []);
  const found = hobbies.filter((h) => !gone.has(h.id) && fits(h));
  const rows = orderForDay(found.filter((h) => friendly.has(h.id) && !h.ageLegal), day, (h) => h.id, () => 0)
    .slice(0, shown).map((h) => ({ id: h.id, item: h, score: 0, name: h.name, line: h.tagline }));
  if (!rows.length) return [];
  return [{ id: "hobbies", label, place: "For fun", go: "explore", rows, total: found.length, more: found.length > rows.length,
    all: { query: "", count: found.length, preset } }];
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

// The Monday of the week a day falls in, as YYYY-MM-DD.
export function weekStart(day) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

// One thing to try this week. It holds for the whole week, including after it is done.
export function chooseWeeklyTry({ hobbies, state, day }) {
  const monday = weekStart(day);
  const thisWeek = new Set((state.sessions || []).filter((s) => s.date >= monday).map((s) => s.hobbyId));
  const tried = new Set(state.tried || []);
  const pool = homeHobbyPool(hobbies, { dismissed: state.dismissed })
    .filter((h) => !tried.has(h.id) || thisWeek.has(h.id));
  const [hobby] = orderForDay(pool, `week-${monday}`, (h) => h.id, (h) => (HOME_FRIENDLY_HOBBIES.has(h.id) ? 0 : 1));
  return hobby ? { hobby, done: thisWeek.has(hobby.id), tried: tried.size } : null;
}

function renderWeekly(weekly) {
  if (!weekly) return "";
  const { hobby, done, tried } = weekly;
  const id = escapeHtml(hobby.id);
  const name = escapeHtml(hobby.name);
  const body = done
    ? `<p class="home-weekly-line">Done. That is ${tried} ${tried === 1 ? "thing" : "things"} you have tried. A new one arrives on Monday.</p>`
    : `<p class="home-weekly-line">${escapeHtml(hobby.firstTenMinutes?.[0] || hobby.tagline)}</p>`;
  const actions = done ? "" : `
        <button type="button" class="btn btn-sm btn-primary" data-open-hobby="${id}" aria-label="How to start: ${name}">How to start</button>
        <button type="button" class="btn btn-sm" data-weekly-done="${id}">I tried it</button>
        <button type="button" class="btn btn-sm btn-ghost" data-weekly-skip="${id}">Not for me</button>`;
  return `
      <section class="home-block home-weekly" aria-labelledby="home-weekly-title">
        <div class="home-weekly-head">
          ${renderHobbyIconTile(hobby, "icon-tile-sm")}
          <div><p class="home-idea-kind">This week, try</p><h2 id="home-weekly-title">${name}</h2></div>
        </div>
        ${body}
        <div class="home-idea-actions">${actions}
          <button type="button" class="btn btn-sm btn-ghost" data-weekly-remind>Remind me on Mondays</button>
        </div>
      </section>`;
}

// A weekly calendar entry, so a reminder needs no account or notifications.
export function weeklyReminderFile(day, url) {
  const next = new Date(`${weekStart(day)}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 7);
  const date = next.toISOString().slice(0, 10).replaceAll("-", "");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Otium//EN", "BEGIN:VEVENT", `UID:weekly-try-${date}@otium`,
    `DTSTAMP:${date}T000000Z`, `DTSTART:${date}T180000`, "DURATION:PT15M", "RRULE:FREQ=WEEKLY;BYDAY=MO",
    "SUMMARY:Try something new (Otium)", ...(url ? [`URL:${url}`, `DESCRIPTION:This week's idea is waiting at ${url}`] : []),
    "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
}

// What the person already has on the go: their hobbies, part-done checklists,
// saved skills, saved links and saved topics.
export function getHomeCarryOn({ hobbies, usefulItems, state, interests = null }) {
  const byId = new Map(hobbies.map((h) => [h.id, h]));
  // Useful-only skills are saved in the same list as hobbies.
  const skillById = new Map(usefulItems.filter((x) => !x.hobby).map((x) => [x.id, x]));
  const active = (state.active || []).filter((id) => byId.has(id));
  const saved = (state.shortlisted || []).filter((id) => (byId.has(id) || skillById.has(id)) && !active.includes(id));
  const skills = getStartedUseful(usefulItems, state);
  // A hobby whose checklist row is shown is not listed a second time.
  const ticking = new Set(skills.slice(0, HOME_CARRY_SKILLS).map((item) => item.id));
  const own = [
    ...active.map((id) => ({ hobby: byId.get(id), why: "You’re doing this" })),
    ...saved.map((id) => ({ hobby: byId.get(id) || skillById.get(id), why: "Saved", skill: !byId.has(id) })),
  ].filter((x) => !ticking.has(x.hobby.id));
  const picks = getInterestState(state).savedLinks.filter((l) => !l.done && safeUrl(l.url));
  const savedTopics = new Set(savedTopicIds(state));
  const topics = (interests?.interests || []).filter((it) => savedTopics.has(it.id));
  return {
    hobbies: own.slice(0, HOME_CARRY_HOBBIES),
    skills: skills.slice(0, HOME_CARRY_SKILLS),
    picks: picks.slice(0, HOME_CARRY_PICKS),
    topics: topics.slice(0, HOME_CARRY_TOPICS),
    total: own.length + skills.length + picks.length + topics.length,
  };
}

// ---- One search across For fun, Useful and Curious ----

export const HOME_SEARCH_MIN = 2;
const HOME_SEARCH_SHOWN = { hobbies: 4, skills: 3, topics: 3 };
const HOME_SEARCH_EXAMPLES = ["cooking", "music", "space"];
const HOME_CURVE_RANK = { easy: 0, moderate: 1, steep: 2 };
let homeWords = null;
const homeHurdles = (h) => (splitSafety(h.summary).note ? 2 : 0) + (h.location?.required ? 1 : 0);

// True when each word typed begins a word of the text, so "art" does not find "start".
function homeStartsWords(text, terms) {
  const words = ` ${String(text || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")}`;
  return terms.every((t) => words.includes(` ${t.replace(/[^\p{L}\p{N}]+/gu, " ")}`));
}

function homeSkillText(item) {
  return [item.name, item.tagline, item.summary, ...item.checklist.map((c) => c.text)].join(" ");
}

function homeTopicText(topic) {
  return [
    topic.name, topic.tagline, topic.summary, topic.theme, ...(topic.tones || []), ...(topic.formats || []),
    ...(topic.rabbitHoles || []), ...(topic.starterPicks || []).map((p) => `${p.title} ${p.note}`),
  ].join(" ");
}

// Words found only in checklists and picks are real words too, not typos to correct.
function homeWordList(usefulItems, interests) {
  if (homeWords?.interests !== interests || homeWords.skills !== usefulItems.length) {
    const summary = [...usefulItems.map(homeSkillText), ...(interests?.interests || []).map(homeTopicText)].join(" ");
    homeWords = { interests, skills: usefulItems.length, item: { summary } };
  }
  return homeWords.item;
}

// Why a topic matched, when its name and tagline do not show it.
function homeTopicLine(topic, terms) {
  const picks = topic.starterPicks || [];
  const titled = picks.find((p) => homeStartsWords(p.title, terms));
  if (titled) return `Pick: ${titled.title}`;
  const hole = (topic.rabbitHoles || []).find((r) => homeStartsWords(r, terms));
  if (hole) return `Includes: ${hole}`;
  const noted = picks.find((p) => homeStartsWords(`${p.title} ${p.note}`, terms));
  return noted ? `Pick: ${noted.title}` : topic.tagline;
}

/**
 * Results for the Home search box, best section first, or null when too little
 * is typed. Matching is the same as in each section: the hobby search (typos,
 * everyday words), the Useful checklist search and the Curious topic search.
 */
export function searchEverything({ query, hobbies = [], usefulItems = [], interests = null, state, day = "" }) {
  const typed = String(query || "").trim();
  if (typed.length < HOME_SEARCH_MIN) return null;
  const support = searchSupport(typed);
  if (support?.only) return { query: typed, corrected: null, support, sections: [] };
  const ask = readHomeAsk(typed);
  // "I'm bored" names nothing to look up; it gets a few ideas and the three ways in.
  if (ask?.type === "bored" || (!ask && HOME_BORED.test(typed))) {
    return { query: typed, corrected: null, bored: true, time: ask?.time || "any", sections: [] };
  }
  if (ask?.type === "movingOut" || ask?.type === "money") {
    const money = ask.type === "money";
    const rows = (money ? MONEY_SKILLS : MOVING_OUT_SKILLS).map((id) => usefulItems.find((x) => x.id === id)).filter(Boolean)
      .map((item) => ({ id: item.id, item: item.hobby || item, score: 0, name: item.name, line: item.tagline }));
    return { query: typed, corrected: null, support, ask, sections: rows.length
      ? [{ id: "skills", label: money ? "Worth knowing when money is tight" : "Worth knowing before you move", place: "Useful", go: "useful", rows, total: rows.length, more: false, all: { query: "", count: rows.length } }]
      : [] };
  }
  if (ask?.type === "words") return { ...searchEverything({ query: ask.words, hobbies, usefulItems, interests, state, day }), query: typed };
  if (ask?.type === "deep") {
    return { query: typed, corrected: null, ask, sections: homeAskSection({
      hobbies, state, day, label: "Worth getting good at", friendly: HOME_DEEP_HOBBIES, shown: HOME_DEEP_SHOWN,
      preset: "infinite", fits: (h) => h.skillCeiling === "infinite",
    }) };
  }
  if (ask?.type === "kind" && ask.moving) {
    return { query: typed, corrected: null, ask, ready: homeReadyPicks(interests, state, ask.kind, day), sections: homeAskSection({
      hobbies, state, day, label: "To do on the way", friendly: HOME_FRIENDLY_HOBBIES, shown: HOME_MOVING_SHOWN,
      preset: "onTheGo", fits: (h) => h.onTheGo,
    }) };
  }
  const topics = interests?.interests || [];
  // "Find me something to read" and "something to read" look up the same topics.
  const sought = ask?.type === "kind" ? `something to ${ask.kind}` : typed;
  const search = prepareSearch(
    [...hobbies, ...usefulItems.filter((x) => !x.hobby), ...topics, homeWordList(usefulItems, interests)],
    sought,
  );
  const terms = search.core;
  if (!terms.length) return null;
  const gone = new Set(state.dismissed || []);
  // A wish such as "free" or "at home" describes hobbies; skills and topics then need it in their name.
  const rate = (item, as = item) => (search.wish ? (homeStartsWords(item.name, terms) ? 5 : 0) : search.score(as));
  const leads = (item) => item.name.toLowerCase().startsWith(terms.join(" "));

  const hobbyHits = hobbies.map((h) => ({ item: h, score: search.score(h) })).filter((x) => x.score > 0)
    .sort((a, b) => gone.has(a.item.id) - gone.has(b.item.id) || b.score - a.score
      || (b.item.popularity || 0) - (a.item.popularity || 0)
      || (HOME_CURVE_RANK[a.item.learningCurve] ?? 3) - (HOME_CURVE_RANK[b.item.learningCurve] ?? 3)
      // Among equals, ones with no safety warning and no club to find come first.
      || homeHurdles(a.item) - homeHurdles(b.item)
      || a.item.name.localeCompare(b.item.name));
  const hobbyRows = hobbyHits.slice(0, HOME_SEARCH_SHOWN.hobbies).map(({ item, score }) => ({
    id: item.id, item, score, name: item.name, line: gone.has(item.id) ? "You hid this" : item.tagline,
  }));

  const listed = searchUsefulItems(usefulItems, terms.join(" ")).filter((x) => homeStartsWords(homeSkillText(x), terms));
  const listedAt = new Map(listed.map((x, i) => [x.id, i]));
  const skillHits = usefulItems
    .map((item) => ({ item, score: rate(item, item.hobby || item) }))
    .filter((x) => x.score > 0 || (!search.wish && listedAt.has(x.item.id)))
    .sort((a, b) => gone.has(a.item.id) - gone.has(b.item.id) || b.score - a.score
      || leads(b.item) - leads(a.item)
      || (listedAt.get(a.item.id) ?? listed.length) - (listedAt.get(b.item.id) ?? listed.length));
  // A daily-life hobby already shown above is not listed twice.
  const above = new Set(hobbyRows.map((x) => x.id));
  const skillRows = skillHits.filter((x) => !above.has(x.item.id)).slice(0, HOME_SEARCH_SHOWN.skills).map(({ item, score }) => {
    const step = score < 2 && item.checklist.find((c) => homeStartsWords(c.text, terms));
    return { id: item.id, item: item.hobby || item, score, name: item.name, line: step ? `Step: ${step.text}` : item.tagline };
  });

  const holding = new Set(filterInterests(interests, { ...createInterestFilters(), query: terms.join(" ") }, state)
    .filter((t) => homeStartsWords(homeTopicText(t), terms)).map((t) => t.id));
  const hiddenTopics = new Set(getInterestState(state).dismissed);
  // Something to do with a child should not turn up horror topics.
  const forChild = CHILD_QUERY.test(typed);
  const topicHits = topics.filter((t) => !hiddenTopics.has(t.id) && !(forChild && t.theme === "horror"))
    .map((item) => ({ item, score: rate(item) }))
    .filter((x) => x.score > 0 || (!search.wish && holding.has(x.item.id)))
    .sort((a, b) => b.score - a.score || leads(b.item) - leads(a.item));
  const topicRows = topicHits.slice(0, HOME_SEARCH_SHOWN.topics).map(({ item, score }) => ({
    id: item.id, item, score, name: item.name, line: score < 2 ? homeTopicLine(item, terms) : item.tagline,
  }));

  // "See all" opens a section with its own search, so it counts what that will show.
  // For fun corrects typos itself; the other two are given the words as understood.
  const words = terms.join(" ");
  const openHobbies = hobbyHits.filter((x) => !gone.has(x.item.id)).length;
  const sections = [
    { id: "hobbies", label: "Hobbies", place: "For fun", go: "explore", rows: hobbyRows, total: openHobbies,
      all: { query: sought, count: openHobbies } },
    { id: "skills", label: "Useful skills", place: "Useful", go: "useful", rows: skillRows, total: skillHits.length,
      all: { query: words, count: searchUsefulItems(usefulItems, words).length } },
    { id: "topics", label: "Curious topics", place: "Curious", go: "interests", rows: topicRows, total: topicHits.length,
      all: { query: words, count: filterInterests(interests, { ...createInterestFilters(), query: words }, state).length } },
  ].filter((s) => s.rows.length)
    // The section holding the closest match comes first; equal ones keep this order.
    // Someone after "something to watch" wants Curious before hobbies with "watching" in the name.
    .sort((a, b) => (HOME_LEISURE.test(sought) ? (b.id === "topics") - (a.id === "topics") : 0)
      || (HOME_DOING.test(sought) ? (a.id === "topics") - (b.id === "topics") : 0)
      || b.rows[0].score - a.rows[0].score
      // Among equal ones, a title that begins with the words ("study skills") wins.
      || leads(b.rows[0]) - leads(a.rows[0]));
  // Offer "See all" only when there is more to see than is listed here.
  for (const s of sections) s.more = s.total > s.rows.length && s.all.count > s.rows.length;
  // Someone after something to open gets it first; hobbies with "watching" in the name can wait.
  if (ask?.type === "kind") {
    return { query: typed, corrected: null, ask, ready: homeReadyPicks(interests, state, ask.kind, day), sections: sections.filter((s) => s.id === "topics") };
  }
  return { query: typed, corrected: search.corrected, partial: search.partial, support, sections };
}

const HOME_SEARCH_NOUNS = {
  hobbies: ["hobby", "hobbies"],
  skills: ["useful skill", "useful skills"],
  topics: ["curious topic", "curious topics"],
};

// What a screen reader is told after typing.
export function describeHomeSearch(found) {
  if (!found) return "";
  if (found.support?.only) return found.support.text;
  if (found.bored) return "A few ideas, then three places to start";
  if (found.ready?.length) return `${found.ready.length} things to ${HOME_KIND_WORDS[found.ask.kind]}`;
  if (found.ask?.type === "deep" && found.sections.length) return `${found.sections[0].rows.length} hobbies worth getting good at`;
  if (!found.sections.length) return `Nothing matches ${found.query}`;
  const parts = found.sections.map((s) => {
    // The same number as on the "See all" button, when there is one.
    const count = s.more ? s.all.count : s.total || s.rows.length;
    return `${count} ${HOME_SEARCH_NOUNS[s.id][count === 1 ? 0 : 1]}`;
  });
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
  const lead = found.corrected ? `Showing results for ${found.corrected}. ` : found.partial ? "No exact match. Closest: " : "";
  return `${lead}${list} found`;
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
    ...carry.hobbies.map(({ hobby, why, skill }) => renderCarryRow(
      `data-open-${skill ? "useful" : "hobby"}="${escapeHtml(hobby.id)}"`, renderHobbyIconTile(hobby, "icon-tile-sm"), hobby.name, why,
    )),
    ...carry.skills.map((item) => renderCarryRow(
      `data-open-useful="${escapeHtml(item.id)}"`, renderHobbyIconTile(item.hobby || item, "icon-tile-sm"), item.name,
      `Next: ${getNextUsefulStep(item, state)?.text || "carry on"}`,
    )),
    ...carry.picks.map((link) => {
      const url = safeUrl(link.url);
      const line = [INTEREST_FORMAT_LABELS[link.format] || link.format, topicName(link.interestId), "saved link"].filter(Boolean).join(" · ");
      return `<li><a class="home-row" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" data-int-pick-link data-pick-url="${escapeHtml(url)}">
          <span class="hobby-icon-tile icon-tile-sm">${renderIcon("book")}</span>
          <span class="home-row-text"><span class="home-row-name">${escapeHtml(link.title)}</span><span class="home-row-line">${escapeHtml(line)}</span></span>
          <span class="home-chevron" aria-hidden="true">↗</span>
        </a></li>`;
    }),
    ...carry.topics.map((topic) => renderCarryRow(
      `data-int-open="${escapeHtml(topic.id)}"`, `<span class="hobby-icon-tile icon-tile-sm">${renderIcon("compass")}</span>`,
      topic.name, "Saved topic",
    )),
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

const HOME_SEARCH_OPEN = {
  hobbies: "data-open-hobby",
  skills: "data-open-useful",
  topics: "data-int-open",
};

function renderDoors() {
  const doors = HOME_DOORS.map((d) => `
    <li><button type="button" class="home-door" data-home-go="${d.go}">
      <span class="home-door-icon">${renderIcon(d.icon)}</span>
      <span class="home-door-text"><span class="home-door-title">${escapeHtml(d.title)}</span><span class="home-door-line">${escapeHtml(d.line)}</span></span>
      <span class="home-chevron" aria-hidden="true">›</span>
    </button></li>`).join("");
  return `<ul class="home-doors">${doors}</ul>`;
}

const HOME_BORED_TITLES = { any: "Bored? Start here", short: "Got 10 minutes?", hour: "An hour to fill", long: "An afternoon to fill" };

function renderReady(found) {
  if (!found.ready?.length) return "";
  const rows = found.ready.map(({ interest, pick, url }) => `<li><a class="home-row" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" data-int-pick-link data-pick-url="${escapeHtml(url)}">
      <span class="hobby-icon-tile icon-tile-sm">${renderIcon("compass")}</span>
      <span class="home-row-text"><span class="home-row-name">${escapeHtml(pick.title)}</span><span class="home-row-line">${escapeHtml(`${INTEREST_FORMAT_LABELS[pick.format] || pick.format} · ${pick.note || interest.name}`)}</span></span>
      <span class="home-chevron" aria-hidden="true">↗</span>
    </a></li>`).join("");
  const kind = found.ask.kind;
  return `
    <section class="home-block home-found" aria-labelledby="home-ready-title">
      <div class="home-block-head">
        <h2 id="home-ready-title">Ready to ${HOME_KIND_WORDS[kind]}</h2>
        <button type="button" class="btn btn-sm btn-ghost" data-home-kind="${kind}">More in Curious</button>
      </div>
      ${found.ask.moving && kind !== "read" ? `<p class="home-wait">Download on Wi-Fi before you go, in case the signal drops.</p>` : ""}
      <ul class="home-rows">${rows}</ul>
    </section>`;
}

function renderHomeResults(found, loading, ideas) {
  if (loading.data) return `<p class="home-wait">Still loading, one moment…</p>`;
  if (found?.bored) {
    return `
      <section class="home-block" aria-labelledby="home-ideas-title">
        <div class="home-block-head">
          <h2 id="home-ideas-title">${escapeHtml(HOME_BORED_TITLES[found.time] || HOME_BORED_TITLES.any)}</h2>
          <button type="button" class="btn btn-sm" data-home-shuffle>↻ Show me others</button>
        </div>
        ${ideas}
      </section>
      ${renderDoors()}`;
  }
  const support = found?.support ? `<p class="home-support">${escapeHtml(found.support.text)}</p>` : "";
  if (support && !found.sections.length) return support;
  if (!found?.sections.length && !found?.ready?.length) {
    if (loading.interests) return `<p class="home-wait">Still looking…</p>`;
    const examples = HOME_SEARCH_EXAMPLES.map((word) => `<button type="button" class="chip" data-home-try="${escapeHtml(word)}">${escapeHtml(word)}</button>`).join("");
    return `
      <div class="home-none">
        <h2>Nothing matches that</h2>
        <p>Try one everyday word, like:</p>
        <div class="home-times">${examples}</div>
      </div>
      <button type="button" class="home-quiz" data-home-go="quiz">
        <span>Or answer a few questions instead</span>
        <span class="home-chevron" aria-hidden="true">→</span>
      </button>`;
  }
  const corrected = found.corrected ? `<p class="home-wait">Showing results for “${escapeHtml(found.corrected)}”.</p>`
    : found.partial ? `<p class="home-wait">Nothing has all of those words. These are the closest.</p>` : "";
  return support + corrected + renderReady(found) + found.sections.map((section) => {
    const rows = section.rows.map((row) => renderCarryRow(
      `${HOME_SEARCH_OPEN[section.id]}="${escapeHtml(row.id)}"`,
      section.id === "topics" ? `<span class="hobby-icon-tile icon-tile-sm">${renderIcon("compass")}</span>` : renderHobbyIconTile(row.item, "icon-tile-sm"),
      row.name,
      row.line,
    )).join("");
    const preset = section.all.preset ? ` data-home-preset="${escapeHtml(section.all.preset)}"` : "";
    const more = section.more
      ? `<button type="button" class="btn btn-sm btn-ghost" data-home-all="${section.go}" data-home-query="${escapeHtml(section.all.query)}"${preset}>See all ${section.all.count} in ${escapeHtml(section.place)}</button>`
      : "";
    return `
      <section class="home-block home-found" aria-labelledby="home-found-${section.id}">
        <div class="home-block-head"><h2 id="home-found-${section.id}">${escapeHtml(section.label)}</h2>${more}</div>
        <ul class="home-rows">${rows}</ul>
      </section>`;
  }).join("");
}

export function renderHomeView(root, {
  state, hobbies = [], usefulItems = [], interests = null, time = "any", ideas = null, loading = {},
  query = "", found = null, weekly = null,
}) {
  if (!root) return;
  const searching = query.trim().length >= HOME_SEARCH_MIN;
  const carry = getHomeCarryOn({ hobbies, usefulItems, state, interests });
  const chips = HOME_TIMES.map((t) => `<button type="button" class="chip ${t.id === time ? "active" : ""}" data-home-time="${t.id}" aria-pressed="${t.id === time}">${escapeHtml(t.label)}</button>`).join("");
  const boredIdeas = searching && found?.bored ? renderIdeas(ideas || { hobby: null, skill: null, pick: null }, state, found.time, loading) : "";
  const main = searching ? renderHomeResults(found, loading, boredIdeas) : `
      ${renderDoors()}
      <button type="button" class="home-quiz" data-home-go="quiz">
        <span>${state.quiz ? "See your quiz matches" : "Not sure? Answer a few questions"}</span>
        <span class="home-chevron" aria-hidden="true">→</span>
      </button>
      ${renderCarryOn(carry, state, interests)}
      ${renderWeekly(weekly)}
      <section class="home-block" aria-labelledby="home-ideas-title">
        <div class="home-block-head">
          <h2 id="home-ideas-title">Ideas for today</h2>
          ${loading.data ? "" : `<button type="button" class="btn btn-sm" data-home-shuffle>↻ Show me others</button>`}
        </div>
        <p class="home-times-label" id="home-times-label">How long have you got?</p>
        <div class="home-times" role="group" aria-labelledby="home-times-label">${chips}</div>
        ${renderIdeas(ideas || { hobby: null, skill: null, pick: null }, state, time, loading)}
      </section>`;

  // Once the page is there only the part under the search box is redrawn, so typing is never interrupted.
  const field = root.querySelector?.("#home-search");
  if (field) {
    if (field.value !== query) field.value = query;
    root.querySelector("#home-main").innerHTML = main;
    return;
  }
  root.innerHTML = `
    <div class="home-wrap">
      <header class="home-head">
        <h1>What do you fancy doing?</h1>
      </header>
      <div class="search-wrap home-search">
        <span class="search-icon" aria-hidden="true">⌕</span>
        <input id="home-search" type="search" aria-label="Search hobbies, useful skills and curious topics" placeholder="Search: guitar, first aid, space…" value="${escapeHtml(query)}" autocomplete="off" enterkeyhint="search" />
        <kbd class="search-hint" aria-hidden="true">/</kbd>
      </div>
      <div id="home-main" class="home-main">${main}</div>
    </div>`;
}
