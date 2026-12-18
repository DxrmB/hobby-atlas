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
      <header class="view-bar">
        <div class="view-bar-title">
          <h1>Match Quiz</h1>
          <span class="view-bar-meta tabular">Scores ${allHobbies.length} hobbies across 7 criteria</span>
        </div>
        <div class="view-bar-actions">
          ${state.quiz ? `<button class="btn btn-sm btn-ghost" data-quiz-clear="1">Clear profile</button>` : ""}
          <button class="btn btn-sm btn-solid" data-quiz-apply="1">Apply &amp; Rank →</button>
        </div>
      </header>

      <div class="quiz-shell">
        <div class="quiz-questions">
          <div class="quiz-step"><h3 class="quiz-q"><span class="quiz-num">1</span> Maximum starting budget</h3><div class="quiz-options">${singleOpts("maxCost", [{ val: "free", label: "Strictly Free", sub: "Use what you own" }, { val: "low", label: "Low (<€30)", sub: "Small starter items" }, { val: "moderate", label: "Moderate (<€150)", sub: "Mid-range gear" }, { val: "high", label: "No Limit", sub: "All cost tiers" }])}</div></div>
          <div class="quiz-step"><h3 class="quiz-q"><span class="quiz-num">2</span> Preferred setting</h3><div class="quiz-options">${multiOpts("settings", [{ val: "on-screen", label: "On-Screen", sub: "Browser, PC, phone" }, { val: "indoors", label: "Indoors Offline", sub: "Away from screens" }, { val: "outdoors", label: "Outdoors", sub: "Walks, parks, air" }, { val: "hybrid", label: "Hybrid", sub: "Screen + physical" }])}</div></div>
          <div class="quiz-step"><h3 class="quiz-q"><span class="quiz-num">3</span> Setup time tolerance</h3><div class="quiz-options">${singleOpts("maxSetup", [{ val: "1", label: "Instant (≤1m)", sub: "Zero prep" }, { val: "3", label: "Fast (≤3m)", sub: "Brief setup" }, { val: "10", label: "Moderate (≤10m)", sub: "Getting tools out" }, { val: "999", label: "Any Setup", sub: "No prep limit" }])}</div></div>
          <div class="quiz-step"><h3 class="quiz-q"><span class="quiz-num">4</span> Commitment level</h3><div class="quiz-options">${singleOpts("commitment", [{ val: "zero", label: "Zero", sub: "Pick up & stop" }, { val: "light", label: "Light Routine", sub: "Occasional practice" }, { val: "ongoing", label: "Ongoing", sub: "Multi-session build" }, { val: "any", label: "No Preference", sub: "Any cadence" }])}</div></div>
          <div class="quiz-step"><h3 class="quiz-q"><span class="quiz-num">5</span> Activity type</h3><div class="quiz-options">${singleOpts("vibe", [{ val: "sharp-logic", label: "Logic & Puzzles", sub: "Strategy, systems" }, { val: "chill-unwind", label: "Calm & Low-Strain", sub: "Easy wind-down" }, { val: "tactile-hands", label: "Hands-On", sub: "Craft, fixing, food" }, { val: "active-body", label: "Active", sub: "Movement, skill" }, { val: "any", label: "Mixed", sub: "Open to all" }])}</div></div>
          <div class="quiz-step"><h3 class="quiz-q"><span class="quiz-num">6</span> Social format</h3><div class="quiz-options">${singleOpts("social", [{ val: "solo", label: "Solo", sub: "Independent" }, { val: "group", label: "Social / Group", sub: "With others" }, { val: "any", label: "Either", sub: "No preference" }])}</div></div>
          <div class="quiz-step"><h3 class="quiz-q"><span class="quiz-num">7</span> Preferred domains <span class="quiz-opt-note">optional</span></h3><div class="quiz-options quiz-options-dense">${multiOpts("domains", Object.entries(DOMAIN_META).map(([dom, meta]) => ({ val: dom, label: meta.short, sub: "" })))}</div></div>
        </div>

        <aside class="quiz-preview" aria-label="Live top matches">
          <div class="quiz-preview-head">
            <h3>Top Matches</h3>
            <span class="hairline-meta">Live</span>
          </div>
          <div class="hairline-list quiz-match-list">
            ${preview.map((p) => `
              <button type="button" class="quiz-match-row" data-open-hobby="${escapeHtml(p.hobby.id)}">
                <div class="quiz-match-info">
                  <strong>${escapeHtml(p.hobby.name)}</strong>
                  <span>${escapeHtml(p.reasons.slice(0, 2).join(" · "))}</span>
                </div>
                <span class="badge badge-match tabular">${p.score}%</span>
              </button>`).join("")}
          </div>
          <div class="quiz-preview-actions">
            <button class="btn btn-sm btn-solid" style="width:100%" data-quiz-apply="1">Save &amp; Rank Catalog →</button>
            <button class="btn btn-sm" style="width:100%" data-quiz-compare-top="1" data-top-ids="${escapeHtml(preview.slice(0, 3).map((p) => p.hobby.id).join(","))}">Compare Top 3</button>
          </div>
        </aside>
      </div>
    </div>`;
}
