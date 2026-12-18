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
          <h2 style="margin:0">Weighted Match Quiz</h2>
          <p style="margin:4px 0 0;color:var(--muted);font-size:0.86rem">Scores all ${allHobbies.length} hobbies locally across 7 weighted criteria.</p>
        </div>
        <div class="pill-group">
          ${state.quiz ? `<button class="btn btn-sm btn-danger" data-quiz-clear="1">Clear Saved Profile</button>` : ""}
          <button class="btn btn-solid" data-quiz-apply="1">Apply &amp; Rank Catalog →</button>
        </div>
      </div>

      <div class="quiz-card"><h3 class="quiz-q">1. Maximum starting budget</h3><div class="quiz-options">${singleOpts("maxCost", [{ val: "free", label: "Strictly Free (€0)", sub: "Use what you already own" }, { val: "low", label: "Low (<€30)", sub: "Small starter items" }, { val: "moderate", label: "Moderate (<€150)", sub: "Mid-range equipment" }, { val: "high", label: "No Limit", sub: "Include all cost tiers" }])}</div></div>
      <div class="quiz-card"><h3 class="quiz-q">2. Preferred setting (select one or more)</h3><div class="quiz-options">${multiOpts("settings", [{ val: "on-screen", label: "On-Screen", sub: "Browser, PC, or phone" }, { val: "indoors", label: "Indoors Offline", sub: "At home away from screens" }, { val: "outdoors", label: "Outdoors", sub: "Walks, parks, open air" }, { val: "hybrid", label: "Hybrid", sub: "Mix of screen and physical" }])}</div></div>
      <div class="quiz-card"><h3 class="quiz-q">3. Setup time tolerance</h3><div class="quiz-options">${singleOpts("maxSetup", [{ val: "1", label: "Instant (≤1 min)", sub: "Minimal preparation" }, { val: "3", label: "Fast (≤3 mins)", sub: "Brief setup" }, { val: "10", label: "Moderate (≤10 mins)", sub: "Getting tools out" }, { val: "999", label: "Any Setup", sub: "No limit on prep time" }])}</div></div>
      <div class="quiz-card"><h3 class="quiz-q">4. Commitment level</h3><div class="quiz-options">${singleOpts("commitment", [{ val: "zero", label: "Zero Commitment", sub: "Pick up and stop anytime" }, { val: "light", label: "Light Routine", sub: "Occasional practice" }, { val: "ongoing", label: "Ongoing Project", sub: "Multi-session build or skill" }, { val: "any", label: "No Preference", sub: "Any cadence" }])}</div></div>
      <div class="quiz-card"><h3 class="quiz-q">5. Activity type</h3><div class="quiz-options">${singleOpts("vibe", [{ val: "sharp-logic", label: "Logic &amp; Problem-Solving", sub: "Puzzles, strategy, systems" }, { val: "chill-unwind", label: "Low-Strain &amp; Calm", sub: "Low physical and mental load" }, { val: "tactile-hands", label: "Hands-On &amp; Tactile", sub: "Craft, fixing, dexterity, cooking" }, { val: "active-body", label: "Active &amp; Physical", sub: "Movement and coordination" }, { val: "any", label: "Mixed", sub: "No single preference" }])}</div></div>
      <div class="quiz-card"><h3 class="quiz-q">6. Social format</h3><div class="quiz-options">${singleOpts("social", [{ val: "solo", label: "Solo", sub: "Done independently" }, { val: "group", label: "Social / Group", sub: "With others or clubs" }, { val: "any", label: "Either", sub: "No preference" }])}</div></div>
      <div class="quiz-card"><h3 class="quiz-q">7. Preferred domains (optional — leave blank for equal weighting)</h3><div class="quiz-options">${multiOpts("domains", Object.entries(DOMAIN_META).map(([dom, meta]) => ({ val: dom, label: meta.short, sub: dom })))}</div></div>

      <div class="quiz-card" style="border-color:var(--accent-border)">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap"><h3 class="quiz-q">Top 5 Matches Preview</h3><div class="pill-group"><button class="btn btn-sm" data-quiz-compare-top="1" data-top-ids="${escapeHtml(preview.slice(0, 3).map((p) => p.hobby.id).join(","))}">Compare Top 3</button><button class="btn btn-solid" data-quiz-apply="1">Save &amp; Rank Catalog →</button></div></div>
        <div style="display:flex;flex-direction:column;gap:7px">
          ${preview.map((p) => `<div class="session-row" style="cursor:pointer" data-open-hobby="${escapeHtml(p.hobby.id)}"><div><strong>${escapeHtml(p.hobby.name)}</strong><span style="color:var(--muted);margin-left:6px">${escapeHtml(p.hobby.tagline)}</span></div><div class="pill-group" style="flex-shrink:0"><span class="badge">${escapeHtml(p.reasons.join(" · "))}</span><span class="badge badge-match">${p.score}%</span></div></div>`).join("")}
        </div>
      </div>
    </div>`;
}
