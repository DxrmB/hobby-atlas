import { COST_ORDER, SETUP_ORDER, SESSION_ORDER, SESSION_SHORT, LEARNING_CURVE_ORDER } from "./utils.js";
import { matchesLocationFilter } from "./location.js";

export const QUICK_PRESETS = [
  { id: "zero-barrier", label: "Zero-Barrier & Free", desc: "Free, zero commitment, quick setup", patch: { cost: "free", commitment: "zero", setup: "quick", session: "all", learningCurve: "all", setting: "all", energy: "all", ceiling: "all" } },
  { id: "five-min", label: "Quick Drop-In", desc: "Free flexible sessions with quick setup", patch: { cost: "free", setup: "quick", session: "flexible", learningCurve: "all", setting: "all", energy: "all", commitment: "zero" } },
  { id: "offline-home", label: "Offline at Home", desc: "Screen-free indoor hobbies", patch: { setting: "indoors", cost: "low-or-free", commitment: "all", setup: "all", session: "all", learningCurve: "all" } },
  { id: "get-outside", label: "Get Outside", desc: "Outdoor solo & nature hobbies", patch: { setting: "outdoors", cost: "low-or-free", setup: "all", session: "all", learningCurve: "all" } },
  { id: "deep-skill", label: "Infinite Skill Tree", desc: "High-ceiling skills to master long-term", patch: { ceiling: "infinite", cost: "all", setting: "all", setup: "all", session: "all", learningCurve: "all" } },
  { id: "wind-down", label: "Low-Energy Wind Down", desc: "Relaxed, low mental & physical load", patch: { energy: "low", mentalLoad: "low", commitment: "zero", setting: "all", setup: "all", session: "all", learningCurve: "all" } },
];

function normalizeQuizSetupRank(val) {
  if (val === "quick") return 0;
  if (val === "prep") return 1;
  if (val === "heavy") return 2;
  if (val === "any" || val === "all" || val === undefined || val === null) return 3;
  const num = Number(val);
  if (Number.isFinite(num)) {
    if (num >= 999) return 3;
    if (num >= 30) return 2;
    if (num >= 10) return 1;
    return 0;
  }
  return 3;
}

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

const VIBE_TAGS = {
  "sharp-logic": ["puzzles", "logic", "strategy", "deduction", "math", "coding", "computing", "systems", "optimization"],
  "chill-unwind": ["relaxing", "low-impact", "patience", "nature", "observation", "reading", "sensory", "offline"],
  "tactile-hands": ["hands-on", "craft", "dexterity", "tactile", "mechanical", "cooking", "wrenching", "wood", "textiles"],
  "active-body": ["cardio", "strength", "balance", "fitness", "endurance", "team-sport", "coordination", "reflexes"],
};

export function scoreHobbyForQuiz(hobby, quiz, quizRejections = null) {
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
  const maxSetupRank = normalizeQuizSetupRank(quiz.maxSetup);
  const hobbySetupRank = SETUP_ORDER[hobby.setup] ?? 0;
  if (hobbySetupRank <= maxSetupRank) { points += 16; if (hobby.setup === "quick") reasons.push("Quick setup"); }
  else if (hobbySetupRank === maxSetupRank + 1) points += 7;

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

  // Graded signals, so a perfect score is rare instead of shared by hundreds.
  const vibeTags = VIBE_TAGS[quiz.vibe];
  if (vibeTags) {
    maxPoints += 18;
    points += Math.min(3, (hobby.tags || []).filter((t) => vibeTags.includes(t)).length) * 6;
  }
  maxPoints += 6;
  points += { easy: 6, moderate: 4, steep: 2 }[hobby.learningCurve] ?? 3;

  if (Array.isArray(quiz.domains) && quiz.domains.length > 0) {
    maxPoints += 16;
    if (quiz.domains.includes(hobby.domain)) { points += 16; reasons.push(hobby.domain.split(",")[0]); }
  }

  let penalty = 0;
  if (quizRejections && typeof quizRejections === "object") {
    const rejEntries = Object.values(quizRejections);
    if (rejEntries.length > 0) {
      let costHits = 0;
      let setupHits = 0;
      let vibeHits = 0;
      let settingHits = 0;
      for (const rej of rejEntries) {
        if (!rej || rej.reason === "none") continue;
        if (rej.reason === "cost" && hobbyCostRank > 0) {
          const rejCostRank = COST_ORDER[rej.cost] ?? 1;
          if (hobbyCostRank >= rejCostRank) costHits += 1;
        } else if (rej.reason === "setup") {
          const rejSetupRank = SETUP_ORDER[rej.setup] ?? 1;
          const rejSessionRank = SESSION_ORDER[rej.session] ?? 1;
          if ((SETUP_ORDER[hobby.setup] ?? 0) >= Math.max(1, rejSetupRank) || (SESSION_ORDER[hobby.session] ?? 0) >= Math.max(1, rejSessionRank)) {
            setupHits += 1;
          }
        } else if (rej.reason === "vibe") {
          if (rej.domain && hobby.domain === rej.domain) vibeHits += 1;
          else if (rej.energy && rej.mentalLoad && hobby.energy === rej.energy && hobby.mentalLoad === rej.mentalLoad) vibeHits += 0.6;
        } else if (rej.reason === "setting") {
          if (rej.setting && hobby.setting === rej.setting) settingHits += 1;
        }
      }
      penalty = Math.min(28, costHits * 10 + setupHits * 8 + vibeHits * 8 + settingHits * 10);
    }
  }

  const rawPct = Math.round((points / maxPoints) * 100) - Math.round(penalty);
  return { score: Math.max(0, Math.min(100, rawPct)), reasons: reasons.slice(0, 3) };
}

export function getHobbyCostBreakdown(hobby) {
  if (hobby?.costBreakdown && typeof hobby.costBreakdown === "object") {
    return {
      startup: hobby.costBreakdown.startup || "€0",
      monthly: hobby.costBreakdown.monthly || "€0",
      note: hobby.costBreakdown.note || "",
    };
  }
  const map = {
    free: { startup: "€0", monthly: "€0", note: "Uses what you already own or free online tools." },
    low: { startup: "€10–30", monthly: "€0–5", note: "One small starter purchase; minimal ongoing spend." },
    moderate: { startup: "€30–150", monthly: "€5–25", note: "Entry kit or occasional pass/consumables." },
    high: { startup: "€150+", monthly: "€10–40", note: "Bigger upfront gear; rent or borrow first if unsure." },
  };
  return map[hobby?.cost] || map.free;
}

export function getHobbyGearTiers(hobby) {
  if (hobby?.gearTiers && typeof hobby.gearTiers === "object") {
    return {
      skipOrBorrow: Array.isArray(hobby.gearTiers.skipOrBorrow) ? hobby.gearTiers.skipOrBorrow : [],
      starter: Array.isArray(hobby.gearTiers.starter) ? hobby.gearTiers.starter : [],
      upgrade: Array.isArray(hobby.gearTiers.upgrade) ? hobby.gearTiers.upgrade : [],
    };
  }
  const baseGear = Array.isArray(hobby?.gear) && hobby.gear.length ? hobby.gear : ["None"];
  if (hobby?.cost === "free") {
    return {
      skipOrBorrow: ["Paid courses, premium apps, and specialized gear — skip until week 3+"],
      starter: baseGear,
      upgrade: ["Optional notebook, reference book, or comfort upgrade once you know you enjoy it"],
    };
  }
  return {
    skipOrBorrow: ["Top-tier kits and bulk supplies — borrow or test a single basic session first"],
    starter: baseGear,
    upgrade: ["Dedicated mid-range gear once you finish a few weeks consistently"],
  };
}

export function getHobbyMomentum(hobby) {
  const sess = hobby?.session || "flexible";
  const sessLabel = SESSION_SHORT[sess] || "Flexible";
  const typicalWeek = hobby?.typicalWeek
    || (sess === "flexible"
      ? (hobby?.commitment === "ongoing" ? "3× drop-ins" : hobby?.commitment === "light" ? "2× drop-ins" : "1–2× drop-ins")
      : hobby?.commitment === "ongoing"
        ? `3× ${sessLabel} sessions`
        : hobby?.commitment === "light"
          ? `2× ${sessLabel} sessions`
          : `1× ${sessLabel} session`);
  const firstMilestone = hobby?.firstMilestone
    || (hobby?.skillCeiling === "infinite"
      ? `Complete 3 relaxed sessions and note one small technique improvement`
      : `Finish your first complete mini-session without checking instructions`);
  const nextSteps = Array.isArray(hobby?.nextSteps) && hobby.nextSteps.length
    ? hobby.nextSteps
    : [
        `Week 2: Do a repeat ${sess === "flexible" ? "drop-in" : sessLabel} session and change one small constraint or variation.`,
        `Week 3: Try a fresh prompt, pattern, or mini-challenge from the community link.`,
        `Week 4: Keep a tiny note on what felt effortless vs. fiddly, then decide whether to keep it active or pause.`,
      ];
  return { typicalWeek, firstMilestone, nextSteps };
}

const GENERIC_GEAR_STOPWORDS = new Set([
  "none", "free", "existing", "gear", "basic", "entry", "starter", "kit", "small", "open",
  "space", "floor", "any", "optional", "or", "and", "with", "for", "the", "a", "an", "to",
  "of", "in", "on", "diy", "plus", "check", "local", "law", "mode", "pro", "thrift", "old",
]);

function extractGearTokens(text) {
  const clean = String(text || "")
    .toLowerCase()
    .replace(/[€$]\d+[+–\-€$\d]*/g, " ")
    .replace(/[^a-z0-9\s]/g, " ");
  const out = new Set();
  for (const w of clean.split(/\s+/)) {
    if (w.length < 3 || GENERIC_GEAR_STOPWORDS.has(w)) continue;
    if (/^\d+$/.test(w)) continue;
    out.add(w);
  }
  return out;
}

const TRIVIAL_DIGITAL_TOKENS = new Set(["web", "browser", "computer", "phone", "smartphone", "laptop", "app", "online", "simulator"]);

export function getOwnedGearContext(allHobbies, state) {
  const ownedTokens = new Set();
  const explicitOwnedHobbyIds = new Set();
  for (const item of state?.gearInventory || []) {
    if (item?.status !== "owned") continue;
    if (item.hobbyId) explicitOwnedHobbyIds.add(item.hobbyId);
    for (const t of extractGearTokens(item.name)) ownedTokens.add(t);
  }
  const experienceIds = new Set([...(state?.active || []), ...(state?.tried || [])]);
  for (const h of allHobbies || []) {
    if (!experienceIds.has(h.id)) continue;
    for (const g of h.gear || []) {
      for (const t of extractGearTokens(g)) {
        if (!TRIVIAL_DIGITAL_TOKENS.has(t)) ownedTokens.add(t);
      }
    }
  }
  return { ownedTokens, explicitOwnedHobbyIds };
}

export function findSharedGearMatches(hobby, allHobbies, state, ctx = null) {
  if (!hobby) return { matched: [], ownedReady: false, hasExplicitOwned: false };
  const gearClass = classifyGear(hobby);
  const { ownedTokens, explicitOwnedHobbyIds } = ctx || getOwnedGearContext(allHobbies, state);
  const hasExplicitOwned = explicitOwnedHobbyIds.has(hobby.id);
  const matched = [];
  for (const g of hobby.gear || []) {
    const toks = extractGearTokens(g);
    const meaningful = [...toks].filter((t) => !TRIVIAL_DIGITAL_TOKENS.has(t) && ownedTokens.has(t));
    if (meaningful.length > 0) matched.push(g);
  }
  const ownedReady = gearClass === "none" || gearClass === "digital" || hasExplicitOwned || (gearClass === "everyday" && matched.length > 0) || (gearClass === "dedicated" && matched.length > 0);
  return { matched: [...new Set(matched)].slice(0, 3), ownedReady, hasExplicitOwned };
}

export function computeStackBalance(activeHobbies) {
  let calmScreenFree = 0;
  let activeOutdoor = 0;
  let deepCreative = 0;
  for (const h of activeHobbies || []) {
    if (h.energy === "low" && h.setting !== "on-screen") calmScreenFree += 1;
    if (h.energy === "medium" || h.energy === "high" || h.setting === "outdoors") activeOutdoor += 1;
    if (
      h.mentalLoad === "high"
      || ["Making, Fixing & Craft", "Visual, Audio & Expression", "Logic, Math & Computing"].includes(h.domain)
    ) {
      deepCreative += 1;
    }
  }
  return { calmScreenFree, activeOutdoor, deepCreative };
}

export function computeMonthlyRecap(sessions, allHobbies, referenceDate = new Date()) {
  const byId = new Map((allHobbies || []).map((h) => [h.id, h]));
  const ref = new Date(referenceDate);
  ref.setHours(0, 0, 0, 0);
  const curYear = ref.getFullYear();
  const curMonth = ref.getMonth();
  const monthPrefix = `${curYear}-${String(curMonth + 1).padStart(2, "0")}-`;
  const monthLabel = ref.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  let monthSessions = 0;
  let monthMinutes = 0;
  const monthActiveDates = new Set();
  const monthHobbies = new Set();
  const minsByDomain = new Map();
  const topDomainByDate = new Map();
  const minsByDateAndDom = new Map();

  for (const s of sessions || []) {
    if (!s?.date) continue;
    const h = byId.get(s.hobbyId);
    const dom = h?.domain || "Other";
    const mins = Number(s.minutes) || 0;

    if (!minsByDateAndDom.has(s.date)) minsByDateAndDom.set(s.date, new Map());
    const dm = minsByDateAndDom.get(s.date);
    dm.set(dom, (dm.get(dom) || 0) + mins);

    if (s.date.startsWith(monthPrefix)) {
      monthSessions += 1;
      monthMinutes += mins;
      monthActiveDates.add(s.date);
      monthHobbies.add(s.hobbyId);
      minsByDomain.set(dom, (minsByDomain.get(dom) || 0) + mins);
    }
  }

  for (const [date, dm] of minsByDateAndDom.entries()) {
    let bestDom = null;
    let bestMins = -1;
    let total = 0;
    for (const [dom, m] of dm.entries()) {
      total += m;
      if (m > bestMins) { bestMins = m; bestDom = dom; }
    }
    topDomainByDate.set(date, { domain: bestDom, totalMinutes: total });
  }

  const byDomain = [...minsByDomain.entries()]
    .map(([domain, minutes]) => ({ domain, minutes }))
    .sort((a, b) => b.minutes - a.minutes);

  const mosaicCells = [];
  const toIso = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  for (let i = 29; i >= 0; i--) {
    const dt = new Date(ref);
    dt.setDate(ref.getDate() - i);
    const iso = toIso(dt);
    const info = topDomainByDate.get(iso) || null;
    mosaicCells.push({
      date: iso,
      dayNum: dt.getDate(),
      domain: info?.domain || null,
      minutes: info?.totalMinutes || 0,
    });
  }

  return {
    monthLabel,
    sessions: monthSessions,
    minutes: monthMinutes,
    activeDays: monthActiveDates.size,
    hobbiesCount: monthHobbies.size,
    topDomain: byDomain[0]?.domain || null,
    byDomain,
    mosaicCells,
  };
}

function maxSessionRankFromOpt(maxTime) {
  if (maxTime === undefined || maxTime === null || maxTime === "any" || maxTime === "all") return 4;
  if (typeof maxTime === "string" && Object.hasOwn(SESSION_ORDER, maxTime)) return SESSION_ORDER[maxTime];
  const n = Number(maxTime);
  if (!Number.isFinite(n) || n >= 999) return 4;
  if (n <= 25) return 0; // flexible drop-in
  if (n <= 60) return 1; // short (~30–60m)
  if (n <= 180) return 2; // block (1–3h)
  if (n <= 360) return 3; // half-day (3–6h+)
  return 4;
}

export function pickContextHobby(allHobbies, state, filters, opts = {}) {
  const maxSessionRank = maxSessionRankFromOpt(opts.maxTime);
  const energy = opts.energy || "all";
  const setting = opts.setting || "all";
  const freeOnly = Boolean(opts.freeOnly);
  const preferStack = opts.preferStack !== false;
  const excludeId = opts.excludeId || null;
  const dismissed = new Set(state?.dismissed || []);
  const stackIds = new Set([...(state?.active || []), ...(state?.shortlisted || [])]);

  const fits = (h) => {
    if (dismissed.has(h.id)) return false;
    if (freeOnly && h.cost !== "free") return false;
    if (energy !== "all" && h.energy !== energy) return false;
    if (setting !== "all" && h.setting !== setting && !(setting === "indoors" && h.setting === "hybrid")) return false;
    const hSessRank = SESSION_ORDER[h.session] ?? 0;
    const hSetupRank = SETUP_ORDER[h.setup] ?? 0;
    if (hSessRank > maxSessionRank) return false;
    if (maxSessionRank === 0 && hSetupRank > 0) return false;
    if (maxSessionRank === 1 && hSetupRank > 1) return false;
    return true;
  };

  let pool = [];
  let source = "catalog";
  if (preferStack && stackIds.size > 0) {
    const stackPool = (allHobbies || []).filter((h) => stackIds.has(h.id) && fits(h));
    if (stackPool.length > 0) {
      pool = stackPool;
      source = "stack";
    }
  }
  if (pool.length === 0) {
    const filteredPool = filterAndSortHobbies(allHobbies || [], state, filters || {}).map((it) => it.hobby).filter(fits);
    if (filteredPool.length > 0) {
      pool = filteredPool;
      source = "filtered";
    }
  }
  if (pool.length === 0) {
    pool = (allHobbies || []).filter(fits);
    source = "catalog";
  }
  if (pool.length === 0) return { hobby: null, source, poolSize: 0 };
  const candidates = pool.length > 1 && excludeId ? pool.filter((h) => h.id !== excludeId) : pool;
  const choice = candidates[Math.floor(Math.random() * candidates.length)];
  return { hobby: choice, source, poolSize: pool.length };
}

export function computeAffinityMap(allHobbies, state, interestsData = null) {
  const hobbyById = new Map(allHobbies.map((h) => [h.id, h]));
  const dismissedSet = new Set(state.dismissed || []);
  const seedIds = new Set([
    ...(state.active || []),
    ...(state.shortlisted || []),
    ...Object.entries(state.ratings || {}).filter(([, r]) => r >= 4).map(([id]) => id),
    ...(state.sessions || []).map((s) => s.hobbyId),
  ]);
  const seeds = [...seedIds].map((id) => hobbyById.get(id)).filter(Boolean);

  const interestBoosts = new Map();
  const followingSet = new Set(state.interests?.following || []);
  const curiousSet = new Set(state.interests?.curious || []);
  const intRatings = state.interests?.ratings && typeof state.interests.ratings === "object" ? state.interests.ratings : {};
  if (interestsData?.interests && (followingSet.size > 0 || curiousSet.size > 0 || Object.keys(intRatings).length > 0)) {
    for (const it of interestsData.interests) {
      const rating = Number(intRatings[it.id]) || 0;
      const baseWeight = followingSet.has(it.id) ? 6.5 : curiousSet.has(it.id) ? 3.5 : (rating >= 4 ? 4.5 : 0);
      if (!baseWeight) continue;
      const weight = baseWeight * (rating > 0 ? rating / 3 : 1);
      for (const hid of it.relatedHobbies || []) {
        if (!hobbyById.has(hid)) continue;
        if (!interestBoosts.has(hid)) interestBoosts.set(hid, { score: 0, names: [] });
        const entry = interestBoosts.get(hid);
        entry.score += weight;
        if (entry.names.length < 2) entry.names.push(it.name);
      }
    }
  }

  if (seeds.length === 0 && interestBoosts.size === 0) return new Map();

  const domainWeights = new Map(), tagWeights = new Map(), directRelated = new Map();
  for (const s of seeds) {
    const ratingBoost = state.ratings?.[s.id] ? state.ratings[s.id] / 3 : 1;
    domainWeights.set(s.domain, (domainWeights.get(s.domain) || 0) + 1.5 * ratingBoost);
    for (const t of s.tags || []) tagWeights.set(t, (tagWeights.get(t) || 0) + 1.2 * ratingBoost);
    for (const relId of s.related || []) {
      if (!directRelated.has(relId)) directRelated.set(relId, []);
      directRelated.get(relId).push(s.name);
    }
  }

  const scores = new Map();
  for (const h of allHobbies) {
    if (seedIds.has(h.id) || dismissedSet.has(h.id)) continue;
    let sim = 0;
    const sources = directRelated.get(h.id) || [];
    if (sources.length > 0) sim += 8 * sources.length;
    const intBoost = interestBoosts.get(h.id);
    if (intBoost) sim += intBoost.score;
    sim += (domainWeights.get(h.domain) || 0) * 1.4;
    const matchedTags = [];
    for (const t of h.tags || []) {
      const w = tagWeights.get(t) || 0;
      if (w > 0) { sim += w * 1.6; matchedTags.push(t); }
    }
    if (sim > 0) {
      const reason = sources.length > 0 ? `Related to ${sources.slice(0, 2).join(" & ")}`
        : intBoost ? `From interest: ${intBoost.names.join(" & ")}`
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

export function getTopRecommendations(allHobbies, state, limit = 6, interestsData = null) {
  const map = computeAffinityMap(allHobbies, state, interestsData);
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

// Name hits outrank tag and description hits, so "climb" lists climbing before Parkour.
export function searchRelevance(hobby, q, terms) {
  const name = hobby.name.toLowerCase();
  if (name === q) return 5;
  if (name.startsWith(q)) return 4;
  const words = name.split(/[^a-z0-9]+/);
  if (terms.every((t) => words.some((w) => w.startsWith(t)))) return 3;
  const tags = (hobby.tags || []).join(" ").toLowerCase();
  if (terms.every((t) => name.includes(t) || tags.includes(t))) return 2;
  const tagline = String(hobby.tagline || "").toLowerCase();
  return terms.every((t) => name.includes(t) || tags.includes(t) || tagline.includes(t)) ? 1 : 0;
}

// Within a run of equal scores, take one domain at a time so no single domain
// (or the alphabet) owns the top of a list. Keeps the catalog's order per domain.
export function spreadByDomain(sorted, scoreOf, domainOf) {
  const out = [];
  for (let i = 0; i < sorted.length;) {
    let j = i;
    while (j < sorted.length && Math.abs(scoreOf(sorted[j]) - scoreOf(sorted[i])) <= 0.01) j += 1;
    const queues = new Map();
    for (const item of sorted.slice(i, j)) {
      const domain = domainOf(item);
      if (!queues.has(domain)) queues.set(domain, []);
      queues.get(domain).push(item);
    }
    const lists = [...queues.values()];
    for (let round = 0; out.length < j; round += 1) {
      for (const list of lists) if (round < list.length) out.push(list[round]);
    }
    i = j;
  }
  return out;
}

export function filterAndSortHobbies(allHobbies, state, filters, interestsData = null) {
  const q = (filters.query || "").trim().toLowerCase();
  const terms = q ? q.split(/\s+/).filter(Boolean) : [];
  const affinity = computeAffinityMap(allHobbies, state, interestsData);
  const ownedGearCtx = filters.gear === "owned" ? getOwnedGearContext(allHobbies, state) : null;
  const similarTarget = filters.similarTo ? allHobbies.find((h) => h.id === filters.similarTo) : null;
  const similarity = similarTarget ? computeSimilarityMap(similarTarget, allHobbies) : null;
  const dismissedSet = new Set(state.dismissed || []);
  const shortlistedSet = new Set(state.shortlisted || []);
  const activeSet = new Set(state.active || []);
  const pausedSet = new Set(state.paused || []);
  const triedSet = new Set(state.tried || []);
  const filtered = [];

  for (const h of allHobbies) {
    const isDismissed = dismissedSet.has(h.id);
    const isShortlisted = shortlistedSet.has(h.id);
    const isActive = activeSet.has(h.id);
    const isPaused = pausedSet.has(h.id);
    const isTried = triedSet.has(h.id);

    if (filters.status === "dismissed" && !isDismissed) continue;
    if (filters.status === "remaining" && isDismissed) continue;
    if (filters.status === "all-active" && isDismissed) continue;
    if (filters.status === "active" && (!isActive || isDismissed)) continue;
    if (filters.status === "paused" && (!isPaused || isDismissed)) continue;
    if (filters.status === "shortlisted" && (!isShortlisted || isDismissed)) continue;
    if (filters.status === "tried" && (!isTried || isDismissed)) continue;
    if (filters.status === "untried" && (isTried || isDismissed)) continue;

    if (filters.domain !== "all" && h.domain !== filters.domain) continue;
    if (filters.setting !== "all" && h.setting !== filters.setting) continue;
    if (filters.cost === "free" && h.cost !== "free") continue;
    if (filters.cost === "low-or-free" && !["free", "low"].includes(h.cost)) continue;
    if (filters.cost === "moderate-or-less" && h.cost === "high") continue;
    if (["low", "moderate", "high"].includes(filters.cost) && h.cost !== filters.cost) continue;

    if (filters.gear && filters.gear !== "all") {
      if (filters.gear === "owned") {
        if (!findSharedGearMatches(h, allHobbies, state, ownedGearCtx).ownedReady) continue;
      } else if (classifyGear(h) !== filters.gear) continue;
    }
    if (filters.location && filters.location !== "all" && !matchesLocationFilter(h, filters.location)) continue;

    if (filters.social === "solo" && h.social === "group") continue;
    if (filters.social === "group" && h.social === "solo") continue;

    if (filters.commitment !== "all" && h.commitment !== filters.commitment) continue;
    if (filters.energy !== "all" && h.energy !== filters.energy) continue;
    if (filters.mentalLoad !== "all" && h.mentalLoad !== filters.mentalLoad) continue;
    if (filters.ceiling !== "all" && h.skillCeiling !== filters.ceiling) continue;
    if (filters.setup && filters.setup !== "all" && h.setup !== filters.setup) continue;
    if (filters.session && filters.session !== "all" && h.session !== filters.session) continue;
    if (filters.learningCurve && filters.learningCurve !== "all" && h.learningCurve !== filters.learningCurve) continue;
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
      quizMatch: state.quiz ? scoreHobbyForQuiz(h, state.quiz, state.quizRejections) : null,
      affinity: simEntry || affinity.get(h.id) || null,
      simScore: simEntry ? simEntry.sim : 0,
    });
  }

  const rank = (x) => (x.quizMatch?.score || 0) * 1.2 + (x.affinity?.sim || 0) * 4 - (SETUP_ORDER[x.hobby.setup] ?? 9) * 1.5;
  filtered.sort((a, b) => {
    const ha = a.hobby, hb = b.hobby;
    const sa = SETUP_ORDER[ha.setup] ?? 9, sb = SETUP_ORDER[hb.setup] ?? 9;
    const ta = SESSION_ORDER[ha.session] ?? 9, tb = SESSION_ORDER[hb.session] ?? 9;
    const la = LEARNING_CURVE_ORDER[ha.learningCurve] ?? 9, lb = LEARNING_CURVE_ORDER[hb.learningCurve] ?? 9;
    if (similarTarget) {
      if (Math.abs(b.simScore - a.simScore) > 0.01) return b.simScore - a.simScore;
      return sa - sb || la - lb;
    }
    if (filters.sort === "match" && state.quiz) return (b.quizMatch?.score || 0) - (a.quizMatch?.score || 0) || sa - sb || ta - tb;
    if (filters.sort === "recommended") {
      if (terms.length > 0) {
        const byRelevance = searchRelevance(hb, q, terms) - searchRelevance(ha, q, terms);
        if (byRelevance) return byRelevance;
      }
      return rank(b) - rank(a);
    }
    if (filters.sort === "setup") return sa - sb || ta - tb || ha.name.localeCompare(hb.name);
    if (filters.sort === "session") return ta - tb || sa - sb || ha.name.localeCompare(hb.name);
    if (filters.sort === "learning") return la - lb || sa - sb || ha.name.localeCompare(hb.name);
    if (filters.sort === "cost") return (COST_ORDER[ha.cost] ?? 9) - (COST_ORDER[hb.cost] ?? 9) || sa - sb || la - lb;
    if (filters.sort === "alpha") return ha.name.localeCompare(hb.name);
    return 0;
  });

  if (filters.sort === "recommended" && !similarTarget && terms.length === 0) {
    return spreadByDomain(filtered, rank, (x) => x.hobby.domain);
  }
  return filtered;
}
