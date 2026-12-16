// Per-bot boards: which board applies to the current chat, parking, and character cards.
import { MODULE_ID, VERSION, DEFAULT_CUSTOM_PROMPT, CARD_KEY } from "./constants.js";
import { updateInjection } from "./generation.js";
import { sanitizeLayout, stripLegacyMarker, persistSettings } from "./settings.js";
import { getSTContext, showToast } from "./st.js";
import { prefs, active } from "./state.js";
import { updateGenerateButtonVisibility } from "./ui/panel.js";
import { safeClone, debounce } from "./utils.js";

// ----- Per-bot boards -----
// Key for the current chat: one per character (by avatar file, survives renames) or per group
export function getScopeInfo() {
  const ctx = getSTContext();
  if (!ctx) return null;
  if (ctx.groupId) {
    const g = (ctx.groups || []).find(x => String(x.id) === String(ctx.groupId));
    return { key: `group:${ctx.groupId}`, name: g?.name || "this group" };
  }
  const ch = ctx.characterId !== undefined ? ctx.characters?.[ctx.characterId] : null;
  if (ch?.avatar) return { key: `char:${ch.avatar}`, name: ch.name || "this character" };
  return null;
}

export function getSettingsStore() {
  return getSTContext()?.extensionSettings?.[MODULE_ID] || null;
}

export function getCurrentCharacter() {
  const ctx = getSTContext();
  if (!ctx || ctx.groupId || ctx.characterId === undefined) return null;
  return ctx.characters?.[ctx.characterId] || null;
}

// A board that came inside the character card (data.extensions.infoboard_sidebar)
export function getCardBoard() {
  const raw = getCurrentCharacter()?.data?.extensions?.[CARD_KEY];
  if (!raw || typeof raw !== "object" || !raw.layout) return null;
  return raw;
}

export function configFromCard(card, name) {
  return {
    name,
    layout: sanitizeLayout(safeClone(card.layout)),
    customPrompt: typeof card.customPrompt === "string" ? card.customPrompt : DEFAULT_CUSTOM_PROMPT,
    promptMode: card.promptMode === "custom" ? "custom" : "schema",
    pullMode: card.pullMode === "manual" ? "manual" : "auto",
    manualProfileId: "", // profiles are local to each user; default to the current connection
    fromCard: true,
    createdAt: Date.now(),
  };
}

// Load the settings that apply to the current chat (per-bot if it has its own board, else global)
export function activateScope() {
  const s = getSettingsStore();
  if (!s) return;
  s.perBot = s.perBot || {};
  const scope = getScopeInfo();
  let cfg = scope ? s.perBot[scope.key] : null;

  // First time we see a character whose card carries a board: use it
  // (an entry that only holds the On demand switch doesn't count as "seen")
  if (scope && (!cfg || (!cfg.layout && !cfg.useGlobal))) {
    const card = getCardBoard();
    if (card) {
      cfg = s.perBot[scope.key] = Object.assign(configFromCard(card, scope.name), cfg?.onDemand ? { onDemand: true } : {});
      ctxSaveSoon();
      showToast(`Using the InfoBoard that came with ${scope.name}'s card.`, "info");
    }
  }

  active.onDemandOverride = false;
  if (cfg && cfg.layout && !cfg.useGlobal) {
    cfg.layout = sanitizeLayout(cfg.layout);
    cfg.customPrompt = cfg.customPrompt ? stripLegacyMarker(cfg.customPrompt) : DEFAULT_CUSTOM_PROMPT;
    cfg.promptMode = cfg.promptMode === "custom" ? "custom" : "schema";
    cfg.pullMode = cfg.pullMode === "manual" ? "manual" : "auto";
    cfg.manualProfileId = typeof cfg.manualProfileId === "string" ? cfg.manualProfileId : "";
    if (scope.name) cfg.name = scope.name;
    active.scopeKey = scope.key;
    active.layout = cfg.layout;
    active.customPrompt = cfg.customPrompt;
    active.promptMode = cfg.promptMode;
    active.pullMode = cfg.pullMode;
    active.manualProfileId = cfg.manualProfileId;
  } else {
    active.scopeKey = null;
    active.layout = s.layout = sanitizeLayout(s.layout);
    active.customPrompt = s.customPrompt || DEFAULT_CUSTOM_PROMPT;
    active.promptMode = prefs.promptMode || "schema";
    active.pullMode = prefs.pullMode === "manual" ? "manual" : "auto";
    active.manualProfileId = prefs.manualProfileId || "";
    // Global board, but this bot only gets boards when you press 📥
    if (cfg?.onDemand && active.pullMode !== "manual") {
      active.onDemandOverride = true;
      active.pullMode = "manual";
    }
  }
  updateGenerateButtonVisibility?.();
}

export const ctxSaveSoon = debounce(() => getSTContext()?.saveSettingsDebounced?.(), 50);

// Give the current bot its own board, starting as a copy of what it uses now
// A custom board that was switched off with "Use global" (kept so it can come back)
export function getParkedConfig() {
  const s = getSettingsStore();
  const scope = getScopeInfo();
  const cfg = scope ? s?.perBot?.[scope.key] : null;
  return cfg && cfg.useGlobal && cfg.layout ? cfg : null;
}

export function createPerBotConfig() {
  const s = getSettingsStore();
  const scope = getScopeInfo();
  if (!s || !scope) return false;
  s.perBot = s.perBot || {};

  // Switching back: restore the board exactly as it was
  const parked = getParkedConfig();
  if (parked) {
    delete parked.useGlobal;
    activateScope();
    persistSettings();
    updateInjection();
    return true;
  }

  s.perBot[scope.key] = {
    name: scope.name,
    layout: safeClone(active.layout),
    customPrompt: active.customPrompt,
    promptMode: active.promptMode,
    pullMode: active.pullMode,
    manualProfileId: "", // per-bot default: current connection
    createdAt: Date.now(),
    ...(s.perBot[scope.key]?.onDemand ? { onDemand: true } : {}),
  };
  activateScope();
  persistSettings();
  updateInjection();
  return true;
}

// Back to the global board. The custom board is kept ("parked") so it can come back later,
// and a card's board isn't re-imported while this bot is on global.
export function removePerBotConfig() {
  const s = getSettingsStore();
  const scope = getScopeInfo();
  if (!s || !scope) return false;
  const cfg = s.perBot[scope.key];
  if (cfg) cfg.useGlobal = true;
  else s.perBot[scope.key] = { name: scope.name, useGlobal: true };
  activateScope();
  persistSettings();
  updateInjection();
  return true;
}

export function deleteParkedConfig() {
  const s = getSettingsStore();
  const scope = getScopeInfo();
  if (!s || !scope || !getParkedConfig()) return false;
  const onDemand = s.perBot[scope.key]?.onDemand ? { onDemand: true } : {};
  if (getCardBoard()) s.perBot[scope.key] = { name: scope.name, useGlobal: true, ...onDemand };
  else if (onDemand.onDemand) s.perBot[scope.key] = { name: scope.name, ...onDemand };
  else delete s.perBot[scope.key];
  persistSettings();
  return true;
}

export async function saveBoardToCard() {
  const ctx = getSTContext();
  if (!ctx?.writeExtensionField || getCurrentCharacter() === null) {
    showToast("Saving into the card needs a single-character chat and a newer SillyTavern.", "warning");
    return false;
  }
  const payload = {
    version: VERSION,
    layout: safeClone(active.layout),
    promptMode: active.promptMode,
    customPrompt: active.customPrompt,
    pullMode: active.pullMode,
  };
  await ctx.writeExtensionField(ctx.characterId, CARD_KEY, payload);
  return true;
}

export function loadBoardFromCard() {
  const s = getSettingsStore();
  const scope = getScopeInfo();
  const card = getCardBoard();
  if (!s || !scope || !card) return false;
  s.perBot[scope.key] = configFromCard(card, scope.name);
  activateScope();
  persistSettings();
  updateInjection();
  return true;
}

// While on the global board: make this one bot On demand (📥) instead of automatic
export function isOnDemandForBot() {
  const scope = getScopeInfo();
  return !!(scope && getSettingsStore()?.perBot?.[scope.key]?.onDemand);
}

export function setOnDemandForBot(on) {
  const s = getSettingsStore();
  const scope = getScopeInfo();
  if (!s || !scope) return false;
  s.perBot = s.perBot || {};
  const cfg = s.perBot[scope.key];
  if (on) {
    if (cfg) cfg.onDemand = true;
    else s.perBot[scope.key] = { name: scope.name, onDemand: true };
  } else if (cfg) {
    delete cfg.onDemand;
    // Nothing else stored for this bot: drop the entry
    if (!cfg.layout && !cfg.useGlobal) delete s.perBot[scope.key];
  }
  activateScope();
  persistSettings();
  updateInjection();
  return true;
}
