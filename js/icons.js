import { domainColor, escapeHtml } from "./utils.js";

export const ICONS = {
  // Computing / Logic
  "cpu": '<rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
  "terminal": '<polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>',
  "code": '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
  "binary": '<rect x="14" y="14" width="4" height="6" rx="2"/><rect x="6" y="4" width="4" height="6" rx="2"/><path d="M6 20h4M14 10h4M6 14h2v6M14 4h2v6"/>',
  "circuit-board": '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M11 9h4a2 2 0 0 0 2-2V3M7 21v-4a2 2 0 0 1 2-2h4"/><circle cx="9" cy="9" r="2"/><circle cx="15" cy="15" r="2"/>',
  "database": '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5M3 12a9 3 0 0 0 18 0"/>',
  "shield": '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  "lock": '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  "key": '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
  "search-code": '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M10 8l-2 3 2 3M13 8l2 3-2 3"/>',
  "braces": '<path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5a2 2 0 0 0 2 2h1"/><path d="M16 3h1a2 2 0 0 1 2 2v5a2 2 0 0 0 2 2 2 2 0 0 0-2 2v5a2 2 0 0 1-2 2h-1"/>',
  "sigma": '<path d="M18 7V4H6l6 8-6 8h12v-3"/>',
  "network": '<rect x="9" y="3" width="6" height="5" rx="1"/><rect x="3" y="16" width="6" height="5" rx="1"/><rect x="15" y="16" width="6" height="5" rx="1"/><path d="M12 8v4M6 16v-2a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v2"/>',
  "server": '<rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.5h.01M7 17.5h.01M11 6.5h6M11 17.5h6"/>',
  "keyboard": '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M10 13h.01M14 13h.01M18 13h.01M7 16h10"/>',
  "bug": '<rect x="8" y="6" width="8" height="14" rx="4"/><path d="m19 7-3 2M5 7l3 2M19 19l-3-2M5 19l3-2M20 13h-4M4 13h4M10 4l1 2M14 4l-1 2M12 10v9"/>',
  "workflow": '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><path d="M10 6.5h4a3 3 0 0 1 3 3V14M6.5 10v4a3 3 0 0 0 3 3H14"/>',
  "sliders": '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="2" y1="14" x2="6" y2="14"/><line x1="10" y1="8" x2="14" y2="8"/><line x1="18" y1="16" x2="22" y2="16"/>',
  "bar-chart": '<line x1="6" y1="20" x2="6" y2="14"/><line x1="12" y1="20" x2="12" y2="6"/><line x1="18" y1="20" x2="18" y2="10"/><line x1="3" y1="20" x2="21" y2="20"/>',
  "layout-grid": '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',

  // Puzzles / Games
  "chess-knight": '<path d="M19 21H5v-2l2-2h10l2 2v2z"/><path d="M8 17c0-3 1.5-5 1.5-7 0-1.2-.8-1.5-1.5-1.5-1.5 0-2.5 1-3.5 1L3.5 8c0-1.5 2-3.5 4-4.5V2l3 1.5C14.5 4.5 17 7.5 17 12c0 2-.5 3.5-1 5"/><circle cx="9.5" cy="6.5" r=".5"/>',
  "puzzle": '<path d="M19.4 13a1.5 1.5 0 0 0 0-2V9a2 2 0 0 0-2-2h-2a1.5 1.5 0 0 1-1.5-1.5 2.5 2.5 0 1 0-5 0A1.5 1.5 0 0 1 7.5 7H5a2 2 0 0 0-2 2v2a1.5 1.5 0 0 0 1.5 1.5 2.5 2.5 0 1 1 0 5A1.5 1.5 0 0 0 3 19v1a2 2 0 0 0 2 2h3.5a1.5 1.5 0 0 0 1.5-1.5 2.5 2.5 0 1 1 5 0 1.5 1.5 0 0 0 1.5 1.5H18a2 2 0 0 0 2-2v-3a1.5 1.5 0 0 1-.6-4z"/>',
  "dice": '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01"/>',
  "gamepad": '<rect x="2" y="6" width="20" height="12" rx="4"/><path d="M6 12h4M8 10v4M15 11h.01M18 13h.01"/>',
  "grid": '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
  "spade": '<path d="M12 3c-2.5 3.2-7 6.5-7 10a4 4 0 0 0 7 2.6A4 4 0 0 0 19 13c0-3.5-4.5-6.8-7-10z"/><path d="M12 15.6V21M9 21h6"/>',
  "box": '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/>',
  "trophy": '<path d="M6 9H4a2 2 0 0 1-2-2V5h4M18 9h2a2 2 0 0 0 2-2V5h-4"/><path d="M6 4h12v5a6 6 0 0 1-12 0V4z"/><path d="M12 15v4M8 21h8M10 19h4"/>',
  "target": '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  "swords": '<path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2"/><path d="M14.5 6.5 18 3h3v3l-3.5 3.5M5 14l4 4M7 17l-3 3M3 19l2 2"/>',
  "timer": '<line x1="10" y1="2" x2="14" y2="2"/><line x1="12" y1="14" x2="15" y2="11"/><circle cx="12" cy="14" r="8"/>',
  "crosshair": '<circle cx="12" cy="12" r="9"/><line x1="22" y1="12" x2="18" y2="12"/><line x1="6" y1="12" x2="2" y2="12"/><line x1="12" y1="6" x2="12" y2="2"/><line x1="12" y1="22" x2="12" y2="18"/>',
  "brain": '<path d="M9.5 4A3.5 3.5 0 0 0 6 7.5c0 .4.1.8.2 1.2A3.5 3.5 0 0 0 4 12c0 1.2.6 2.3 1.5 2.9-.1.4-.2.8-.2 1.2a3.5 3.5 0 0 0 3.5 3.5c1.1 0 2.1-.5 2.7-1.3V5.2A3.5 3.5 0 0 0 9.5 4z"/><path d="M14.5 4A3.5 3.5 0 0 1 18 7.5c0 .4-.1.8-.2 1.2A3.5 3.5 0 0 1 20 12c0 1.2-.6 2.3-1.5 2.9.1.4.2.8.2 1.2a3.5 3.5 0 0 1-3.5 3.5c-1.1 0-2.1-.5-2.7-1.3V5.2A3.5 3.5 0 0 1 14.5 4z"/>',
  "hash": '<line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/>',
  "layers": '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
  "sparkle-square": '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 7.5l1.2 3.3 3.3 1.2-3.3 1.2L12 16.5l-1.2-3.3L7.5 12l3.3-1.2L12 7.5z"/>',

  // Physical / Dexterity
  "dumbbell": '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
  "activity": '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
  "flame": '<path d="M12 3c.5 3-2 4.5-2 7a4 4 0 0 0 8 0c0-1.5-.5-2.8-1-4 2 2 3 4.5 3 7a8 8 0 0 1-16 0c0-3.5 2.5-6 4.5-8 .5 1.5 1.5 2 3.5-2z"/>',
  "footprints": '<path d="M4 16v-2.4C4 11.1 5.6 9 7.6 9c1.9 0 3.4 2.1 3.4 4.6V16a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z"/><path d="M4 19.5h5"/><path d="M13 10.6V8.2C13 5.7 14.6 3.5 16.5 3.5c2 0 3.5 2.2 3.5 4.7v2.4a3 3 0 0 1-3 3h-1a3 3 0 0 1-3-3z"/><path d="M15 15h4"/>',
  "zap": '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  "heart-pulse": '<path d="M19.5 12.6 12 20l-7.5-7.4a5 5 0 0 1 7-7.1l.5.5.5-.5a5 5 0 0 1 7 7.1z"/><path d="M7.5 12h2l1.5-2.5 2 5 1.5-2.5h2"/>',
  "bike": '<circle cx="6.5" cy="16.5" r="3.5"/><circle cx="17.5" cy="16.5" r="3.5"/><path d="M6.5 16.5 10 8h4l3.5 8.5M10 8H7.5M13 6h3M10 12h5"/>',
  "wind": '<path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2"/><path d="M9.6 4.6A2 2 0 1 1 11 8H2"/><path d="M12.6 19.4A2 2 0 1 0 14 16H2"/>',
  "move": '<polyline points="5 9 2 12 5 15"/><polyline points="9 5 12 2 15 5"/><polyline points="15 19 12 22 9 19"/><polyline points="19 9 22 12 19 15"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="12" y1="2" x2="12" y2="22"/>',
  "hand": '<path d="M18 11V6a2 2 0 0 0-4 0v4M14 10V4a2 2 0 0 0-4 0v6M10 10V5a2 2 0 0 0-4 0v9a6 6 0 0 0 6 6h2a6 6 0 0 0 6-6v-3a2 2 0 0 0-4 0"/>',
  "circle-dot": '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>',
  "disc": '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 3a9 9 0 0 1 9 9"/>',
  "compass": '<circle cx="12" cy="12" r="9"/><polygon points="16.2 7.8 14.1 14.1 7.8 16.2 9.9 9.9 16.2 7.8"/>',
  "scale": '<path d="M12 3v18M5 7h14M7 7l-3 7a3 3 0 0 0 6 0L7 7zM17 7l-3 7a3 3 0 0 0 6 0l-3-7zM8 21h8"/>',
  "award": '<circle cx="12" cy="9" r="6"/><path d="M8.5 14 7 22l5-3 5 3-1.5-8"/>',
  "feather": '<path d="M20.2 12.2a6 6 0 0 0-8.5-8.5L5 10.5V19h8.5z"/><line x1="16" y1="8" x2="2" y2="22"/><line x1="17.5" y1="15" x2="9" y2="15"/>',

  // Outdoors / Nature
  "trees": '<path d="M9 19v3M16 19v3M9 3 4 12h3l-2 7h8l-2-7h3L9 3zM16 7l-3.5 6h2.5l-1.5 6h5l-1.5-6h2.5L16 7z"/>',
  "mountain": '<path d="m8 3 4 8 5-5 5 15H2L8 3z"/><path d="m4.2 15.5 3.8-1 4 2 4-2 3.2 1"/>',
  "binoculars": '<circle cx="7" cy="17" r="4"/><circle cx="17" cy="17" r="4"/><path d="M11 17h2M7 13l1.5-8h3L12 10M17 13l-1.5-8h-3L12 10"/>',
  "bird": '<path d="M16 7h.01M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.3-2.3L2 16l1.4 2z"/><path d="M20 7h2M7 18v3M12 18v3"/>',
  "leaf": '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10z"/><path d="M2 21c0-3 1.9-5.4 5.1-6C9.5 14.5 12 13 13 12"/>',
  "flower": '<circle cx="12" cy="12" r="2.5"/><path d="M12 4a2.5 2.5 0 0 1 2.5 2.5c0 .9-.5 1.7-1.2 2.2M12 4a2.5 2.5 0 0 0-2.5 2.5c0 .9.5 1.7 1.2 2.2M12 20a2.5 2.5 0 0 0 2.5-2.5c0-.9-.5-1.7-1.2-2.2M12 20a2.5 2.5 0 0 1-2.5-2.5c0-.9.5-1.7 1.2-2.2M4 12a2.5 2.5 0 0 1 2.5-2.5c.9 0 1.7.5 2.2 1.2M4 12a2.5 2.5 0 0 0 2.5 2.5c.9 0 1.7-.5 2.2-1.2M20 12a2.5 2.5 0 0 0-2.5-2.5c-.9 0-1.7.5-2.2 1.2M20 12a2.5 2.5 0 0 1-2.5 2.5c-.9 0-1.7-.5-2.2-1.2"/>',
  "cloud": '<path d="M17.5 19H7a4.5 4.5 0 0 1-.8-8.9A5.5 5.5 0 0 1 17 9a4.5 4.5 0 0 1 .5 10z"/>',
  "sun": '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  "moon": '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  "star": '<polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.8 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"/>',
  "telescope": '<path d="m10 15-3 7M14 15l3 7M12 13v4M3 10l14-6 3 7-14 6-3-7zM17 4l3-1M6 17l-2 1"/>',
  "map": '<polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21 3 6"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/>',
  "map-pin": '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  "tent": '<path d="M3.5 21 14 3M20.5 21 10 3M15.5 21 12 15l-3.5 6M2 21h20"/>',
  "waves": '<path d="M2 8c2-2 4-2 6 0s4 2 6 0 4-2 6 0M2 13c2-2 4-2 6 0s4 2 6 0 4-2 6 0M2 18c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
  "shell": '<path d="M12 21c-4-2-9-5-9-11a9 9 0 0 1 18 0c0 6-5 9-9 11z"/><path d="M12 21V3M12 21 6.5 6.5M12 21l5.5-14.5M12 21 3.5 11.5M12 21l8.5-9.5"/>',
  "plane": '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  "anchor": '<circle cx="12" cy="5" r="3"/><line x1="12" y1="8" x2="12" y2="22"/><path d="M5 13H2a10 10 0 0 0 20 0h-3"/>',
  "sunrise": '<path d="M12 2v4M4.9 7.9l1.4 1.4M19.1 7.9l-1.4 1.4M2 17h20M7 17a5 5 0 0 1 10 0M6 21h12"/>',
  "umbrella": '<path d="M22 12a10 10 0 0 0-20 0Z"/><path d="M12 12v7a2 2 0 0 1-4 0"/>',
  "gem": '<polygon points="6 3 18 3 22 9 12 21 2 9 6 3"/><path d="M2 9h20M12 21 8 9l4-6 4 6-4 12"/>',
  "sprout": '<path d="M7 20h10M12 20v-9M12 11c0-3.5-2.5-6-6-6 0 3.5 2.5 6 6 6zM12 13c0-3.5 2.5-6 6-6 0 3.5-2.5 6-6 6z"/>',

  // Science / Learn
  "microscope": '<path d="M6 18h8M3 22h18M14 22a7 7 0 1 0 0-14h-1M9 14h2M9 12a2 2 0 0 1-2-2V6h6v4a2 2 0 0 1-2 2zM12 6V3a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v3"/>',
  "flask": '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3"/><path d="M7 16h10"/>',
  "book-open": '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
  "book": '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  "globe": '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  "radio": '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M7 8 17 3"/><circle cx="9" cy="14" r="2.5"/><path d="M15 12h3M15 16h3"/>',
  "wifi": '<path d="M5 12.6a10 10 0 0 1 14 0M8.5 16.1a5 5 0 0 1 7 0M2 9a15 15 0 0 1 20 0"/><circle cx="12" cy="19.5" r=".7"/>',
  "flag": '<path d="M4 22V4a1 1 0 0 1 1-1h13l-2.5 5L18 13H4"/>',
  "languages": '<path d="m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1"/><path d="m22 22-5-10-5 10M14 18h6"/>',
  "film": '<rect x="2" y="3" width="20" height="18" rx="2"/><path d="M7 3v18M17 3v18M2 9h5M2 15h5M17 9h5M17 15h5M7 12h10"/>',
  "landmark": '<line x1="3" y1="21" x2="21" y2="21"/><line x1="6" y1="18" x2="6" y2="11"/><line x1="10" y1="18" x2="10" y2="11"/><line x1="14" y1="18" x2="14" y2="11"/><line x1="18" y1="18" x2="18" y2="11"/><polygon points="12 3 21 8 3 8 12 3"/>',
  "clock": '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/>',
  "glasses": '<circle cx="6.5" cy="14.5" r="3.5"/><circle cx="17.5" cy="14.5" r="3.5"/><path d="M10 14.5a2 2 0 0 1 4 0M3 13.5l2-6M21 13.5l-2-6"/>',
  "lightbulb": '<path d="M15 14c.2-1 .7-1.7 1.5-2.5a6 6 0 1 0-9 0c.8.8 1.3 1.5 1.5 2.5"/><path d="M9 18h6M10 22h4"/>',
  "graduation-cap": '<polygon points="12 4 2 9 12 14 22 9 12 4"/><path d="M6 11.5v5c0 1.8 2.7 3.5 6 3.5s6-1.7 6-3.5v-5M22 9v6"/>',
  "archive": '<rect x="2" y="4" width="20" height="5" rx="1"/><path d="M4 9v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9M10 14h4"/>',
  "scroll": '<path d="M8 21h10a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v12"/><path d="M4 17h4v2a2 2 0 0 1-4 0v-2zM10 8h6M10 12h6"/>',
  "magnet": '<path d="m6 15-4-4 6.8-6.8a5 5 0 0 1 7.1 7.1L9 18a5 5 0 0 1-7-7"/><path d="M15 7l2 2M11 11l2 2M6 15l3 3"/>',

  // Making / Craft
  "wrench": '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9l-3.8 3.8z"/>',
  "hammer": '<path d="m15 12-8.5 8.5a2.1 2.1 0 0 1-3-3L12 9"/><path d="M17.6 15 22 10.6M20.9 11.7l-8.6-8.6A3 3 0 0 0 10.2 2H8l3 3-2 2 5 5 2-2 4.9 1.7z"/>',
  "scissors": '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.1" y2="15.9"/><line x1="14.5" y1="14.5" x2="20" y2="20"/><line x1="8.1" y1="8.1" x2="12" y2="12"/>',
  "ruler": '<path d="M21.3 8.7 8.7 21.3a1 1 0 0 1-1.4 0l-4.6-4.6a1 1 0 0 1 0-1.4L15.3 2.7a1 1 0 0 1 1.4 0l4.6 4.6a1 1 0 0 1 0 1.4z"/><path d="m7.5 10.5 2 2M10.5 7.5l2 2M13.5 4.5l2 2"/>',
  "pen-tool": '<path d="m12 19 7-7 3 3-7 7-3-3z"/><path d="m18 13-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="m2 2 7.6 7.6"/><circle cx="11" cy="11" r="2"/>',
  "box-3d": '<path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3z"/><path d="M12 12 4 7.5M12 12l8-4.5M12 12v9"/>',
  "shirt": '<path d="M20.4 3.5 16 2a4 4 0 0 1-8 0L3.6 3.5a2 2 0 0 0-1.4 2L3 10h3v10a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V10h3l.8-4.5a2 2 0 0 0-1.4-2z"/>',
  "watch": '<circle cx="12" cy="12" r="6"/><polyline points="12 9 12 12 14 13.5"/><path d="M9 6.5 9.5 3h5l.5 3.5M9 17.5l.5 3.5h5l.5-3.5"/>',
  "stamp": '<path d="M5 20h14M19 16H5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2zM10 14v-3.5a2.5 2.5 0 1 1 4 0V14"/>',
  "palette": '<path d="M12 22a10 10 0 1 1 10-10c0 2.8-2.2 4-4.5 4H15a2 2 0 0 0-2 2c0 2.2-1 4-1 4z"/><circle cx="7.5" cy="10.5" r=".8"/><circle cx="10.5" cy="7" r=".8"/><circle cx="15" cy="7.5" r=".8"/><circle cx="17.5" cy="11.5" r=".8"/>',
  "brush": '<path d="m9.1 14.9 8.2-8.2a2.1 2.1 0 0 1 3 3l-8.2 8.2"/><path d="M11 17c0 2.5-2 4-5 4-1.5 0-2.5-.5-3-1 1.5-1 2-2 2-3a3 3 0 0 1 6 0z"/>',
  "flame-kindling": '<path d="M12 3c.5 2.5-2 3.8-2 6a3 3 0 0 0 6 0c0-1.2-.5-2.3-1-3.2 1.8 1.5 2.5 3.5 2.5 5.2a5.5 5.5 0 0 1-11 0C6.5 8 8.5 6 10 4.5c.3 1 .8 1.3 2-1.5z"/><path d="m5 21 14-4M5 17l14 4"/>',
  "link": '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  "origami": '<polygon points="12 2 20 12 12 22 4 12 12 2"/><path d="M4 12h16M12 2v20M12 12 16 7"/>',
  "settings": '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
  "drill": '<path d="M14 9h5a2 2 0 0 1 0 4h-5"/><path d="M19 11h3"/><rect x="3" y="7" width="11" height="8" rx="1.5"/><path d="m7 15-1 6h4l1-6"/>',

  // Visual / Audio
  "headphones": '<path d="M3 14v-2a9 9 0 0 1 18 0v2"/><path d="M21 15a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3v5zM3 15a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3v5z"/>',
  "music": '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  "mic": '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/>',
  "piano": '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v8M12 5v8M17 5v8M9 13v6M15 13v6"/>',
  "guitar": '<path d="m11.5 12.5 9-9M18 3l3 3M9.5 10.5a4.5 4.5 0 1 0 4 4l1-1a3 3 0 1 0-4-4l-1 1z"/><circle cx="9" cy="15" r="1.2"/>',
  "camera": '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3.5"/>',
  "video": '<rect x="2" y="6" width="14" height="12" rx="2"/><polygon points="22 7 16 12 22 17 22 7"/>',
  "type": '<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/>',
  "feather-pen": '<path d="M12 19l7-7-3-3-7 7-1 4 4-1z"/><path d="M16 9l2-2c1.2-1.2 2-3.5 1-4.5s-3.3-.2-4.5 1L12.5 5.5"/><path d="M3 21h9"/>',
  "pencil": '<path d="M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
  "image": '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  "radio-wave": '<path d="M2 12h3l2-6 4 12 3-9 2 3h6"/>',
  "speaker": '<rect x="5" y="2" width="14" height="20" rx="2"/><circle cx="12" cy="14" r="4"/><circle cx="12" cy="6.5" r="1"/>',
  "wand": '<path d="M15 4V2M15 16v-2M8 9h2M20 9h2M17.8 11.8 19 13M17.8 6.2 19 5M12.2 6.2 11 5"/><path d="m3 21 9-9 2 2-9 9-2-2z"/>',
  "eye": '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  "aperture": '<circle cx="12" cy="12" r="9"/><path d="m14.3 8 5.7 9.9M9.7 8h11.5M7.4 12 13.1 2.1M9.7 16 4 6.1M14.3 16H2.8M16.6 12l-5.7 9.9"/>',

  // Food / Home / Practical
  "utensils": '<path d="M3 3v7a3 3 0 0 0 6 0V3M6 3v18M21 15V3a4 4 0 0 0-4 4v6h4M19 15v6"/>',
  "chef-hat": '<path d="M6 14a4 4 0 0 1 1.4-7.7 5 5 0 0 1 9.2 0A4 4 0 0 1 18 14v5H6v-5z"/><path d="M6 16h12"/>',
  "coffee": '<path d="M17 8h1a4 4 0 1 1 0 8h-1M3 8h14v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V8zM6 2v3M10 2v3M14 2v3"/>',
  "cup": '<path d="M4 9h14v6a6 6 0 0 1-6 6h-2a6 6 0 0 1-6-6V9z"/><path d="M18 11h1a3 3 0 0 1 0 6h-1M9 4c0 1.5 1 1.5 1 3M13 4c0 1.5 1 1.5 1 3"/>',
  "wheat": '<path d="M12 22V4M12 10 8 6c-1 2-1 4 1 5l3 1M12 10l4-4c1 2 1 4-1 5l-3 1M12 16l-4-4c-1 2-1 4 1 5l3 1M12 16l4-4c1 2 1 4-1 5l-3 1"/>',
  "pizza": '<path d="M15 11h.01M11 15h.01M16 16h.01"/><path d="M2 16 18 3a16 16 0 0 1 3 18L2 16z"/><path d="M5.5 13.5a12 12 0 0 1 11 11"/>',
  "soup": '<path d="M12 21a8 8 0 0 0 8-8H4a8 8 0 0 0 8 8z"/><path d="M2 13h20M8 21h8M9 4c0 1.5 1 2 1 3.5M14 4c0 1.5 1 2 1 3.5"/>',
  "jar": '<rect x="6" y="7" width="12" height="14" rx="3"/><path d="M8 3h8v4H8zM6 12h12"/>',
  "flame-pot": '<path d="M4 11h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-6z"/><path d="M2 11h20M8 7c0-1.5 1-2.5 1-4M12 7c0-1.5 1-2.5 1-4M16 7c0-1.5 1-2.5 1-4"/>',
  "sparkles": '<path d="M12 3l1.6 4.8L18.4 9.4l-4.8 1.6L12 15.8l-1.6-4.8L5.6 9.4l4.8-1.6L12 3z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z"/>',
  "shopping-bag": '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  "briefcase": '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18"/>',
  "home": '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V10z"/><path d="M9 22V12h6v10"/>',
  "droplet": '<path d="M12 2.7 6.3 8.4a8 8 0 1 0 11.4 0L12 2.7z"/>',
  "pepper": '<path d="M12 6c2.5 0 6 2 6 7 0 4.5-3 8-6 8-4 0-7-4-4-8-1-3 1.5-7 4-7z"/><path d="M12 6c0-2 1-3 3-3"/>',
  "package": '<path d="M16.5 9.4 7.5 4.2M21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.7z"/><path d="M3.3 7 12 12l8.7-5M12 22V12"/>',

  // UI / Quiz helpers
  "filter": '<polygon points="22 3 2 3 10 12.5 10 19 14 21 14 12.5 22 3"/>',
  "more-horizontal": '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  "x": '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  "check": '<polyline points="20 6 9 17 4 12"/>',
  "chevron-left": '<polyline points="15 18 9 12 15 6"/>',
  "chevron-right": '<polyline points="9 18 15 12 9 6"/>',
  "arrow-right": '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
  "plus": '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  "command": '<path d="M18 3a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3H6a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3V6a3 3 0 0 0-3-3 3 3 0 0 0-3 3 3 3 0 0 0 3 3h12a3 3 0 0 0 3-3 3 3 0 0 0-3-3z"/>',
  "help-circle": '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4"/><path d="M12 17h.01"/>',
  "rotate-ccw": '<polyline points="1 4 1 10 7 10"/><path d="M3.5 15a9 9 0 1 0 2.1-9.4L1 10"/>',
  "rocket": '<path d="M4.5 16.5c-1.5 1.3-2 5-2 5s3.7-.5 5-2a3 3 0 0 0-3-3z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.9A12.9 12.9 0 0 1 22 2c0 2.7-.8 7.5-6 11a22.4 22.4 0 0 1-4 2z"/><path d="M9 12H4s.5-3 2-4c1.6-1.1 5 0 5 0M12 15v5s3-.5 4-2c1.1-1.6 0-5 0-5"/>',
  "users": '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  "user": '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  "coins": '<circle cx="8" cy="8" r="5"/><path d="M18.1 10.4A5 5 0 1 1 10.4 18.1M7 6h1v4M16.7 13.9l.7.7-2.8 2.8"/>',
  "wallet": '<path d="M20 12V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-1"/><path d="M21 12h-5a2 2 0 0 0 0 4h5v-4z"/>',
  "clock-fast": '<circle cx="12" cy="12" r="8"/><polyline points="12 8 12 12 15 13.5"/><path d="M2 12h2M3.5 7.5 5 9"/>',
  "sofa": '<path d="M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3"/><path d="M2 11v5a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v2H6v-2a2 2 0 0 0-4 0z"/><path d="M4 18v2M20 18v2"/>',
};

export const DOMAIN_DEFAULT_ICON = {
  "Logic, Math & Computing": "cpu",
  "Puzzles & Games": "puzzle",
  "Sport & Fitness": "dumbbell",
  "Dance & Circus": "activity",
  "Outdoors & Nature": "trees",
  "Science": "microscope",
  "History, Language & Collecting": "scroll",
  "Making, Fixing & Craft": "wrench",
  "Art, Photo & Writing": "palette",
  "Music & Performance": "music",
  "Watching & Reading": "book-open",
  "Food & Drink": "utensils",
  "Home, Garden & Pets": "home",
};

export function getHobbyIconName(hobby) {
  return hobby?.icon && ICONS[hobby.icon] ? hobby.icon : (DOMAIN_DEFAULT_ICON[hobby?.domain] || "compass");
}

export function renderIcon(name, className = "") {
  const cls = className ? `ha-icon ${escapeHtml(className)}` : "ha-icon";
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.compass}</svg>`;
}

export function renderHobbyIconTile(hobby, sizeClass = "") {
  const cls = sizeClass ? `hobby-icon-tile ${escapeHtml(sizeClass)}` : "hobby-icon-tile";
  return `<span class="${cls}" style="--c:${domainColor(hobby?.domain)}" aria-hidden="true">${renderIcon(getHobbyIconName(hobby))}</span>`;
}

export function renderDomainIcon(domain, className = "") {
  return renderIcon(DOMAIN_DEFAULT_ICON[domain] || "compass", className);
}
