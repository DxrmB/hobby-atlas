import {
  DOMAIN_META, COST_LABELS, SETTING_LABELS, SETUP_SHORT, SETUP_ORDER, SESSION_SHORT,
  LEARNING_CURVE_LABELS, QUIZ_REJECTION_REASONS, DAILY_LIFE_BADGE, SUBDOMAINS, escapeHtml,
} from "../utils.js";
import { sanitizeQuiz } from "../state.js";
import { scoreHobbyForQuiz, spreadByDomain } from "../engine.js";
import { renderIcon, renderHobbyIconTile, renderDomainIcon } from "../icons.js";

export const TEASER_MIN_ANSWERS = 3;

// Areas offered for each first answer. Anything already picked stays listed.
const VIBE_DOMAINS = {
  "sharp-logic": ["Logic, Math & Computing", "Puzzles & Games", "Science", "History, Language & Collecting"],
  "tactile-hands": ["Making, Fixing & Craft", "Food & Drink", "Home, Garden & Pets", "Art, Photo & Writing"],
  "active-body": ["Sport & Fitness", "Dance & Circus", "Outdoors & Nature"],
  "chill-unwind": ["Watching & Reading", "Art, Photo & Writing", "Music & Performance", "Puzzles & Games", "Home, Garden & Pets", "Food & Drink", "Making, Fixing & Craft", "Outdoors & Nature", "History, Language & Collecting", "Science"],
};

function areaOptions(draft) {
  const offered = VIBE_DOMAINS[draft?.vibe];
  const picked = draft?.domains || [];
  return Object.entries(DOMAIN_META)
    .filter(([dom]) => !offered || offered.includes(dom) || picked.includes(dom))
    .map(([dom, meta]) => ({ val: dom, label: meta.short, sub: "", domain: dom }));
}

function kindOptions(draft) {
  return (draft?.domains || []).flatMap((dom) => (SUBDOMAINS[dom] || []).map((kind) => ({ val: kind, label: kind, sub: "", domain: dom })));
}

function atHome(draft) {
  const places = draft?.settings || [];
  return places.length === 0 || places.includes("indoors") || places.includes("hybrid");
}

const stepOptions = (step, draft) => (typeof step.options === "function" ? step.options(draft) : step.options);
const isShown = (step, draft) => !step.when || step.when(draft);

// The first few are the whole quiz; `extra` ones are optional fine-tuning from the results.
export const QUIZ_STEPS = [
  {
    field: "vibe",
    type: "single",
    shortLabel: "Feel",
    question: "What sounds good right now?",
    subtitle: "Go with your gut.",
    options: [
      { val: "chill-unwind", label: "Something relaxing", sub: "Slow and easy", icon: "wind" },
      { val: "tactile-hands", label: "Making things", sub: "Craft, fixing, food", icon: "hand" },
      { val: "active-body", label: "Moving around", sub: "Sport and fresh air", icon: "activity" },
      { val: "sharp-logic", label: "Using my head", sub: "Puzzles and strategy", icon: "brain" },
      { val: "any", label: "Surprise me", sub: "Open to anything", icon: "sparkles" },
    ],
  },
  {
    field: "domains",
    type: "multi",
    dense: true,
    shortLabel: "Areas",
    question: "Which of these pull you in?",
    subtitle: "Pick a few, or just press Next.",
    options: areaOptions,
  },
  {
    field: "kinds",
    type: "multi",
    dense: true,
    shortLabel: "Kinds",
    when: (draft) => kindOptions(draft).length > 0,
    question: "Narrow it down?",
    subtitle: "Pick any kinds you like, or just press Next.",
    options: kindOptions,
  },
  {
    field: "settings",
    type: "multi",
    shortLabel: "Place",
    question: "Where would you do it?",
    subtitle: "Pick any that work for you, or just press Next.",
    options: [
      { val: "indoors", label: "At home, no screen", sub: "Table, kitchen, shed", icon: "home" },
      { val: "outdoors", label: "Outside", sub: "Garden, park, hills", icon: "trees" },
      { val: "on-screen", label: "On a screen", sub: "Phone or computer", icon: "terminal" },
      { val: "hybrid", label: "A bit of each", sub: "Mix of indoor, outdoor, or screen", icon: "layers" },
    ],
  },
  {
    field: "maxCost",
    type: "single",
    shortLabel: "Money",
    question: "What would you spend to start?",
    subtitle: "One-off cost to get going.",
    options: [
      { val: "free", label: "Nothing", sub: "Use what I have", icon: "wallet" },
      { val: "low", label: "Up to €30", sub: "A few basics", icon: "coins" },
      { val: "moderate", label: "Up to €150", sub: "Some proper kit", icon: "sparkles" },
      { val: "high", label: "Doesn’t matter", sub: "Show me everything", icon: "globe" },
    ],
  },
  {
    field: "social",
    type: "single",
    shortLabel: "People",
    question: "On your own or with people?",
    subtitle: "Lots of hobbies work both ways.",
    options: [
      { val: "solo", label: "On my own", sub: "My own pace", icon: "user" },
      { val: "group", label: "With people", sub: "Clubs, friends, teams", icon: "users" },
      { val: "any", label: "Either", sub: "Don’t mind", icon: "globe" },
    ],
  },
  {
    field: "session",
    type: "single",
    shortLabel: "Time",
    question: "How long do you usually have?",
    subtitle: "For one go at it.",
    options: [
      { val: "flexible", label: "A few minutes", sub: "Under half an hour", icon: "zap" },
      { val: "short", label: "About an hour", sub: "30 to 60 minutes", icon: "timer" },
      { val: "block", label: "An afternoon", sub: "1 to 3 hours", icon: "clock" },
      { val: "any", label: "Depends", sub: "Any length", icon: "compass" },
    ],
  },
  {
    field: "space",
    type: "single",
    shortLabel: "Space",
    when: atHome,
    question: "How much space have you got at home?",
    subtitle: "For doing it and storing the kit.",
    options: [
      { val: "small", label: "A table or a corner", sub: "It has to pack away", icon: "package" },
      { val: "any", label: "Room to spread out", sub: "A spare room, garage or garden", icon: "home" },
    ],
  },
  {
    field: "noise",
    type: "single",
    shortLabel: "Noise",
    when: atHome,
    question: "How much noise can you make?",
    subtitle: "Think of whoever is next door.",
    options: [
      { val: "quiet", label: "Keep it quiet", sub: "Nobody should notice", icon: "moon" },
      { val: "some", label: "Normal noise", sub: "Talking, kitchen sounds", icon: "speaker" },
      { val: "any", label: "Loud is fine", sub: "Drums, power tools", icon: "drill" },
    ],
  },
  {
    field: "mess",
    type: "single",
    shortLabel: "Mess",
    when: (draft) => atHome(draft) && draft?.vibe !== "sharp-logic",
    question: "How messy can it get?",
    subtitle: "Paint, dust, soil, grease.",
    options: [
      { val: "clean", label: "Keep it clean", sub: "Nothing to scrub", icon: "sparkles" },
      { val: "some", label: "A bit is fine", sub: "A quick tidy after", icon: "droplet" },
      { val: "any", label: "Bring on the mess", sub: "I have somewhere for it", icon: "brush" },
    ],
  },
  {
    field: "intensity",
    type: "single",
    shortLabel: "Effort",
    when: (draft) => draft?.vibe === "active-body",
    question: "How hard do you want to work?",
    subtitle: "Physically.",
    options: [
      { val: "low", label: "Gently", sub: "No sweat needed", icon: "wind" },
      { val: "medium", label: "Get warm", sub: "Some effort", icon: "activity" },
      { val: "high", label: "Properly tired", sub: "Out of breath", icon: "flame" },
      { val: "any", label: "Don’t mind", sub: "", icon: "globe" },
    ],
  },
  {
    extra: true,
    field: "maxSetup",
    type: "single",
    shortLabel: "Prep",
    question: "How much getting ready is OK?",
    subtitle: "Before you can start each time.",
    options: [
      { val: "quick", label: "Almost none", sub: "Under 10 minutes", icon: "zap" },
      { val: "prep", label: "A little", sub: "10 to 30 minutes", icon: "timer" },
      { val: "heavy", label: "A lot is fine", sub: "Travel or a full workspace", icon: "clock" },
      { val: "any", label: "Don’t mind", sub: "", icon: "compass" },
    ],
  },
  {
    extra: true,
    field: "venue",
    type: "single",
    shortLabel: "Where",
    question: "Should it be doable at home?",
    subtitle: "Some need a club, gym or studio.",
    options: [
      { val: "home", label: "Yes, at home", sub: "No special place needed", icon: "home" },
      { val: "venue", label: "I’d like to go somewhere", sub: "Gym, studio, club", icon: "map-pin" },
      { val: "any", label: "Don’t mind", sub: "", icon: "globe" },
    ],
  },
  {
    extra: true,
    field: "commitment",
    type: "single",
    shortLabel: "How often",
    question: "How often would you do it?",
    subtitle: "You can always change your mind.",
    options: [
      { val: "zero", label: "Whenever I feel like it", sub: "Drop it any time", icon: "feather" },
      { val: "light", label: "Now and then", sub: "A bit of practice", icon: "clock" },
      { val: "ongoing", label: "Regularly", sub: "Something to get good at", icon: "award" },
      { val: "any", label: "No idea yet", sub: "", icon: "mountain" },
    ],
  },
  {
    extra: true,
    field: "challenge",
    type: "single",
    shortLabel: "Challenge",
    question: "Easy to pick up, or something to master?",
    subtitle: "Both are good answers.",
    options: [
      { val: "easy", label: "Easy to pick up", sub: "Fun on day one", icon: "feather" },
      { val: "deep", label: "Hard to master", sub: "Keeps going for years", icon: "mountain" },
      { val: "any", label: "Don’t mind", sub: "", icon: "globe" },
    ],
  },
];

export const CORE_STEPS = QUIZ_STEPS.filter((s) => !s.extra).length;

// Shown steps in the run that stepIndex belongs to (main questions or fine-tuning).
function quizRun(stepIndex, draft) {
  const fine = stepIndex >= CORE_STEPS;
  return QUIZ_STEPS.map((step, i) => i).filter((i) => (i >= CORE_STEPS) === fine && isShown(QUIZ_STEPS[i], draft));
}

// The next question in this run, or null when the run is over.
export function nextQuizStep(stepIndex, draft) {
  return quizRun(stepIndex, draft).find((i) => i > stepIndex) ?? null;
}

// The previous question, or -1 to go back to the mood question.
export function prevQuizStep(stepIndex, draft) {
  for (let i = stepIndex - 1; i >= 0; i -= 1) if (isShown(QUIZ_STEPS[i], draft)) return i;
  return -1;
}

// Drop answers to questions that no longer apply after an earlier answer changed.
export function pruneQuiz(draft) {
  const out = { ...draft };
  if (out.kinds) {
    const offered = new Set(kindOptions(out).map((o) => o.val));
    out.kinds = out.kinds.filter((k) => offered.has(k));
    if (out.kinds.length === 0) delete out.kinds;
  }
  for (const step of QUIZ_STEPS) if (!isShown(step, out)) delete out[step.field];
  return out;
}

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
      { field: "pace", type: "single", question: "What would help most right now?", subtitle: "Both are worth doing.", options: [
        { val: "easy", label: "A quick win", icon: "zap" },
        { val: "slow", label: "A bigger skill", icon: "mountain" },
        { val: "any", label: "Either", icon: "globe" },
      ] },
      { field: "place", type: "single", question: "Where do you want to practise?", subtitle: "Most of the time.", options: [
        { val: "home", label: "At home", icon: "home" },
        { val: "out", label: "Out and about", icon: "trees" },
        { val: "any", label: "Either", icon: "globe" },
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
        { val: "casual", label: "Easy & everyday", icon: "sparkles" },
        { val: "horror", label: "Horror", icon: "moon" },
        { val: "folklore", label: "Folklore & myth", icon: "feather" },
        { val: "science", label: "Science & space", icon: "globe" },
        { val: "history", label: "History & world", icon: "mountain" },
        { val: "mind", label: "Mind & society", icon: "brain" },
        { val: "design", label: "Design & culture", icon: "layers" },
      ] },
      { field: "tones", type: "multi", question: "What should it feel like?", subtitle: "Pick as many as you like.", options: [
        { val: "light", label: "Light & fun", icon: "zap" },
        { val: "dark eerie psychological", label: "Dark & eerie", icon: "moon" },
        { val: "awe aesthetic", label: "Wonder & beauty", icon: "sparkles" },
        { val: "analytical", label: "Working things out", icon: "brain" },
        { val: "historical mythic dramatic", label: "Big stories", icon: "award" },
        { val: "cozy nostalgic", label: "Cosy & nostalgic", icon: "feather" },
      ] },
      { field: "format", type: "single", question: "How do you like to take things in?", subtitle: "Most topics offer a mix.", options: [
        { val: "read", label: "Reading", icon: "book-open" },
        { val: "listen", label: "Listening", icon: "headphones" },
        { val: "watch", label: "Watching", icon: "video" },
        { val: "any", label: "Any of them", icon: "globe" },
      ] },
      { field: "cadence", type: "single", question: "Settled stories, or still unfolding?", subtitle: "Some topics keep making news.", options: [
        { val: "timeless", label: "Settled", icon: "landmark" },
        { val: "news-driven", label: "Still unfolding", icon: "radio-wave" },
        { val: "any", label: "Either", icon: "globe" },
      ] },
      { field: "depth", type: "single", question: "How deep do you want to go?", subtitle: "You can always change later.", options: [
        { val: "easy", label: "Just enjoy it", icon: "feather" },
        { val: "deep", label: "Really get into it", icon: "layers" },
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
  // Pace and place only reorder: skills that suit them come first.
  const suits = (item) => {
    const of = item.hobby || item;
    const pace = answers.pace === "easy" ? of.learningCurve === "easy"
      : answers.pace === "slow" ? of.learningCurve !== "easy" : false;
    const place = answers.place === "out" ? of.setting === "outdoors" || of.setting === "hybrid"
      : answers.place === "home" ? of.setting !== "outdoors" && of.space !== "big" : false;
    return Number(pace) + Number(place);
  };
  const ordered = [...mixed].sort((a, b) => suits(b) - suits(a));
  const started = ordered.filter((item) => ticks(item) > 0);
  return [...started, ...ordered.filter((item) => !ticks(item))].slice(0, USEFUL_RESULTS);
}

const FORMAT_GROUPS = {
  read: ["article", "book", "essay", "newsletter"],
  listen: ["podcast", "oral-history"],
  watch: ["video-essay", "documentary", "film"],
};

// Six topics: theme counts most, then each matching feel, then depth, format and how current.
export function rankInterests(interests, state, answers = {}) {
  const dismissed = new Set(state?.interests?.dismissed || []);
  const themes = new Set(answers.themes || []);
  const tones = (answers.tones || []).map((group) => group.split(" "));
  const score = (it) => (themes.has(it.theme) ? 10 : 0)
    + 3 * tones.filter((group) => group.some((t) => it.tones?.includes(t))).length
    + (answers.depth === (it.theme === "casual" ? "easy" : "deep") ? 4 : 0)
    + Math.min(3, (FORMAT_GROUPS[answers.format] || []).filter((f) => it.formats?.includes(f)).length)
    + (answers.cadence === it.cadence ? 3 : 0);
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
  const options = stepOptions(step, draft);
  if (step.type === "single") {
    const val = draft?.[step.field];
    if (val === undefined || val === null || val === "") return "Any";
    const match = options.find((o) => String(o.val) === String(val));
    return match ? match.label : "Any";
  }
  const selected = Array.isArray(draft?.[step.field]) ? draft[step.field] : [];
  if (selected.length === 0) return "Any";
  const labels = selected.map((v) => options.find((o) => o.val === v)?.label || v);
  if (labels.length <= 2) return labels.join(", ");
  if (labels.length === options.length) return `All ${step.shortLabel.toLowerCase()}`;
  return `${labels.length} selected`;
}

function renderStepView(step, stepIndex, draft, ranked, topThreeIds, answeredCount) {
  const fine = stepIndex >= CORE_STEPS;
  const run = quizRun(stepIndex, draft);
  const totalSteps = run.length;
  const position = run.indexOf(stepIndex) + 1;
  const pct = Math.round((position / totalSteps) * 100);
  const strongCount = ranked.filter((p) => p.score >= 70).length;
  const topPick = ranked[0] || null;
  const isLast = nextQuizStep(stepIndex, draft) === null;
  const showTeaser = answeredCount >= TEASER_MIN_ANSWERS && ranked.length > 0;

  const dotsHtml = run.map((i, offset) => {
    const s = QUIZ_STEPS[i];
    const cls = i === stepIndex ? "is-active" : (i < stepIndex ? "is-done" : "");
    return `<button type="button" class="quiz-step-dot ${cls}" data-quiz-goto-step="${i}" aria-label="Go to step ${offset + 1}: ${escapeHtml(s.shortLabel)}"${i === stepIndex ? ' aria-current="step"' : ""}></button>`;
  }).join("");

  const optionsHtml = stepOptions(step, draft).map((o) => {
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
          <span class="quiz-step-indicator tabular">${fine ? "Fine-tune" : "Question"} ${position} of ${totalSteps}</span>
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
        ${fine ? `<span class="quiz-optional-pill">Optional</span>` : ""}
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

  const prefChipsHtml = QUIZ_STEPS.map((step, i) => (!isShown(step, draft) || ((step.extra || step.when || step.type === "multi") && formatStepSummary(step, draft) === "Any") ? "" : `
    <button type="button" class="quiz-pref-chip" data-quiz-goto-step="${i}" title="Edit ${escapeHtml(step.shortLabel)}">
      <span class="quiz-pref-key">${escapeHtml(step.shortLabel)}:</span>
      <span class="quiz-pref-val">${escapeHtml(formatStepSummary(step, draft))}</span>
    </button>`)).join("");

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
        <button type="button" class="quiz-pref-chip" data-quiz-goto-step="${CORE_STEPS}"><span class="quiz-pref-val">+ Fine-tune</span></button>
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
  const ranked = rankHobbies(allHobbies, pruneQuiz(draft), state);
  const topThreeIds = ranked.slice(0, 3).map((p) => p.hobby.id).join(",");

  container.innerHTML = phase === "results"
    ? renderResultsView(draft, ranked, topThreeIds, state, ui)
    : renderStepView(QUIZ_STEPS[stepIndex], stepIndex, draft, ranked, topThreeIds, answeredCount);
}
