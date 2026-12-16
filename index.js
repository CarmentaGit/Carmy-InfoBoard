// InfoBoard Sidebar for SillyTavern: entry point. Loaded by ST as an ES module.
import { markAllBoardsInChat, applyHideSetting, refreshFromChat, installEventHooks } from "./src/chat.js";
import { registerMacros, registerSlashCommands } from "./src/commands.js";
import { VERSION } from "./src/constants.js";
import { updateInjection } from "./src/generation.js";
import { activateScope } from "./src/scope.js";
import { loadSettings, fetchConnectionProfiles } from "./src/settings.js";
import { getSTContext } from "./src/st.js";
import { active } from "./src/state.js";
import { buildUI, watchPanelBounds } from "./src/ui/panel.js";

let booted = false;

function boot() {
  if (booted) return;
  booted = true;

  loadSettings();
  fetchConnectionProfiles();
  activateScope();

  buildUI();
  watchPanelBounds();
  applyHideSetting();
  installEventHooks();
  registerMacros();
  registerSlashCommands();
  updateInjection();

  markAllBoardsInChat();
  refreshFromChat();

  console.log(`[IBS] InfoBoard Sidebar v${VERSION} loaded. Mode:`, active.pullMode);
}

// Wait for ST to finish loading settings. APP_READY fires immediately for late listeners.
function start() {
  const ctx = getSTContext();
  const et = ctx?.eventTypes || ctx?.event_types;
  if (ctx?.eventSource && et?.APP_READY) {
    ctx.eventSource.on(et.APP_READY, boot);
  } else {
    boot();
  }
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
