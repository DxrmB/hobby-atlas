// Focus, menus and the mobile filter drawer.

import { focusKey, restoreFocusKey, trapTarget } from "../utils.js";
import { app } from "./context.js";

// Moving between quiz steps and results removes the button that did it.
export function focusQuizHeading() {
  const heading = document.querySelector("#quiz-stage-heading") || document.querySelector("#quiz-root h1");
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

// Android's Back closes the filter sheet instead of leaving the page (where supported).
let filterBack = null;

export function setFilterDrawerOpen(open, { returnFocus = true } = {}) {
  const rail = document.getElementById("filter-rail");
  const backdrop = document.getElementById("filter-backdrop");
  const btn = document.getElementById("mobile-filter-btn");
  if (!rail) return;
  const wasOpen = rail.classList.contains("mobile-open");
  rail.classList.toggle("mobile-open", open);
  rail.setAttribute("aria-hidden", String(!open));
  if (open) { rail.setAttribute("role", "dialog"); rail.setAttribute("aria-modal", "true"); }
  else { rail.removeAttribute("role"); rail.removeAttribute("aria-modal"); }
  backdrop?.classList.toggle("open", open);
  btn?.setAttribute("aria-expanded", String(open));
  if (open && !wasOpen && window.CloseWatcher) {
    filterBack = new window.CloseWatcher();
    filterBack.onclose = () => { filterBack = null; setFilterDrawerOpen(false); };
  } else if (!open) {
    filterBack?.destroy();
    filterBack = null;
  }
  if (open && !wasOpen) {
    const target = document.getElementById("filter-close-btn") || rail.querySelector("button, select, input, a[href]");
    target?.focus({ preventScroll: true });
  } else if (!open && wasOpen && returnFocus) {
    btn?.focus({ preventScroll: true });
  }
}

export function trapPanelFocus(e) {
  const panel = document.querySelector("#detail-drawer.open, #filter-rail.mobile-open");
  if (!panel) return;
  const items = [...panel.querySelectorAll("button, a[href], input, select, textarea, summary")]
    .filter((el) => !el.disabled && el.tabIndex >= 0 && el.checkVisibility({ visibilityProperty: true }));
  const undo = document.querySelector("#toast:not(.hidden) #toast-undo:not(.hidden)");
  if (undo) items.push(undo);
  const target = trapTarget(items, document.activeElement, e.shiftKey);
  if (!target) return;
  e.preventDefault();
  target.focus();
}

export function setMoreMenuOpen(open) {
  const menu = document.getElementById("more-menu");
  const btn = document.getElementById("more-menu-btn");
  if (!menu || !btn) return;
  menu.classList.toggle("hidden", !open);
  btn.setAttribute("aria-expanded", String(open));
}

export function setDrawerFooterMenuOpen(open) {
  const menu = document.querySelector("#drawer-footer-menu");
  const btn = document.querySelector("[data-drawer-more-toggle]");
  if (!menu || !btn) return;
  menu.classList.toggle("open", open);
  btn.setAttribute("aria-expanded", String(open));
}

export function focusActiveFilter() {
  const next = document.querySelector("#active-filters-bar [data-clear-filter]") || document.getElementById("mobile-filter-btn");
  next?.focus({ preventScroll: true });
}

// True when the keyboard has nowhere to be: the focused control was removed or hidden.
export function focusIsLost() {
  const el = document.activeElement;
  return !el || el === document.body || el.checkVisibility?.({ visibilityProperty: true }) === false;
}

// Puts focus on the open panel or the page heading; a pop-up looks after its own.
export function rescueFocus() {
  if (document.querySelector("dialog[open]")) return;
  if (app.openHobbyId || app.openInterestId || app.openUsefulId) {
    document.getElementById("drawer-close")?.focus({ preventScroll: true });
    return;
  }
  const heading = document.querySelector(`[data-view-panel="${app.activeView}"] h1`);
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

// Smooth scrolling is motion too.
export function scrollToTop() {
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduce ? "instant" : "smooth" });
}

// The button that was pressed is hidden now, so start the new view at its heading.
export function focusViewHeading() {
  const heading = document.querySelector(`[data-view-panel="${app.activeView}"] h1`);
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

export function captureFocus() {
  const el = document.activeElement;
  return !el || el === document.body ? null : focusKey(el);
}

export function restoreLostFocus(key) {
  const active = document.activeElement;
  if (active && active !== document.body && document.contains(active)) return;
  restoreFocusKey(key);
}
