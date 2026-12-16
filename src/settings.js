// Settings storage (ST extensionSettings), v1/v2 migration, and connection profiles.
import { MODULE_ID, VERSION, LEGACY_PREFS_KEY, LEGACY_LAYOUT_KEY, LEGACY_PROMPT_KEY, LEGACY_CACHE_KEY, LEGACY_MARKER, MIN_PANEL_OPACITY, DEFAULT_PREFS, DEFAULT_LAYOUT, DEFAULT_CUSTOM_PROMPT } from "./constants.js";
import { updateInjection } from "./generation.js";
import { log, getSTContext } from "./st.js";
import { prefs, setPrefs, active, activeBoardFields } from "./state.js";

export let availableProfiles = []; // [{ id, name }]

// Settings (stored in ST's extensionSettings, synced via the server)
export function readLegacyJSON(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function sanitizeLayout(layout) {
  let l = layout;
  if (!l || typeof l !== "object") l = structuredClone(DEFAULT_LAYOUT);
  if (!Array.isArray(l.sections)) l.sections = structuredClone(DEFAULT_LAYOUT.sections);
  if (typeof l.extrasSectionTitle !== "string") l.extrasSectionTitle = "Extra";
  l.sections = l.sections.filter(s => s && typeof s === "object");
  for (const s of l.sections) {
    if (!Array.isArray(s.fields)) s.fields = [];
  }
  return l;
}

export function stripLegacyMarker(text) {
  return String(text ?? "").split(LEGACY_MARKER).join("").trim();
}

export function loadSettings() {
  const ctx = getSTContext();
  const store = ctx?.extensionSettings;
  let s = store?.[MODULE_ID];

  if (!s || typeof s !== "object") {
    // First run on v2.1+: migrate whatever was in localStorage
    s = { version: VERSION, prefs: {}, layout: null, customPrompt: null };

    const legacyPrefs = readLegacyJSON(LEGACY_PREFS_KEY);
    if (legacyPrefs && typeof legacyPrefs === "object") s.prefs = legacyPrefs;

    const legacyLayout = readLegacyJSON(LEGACY_LAYOUT_KEY);
    if (legacyLayout) s.layout = legacyLayout;

    try {
      const legacyPrompt = localStorage.getItem(LEGACY_PROMPT_KEY);
      if (legacyPrompt) s.customPrompt = legacyPrompt;
    } catch {}

    // The per-character board cache is replaced by message metadata
    try { localStorage.removeItem(LEGACY_CACHE_KEY); } catch {}

    if (store) store[MODULE_ID] = s;
  }

  s.prefs = Object.assign({}, DEFAULT_PREFS, s.prefs || {});

  // 2.1.0 saved 600 as its default max tokens, which starves reasoning models
  if (s.version === "2.1.0" && s.prefs.manualMaxTokens === 600) s.prefs.manualMaxTokens = 0;

  // v2.0 stored the manual profile by display name. Map it to an id later
  // (once profiles are loaded) and drop the old field.
  if (typeof s.prefs.manualProfile === "string") {
    s.prefs._legacyProfileName = s.prefs.manualProfile;
    delete s.prefs.manualProfile;
  }

  // An (almost) invisible panel is never what anyone wants
  const op = Number(s.prefs.panelOpacity);
  s.prefs.panelOpacity = Number.isFinite(op) ? Math.min(1, Math.max(MIN_PANEL_OPACITY, op)) : DEFAULT_PREFS.panelOpacity;

  // historyLimit used to be saved as a string sometimes
  if (s.prefs.historyLimit !== "all") {
    const n = parseInt(s.prefs.historyLimit, 10);
    s.prefs.historyLimit = Number.isFinite(n) && n >= 0 ? n : DEFAULT_PREFS.historyLimit;
  }

  s.layout = sanitizeLayout(s.layout);
  s.customPrompt = s.customPrompt ? stripLegacyMarker(s.customPrompt) : DEFAULT_CUSTOM_PROMPT;
  s.version = VERSION;

  setPrefs(s.prefs);
  if (!s.perBot || typeof s.perBot !== "object") s.perBot = {};

  active.layout = s.layout;
  active.customPrompt = s.customPrompt;
  active.promptMode = s.prefs.promptMode;
  active.pullMode = s.prefs.pullMode;
  active.manualProfileId = s.prefs.manualProfileId || "";

  persistSettings();
}

export function persistSettings() {
  const ctx = getSTContext();
  if (!ctx?.extensionSettings) return;
  const s = ctx.extensionSettings[MODULE_ID] || (ctx.extensionSettings[MODULE_ID] = {});
  s.prefs = prefs;
  s.perBot = s.perBot || {};
  if (active.scopeKey && s.perBot[active.scopeKey]) {
    Object.assign(s.perBot[active.scopeKey], activeBoardFields());
  } else {
    s.layout = active.layout;
    s.customPrompt = active.customPrompt;
    prefs.promptMode = active.promptMode;
    if (!active.onDemandOverride) prefs.pullMode = active.pullMode;
    prefs.manualProfileId = active.manualProfileId;
  }
  s.version = VERSION;
  ctx.saveSettingsDebounced?.();
}

export function savePrefs() {
  persistSettings();
  updateInjection();
}

export function saveLayout() {
  persistSettings();
  updateInjection();
}

export function savePrompt() {
  persistSettings();
  updateInjection();
}

// Connection profiles (Manual mode)
export function getProfileService() {
  return getSTContext()?.ConnectionManagerRequestService || null;
}

export function fetchConnectionProfiles() {
  const svc = getProfileService();
  let list = [];
  try {
    if (svc?.getSupportedProfiles) {
      list = svc.getSupportedProfiles().map(p => ({ id: p.id, name: p.name || p.id }));
    }
  } catch (e) {
    // Connection Manager extension disabled
    log("Could not list profiles:", e?.message || e);
  }
  availableProfiles = list;

  // One-time migration from v2.0 (profile stored by name)
  if (prefs._legacyProfileName !== undefined) {
    const target = String(prefs._legacyProfileName).trim().toLowerCase();
    const match = target ? list.find(p => p.name.trim().toLowerCase() === target) : null;
    if (match) {
      prefs.manualProfileId = match.id;
      if (!active.scopeKey) active.manualProfileId = match.id;
    }
    if (match || !target || list.length > 0) {
      delete prefs._legacyProfileName;
      persistSettings();
    }
  }

  log("Profiles:", list);
  return list;
}

export function getProfileName(id) {
  return availableProfiles.find(p => p.id === id)?.name || "";
}
