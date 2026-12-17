import { DOMAIN_META, escapeHtml } from "../utils.js";
import { scoreHobbyForQuiz } from "../engine.js";

const DEFAULT_QUIZ = {
  maxCost: "free",
  settings: ["on-screen", "indoors", "outdoors"],
  maxSetup: 3,
  commitment: "zero",
  vibe: "sharp-logic",
  social: "solo",
  domains: [],
};

export function getQuizDraft(state) {
  return state.quiz ? structuredClone(state.quiz) : structuredClone(DEFAULT_QUIZ);
}

export function renderQuizView(container, draft, allHobbies, state) {
  const preview = allHobbies
    .filter((h) => !state.dismissed.includes(h.id))
    .map((h) => ({ hobby: h, ...scoreHobbyForQuiz(h, draft) }))
    .sort((a, b) => b.score - a.score || a.hobby.setupMinutes - b.hobby.setupMinutes)
    .slice(0, 5);

  const singleOpts = (field, options) => options.map(
    (o) => `<button type="button" class="quiz-opt ${String(draft[field]) === String(o.val) ? "selected" : ""}" data-quiz-single="${field}" data-val="${escapeHtml(o.val)}"><strong>${escapeHtml(o.label)}</strong><span>${escapeHtml(o.sub)}</span></button>`
  ).join("");

  const multiOpts = (field, options) => options.map((o) => {
    const active = (draft[field] || []).includes(o.val);
    return `<button type="button" class="quiz-opt ${active ? "selected" : ""}" data-quiz-multi="${field}" data-val="${escapeHtml(o.val)}"><strong>${escapeHtml(o.label)}</strong><span>${escapeHtml(o.sub)}</span></button>`;
  }).join("");

  container.innerHTML = `
    <div class="quiz-wrap">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <div>
          <h2 style="margin:0;font-size:1.25rem">Transparent Hobby Matcher</h2>
          <p style="margin:3px 0 0;color:var(--muted);font-size:0.86rem">Scores all ${allHobbies.length} hobbies client-side across 7 weighted factors—zero fake AI spinners.</p>
        </div>
        <div class="pill-group">
          ${state.quiz ? `<button class="btn btn-sm btn-danger" data-quiz-clear="1">Clear Saved Profile</button>` : ""}
          <button class="btn btn-solid" data-quiz-apply="1">Apply & Rank Catalog →</button>
        </div>
      </div>

      <div class="quiz-card"><h3 class="quiz-q">1. Maximum starting budget</h3><div class="quiz-options">${singleOpts("maxCost", [{ val: "free", label: "Strictly Free (€0)", sub: "Use what I already own" }, { val: "low", label: "Low (<€30)", sub: "Small starter gear okay" }, { val: "moderate", label: "Moderate (<€150)", sub: "Mid-range gear okay" }, { val: "high", label: "No Limit", sub: "Show everything" }])}</div></div>
      <div class="quiz-card"><h3 class="quiz-q">2. Where do you want to do it? (Pick any)</h3><div class="quiz-options">${multiOpts("settings", [{ val: "on-screen", label: "On-Screen", sub: "Browser, PC, or phone" }, { val: "indoors", label: "Indoors Offline", sub: "At home away from screens" }, { val: "outdoors", label: "Outdoors", sub: "Walks, nature, parks" }, { val: "hybrid", label: "Hybrid", sub: "Mix of screen & real world" }])}</div></div>
      <div class="quiz-card"><h3 class="quiz-q">3. Setup barrier tolerance</h3><div class="quiz-options">${singleOpts("maxSetup", [{ val: "1", label: "Instant (≤1 min)", sub: "Zero prep or I'll quit" }, { val: "3", label: "Very Fast (≤3 mins)", sub: "Minimal setup" }, { val: "10", label: "Moderate (≤10 mins)", sub: "Okay getting tools out" }, { val: "999", label: "Any Setup", sub: "Don't mind prep time" }])}</div></div>
      <div class="quiz-card"><h3 class="quiz-q">4. Commitment style</h3><div class="quiz-options">${singleOpts("commitment", [{ val: "zero", label: "Zero Commitment", sub: "Pick up & drop anytime" }, { val: "light", label: "Light Routine", sub: "Occasional progression" }, { val: "ongoing", label: "Long-Term Project", sub: "Sustained build/practice" }, { val: "any", label: "No Preference", sub: "Open to any pace" }])}</div></div>
      <div class="quiz-card"><h3 class="quiz-q">5. Core engagement feel</h3><div class="quiz-options">${singleOpts("vibe", [{ val: "sharp-logic", label: "Sharp Logic & Problem-Solving", sub: "Puzzles, strategy, systems" }, { val: "chill-unwind", label: "Calm & Low-Effort", sub: "Decompress without mental strain" }, { val: "tactile-hands", label: "Hands-On & Tactile", sub: "Dexterity, making, fixing, cooking" }, { val: "active-body", label: "Active & Physical", sub: "Movement, cardio, balance" }, { val: "any", label: "Mix of Everything", sub: "No single vibe" }])}</div></div>
      <div class="quiz-card"><h3 class="quiz-q">6. Social mode</h3><div class="quiz-options">${singleOpts("social", [{ val: "solo", label: "Solo", sub: "Do it entirely on my own" }, { val: "group", label: "Social / Group", sub: "With friends or clubs" }, { val: "any", label: "Either", sub: "No preference" }])}</div></div>
      <div class="quiz-card"><h3 class="quiz-q">7. Boost favorite domains (optional—leave blank for balanced)</h3><div class="quiz-options">${multiOpts("domains", Object.entries(DOMAIN_META).map(([dom, meta]) => ({ val: dom, label: meta.short, sub: dom })))}</div></div>

      <div class="quiz-card" style="border-color:var(--accent-border)">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap"><h3 class="quiz-q">Live Top 5 Preview</h3><button class="btn btn-solid" data-quiz-apply="1">Save Profile & View All Matches →</button></div>
        <div style="display:flex;flex-direction:column;gap:7px">
          ${preview.map((p) => `<div class="session-row" style="cursor:pointer" data-open-hobby="${escapeHtml(p.hobby.id)}"><div><strong>${escapeHtml(p.hobby.name)}</strong><span style="color:var(--muted);margin-left:6px">${escapeHtml(p.hobby.tagline)}</span></div><div class="pill-group" style="flex-shrink:0"><span class="badge">${escapeHtml(p.reasons.join(" · "))}</span><span class="badge badge-match">${p.score}%</span></div></div>`).join("")}
        </div>
      </div>
    </div>`;
}
