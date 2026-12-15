// The settings window.
import { applyHideSetting, refreshFromChat } from "../chat.js";
import { VERSION, DEFAULT_PREFS, DEFAULT_LAYOUT, DEFAULT_CUSTOM_PROMPT } from "../constants.js";
import { updateInjection } from "../generation.js";
import { persistSettings, saveLayout, fetchConnectionProfiles } from "../settings.js";
import { popupConfirm } from "../st.js";
import { prefs, active } from "../state.js";
import { root, updateGenerateButtonVisibility, applyPanelOpacity } from "./panel.js";
import { renderFieldsTab } from "./tab-fields.js";
import { renderGeneralTab } from "./tab-general.js";
import { renderPromptTab } from "./tab-prompt.js";
import { el, safeClone } from "../utils.js";

export let settingsModal = null;

// Settings modal (visual editor)
export function closeSettings() {
  if (settingsModal) {
    settingsModal._ibsCleanup?.();
    settingsModal.remove();
    settingsModal = null;
  }
}

export function openSettings(e) {
  e?.stopPropagation?.();
  e?.preventDefault?.();
  if (settingsModal) return;

  // Fetch profiles when opening settings
  fetchConnectionProfiles();

  const overlay = el("div", { class: "ibs-modal-overlay", onclick: closeSettings });
  const modal = el("div", { class: "ibs-modal", onclick: (ev) => ev.stopPropagation() });

  const header = el("div", { class: "ibs-modal-header" }, [
    el("div", { class: "ibs-modal-heading" }, [
      el("div", { class: "ibs-modal-title" }, ["InfoBoard Settings"]),
      el("div", { class: "ibs-modal-sub" }, [`v${VERSION}`]),
    ]),
    el("button", { class: "ibs-mini ibs-modal-close", title: "Close (Esc)", "aria-label": "Close settings", onclick: closeSettings }, ["✕"]),
  ]);

  const tabs = el("div", { class: "ibs-tabs" });
  const tabBtns = {
    general: el("button", { class: "ibs-tab active", title: "Mode, display and advanced options" }, ["⚙ General"]),
    layout: el("button", { class: "ibs-tab", title: "Which fields the board has and how they look" }, ["▦ Fields"]),
    prompt: el("button", { class: "ibs-tab", title: "The instruction sent to the model" }, ["✎ Prompt"]),
  };
  Object.values(tabBtns).forEach(b => tabs.append(b));

  const body = el("div", { class: "ibs-modal-body" });
  const footer = el("div", { class: "ibs-modal-footer" });
  footer.append(
    el("button", { class: "ibs-btn", onclick: async () => {
      const ok = await popupConfirm("Reset all InfoBoard settings to their defaults? Your current layout and prompt will be replaced.");
      if (ok) resetAll();
    } }, ["Reset to defaults"]),
    el("button", { class: "ibs-btn primary", onclick: closeSettings }, ["Close"])
  );

  modal.append(header, tabs, body, footer);
  overlay.append(modal);
  
  settingsModal = overlay;
  
  document.body.append(overlay);
  
  // Esc closes the settings (ignored while an ST popup is open on top)
  const onKey = (ev) => {
    if (ev.key !== "Escape" || document.querySelector("dialog[open]")) return;
    closeSettings();
  };
  document.addEventListener("keydown", onKey);
  root?.classList.add("ibs-settings-open");
  overlay._ibsCleanup = () => {
    document.removeEventListener("keydown", onKey);
    root?.classList.remove("ibs-settings-open");
  };

  settingsModal = overlay;

  let activeTab = "general";

  if (!active.layout.sections || active.layout.sections.length === 0) {
    active.layout.sections = safeClone(DEFAULT_LAYOUT.sections);
    saveLayout();
  }

  function setTab(name) {
    activeTab = name;
    for (const [k, b] of Object.entries(tabBtns)) b.classList.toggle("active", k === name);
    renderTab();
  }

  tabBtns.general.onclick = () => setTab("general");
  tabBtns.layout.onclick = () => setTab("layout");
  tabBtns.prompt.onclick = () => setTab("prompt");

  function resetAll() {
    active.layout = safeClone(DEFAULT_LAYOUT);
    active.customPrompt = DEFAULT_CUSTOM_PROMPT;
    Object.assign(prefs, DEFAULT_PREFS);
    active.promptMode = DEFAULT_PREFS.promptMode;
    active.pullMode = DEFAULT_PREFS.pullMode;
    active.manualProfileId = "";
    persistSettings();
    updateInjection();
    applyPanelOpacity();
    applyHideSetting();
    refreshFromChat();
    updateGenerateButtonVisibility();
    renderTab();
  }

  const win = {
    body,
    selectedCategoryIndex: 0,
    render: () => renderTab(),
  };

  function renderTab() {
    if (activeTab === "general") renderGeneralTab(win);
    else if (activeTab === "layout") renderFieldsTab(win);
    else renderPromptTab(win);
  }

  renderTab();
}
