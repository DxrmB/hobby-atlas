const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://ovp.dresel.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];
// Only holds Britain and Ireland: elsewhere it answers "no results", not an error.
const OVERPASS_BRITAIN_IRELAND = "https://overpass.atownsend.org.uk/api/interpreter";

export function overpassEndpoints(lat, lon) {
  const inBritainIreland = lat >= 49.9 && lat <= 60.9 && lon >= -10.7 && lon <= 1.8;
  return inBritainIreland ? [OVERPASS_BRITAIN_IRELAND, ...OVERPASS_ENDPOINTS] : [...OVERPASS_ENDPOINTS];
}
const NOMINATIM_BASE = "https://nominatim.openstreetmap.org";
const OSM_TAG_RE = /^[a-z0-9_:]+=[a-z0-9_:*-]+$/i;

export function isValidLocation(loc) {
  if (!loc || typeof loc !== "object") return false;
  const lat = Number(loc.lat);
  const lon = Number(loc.lon);
  return Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
}

export function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export const NEARBY_RADII_KM = [10, 25, 50];
export const DEFAULT_NEARBY_RADIUS_KM = 25;
const KM_PER_MILE = 1.609344;

export function formatDistance(km, unit = "km") {
  if (!Number.isFinite(km)) return "";
  if (unit === "mi") {
    const mi = km / KM_PER_MILE;
    if (mi < 0.1) return `${Math.max(50, Math.round(mi * 1760 / 50) * 50)} yd`;
    if (mi < 10) return `${mi.toFixed(1)} mi`;
    return `${Math.round(mi)} mi`;
  }
  if (km < 1) return `${Math.max(50, Math.round(km * 1000 / 50) * 50)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

export function formatRadius(km, unit = "km") {
  return unit === "mi" ? `${Math.round(km / KM_PER_MILE)} mi` : `${km} km`;
}

export function matchesLocationFilter(hobby, mode) {
  if (!mode || mode === "all") return true;
  if (mode === "anywhere") return !hobby?.location?.required;
  if (mode === "venue") return Boolean(hobby?.location?.required);
  if (mode === "has-nearby") return Boolean(hobby?.location);
  return true;
}

// Overpass lists results by id, not distance, so a full reply may leave out the closest places.
const OVERPASS_RESULT_LIMIT = 2000;

export function buildOverpassQuery(osmTags, lat, lon, radiusMeters = 25000) {
  const tags = (Array.isArray(osmTags) ? osmTags : [])
    .map((t) => String(t).trim())
    .filter((t) => OSM_TAG_RE.test(t));
  if (!tags.length) return "";
  const r = Math.max(1000, Math.min(100000, Math.round(Number(radiusMeters) || 25000)));
  const latNum = Number(lat).toFixed(5);
  const lonNum = Number(lon).toFixed(5);
  const lines = tags.map((tag) => {
    const eq = tag.indexOf("=");
    const k = tag.slice(0, eq);
    const v = tag.slice(eq + 1);
    // OSM sport values are often lists ("judo;karate"), so match within them.
    const clause = v === "*" ? `["${k}"]` : k === "sport" ? `["${k}"~"(^|;)${v}(;|$)"]` : `["${k}"="${v}"]`;
    return `  nwr${clause}(around:${r},${latNum},${lonNum});`;
  });
  return `[out:json][timeout:12];\n(\n${lines.join("\n")}\n);\nout center tags ${OVERPASS_RESULT_LIMIT};`;
}

export function isShopLocation(loc) {
  return loc?.kind === "shop";
}

export function buildMapLinks(hobbyLocation, userLoc = null) {
  const baseQuery = (hobbyLocation?.search || hobbyLocation?.venue || hobbyLocation?.label || "activity").trim();
  const hasLoc = isValidLocation(userLoc);
  const label = typeof userLoc?.label === "string" && userLoc.label.trim() ? userLoc.label.trim() : "";

  const googleQuery = label
    ? `${baseQuery} near ${label}`
    : hasLoc
      ? `${baseQuery} near ${Number(userLoc.lat).toFixed(4)},${Number(userLoc.lon).toFixed(4)}`
      : `${baseQuery} near me`;
  const googleMaps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(googleQuery)}`;

  let openStreetMap;
  if (hasLoc) {
    const lat = Number(userLoc.lat).toFixed(4);
    const lon = Number(userLoc.lon).toFixed(4);
    openStreetMap = `https://www.openstreetmap.org/search?query=${encodeURIComponent(baseQuery)}#map=12/${lat}/${lon}`;
  } else {
    const q = label ? `${baseQuery} ${label}` : baseQuery;
    openStreetMap = `https://www.openstreetmap.org/search?query=${encodeURIComponent(q)}`;
  }

  return { googleMaps, openStreetMap };
}

function formatOsmAddress(tags = {}) {
  const parts = [];
  if (tags["addr:city"]) parts.push(tags["addr:city"]);
  else if (tags["addr:town"]) parts.push(tags["addr:town"]);
  else if (tags["addr:suburb"]) parts.push(tags["addr:suburb"]);
  if (tags["addr:street"]) {
    const st = tags["addr:housenumber"] ? `${tags["addr:street"]} ${tags["addr:housenumber"]}` : tags["addr:street"];
    parts.unshift(st);
  }
  return parts.join(", ");
}

function sanitizeVenueUrl(raw) {
  if (!raw || typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(trimmed)) return `https://${trimmed}`;
  return "";
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(id);
  }
}

export async function geocodeLocation(query) {
  const q = String(query || "").trim();
  if (!q) throw new Error("Enter a city, town, or postcode.");
  const url = `${NOMINATIM_BASE}/search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`;
  const res = await fetchWithTimeout(url, { headers: { Accept: "application/json" } }, 9000);
  if (!res.ok) throw new Error(`Location lookup failed (HTTP ${res.status}).`);
  const data = await res.json();
  if (!Array.isArray(data) || !data.length) throw new Error(`Could not find "${q}". Try adding a country or state.`);
  const hit = data[0];
  const lat = Number(hit.lat);
  const lon = Number(hit.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new Error("Invalid coordinates returned.");
  const parts = String(hit.display_name || q).split(",").map((p) => p.trim()).filter(Boolean);
  const label = parts.slice(0, 2).join(", ") || q;
  return { label, lat, lon };
}

export async function reverseGeocode(lat, lon) {
  const fallback = `${Number(lat).toFixed(2)}, ${Number(lon).toFixed(2)}`;
  try {
    const url = `${NOMINATIM_BASE}/reverse?format=jsonv2&zoom=10&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`;
    const res = await fetchWithTimeout(url, { headers: { Accept: "application/json" } }, 7000);
    if (!res.ok) return fallback;
    const data = await res.json();
    const addr = data?.address || {};
    const place = addr.city || addr.town || addr.village || addr.municipality || addr.county || "";
    const region = addr.state || addr.country || "";
    const label = [place, region].filter(Boolean).join(", ");
    return label || fallback;
  } catch {
    return fallback;
  }
}

export function requestBrowserLocation() {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("Geolocation is not supported in this browser."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        const label = await reverseGeocode(lat, lon);
        resolve({ label, lat, lon });
      },
      (err) => {
        if (err.code === 1) reject(new Error("Location permission was denied. Enter a city instead."));
        else reject(new Error("Could not detect your location. Enter a city instead."));
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }
    );
  });
}

// A server this slow gets company: the next one is asked too, and the first answer wins.
const OVERPASS_BACKUP_AFTER_MS = 4000;

async function askOverpass(endpoint, query) {
  const res = await fetchWithTimeout(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
    body: `data=${encodeURIComponent(query)}`,
  }, 13000);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  // Overpass reports server-side timeouts as a 200 with a remark and no results.
  if (json.remark && !json.elements?.length) throw new Error(json.remark);
  return Array.isArray(json.elements) ? json.elements : [];
}

// Null when every server failed.
function fetchOverpass(query, lat, lon) {
  const endpoints = overpassEndpoints(lat, lon);
  return new Promise((resolve) => {
    let next = 0;
    let waiting = 0;
    let done = false;
    let backup = null;
    const finish = (value) => {
      done = true;
      clearTimeout(backup);
      resolve(value);
    };
    const start = () => {
      clearTimeout(backup);
      if (done || next >= endpoints.length) return;
      const endpoint = endpoints[next++];
      waiting += 1;
      backup = setTimeout(start, OVERPASS_BACKUP_AFTER_MS);
      askOverpass(endpoint, query).then(finish, () => {
        waiting -= 1;
        if (done) return;
        if (next < endpoints.length) start();
        else if (!waiting) finish(null);
      });
    };
    start();
  });
}

export async function findNearbyVenues(hobbyLocation, userLoc, radiusKm = 25, { indoorOnly = false } = {}) {
  if (!isValidLocation(userLoc)) return [];
  const search = (km) => {
    const query = buildOverpassQuery(hobbyLocation?.osmTags, userLoc.lat, userLoc.lon, km * 1000);
    return query ? fetchOverpass(query, Number(userLoc.lat), Number(userLoc.lon)) : Promise.resolve([]);
  };

  let elements = await search(radiusKm);
  if (!elements) throw new Error("The free OpenStreetMap search is busy right now. Try again shortly, or use the map links above.");
  // In busy areas the reply fills up: search smaller circles until it holds everything inside one.
  for (let km = radiusKm / 3; elements.length >= OVERPASS_RESULT_LIMIT && km >= 1; km /= 3) {
    const closer = await search(km);
    if (!closer?.length) break;
    elements = closer;
  }

  const seen = new Set();
  const venues = [];
  for (const el of elements) {
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const tags = el.tags || {};
    if (tags.access === "private" || tags.access === "no") continue;
    // sport=climbing also matches sea cliffs, which are no use for an indoor hobby.
    if (indoorOnly && tags.natural) continue;
    // Courts, pitches and repair stands are rarely named; other unnamed features are mostly noise.
    const unnamed = tags.leisure === "pitch" ? `Unnamed: ${hobbyLocation.venue || hobbyLocation.label || "venue"}`
      : tags.amenity === "bicycle_repair_station" ? "Bike repair stand" : "";
    const name = (tags.name || "").trim() || unnamed;
    if (!name) continue;
    const dedupKey = `${name.toLowerCase()}|${lat.toFixed(3)}|${lon.toFixed(3)}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    const distanceKm = haversineKm(userLoc.lat, userLoc.lon, lat, lon);
    const website = sanitizeVenueUrl(tags.website || tags["contact:website"] || "");
    const osmUrl = `https://www.openstreetmap.org/${el.type}/${el.id}`;
    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${lat.toFixed(5)},${lon.toFixed(5)}`)}`;
    venues.push({
      id: `${el.type}-${el.id}`,
      name,
      address: formatOsmAddress(tags),
      distanceKm,
      website,
      osmUrl,
      mapsUrl,
    });
  }
  venues.sort((a, b) => a.distanceKm - b.distanceKm);
  return venues.slice(0, 12);
}
