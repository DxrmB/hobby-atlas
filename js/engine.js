import { COST_ORDER } from "./utils.js";

export const QUICK_PRESETS = [
  { id: "zero-barrier", label: "Zero-Barrier & Free", desc: "Free, zero commitment, ≤3m setup", patch: { cost: "free", commitment: "zero", maxSetup: 3, setting: "all", energy: "all", ceiling: "all" } },
  { id: "five-min", label: "5-Min Brain Break", desc: "Quick free sessions you can start in 1 min", patch: { cost: "free", maxSetup: 1, maxSession: 15, setting: "all", energy: "all", commitment: "zero" } },
  { id: "offline-home", label: "Offline at Home", desc: "Screen-free indoor hobbies", patch: { setting: "indoors", cost: "low-or-free", commitment: "all", maxSetup: 999, maxSession: 999 } },
  { id: "get-outside", label: "Get Outside", desc: "Outdoor solo & nature hobbies", patch: { setting: "outdoors", cost: "low-or-free", maxSetup: 999, maxSession: 999 } },
  { id: "deep-skill", label: "Infinite Skill Tree", desc: "High-ceiling skills to master long-term", patch: { ceiling: "infinite", cost: "all", setting: "all", maxSetup: 999, maxSession: 999 } },
  { id: "wind-down", label: "Low-Energy Wind Down", desc: "Relaxed, low mental & physical load", patch: { energy: "low", mentalLoad: "low", commitment: "zero", setting: "all", maxSetup: 999, maxSession: 999 } },
];

export function classifyGear(hobby) {
  if (!hobby || !Array.isArray(hobby.gear) || hobby.gear.length === 0) return "none";
  const raw = hobby.gear.join(" ").toLowerCase().trim();
  const core = raw.replace(/\((?:optional|browsing)[^)]*\)/g, "").trim();
  if (/^none\b/.test(core) && !/\b(or browser|or pen)\b/.test(core)) return "none";
  if (/\b(none|floor space|small floor space|open space|walking shoes|running shoes|flat stones|grippy shoes|waterproof jacket)\b/.test(core) && !/\b(browser|computer|phone|app)\b/.test(core)) {
    return "none";
  }
  const hasFreeAlt = /\b(free|diy|socks|browser|online|simulator)\b/.test(core) && /\b(or|diy)\b/.test(core);
  const needsDedicated = /\b(kit|rental|club|dartboard|balance board|speedcube|cube|padlock|microscope|telescope|binoculars|whistle|harmonica|ukulele|guitar|whetstone|dripper|detector|slackline|racket|paddle|discs|gouge|nippers|paints|yarn|crochet)\b/.test(core) || /[€$]/.test(core);
  if (needsDedicated && !hasFreeAlt) return "dedicated";
  if (/\b(browser|computer|pc|laptop|phone|smartphone|terminal|editor|anki|wokwi|simulator|keyboard|game you already own)\b/.test(core)) {
    return "digital";
  }
  if (/\b(pen|paper|pencil|notebook|card|cards|dice|coin|shoelace|socks|kitchen|knife|pan|pot|jar|flour|tea|milk|spices|brush|cloth|backpack|screwdriver|scissors|bicycle|topo map)\b/.test(core)) {
    return "everyday";
  }
  return "dedicated";
}

export function scoreHobbyForQuiz(hobby, quiz) {
  if (!quiz) return { score: 0, reasons: [] };
  let points = 0, maxPoints = 0;
  const reasons = [];

  maxPoints += 22;
  const maxCostRank = COST_ORDER[quiz.maxCost] ?? 3;
  const hobbyCostRank = COST_ORDER[hobby.cost] ?? 1;
  if (hobbyCostRank <= maxCostRank) { points += 22; if (hobby.cost === "free") reasons.push("Free"); }
  else if (hobbyCostRank === maxCostRank + 1) points += 6;

  maxPoints += 20;
  const wantedSettings = Array.isArray(quiz.settings) && quiz.settings.length ? quiz.settings : ["on-screen", "indoors", "outdoors", "hybrid"];
  if (wantedSettings.includes(hobby.setting)) { points += 20; reasons.push(hobby.setting); }
  else if (hobby.setting === "hybrid") points += 14;

  maxPoints += 16;
  const maxSetup = Number(quiz.maxSetup) || 999;
  if (hobby.setupMinutes <= maxSetup) { points += 16; if (hobby.setupMinutes <= 2) reasons.push(`${hobby.setupMinutes}m setup`); }
  else if (hobby.setupMinutes <= maxSetup * 2) points += 7;

  maxPoints += 14;
  if (quiz.commitment === "any" || hobby.commitment === quiz.commitment) { points += 14; if (hobby.commitment === "zero") reasons.push("Zero commitment"); }
  else if (quiz.commitment === "light" && hobby.commitment === "zero") points += 11;
  else if (quiz.commitment === "zero" && hobby.commitment === "light") points += 5;

  maxPoints += 14;
  if (quiz.vibe === "any") points += 14;
  else if (quiz.vibe === "sharp-logic") { if (hobby.mentalLoad === "high") { points += 14; reasons.push("Deep logic"); } else if (hobby.mentalLoad === "medium") points += 9; else points += 3; }
  else if (quiz.vibe === "chill-unwind") { if (hobby.energy === "low" && hobby.mentalLoad === "low") { points += 14; reasons.push("Relaxing"); } else if (hobby.energy === "low") points += 9; else points += 2; }
  else if (quiz.vibe === "active-body") { if (hobby.energy === "high") { points += 14; reasons.push("Active"); } else if (hobby.energy === "medium") points += 10; else points += 2; }
  else if (quiz.vibe === "tactile-hands") {
    const tactileTags = ["hands-on", "dexterity", "craft", "mechanical", "tactile", "cooking"];
    if ((hobby.tags || []).some((t) => tactileTags.includes(t)) || hobby.domain === "Making, Fixing & Craft") { points += 14; reasons.push("Hands-on"); }
    else if (hobby.setting === "indoors") points += 6;
  }

  maxPoints += 8;
  if (quiz.social === "any") points += 8;
  else if (quiz.social === "solo") { if (hobby.social === "solo") { points += 8; reasons.push("Solo"); } else if (hobby.social === "either") points += 7; }
  else if (quiz.social === "group") { if (hobby.social === "group") { points += 8; reasons.push("Social"); } else if (hobby.social === "either") points += 6; }

  if (Array.isArray(quiz.domains) && quiz.domains.length > 0) {
    maxPoints += 16;
    if (quiz.domains.includes(hobby.domain)) { points += 16; reasons.push(hobby.domain.split(",")[0]); }
  }

  return { score: Math.round((points / maxPoints) * 100), reasons: reasons.slice(0, 3) };
}

export function computeAffinityMap(allHobbies, state) {
  const hobbyById = new Map(allHobbies.map((h) => [h.id, h]));
  const seedIds = new Set([
    ...state.shortlisted,
    ...Object.entries(state.ratings).filter(([, r]) => r >= 4).map(([id]) => id),
    ...state.sessions.map((s) => s.hobbyId),
  ]);
  const seeds = [...seedIds].map((id) => hobbyById.get(id)).filter(Boolean);
  if (seeds.length === 0) return new Map();

  const domainWeights = new Map(), tagWeights = new Map(), directRelated = new Map();
  for (const s of seeds) {
    const ratingBoost = state.ratings[s.id] ? state.ratings[s.id] / 3 : 1;
    domainWeights.set(s.domain, (domainWeights.get(s.domain) || 0) + 1.5 * ratingBoost);
    for (const t of s.tags || []) tagWeights.set(t, (tagWeights.get(t) || 0) + 1.2 * ratingBoost);
    for (const relId of s.related || []) {
      if (!directRelated.has(relId)) directRelated.set(relId, []);
      directRelated.get(relId).push(s.name);
    }
  }

  const scores = new Map();
  for (const h of allHobbies) {
    if (seedIds.has(h.id) || state.dismissed.includes(h.id)) continue;
    let sim = 0;
    const sources = directRelated.get(h.id) || [];
    if (sources.length > 0) sim += 8 * sources.length;
    sim += (domainWeights.get(h.domain) || 0) * 1.4;
    const matchedTags = [];
    for (const t of h.tags || []) {
      const w = tagWeights.get(t) || 0;
      if (w > 0) { sim += w * 1.6; matchedTags.push(t); }
    }
    if (sim > 0) {
      const reason = sources.length > 0 ? `Related to ${sources.slice(0, 2).join(" & ")}`
        : matchedTags.length > 0 ? `Matches #${matchedTags.slice(0, 2).join(", #")}`
        : `In ${h.domain}`;
      scores.set(h.id, { sim, reason });
    }
  }
  return scores;
}

export function computeSimilarityMap(target, allHobbies) {
  if (!target) return new Map();
  const targetTags = new Set(target.tags || []);
  const directRelated = new Set(target.related || []);
  const out = new Map();

  for (const h of allHobbies) {
    if (h.id === target.id) continue;
    let sim = 0;
    const parts = [];
    if (directRelated.has(h.id) || (h.related || []).includes(target.id)) {
      sim += 12;
      parts.push("Direct link");
    }
    if (h.domain === target.domain) {
      sim += 4;
    }
    const sharedTags = (h.tags || []).filter((t) => targetTags.has(t));
    if (sharedTags.length) {
      sim += sharedTags.length * 3.2;
      parts.push(sharedTags.slice(0, 2).map((t) => `#${t}`).join(" "));
    }
    if (h.setting === target.setting) sim += 1.5;
    if (h.mentalLoad === target.mentalLoad) sim += 1;
    if (h.energy === target.energy) sim += 1;
    if (sim > 0) {
      const reason = parts.length ? `${parts.join(" · ")}` : h.domain;
      out.set(h.id, { sim, reason });
    }
  }
  return out;
}

export function getTopRecommendations(allHobbies, state, limit = 6) {
  const map = computeAffinityMap(allHobbies, state);
  return allHobbies.filter((h) => map.has(h.id)).map((h) => ({ hobby: h, ...map.get(h.id) })).sort((a, b) => b.sim - a.sim).slice(0, limit);
}

export function computeActivityStats(sessions, referenceDate = new Date()) {
  const minsByDate = new Map();
  for (const s of sessions || []) {
    if (!s?.date) continue;
    minsByDate.set(s.date, (minsByDate.get(s.date) || 0) + (Number(s.minutes) || 0));
  }
  const activeDates = [...minsByDate.keys()].filter((d) => (minsByDate.get(d) || 0) > 0).sort();

  const today = new Date(referenceDate);
  today.setHours(0, 0, 0, 0);
  const toIso = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;

  let last7Minutes = 0;
  for (let i = 0; i < 7; i++) {
    const dt = new Date(today);
    dt.setDate(today.getDate() - i);
    last7Minutes += minsByDate.get(toIso(dt)) || 0;
  }

  let currentStreak = 0;
  const check = new Date(today);
  if (!minsByDate.get(toIso(check))) check.setDate(check.getDate() - 1);
  while ((minsByDate.get(toIso(check)) || 0) > 0) {
    currentStreak += 1;
    check.setDate(check.getDate() - 1);
  }

  let longestStreak = 0;
  let run = 0;
  let prevMs = null;
  for (const iso of activeDates) {
    const [y, m, d] = iso.split("-").map(Number);
    if (!y || !m || !d) continue;
    const ms = new Date(y, m - 1, d).getTime();
    if (prevMs !== null && Math.round((ms - prevMs) / 86400000) === 1) run += 1;
    else run = 1;
    if (run > longestStreak) longestStreak = run;
    prevMs = ms;
  }

  return { currentStreak, longestStreak, last7Minutes, activeDays: activeDates.length };
}

export function filterAndSortHobbies(allHobbies, state, filters) {
  const q = (filters.query || "").trim().toLowerCase();
  const terms = q ? q.split(/\s+/).filter(Boolean) : [];
  const affinity = computeAffinityMap(allHobbies, state);
  const similarTarget = filters.similarTo ? allHobbies.find((h) => h.id === filters.similarTo) : null;
  const similarity = similarTarget ? computeSimilarityMap(similarTarget, allHobbies) : null;
  const filtered = [];

  for (const h of allHobbies) {
    const isDismissed = state.dismissed.includes(h.id);
    const isShortlisted = state.shortlisted.includes(h.id);
    const isTried = state.tried.includes(h.id);

    if (filters.status === "remaining" && isDismissed) continue;
    if (filters.status === "all-active" && isDismissed) continue;
    if (filters.status === "shortlisted" && (!isShortlisted || isDismissed)) continue;
    if (filters.status === "tried" && (!isTried || isDismissed)) continue;
    if (filters.status === "untried" && (isTried || isDismissed)) continue;

    if (filters.domain !== "all" && h.domain !== filters.domain) continue;
    if (filters.setting !== "all" && h.setting !== filters.setting) continue;
    if (filters.cost === "free" && h.cost !== "free") continue;
    if (filters.cost === "low-or-free" && !["free", "low"].includes(h.cost)) continue;
    if (filters.cost === "moderate-or-less" && h.cost === "high") continue;
    if (["low", "moderate", "high"].includes(filters.cost) && h.cost !== filters.cost) continue;

    if (filters.gear && filters.gear !== "all" && classifyGear(h) !== filters.gear) continue;

    if (filters.social === "solo" && h.social === "group") continue;
    if (filters.social === "group" && h.social === "solo") continue;

    if (filters.commitment !== "all" && h.commitment !== filters.commitment) continue;
    if (filters.energy !== "all" && h.energy !== filters.energy) continue;
    if (filters.mentalLoad !== "all" && h.mentalLoad !== filters.mentalLoad) continue;
    if (filters.ceiling !== "all" && h.skillCeiling !== filters.ceiling) continue;
    if (h.setupMinutes > filters.maxSetup) continue;
    if (Array.isArray(h.sessionMinutes) && h.sessionMinutes[0] > filters.maxSession) continue;
    if (filters.tag && !(h.tags || []).includes(filters.tag)) continue;

    if (similarTarget) {
      if (h.id !== similarTarget.id && !similarity.has(h.id)) continue;
    }

    if (terms.length > 0) {
      const hay = [h.name, h.tagline, h.summary, h.domain, h.setting, ...(h.tags || []), ...(h.gear || [])].join(" ").toLowerCase();
      if (!terms.every((t) => hay.includes(t))) continue;
    }

    const simEntry = similarity ? (h.id === similarTarget.id ? { sim: 999, reason: "Source hobby" } : similarity.get(h.id)) : null;

    filtered.push({
      hobby: h,
      quizMatch: state.quiz ? scoreHobbyForQuiz(h, state.quiz) : null,
      affinity: simEntry || affinity.get(h.id) || null,
      simScore: simEntry ? simEntry.sim : 0,
    });
  }

  filtered.sort((a, b) => {
    const ha = a.hobby, hb = b.hobby;
    if (similarTarget) {
      if (Math.abs(b.simScore - a.simScore) > 0.01) return b.simScore - a.simScore;
      return ha.setupMinutes - hb.setupMinutes;
    }
    if (filters.sort === "match" && state.quiz) return (b.quizMatch?.score || 0) - (a.quizMatch?.score || 0) || ha.setupMinutes - hb.setupMinutes;
    if (filters.sort === "recommended") {
      const scoreA = (a.quizMatch?.score || 0) * 1.2 + (a.affinity?.sim || 0) * 4 - ha.setupMinutes * 0.5;
      const scoreB = (b.quizMatch?.score || 0) * 1.2 + (b.affinity?.sim || 0) * 4 - hb.setupMinutes * 0.5;
      if (Math.abs(scoreB - scoreA) > 0.01) return scoreB - scoreA;
      return ha.name.localeCompare(hb.name);
    }
    if (filters.sort === "setup") return ha.setupMinutes - hb.setupMinutes || (ha.sessionMinutes[0] - hb.sessionMinutes[0]);
    if (filters.sort === "session") return (ha.sessionMinutes[0] - hb.sessionMinutes[0]) || ha.setupMinutes - hb.setupMinutes;
    if (filters.sort === "cost") return (COST_ORDER[ha.cost] ?? 9) - (COST_ORDER[hb.cost] ?? 9) || ha.setupMinutes - hb.setupMinutes;
    if (filters.sort === "alpha") return ha.name.localeCompare(hb.name);
    return 0;
  });

  return filtered;
}
