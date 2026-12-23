import {
  DOMAIN_META, COST_LABELS, SETTING_LABELS, SETUP_SHORT, SETUP_ORDER, SESSION_SHORT,
  LEARNING_CURVE_LABELS, QUIZ_REJECTION_REASONS, DAILY_LIFE_BADGE, escapeHtml,
} from "../utils.js";
import { sanitizeQuiz } from "../state.js";
import { scoreHobbyForQuiz, spreadByDomain } from "../engine.js";
import { renderIcon, renderHobbyIconTile, renderDomainIcon } from "../icons.js";

export const TEASER_MIN_ANSWERS = 3;

export const QUIZ_STEPS = [
  {
    field: "maxCost",
    type: "single",
    shortLabel: "Budget",
    question: "What’s your starting budget?",
    subtitle: "Over-budget hobbies drop far down the list — nothing gets hidden.",
    options: [
      { val: "free", label: "Strictly Free", sub: "Use what you own", icon: "wallet" },
      { val: "low", label: "Low (<€30)", sub: "Small starter items", icon: "coins" },
      { val: "moderate", label: "Moderate (<€150)", sub: "Mid-range gear", icon: "sparkles" },
      { val: "high", label: "No Limit", sub: "All cost tiers", icon: "globe" },
    ],
  },
  {
    field: "social",
    type: "single",
    shortLabel: "Social",
    question: "Solo or with others?",
    subtitle: "A mismatch drops far down the list — hobbies marked Either fit both.",
    options: [
      { val: "solo", label: "Solo", sub: "Independent focus", icon: "user" },
      { val: "group", label: "Social / Group", sub: "Shared with others", icon: "users" },
      { val: "any", label: "Either", sub: "No preference", icon: "globe" },
    ],
  },
  {
    field: "settings",
    type: "multi",
    shortLabel: "Setting",
    question: "Where would you like to do it?",
    subtitle: "Pick as many as you like. Unpicked settings drop far down the list.",
    options: [
      { val: "on-screen", label: "On-Screen", sub: "Browser, PC, or phone", icon: "terminal" },
      { val: "indoors", label: "Indoors Offline", sub: "Away from screens", icon: "home" },
      { val: "outdoors", label: "Outdoors", sub: "Walks, parks, fresh air", icon: "trees" },
      { val: "hybrid", label: "Hybrid", sub: "Mix of indoor, outdoor, or screen", icon: "layers" },
    ],
  },
  {
    field: "venue",
    type: "single",
    shortLabel: "Venue",
    question: "Stay home or go to a venue?",
    subtitle: "Uses whether a hobby needs a gym, studio, club, or dedicated site.",
    options: [
      { val: "home", label: "Stay home", sub: "No special venue needed", icon: "home" },
      { val: "venue", label: "Go to a venue", sub: "Gym, studio, club, or site", icon: "map-pin" },
      { val: "any", label: "Either", sub: "Home or out & about", icon: "globe" },
    ],
  },
  {
    field: "maxSetup",
    type: "single",
    shortLabel: "Setup",
    question: "How much setup are you up for?",
    subtitle: "Before a typical session starts.",
    options: [
      { val: "quick", label: "Quick (<10m)", sub: "Jump right in", icon: "zap" },
      { val: "prep", label: "Some Prep (10–30m)", sub: "Getting tools out", icon: "timer" },
      { val: "heavy", label: "Heavy Setup (30m+)", sub: "Travel or full bench", icon: "clock" },
      { val: "any", label: "Any Setup", sub: "No prep limit", icon: "compass" },
    ],
  },
  {
    field: "session",
    type: "single",
    shortLabel: "Session",
    question: "How long per session?",
    subtitle: "Pick the longest block you usually want to spend at once.",
    options: [
      { val: "flexible", label: "Drop-in (<30m)", sub: "Pick up briefly", icon: "zap" },
      { val: "short", label: "Up to 1 hr", sub: "30–60 min sessions", icon: "timer" },
      { val: "block", label: "1–3 hours", sub: "Focused block", icon: "clock" },
      { val: "any", label: "Any length", sub: "Half-day & full-day too", icon: "compass" },
    ],
  },
  {
    field: "commitment",
    type: "single",
    shortLabel: "Commitment",
    question: "What kind of commitment feels good?",
    subtitle: "Casual drop-in or a deeper ongoing arc.",
    options: [
      { val: "zero", label: "Zero", sub: "Pick up & stop anytime", icon: "feather" },
      { val: "light", label: "Light Routine", sub: "Occasional practice", icon: "clock" },
      { val: "ongoing", label: "Ongoing", sub: "Multi-session build", icon: "award" },
      { val: "any", label: "No Preference", sub: "Any cadence works", icon: "mountain" },
    ],
  },
  {
    field: "vibe",
    type: "single",
    shortLabel: "Activity",
    question: "What kind of energy are you after?",
    subtitle: "Pick the feel that sounds best right now.",
    options: [
      { val: "sharp-logic", label: "Logic & Puzzles", sub: "Strategy and systems", icon: "brain" },
      { val: "chill-unwind", label: "Calm & Low-Strain", sub: "Easy wind-down", icon: "wind" },
      { val: "tactile-hands", label: "Hands-On", sub: "Craft, fixing, food", icon: "hand" },
      { val: "active-body", label: "Active", sub: "Movement and skill", icon: "activity" },
      { val: "any", label: "Mixed", sub: "Open to anything", icon: "sparkles" },
    ],
  },
  {
    field: "domains",
    type: "multi",
    optional: true,
    dense: true,
    shortLabel: "Domains",
    question: "Any domains you’re drawn to?",
    subtitle: "Optional — pick as many as you like, or skip straight to your matches.",
    options: Object.entries(DOMAIN_META).map(([dom, meta]) => ({
      val: dom,
      label: meta.short,
      sub: "",
      domain: dom,
    })),
  },
];

// Asked before the quiz proper; not saved and not scored. Only For fun has more questions.
export const MOODS = [
  { val: "fun", label: "Something fun", sub: "Find a hobby that suits you", icon: "sparkles" },
  { val: "useful", label: "Something useful", sub: "A skill you will need", icon: "wrench" },
  { val: "curious", label: "Something to get into", sub: "A topic to read and watch", icon: "compass" },
];

// The shorter quizzes behind the other two moods. Answers are kept for this visit only.
export const MINI_QUIZZES = {
  useful: {
    title: "Skills for you",
    all: "See all of Useful",
    steps: [
      { field: "areas", type: "multi", question: "What do you want to get better at?", subtitle: "Pick as many as you like, or none for everything.", options: [
        { val: "food", label: "Food & cooking", icon: "flame" },
        { val: "home", label: "Home, repairs & garden", icon: "home" },
        { val: "money", label: "Money & work", icon: "coins" },
        { val: "mind", label: "Study, writing & speaking", icon: "brain" },
        { val: "travel", label: "Getting around & outdoors", icon: "compass" },
        { val: "body", label: "Fitness & safety", icon: "activity" },
        { val: "tech", label: "Tech & photos", icon: "terminal" },
        { val: "self", label: "Style & pets", icon: "sparkles" },
      ] },
      { field: "cost", type: "single", question: "Can you spend money on it?", subtitle: "Before you can start.", options: [
        { val: "free", label: "No, keep it free", icon: "wallet" },
        { val: "any", label: "Yes, if needed", icon: "coins" },
      ] },
    ],
  },
  curious: {
    title: "Topics for you",
    all: "See all of Curious",
    steps: [
      { field: "themes", type: "multi", question: "What pulls you in?", subtitle: "Pick as many as you like.", options: [
        { val: "horror", label: "Horror", icon: "moon" },
        { val: "folklore", label: "Folklore & myth", icon: "feather" },
        { val: "science", label: "Science & space", icon: "globe" },
        { val: "history", label: "History & world", icon: "mountain" },
        { val: "mind", label: "Mind & society", icon: "brain" },
        { val: "design", label: "Design & culture", icon: "layers" },
      ] },
      { field: "tones", type: "multi", question: "What should it feel like?", subtitle: "Pick as many as you like.", options: [
        { val: "dark eerie psychological", label: "Dark & eerie", icon: "moon" },
        { val: "awe aesthetic", label: "Wonder & beauty", icon: "sparkles" },
        { val: "analytical", label: "Working things out", icon: "brain" },
        { val: "historical mythic dramatic", label: "Big stories", icon: "award" },
        { val: "cozy nostalgic", label: "Cosy & nostalgic", icon: "feather" },
      ] },
      { field: "cadence", type: "single", question: "Old or new?", subtitle: "Some topics keep changing with the news.", options: [
        { val: "timeless", label: "Timeless", icon: "clock" },
        { val: "news-driven", label: "Happening now", icon: "zap" },
        { val: "any", label: "Either", icon: "globe" },
      ] },
    ],
  },
};

export const USEFUL_RESULTS = 12;

// Unfinished skills from the picked areas: started ones first, then one area at a
// time in the order data/useful.json lists them (most basic first).
export function rankUseful(items, areas, state, answers = {}) {
  const byId = new Map(items.map((item) => [item.id, item]));
  const names = answers.areas?.length ? answers.areas : Object.keys(areas || {});
  const ticks = (item) => (state?.usefulDone?.[item.id] || []).length;
  const fits = (item) => item
    && (answers.cost !== "free" || (item.hobby ? item.hobby.cost === "free" : !item.paid))
    && (!item.checklist.length || ticks(item) < item.checklist.length);
  const queues = names.map((name) => (areas?.[name] || []).map((id) => byId.get(id)).filter(fits));
  const mixed = [];
  for (let i = 0; queues.some((queue) => i < queue.length); i += 1) {
    for (const queue of queues) if (queue[i]) mixed.push(queue[i]);
  }
  const started = mixed.filter((item) => ticks(item) > 0);
  return [...started, ...mixed.filter((item) => !ticks(item))].slice(0, USEFUL_RESULTS);
}

// Six topics: theme counts most, then each matching feel, then old or new.
export function rankInterests(interests, state, answers = {}) {
  const dismissed = new Set(state?.interests?.dismissed || []);
  const themes = new Set(answers.themes || []);
  const tones = (answers.tones || []).map((group) => group.split(" "));
  const score = (it) => (themes.has(it.theme) ? 10 : 0)
    + 3 * tones.filter((group) => group.some((t) => it.tones?.includes(t))).length
    + (it.cadence === answers.cadence ? 2 : 0);
  const ranked = interests
    .filter((it) => !dismissed.has(it.id))
    .map((it) => ({ it, score: score(it) }))
    .sort((a, b) => b.score - a.score || a.it.name.localeCompare(b.it.name));
  return spreadByDomain(ranked, (r) => r.score, (r) => r.it.theme).slice(0, 6).map((r) => r.it);
}

function optionCard(attrs, icon, label, sub = "", selected = null) {
  return `
    <button type="button" class="quiz-option-card ${selected ? "selected" : ""}" ${attrs}${selected === null ? "" : ` aria-pressed="${selected}"`}>
      <span class="quiz-option-icon" aria-hidden="true">${renderIcon(icon)}</span>
      <span class="quiz-option-copy">
        <strong class="quiz-option-label">${escapeHtml(label)}</strong>
        ${sub ? `<span class="quiz-option-sub">${escapeHtml(sub)}</span>` : ""}
      </span>
    </button>`;
}

function progressNote(item, state) {
  const done = (state?.usefulDone?.[item.id] || []).length;
  return done ? `${done} of ${item.checklist.length} ticked · ` : "";
}

function renderMiniView(ui, state, data) {
  const quiz = MINI_QUIZZES[ui.kind];
  const answers = ui.answers || {};
  const step = quiz.steps[ui.stepIndex];
  if (step) {
    const chosen = (val) => (step.type === "multi" ? (answers[step.field] || []).includes(val) : answers[step.field] === val);
    const last = ui.stepIndex === quiz.steps.length - 1;
    return `
      <div class="quiz-stage">
        <span class="quiz-step-indicator tabular">Step ${ui.stepIndex + 1} of ${quiz.steps.length}</span>
        <section class="quiz-question-card" aria-labelledby="quiz-stage-heading">
          <h2 id="quiz-stage-heading" class="quiz-stage-title">${escapeHtml(step.question)}</h2>
          <p class="quiz-stage-sub">${escapeHtml(step.subtitle)}</p>
          <div class="quiz-option-grid">
            ${step.options.map((o) => optionCard(`data-mini-answer="${step.field}" data-val="${escapeHtml(o.val)}"`, o.icon, o.label, "", chosen(o.val))).join("")}
          </div>
        </section>
        <footer class="quiz-stage-nav">
          <button type="button" class="btn btn-ghost quiz-nav-back" data-mini-go="${ui.stepIndex - 1}">← Back</button>
          <button type="button" class="btn btn-solid quiz-nav-next" data-mini-go="${ui.stepIndex + 1}">${last ? "See My Matches →" : "Next →"}</button>
        </footer>
      </div>`;
  }

  const useful = ui.kind === "useful";
  const loading = !useful && !data.interests;
  const found = loading ? [] : useful
    ? rankUseful(data.usefulItems || [], data.areas, state, answers)
    : rankInterests(data.interests, state, answers);
  const cards = found.map((it) => (useful
    ? optionCard(`data-open-useful="${escapeHtml(it.id)}"`, "wrench", it.name, progressNote(it, state) + it.tagline)
    : optionCard(`data-open-interest="${escapeHtml(it.id)}"`, "compass", it.name, it.tagline))).join("");
  const empty = loading ? "Loading topics…" : "Nothing left to suggest for those answers.";
  return `
    <div class="quiz-stage">
      <section class="quiz-question-card" aria-labelledby="quiz-stage-heading">
        <h2 id="quiz-stage-heading" class="quiz-stage-title">${escapeHtml(quiz.title)}</h2>
        ${cards ? `<div class="quiz-option-grid">${cards}</div>` : `<p class="quiz-stage-sub">${empty}</p>`}
      </section>
      <footer class="quiz-stage-nav">
        <button type="button" class="btn btn-ghost" data-mini-go="0">Change answers</button>
        <button type="button" class="btn btn-ghost" data-mini-go="-1">Start over</button>
        <button type="button" class="btn btn-solid" data-mini-all="${ui.kind}">${quiz.all}</button>
      </footer>
    </div>`;
}

function renderMoodView() {
  const optionsHtml = MOODS.map((m) => `
      <button type="button" class="quiz-option-card" data-quiz-mood="${m.val}">
        <span class="quiz-option-icon" aria-hidden="true">${renderIcon(m.icon)}</span>
        <span class="quiz-option-copy">
          <strong class="quiz-option-label">${escapeHtml(m.label)}</strong>
          <span class="quiz-option-sub">${escapeHtml(m.sub)}</span>
        </span>
      </button>`).join("");
  return `
    <div class="quiz-stage">
      <section class="quiz-question-card" aria-labelledby="quiz-stage-heading">
        <h2 id="quiz-stage-heading" class="quiz-stage-title">What are you in the mood for?</h2>
        <p class="quiz-stage-sub">Each one has its own short quiz.</p>
        <div class="quiz-option-grid">
          ${optionsHtml}
        </div>
      </section>
    </div>`;
}

export function getQuizDraft(state) {
  return sanitizeQuiz(state?.quiz) || {};
}

export function countAnsweredQuizSteps(draft) {
  if (!draft || typeof draft !== "object") return 0;
  let n = 0;
  for (const step of QUIZ_STEPS) {
    const val = draft[step.field];
    if (step.type === "multi") {
      if (Array.isArray(val) && val.length > 0) n += 1;
    } else if (val !== undefined && val !== null && val !== "") {
      n += 1;
    }
  }
  return n;
}

function rankHobbies(allHobbies, draft, state) {
  const dismissed = new Set(Array.isArray(state?.dismissed) ? state.dismissed : []);
  const rejections = state?.quizRejections || null;
  const ranked = (allHobbies || [])
    .filter((h) => !dismissed.has(h.id))
    .map((h) => ({ hobby: h, ...scoreHobbyForQuiz(h, draft, rejections) }))
    .sort((a, b) =>
      b.score - a.score
      || (b.hobby.popularity || 0) - (a.hobby.popularity || 0)
      || (SETUP_ORDER[a.hobby.setup] ?? 9) - (SETUP_ORDER[b.hobby.setup] ?? 9)
      || a.hobby.name.localeCompare(b.hobby.name)
    );
  return spreadByDomain(ranked, (p) => p.score, (p) => p.hobby.domain);
}

function formatStepSummary(step, draft) {
  if (step.type === "single") {
    const val = draft?.[step.field];
    if (val === undefined || val === null || val === "") return "Any";
    const match = step.options.find((o) => String(o.val) === String(val));
    return match ? match.label : "Any";
  }
  const selected = Array.isArray(draft?.[step.field]) ? draft[step.field] : [];
  if (selected.length === 0) return step.optional ? "Any domain" : "Any";
  const labels = selected.map((v) => step.options.find((o) => o.val === v)?.label || v);
  if (labels.length <= 2) return labels.join(", ");
  if (labels.length === step.options.length) return `All ${step.shortLabel.toLowerCase()}`;
  return `${labels.length} selected`;
}

function renderStepView(step, stepIndex, draft, ranked, topThreeIds, answeredCount) {
  const totalSteps = QUIZ_STEPS.length;
  const pct = Math.round(((stepIndex + 1) / totalSteps) * 100);
  const strongCount = ranked.filter((p) => p.score >= 70).length;
  const topPick = ranked[0] || null;
  const isLast = stepIndex === totalSteps - 1;
  const showTeaser = answeredCount >= TEASER_MIN_ANSWERS && ranked.length > 0;

  const dotsHtml = QUIZ_STEPS.map((s, i) => {
    const cls = i === stepIndex ? "is-active" : (i < stepIndex ? "is-done" : "");
    return `<button type="button" class="quiz-step-dot ${cls}" data-quiz-goto-step="${i}" aria-label="Go to step ${i + 1}: ${escapeHtml(s.shortLabel)}"${i === stepIndex ? ' aria-current="step"' : ""}></button>`;
  }).join("");

  const optionsHtml = step.options.map((o) => {
    const rawVal = draft?.[step.field];
    const isSelected = step.type === "multi"
      ? (Array.isArray(rawVal) && rawVal.includes(o.val))
      : (rawVal !== undefined && rawVal !== null && String(rawVal) === String(o.val));
    const dataAttr = step.type === "multi"
      ? `data-quiz-multi="${escapeHtml(step.field)}"`
      : `data-quiz-single="${escapeHtml(step.field)}"`;
    const iconHtml = o.domain ? renderDomainIcon(o.domain) : renderIcon(o.icon);

    return `
      <button type="button" class="quiz-option-card ${isSelected ? "selected" : ""}" ${dataAttr} data-val="${escapeHtml(o.val)}" aria-pressed="${isSelected}">
        <span class="quiz-option-icon" aria-hidden="true">${iconHtml}</span>
        <span class="quiz-option-copy">
          <strong class="quiz-option-label">${escapeHtml(o.label)}</strong>
          ${o.sub ? `<span class="quiz-option-sub">${escapeHtml(o.sub)}</span>` : ""}
        </span>
      </button>`;
  }).join("");

  const teaserHtml = showTeaser
    ? `
      <div class="quiz-teaser-bar">
        <p class="quiz-teaser-copy">${topPick
          ? `${strongCount > 0 ? `${strongCount} strong ${strongCount === 1 ? "match" : "matches"} so far` : `${ranked.length} hobbies ranked`} — Top pick: <strong>${escapeHtml(topPick.hobby.name)}</strong> <span class="tabular">(${topPick.score}%)</span>`
          : "No remaining hobbies to match."}</p>
        <button type="button" class="btn btn-ghost btn-sm quiz-teaser-compare" data-quiz-compare-top="1" data-top-ids="${escapeHtml(topThreeIds)}"${ranked.length < 2 ? " disabled" : ""}>Compare Top 3</button>
      </div>`
    : "";

  const nextBtnHtml = isLast
    ? `<button type="button" class="btn btn-solid quiz-nav-next" data-quiz-show-results="1">See My Matches →</button>`
    : `<button type="button" class="btn btn-solid quiz-nav-next" data-quiz-next="1">Next →</button>`;

  return `
    <div class="quiz-stage">
      <div class="quiz-stage-top">
        <div class="quiz-stage-top-row">
          <span class="quiz-step-indicator tabular">Step ${stepIndex + 1} of ${totalSteps}</span>
          <div class="quiz-step-dots" role="navigation" aria-label="Quiz steps">
            ${dotsHtml}
          </div>
          <button type="button" class="btn btn-ghost btn-sm quiz-skip-btn" data-quiz-show-results="1">Skip to matches</button>
        </div>
        <div class="quiz-progress-track" aria-hidden="true">
          <div class="quiz-progress-fill" style="width:${pct}%"></div>
        </div>
      </div>

      <section class="quiz-question-card" aria-labelledby="quiz-stage-heading">
        ${step.optional ? `<span class="quiz-optional-pill">Optional</span>` : ""}
        <h2 id="quiz-stage-heading" class="quiz-stage-title">${escapeHtml(step.question)}</h2>
        <p class="quiz-stage-sub">${escapeHtml(step.subtitle)}</p>

        <div class="quiz-option-grid ${step.dense ? "quiz-option-grid-dense" : ""}">
          ${optionsHtml}
        </div>
      </section>

      ${teaserHtml}

      <footer class="quiz-stage-nav">
        <button type="button" class="btn btn-ghost quiz-nav-back" data-quiz-prev="1">← Back</button>
        ${nextBtnHtml}
      </footer>
    </div>`;
}

function renderResultsView(draft, ranked, topThreeIds, state, ui = {}) {
  const topSix = ranked.slice(0, 6);
  const shortlisted = new Set(Array.isArray(state?.shortlisted) ? state.shortlisted : []);
  const totalRemaining = ranked.length;
  const rejectingId = ui?.rejectingId || null;
  const rejectionEntries = Object.entries(state?.quizRejections || {}).filter(([, v]) => v && v.reason && v.reason !== "none");
  const reasonCounts = new Map();
  for (const [, v] of rejectionEntries) reasonCounts.set(v.reason, (reasonCounts.get(v.reason) || 0) + 1);

  const feedbackBannerHtml = rejectionEntries.length > 0
    ? `
      <div class="quiz-feedback-strip" role="status">
        <div class="quiz-feedback-copy">
          <strong>Re-ranked from your feedback:</strong>
          ${[...reasonCounts.entries()].map(([r, n]) => `<span class="quiz-feedback-chip">${escapeHtml(QUIZ_REJECTION_REASONS[r] || r)} ×${n}</span>`).join("")}
        </div>
        <button type="button" class="btn btn-sm btn-ghost" data-quiz-reset-feedback="1">Reset feedback</button>
      </div>`
    : "";

  const prefChipsHtml = QUIZ_STEPS.map((step, i) => `
    <button type="button" class="quiz-pref-chip" data-quiz-goto-step="${i}" title="Edit ${escapeHtml(step.shortLabel)}">
      <span class="quiz-pref-key">${escapeHtml(step.shortLabel)}:</span>
      <span class="quiz-pref-val">${escapeHtml(formatStepSummary(step, draft))}</span>
    </button>`).join("");

  const cardsHtml = topSix.length === 0
    ? `
      <div class="quiz-empty">
        <h3>No matches left</h3>
        <p>You’ve dismissed everything available right now. Retake the quiz or restore dismissed hobbies from My Bench.</p>
        <button type="button" class="btn btn-solid" data-quiz-retake="1">Retake Quiz</button>
      </div>`
    : topSix.map(({ hobby: h, score, reasons }, idx) => {
      const isTop = idx === 0;
      const isStarred = shortlisted.has(h.id);
      const isRejecting = rejectingId === h.id;
      const domShort = DOMAIN_META[h.domain]?.short || h.domain;
      const costBadge = h.cost === "free"
        ? `<span class="badge badge-free">Free</span>`
        : `<span class="badge">${escapeHtml(COST_LABELS[h.cost] || h.cost)}</span>`;
      const reasonsHtml = Array.isArray(reasons) && reasons.length > 0
        ? `
          <div class="quiz-result-reasons">
            <span class="quiz-result-label">Why it fits you</span>
            <div class="quiz-reason-list">
              ${reasons.map((r) => `<span class="quiz-reason-chip">${escapeHtml(r)}</span>`).join("")}
            </div>
          </div>`
        : "";
      const firstStep = Array.isArray(h.firstTenMinutes) && h.firstTenMinutes[0]
        ? `
          <div class="quiz-result-start">
            <span class="quiz-result-label">First 10 minutes</span>
            <p>${escapeHtml(h.firstTenMinutes[0])}</p>
          </div>`
        : "";

      const rejectPickerHtml = isRejecting
        ? `
          <div class="quiz-reject-panel" role="group" aria-label="Why is this not for you?">
            <span class="quiz-reject-label">Why skip? (re-ranks remaining matches)</span>
            <div class="quiz-reject-chips">
              <button type="button" class="chip" data-quiz-reject-reason="cost" data-hobby-id="${escapeHtml(h.id)}">Too pricey</button>
              <button type="button" class="chip" data-quiz-reject-reason="setup" data-hobby-id="${escapeHtml(h.id)}">Too much setup</button>
              <button type="button" class="chip" data-quiz-reject-reason="session" data-hobby-id="${escapeHtml(h.id)}">Sessions too long</button>
              <button type="button" class="chip" data-quiz-reject-reason="vibe" data-hobby-id="${escapeHtml(h.id)}">Wrong vibe</button>
              <button type="button" class="chip" data-quiz-reject-reason="setting" data-hobby-id="${escapeHtml(h.id)}">Not my setting</button>
              <button type="button" class="chip" data-quiz-reject-reason="none" data-hobby-id="${escapeHtml(h.id)}">Just hide</button>
              <button type="button" class="btn btn-sm btn-ghost" data-quiz-reject-cancel="1">Cancel</button>
            </div>
          </div>`
        : "";

      return `
        <article class="quiz-result-card ${isTop ? "is-top" : ""}">
          <div class="quiz-result-top">
            <span class="quiz-rank-badge ${isTop ? "is-top" : ""} tabular">${isTop ? "#1 Best fit" : `#${idx + 1}`}</span>
            <span class="badge badge-match tabular">${score}% match</span>
          </div>

          <div class="quiz-result-identity">
            ${renderHobbyIconTile(h, "icon-tile-md")}
            <div class="quiz-result-headings">
              <span class="quiz-result-domain">${escapeHtml(domShort)}</span>
              ${h.dailyLife ? DAILY_LIFE_BADGE : ""}
              <h3 class="quiz-result-name">${escapeHtml(h.name)}</h3>
              <p class="quiz-result-tagline">${escapeHtml(h.tagline)}</p>
            </div>
          </div>

          ${reasonsHtml}

          <div class="quiz-result-facts">
            ${costBadge}
            <span class="badge">${escapeHtml(SETTING_LABELS[h.setting] || h.setting)}</span>
            ${h.setup && h.setup !== "quick" ? `<span class="badge">${escapeHtml(SETUP_SHORT[h.setup] || h.setup)}</span>` : ""}
            ${h.session && h.session !== "flexible" ? `<span class="badge tabular">${escapeHtml(SESSION_SHORT[h.session] || h.session)}</span>` : ""}
            ${h.learningCurve ? `<span class="badge">${escapeHtml(LEARNING_CURVE_LABELS[h.learningCurve] || h.learningCurve)} start</span>` : ""}
          </div>

          ${firstStep}

          ${rejectPickerHtml}

          <div class="quiz-result-actions">
            <button type="button" class="btn btn-sm btn-solid" data-open-hobby="${escapeHtml(h.id)}">Open</button>
            <button type="button" class="btn btn-sm ${isStarred ? "is-starred" : ""}" data-quiz-star="${escapeHtml(h.id)}" aria-pressed="${isStarred}">${isStarred ? "★ Saved" : "★ Shortlist"}</button>
            <button type="button" class="btn btn-sm btn-ghost quiz-dismiss-btn" data-quiz-dismiss="${escapeHtml(h.id)}" aria-expanded="${isRejecting}">✕ Not for me</button>
          </div>
        </article>`;
    }).join("");

  return `
    <div class="quiz-results">
      <header class="quiz-results-head">
        <div class="quiz-results-title-wrap">
          <h1 class="quiz-results-title">Your Top Matches</h1>
          <p class="quiz-results-sub">Ranked from <span class="tabular">${totalRemaining}</span> ${totalRemaining === 1 ? "hobby" : "hobbies"} based on your preferences.</p>
        </div>
        <div class="quiz-results-actions">
          <button type="button" class="btn btn-sm" data-quiz-retake="1">Retake Quiz</button>
          <button type="button" class="btn btn-sm" data-quiz-compare-top="1" data-top-ids="${escapeHtml(topThreeIds)}"${ranked.length < 2 ? " disabled" : ""}>Compare Top 3</button>
          <button type="button" class="btn btn-sm btn-solid" data-quiz-apply="1">Browse All Ranked →</button>
          ${state?.quiz ? `<button type="button" class="btn btn-sm btn-ghost" data-quiz-clear="1">Clear</button>` : ""}
        </div>
      </header>

      <div class="quiz-pref-chips" aria-label="Your quiz preferences">
        ${prefChipsHtml}
      </div>

      ${feedbackBannerHtml}

      <div class="quiz-results-grid">
        ${cardsHtml}
      </div>

      <section class="quiz-results-cta">
        <div class="quiz-results-cta-copy">
          <h3>Want to dig deeper?</h3>
          <p>See every matching hobby in the full catalog, sorted by fit and ready to filter.</p>
        </div>
        <button type="button" class="btn btn-solid" data-quiz-apply="1">Browse all ${totalRemaining} ${totalRemaining === 1 ? "hobby" : "hobbies"} ranked by match →</button>
      </section>
    </div>`;
}

export function renderQuizView(container, draft, allHobbies, state, ui = {}, data = {}) {
  const phase = ["mood", "mini", "step", "results"].includes(ui?.phase)
    ? ui.phase
    : (state?.quiz ? "results" : "mood");
  if (phase === "mood") {
    container.innerHTML = renderMoodView();
    return;
  }
  if (phase === "mini") {
    container.innerHTML = renderMiniView(ui, state, data);
    return;
  }
  const rawStep = Number.isInteger(ui?.stepIndex) ? ui.stepIndex : 0;
  const stepIndex = Math.max(0, Math.min(QUIZ_STEPS.length - 1, rawStep));

  const answeredCount = countAnsweredQuizSteps(draft);
  const ranked = rankHobbies(allHobbies, draft, state);
  const topThreeIds = ranked.slice(0, 3).map((p) => p.hobby.id).join(",");

  container.innerHTML = phase === "results"
    ? renderResultsView(draft, ranked, topThreeIds, state, ui)
    : renderStepView(QUIZ_STEPS[stepIndex], stepIndex, draft, ranked, topThreeIds, answeredCount);
}
