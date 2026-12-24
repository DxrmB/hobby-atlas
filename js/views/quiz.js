import {
  DOMAIN_META, costLabel, SETTING_LABELS, SETUP_SHORT, QUIZ_REJECTION_REASONS, DAILY_LIFE_BADGE, SUBDOMAINS,
  escapeHtml, formatAgeLegalBadge,
} from "../utils.js";
import { sanitizeQuiz } from "../state.js";
import { spreadByDomain } from "../engine.js";
import { rankForQuiz, pickWildcard, pickQuizTopic, pickQuizSkill, quizWhy, quizSharedWhy, quizShuffle } from "../quiz-rank.js";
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
    extra: true,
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
    extra: true,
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
  { val: "curious", label: "Something to be curious about", sub: "Things to watch, hear or read", icon: "compass" },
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
const isFreeSkill = (item) => (item.hobby ? item.hobby.cost === "free" : !item.paid);

export function rankUseful(items, areas, state, answers = {}) {
  const byId = new Map(items.map((item) => [item.id, item]));
  const names = answers.areas?.length ? answers.areas : Object.keys(areas || {});
  const ticks = (item) => (state?.usefulDone?.[item.id] || []).length;
  const fits = (item) => item
    && (answers.cost !== "free" || isFreeSkill(item))
    && (!item.checklist.length || ticks(item) < item.checklist.length);
  const queues = names.map((name) => (areas?.[name] || []).map((id) => byId.get(id)).filter(fits));
  // Some areas have nothing free: show what there is instead of an empty page.
  if (answers.cost === "free" && !queues.some((queue) => queue.length)) return rankUseful(items, areas, state, { ...answers, cost: "" });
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
// Ties are shuffled by the answers, and two closely linked topics are not offered together.
export function rankInterests(interests, state, answers = {}) {
  const dismissed = new Set(state?.interests?.dismissed || []);
  const themes = new Set(answers.themes || []);
  const tones = (answers.tones || []).map((group) => group.split(" "));
  const score = (it) => (themes.has(it.theme) ? 10 : 0)
    + 3 * tones.filter((group) => group.some((t) => it.tones?.includes(t))).length
    + (answers.depth === (it.theme === "casual" ? "easy" : "deep") ? 4 : 0)
    + Math.min(3, (FORMAT_GROUPS[answers.format] || []).filter((f) => it.formats?.includes(f)).length)
    + (answers.cadence === it.cadence ? 3 : 0);
  const pool = spreadByDomain(interests
    .filter((it) => !dismissed.has(it.id))
    .map((it) => ({ it, score: score(it), mix: quizShuffle(it.id, answers) }))
    .sort((a, b) => b.score - a.score || b.mix - a.mix), (r) => r.score, (r) => r.it.theme);
  const out = [];
  const linked = (it) => out.some((o) => o.relatedInterests?.includes(it.id) || it.relatedInterests?.includes(o.id));
  while (out.length < 6 && pool.length) {
    // A linked topic only gives way to one that fits the answers nearly as well.
    const next = pool.findIndex((r) => r.score >= pool[0].score - 1 && !linked(r.it));
    out.push(pool.splice(Math.max(0, next), 1)[0].it);
  }
  return out;
}

const optionLabel = (kind, field, val) => MINI_QUIZZES[kind].steps.find((s) => s.field === field)?.options.find((o) => o.val === val)?.label || "";

// A few words on why a Curious topic came up.
function topicWhy(topic, answers) {
  const feels = (answers.tones || []).filter((group) => group.split(" ").some((t) => topic.tones?.includes(t)));
  return [
    optionLabel("curious", "themes", topic.theme),
    ...feels.slice(0, 1).map((group) => optionLabel("curious", "tones", group)),
    answers.format === "listen" && topic.formats?.some((f) => FORMAT_GROUPS.listen.includes(f)) && "Has podcasts",
    answers.format === "watch" && topic.formats?.some((f) => FORMAT_GROUPS.watch.includes(f)) && "Has things to watch",
    answers.format === "read" && topic.formats?.some((f) => FORMAT_GROUPS.read.includes(f)) && "Good to read",
    answers.cadence === "news-driven" && topic.cadence === "news-driven" && "Still making news",
  ].filter(Boolean).slice(0, 3).join(" · ");
}

// The same for a Useful skill.
function usefulWhy(item, areas, state, answers) {
  const of = item.hobby || item;
  const done = (state?.usefulDone?.[item.id] || []).length;
  const area = Object.keys(areas || {}).find((key) => areas[key].includes(item.id));
  return [
    done && `You have ticked ${done} of ${item.checklist.length}`,
    area && optionLabel("useful", "areas", area),
    answers.pace === "easy" && of.learningCurve === "easy" && "Quick win",
    answers.pace === "slow" && of.learningCurve && of.learningCurve !== "easy" && "A bigger skill",
    answers.place === "out" && (of.setting === "outdoors" || of.setting === "hybrid") && "Out and about",
    answers.place === "home" && of.setting !== "outdoors" && of.space !== "big" && "At home",
    answers.cost === "free" && isFreeSkill(item) && "Free",
  ].filter(Boolean).slice(0, 3).join(" · ");
}

// ---- Links that carry answers, so results can be shared and reopened ----
// Every area and kind ticked, plus fine-tuning, comes to about 2,100.
const SHARE_MAX_CHARS = 4000;

// Only answers a short quiz actually offers get through, whether they came from a link or storage.
export function cleanMiniAnswers(kind, raw) {
  const out = {};
  for (const step of MINI_QUIZZES[kind]?.steps || []) {
    const allowed = step.options.map((o) => o.val);
    const value = raw && Object.hasOwn(raw, step.field) ? raw[step.field] : undefined;
    if (step.type === "multi") {
      const list = Array.isArray(value) ? allowed.filter((v) => value.includes(v)) : [];
      if (list.length) out[step.field] = list;
    } else if (allowed.includes(value)) out[step.field] = value;
  }
  return out;
}

export function encodeQuizShare(kind, answers) {
  const bytes = new TextEncoder().encode(JSON.stringify({ k: kind, a: answers }));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

// A link is untrusted text: anything odd in it gives null or is dropped.
export function decodeQuizShare(code) {
  if (typeof code !== "string" || code.length > SHARE_MAX_CHARS || !/^[A-Za-z0-9_-]+$/.test(code)) return null;
  try {
    const bytes = Uint8Array.from(atob(code.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
    const { k: kind, a: raw } = JSON.parse(new TextDecoder().decode(bytes));
    if (kind === "useful" || kind === "curious") return { kind, answers: cleanMiniAnswers(kind, raw) };
    const quiz = kind === "fun" ? sanitizeQuiz(raw) : null;
    if (!quiz) return null;
    if (quiz.domains) quiz.domains = quiz.domains.filter((d) => Object.hasOwn(DOMAIN_META, d));
    const answers = sanitizeQuiz(pruneQuiz(quiz));
    return answers ? { kind, answers } : null;
  } catch { return null; }
}

const keyBadge = (number) => (number && number <= 9 ? `<span class="quiz-key" aria-hidden="true">${number}</span>` : "");
const KEY_HINT = `<p class="quiz-key-hint">Keyboard: press a number to pick, Enter for next, Backspace to go back.</p>`;

function optionCard(attrs, icon, label, sub = "", selected = null, number = 0, why = "") {
  return `
    <button type="button" class="quiz-option-card ${selected ? "selected" : ""}" ${attrs}${selected === null ? "" : ` aria-pressed="${selected}"`}>
      <span class="quiz-option-icon" aria-hidden="true">${renderIcon(icon)}</span>
      <span class="quiz-option-copy">
        <strong class="quiz-option-label">${escapeHtml(label)}</strong>
        ${sub ? `<span class="quiz-option-sub">${escapeHtml(sub)}</span>` : ""}
        ${why ? `<span class="quiz-option-why">${escapeHtml(why)}</span>` : ""}
      </span>
      ${keyBadge(number)}
    </button>`;
}

// Sharing: the copy button, the box to copy from if the browser refuses, and the note on an opened link.
const copyLinkButton = (kind) => `<button type="button" class="btn btn-sm" data-quiz-copy-link="${kind}">Copy link to results</button>`;
const linkBox = (link) => (link ? `
  <label class="quiz-link-box">Copy this link
    <input type="text" readonly value="${escapeHtml(link)}" />
  </label>` : "");

function sharedNote(ui) {
  if (!ui.shared) return "";
  return `
    <div class="quiz-shared-note">
      <p><strong>Opened from a link.</strong> Your own saved answers have not changed.</p>
      <div class="quiz-shared-actions">
        <button type="button" class="btn btn-sm" data-quiz-adopt="1">${ui.confirmAdopt ? "Yes, replace my saved answers" : "Keep as my answers"}</button>
        <button type="button" class="btn btn-sm btn-ghost" data-quiz-retake="1">Take the quiz myself</button>
      </div>
    </div>`;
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
        <h1 class="sr-only">Match Quiz</h1>
        <span class="quiz-step-indicator tabular">Step ${ui.stepIndex + 1} of ${quiz.steps.length}</span>
        <section class="quiz-question-card" aria-labelledby="quiz-stage-heading">
          <h2 id="quiz-stage-heading" class="quiz-stage-title">${escapeHtml(step.question)}</h2>
          <p class="quiz-stage-sub">${escapeHtml(step.subtitle)}</p>
          <div class="quiz-option-grid">
            ${step.options.map((o, i) => optionCard(`data-mini-answer="${step.field}" data-val="${escapeHtml(o.val)}"`, o.icon, o.label, "", chosen(o.val), i + 1)).join("")}
          </div>
          ${KEY_HINT}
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
    ? optionCard(`data-open-useful="${escapeHtml(it.id)}"`, "wrench", it.name, it.tagline, null, 0, usefulWhy(it, data.areas, state, answers))
    : optionCard(`data-open-interest="${escapeHtml(it.id)}"`, "compass", it.name, it.tagline, null, 0, topicWhy(it, answers)))).join("");
  const empty = loading ? "Loading topics…" : "Nothing left to suggest for those answers.";
  const noneFree = useful && answers.cost === "free" && found.length && !found.some(isFreeSkill);
  return `
    <div class="quiz-stage">
      <h1 class="sr-only">Match Quiz</h1>
      ${sharedNote(ui)}
      <section class="quiz-question-card" aria-labelledby="quiz-stage-heading">
        <h2 id="quiz-stage-heading" class="quiz-stage-title">${escapeHtml(quiz.title)}</h2>
        ${cards ? `<p class="quiz-stage-sub">${noneFree ? "Nothing there is free to learn, so here is what there is." : "Tap one to open it. Start with whichever catches your eye."}</p>
        <div class="quiz-option-grid">${cards}</div>` : `<p class="quiz-stage-sub">${empty}</p>`}
      </section>
      ${linkBox(ui.link)}
      <footer class="quiz-stage-nav quiz-mini-nav">
        <button type="button" class="btn btn-sm btn-ghost" data-mini-go="0">Change answers</button>
        <button type="button" class="btn btn-sm btn-ghost" data-mini-go="-1">Other quizzes</button>
        ${copyLinkButton(ui.kind)}
        <button type="button" class="btn btn-sm btn-solid" data-mini-all="${ui.kind}">${quiz.all}</button>
      </footer>
    </div>`;
}

function renderMoodView(state) {
  const saved = (val) => (val === "fun" ? false : Boolean(state?.miniQuiz?.[val]));
  const optionsHtml = MOODS.map((m, i) => optionCard(`data-quiz-mood="${m.val}"`, m.icon, m.label, saved(m.val) ? "See your last picks" : m.sub, null, i + 1)).join("");
  return `
    <div class="quiz-stage">
      <h1 class="sr-only">Match Quiz</h1>
      <section class="quiz-question-card" aria-labelledby="quiz-stage-heading">
        <h2 id="quiz-stage-heading" class="quiz-stage-title">What are you in the mood for?</h2>
        <p class="quiz-stage-sub">Each one has its own short quiz.</p>
        <div class="quiz-option-grid">
          ${optionsHtml}
        </div>
        ${KEY_HINT}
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

export function rankHobbies(allHobbies, draft, state) {
  return rankForQuiz(allHobbies, draft, { rejections: state?.quizRejections || null, dismissed: state?.dismissed || [] });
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

function renderStepView(step, stepIndex, draft, result, answeredCount) {
  const fine = stepIndex >= CORE_STEPS;
  const run = quizRun(stepIndex, draft);
  const totalSteps = run.length;
  const position = run.indexOf(stepIndex) + 1;
  const pct = Math.round((position / totalSteps) * 100);
  const { ranked, fitCount } = result;
  const topPick = ranked[0] || null;
  const topThreeIds = ranked.slice(0, 3).map((p) => p.hobby.id).join(",");
  const isLast = nextQuizStep(stepIndex, draft) === null;
  const showTeaser = answeredCount >= TEASER_MIN_ANSWERS && ranked.length > 0;

  const dotsHtml = run.map((i, offset) => {
    const s = QUIZ_STEPS[i];
    const cls = i === stepIndex ? "is-active" : (i < stepIndex ? "is-done" : "");
    return `<button type="button" class="quiz-step-dot ${cls}" data-quiz-goto-step="${i}" aria-label="Go to step ${offset + 1}: ${escapeHtml(s.shortLabel)}"${i === stepIndex ? ' aria-current="step"' : ""}></button>`;
  }).join("");

  const optionsHtml = stepOptions(step, draft).map((o, index) => {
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
        ${keyBadge(index + 1)}
      </button>`;
  }).join("");

  const teaserHtml = showTeaser
    ? `
      <div class="quiz-teaser-bar">
        <p class="quiz-teaser-copy">${topPick
          ? `${fitCount ? `<span class="tabular">${fitCount}</span> ${fitCount === 1 ? "hobby fits" : "hobbies fit"} so far. Top pick` : "Nothing fits every answer yet. Closest"}: <strong>${escapeHtml(topPick.hobby.name)}</strong>`
          : "No remaining hobbies to match."}</p>
        <button type="button" class="btn btn-ghost btn-sm quiz-teaser-compare" data-quiz-compare-top="1" data-top-ids="${escapeHtml(topThreeIds)}"${ranked.length < 2 ? " disabled" : ""}>Compare Top 3</button>
      </div>`
    : "";

  const nextBtnHtml = isLast
    ? `<button type="button" class="btn btn-solid quiz-nav-next" data-quiz-show-results="1">See My Matches →</button>`
    : `<button type="button" class="btn btn-solid quiz-nav-next" data-quiz-next="1">Next →</button>`;

  return `
    <div class="quiz-stage">
      <h1 class="sr-only">Match Quiz</h1>
      <div class="quiz-stage-top">
        <div class="quiz-stage-top-row">
          <span class="quiz-step-indicator tabular">${fine ? "Fine-tune" : "Question"} ${position} of ${totalSteps}</span>
          <div class="quiz-step-dots" role="navigation" aria-label="Quiz steps">
            ${dotsHtml}
          </div>
          ${answeredCount ? `<button type="button" class="btn btn-ghost btn-sm quiz-skip-btn" data-quiz-show-results="1">Skip to matches</button>` : ""}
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
        ${KEY_HINT}
      </section>

      ${teaserHtml}

      <footer class="quiz-stage-nav">
        <button type="button" class="btn btn-ghost quiz-nav-back" data-quiz-prev="1">← Back</button>
        ${nextBtnHtml}
      </footer>
    </div>`;
}

// One result: a pick, a near miss, or the wildcard.
function resultCard({ hobby: h, misses = [] }, { badge, isTop = false, note = "", whyLabel = "Why it fits you", draft, shortlisted, rejectingId, shared }) {
  const isStarred = shortlisted.has(h.id);
  const isRejecting = rejectingId === h.id;
  const why = quizWhy(h, draft, shared).map((line) => `<li>${escapeHtml(line)}</li>`).join("");
  const against = misses.map((m) => `<li class="is-miss">${escapeHtml(m.text)}</li>`).join("");
  const costBadge = h.cost === "free"
    ? `<span class="badge badge-free">Free</span>`
    : `<span class="badge">${escapeHtml(costLabel(h))}</span>`;
  const legal = formatAgeLegalBadge(h.ageLegal);
  const firstStep = Array.isArray(h.firstTenMinutes) && h.firstTenMinutes[0]
    ? `
      <div class="quiz-result-start">
        <span class="quiz-result-label">First 10 minutes</span>
        <p>${escapeHtml(h.firstTenMinutes[0])}</p>
      </div>`
    : "";
  const reason = (val, label) => `<button type="button" class="chip" data-quiz-reject-reason="${val}" data-hobby-id="${escapeHtml(h.id)}">${label}</button>`;
  const rejectPickerHtml = isRejecting
    ? `
      <div class="quiz-reject-panel" role="group" aria-label="Why is this not for you?">
        <span class="quiz-reject-label">Why skip? (re-ranks remaining matches)</span>
        <div class="quiz-reject-chips">
          ${reason("cost", "Too pricey")}${reason("setup", "Too much setup")}${reason("session", "Sessions too long")}
          ${reason("vibe", "Wrong vibe")}${reason("setting", "Not my setting")}${reason("none", "Just hide")}
          <button type="button" class="btn btn-sm btn-ghost" data-quiz-reject-cancel="1">Cancel</button>
        </div>
      </div>`
    : "";

  return `
    <article class="quiz-result-card ${isTop ? "is-top" : ""}">
      <div class="quiz-result-top">
        <span class="quiz-rank-badge ${isTop ? "is-top" : ""} tabular">${escapeHtml(badge)}</span>
        ${legal ? `<span class="badge badge-legal" title="${escapeHtml(h.ageLegal.note || "")}">${escapeHtml(legal)}</span>` : ""}
      </div>

      <div class="quiz-result-identity">
        ${renderHobbyIconTile(h, "icon-tile-md")}
        <div class="quiz-result-headings">
          <span class="quiz-result-domain">${escapeHtml(DOMAIN_META[h.domain]?.short || h.domain)}</span>
          ${h.dailyLife ? DAILY_LIFE_BADGE : ""}
          <h3 class="quiz-result-name">${escapeHtml(h.name)}</h3>
          <p class="quiz-result-tagline">${escapeHtml(h.tagline)}</p>
        </div>
      </div>

      ${note ? `<p class="quiz-result-note">${escapeHtml(note)}</p>` : ""}
      ${why || against ? `
      <div class="quiz-result-reasons">
        <span class="quiz-result-label">${misses.length ? "Good and not so good" : whyLabel}</span>
        <ul class="quiz-why">${against}${why}</ul>
      </div>` : ""}

      <div class="quiz-result-facts">
        ${costBadge}
        <span class="badge">${escapeHtml(SETTING_LABELS[h.setting] || h.setting)}</span>
        ${h.setup === "heavy" ? `<span class="badge">${escapeHtml(SETUP_SHORT.heavy)}</span>` : ""}
      </div>

      ${firstStep}

      ${rejectPickerHtml}

      <div class="quiz-result-actions">
        <button type="button" class="btn btn-sm btn-solid" data-open-hobby="${escapeHtml(h.id)}" aria-label="Open ${escapeHtml(h.name)}">Open</button>
        <button type="button" class="btn btn-sm ${isStarred ? "is-starred" : ""}" data-quiz-star="${escapeHtml(h.id)}" aria-label="Save ${escapeHtml(h.name)}" aria-pressed="${isStarred}">${isStarred ? "★ Saved" : "☆ Save"}</button>
        <button type="button" class="btn btn-sm btn-ghost quiz-dismiss-btn" data-quiz-dismiss="${escapeHtml(h.id)}" aria-label="Not for me: ${escapeHtml(h.name)}" aria-expanded="${isRejecting}">✕ Not for me</button>
      </div>
    </article>`;
}

// Below the picks: something from somewhere else, plus one skill and one topic that match.
function renderResultExtras(draft, result, state, data, cardOptions) {
  const picks = [...result.picks, ...result.near].map((e) => e.hobby);
  if (!picks.length) return "";
  const known = new Map(result.ranked.map((e) => [e.hobby.id, e.hobby]));
  const own = [...(state?.active || []), ...(state?.shortlisted || []), ...(state?.tried || [])].map((id) => known.get(id)?.domain);
  const usual = [...picks.map((h) => h.domain), ...(draft?.domains || []), ...own];
  const shown = new Set(picks.map((h) => h.id));
  const wildcard = pickWildcard(result.ranked.filter((e) => !shown.has(e.hobby.id)), draft, usual);
  const skill = pickQuizSkill(data.usefulItems, data.areas, picks, draft, state);
  const interests = state?.interests || {};
  // "curious" is how an older version saved a topic.
  const seen = [...(interests.dismissed || []), ...(interests.following || []), ...(interests.curious || [])];
  const topic = pickQuizTopic(data.interests, picks, draft, seen, known);

  const wildcardHtml = wildcard ? `
    <section class="quiz-extra" aria-labelledby="quiz-wildcard-heading">
      <h2 id="quiz-wildcard-heading" class="quiz-section-title">Something different</h2>
      <div class="quiz-results-grid">
        ${resultCard({ hobby: wildcard }, { ...cardOptions, shared: undefined, badge: "Wildcard", note: "From outside your usual areas, if you fancy a change.", whyLabel: "Still works for you" })}
      </div>
    </section>` : "";
  const also = [
    skill && optionCard(`data-open-useful="${escapeHtml(skill.item.id)}"`, "wrench", skill.item.name, "A useful skill", null, 0, skill.why),
    topic && optionCard(`data-open-interest="${escapeHtml(topic.topic.id)}"`, "compass", topic.topic.name, "Something to read and watch about", null, 0, topic.why),
  ].filter(Boolean).join("");
  const alsoHtml = also ? `
    <section class="quiz-extra" aria-labelledby="quiz-also-heading">
      <h2 id="quiz-also-heading" class="quiz-section-title">Also for you</h2>
      <div class="quiz-option-grid">${also}</div>
    </section>` : "";
  return wildcardHtml + alsoHtml;
}

function renderResultsView(draft, result, state, ui = {}, data = {}) {
  const { picks, near, fitCount, ranked } = result;
  const shared = Boolean(ui.shared);
  const shortlisted = new Set(Array.isArray(state?.shortlisted) ? state.shortlisted : []);
  const totalRemaining = ranked.length;
  const topThreeIds = ranked.slice(0, 3).map((p) => p.hobby.id).join(",");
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

  // Answers from a link are shown, not edited: editing would overwrite the saved quiz.
  const prefChipsHtml = QUIZ_STEPS.map((step, i) => (!isShown(step, draft) || ((step.extra || step.when || step.type === "multi") && formatStepSummary(step, draft) === "Any") ? "" : `
    <${shared ? "span" : `button type="button" data-quiz-goto-step="${i}" title="Edit ${escapeHtml(step.shortLabel)}"`} class="quiz-pref-chip">
      <span class="quiz-pref-key">${escapeHtml(step.shortLabel)}:</span>
      <span class="quiz-pref-val">${escapeHtml(formatStepSummary(step, draft))}</span>
    </${shared ? "span" : "button"}>`)).join("");

  const cardOptions = { draft, shortlisted, rejectingId: ui.rejectingId || null, shared: quizSharedWhy(picks.map((e) => e.hobby), draft) };
  const picksHtml = picks.map((entry, idx) => resultCard(entry, { ...cardOptions, isTop: idx === 0, badge: idx === 0 ? "#1 Best fit" : `#${idx + 1}` })).join("");
  const nearHtml = near.map((entry) => resultCard(entry, { ...cardOptions, badge: "Close" })).join("");
  const summary = !picks.length && !near.length ? "" : fitCount === 0
    ? "Nothing fits every answer, so here are the closest."
    : picks.length < 6
      ? `Only <span class="tabular">${fitCount}</span> ${fitCount === 1 ? "hobby fits" : "hobbies fit"} every answer.`
      : `Picked from <span class="tabular">${fitCount}</span> hobbies that fit your answers. One is plenty to start.`;

  const cardsHtml = !picks.length && !near.length
    ? `
      <div class="quiz-empty">
        <h2>No matches left</h2>
        <p>You’ve hidden everything available right now. Retake the quiz, or bring hobbies back under ⋯, then Hidden.</p>
        <button type="button" class="btn btn-solid" data-quiz-retake="1">Retake Quiz</button>
      </div>`
    : `
      ${picksHtml ? `<h2 class="sr-only">Your matches</h2><div class="quiz-results-grid">${picksHtml}</div>` : ""}
      ${nearHtml ? `
      <section class="quiz-extra" aria-labelledby="quiz-near-heading">
        <h2 id="quiz-near-heading" class="quiz-section-title">Close, but not quite</h2>
        <div class="quiz-results-grid">${nearHtml}</div>
      </section>` : ""}`;

  return `
    <div class="quiz-results">
      <header class="quiz-results-head">
        <div class="quiz-results-title-wrap">
          <h1 class="quiz-results-title">${shared ? "Shared Matches" : "Your Top Matches"}</h1>
          <p class="quiz-results-sub">${summary}</p>
        </div>
        <div class="quiz-results-actions">
          ${shared ? "" : `<button type="button" class="btn btn-sm" data-quiz-retake="1">Start another quiz</button>`}
          ${copyLinkButton("fun")}
          <button type="button" class="btn btn-sm" data-quiz-compare-top="1" data-top-ids="${escapeHtml(topThreeIds)}"${ranked.length < 2 ? " disabled" : ""}>Compare Top 3</button>
          ${state?.quiz && !shared ? `<button type="button" class="btn btn-sm btn-ghost" data-quiz-clear="1">Clear</button>` : ""}
        </div>
      </header>

      ${sharedNote(ui)}
      ${linkBox(ui.link)}

      <div class="quiz-pref-chips" role="group" aria-label="Quiz answers">
        ${prefChipsHtml}
        ${shared ? "" : `<button type="button" class="quiz-pref-chip" data-quiz-goto-step="${QUIZ_STEPS.findIndex((s, i) => i >= CORE_STEPS && isShown(s, draft))}"><span class="quiz-pref-val">+ Fine-tune</span></button>`}
      </div>

      ${feedbackBannerHtml}

      ${cardsHtml}

      ${renderResultExtras(draft, result, state, data, cardOptions)}

      ${shared ? "" : `
      <section class="quiz-results-cta">
        <div class="quiz-results-cta-copy">
          <h2>Want to see more?</h2>
          <p>The full catalog, sorted by fit and ready to filter.</p>
        </div>
        <button type="button" class="btn btn-solid" data-quiz-apply="1">Browse all ${totalRemaining} ${totalRemaining === 1 ? "hobby" : "hobbies"} ranked by match →</button>
      </section>`}
    </div>`;
}

export function renderQuizView(container, draft, allHobbies, state, ui = {}, data = {}) {
  const phase = ["mood", "mini", "step", "results"].includes(ui?.phase)
    ? ui.phase
    : (state?.quiz ? "results" : "mood");
  if (phase === "mood") {
    container.innerHTML = renderMoodView(state);
    return;
  }
  if (phase === "mini") {
    container.innerHTML = renderMiniView(ui, state, data);
    return;
  }
  const rawStep = Number.isInteger(ui?.stepIndex) ? ui.stepIndex : 0;
  const stepIndex = Math.max(0, Math.min(QUIZ_STEPS.length - 1, rawStep));
  const answers = phase === "results" && ui?.shared?.kind === "fun" ? ui.shared.answers : draft;
  const result = rankHobbies(allHobbies, pruneQuiz(answers), state);

  container.innerHTML = phase === "results"
    ? renderResultsView(answers, result, state, ui, data)
    : renderStepView(QUIZ_STEPS[stepIndex], stepIndex, draft, result, countAnsweredQuizSteps(draft));
}
