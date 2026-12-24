// The location dialog and Find Nearby.

import { isValidLocation, geocodeLocation, requestBrowserLocation, findNearbyVenues } from "../location.js";
import { renderNearbyResultsHtml } from "../views/catalog.js";
import { app, getHobbyById } from "./context.js";
import { mutateState } from "./actions.js";
import { captureFocus } from "./chrome.js";

function updateLocationModalUi(statusMsg = "", isError = false) {
  const curEl = document.getElementById("location-current");
  const clearBtn = document.getElementById("location-clear-btn");
  const statusEl = document.getElementById("location-status");
  const menuLabel = document.getElementById("location-menu-label");
  const loc = isValidLocation(app.state.location) ? app.state.location : null;
  if (curEl) {
    if (loc) {
      curEl.textContent = `Current location: ${loc.label}`;
      curEl.classList.remove("hidden");
    } else {
      curEl.classList.add("hidden");
    }
  }
  if (clearBtn) clearBtn.classList.toggle("hidden", !loc);
  if (menuLabel) menuLabel.textContent = loc ? loc.label.split(",")[0].slice(0, 14) : "Off";
  if (statusEl) {
    statusEl.textContent = statusMsg;
    statusEl.classList.toggle("is-err", Boolean(isError));
  }
}

export function openLocationModal() {
  updateLocationModalUi("");
  const inp = document.getElementById("location-query");
  if (inp) inp.value = "";
  const dlg = document.getElementById("location-modal");
  if (dlg && !dlg.open) {
    app.dialogReturnKey = captureFocus();
    dlg.showModal();
  }
  inp?.focus();
}

function setUserLocation(loc) {
  app.nearbyCache.clear();
  app.nearbyState = null;
  mutateState(
    loc ? `Set location to ${loc.label}` : "Clear location",
    (s) => { s.location = loc; },
    { toast: loc ? `Location set: ${loc.label}` : "Location cleared", allowUndo: false }
  );
  updateLocationModalUi("");
  if (app.openHobbyId && loc) {
    const h = getHobbyById(app.openHobbyId);
    if (h?.location?.osmTags?.length) runNearbyLookup(h.id);
  }
}

function nearbyCacheKey(hobbyId, loc, target = "primary") {
  return `${hobbyId}|${target}|${Number(loc.lat).toFixed(3)},${Number(loc.lon).toFixed(3)}|${app.state.nearbyRadiusKm || 25}`;
}

function setNearbySlot(hobbyId, target, slotState) {
  const prev = app.nearbyState && app.nearbyState.hobbyId === hobbyId
    ? app.nearbyState
    : { hobbyId, primary: null, supplies: null };
  app.nearbyState = { ...prev, hobbyId, [target]: slotState };
}

export async function runNearbyLookup(hobbyId, target = "primary") {
  const h = getHobbyById(hobbyId);
  if (!h?.location || !isValidLocation(app.state.location)) return;
  const spec = target === "supplies" ? h.location.supplies : h.location;
  if (!spec?.osmTags?.length) return;
  const kind = target === "supplies" || h.location.kind === "shop" ? "shop" : "venue";
  const boxId = target === "supplies" ? "nearby-supplies-results" : "nearby-results";
  const key = nearbyCacheKey(hobbyId, app.state.location, target);
  if (app.nearbyCache.has(key)) {
    const slot = { status: "done", kind, venues: app.nearbyCache.get(key) };
    setNearbySlot(hobbyId, target, slot);
    const box = document.getElementById(boxId);
    if (box && app.openHobbyId === hobbyId) box.innerHTML = renderNearbyResultsHtml(slot, app.state);
    return;
  }
  const loadingSlot = { status: "loading", kind, venues: [] };
  setNearbySlot(hobbyId, target, loadingSlot);
  const box = document.getElementById(boxId);
  if (box && app.openHobbyId === hobbyId) box.innerHTML = renderNearbyResultsHtml(loadingSlot, app.state);
  try {
    const venues = await findNearbyVenues(spec, app.state.location, app.state.nearbyRadiusKm || 25, {
      indoorOnly: target === "primary" && h.setting === "indoors",
    });
    app.nearbyCache.set(key, venues);
    if (app.openHobbyId === hobbyId) {
      const doneSlot = { status: "done", kind, venues };
      setNearbySlot(hobbyId, target, doneSlot);
      const targetEl = document.getElementById(boxId);
      if (targetEl) targetEl.innerHTML = renderNearbyResultsHtml(doneSlot, app.state);
    }
  } catch (err) {
    if (app.openHobbyId === hobbyId) {
      const word = kind === "shop" ? "shops" : "venues";
      const errSlot = {
        status: "error",
        kind,
        message: err?.message || `Could not load nearby ${word} right now. Try the map links above.`,
      };
      setNearbySlot(hobbyId, target, errSlot);
      const targetEl = document.getElementById(boxId);
      if (targetEl) targetEl.innerHTML = renderNearbyResultsHtml(errSlot, app.state);
    }
  }
}

export function currentNearbyFor(hobbyId) {
  if (!hobbyId) return null;
  if (app.nearbyState && app.nearbyState.hobbyId === hobbyId) return app.nearbyState;
  if (isValidLocation(app.state.location)) {
    const h = getHobbyById(hobbyId);
    const pKey = nearbyCacheKey(hobbyId, app.state.location, "primary");
    const sKey = nearbyCacheKey(hobbyId, app.state.location, "supplies");
    const primary = app.nearbyCache.has(pKey)
      ? { status: "done", kind: h?.location?.kind === "shop" ? "shop" : "venue", venues: app.nearbyCache.get(pKey) }
      : null;
    const supplies = app.nearbyCache.has(sKey)
      ? { status: "done", kind: "shop", venues: app.nearbyCache.get(sKey) }
      : null;
    if (primary || supplies) return { hobbyId, primary, supplies };
  }
  return null;
}

export function wireNearby() {
  document.getElementById("location-btn")?.addEventListener("click", openLocationModal);
  document.getElementById("location-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = document.getElementById("location-query")?.value.trim();
    if (!q) { updateLocationModalUi("Enter a city, town, or postcode.", true); return; }
    const btn = document.getElementById("location-search-btn");
    if (btn) btn.disabled = true;
    updateLocationModalUi("Looking up location…");
    try {
      const loc = await geocodeLocation(q);
      setUserLocation(loc);
      document.getElementById("location-modal").close();
    } catch (err) {
      updateLocationModalUi(err?.message || "Could not find that location.", true);
    } finally {
      if (btn) btn.disabled = false;
    }
  });
  document.getElementById("location-geo-btn")?.addEventListener("click", async () => {
    const btn = document.getElementById("location-geo-btn");
    if (btn) btn.disabled = true;
    updateLocationModalUi("Requesting browser location…");
    try {
      const loc = await requestBrowserLocation();
      setUserLocation(loc);
      document.getElementById("location-modal").close();
    } catch (err) {
      updateLocationModalUi(err?.message || "Could not get browser location.", true);
    } finally {
      if (btn) btn.disabled = false;
    }
  });
  document.getElementById("location-clear-btn")?.addEventListener("click", () => {
    setUserLocation(null);
    updateLocationModalUi("Location cleared.");
  });
  document.getElementById("drawer-body").addEventListener("change", (e) => {
    const radius = e.target.closest("#nearby-radius");
    const unit = e.target.closest("#nearby-unit");
    if (!radius && !unit) return;
    const hobbyId = app.openHobbyId;
    const searchedPrimary = app.nearbyState?.hobbyId === hobbyId && app.nearbyState.primary?.status === "done";
    const searchedSupplies = app.nearbyState?.hobbyId === hobbyId && app.nearbyState.supplies?.status === "done";
    if (radius) {
      const km = Number(radius.value);
      if (![10, 25, 50].includes(km)) return;
      app.nearbyState = null;
      mutateState("Set search radius", (s) => { s.nearbyRadiusKm = km; }, { allowUndo: false });
      if (searchedPrimary && hobbyId) runNearbyLookup(hobbyId, "primary");
      if (searchedSupplies && hobbyId) runNearbyLookup(hobbyId, "supplies");
    } else {
      mutateState("Set distance units", (s) => { s.distanceUnit = unit.value === "mi" ? "mi" : "km"; }, { allowUndo: false });
    }
  });
}
