import {
  DOMAIN_META, COST_LABELS, SETTING_LABELS, escapeHtml, safeUrl,
  formatSession, formatTimer, todayIso, showToast, triggerToastUndo,
  copyToClipboard, downloadTextFile,
} from "./utils.js";
import {
  createDefaultState, createDefaultFilters, sanitizeState, loadState,
  saveState, UndoStack, applyUrlToFilters, syncFiltersToUrl,
} from "./state.js";
import { QUICK_PRESETS, filterAndSortHobbies } from "./engine.js";
import {
  renderPresets, renderTagCloud, renderActiveFilterPills,
  renderCatalog, renderDetailDrawer,
} from "./views/catalog.js";
import { getTriageQueue, renderTriageView } from "./views/triage.js";
import { getQuizDraft, renderQuizView } from "./views/quiz.js";
import { renderBenchView } from "./views/bench.js";

let baseHobbies = [];
let state = loadState();
let filters = applyUrlToFilters(createDefaultFilters());
let activeView = "explore";
let openHobbyId = null;
let quizDraft = getQuizDraft(state);
let cmdSelectedIndex = 0;
const undoStack = new UndoStack();

const timerState = { hobbyId: null, defaultMinutes: 10, remaining: 600, running: false, intervalId: null };

function allHobbies() { return [...state.custom, ...baseHobbies]; }
function getHobbyById(id) { return allHobbies().find((h) => h.id === id) || null; }

function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
  const btn = document.getElementById("theme-toggle");
  if (btn) { btn.textContent = state.theme === "dark" ? "☀" : "☾"; btn.title = state.theme === "dark" ? "Switch to light theme" : "Switch to dark theme"; btn.setAttribute("aria-label", btn.title); }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = state.theme === "dark" ? "#07080a" : "#f6f6f8";
}

function mutateState(label, mutator, { toast = null, allowUndo = true } = {}) {
  if (allowUndo) undoStack.push(label, state);
  mutator(state);
  saveState(state);
  renderAll();
  if (toast) showToast(toast, allowUndo ? () => performUndo() : null);
}

function performUndo() {
  const prev = undoStack.pop();
  if (!prev) { showToast("Nothing to undo"); return; }
  state = prev.state;
  saveState(state);
  applyTheme();
  renderAll();
  showToast(`Undid: ${prev.label}`);
}

function toggleListMember(listKey, hobbyId, labelAdd, labelRemove) {
  const h = getHobbyById(hobbyId);
  const name = h ? h.name : hobbyId;
  const exists = state[listKey].includes(hobbyId);
  mutateState(
    exists ? `${labelRemove} ${name}` : `${labelAdd} ${name}`,
    (s) => {
      if (exists) s[listKey] = s[listKey].filter((x) => x !== hobbyId);
      else { s[listKey].push(hobbyId); s.dismissed = s.dismissed.filter((x) => x !== hobbyId); }
    },
    { toast: `${exists ? labelRemove : labelAdd} "${name}"` }
  );
}

function dismissHobby(hobbyId) {
  const h = getHobbyById(hobbyId);
  const name = h ? h.name : hobbyId;
  const already = state.dismissed.includes(hobbyId);
  mutateState(
    already ? `Restore ${name}` : `Dismiss ${name}`,
    (s) => {
      if (already) s.dismissed = s.dismissed.filter((x) => x !== hobbyId);
      else s.dismissed.push(hobbyId);
    },
    { toast: already ? `Restored "${name}"` : `Dismissed "${name}"` }
  );
}

function stopTimerInterval() {
  if (timerState.intervalId) { clearInterval(timerState.intervalId); timerState.intervalId = null; }
  timerState.running = false;
  document.title = "Hobby Atlas";
}

function startOrPauseTimer(hobbyId) {
  if (timerState.hobbyId === hobbyId && timerState.running) { stopTimerInterval(); refreshDrawerIfOpen(); return; }
  if (timerState.hobbyId !== hobbyId) { stopTimerInterval(); timerState.hobbyId = hobbyId; timerState.remaining = timerState.defaultMinutes * 60; }
  if (timerState.remaining <= 0) timerState.remaining = timerState.defaultMinutes * 60;
  timerState.running = true;
  timerState.intervalId = setInterval(() => {
    timerState.remaining -= 1;
    const h = getHobbyById(timerState.hobbyId);
    document.title = `${formatTimer(timerState.remaining)} · ${h ? h.name : "Hobby Atlas"}`;
    const disp = document.getElementById("drawer-timer-display");
    if (disp && openHobbyId === timerState.hobbyId) disp.textContent = formatTimer(timerState.remaining);
    if (timerState.remaining <= 0) {
      const doneId = timerState.hobbyId;
      stopTimerInterval();
      refreshDrawerIfOpen();
      showToast(`Timer complete for "${h ? h.name : "hobby"}"! Log your session.`);
      openLogSessionModal(doneId, timerState.defaultMinutes);
    }
  }, 1000);
  refreshDrawerIfOpen();
}

function resetTimer() {
  stopTimerInterval();
  timerState.hobbyId = null;
  timerState.remaining = timerState.defaultMinutes * 60;
  refreshDrawerIfOpen();
}

function switchView(nextView) {
  activeView = nextView;
  document.querySelectorAll("[data-view-tab]").forEach((btn) => btn.classList.toggle("active", btn.dataset.viewTab === activeView));
  document.querySelectorAll("[data-view-panel]").forEach((panel) => panel.classList.toggle("hidden", panel.dataset.viewPanel !== activeView));
  renderAll();
  window.scrollTo({ top: 0, behavior: "instant" });
}

function openDrawer(hobbyId) {
  const h = getHobbyById(hobbyId);
  if (!h) return;
  openHobbyId = hobbyId;
  renderDetailDrawer(h, allHobbies(), state, timerState);
  document.getElementById("drawer-backdrop").classList.add("open");
  document.getElementById("detail-drawer").classList.add("open");
}

function closeDrawer() {
  openHobbyId = null;
  document.getElementById("drawer-backdrop").classList.remove("open");
  document.getElementById("detail-drawer").classList.remove("open");
}

function refreshDrawerIfOpen() {
  if (!openHobbyId) return;
  const h = getHobbyById(openHobbyId);
  if (h) renderDetailDrawer(h, allHobbies(), state, timerState);
  else closeDrawer();
}

function syncFilterInputsFromState() {
  const setVal = (id, v) => { const el = document.getElementById(id); if (el && el.value !== String(v)) el.value = String(v); };
  setVal("search-input", filters.query);
  setVal("filter-domain", filters.domain);
  setVal("filter-setting", filters.setting);
  setVal("filter-cost", filters.cost);
  setVal("filter-social", filters.social);
  setVal("filter-commitment", filters.commitment);
  setVal("filter-energy", filters.energy);
  setVal("filter-mental", filters.mentalLoad);
  setVal("filter-setup", filters.maxSetup);
  setVal("filter-session", filters.maxSession);
  setVal("filter-ceiling", filters.ceiling);
  setVal("filter-status", filters.status);
  setVal("sort-select", filters.sort);
  document.querySelectorAll("[data-layout]").forEach((btn) => btn.classList.toggle("active", btn.dataset.layout === state.viewLayout));
}

function renderAll() {
  const catalog = allHobbies();
  const filtered = filterAndSortHobbies(catalog, state, filters);
  const remainingCount = catalog.filter((h) => !state.dismissed.includes(h.id)).length;
  const triageQueue = getTriageQueue(filtered, state);

  const elRem = document.getElementById("badge-explore");
  const elTri = document.getElementById("badge-triage");
  const elBench = document.getElementById("badge-bench");
  const elDis = document.getElementById("dismissed-count");
  if (elRem) elRem.textContent = String(remainingCount);
  if (elTri) elTri.textContent = String(triageQueue.length);
  if (elBench) elBench.textContent = String(state.shortlisted.length);
  if (elDis) elDis.textContent = String(state.dismissed.length);

  syncFilterInputsFromState();
  syncFiltersToUrl(filters);

  if (activeView === "explore") {
    renderPresets(document.getElementById("preset-strip"), filters.preset);
    renderTagCloud(document.getElementById("tag-cloud"), catalog, state, filters.tag);
    renderActiveFilterPills(document.getElementById("active-filters-bar"), filters);
    renderCatalog(document.getElementById("hobby-grid"), document.getElementById("empty-state"), filtered, state);
    const meta = document.getElementById("results-meta");
    if (meta) meta.textContent = `Showing ${filtered.length} of ${remainingCount} active hobbies (${state.dismissed.length} dismissed)`;
  } else if (activeView === "triage") {
    renderTriageView(document.getElementById("triage-root"), filtered, catalog, state);
    bindTriageTouchGestures();
  } else if (activeView === "quiz") {
    renderQuizView(document.getElementById("quiz-root"), quizDraft, catalog, state);
  } else if (activeView === "bench") {
    renderBenchView(document.getElementById("bench-root"), catalog, state);
  }
  refreshDrawerIfOpen();
}

function runTriageAction(action) {
  const card = document.getElementById("triage-card");
  if (!card) return;
  const id = card.dataset.triageId;
  const h = getHobbyById(id);
  if (!h) return;
  const animMap = { dismiss: "anim-left", shortlist: "anim-right", tried: "anim-up", skip: "anim-down" };
  card.classList.add(animMap[action] || "anim-down");
  setTimeout(() => {
    if (action === "dismiss") mutateState(`Pass ${h.name}`, (s) => { if (!s.dismissed.includes(id)) s.dismissed.push(id); });
    else if (action === "shortlist") mutateState(`Shortlist ${h.name}`, (s) => { if (!s.shortlisted.includes(id)) s.shortlisted.push(id); });
    else if (action === "tried") mutateState(`Mark tried ${h.name}`, (s) => { if (!s.tried.includes(id)) s.tried.push(id); });
    else if (action === "skip") mutateState(`Skip ${h.name}`, (s) => { if (!s.skipped.includes(id)) s.skipped.push(id); });
  }, 155);
}

function bindTriageTouchGestures() {
  const card = document.getElementById("triage-card");
  if (!card) return;
  let startX = 0, startY = 0;
  card.addEventListener("touchstart", (e) => { startX = e.touches[0].clientX; startY = e.touches[0].clientY; }, { passive: true });
  card.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - startX;
    const dy = e.changedTouches[0].clientY - startY;
    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy)) runTriageAction(dx > 0 ? "shortlist" : "dismiss");
  }, { passive: true });
}

let currentPickId = null;

function rollPickForMe() {
  const maxTime = Number(document.getElementById("pick-time-select").value) || 999;
  const energy = document.getElementById("pick-energy-select").value || "all";
  const freeOnly = document.getElementById("pick-free-only").checked;

  let pool = filterAndSortHobbies(allHobbies(), state, filters).map((it) => it.hobby).filter((h) => {
    if (freeOnly && h.cost !== "free") return false;
    if (energy !== "all" && h.energy !== energy) return false;
    if (h.setupMinutes + (h.sessionMinutes?.[0] || 5) > maxTime) return false;
    return true;
  });
  if (pool.length === 0) {
    pool = allHobbies().filter((h) => {
      if (state.dismissed.includes(h.id)) return false;
      if (freeOnly && h.cost !== "free") return false;
      if (energy !== "all" && h.energy !== energy) return false;
      if (h.setupMinutes + (h.sessionMinutes?.[0] || 5) > maxTime) return false;
      return true;
    });
  }
  const out = document.getElementById("pick-result");
  if (pool.length === 0) {
    currentPickId = null;
    out.innerHTML = `<div class="empty-state">No hobbies fit those time/energy limits. Try relaxing one toggle above.</div>`;
    return;
  }
  const candidates = pool.length > 1 ? pool.filter((h) => h.id !== currentPickId) : pool;
  const choice = candidates[Math.floor(Math.random() * candidates.length)];
  currentPickId = choice.id;

  out.innerHTML = `
    <div style="background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:16px;display:flex;flex-direction:column;gap:10px">
      <div class="pill-group">
        ${choice.cost === "free" ? '<span class="badge badge-free">Free</span>' : `<span class="badge">${escapeHtml(COST_LABELS[choice.cost] || choice.cost)}</span>`}
        <span class="badge">${escapeHtml(SETTING_LABELS[choice.setting] || choice.setting)}</span>
        <span class="badge tabular">${choice.setupMinutes}m setup</span>
        <span class="badge tabular">${formatSession(choice.sessionMinutes)}</span>
      </div>
      <div><h3 style="margin:0;font-size:1.2rem">${escapeHtml(choice.name)}</h3><p style="margin:3px 0 0;color:var(--text-secondary);font-size:0.88rem">${escapeHtml(choice.tagline)}</p></div>
      <p style="margin:0;color:var(--muted);font-size:0.84rem">${escapeHtml(choice.summary)}</p>
      <div style="background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:10px 12px;font-size:0.82rem"><strong style="display:block;margin-bottom:4px;color:var(--accent)">Step 1 right now:</strong>${escapeHtml(choice.firstTenMinutes[0])}</div>
      <div class="pill-group" style="margin-top:4px">
        <button class="btn btn-solid btn-sm" data-pick-open="${escapeHtml(choice.id)}">Open & Start Timer</button>
        <button class="btn btn-sm" data-pick-star="${escapeHtml(choice.id)}">★ Shortlist</button>
        <button class="btn btn-sm btn-danger" data-pick-dismiss="${escapeHtml(choice.id)}">✕ Not for me (Re-roll)</button>
      </div>
    </div>`;
}

function openLogSessionModal(hobbyId, presetMinutes = 15) {
  const h = getHobbyById(hobbyId);
  if (!h) return;
  document.getElementById("log-hobby-id").value = h.id;
  document.getElementById("log-hobby-name").textContent = h.name;
  document.getElementById("log-minutes").value = String(presetMinutes);
  document.getElementById("log-date").value = todayIso();
  document.getElementById("log-rating").value = String(state.ratings[h.id] || 4);
  document.getElementById("log-note").value = "";
  document.getElementById("log-modal").showModal();
}

function openDismissedModal() {
  const list = document.getElementById("dismissed-list");
  const search = (document.getElementById("dismissed-search")?.value || "").trim().toLowerCase();
  const items = allHobbies().filter((h) => state.dismissed.includes(h.id) && (!search || h.name.toLowerCase().includes(search)));
  list.innerHTML = items.length
    ? items.map((h) => `<div class="session-row"><div><strong>${escapeHtml(h.name)}</strong><span style="color:var(--muted);margin-left:6px;font-size:0.78rem">${escapeHtml(h.domain)}</span></div><button class="btn btn-sm" data-restore-id="${escapeHtml(h.id)}">Restore</button></div>`).join("")
    : `<p style="color:var(--muted);margin:8px 0">No dismissed hobbies${search ? " matching search" : ""}.</p>`;
  const dlg = document.getElementById("dismissed-modal");
  if (!dlg.open) dlg.showModal();
}

function openIoModal() {
  document.getElementById("io-textarea").value = JSON.stringify(state, null, 2);
  document.getElementById("io-modal").showModal();
}

function buildMarkdownExport(hobbiesList, heading = "Hobby Atlas Export") {
  const lines = [`# ${heading}`, ""];
  for (const h of hobbiesList) {
    const rating = state.ratings[h.id] ? ` · ★${state.ratings[h.id]}/5` : "";
    const note = state.notes[h.id] ? `\n  - Note: ${state.notes[h.id]}` : "";
    lines.push(`- **${h.name}** (${COST_LABELS[h.cost] || h.cost}, ${SETTING_LABELS[h.setting] || h.setting}, ${h.setupMinutes}m setup${rating}) — ${h.tagline}${note}`);
  }
  return lines.join("\n");
}

function getCommandItems(query) {
  const q = query.trim().toLowerCase();
  const commands = [
    { type: "cmd", id: "pick", label: "Pick a hobby for me", sub: "Action · Smart roulette" },
    { type: "cmd", id: "view-explore", label: "Go to Explore Catalog", sub: "View" },
    { type: "cmd", id: "view-triage", label: "Go to Rapid Triage Deck", sub: "View · Swipe & sort" },
    { type: "cmd", id: "view-quiz", label: "Take Match Quiz", sub: "View · 7-factor scorer" },
    { type: "cmd", id: "view-bench", label: "Go to My Bench & Session Log", sub: "View" },
    { type: "cmd", id: "preset-zero", label: "Filter: Zero-Barrier & Free", sub: "Preset" },
    { type: "cmd", id: "add-custom", label: "Add Custom Hobby", sub: "Action" },
    { type: "cmd", id: "toggle-theme", label: "Toggle Dark / Light Theme", sub: "Preference" },
    { type: "cmd", id: "undo", label: "Undo Last Action", sub: "Action" },
  ];
  const hobbyMatches = allHobbies()
    .filter((h) => !q || `${h.name} ${h.tagline} ${(h.tags || []).join(" ")}`.toLowerCase().includes(q))
    .slice(0, q ? 12 : 6)
    .map((h) => ({ type: "hobby", id: h.id, label: h.name, sub: `${h.domain} · ${COST_LABELS[h.cost] || h.cost} · ${h.setupMinutes}m` }));
  const cmdMatches = commands.filter((c) => !q || `${c.label} ${c.sub}`.toLowerCase().includes(q));
  return [...cmdMatches, ...hobbyMatches].slice(0, 14);
}

function renderCommandPalette() {
  const input = document.getElementById("cmd-input");
  const list = document.getElementById("cmd-list");
  const items = getCommandItems(input.value);
  cmdSelectedIndex = Math.min(cmdSelectedIndex, Math.max(0, items.length - 1));
  list.innerHTML = items.length
    ? items.map((it, idx) => `<button type="button" class="cmd-item ${idx === cmdSelectedIndex ? "selected" : ""}" data-cmd-idx="${idx}"><span>${escapeHtml(it.label)}</span><span class="cmd-sub">${escapeHtml(it.sub)}</span></button>`).join("")
    : `<div style="padding:14px;color:var(--muted);font-size:0.85rem">No matches</div>`;
  list._items = items;
}

function executeCommandItem(item) {
  document.getElementById("cmd-modal").close();
  if (!item) return;
  if (item.type === "hobby") { openDrawer(item.id); return; }
  switch (item.id) {
    case "pick": rollPickForMe(); document.getElementById("pick-modal").showModal(); break;
    case "view-explore": switchView("explore"); break;
    case "view-triage": switchView("triage"); break;
    case "view-quiz": switchView("quiz"); break;
    case "view-bench": switchView("bench"); break;
    case "preset-zero": applyPreset("zero-barrier"); switchView("explore"); break;
    case "add-custom": document.getElementById("add-modal").showModal(); break;
    case "toggle-theme": toggleTheme(); break;
    case "undo": performUndo(); break;
  }
}

function toggleTheme() { state.theme = state.theme === "dark" ? "light" : "dark"; saveState(state); applyTheme(); }

function applyPreset(presetId) {
  const preset = QUICK_PRESETS.find((p) => p.id === presetId);
  if (!preset) return;
  filters = filters.preset === presetId ? createDefaultFilters() : { ...createDefaultFilters(), ...preset.patch, preset: presetId };
  renderAll();
}

function wireEvents() {
  document.querySelectorAll("[data-view-tab]").forEach((btn) => btn.addEventListener("click", () => switchView(btn.dataset.viewTab)));
  document.getElementById("brand-home").addEventListener("click", () => switchView("explore"));
  document.getElementById("pick-btn").addEventListener("click", () => { rollPickForMe(); document.getElementById("pick-modal").showModal(); });
  document.getElementById("cmd-btn").addEventListener("click", () => {
    const dlg = document.getElementById("cmd-modal"), inp = document.getElementById("cmd-input");
    inp.value = ""; cmdSelectedIndex = 0; renderCommandPalette(); dlg.showModal(); inp.focus();
  });
  document.getElementById("add-btn").addEventListener("click", () => document.getElementById("add-modal").showModal());
  document.getElementById("dismissed-btn").addEventListener("click", openDismissedModal);
  document.getElementById("io-btn").addEventListener("click", openIoModal);
  document.getElementById("theme-toggle").addEventListener("click", toggleTheme);
  document.getElementById("mobile-filter-btn").addEventListener("click", () => document.getElementById("filter-rail").classList.toggle("mobile-open"));

  const bindFilter = (id, key, transform = (v) => v) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("input", () => { filters[key] = transform(el.value); filters.preset = null; renderAll(); });
  };
  bindFilter("search-input", "query"); bindFilter("filter-domain", "domain"); bindFilter("filter-setting", "setting");
  bindFilter("filter-cost", "cost"); bindFilter("filter-social", "social"); bindFilter("filter-commitment", "commitment");
  bindFilter("filter-energy", "energy"); bindFilter("filter-mental", "mentalLoad"); bindFilter("filter-setup", "maxSetup", Number);
  bindFilter("filter-session", "maxSession", Number); bindFilter("filter-ceiling", "ceiling"); bindFilter("filter-status", "status");
  bindFilter("sort-select", "sort");

  document.getElementById("reset-all-filters").addEventListener("click", () => { filters = createDefaultFilters(); renderAll(); });
  document.querySelectorAll("[data-layout]").forEach((btn) => btn.addEventListener("click", () => { state.viewLayout = btn.dataset.layout; saveState(state); renderAll(); }));

  document.getElementById("preset-strip").addEventListener("click", (e) => {
    const presetBtn = e.target.closest("[data-preset]");
    if (presetBtn) { applyPreset(presetBtn.dataset.preset); return; }
    if (e.target.closest("#reset-filters-inline")) { filters = createDefaultFilters(); renderAll(); }
  });

  document.getElementById("tag-cloud").addEventListener("click", (e) => {
    const chip = e.target.closest("[data-tag]");
    if (!chip) return;
    filters.tag = filters.tag === chip.dataset.tag ? null : chip.dataset.tag;
    renderAll();
  });

  document.getElementById("active-filters-bar").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-clear-filter]");
    if (!btn) return;
    const def = createDefaultFilters();
    filters[btn.dataset.clearFilter] = def[btn.dataset.clearFilter];
    filters.preset = null;
    renderAll();
  });

  document.getElementById("hobby-grid").addEventListener("click", (e) => {
    const actionBtn = e.target.closest("[data-action]");
    const host = e.target.closest("[data-hobby-id]");
    if (!host) return;
    const id = host.dataset.hobbyId;
    if (actionBtn) {
      e.stopPropagation();
      const act = actionBtn.dataset.action;
      if (act === "star") toggleListMember("shortlisted", id, "Shortlisted", "Removed from shortlist");
      if (act === "tried") toggleListMember("tried", id, "Marked tried", "Unmarked tried");
      if (act === "dismiss") dismissHobby(id);
      return;
    }
    openDrawer(id);
  });

  document.getElementById("drawer-close").addEventListener("click", closeDrawer);
  document.getElementById("drawer-backdrop").addEventListener("click", closeDrawer);

  document.getElementById("drawer-body").addEventListener("click", (e) => {
    if (!openHobbyId) return;
    const rateBtn = e.target.closest("[data-rate]");
    if (rateBtn) { const val = Number(rateBtn.dataset.rate); mutateState(`Rate hobby ${val}/5`, (s) => { s.ratings[openHobbyId] = s.ratings[openHobbyId] === val ? 0 : val; }, { allowUndo: false }); return; }
    const relBtn = e.target.closest("[data-open-related]");
    if (relBtn) { openDrawer(relBtn.dataset.openRelated); return; }
    const logBtn = e.target.closest("[data-open-log]");
    if (logBtn) { openLogSessionModal(logBtn.dataset.openLog, 15); return; }
    const setTimerBtn = e.target.closest("[data-timer-set]");
    if (setTimerBtn) { stopTimerInterval(); timerState.defaultMinutes = Number(setTimerBtn.dataset.timerSet); timerState.hobbyId = null; timerState.remaining = timerState.defaultMinutes * 60; refreshDrawerIfOpen(); return; }
    const toggleTimerBtn = e.target.closest("[data-timer-toggle]");
    if (toggleTimerBtn) { startOrPauseTimer(toggleTimerBtn.dataset.timerToggle); return; }
    if (e.target.closest("[data-timer-reset]")) resetTimer();
  });

  document.getElementById("drawer-body").addEventListener("change", (e) => {
    if (!openHobbyId) return;
    const cb = e.target.closest("[data-step-idx]");
    if (cb) {
      const idx = Number(cb.dataset.stepIdx);
      mutateState("Toggle action step", (s) => {
        const cur = new Set(s.stepsDone[openHobbyId] || []);
        if (cb.checked) cur.add(idx); else cur.delete(idx);
        s.stepsDone[openHobbyId] = [...cur];
      }, { allowUndo: false });
    }
  });

  document.getElementById("drawer-body").addEventListener("input", (e) => {
    if (e.target.id === "drawer-note-input" && openHobbyId) { state.notes[openHobbyId] = e.target.value; saveState(state); }
  });

  document.getElementById("drawer-footer").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-drawer-action]");
    if (!btn || !openHobbyId) return;
    const act = btn.dataset.drawerAction;
    if (act === "star") toggleListMember("shortlisted", openHobbyId, "Shortlisted", "Removed from shortlist");
    if (act === "tried") toggleListMember("tried", openHobbyId, "Marked tried", "Unmarked tried");
    if (act === "dismiss") dismissHobby(openHobbyId);
    if (act === "delete-custom") {
      const id = openHobbyId;
      closeDrawer();
      mutateState("Delete custom hobby", (s) => {
        s.custom = s.custom.filter((c) => c.id !== id);
        s.shortlisted = s.shortlisted.filter((x) => x !== id);
        s.tried = s.tried.filter((x) => x !== id);
        s.dismissed = s.dismissed.filter((x) => x !== id);
      }, { toast: "Deleted custom hobby" });
    }
  });

  document.getElementById("triage-root").addEventListener("click", (e) => {
    const actBtn = e.target.closest("[data-triage-act]");
    if (actBtn) { runTriageAction(actBtn.dataset.triageAct); return; }
    if (e.target.closest("[data-triage-undo]")) { performUndo(); return; }
    const det = e.target.closest("[data-triage-detail]");
    if (det) { openDrawer(det.dataset.triageDetail); return; }
    if (e.target.closest("[data-triage-reset-skipped]")) { mutateState("Restore skipped hobbies", (s) => { s.skipped = []; }); return; }
    const sw = e.target.closest("[data-switch-view]");
    if (sw) switchView(sw.dataset.switchView);
  });

  document.getElementById("quiz-root").addEventListener("click", (e) => {
    const single = e.target.closest("[data-quiz-single]");
    if (single) { const f = single.dataset.quizSingle; quizDraft[f] = f === "maxSetup" ? Number(single.dataset.val) : single.dataset.val; renderAll(); return; }
    const multi = e.target.closest("[data-quiz-multi]");
    if (multi) {
      const f = multi.dataset.quizMulti, list = new Set(quizDraft[f] || []);
      if (list.has(multi.dataset.val)) list.delete(multi.dataset.val); else list.add(multi.dataset.val);
      quizDraft[f] = [...list]; renderAll(); return;
    }
    if (e.target.closest("[data-quiz-apply]")) { state.quiz = structuredClone(quizDraft); saveState(state); filters = createDefaultFilters(); filters.sort = "match"; showToast("Match profile applied—catalog ranked by fit!"); switchView("explore"); return; }
    if (e.target.closest("[data-quiz-clear]")) { state.quiz = null; saveState(state); if (filters.sort === "match") filters.sort = "recommended"; showToast("Cleared match profile"); renderAll(); return; }
    const openH = e.target.closest("[data-open-hobby]");
    if (openH) openDrawer(openH.dataset.openHobby);
  });

  document.getElementById("bench-root").addEventListener("click", async (e) => {
    const logBtn = e.target.closest("[data-open-log]");
    if (logBtn) { e.stopPropagation(); openLogSessionModal(logBtn.dataset.openLog, 15); return; }
    const delSess = e.target.closest("[data-delete-session]");
    if (delSess) { mutateState("Delete session log", (s) => { s.sessions = s.sessions.filter((x) => x.id !== delSess.dataset.deleteSession); }, { toast: "Removed session" }); return; }
    if (e.target.closest("[data-export-shortlist]")) {
      const byId = new Map(allHobbies().map((h) => [h.id, h]));
      const items = state.shortlisted.map((id) => byId.get(id)).filter(Boolean);
      const md = buildMarkdownExport(items, "My Shortlisted Hobbies");
      try { await copyToClipboard(md); showToast(`Copied ${items.length} shortlisted hobbies as Markdown`); }
      catch { openIoModal(); document.getElementById("io-textarea").value = md; }
      return;
    }
    const openH = e.target.closest("[data-open-hobby]");
    if (openH) openDrawer(openH.dataset.openHobby);
  });

  ["pick-time-select", "pick-energy-select", "pick-free-only"].forEach((id) => document.getElementById(id).addEventListener("change", rollPickForMe));
  document.getElementById("pick-again-btn").addEventListener("click", rollPickForMe);
  document.getElementById("pick-result").addEventListener("click", (e) => {
    const openBtn = e.target.closest("[data-pick-open]");
    if (openBtn) { document.getElementById("pick-modal").close(); openDrawer(openBtn.dataset.pickOpen); return; }
    const starBtn = e.target.closest("[data-pick-star]");
    if (starBtn) { toggleListMember("shortlisted", starBtn.dataset.pickStar, "Shortlisted", "Removed from shortlist"); return; }
    const disBtn = e.target.closest("[data-pick-dismiss]");
    if (disBtn) { dismissHobby(disBtn.dataset.pickDismiss); rollPickForMe(); }
  });

  document.getElementById("add-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("ch-name").value.trim();
    const tagline = document.getElementById("ch-tagline").value.trim();
    const domain = document.getElementById("ch-domain").value;
    const setting = document.getElementById("ch-setting").value;
    const cost = document.getElementById("ch-cost").value;
    const setupMinutes = Math.max(1, Number(document.getElementById("ch-setup").value) || 1);
    const commitment = document.getElementById("ch-commitment").value;
    const tags = document.getElementById("ch-tags").value.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
    const url = safeUrl(document.getElementById("ch-url").value.trim());
    const summary = document.getElementById("ch-summary").value.trim();
    const step1 = document.getElementById("ch-step1").value.trim() || "Spend 5 minutes testing the basics with zero pressure.";
    if (!name || !summary) return;

    const entry = {
      id: `custom-${Date.now()}`, name, tagline: tagline || "Custom personal hobby", domain, setting, social: "solo",
      cost, setupMinutes, sessionMinutes: [5, 30], commitment, energy: "low", mentalLoad: "medium", skillCeiling: "deep",
      tags: tags.length ? tags : ["custom"], summary,
      firstTenMinutes: [step1, "Note what felt smooth vs. annoying.", "Decide whether to shortlist or dismiss."],
      gear: ["Existing gear"], resources: url ? [{ label: "Resource Link", url }] : [], related: [],
    };
    mutateState(`Add ${entry.name}`, (s) => { s.custom.unshift(entry); }, { toast: `Added "${entry.name}"` });
    e.target.reset();
    document.getElementById("add-modal").close();
  });

  document.getElementById("log-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const hobbyId = document.getElementById("log-hobby-id").value;
    const minutes = Math.max(1, Number(document.getElementById("log-minutes").value) || 10);
    const date = document.getElementById("log-date").value || todayIso();
    const rating = Number(document.getElementById("log-rating").value) || 0;
    const note = document.getElementById("log-note").value.trim();
    const h = getHobbyById(hobbyId);
    mutateState(`Log session for ${h ? h.name : hobbyId}`, (s) => {
      s.sessions.unshift({ id: `sess-${Date.now()}`, hobbyId, date, minutes, rating, note });
      if (!s.tried.includes(hobbyId)) s.tried.push(hobbyId);
      if (rating > 0) s.ratings[hobbyId] = rating;
    }, { toast: `Logged ${minutes}m session` });
    document.getElementById("log-modal").close();
  });

  document.getElementById("dismissed-search").addEventListener("input", openDismissedModal);
  document.getElementById("dismissed-list").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-restore-id]");
    if (!btn) return;
    dismissHobby(btn.dataset.restoreId);
    openDismissedModal();
  });
  document.getElementById("restore-all-btn").addEventListener("click", () => {
    mutateState("Restore all dismissed", (s) => { s.dismissed = []; }, { toast: "Restored all dismissed hobbies" });
    document.getElementById("dismissed-modal").close();
  });

  document.getElementById("export-json-btn").addEventListener("click", () => { downloadTextFile(`hobby-atlas-backup-${todayIso()}.json`, JSON.stringify(state, null, 2)); showToast("Downloaded JSON backup"); });
  document.getElementById("export-md-btn").addEventListener("click", async () => {
    const items = filterAndSortHobbies(allHobbies(), state, filters).map((x) => x.hobby);
    const md = buildMarkdownExport(items, "Hobby Atlas Filtered Catalog");
    try { await copyToClipboard(md); showToast(`Copied ${items.length} hobbies as Markdown`); }
    catch { document.getElementById("io-textarea").value = md; showToast("Clipboard blocked—Markdown placed in box below"); }
  });
  document.getElementById("import-apply-btn").addEventListener("click", () => {
    try {
      const parsed = JSON.parse(document.getElementById("io-textarea").value);
      undoStack.push("Import state", state);
      state = sanitizeState(parsed);
      saveState(state); applyTheme(); quizDraft = getQuizDraft(state); renderAll();
      document.getElementById("io-modal").close();
      showToast("Backup imported successfully", () => performUndo());
    } catch { showToast("Invalid JSON—could not import"); }
  });
  document.getElementById("reset-state-btn").addEventListener("click", () => {
    undoStack.push("Reset all state", state);
    state = createDefaultState(); filters = createDefaultFilters(); quizDraft = getQuizDraft(state);
    saveState(state); applyTheme(); renderAll();
    document.getElementById("io-modal").close();
    showToast("All state reset", () => performUndo());
  });

  const cmdInput = document.getElementById("cmd-input"), cmdList = document.getElementById("cmd-list");
  cmdInput.addEventListener("input", () => { cmdSelectedIndex = 0; renderCommandPalette(); });
  cmdInput.addEventListener("keydown", (e) => {
    const items = cmdList._items || [];
    if (e.key === "ArrowDown") { e.preventDefault(); cmdSelectedIndex = (cmdSelectedIndex + 1) % Math.max(1, items.length); renderCommandPalette(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); cmdSelectedIndex = (cmdSelectedIndex - 1 + Math.max(1, items.length)) % Math.max(1, items.length); renderCommandPalette(); }
    else if (e.key === "Enter") { e.preventDefault(); executeCommandItem(items[cmdSelectedIndex]); }
  });
  cmdList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cmd-idx]");
    if (btn) executeCommandItem((cmdList._items || [])[Number(btn.dataset.cmdIdx)]);
  });

  document.addEventListener("click", (e) => {
    const closeId = e.target.closest("[data-close]")?.dataset.close;
    if (closeId) document.getElementById(closeId)?.close();
  });
  document.getElementById("toast-undo").addEventListener("click", triggerToastUndo);

  document.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    const anyModalOpen = Boolean(document.querySelector("dialog[open]"));
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); document.getElementById("cmd-btn").click(); return; }
    if (e.key === "Escape" && openHobbyId && !anyModalOpen) { closeDrawer(); return; }
    if (inInput || anyModalOpen) return;
    if (e.key === "/") { e.preventDefault(); if (activeView !== "explore") switchView("explore"); document.getElementById("search-input")?.focus(); return; }
    if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") || (activeView === "triage" && e.key.toLowerCase() === "z")) { e.preventDefault(); performUndo(); return; }
    if (activeView === "triage" && !openHobbyId) {
      if (e.key === "ArrowLeft") { e.preventDefault(); runTriageAction("dismiss"); }
      if (e.key === "ArrowRight") { e.preventDefault(); runTriageAction("shortlist"); }
      if (e.key === "ArrowUp") { e.preventDefault(); runTriageAction("tried"); }
      if (e.key === "ArrowDown") { e.preventDefault(); runTriageAction("skip"); }
    }
  });
}

async function init() {
  applyTheme();
  const domainSelects = [document.getElementById("filter-domain"), document.getElementById("ch-domain")];
  for (const dom of Object.keys(DOMAIN_META)) {
    domainSelects.forEach((sel) => {
      if (!sel) return;
      const opt = document.createElement("option");
      opt.value = dom; opt.textContent = dom; sel.appendChild(opt);
    });
  }
  wireEvents();
  try {
    if (Array.isArray(window.__HOBBY_DATA__)) baseHobbies = window.__HOBBY_DATA__;
    else {
      const res = await fetch("./data/hobbies.json");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      baseHobbies = await res.json();
    }
  } catch {
    const err = document.getElementById("error-banner");
    err.textContent = "Could not load data/hobbies.json. Serve this folder via a local HTTP server (e.g., python3 -m http.server 8000) or open hobby-atlas-standalone.html directly.";
    err.classList.remove("hidden");
  }
  renderAll();
  if ("serviceWorker" in navigator && window.location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}

init();
