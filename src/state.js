// Shared runtime state: prefs, the board settings in effect, and what the sidebar shows.
import { DEFAULT_PREFS, DEFAULT_LAYOUT, DEFAULT_CUSTOM_PROMPT } from "./constants.js";

// Global preferences. Points into extensionSettings[MODULE_ID].prefs once settings are loaded.
export let prefs = { ...DEFAULT_PREFS };

export function setPrefs(next) {
  prefs = next;
}

// The board settings in effect for the current chat. activateScope() fills this
// from the global settings or from the bot's own board (settings.perBot[scopeKey]).
export const active = {
  onDemandOverride: false, // global board, but this bot is switched to On demand (perBot[key].onDemand)
  scopeKey: null,          // null = global board, else "char:<avatar>" / "group:<id>"
  layout: structuredClone(DEFAULT_LAYOUT),
  customPrompt: DEFAULT_CUSTOM_PROMPT,
  promptMode: DEFAULT_PREFS.promptMode,
  pullMode: DEFAULT_PREFS.pullMode,
  manualProfileId: DEFAULT_PREFS.manualProfileId,
};

// What the sidebar is showing right now
export const view = {
  currentBoard: null,     // board data shown (also used by macros / slash commands)
  previousBoard: null,    // the board before it, for "what changed" highlights
  shownBoardIndex: -1,    // chat index of the message the board belongs to
  lastDetectedKeys: [],   // keys of the latest board, offered in the Fields tab
};

// The per-bot part of `active`, as stored in settings.perBot[key]
export function activeBoardFields() {
  return {
    layout: active.layout,
    customPrompt: active.customPrompt,
    promptMode: active.promptMode,
    pullMode: active.pullMode,
    manualProfileId: active.manualProfileId,
  };
}
