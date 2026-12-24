import {
  COST_ORDER, SETUP_ORDER, SESSION_ORDER, SESSION_SHORT, SETTING_LABELS, LEARNING_CURVE_ORDER, DOMAIN_META, domainOfSubdomain, splitSafety } from "./utils.js";
import { matchesLocationFilter } from "./location.js";

const COMMITMENT_ORDER = { zero: 0, light: 1, ongoing: 2 };
// Tags that warn about a hobby rather than describe an interest: they never make two hobbies alike.
const WARNING_TAGS = new Set(["safety"]);
const interestTags = (tags) => (tags || []).filter((t) => !WARNING_TAGS.has(t));
const VALID_SETTINGS = new Set(["on-screen", "indoors", "outdoors", "hybrid"]);

function normalizeQuizSetupRank(val) {
  if (val === "quick") return 0;
  if (val === "prep") return 1;
  if (val === "heavy") return 2;
  if (val === "any" || val === "all" || val === undefined || val === null || val === "") return 3;
  const num = Number(val);
  if (Number.isFinite(num)) {
    if (num >= 999) return 3;
    if (num >= 30) return 2;
    if (num >= 10) return 1;
    return 0;
  }
  return 3;
}

export const VIBE_TAGS = {
  "sharp-logic": ["puzzles", "logic", "strategy", "deduction", "math", "coding", "computing", "systems", "optimization"],
  "chill-unwind": ["relaxing", "low-impact", "patience", "nature", "observation", "reading", "sensory", "mindful"],
  "tactile-hands": ["hands-on", "craft", "dexterity", "tactile", "mechanical", "cooking", "wood", "textiles"],
  "active-body": ["cardio", "strength", "balance", "fitness", "endurance", "team-sport", "coordination", "reflexes"],
};

const LEARNING_CURVE_BY_COMMITMENT = {
  zero: { easy: 6, moderate: 4, steep: 2 },
  light: { moderate: 6, easy: 4, steep: 3 },
  ongoing: { steep: 6, moderate: 4, easy: 2 },
};

const SESSION_REASON_LABELS = {
  flexible: "Drop-in",
  short: SESSION_SHORT.short,
  block: SESSION_SHORT.block,
  "half-day": SESSION_SHORT["half-day"],
  "full-day": SESSION_SHORT["full-day"],
};

const COMMITMENT_REASON_LABELS = {
  zero: "Zero commitment",
  light: "Light routine",
  ongoing: "Ongoing",
};

const ENERGY_ORDER = { low: 0, medium: 1, high: 2 };

// Indoors, but somewhere you have to go to: a pub quiz, a dance class, a church organ.
export const awayIndoors = (hobby) => hobby.setting === "indoors" && (hobby.space === "big" || !matchesLocationFilter(hobby, "anywhere"));

// Someone who picked both At home and Outside will not mind a mix of the two.
export function fitsSetting(hobby, settings) {
  return settings.includes(hobby.setting)
    || (hobby.setting === "hybrid" && settings.includes("indoors") && settings.includes("outdoors"));
}

// The first place on offer is "At home". Unless the person also picked "Outside",
// or asked to go somewhere, a club or venue does not count as that.
export function needsGoingOut(hobby, quiz) {
  return Boolean(quiz.settings?.includes("indoors")) && !quiz.settings.includes("outdoors")
    && quiz.venue !== "venue" && awayIndoors(hobby);
}

export function scoreHobbyForQuiz(hobby, quiz, quizRejections = null) {
  if (!quiz || typeof quiz !== "object") return { score: 0, reasons: [] };
  let points = 0;
  let maxPoints = 0;
  let dealbreakerFactor = 1;
  const distinctiveReasons = [];
  const genericReasons = [];

  const hobbyCostRank = COST_ORDER[hobby.cost] ?? 1;

  // Budget (dealbreaker)
  if (Object.hasOwn(COST_ORDER, quiz.maxCost)) {
    maxPoints += 22;
    const maxCostRank = COST_ORDER[quiz.maxCost];
    if (hobbyCostRank <= maxCostRank) {
      points += 22;
      if (hobby.cost === "free") genericReasons.push("Free");
    } else {
      dealbreakerFactor *= hobbyCostRank === maxCostRank + 1 ? 0.25 : 0.15;
    }
  }

  // Setting (dealbreaker)
  const wantedSettings = Array.isArray(quiz.settings)
    ? quiz.settings.filter((s) => VALID_SETTINGS.has(s))
    : [];
  if (wantedSettings.length > 0) {
    maxPoints += 20;
    if (needsGoingOut(hobby, quiz)) {
      dealbreakerFactor *= 0.5;
    } else if (fitsSetting(hobby, wantedSettings)) {
      points += 20;
      genericReasons.push(SETTING_LABELS[hobby.setting] || hobby.setting);
    } else {
      // Hybrid hobbies no longer keep most setting points when Hybrid was not picked.
      if (hobby.setting === "hybrid") points += 4;
      dealbreakerFactor *= 0.25;
    }
  }

  // Solo / group (dealbreaker)
  if (quiz.social === "solo" || quiz.social === "group") {
    maxPoints += 16;
    if (quiz.social === "solo") {
      if (hobby.social === "solo") { points += 16; genericReasons.push("Solo"); }
      else if (hobby.social === "either") points += 13;
      else dealbreakerFactor *= 0.2;
    } else if (quiz.social === "group") {
      if (hobby.social === "group") { points += 16; genericReasons.push("Social"); }
      else if (hobby.social === "either") points += 12;
      else dealbreakerFactor *= 0.2;
    }
  }

  // Stay home vs venue required (uses location.required)
  if (quiz.venue === "home" || quiz.venue === "venue") {
    maxPoints += 14;
    const needsVenue = !matchesLocationFilter(hobby, "anywhere") || awayIndoors(hobby);
    if (quiz.venue === "home") {
      if (!needsVenue) { points += 14; distinctiveReasons.push("At home"); }
    } else if (needsVenue) {
      points += 14;
      distinctiveReasons.push("Needs a venue");
    } else if (hobby.location) {
      points += 5;
    }
  }

  // Setup time
  const hasSetupAnswer = quiz.maxSetup !== undefined && quiz.maxSetup !== null && quiz.maxSetup !== "" && quiz.maxSetup !== "any" && quiz.maxSetup !== "all";
  const maxSetupRank = hasSetupAnswer ? normalizeQuizSetupRank(quiz.maxSetup) : 3;
  if (hasSetupAnswer && maxSetupRank < 3) {
    maxPoints += 16;
    const hobbySetupRank = SETUP_ORDER[hobby.setup] ?? 0;
    if (hobbySetupRank <= maxSetupRank) {
      points += 16;
      if (hobby.setup === "quick") genericReasons.push("Quick setup");
    } else if (hobbySetupRank === maxSetupRank + 1) {
      points += 6;
    }
  }

  // Time per session
  if (Object.hasOwn(SESSION_ORDER, quiz.session)) {
    maxPoints += 14;
    const maxSessionRank = SESSION_ORDER[quiz.session];
    const hobbySessionRank = SESSION_ORDER[hobby.session] ?? 0;
    if (hobbySessionRank <= maxSessionRank) {
      points += 14;
      const sessReason = SESSION_REASON_LABELS[hobby.session];
      if (sessReason) distinctiveReasons.push(sessReason);
    } else if (hobbySessionRank === maxSessionRank + 1) {
      points += 5;
    }
  }

  // Commitment (symmetric distance scoring) + matching learningCurve bonus
  if (Object.hasOwn(COMMITMENT_ORDER, quiz.commitment)) {
    maxPoints += 14;
    const wantCommit = COMMITMENT_ORDER[quiz.commitment];
    const hobbyCommit = COMMITMENT_ORDER[hobby.commitment];
    if (hobbyCommit !== undefined) {
      const dist = Math.abs(wantCommit - hobbyCommit);
      if (dist === 0) {
        points += 14;
        distinctiveReasons.push(COMMITMENT_REASON_LABELS[hobby.commitment]);
      } else if (dist === 1) {
        points += 8;
      }
    }
    const curveTable = LEARNING_CURVE_BY_COMMITMENT[quiz.commitment];
    if (curveTable) {
      maxPoints += 6;
      points += curveTable[hobby.learningCurve] ?? 3;
    }
  }

  // Activity / vibe
  const vibeTags = VIBE_TAGS[quiz.vibe];
  if (vibeTags) {
    maxPoints += 14;
    if (quiz.vibe === "sharp-logic") {
      if (hobby.mentalLoad === "high") { points += 14; distinctiveReasons.push("Deep logic"); }
      else if (hobby.mentalLoad === "medium") points += 9;
      else points += 3;
    } else if (quiz.vibe === "chill-unwind") {
      if (hobby.energy === "low" && hobby.mentalLoad === "low") { points += 14; distinctiveReasons.push("Relaxing"); }
      else if (hobby.energy === "low") points += 9;
      else points += 2;
    } else if (quiz.vibe === "active-body") {
      if (quiz.intensity === "low") points += { low: 14, medium: 9 }[hobby.energy] || 2;
      else if (hobby.energy === "high") { points += 14; distinctiveReasons.push("Active"); }
      else if (hobby.energy === "medium") points += 10;
      else points += 2;
    } else if (quiz.vibe === "tactile-hands") {
      if ((hobby.tags || []).some((t) => vibeTags.includes(t)) || hobby.domain === "Making, Fixing & Craft") {
        points += 14;
        distinctiveReasons.push("Hands-on");
      } else if (hobby.setting === "indoors") {
        points += 6;
      }
    }

    // Graded tag signals, so a perfect score is rare instead of shared by hundreds.
    maxPoints += 18;
    points += Math.min(3, (hobby.tags || []).filter((t) => vibeTags.includes(t)).length) * 6;
  }

  // Picked areas, then picked kinds within them.
  if (Array.isArray(quiz.domains) && quiz.domains.length > 0) {
    maxPoints += 16;
    if (quiz.domains.includes(hobby.domain)) {
      points += 16;
      distinctiveReasons.push(DOMAIN_META[hobby.domain]?.short || hobby.domain);
    } else {
      dealbreakerFactor *= 0.35;
    }
  }
  if (Array.isArray(quiz.kinds) && quiz.kinds.length > 0) {
    maxPoints += 12;
    if (quiz.kinds.includes(hobby.subdomain)) {
      points += 12;
      distinctiveReasons.unshift(hobby.subdomain);
    } else if (quiz.kinds.some((kind) => domainOfSubdomain(kind) === hobby.domain)) {
      dealbreakerFactor *= 0.5;
    } else {
      points += 8;
    }
  }

  // What it is like at home. Hobbies done out in the world ("big") bring no noise or mess home.
  const away = hobby.space === "big";
  if (quiz.space === "small") {
    maxPoints += 12;
    if (hobby.space === "small") { points += 12; genericReasons.push("Small space"); }
    else if (away) points += 6;
    else dealbreakerFactor *= 0.35;
  }
  if (quiz.noise === "quiet" || quiz.noise === "some") {
    maxPoints += 12;
    if (away || hobby.noise === "quiet") {
      points += 12;
      if (!away && quiz.noise === "quiet") distinctiveReasons.push("Quiet");
    } else if (hobby.noise === "some") points += quiz.noise === "some" ? 12 : 6;
    else dealbreakerFactor *= quiz.noise === "quiet" ? 0.25 : 0.4;
  }
  if (quiz.mess === "clean" || quiz.mess === "some") {
    maxPoints += 12;
    if (away || hobby.mess === "clean") points += 12;
    else if (hobby.mess === "some") points += quiz.mess === "some" ? 12 : 5;
    else dealbreakerFactor *= quiz.mess === "clean" ? 0.3 : 0.5;
  }

  if (Object.hasOwn(ENERGY_ORDER, quiz.intensity)) {
    maxPoints += 14;
    const dist = Math.abs(ENERGY_ORDER[quiz.intensity] - (ENERGY_ORDER[hobby.energy] ?? 1));
    if (dist === 0) points += 14;
    else if (dist === 1) points += 6;
    else dealbreakerFactor *= 0.6;
  }
  if (quiz.challenge === "easy") {
    maxPoints += 10;
    points += { easy: 10, moderate: 5 }[hobby.learningCurve] || 0;
  } else if (quiz.challenge === "deep") {
    maxPoints += 10;
    points += { infinite: 10, deep: 7 }[hobby.skillCeiling] || 1;
  }

  // "Yes" only ranks daily-life skills higher (capped to ~+12–15); nothing is hidden.
  if (quiz.dailyLife === "yes") {
    maxPoints += 14;
    if (hobby.dailyLife) {
      points += 14;
      distinctiveReasons.unshift("Daily-life skill");
    }
  }

  let penalty = 0;
  if (quizRejections && typeof quizRejections === "object") {
    const rejEntries = Object.values(quizRejections);
    if (rejEntries.length > 0) {
      let costHits = 0;
      let setupHits = 0;
      let sessionHits = 0;
      let vibeHits = 0;
      let settingHits = 0;
      for (const rej of rejEntries) {
        if (!rej || rej.reason === "none") continue;
        if (rej.reason === "cost" && hobbyCostRank > 0) {
          const rejCostRank = COST_ORDER[rej.cost] ?? 1;
          if (hobbyCostRank >= rejCostRank) costHits += 1;
        } else if (rej.reason === "setup") {
          const rejSetupRank = SETUP_ORDER[rej.setup] ?? 1;
          if ((SETUP_ORDER[hobby.setup] ?? 0) >= Math.max(1, rejSetupRank)) setupHits += 1;
        } else if (rej.reason === "session") {
          const rejSessionRank = SESSION_ORDER[rej.session] ?? 1;
          if ((SESSION_ORDER[hobby.session] ?? 0) >= Math.max(1, rejSessionRank)) sessionHits += 1;
        } else if (rej.reason === "vibe") {
          const rejTags = new Set(interestTags(Array.isArray(rej.tags) ? rej.tags : []));
          const sharedTags = rejTags.size > 0 ? (hobby.tags || []).filter((t) => rejTags.has(t)).length : 0;
          const sameEnergy = Boolean(rej.energy && hobby.energy === rej.energy);
          const sameMental = Boolean(rej.mentalLoad && hobby.mentalLoad === rej.mentalLoad);
          if (sharedTags >= 2) vibeHits += 1;
          else if (sameEnergy && sameMental && sharedTags >= 1) vibeHits += 0.9;
          else if (sameEnergy && sameMental) vibeHits += 0.6;
          else if (sharedTags >= 1 && (sameEnergy || sameMental)) vibeHits += 0.4;
        } else if (rej.reason === "setting") {
          if (rej.setting && hobby.setting === rej.setting) settingHits += 1;
        }
      }
      penalty = Math.min(28, costHits * 10 + setupHits * 8 + sessionHits * 8 + vibeHits * 8 + settingHits * 10);
    }
  }

  if (maxPoints === 0) return { score: 0, reasons: [] };
  // Newcomers first: a hard start costs a few points unless the hobby is widely known.
  if ((hobby.popularity || 0) < 2) penalty += { steep: 8, moderate: 3 }[hobby.learningCurve] || 0;
  // Widely known hobbies get a small lift, unless they break a dealbreaker or match nothing.
  const lift = points > 0 && dealbreakerFactor === 1 ? (hobby.popularity || 0) * 2 : 0;
  const rawPct = Math.round((points / maxPoints) * 100 * dealbreakerFactor) + lift - Math.round(penalty);
  const reasons = [...distinctiveReasons, ...genericReasons].slice(0, 3);
  return { score: Math.max(0, Math.min(100, rawPct)), reasons };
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
  const baseGear = Array.isArray(hobby?.gearTiers?.starter) && hobby.gearTiers.starter.length ? hobby.gearTiers.starter : ["None"];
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

export const SIMILARITY_MIN_SCORE = 10;
export const SIMILARITY_MAX_RESULTS = 24;

// Strict: every requirement needs one ticked alternative. needs === null means something must be bought.
export function canStartWithOwned(hobby, owned) {
  return Array.isArray(hobby?.needs) && hobby.needs.every((alts) => alts.some((id) => owned.has(id)));
}

export function matchesSettingFilter(hobby, setting) {
  if (!setting || setting === "all") return true;
  if (setting === "indoors" || setting === "outdoors") {
    return hobby?.setting === setting || hobby?.setting === "hybrid";
  }
  return hobby?.setting === setting;
}

function getEffectiveRatings(state) {
  const effective = new Map();
  const sessRatings = new Map();
  for (const s of state?.sessions || []) {
    const r = Number(s?.rating);
    if (s?.hobbyId && Number.isInteger(r) && r >= 1 && r <= 5) {
      if (!sessRatings.has(s.hobbyId)) sessRatings.set(s.hobbyId, []);
      sessRatings.get(s.hobbyId).push(r);
    }
  }
  for (const [id, list] of sessRatings) {
    effective.set(id, list.reduce((sum, r) => sum + r, 0) / list.length);
  }
  for (const [id, r] of Object.entries(state?.ratings || {})) {
    const n = Number(r);
    if (id && Number.isInteger(n) && n >= 1 && n <= 5) {
      effective.set(id, n);
    }
  }
  return effective;
}

export function pickContextHobby(allHobbies, state, filters, opts = {}) {
  const maxSessionRank = maxSessionRankFromOpt(opts.maxTime);
  const energy = opts.energy || "all";
  const setting = opts.setting || "all";
  const freeOnly = Boolean(opts.freeOnly);
  const atHome = Boolean(opts.atHome);
  const mode = opts.mode === "bench" || opts.mode === "surprise" ? opts.mode : null;
  const preferStack = opts.preferStack === true;
  const dismissed = new Set(state?.dismissed || []);
  const triedSet = new Set(state?.tried || []);
  const stackIds = new Set([...(state?.active || []), ...(state?.shortlisted || [])]);
  const effectiveRatings = getEffectiveRatings(state);

  const rawRecent = [
    ...(opts.excludeId ? [opts.excludeId] : []),
    ...(Array.isArray(opts.recentIds) ? opts.recentIds : (opts.recentIds instanceof Set ? [...opts.recentIds] : (Array.isArray(state?.recentPicks) ? state.recentPicks : []))),
  ];
  const recentList = [...new Set(rawRecent.filter((id) => typeof id === "string" && id))];

  const fits = (h) => {
    if (dismissed.has(h.id)) return false;
    const effRating = effectiveRatings.get(h.id);
    if (effRating !== undefined && effRating <= 2) return false;
    if (atHome && h.location?.required) return false;
    if (freeOnly && h.cost !== "free") return false;
    if (energy !== "all" && h.energy !== energy) return false;
    if (!matchesSettingFilter(h, setting)) return false;
    const hSessRank = SESSION_ORDER[h.session] ?? 0;
    const hSetupRank = SETUP_ORDER[h.setup] ?? 0;
    if (hSessRank > maxSessionRank) return false;
    if (maxSessionRank === 0 && hSetupRank > 0) return false;
    if (maxSessionRank === 1 && hSetupRank > 1) return false;
    return true;
  };

  let pool = [];
  let source = "catalog";
  if (mode === "bench") {
    pool = (allHobbies || []).filter((h) => stackIds.has(h.id) && fits(h));
    source = "stack";
  } else if (mode === "surprise") {
    const isUntried = (h) => !triedSet.has(h.id) && !stackIds.has(h.id) && fits(h);
    const filteredPool = filterAndSortHobbies(allHobbies || [], state, filters || {}).map((it) => it.hobby).filter(isUntried);
    if (filteredPool.length > 0) {
      pool = filteredPool;
      source = "filtered";
    } else {
      pool = (allHobbies || []).filter(isUntried);
      source = "catalog";
    }
  } else {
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
  }

  if (pool.length === 0) return { hobby: null, source, poolSize: 0 };
  const recentSet = new Set(recentList);
  const fresh = pool.filter((h) => !recentSet.has(h.id));
  let choice;
  if (fresh.length > 0) {
    choice = fresh[Math.floor(Math.random() * fresh.length)];
  } else if (pool.length > 1) {
    let bestIdx = -1;
    let leastRecent = [];
    for (const h of pool) {
      const idx = recentList.indexOf(h.id);
      if (idx > bestIdx) { bestIdx = idx; leastRecent = [h]; }
      else if (idx === bestIdx) leastRecent.push(h);
    }
    choice = leastRecent[Math.floor(Math.random() * leastRecent.length)];
  } else {
    choice = pool[0];
  }
  return { hobby: choice, source, poolSize: pool.length };
}

export function computeAffinityMap(allHobbies, state, interestsData = null) {
  const hobbyById = new Map(allHobbies.map((h) => [h.id, h]));
  const dismissedSet = new Set(state.dismissed || []);
  const activeSet = new Set(state.active || []);
  const shortlistedSet = new Set(state.shortlisted || []);
  const effectiveRatings = getEffectiveRatings(state);

  const seedIds = new Set();
  const negativeIds = new Set();
  for (const [id, r] of effectiveRatings) {
    if (!hobbyById.has(id)) continue;
    if (r >= 4) seedIds.add(id);
    else if (r <= 2) negativeIds.add(id);
  }
  for (const id of [...activeSet, ...shortlistedSet]) {
    if (hobbyById.has(id) && !effectiveRatings.has(id)) seedIds.add(id);
  }

  const seeds = [...seedIds].map((id) => hobbyById.get(id)).filter(Boolean);
  const negSeeds = [...negativeIds].map((id) => hobbyById.get(id)).filter(Boolean);

  const interestBoosts = new Map();
  const followingSet = new Set(state.interests?.following || []);
  const curiousSet = new Set(state.interests?.curious || []);
  if (interestsData?.interests && (followingSet.size > 0 || curiousSet.size > 0)) {
    for (const it of interestsData.interests) {
      const weight = followingSet.has(it.id) ? 6.5 : curiousSet.has(it.id) ? 3.5 : 0;
      if (!weight) continue;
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
    const rating = effectiveRatings.get(s.id);
    const ratingBoost = rating ? rating / 3 : 1;
    domainWeights.set(s.domain, (domainWeights.get(s.domain) || 0) + 1.5 * ratingBoost);
    for (const t of interestTags(s.tags)) tagWeights.set(t, (tagWeights.get(t) || 0) + 1.2 * ratingBoost);
    for (const relId of s.related || []) {
      if (!directRelated.has(relId)) directRelated.set(relId, []);
      directRelated.get(relId).push(s.name);
    }
  }

  const negDomainWeights = new Map(), negTagWeights = new Map(), negDirectWeights = new Map();
  for (const n of negSeeds) {
    const rating = effectiveRatings.get(n.id);
    const negBoost = (3 - rating) * 0.75; // 2 stars -> 0.75, 1 star -> 1.5
    negDomainWeights.set(n.domain, (negDomainWeights.get(n.domain) || 0) + 0.4 * negBoost);
    for (const t of interestTags(n.tags)) negTagWeights.set(t, (negTagWeights.get(t) || 0) + 1.2 * negBoost);
    for (const relId of n.related || []) {
      negDirectWeights.set(relId, (negDirectWeights.get(relId) || 0) + 6 * negBoost);
    }
  }

  const scores = new Map();
  for (const h of allHobbies) {
    if (seedIds.has(h.id) || negativeIds.has(h.id) || dismissedSet.has(h.id) || activeSet.has(h.id) || shortlistedSet.has(h.id)) continue;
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
      const nw = negTagWeights.get(t) || 0;
      if (nw > 0) sim -= nw * 1.6;
    }
    sim -= negDirectWeights.get(h.id) || 0;
    sim -= (negDomainWeights.get(h.domain) || 0) * 1.4;
    if (sim > 0) {
      const reason = sources.length > 0 ? `Goes with ${sources.slice(0, 2).join(" & ")}`
        : intBoost ? `From interest: ${intBoost.names.join(" & ")}`
        : matchedTags.length > 0 ? `Also about ${matchedTags.slice(0, 2).join(", ")}`
        : `In ${h.domain}`;
      scores.set(h.id, { sim, reason });
    }
  }
  return scores;
}

export function computeSimilarityMap(target, allHobbies, opts = {}) {
  if (!target) return new Map();
  const minScore = opts.minScore ?? SIMILARITY_MIN_SCORE;
  const limit = opts.limit ?? SIMILARITY_MAX_RESULTS;
  const targetTags = new Set(interestTags(target.tags));
  const directRelated = new Set(target.related || []);
  const catalog = Array.isArray(allHobbies) ? allHobbies : [];
  const totalCount = Math.max(catalog.length, 1);
  const logN = Math.log(Math.max(totalCount, 2));
  const tagDf = new Map();
  for (const h of catalog) {
    for (const t of new Set(h.tags || [])) tagDf.set(t, (tagDf.get(t) || 0) + 1);
  }
  const tagWeight = (tag) => {
    const df = Math.min(tagDf.get(tag) || 1, totalCount);
    return 1.2 + 4.0 * Math.pow(1 - Math.log(df) / logN, 2);
  };

  const candidates = [];
  for (const h of catalog) {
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
    const sharedTags = [...new Set(h.tags || [])].filter((t) => targetTags.has(t));
    if (sharedTags.length) {
      const weighted = sharedTags.map((t) => ({ t, w: tagWeight(t) })).sort((a, b) => b.w - a.w || a.t.localeCompare(b.t));
      for (const item of weighted) sim += item.w;
      parts.push(weighted.slice(0, 2).map((x) => `#${x.t}`).join(" "));
    }
    if (h.setting && h.setting === target.setting) sim += 1.5;
    if (h.mentalLoad && h.mentalLoad === target.mentalLoad) sim += 1;
    if (h.energy && h.energy === target.energy) sim += 1;
    if (Object.hasOwn(COST_ORDER, h.cost) && Object.hasOwn(COST_ORDER, target.cost)) {
      const cd = Math.abs(COST_ORDER[h.cost] - COST_ORDER[target.cost]);
      if (cd === 0) sim += 1.2;
      else if (cd === 1) sim += 0.4;
    }
    if (h.social && target.social) {
      if (h.social === target.social) sim += 1.2;
      else if (h.social === "either" || target.social === "either") sim += 0.5;
    }
    if (Object.hasOwn(SESSION_ORDER, h.session) && Object.hasOwn(SESSION_ORDER, target.session)) {
      const sd = Math.abs(SESSION_ORDER[h.session] - SESSION_ORDER[target.session]);
      if (sd === 0) sim += 1.2;
      else if (sd === 1) sim += 0.5;
    }
    if (sim > 0 && sim >= minScore) {
      const reason = parts.length ? `${parts.join(" · ")}` : h.domain;
      candidates.push({ id: h.id, sim, reason });
    }
  }

  candidates.sort((a, b) => b.sim - a.sim || a.id.localeCompare(b.id));
  const out = new Map();
  for (const item of candidates.slice(0, limit)) {
    out.set(item.id, { sim: item.sim, reason: item.reason });
  }
  return out;
}

// Excluded hobbies still count as evidence of taste; they are just never suggested.
export function getTopRecommendations(allHobbies, state, limit = 6, interestsData = null, exclude = new Set()) {
  const map = computeAffinityMap(allHobbies, state, interestsData);
  return allHobbies.filter((h) => map.has(h.id) && !exclude.has(h.id)).map((h) => ({ hobby: h, ...map.get(h.id) })).sort((a, b) => b.sim - a.sim).slice(0, limit);
}

const NOT_A_GUIDE_RE = /^https?:\/\/([a-z0-9-]+\.)*(reddit|wikipedia)\.(com|org)\//i;

function splitSearchWords(text) {
  return String(text || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

function termMatchesWordStart(term, words, rawTokens = []) {
  return words.some((w) => w.startsWith(term)) || rawTokens.some((tok) => tok.startsWith(term));
}

const searchFieldsCache = new WeakMap();

function extractHobbySearchFields(hobby) {
  const cached = hobby && searchFieldsCache.get(hobby);
  if (cached) return cached;
  const nameRaw = String(hobby?.name || "").toLowerCase();
  const nameWords = splitSearchWords(nameRaw);
  const nameTokens = nameRaw.split(/\s+/).filter(Boolean);
  const tagText = (hobby?.tags || []).join(" ").toLowerCase();
  const tagWords = splitSearchWords(tagText);
  const taglineText = String(hobby?.tagline || "").toLowerCase();
  const taglineWords = splitSearchWords(taglineText);
  const starterGear = Array.isArray(hobby?.gearTiers?.starter) ? hobby.gearTiers.starter : [];
  const otherText = [hobby?.summary, hobby?.domain, hobby?.setting, ...starterGear]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  const otherWords = splitSearchWords(otherText);
  const otherTokens = otherText.split(/\s+/).filter(Boolean);
  const fields = { nameRaw, nameWords, nameTokens, tagWords, taglineWords, otherWords, otherTokens };
  if (hobby && typeof hobby === "object") searchFieldsCache.set(hobby, fields);
  return fields;
}

// Everyday words for things the catalog names differently. Each entry is another
// way to match (whole words only), never a replacement for what was typed.
const SEARCH_SYNONYMS = {
  bike: ["cycling", "bicycle"], biking: ["cycling"], bicycle: ["cycling"],
  gym: ["strength"], lifting: ["strength"], weights: ["strength"], weightlifting: ["strength"],
  exercise: ["fitness", "strength"], workout: ["fitness", "strength", "calisthenics"], keepfit: ["fitness"],
  jog: ["running"], jogging: ["running"],
  bake: ["baking"], baking: ["bake"], cakes: ["cake"],
  cook: ["cooking"], food: ["cooking"],
  dance: ["dancing"], dancing: ["dance"],
  sing: ["singing", "choir"], singing: ["choir"],
  dnd: ["tabletop role playing"], dungeons: ["tabletop role playing"], rpg: ["tabletop role playing", "larp"],
  warhammer: ["wargaming", "miniature painting"],
  minecraft: ["video games"], gaming: ["video games"], gamer: ["video games"], fortnite: ["video games"],
  videogames: ["video games"], videogame: ["video games"], boardgames: ["board games"], boardgame: ["board games"],
  movie: ["film", "filmmaking", "cinema"], movies: ["film", "filmmaking", "movie", "cinema"],
  cinema: ["film", "movie"], films: ["film"],
  star: ["astronomy", "stargazing", "astrophotography"], stars: ["astronomy", "stargazing", "astrophotography"],
  space: ["astronomy"], stargazing: ["astronomy"],
  soccer: ["football"],
  computer: ["coding", "computing"], computers: ["coding", "computing"], programming: ["coding"], code: ["coding"],
  crafts: ["craft"], crafting: ["craft"],
  hike: ["hiking"], hill: ["hiking"], hillwalking: ["hiking"],
  jewelry: ["jewellery"], jewellery: ["jewelry"],
  maths: ["math"], math: ["maths"],
  clothes: ["sewing", "dressmaking"], animals: ["wildlife", "pet"], animal: ["wildlife", "pet"],
  pets: ["pet", "dog training", "cat training", "fishkeeping"],
  lego: ["brick"], language: ["languages"], languages: ["language"],
  sketch: ["drawing"], sketching: ["drawing"], doodle: ["drawing"], doodling: ["drawing"],
  robot: ["robotics"], robots: ["robotics"],
  gardening: ["garden"], plants: ["houseplants", "gardening"],
  fix: ["repair", "mechanics", "maintenance"], exam: ["study"], exams: ["study"],
  photo: ["photography"], photos: ["photography"], dinner: ["meals", "cooking"], dinners: ["meals", "cooking"], lunch: ["meals", "cooking"], marathon: ["running"],
  // Apps and brands the hobby names leave out.
  aeropress: ["filter coffee"], v60: ["filter coffee"], pkm: ["personal note"], cssbattle: ["css art"],
  wayback: ["old web"], antichess: ["chess variants"], leetcode: ["coding puzzles"], codeforces: ["coding puzzles"],
  drawabox: ["perspective drawing"], openstreetmap: ["armchair mapping"],
};

// Words that say nothing about which hobby is wanted: "learn to sew" means "sew".
const SEARCH_FILLER = new Set([
  "a", "an", "the", "to", "of", "for", "my", "and", "some", "something", "stuff", "i", "want", "how",
  "learn", "learning", "start", "get", "into", "try", "do", "doing", "go", "going", "play", "playing",
  "make", "making", "lessons", "class", "classes", "club", "kit", "kits", "set", "sets", "hobby", "hobbies",
  "anything", "things", "thing", "today", "tonight", "now", "like", "love", "enjoy", "best", "idea", "ideas",
  "own", "better", "help", "me", "with", "on", "about", "beginner", "beginners", "kind", "sort",
]);

// Hobbies suited to an aim no name or tag spells out.
const oneOf = (...ids) => {
  const set = new Set(ids);
  return (h) => set.has(h.id);
};
const forFocus = oneOf("lichess", "juggling", "archery", "bouldering", "knitting", "crochet-amigurumi", "jigsaw-puzzles", "origami-modular", "woodworking", "drawing");
const forShy = oneOf("volunteering", "board-games", "book-clubs", "pottery", "community-gardening", "community-choir", "birdwatching", "photography", "daily-walking");
const forThrills = oneOf("rock-climbing", "surfing", "mountain-biking", "kayaking-and-canoeing", "coasteering", "skateboarding", "parkour", "karting", "canyoning", "snowboarding", "skydiving", "paragliding");
const forStrength = oneOf("strength-training", "calisthenics-skills", "bouldering", "rock-climbing", "powerlifting", "rowing", "grip-strength-training");
const forHelping = oneOf("volunteering", "befriending", "repair-cafe-fixing", "animal-rescue", "litter-picking", "community-gardening", "scout-and-guide-leading", "first-aid");
const forMeditating = oneOf("breathwork-meditation", "yoga", "tai-chi", "qigong");
const withAnimals = (h) => h.subdomain === "Animals & Pets" || h.subdomain === "Animals Outdoors";
const isCreative = (h) => ["Art, Photo & Writing", "Making, Fixing & Craft", "Music & Performance"].includes(h.domain);

// Whole searches that describe a wish rather than a name.
const SEARCH_WISHES = {
  free: (h) => h.cost === "free",
  "for free": (h) => h.cost === "free",
  "no money": (h) => h.cost === "free",
  "with no money": (h) => h.cost === "free",
  "without money": (h) => h.cost === "free",
  cheap: (h) => h.cost === "free" || h.cost === "low",
  "at home": (h) => !h.location?.required && h.setting !== "outdoors",
  indoors: (h) => h.setting === "indoors",
  outdoors: (h) => h.setting === "outdoors",
  outside: (h) => h.setting === "outdoors",
  "with friends": (h) => h.social === "group",
  friends: (h) => h.social === "group",
  alone: (h) => h.social === "solo",
  solo: (h) => h.social === "solo",
  relax: (h) => h.energy === "low" && h.mentalLoad === "low",
  relaxing: (h) => h.energy === "low" && h.mentalLoad === "low",
  calm: (h) => h.energy === "low" && h.mentalLoad === "low",
  chill: (h) => h.energy === "low" && h.mentalLoad === "low",
  easy: (h) => h.learningCurve === "easy",
  music: (h) => h.subdomain === "Music",
  quiet: (h) => h.noise === "quiet",
  creative: isCreative,
  animals: withAnimals,
  animal: withAnimals,
  adhd: forFocus,
  focus: forFocus,
  concentrate: forFocus,
  concentration: forFocus,
  shy: forShy,
  adrenaline: forThrills,
  thrill: forThrills,
  adventure: forThrills,
  stronger: forStrength,
  meditate: forMeditating,
  meditation: forMeditating,
  sport: (h) => h.domain === "Sport & Fitness",
  sports: (h) => h.domain === "Sport & Fitness",
  craft: (h) => h.domain === "Making, Fixing & Craft",
  crafts: (h) => h.domain === "Making, Fixing & Craft",
  stressed: (h) => h.energy === "low" && h.mentalLoad === "low",
  anxious: (h) => h.energy === "low" && h.mentalLoad === "low",
  anxiety: (h) => h.energy === "low" && h.mentalLoad === "low",
  depressed: (h) => isGentle(h),
  depression: (h) => isGentle(h),
  lonely: (h) => isSociable(h),
  loneliness: (h) => isSociable(h),
  insomnia: (h) => isWindDown(h),
  teenager: (h) => !h.ageLegal?.minAge && h.learningCurve !== "steep",
  teenagers: (h) => !h.ageLegal?.minAge && h.learningCurve !== "steep",
};

// Phrases inside a longer search that describe what is wanted ("free to do outside").
// Each is checked against a hobby's own fields; the words left over are searched as usual.
const isHome = (h) => !h.location?.required && h.setting !== "outdoors";
const isRelaxing = (h) => h.energy === "low" && h.mentalLoad === "low";
// Small, cheap, easy things for a low day.
const isGentle = (h) => h.learningCurve === "easy" && h.energy !== "high" && (h.cost === "free" || h.cost === "low");
const isSociable = (h) => h.social === "group" && h.learningCurve !== "steep" && h.cost !== "high";
// Not food or drink (coffee) and not garden jobs: things to do sitting down before bed.
const isWindDown = (h) => isRelaxing(h) && isHome(h) && h.setting !== "on-screen" && h.noise === "quiet" && h.mess !== "messy"
  && h.domain !== "Food & Drink" && h.domain !== "Home, Garden & Pets";
const isCompany = (h) => h.social !== "solo" && h.learningCurve !== "steep" && h.setting !== "on-screen";
const isForChildren = (h) => h.learningCurve === "easy" && !h.ageLegal?.minAge && h.cost !== "high" && !splitSafety(h.summary).note;
const isActive = (h) => ["Sport & Fitness", "Dance & Circus", "Outdoors & Nature"].includes(h.domain)
  && (h.energy === "high" || (h.energy === "medium" && h.domain !== "Outdoors & Nature"));
const PHRASE_WISHES = [
  [/\b(for free|free|(with )?no money|without (spending|money)( any)?( money)?|costs? nothing|broke|skint)\b/, (h) => h.cost === "free"],
  [/\b(cheap|inexpensive|low cost|not (too )?expensive|on a budget)\b/, (h) => h.cost === "free" || h.cost === "low"],
  [/\b(no car|without a car|(dont|cant) drive)\b/, (h) => h.needsCar !== true],
  [/\b(less|off|away from|cut down on|limit)( my| the)?( time)?( on)?( my| the)? (phone|screens?|computer)( time)?\b/, (h) => h.setting !== "on-screen"],
  [/\b(adhd|(cant|help( me)?( to)?) (concentrate|focus)|concentrate|concentration|focus(ing)?)\b/, forFocus],
  [/\b(shy|introvert(ed)?|socially (anxious|awkward))\b/, forShy],
  [/\b(adrenaline( rush)?|thrill(s|ing)?|adventur(e|ous))\b/, forThrills],
  [/\b((get(ting)?|be|become|becoming) stronger|build(ing)? (some )?muscles?)\b/, forStrength],
  [/\b(help(ing)? (other )?(people|others)|giv(e|ing) back|good cause|charity)\b/, forHelping],
  [/\b(no friends|lonely|loneliness)\b/, isSociable],
  [/\b((cant|cannot|can not|trouble|help( me)?( to)?) (get to |fall )?(a)?sleep(ing)?|fall(ing)? asleep|insomnia|before bed(time)?|wind(ing)? down)\b/, isWindDown],
  [/\b((make|making|earn|earning)( some| extra| a bit of)? (money|cash)|sell(ing)?( (things|stuff|what))?( (i|you) (can )?(make|made))?|side hustle)\b/, (h) => Boolean(h.yields?.includes("give"))],
];

// What "not ...", "no ...", "I hate ..." and the like can rule out.
const NOT_WISHES = [
  [/^(outside|outdoors?)$/, (h) => h.setting !== "outdoors"],
  [/^(inside|indoors?)$/, (h) => h.setting !== "indoors"],
  [/^(sports?|sporty)$/, (h) => h.domain !== "Sport & Fitness"],
  [/^(screens?|computers?|phones?|online)$/, (h) => h.setting !== "on-screen"],
  [/^(messy|mess)$/, (h) => h.mess === "clean"],
  [/^(loud|noisy|noise)$/, (h) => h.noise !== "loud"],
  [/^(people|groups?|others|teams?|crowds?|social|socialising)$/, (h) => h.social !== "group"],
  [/^(expensive|pricey|dear)$/, (h) => h.cost === "free" || h.cost === "low"],
  [/^(hard|difficult|complicated)$/, (h) => h.learningCurve !== "steep"],
  [/^(exercise|sweating|sweat|physical|strenuous|active|tiring)$/, (h) => h.energy === "low"],
  [/^(driving|car)$/, (h) => h.needsCar !== true],
];
// "no idea what to do" rules nothing out.
const NOT_IGNORED = new Set(["sure", "idea", "clue", "know", "one", "point", "problem", "matter", "much", "really", "fun", "bored", "what", "how"]);
const NOT_PHRASE = /\b(?:not|no|without|never|isnt|hate|hates|hating|dislike|avoid(?:ing)?|away from|sick of|rather not|cant stand|(?:dont|do not) (?:like|want|enjoy))(?: (?:a|an|the|any|too|so|very|much|to|be|being|into|doing|do|go|going|playing|play|involve|involves|involving|with|on|in|of))* ([\p{L}\p{N}]+)(?![\p{L}\p{N}])/u;
const NOT_ALSO = /^ (?:or|nor) (?:(?:a|an|the|any|too) )?([\p{L}\p{N}]+)(?![\p{L}\p{N}])/u;

function ruleOut(word) {
  const known = NOT_WISHES.find(([re]) => re.test(word));
  if (known) return known[1];
  const forms = searchWordForms(word);
  return (h) => {
    const f = extractHobbySearchFields(h);
    return !hasForm(f.nameWords, forms) && !hasForm(f.tagWords, forms);
  };
}

// Takes every "not ..." out of the sentence, with what each one rules out.
function readRuledOut(input) {
  let text = input;
  const tests = [];
  for (let found = NOT_PHRASE.exec(text); found; found = NOT_PHRASE.exec(text)) {
    let end = found.index + found[0].length;
    const word = found[1];
    if (!NOT_IGNORED.has(word)) {
      tests.push(ruleOut(word));
      for (let more = NOT_ALSO.exec(text.slice(end)); more && NOT_WISHES.some(([re]) => re.test(more[1])); more = NOT_ALSO.exec(text.slice(end))) {
        tests.push(ruleOut(more[1]));
        end += more[0].length;
      }
    }
    text = `${text.slice(0, found.index)} ${text.slice(end)}`;
  }
  return { text, tests };
}

const SENTENCE_WISHES = [
  [/\b(depress(ed|ion)|feeling (low|down|sad)|low mood)\b/, isGentle],
  [/\b((with|for) (my |a )?(dad|mum|mom|mam|parents?|girlfriend|boyfriend|partner|wife|husband|brother|sister|family|grand(ad|pa|ma|mother|father|parents)|granny|nan|son|daughter)|(first )?date( night| ideas?)|first date|as a couple)\b/, isCompany],
  [/\b(for|with) (my |a |the )?(kids?|children|child|toddlers?)\b/, isForChildren],
  [/\b(at night( ?time)?|(for |in the )?night ?time|for night|in the evenings?|evenings?|after (work|school))\b/, (h) => (isHome(h) && h.session !== "half-day" && h.session !== "full-day") || /night|star/i.test(h.name)],
  [/\b(in (the )?|for (the )?)?winter\b/, (h) => h.setting !== "outdoors" && h.weather !== "fair-weather"],
  [/\b(outside|outdoors?|(in the )?fresh air)\b/, (h) => h.setting === "outdoors"],
  [/\b(indoors?|inside|(on a )?rainy days?)\b/, (h) => h.setting === "indoors"],
  [/\b(at home|in my (bed)?room)\b/, isHome],
  [/\b(with (my )?(friends|mates)|with (other )?people|with others|meet(ing)? (new )?people|mak(e|ing) (new )?friends)\b/, (h) => h.social === "group"],
  [/\b(on my own|by myself|alone|solo)\b/, (h) => h.social === "solo"],
  [/\b(relax(ing)?|calm(ing)?|chill(ing)?|unwind|de ?stress|(?<!exams? )stress(ed)?( out| relief)?|anxious|anxiety)\b/, isRelaxing],
  [/\b(creative|artistic|mak(e|ing) (things|stuff)|with my hands)\b/, isCreative],
  [/\b(get(ting)? (fit(ter)?|in shape)|keep(ing)? fit|fit|fitness|active|exercise|lose weight)\b/, isActive],
  [/\b(easy|simple)\b/, (h) => h.learningCurve === "easy"],
  [/\bquiet\b/, (h) => h.noise === "quiet"],
  [/\b(animals?|pets?)\b/, withAnimals],
  [/\bexperiments?\b/, (h) => h.domain === "Science"],
  [/\b(in|on) (the )?water\b/, (h) => Boolean(h.tags?.includes("water")) || h.subdomain === "Water, Snow & Mountain"],
];

// "20 euro", "under 50" and "15 year old" carry a number that sets the test.
const NUMBER_WISHES = [
  [/\b(?:(?:under|less than|up to|only) (?:euro )?(\d{1,4})(?: euros?| eur)?|euro (\d{1,4})|(\d{1,4}) (?:euros?|eur))(?![\p{L}\p{N}])/u,
    (most) => (h) => h.costBreakdown?.startupEurMin <= most && (h.costBreakdown?.monthlyEurMin || 0) <= most],
  [/\b(?:(\d{1,2}) (?:year|yr)s? ?old|(?:im|i am|aged) (1[0-7])|teen(?:ager)?s?()) ?\b/,
    (age) => (h) => (h.ageLegal?.minAge || 0) <= (age || 15) && h.learningCurve !== "steep"],
];

// Words that only hold a sentence together.
const SENTENCE_FILLER = new Set([
  ...SEARCH_FILLER, "that", "thats", "is", "are", "im", "me", "we", "us", "need", "would", "like", "love", "can", "could",
  "should", "with", "on", "in", "at", "but", "or", "new", "good", "nice", "fun", "activity", "activities", "find", "looking",
  "more", "bit", "really", "very", "also", "way", "ways", "what", "where", "which", "out", "when", "am", "be", "it", "its",
  "dont", "have", "got", "just", "not", "too", "spend", "spending", "money", "pastime", "pastimes", "beginner", "feel",
  "girl", "boy", "lad", "guy", "woman", "man", "person", "night", "time",
]);

// What a sentence asks for, or null when it is one word or names no wish.
// `never` holds what was ruled out ("not outdoors"), which always applies.
function readSentence(q) {
  const plain = q.replace(/€/g, " euro ").replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
  let text = ` ${plain} `;
  if (plain.split(" ").length < 2) return null;
  const wishes = [];
  const take = (re, test) => {
    wishes.push(test);
    text = text.replace(new RegExp(re.source, `g${re.unicode ? "u" : ""}`), " ");
  };
  for (const [re, make] of NUMBER_WISHES) {
    const found = re.exec(text);
    if (found) take(re, make(Number(found.slice(1).find(Boolean)) || 0));
  }
  for (const [re, test] of PHRASE_WISHES) if (re.test(text)) take(re, test);
  const ruled = readRuledOut(text);
  text = ruled.text;
  for (const [re, test] of SENTENCE_WISHES) if (re.test(text)) take(re, test);
  if (!wishes.length && !ruled.tests.length) return null;
  return { wishes, never: ruled.tests, rest: text.split(" ").filter((w) => w && !SENTENCE_FILLER.has(w)) };
}

// The word itself and its everyday endings: run/running, bake/baking, hobby/hobbies.
function searchWordForms(word) {
  const stems = [word];
  if (word.length > 3 && word.endsWith("ies")) stems.push(`${word.slice(0, -3)}y`);
  else if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) stems.push(word.slice(0, -1));
  const forms = new Set();
  for (const s of stems) {
    for (const form of [s, `${s}s`, `${s}es`, `${s}ing`, `${s}${s.slice(-1)}ing`]) forms.add(form);
    if (s.endsWith("e")) forms.add(`${s.slice(0, -1)}ing`);
  }
  return forms;
}

// Each typed word becomes a slot: how it was typed, plus other words that count.
function searchSlots(terms) {
  return terms.map((term) => ({
    term,
    forms: searchWordForms(term),
    alts: (Object.hasOwn(SEARCH_SYNONYMS, term) ? SEARCH_SYNONYMS[term] : [])
      .map((alt) => alt.split(" ").map(searchWordForms)),
  }));
}

const hasForm = (words, forms) => words.some((w) => forms.has(w));

// Name hits outrank tag hits, which outrank tagline and summary/domain/gear hits.
// `useAlts` lets synonyms fill a slot; a strict slot needs a whole word outside the name.
function searchTier(f, q, slots, useAlts) {
  if (q && f.nameRaw === q) return 6;
  const fill = (slot, words, tokens, loose) => hasForm(words, slot.forms)
    || (loose && termMatchesWordStart(slot.term, words, tokens))
    || (useAlts && slot.alts.some((alt) => alt.every((forms) => hasForm(words, forms))));
  if (slots.every((s) => fill(s, f.nameWords, f.nameTokens, true)) || (q && f.nameRaw.startsWith(q))) {
    return slots.every((s) => hasForm(f.nameWords, s.forms) || (useAlts && s.alts.length)) ? 5 : 4.5;
  }
  const levels = [
    [3, f.tagWords, f.tagWords],
    [2, f.taglineWords, []],
    [1, f.otherWords, f.otherTokens],
  ];
  const words = [...f.nameWords];
  const tokens = [...f.nameTokens];
  for (const [tier, more, moreTokens] of levels) {
    words.push(...more);
    tokens.push(...moreTokens);
    if (slots.every((s) => fill(s, words, tokens, !s.strict))) return tier;
  }
  return 0;
}

// Direct matches first; a synonym hit ranks just below a direct one.
function searchScoreSlots(hobby, q, slots) {
  if (!slots.length) return 0;
  const f = extractHobbySearchFields(hobby);
  const direct = searchTier(f, q, slots, false);
  if (!slots.some((s) => s.alts.length)) return direct;
  return Math.max(direct, searchTier(f, q, slots, true) - 0.5);
}

function cleanSearchTerms(terms) {
  return (Array.isArray(terms) ? terms : []).map((t) => String(t || "").toLowerCase().replace(/^#+/, "")).filter(Boolean);
}

export function searchRelevance(hobby, q, terms) {
  const norm = typeof q === "string" ? q.trim().toLowerCase() : "";
  return searchScoreSlots(hobby, norm, searchSlots(cleanSearchTerms(terms)));
}

// Letters changed, added, dropped or swapped between two words; stops past `max`.
function typoDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      let d = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      // A swap counts a shade less, so "paino" means "piano" rather than "paint".
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, prev2[j - 2] + 0.9);
      row.push(d);
    }
    if (Math.min(...row) > max) return max + 1;
    prev2 = prev;
    prev = row;
  }
  return prev[b.length];
}

// Every word the catalog knows, weighted so names and tags win a tie.
function searchVocabulary(hobbies) {
  const vocab = new Map();
  const add = (word, weight) => vocab.set(word, (vocab.get(word) || 0) + weight);
  for (const word of Object.keys(SEARCH_SYNONYMS)) add(word, 50);
  for (const h of hobbies) {
    const f = extractHobbySearchFields(h);
    for (const w of f.nameWords) add(w, 100);
    for (const w of f.tagWords) add(w, 20);
    for (const w of f.taglineWords) add(w, 2);
    for (const w of f.otherWords) add(w, 1);
  }
  return vocab;
}

// Everyday words the catalog may not use, which are not typos.
const PLAIN_WORDS = new Set((
  "hate hates hating dislike avoid stand sick rather never nothing away isnt cant cannot dont lonely loneliness sleep "
  + "asleep insomnia depressed depression feeling feel down anxious anxiety stress stressed tired girlfriend boyfriend "
  + "partner wife husband parents father mother brother sister daughter family grandad granny children child teen "
  + "teenager year years euro euros night evening winter summer weekend school work earn cash sell hurt harm myself "
  + "kill suicide suicidal dying death drive sure idea clue know "
  + "strong stronger shy adhd adrenaline better marathon concentrate focus date phone thrill meditation own"
).split(" "));

// A word the catalog has never heard of becomes the closest one it has.
function fixTypo(term, vocab) {
  if (term.length < 4 || /\d/.test(term) || SENTENCE_FILLER.has(term) || PLAIN_WORDS.has(term.replace(/[^\p{L}]/gu, ""))
    || Object.hasOwn(SEARCH_WISHES, term) || [...PHRASE_WISHES, ...SENTENCE_WISHES].some(([re]) => re.test(term))) return term;
  for (const word of vocab.keys()) if (word.startsWith(term)) return term;
  const max = term.length < 7 ? 1 : 2;
  let best = term;
  let bestDistance = max + 1;
  let bestWeight = 0;
  for (const [word, weight] of vocab) {
    // People rarely get the first letter wrong, and a short word rarely has one too many.
    if (word[0] !== term[0] && !(word[0] === term[1] && word[1] === term[0])) continue;
    if (term.length <= 4 && word.length < term.length) continue;
    const distance = typoDistance(term, word, max);
    if (distance < bestDistance || (distance === bestDistance && weight > bestWeight)) {
      best = word;
      bestDistance = distance;
      bestWeight = weight;
    }
  }
  return bestDistance <= max ? best : term;
}

const CRISIS_WORDS = /\b(suicid\w*|self[- ]?harm\w*|(kill|hurt)(ing)? myself|want to die|end my life)\b/i;
const LOW_WORDS = /\b(depress(ed|ion)|lonely|loneliness|feeling (low|down)|low mood)\b/i;
const HELP_LINES = "Samaritans are free on 116 123, day or night. Under 18, ring Childline on 1800 66 66 66. In an emergency, ring 112 or 999.";

// Help lines for a search that sounds like someone is struggling. `only` means show nothing else.
export function searchSupport(query) {
  const text = String(query || "");
  if (CRISIS_WORDS.test(text)) return { only: true, text: `Please talk to someone now. ${HELP_LINES}` };
  if (LOW_WORDS.test(text)) return { only: false, text: `If it all feels heavy, you can talk to someone. ${HELP_LINES}` };
  return null;
}

/**
 * Everything one search needs: a scorer for each hobby, and `corrected` when a
 * misspelt word was swapped for a known one. `core` is the words without filler
 * like "how to"; `wish` says the whole search describes a wish, not a name.
 */
export function prepareSearch(hobbies, query) {
  const asked = String(query || "").toLowerCase()
    .replace(/\bd\s*(&|and|n)\s*d\b/g, "dnd")
    .replace(/\b(gaeilge|irish language|(learn|speak|practise|study)(ing)?( to speak)? irish)\b(?! (dance|dancing|music))/g, "conversational language");
  const typed = cleanSearchTerms(asked.split(/\s+/));
  if (!typed.length) return { terms: [], core: [], wish: false, corrected: null, score: () => 0 };
  const vocab = searchVocabulary(hobbies);
  // "star gazing" and "bird watching" are also tried as one word.
  const oneWord = typed.length === 2 && (vocab.has(typed.join("")) || Object.hasOwn(SEARCH_SYNONYMS, typed.join("")))
    ? typed.join("")
    : "";
  const terms = oneWord ? typed : typed.map((t) => fixTypo(t, vocab));
  const corrected = terms.some((t, i) => t !== typed[i]) ? terms.join(" ") : null;
  const q = terms.join(" ");
  const slots = searchSlots(terms);
  // "sing" should not match "single" when real singing hobbies exist.
  for (const slot of slots) {
    if (slot.term.length <= 4) {
      slot.strict = hobbies.some((h) => {
        const f = extractHobbySearchFields(h);
        return hasForm(f.nameWords, slot.forms) || hasForm(f.tagWords, slot.forms);
      });
    }
  }
  const core = terms.filter((t) => !SEARCH_FILLER.has(t));
  const coreSlots = core.length && core.length < terms.length ? slots.filter((s) => !SEARCH_FILLER.has(s.term)) : null;
  const wishKey = Object.hasOwn(SEARCH_WISHES, q) ? q : core.join(" ");
  const wish = Object.hasOwn(SEARCH_WISHES, wishKey) ? SEARCH_WISHES[wishKey] : null;
  const joined = oneWord ? searchSlots([oneWord]) : null;
  const sentence = wish ? null : readSentence(q);
  if (sentence) return orClosest(hobbies, { terms, ...sentenceSearch(hobbies, q, slots, sentence), corrected });
  const score = (h) => {
    let best = searchScoreSlots(h, q, slots);
    if (joined) best = Math.max(best, searchScoreSlots(h, oneWord, joined) - 0.25);
    if (coreSlots) best = Math.max(best, searchScoreSlots(h, core.join(" "), coreSlots) - 0.25);
    if (wish?.(h)) best = Math.max(best, 5.25);
    return best;
  };
  return orClosest(hobbies, { terms, core: core.length ? core : terms, wish: Boolean(wish), corrected, score });
}

// When nothing has every word ("drawing dogs"), rank by how many of them each one
// names in its title, tags or tagline, and say so with `partial`.
function orClosest(items, result) {
  if (result.wish || result.core.length < 2 || items.some((h) => h.name && result.score(h) > 0)) return result;
  const parts = result.core.map((word) => ({ word, slots: searchSlots([word]) }));
  const score = (h) => parts.reduce((sum, p) => {
    const tier = searchScoreSlots(h, p.word, p.slots);
    return sum + (tier >= 1.5 ? tier : 0);
  }, 0) / parts.length;
  return items.some((h) => h.name && score(h) > 0) ? { ...result, score, partial: true } : result;
}

// A sentence: the hobby must fit every wish and match whatever words are left.
// A name that starts with the whole sentence ("dance fitness", "solo card games") still wins.
function sentenceSearch(hobbies, q, slots, { wishes, never, rest }) {
  const restSlots = searchSlots(rest);
  const restText = rest.join(" ");
  const fits = (h) => wishes.every((test) => test(h));
  const allowed = (h) => never.every((test) => test(h));
  const words = (h) => (rest.length ? searchScoreSlots(h, restText, restSlots) : 5.25);
  // If nothing is named or tagged with the leftover words and also fits ("cheap guitar"),
  // the words matter more than the wish.
  const useWishes = !rest.length || hobbies.some((h) => h.cost !== undefined && fits(h) && words(h) >= 3);
  const score = (h) => {
    const named = rest.length
      ? searchScoreSlots(h, q, slots)
      : extractHobbySearchFields(h).nameRaw.startsWith(q) ? 6 : 0;
    // Skills and topics with no hobby fields are matched on the leftover words alone.
    const wished = h.cost === undefined ? (rest.length ? words(h) : 0)
      : allowed(h) && (!useWishes || fits(h)) ? words(h) : 0;
    return Math.max(named >= 4.5 ? named : 0, wished);
  };
  return { core: rest.length ? rest : wordsOf(q), wish: !rest.length, score };
}

const wordsOf = (q) => q.split(" ").filter(Boolean);

/**
 * For an empty result: which single filter (or the search) to drop to see
 * something, most results first.
 */
export function suggestFilterDrops(allHobbies, state, filters, defaults, interestsData = null) {
  return Object.keys(defaults)
    .filter((key) => key !== "sort" && filters[key] !== defaults[key])
    .map((key) => {
      const next = { ...filters, [key]: defaults[key] };
      if (key === "domain") next.subdomain = defaults.subdomain;
      return { key, count: filterAndSortHobbies(allHobbies, state, next, interestsData).length };
    })
    .filter((option) => option.count > 0)
    // Keep what the person typed where possible: clearing the search comes last.
    .sort((a, b) => (a.key === "query") - (b.key === "query") || b.count - a.count)
    .slice(0, 3);
}

// Deterministic tie-breaker for equal-rank hobbies (especially fresh Explore):
// favours curated popularity, graph hubs (related in-degree), daily-life practicality,
// non-wiki/reddit guide count, and broadly shared themes (average tag frequency).
function computeFreshTieScores(allHobbies) {
  const inDegree = new Map();
  const tagDf = new Map();
  for (const h of allHobbies) {
    for (const relId of h.related || []) {
      inDegree.set(relId, (inDegree.get(relId) || 0) + 1);
    }
    for (const tag of new Set(h.tags || [])) {
      tagDf.set(tag, (tagDf.get(tag) || 0) + 1);
    }
  }
  const scores = new Map();
  for (const h of allHobbies) {
    const deg = inDegree.get(h.id) || 0;
    const tags = h.tags || [];
    const avgDf = tags.length ? tags.reduce((sum, t) => sum + (tagDf.get(t) || 0), 0) / tags.length : 0;
    const qualityRes = (h.resources || []).filter((r) => !NOT_A_GUIDE_RE.test(String(r?.url || ""))).length;
    const dailyBonus = h.dailyLife ? 2 : 0;
    const popBonus = Number.isInteger(h.popularity) ? h.popularity : 0;
    scores.set(h.id, popBonus + deg + dailyBonus + 0.5 * qualityRes + 0.05 * avgDf);
  }
  return scores;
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
  const search = prepareSearch(allHobbies, filters.query);
  const terms = search.terms;
  const affinity = computeAffinityMap(allHobbies, state, interestsData);
  const similarTarget = filters.similarTo ? allHobbies.find((h) => h.id === filters.similarTo) : null;
  const similarity = similarTarget ? computeSimilarityMap(similarTarget, allHobbies) : null;
  const dismissedSet = new Set(state.dismissed || []);
  const shortlistedSet = new Set(state.shortlisted || []);
  const activeSet = new Set(state.active || []);
  const triedSet = new Set(state.tried || []);
  const ownedSet = new Set(state.owned || []);
  const filtered = [];
  const budget = filters.budget ? Number(filters.budget) : null;

  for (const h of allHobbies) {
    const isDismissed = dismissedSet.has(h.id);
    const isShortlisted = shortlistedSet.has(h.id);
    const isActive = activeSet.has(h.id);
    const isTried = triedSet.has(h.id);

    if (filters.status === "dismissed" && !isDismissed) continue;
    if (filters.status === "remaining" && isDismissed) continue;
    if (filters.status === "all-active" && isDismissed) continue;
    if (filters.status === "active" && (!isActive || isDismissed)) continue;
    if (filters.status === "shortlisted" && (!isShortlisted || isDismissed)) continue;
    if (filters.status === "tried" && (!isTried || isDismissed)) continue;
    if (filters.status === "untried" && (isTried || isDismissed)) continue;

    if (filters.domain !== "all" && h.domain !== filters.domain) continue;
    if (filters.subdomain && filters.subdomain !== "all" && h.subdomain !== filters.subdomain) continue;
    if (!matchesSettingFilter(h, filters.setting)) continue;
    if (filters.cost === "free" && h.cost !== "free") continue;
    if (filters.cost === "low-or-free" && !["free", "low"].includes(h.cost)) continue;
    if (filters.cost === "moderate-or-less" && h.cost === "high") continue;
    if (["low", "moderate", "high"].includes(filters.cost) && h.cost !== filters.cost) continue;

    // A hobby with no numeric cost cannot be shown to fit a budget, so it is left out.
    if (budget !== null && !(h.costBreakdown?.startupEurMin <= budget)) continue;
    if (filters.noMonthly && h.costBreakdown?.monthlyEurMin > 0) continue;

    if (filters.dailyLife && !h.dailyLife) continue;
    if (filters.yields && filters.yields !== "all" && !(h.yields || []).includes(filters.yields)) continue;
    if (filters.onTheGo && !h.onTheGo) continue;
    if (filters.owned && !canStartWithOwned(h, ownedSet)) continue;
    if (filters.location && filters.location !== "all" && !matchesLocationFilter(h, filters.location)) continue;
    if (filters.weather && filters.weather !== "all" && h.weather !== filters.weather) continue;
    if (filters.access === "no-car" && h.needsCar === true) continue;
    if (filters.access === "car" && h.needsCar !== true) continue;

    if (filters.social === "solo" && h.social === "group") continue;
    if (filters.social === "group" && h.social === "solo") continue;

    if (filters.commitment !== "all" && h.commitment !== filters.commitment) continue;
    if (filters.energy !== "all" && h.energy !== filters.energy) continue;
    if (filters.mentalLoad !== "all" && h.mentalLoad !== filters.mentalLoad) continue;
    if (filters.setup && filters.setup !== "all" && h.setup !== filters.setup) continue;
    if (filters.session && filters.session !== "all" && h.session !== filters.session) continue;
    if (filters.learningCurve && filters.learningCurve !== "all" && h.learningCurve !== filters.learningCurve) continue;
    if (filters.skillCeiling && filters.skillCeiling !== "all" && h.skillCeiling !== filters.skillCeiling) continue;
    if (filters.tag && !(h.tags || []).includes(filters.tag)) continue;

    if (similarTarget) {
      if (h.id !== similarTarget.id && !similarity.has(h.id)) continue;
    }

    let searchScore = 0;
    if (terms.length > 0) {
      searchScore = search.score(h);
      if (searchScore <= 0) continue;
    }

    const simEntry = similarity ? (h.id === similarTarget.id ? { sim: 999, reason: "Source hobby" } : similarity.get(h.id)) : null;

    filtered.push({
      hobby: h,
      quizMatch: state.quiz ? scoreHobbyForQuiz(h, state.quiz, state.quizRejections) : null,
      affinity: simEntry || affinity.get(h.id) || null,
      simScore: simEntry ? simEntry.sim : 0,
      searchScore,
    });
  }

  // Answers like "Surprise me" score nothing, and 0% on every card would only mislead.
  if (filtered.every((x) => !x.quizMatch?.score)) for (const x of filtered) x.quizMatch = null;

  const sort = filters.sort === "match" && !state.quiz ? "recommended" : filters.sort;
  const isFreshExplore = sort === "recommended" && !similarTarget && terms.length === 0 && !state.quiz && affinity.size === 0;
  const freshTieScores = sort === "recommended" ? computeFreshTieScores(allHobbies) : null;
  const rank = (x) => {
    if (isFreshExplore) {
      const pop = Number.isInteger(x.hobby.popularity) ? x.hobby.popularity : 0;
      return pop > 0 ? pop * 10 : -(SETUP_ORDER[x.hobby.setup] ?? 9) * 1.5;
    }
    return (x.quizMatch?.score || 0) * 1.2 + (x.affinity?.sim || 0) * 4 - (SETUP_ORDER[x.hobby.setup] ?? 9) * 1.5;
  };
  filtered.sort((a, b) => {
    const ha = a.hobby, hb = b.hobby;
    const sa = SETUP_ORDER[ha.setup] ?? 9, sb = SETUP_ORDER[hb.setup] ?? 9;
    const ta = SESSION_ORDER[ha.session] ?? 9, tb = SESSION_ORDER[hb.session] ?? 9;
    const la = LEARNING_CURVE_ORDER[ha.learningCurve] ?? 9, lb = LEARNING_CURVE_ORDER[hb.learningCurve] ?? 9;
    if (similarTarget) {
      if (Math.abs(b.simScore - a.simScore) > 0.01) return b.simScore - a.simScore;
      return sa - sb || la - lb;
    }
    if (sort === "match" && state.quiz) return (b.quizMatch?.score || 0) - (a.quizMatch?.score || 0) || sa - sb || ta - tb;
    if (sort === "recommended") {
      if (terms.length > 0) {
        // Among equally good matches, a newcomer wants the well-known, easy one.
        const byRelevance = b.searchScore - a.searchScore || (hb.popularity || 0) - (ha.popularity || 0) || la - lb;
        if (byRelevance) return byRelevance;
      }
      const byRank = rank(b) - rank(a);
      if (Math.abs(byRank) > 0.01) return byRank;
      const byTie = (freshTieScores.get(hb.id) || 0) - (freshTieScores.get(ha.id) || 0);
      if (Math.abs(byTie) > 0.001) return byTie;
      return ha.name.localeCompare(hb.name);
    }
    if (sort === "setup") return sa - sb || ta - tb || ha.name.localeCompare(hb.name);
    if (sort === "session") return ta - tb || sa - sb || ha.name.localeCompare(hb.name);
    if (sort === "learning") return la - lb || sa - sb || ha.name.localeCompare(hb.name);
    if (sort === "cost") return (COST_ORDER[ha.cost] ?? 9) - (COST_ORDER[hb.cost] ?? 9) || sa - sb || la - lb;
    if (sort === "alpha") return ha.name.localeCompare(hb.name);
    return 0;
  });

  if (sort === "recommended" && !similarTarget && terms.length === 0) {
    return spreadByDomain(filtered, rank, (x) => x.hobby.domain);
  }
  return filtered;
}

/**
 * One shopping list for several hobbies. An item id shared between hobbies is the
 * same purchase, so it counts once, at the highest price any of them gives it.
 */
export function buildShoppingList(hobbies, shopping) {
  const rows = new Map();
  const nothing = [];
  for (const h of hobbies) {
    const entries = shopping?.hobbies?.[h.id];
    if (!entries) continue;
    if (!entries.length) nothing.push(h);
    for (const { item, eur } of entries) {
      const row = rows.get(item) || { id: item, label: shopping.items?.[item] || item, eur: 0, hobbies: [] };
      row.eur = Math.max(row.eur, Number(eur) || 0);
      row.hobbies.push(h);
      rows.set(item, row);
    }
  }
  const items = [...rows.values()].sort((a, b) => b.hobbies.length - a.hobbies.length || a.label.localeCompare(b.label));
  return { items, nothing, total: items.reduce((sum, r) => sum + r.eur, 0) };
}
