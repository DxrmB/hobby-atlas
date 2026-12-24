// How Match Quiz picks its results. engine.js scores how well a hobby fits the answers;
// this adds what a newcomer needs on top: hard answers come first, demanding hobbies
// wait until asked for, look-alikes are spread out, and ties are not left to the alphabet.
import { COST_ORDER, SETUP_ORDER, SESSION_ORDER, DOMAIN_META, domainOfSubdomain } from "./utils.js";
import { scoreHobbyForQuiz, VIBE_TAGS, awayIndoors, needsGoingOut, fitsSetting } from "./engine.js";
import { matchesLocationFilter } from "./location.js";

export const QUIZ_PICKS = 6;

const MOVEMENT_TAGS = ["walking", "cardio", "dance", "balance", "fitness"];
const PHYSICAL_DOMAINS = ["Sport & Fitness", "Dance & Circus", "Outdoors & Nature"];
const HANDS_SUBDOMAINS = ["Cooking & Baking", "Fermenting & Preserving", "Scent, Soap & Self-care"];
const ENERGY_RANK = { low: 0, medium: 1, high: 2 };
const GAME_SUBDOMAINS = ["Ball, Racket & Team Sports", "Target Sports"];

// How far off a near miss is: the wrong subject matters more than a bit more money.
const MISS_WEIGHT = { area: 4, kind: 2, vibe: 3, social: 3, setting: 3, intensity: 2 };
const missWeight = (misses) => misses.reduce((sum, m) => sum + (MISS_WEIGHT[m.key] || 1), 0);

const hasTag = (hobby, tags) => (hobby.tags || []).some((t) => tags.includes(t));
const startEur = (hobby) => hobby.costBreakdown?.startupEurMin;

// "Moving around, gently": walking, tai chi or bowls, not a paddleboard.
function gentleFit(hobby) {
  const moves = hasTag(hobby, MOVEMENT_TAGS);
  if (hobby.energy === "high") return 0.1;
  if (hobby.energy === "medium") return moves || PHYSICAL_DOMAINS.includes(hobby.domain) ? 0.6 : 0;
  if (moves) return 1;
  // Bowls and croquet are gentle sport; sound baths, table football and coin tricks are not moving about.
  if (GAME_SUBDOMAINS.includes(hobby.subdomain) && !hasTag(hobby, ["tabletop"])) return 0.85;
  return PHYSICAL_DOMAINS.includes(hobby.domain) ? 0.3 : 0;
}

// 0 to 1: how much the hobby is what the first question asked for.
export function vibeFit(hobby, vibe, intensity) {
  if (vibe === "chill-unwind") {
    if (hobby.energy === "high" || PHYSICAL_DOMAINS.slice(0, 2).includes(hobby.domain)) return 0;
    const table = hobby.energy === "low" ? { low: 1, medium: 0.75, high: 0.3 } : { low: 0.45, medium: 0.15, high: 0 };
    const fit = table[hobby.mentalLoad] ?? 0.45;
    return fit && hasTag(hobby, ["relaxing", "mindful"]) ? Math.min(1, fit + 0.15) : fit;
  }
  if (vibe === "active-body") {
    if (intensity === "low") return gentleFit(hobby);
    const moves = hasTag(hobby, MOVEMENT_TAGS);
    const physical = PHYSICAL_DOMAINS.includes(hobby.domain);
    // "High energy" also covers things like gigs and tasting menus, which are no workout.
    if (hobby.energy === "high") return moves || physical ? 1 : 0.3;
    if (hobby.energy === "medium") return moves || physical ? (intensity === "high" ? 0.45 : 0.8) : 0;
    return moves ? 0.35 : physical ? 0.15 : 0;
  }
  if (vibe === "tactile-hands") {
    if (hobby.setting === "on-screen" || PHYSICAL_DOMAINS.slice(0, 2).includes(hobby.domain)) return 0;
    if (hobby.domain === "Making, Fixing & Craft" || HANDS_SUBDOMAINS.includes(hobby.subdomain)) return 1;
    if (hasTag(hobby, ["craft", "hands-on", "cooking", "wood", "textiles", "mechanical"])) return 0.9;
    if (hobby.subdomain === "Art & Design" || hobby.subdomain === "Plants & Growing") return 0.65;
    return hasTag(hobby, VIBE_TAGS["tactile-hands"]) ? 0.3 : 0;
  }
  if (vibe === "sharp-logic") {
    const logic = hasTag(hobby, VIBE_TAGS["sharp-logic"]);
    const puzzle = hobby.domain === "Logic, Math & Computing" || hobby.domain === "Puzzles & Games";
    let fit = hobby.mentalLoad === "high" ? 1 : hobby.mentalLoad === "medium" ? (logic ? 0.85 : 0.45) : (logic ? 0.4 : 0);
    if (puzzle) fit = Math.max(fit, 0.6);
    return PHYSICAL_DOMAINS.slice(0, 2).includes(hobby.domain) ? fit * 0.3 : fit;
  }
  return null;
}

const SETTING_MISS = { "on-screen": "It happens on a screen", indoors: "It is done indoors", outdoors: "It is done outside", hybrid: "Only partly where you picked" };
const VIBE_MISS = { "chill-unwind": "Not very relaxing", "tactile-hands": "Not much making involved", "active-body": "Does not get you moving much", "sharp-logic": "Not much of a brain teaser" };

// The answers this hobby goes against, in plain words. `taste: false` skips the ones
// about what appeals (mood, areas, kinds) and keeps the practical limits.
export function quizMisses(hobby, quiz = {}, { taste = true } = {}) {
  const misses = [];
  const add = (key, text) => misses.push({ key, text });
  if (Object.hasOwn(COST_ORDER, quiz.maxCost) && COST_ORDER[hobby.cost] > COST_ORDER[quiz.maxCost]) {
    add("cost", startEur(hobby) ? `Costs about €${startEur(hobby)} to start` : "Costs more than you said");
  }
  if (quiz.settings?.length && !fitsSetting(hobby, quiz.settings)) add("setting", SETTING_MISS[hobby.setting] || "Somewhere else");
  else if (needsGoingOut(hobby, quiz)) add("setting", "Not at home: you go somewhere for it");
  if (quiz.social === "solo" && hobby.social === "group") add("social", "Needs other people");
  if (quiz.social === "group" && hobby.social === "solo") add("social", "Usually done alone");
  if (quiz.venue === "home" && (!matchesLocationFilter(hobby, "anywhere") || awayIndoors(hobby))) add("venue", "Needs a club, studio or special place");
  if (Object.hasOwn(SETUP_ORDER, quiz.maxSetup) && SETUP_ORDER[hobby.setup] > SETUP_ORDER[quiz.maxSetup]) add("setup", "Takes longer to get ready");
  if (Object.hasOwn(SESSION_ORDER, quiz.session) && SESSION_ORDER[hobby.session] > SESSION_ORDER[quiz.session] + 1) add("session", "Takes longer than you have");
  // Done out in the world ("big"): no noise, mess or storage comes home.
  // A custom hobby says nothing about these, so it is not held against it.
  if (hobby.space !== "big") {
    if (quiz.space === "small" && hobby.space === "room") add("space", "Needs room to spread out");
    if ((quiz.noise === "quiet" && (hobby.noise === "some" || hobby.noise === "loud")) || (quiz.noise === "some" && hobby.noise === "loud")) add("noise", "Can be noisy");
    if ((quiz.mess === "clean" && (hobby.mess === "some" || hobby.mess === "messy")) || (quiz.mess === "some" && hobby.mess === "messy")) add("mess", "Can get messy");
  }
  if (Object.hasOwn(ENERGY_RANK, quiz.intensity) && Math.abs(ENERGY_RANK[quiz.intensity] - ENERGY_RANK[hobby.energy]) > 1) {
    add("intensity", quiz.intensity === "low" ? "Hard work, not gentle" : "Too gentle for a workout");
  }
  if (!taste) return misses;
  if (quiz.domains?.length && !quiz.domains.includes(hobby.domain)) add("area", "Outside the areas you picked");
  else if (quiz.kinds?.length && !quiz.kinds.includes(hobby.subdomain) && quiz.kinds.some((k) => domainOfSubdomain(k) === hobby.domain)) {
    add("kind", "Not a kind you picked");
  }
  // Picking areas yourself outranks the first gut answer.
  if (!quiz.domains?.length && vibeFit(hobby, quiz.vibe, quiz.intensity) === 0) add("vibe", VIBE_MISS[quiz.vibe]);
  return misses;
}

const NEEDS_PAPERWORK_RE = /firearm|only with licen|licen[cs]es? from|(driving|motorcycle) licen/i;

// Age limits, firearms and licences: never a first suggestion.
export function isRestricted(hobby) {
  const legal = hobby.ageLegal;
  return Boolean(legal) && (legal.minAge >= 16 || NEEDS_PAPERWORK_RE.test(legal.note || ""));
}

// Points taken off for things a newcomer did not ask to take on.
function newcomerPenalty(hobby, quiz) {
  let penalty = 0;
  if (hobby.ageLegal) penalty += NEEDS_PAPERWORK_RE.test(hobby.ageLegal.note || "") ? 30 : hobby.ageLegal.minAge >= 16 ? 18 : 6;
  const wantsAChallenge = quiz.challenge === "deep" || quiz.commitment === "ongoing";
  if (hobby.learningCurve === "steep" && !wantsAChallenge) penalty += (hobby.tags || []).includes("safety") ? 16 : 8;
  if (!quiz.maxCost) penalty += { high: 10, moderate: 3 }[hobby.cost] || 0;
  if (!quiz.maxSetup && hobby.setup === "heavy") penalty += 5;
  if (hobby.needsCar) penalty += 3;
  return penalty;
}

// Someone who wants people gets real group hobbies first. "Either" ones follow
// close behind if they take you out (walking, a trampoline park), and well
// behind if they are usually done alone at home, such as coding.
function companyPenalty(hobby, quiz) {
  if (quiz.social !== "group" || hobby.social !== "either") return 0;
  const out = hobby.setting === "outdoors" || hobby.setting === "hybrid" || hobby.space === "big" || !matchesLocationFilter(hobby, "anywhere");
  return out ? 3 : 18;
}

// Small preferences among equals: quick to start, easy, cheap.
function easeBonus(hobby) {
  return ({ quick: 2, prep: 1 }[hobby.setup] || 0) + ({ easy: 2, moderate: 1 }[hobby.learningCurve] || 0) + (hobby.cost === "free" ? 1 : 0);
}

const wellKnown = (hobby, weight) => (hobby.popularity || 0) * weight;

function quizHash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// The same answers always give the same list, so a shared link shows the same picks.
// Each answer adds its own small shuffle, so changing one answer does not reshuffle all.
function answerKeys(quiz) {
  return Object.entries(quiz || {})
    .filter(([, value]) => (Array.isArray(value) ? value.length : value && value !== "any"))
    .map(([field, value]) => `${field}=${Array.isArray(value) ? [...value].sort().join("+") : value}`)
    .sort();
}

function shuffleBonus(id, keys, spread) {
  if (!keys.length) return quizHash(id) * spread;
  const mean = keys.reduce((sum, key) => sum + quizHash(`${id}|${key}`), 0) / keys.length;
  return (0.5 + (mean - 0.5) * Math.sqrt(keys.length)) * spread;
}

// A stable 0 to 1 for one id under one set of answers, to order equals.
export function quizShuffle(id, answers) {
  return shuffleBonus(id, answerKeys(answers), 1);
}

// Same kind of thing under another name.
function lookAlike(a, b) {
  if ((a.related || []).includes(b.id) || (b.related || []).includes(a.id)) return true;
  if (!a.subdomain || a.subdomain !== b.subdomain) return false;
  return (a.tags || []).filter((t) => t !== "safety" && (b.tags || []).includes(t)).length >= 2;
}

// Best first, but each pick costs its own kind some points, so the list stays varied.
// The very first pick also favours a well-known hobby: a safe place to start.
function pickVaried(entries, count, chosen = []) {
  const pool = [...entries];
  const out = [...chosen];
  const crowding = (hobby) => out.reduce((sum, { hobby: other }) => sum
    + (other.domain === hobby.domain ? 5 : 0)
    + (hobby.subdomain && other.subdomain === hobby.subdomain ? 14 : 0)
    + (lookAlike(hobby, other) ? 14 : 0), 0);
  while (out.length < count && pool.length) {
    let best = 0;
    let bestValue = -Infinity;
    for (let i = 0; i < pool.length; i += 1) {
      const value = pool[i].value - crowding(pool[i].hobby) + (out.length ? 0 : wellKnown(pool[i].hobby, 5));
      if (value > bestValue) { best = i; bestValue = value; }
    }
    out.push(...pool.splice(best, 1));
  }
  return out.slice(chosen.length);
}

// Every hobby, best first: the varied picks, then the rest that fit, then the near misses.
// `picks` are hobbies that go against no answer; `near` fills a short list, with its reasons.
export function rankForQuiz(hobbies, quiz = {}, { rejections = null, dismissed = [], shuffle = 10 } = {}) {
  const hidden = new Set(dismissed);
  const keys = answerKeys(quiz);
  const entries = (hobbies || [])
    .filter((h) => !hidden.has(h.id))
    .map((hobby) => {
      const { score, reasons } = scoreHobbyForQuiz(hobby, quiz, rejections);
      const fit = vibeFit(hobby, quiz.vibe, quiz.intensity);
      const value = score + (fit === null ? 0 : (fit - 0.7) * 24)
        - newcomerPenalty(hobby, quiz) - companyPenalty(hobby, quiz) + easeBonus(hobby) + wellKnown(hobby, 1)
        + shuffleBonus(hobby.id, keys, shuffle);
      const misses = quizMisses(hobby, quiz);
      // Costing far more than asked is further off than one step over.
      const far = misses.some((m) => m.key === "cost") ? Math.max(0, COST_ORDER[hobby.cost] - COST_ORDER[quiz.maxCost] - 1) * 3 : 0;
      return { hobby, score, reasons, value, misses, off: missWeight(misses) + far };
    })
    .sort((a, b) => a.off - b.off || b.value - a.value || a.hobby.id.localeCompare(b.hobby.id));

  const fits = entries.filter((e) => !e.off);
  const picks = pickVaried(fits, QUIZ_PICKS);
  let near = [];
  for (let off = 1; picks.length + near.length < QUIZ_PICKS && off <= 8; off += 1) {
    const step = entries.filter((e) => e.off === off);
    near = [...near, ...pickVaried(step, QUIZ_PICKS - picks.length, [...picks, ...near])];
  }
  const shown = new Set([...picks, ...near]);
  return { picks, near, fitCount: fits.length, ranked: [...picks, ...near, ...entries.filter((e) => !shown.has(e))] };
}

// One easy pick from an area the person has not been looking at. It keeps every practical limit.
export function pickWildcard(ranked, quiz = {}, usualDomains = []) {
  const usual = new Set(usualDomains);
  const keys = [...answerKeys(quiz), "wildcard"];
  let best = null;
  let bestValue = -Infinity;
  for (const { hobby } of ranked) {
    if (usual.has(hobby.domain) || isRestricted(hobby) || hobby.learningCurve !== "easy" || hobby.setup === "heavy") continue;
    if (quiz.maxCost !== "high" && (startEur(hobby) || 0) > 60) continue;
    if (quizMisses(hobby, quiz, { taste: false }).length) continue;
    const value = wellKnown(hobby, 2) + easeBonus(hobby) + shuffleBonus(hobby.id, keys, 18);
    if (value > bestValue) { best = hobby; bestValue = value; }
  }
  return best;
}

const VIBE_THEMES = {
  "chill-unwind": ["casual", "design", "folklore"],
  "tactile-hands": ["design", "history", "casual"],
  "active-body": ["history", "science", "casual"],
  "sharp-logic": ["science", "mind", "history"],
};
const VIBE_USEFUL_AREAS = {
  "chill-unwind": ["mind", "food"],
  "tactile-hands": ["home", "food"],
  "active-body": ["body", "travel"],
  "sharp-logic": ["money", "mind", "tech"],
};

// One Curious topic that goes with the picks: linked to one of them, or to their areas.
export function pickQuizTopic(interests, picks, quiz = {}, seen = [], hobbies = new Map()) {
  const skip = new Set(seen);
  const keys = [...answerKeys(quiz), "topic"];
  const themes = VIBE_THEMES[quiz.vibe] || ["casual"];
  const areas = new Set(picks.map((h) => h.domain));
  let best = null;
  let bestValue = -Infinity;
  for (const topic of interests || []) {
    if (skip.has(topic.id)) continue;
    const related = topic.relatedHobbies || [];
    const link = picks.find((h) => related.includes(h.id));
    const near = related.map((id) => hobbies.get(id)?.domain).filter((d) => areas.has(d));
    const value = (link ? 12 : 0) + Math.min(3, near.length) * 2 + (themes.includes(topic.theme) ? 3 : 0) + shuffleBonus(topic.id, keys, 4);
    if (value > bestValue) {
      const why = link ? `Goes with ${link.name}` : near.length ? `Close to your ${DOMAIN_META[near[0]]?.short || near[0]} picks` : topic.tagline;
      best = { topic, why };
      bestValue = value;
    }
  }
  return best;
}

// One unfinished Useful skill that goes with the picks and keeps the practical limits.
export function pickQuizSkill(items, areas, picks, quiz = {}, state = {}) {
  const skip = new Set([...(state.dismissed || []), ...picks.map((h) => h.id)]);
  const keys = [...answerKeys(quiz), "skill"];
  const wanted = VIBE_USEFUL_AREAS[quiz.vibe] || [];
  let best = null;
  let bestValue = -Infinity;
  for (const item of items || []) {
    const ticked = state.usefulDone?.[item.id]?.length || 0;
    if (skip.has(item.id) || (item.checklist?.length && ticked >= item.checklist.length)) continue;
    if (item.hobby ? quizMisses(item.hobby, quiz, { taste: false }).length || isRestricted(item.hobby) : item.paid && quiz.maxCost === "free") continue;
    if (!item.hobby && item.ageLegal) continue;
    const link = picks.find((h) => (h.related || []).includes(item.id) || (item.hobby?.related || []).includes(h.id));
    const area = Object.keys(areas || {}).find((key) => areas[key].includes(item.id));
    const value = (link ? 10 : 0) + (wanted.includes(area) ? 6 : 0) + (picks.some((h) => h.domain === item.hobby?.domain) ? 3 : 0)
      + ((item.hobby || item).learningCurve === "easy" ? 3 : 0) + shuffleBonus(item.id, keys, 10);
    if (value > bestValue) {
      best = { item, why: link ? `Goes with ${link.name}` : item.tagline };
      bestValue = value;
    }
  }
  return best;
}

const PLACE_WHY = { indoors: "At home, no screen needed", outdoors: "Gets you outside", "on-screen": "Works on a phone or computer", hybrid: "Indoors, outdoors or on a screen" };
const SESSION_WHY = { flexible: "Works in a few spare minutes", short: "Fits in about an hour", block: "Fills an afternoon nicely" };

function vibeWhy(hobby, vibe, intensity) {
  if ((vibeFit(hobby, vibe, intensity) ?? 0) < 0.65) return "";
  if (vibe === "chill-unwind") return hobby.mentalLoad === "low" ? "Calm and easy-going" : "A quiet way to unwind";
  if (vibe === "tactile-hands") return "Keeps your hands busy";
  if (vibe === "active-body") return hobby.energy === "high" ? "A proper workout" : intensity === "low" ? "Gentle movement" : "Gets you moving";
  return "Gives your head a workout";
}

// Why this pick suits these answers, in plain words: at most three lines.
const YIELD_WHY = [
  ["wear", "You can wear what you make"],
  ["eat", "You can eat or drink what you make"],
  ["give", "Makes things you can give or sell"],
  ["display", "You end up with something to show"],
];

// Things about the hobby itself, to tell similar picks apart.
function ownTraits(hobby) {
  return [
    YIELD_WHY.find(([id]) => hobby.yields?.includes(id))?.[1],
    Array.isArray(hobby.needs) && !hobby.needs.length && "Nothing to buy",
    hobby.onTheGo && "Works on a bus or a break",
    hobby.session === "flexible" && "Stop any time you like",
    hobby.skillCeiling === "infinite" && "You can keep improving for years",
    hobby.skillCeiling === "casual" && hobby.learningCurve === "easy" && "Quick to get the hang of",
    hobby.noise === "quiet" && hobby.mess === "clean" && "Quiet and tidy",
  ].filter(Boolean);
}

// The reasons most of these picks have in common, which say little about any one of them.
export function quizSharedWhy(hobbies, quiz) {
  if (hobbies.length < 2) return new Set();
  const counts = new Map();
  for (const hobby of hobbies) for (const line of whyLines(hobby, quiz)) counts.set(line, (counts.get(line) || 0) + 1);
  return new Set([...counts].filter(([, n]) => n > hobbies.length / 2).map(([line]) => line));
}

// Every reason a pick matches the answers, strongest first.
function whyLines(hobby, quiz) {
  const lines = [];
  const add = (text) => { if (text && !lines.includes(text)) lines.push(text); };
  const eur = startEur(hobby);
  const money = hobby.cost === "free" ? "Free to start" : eur ? `About €${eur} to start` : "";
  if (quiz.kinds?.includes(hobby.subdomain)) add(`${hobby.subdomain}, which you picked`);
  add(vibeWhy(hobby, quiz.vibe, quiz.intensity));
  if (quiz.domains?.length > 1 && quiz.domains.includes(hobby.domain)) add(`${DOMAIN_META[hobby.domain]?.short || hobby.domain}, which you picked`);
  if (quiz.maxCost && quiz.maxCost !== "high" && COST_ORDER[hobby.cost] <= COST_ORDER[quiz.maxCost]) add(money);
  if (quiz.social === "solo" && hobby.social !== "group") add("Fine on your own");
  if (quiz.social === "group" && hobby.social === "group") add("Done with other people");
  if (quiz.social === "group" && hobby.social === "either") add("Can be done with others");
  if (Object.hasOwn(SESSION_ORDER, quiz.session) && SESSION_ORDER[hobby.session] <= SESSION_ORDER[quiz.session]) add(SESSION_WHY[hobby.session]);
  const home = [
    quiz.noise === "quiet" && hobby.noise === "quiet" && "quiet",
    quiz.mess === "clean" && hobby.mess === "clean" && "no mess",
    quiz.space === "small" && hobby.space === "small" && "packs away small",
  ].filter(Boolean);
  if (hobby.space !== "big" && home.length) add(home.join(", ").replace(/^./, (c) => c.toUpperCase()));
  if (quiz.settings?.length && fitsSetting(hobby, quiz.settings)) add(awayIndoors(hobby) ? "Indoors, away from screens" : PLACE_WHY[hobby.setting]);
  if (quiz.challenge === "easy" && hobby.learningCurve === "easy") add("Fun from the first day");
  if (quiz.challenge === "deep" && hobby.skillCeiling !== "casual") add("Room to keep getting better for years");
  if (quiz.venue === "venue" && !matchesLocationFilter(hobby, "anywhere")) add("Somewhere to go and join in");
  if (quiz.venue === "home" && matchesLocationFilter(hobby, "anywhere") && !awayIndoors(hobby)) add("No club or studio needed");
  // With little to go on, say what makes it an easy one to try.
  if (lines.length < 2) add(hobby.learningCurve === "easy" ? "Easy to pick up" : "");
  if (lines.length < 2) add(money);
  if (lines.length < 2) add(hobby.setup === "quick" ? "Ready in minutes" : "");
  if (lines.length < 2 && hobby.popularity >= 2) add("A popular first hobby");
  return lines;
}

export function quizWhy(hobby, quiz = {}, shared = new Set()) {
  const lines = whyLines(hobby, quiz);
  if (!shared.size) return lines.slice(0, 3);
  const eur = startEur(hobby);
  // The strongest answer stays first; after it, what sets this pick apart. The price is already on the card.
  const apart = [lines[0], ...lines.slice(1).filter((l) => !shared.has(l) && !(eur && l.startsWith("About €"))), ...ownTraits(hobby), ...lines.slice(1)];
  return [...new Set(apart.filter(Boolean))].slice(0, 3);
}
