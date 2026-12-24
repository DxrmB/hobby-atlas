// The command palette.

import { costLabel, escapeHtml } from "../utils.js";
import { isValidLocation } from "../location.js";
import { prepareSearch } from "../search.js";
import { searchUsefulItems } from "../views/useful.js";
import { openPickerModal } from "./picker.js";
import { switchView, openDrawer, openUsefulDrawer, openInterestDrawer } from "./navigation.js";
import { app, allHobbies, funHobbies } from "./context.js";
import { performUndo, toggleTheme } from "./actions.js";
import { openLocationModal } from "./nearby.js";
import { openCompareModal } from "./compare.js";

let cmdSelectedIndex = 0;

function getCommandItems(query) {
  const q = query.trim().toLowerCase();
  const commands = [
    { type: "cmd", id: "view-home", label: "Go to Home", sub: "View" },
    { type: "cmd", id: "view-explore", label: "Go to For fun", sub: "View" },
    { type: "cmd", id: "view-useful", label: "Go to Useful", sub: "View" },
    { type: "cmd", id: "view-interests", label: "Go to Curious", sub: "View" },
    { type: "cmd", id: "view-quiz", label: "Open Match Quiz", sub: "View" },
    { type: "cmd", id: "view-bench", label: "Go to My Bench", sub: "View" },
    { type: "cmd", id: "location", label: isValidLocation(app.state.location) ? `Location: ${app.state.location.label}` : "Set Location (Find Nearby)", sub: "Action" },
    { type: "cmd", id: "compare", label: `Open Side-by-Side Comparison (${(app.state.compare || []).length})`, sub: "Compare" },
    { type: "cmd", id: "picker", label: "Pick a Hobby for Right Now", sub: "Action" },
    { type: "cmd", id: "shortcuts", label: "Show Keyboard Shortcuts", sub: "Help" },
    { type: "cmd", id: "toggle-theme", label: "Toggle Light / Dark Theme", sub: "Theme" },
    { type: "cmd", id: "undo", label: "Undo Last Action", sub: "Action" },
  ];
  const search = prepareSearch(allHobbies(), q);
  const usefulMatches = q
    ? searchUsefulItems((app.usefulData.entries || []).map((e) => ({ ...e, checklist: e.checklist || [] })), q)
      .slice(0, 6)
      .map((e) => ({ type: "useful", id: e.id, label: e.name, sub: "Useful" }))
    : [];
  const hobbyMatches = (q ? allHobbies() : funHobbies())
    .map((h) => ({ h, rel: q ? search.score(h) : 0 }))
    .filter((x) => !q || x.rel > 0)
    .sort((a, b) => b.rel - a.rel)
    .slice(0, q ? 10 : 5)
    .map(({ h }) => ({ type: "hobby", id: h.id, label: h.name, sub: app.usefulOnly.has(h.id) ? "Useful" : `${h.domain} · ${costLabel(h)}${h.location?.required ? " · Venue" : ""}` }));
  const interestMatches = (app.interestsData?.interests || [])
    .filter((it) => q && `${it.name} ${it.tagline} ${(it.rabbitHoles || []).join(" ")}`.toLowerCase().includes(q))
    .slice(0, 6)
    .map((it) => ({ type: "interest", id: it.id, label: it.name, sub: `Curious · ${it.theme}` }));
  const cmdMatches = commands.filter((c) => !q || `${c.label} ${c.sub}`.toLowerCase().includes(q));
  return [...cmdMatches, ...usefulMatches, ...interestMatches, ...hobbyMatches].slice(0, 14);
}

function renderCommandPalette() {
  const input = document.getElementById("cmd-input");
  const list = document.getElementById("cmd-list");
  const items = getCommandItems(input.value);
  cmdSelectedIndex = Math.min(cmdSelectedIndex, Math.max(0, items.length - 1));
  list.innerHTML = items.length
    ? items.map((it, idx) => `<button type="button" role="option" id="cmd-opt-${idx}" tabindex="-1" aria-selected="${idx === cmdSelectedIndex}" class="cmd-item ${idx === cmdSelectedIndex ? "selected" : ""}" data-cmd-idx="${idx}"><span>${escapeHtml(it.label)}</span><span class="cmd-sub">${escapeHtml(it.sub)}</span></button>`).join("")
    : `<div style="padding:14px;color:var(--muted);font-size:0.85rem">No matches</div>`;
  list._items = items;
  if (items.length) input.setAttribute("aria-activedescendant", `cmd-opt-${cmdSelectedIndex}`);
  else input.removeAttribute("aria-activedescendant");
  list.querySelector(".selected")?.scrollIntoView({ block: "nearest" });
}

function executeCommandItem(item) {
  document.getElementById("cmd-modal").close();
  if (!item) return;
  if (item.type === "hobby") { openDrawer(item.id); return; }
  if (item.type === "interest") { openInterestDrawer(item.id); return; }
  if (item.type === "useful") { openUsefulDrawer(item.id); return; }
  switch (item.id) {
    case "view-home": switchView("home"); break;
    case "view-explore": switchView("explore"); break;
    case "view-quiz": switchView("quiz"); break;
    case "view-bench": switchView("bench"); break;
    case "view-useful": switchView("useful"); break;
    case "view-interests": switchView("interests"); break;
    case "location": openLocationModal(); break;
    case "compare": openCompareModal(); break;
    case "picker": openPickerModal(); break;
    case "shortcuts": document.getElementById("shortcuts-modal").showModal(); break;
    case "toggle-theme": toggleTheme(); break;
    case "undo": performUndo(); break;
  }
}

export function openCommandPalette() {
  const dlg = document.getElementById("cmd-modal"), inp = document.getElementById("cmd-input");
  inp.value = ""; cmdSelectedIndex = 0; renderCommandPalette(); dlg.showModal(); inp.focus();
}

export function wireCommandPalette() {
  document.getElementById("cmd-btn").addEventListener("click", openCommandPalette);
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
}
