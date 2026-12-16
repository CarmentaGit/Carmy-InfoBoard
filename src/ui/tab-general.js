// Settings > General tab: mode, display, and the Advanced box.
// Big clickable cards instead of a dropdown, so beginners see what each mode does
import { applyHideSetting, refreshFromChat } from "../chat.js";
import { availableProfiles, savePrefs, saveLayout, getProfileService, fetchConnectionProfiles } from "../settings.js";
import { prefs, active } from "../state.js";
import { toggleRow, selectRow, sliderRow, textRow, advancedBox } from "./components.js";
import { updateGenerateButtonVisibility, applyPanelOpacity } from "./panel.js";
import { scopeBar } from "./scope-bar.js";
import { activateScope, getScopeInfo, isOnDemandForBot, setOnDemandForBot } from "../scope.js";
import { el } from "../utils.js";
import { MIN_PANEL_OPACITY } from "../constants.js";

function modeCards(win) {
  // With the per-bot On demand switch, the cards show (and change) the global board's mode
  const current = active.onDemandOverride ? prefs.pullMode : active.pullMode;
  const card = (value, icon, title, desc) => el("button", {
    type: "button",
    class: `ibs-mode-card ${current === value ? "active" : ""}`.trim(),
    "aria-pressed": String(current === value),
    onclick: () => {
      if (current === value) return;
      if (active.onDemandOverride) {
        prefs.pullMode = value;
        activateScope();
      } else {
        active.pullMode = value;
      }
      savePrefs();
      updateGenerateButtonVisibility();
      refreshFromChat();
      win.render();
    },
  }, [
    el("div", { class: "ibs-mode-card-icon" }, [icon]),
    el("div", { class: "ibs-mode-card-title" }, [title]),
    el("div", { class: "ibs-mode-card-desc" }, [desc]),
  ]);

  return el("div", { class: "ibs-mode-cards" }, [
    card("auto", "✨", "Automatic", "The bot writes the board in every reply. Easiest, nothing to click."),
    card("manual", "📥", "On demand", "You press 📥 to make a board. Can use a different, cheaper model."),
  ]);
}

// Section title with a small tag saying who the settings apply to
function groupTitle(text, who, highlight = false) {
  return el("div", { class: "ibs-group-title" }, [
    text,
    el("span", { class: `ibs-scope-tag ${highlight ? "custom" : ""}`.trim() }, [who]),
  ]);
}

// --- General tab UI ---
export function renderGeneralTab(win) {
  win.body.innerHTML = "";
  win.body.append(scopeBar(win));

  const form = el("div", { class: "ibs-form" });

  // ----- How boards are made (per bot on a custom board, shared on the global one) -----
  const scope = getScopeInfo();
  const botName = scope?.name || "this bot";
  const isCustom = !!active.scopeKey;
  const modeBox = el("div", { class: `ibs-section-box ${isCustom ? "custom" : ""}`.trim() });
  modeBox.append(
    groupTitle("How should boards be made?", isCustom ? `${botName} only` : "All bots on the global board", isCustom),
    modeCards(win),
  );

  if (isCustom) {
    modeBox.append(el("div", { class: "ibs-hint" }, [
      `${botName} has its own board, so this choice (and the model below) is saved just for ${botName}. Other bots keep their own.`
    ]));
  } else if (scope && prefs.pullMode !== "manual") {
    // Global board in Automatic mode: let this one bot opt out to On demand
    modeBox.append(toggleRow(`Except ${botName}: only when I press 📥`, isOnDemandForBot(), (v) => {
      setOnDemandForBot(v);
      updateGenerateButtonVisibility();
      refreshFromChat();
      win.render();
    }, `${botName} keeps the global fields and prompt but stops making boards on its own. Want different fields too? Use "Customize for ${botName}" at the top.`));
  }

  if (active.pullMode === "manual") {
    const hasService = !!getProfileService()?.sendRequest;
    const profileOptions = [
      { value: "", label: "Same as my chat (current connection)" },
      ...availableProfiles.map(p => ({ value: p.id, label: p.name })),
    ];
    // Keep a saved profile visible even if it was deleted, so the user notices
    if (active.manualProfileId && !availableProfiles.some(p => p.id === active.manualProfileId)) {
      profileOptions.push({ value: active.manualProfileId, label: "(missing profile)" });
    }

    const profileRow = selectRow("Model for the board", active.manualProfileId || "", profileOptions, (v) => {
      active.manualProfileId = v;
      savePrefs();
    });
    profileRow.append(el("button", {
      class: "ibs-link-btn",
      type: "button",
      title: "Reload the list of connection profiles",
      onclick: () => { fetchConnectionProfiles(); win.render(); },
    }, ["↻ refresh list"]));
    modeBox.append(profileRow);

    modeBox.append(el("div", { class: "ibs-hint" }, [
      !hasService
        ? "Your SillyTavern can't send to other profiles (update it, or enable the Connection Manager extension). Your chat's connection is used."
        : availableProfiles.length === 0
          ? "Tip: save a cheaper model as a Connection Profile in SillyTavern and it will show up here."
          : "Your chat keeps using its own connection; only the board uses this one."
    ]));
  }

  form.append(modeBox);

  // ----- Everyday options -----
  form.append(
    groupTitle("Display", "All bots"),

    toggleRow("Hide the board in chat", prefs.hideInChat, (v) => {
      prefs.hideInChat = v;
      savePrefs();
      applyHideSetting();
    }, "Show it only in this sidebar."),

    toggleRow("Highlight what changed", prefs.highlightChanges, (v) => {
      prefs.highlightChanges = v;
      savePrefs();
      refreshFromChat();
    }, "Values that changed since the last board glow."),

    toggleRow("Use my SillyTavern theme colors", prefs.useThemeColors, (v) => {
      prefs.useThemeColors = v;
      savePrefs();
      applyPanelOpacity();
    }, "Off keeps the dark glass look."),

    sliderRow("Panel opacity", prefs.panelOpacity, MIN_PANEL_OPACITY, 1, 0.01, (v) => {
      prefs.panelOpacity = v;
      savePrefs();
      applyPanelOpacity();
    }, `${Math.round(prefs.panelOpacity * 100)}%`),

    toggleRow("Blur the chat behind the panel", prefs.panelBlur !== false, (v) => {
      prefs.panelBlur = v;
      savePrefs();
      applyPanelOpacity();
    }, "Frosted glass look. Turn off if it looks smeared (some phones), or raise the opacity.")
  );

  // ----- Advanced (collapsed) -----
  const adv = [];
  if (active.pullMode === "auto") {
    adv.push(
      el("div", { class: "ibs-group-title" }, ["Automatic mode"]),
      toggleRow("Add the board instruction to replies", prefs.autoInjectPrompt, (v) => {
        prefs.autoInjectPrompt = v;
        savePrefs();
      }, "Turn off if you put the instruction in your preset yourself."),
      selectRow("Send the instruction as", prefs.injectRole, [
        { value: "system", label: "System message (recommended)" },
        { value: "user", label: "User message (try if the bot ignores it)" }
      ], (v) => {
        prefs.injectRole = v;
        savePrefs();
      }),
      selectRow("Where to put it", String(prefs.injectDepth ?? 0), [
        { value: "0", label: "After the last message (recommended)" },
        { value: "1", label: "Before the last message" },
        { value: "2", label: "2 messages up" },
        { value: "4", label: "4 messages up" },
      ], (v) => {
        prefs.injectDepth = parseInt(v, 10) || 0;
        savePrefs();
      })
    );
  } else {
    adv.push(
      el("div", { class: "ibs-group-title" }, ["On-demand mode"]),
      selectRow("Earlier boards to include", String(prefs.historyLimit), [
        { value: "all", label: "All (most consistent, costs more)" },
        { value: "20", label: "Last 20" },
        { value: "10", label: "Last 10 (recommended)" },
        { value: "5", label: "Last 5" },
        { value: "0", label: "None" }
      ], (v) => {
        prefs.historyLimit = v === "all" ? "all" : parseInt(v, 10);
        savePrefs();
      }),
      selectRow("Chat messages to include", String(prefs.manualContextMessages), [
        { value: "10", label: "Last 10" },
        { value: "20", label: "Last 20 (recommended)" },
        { value: "40", label: "Last 40" },
      ], (v) => {
        prefs.manualContextMessages = parseInt(v, 10) || 20;
        savePrefs();
      }),
      selectRow("Max reply length", String(prefs.manualMaxTokens || 0), [
        { value: "0", label: "Auto (recommended)" },
        { value: "600", label: "600 tokens (fast models)" },
        { value: "2000", label: "2000 tokens" },
        { value: "4000", label: "4000 tokens (heavy thinking models)" },
      ], (v) => {
        prefs.manualMaxTokens = parseInt(v, 10) || 0;
        savePrefs();
      })
    );
  }

  adv.push(
    el("div", { class: "ibs-group-title" }, ["Prompt & parsing"]),
    toggleRow("Only send the newest board to the model", prefs.keepOnlyLatestBoardInContext, (v) => {
      prefs.keepOnlyLatestBoardInContext = v;
      savePrefs();
    }, "Older boards are left out of the prompt (your chat isn't changed). Saves tokens."),
    toggleRow("Remove [brackets] around values", prefs.stripOuterBrackets, (v) => {
      prefs.stripOuterBrackets = v;
      savePrefs();
      refreshFromChat();
    }),
    textRow("Title for unknown fields", active.layout.extrasSectionTitle || "Extra", (v) => {
      active.layout.extrasSectionTitle = v || "Extra";
      saveLayout();
      refreshFromChat();
    }),
    toggleRow("Debug logging", prefs.debug, (v) => {
      prefs.debug = v;
      savePrefs();
    }, "Writes details to the browser console (F12). Handy for bug reports.")
  );

  adv.unshift(el("div", { class: "ibs-hint" }, ["Everything in here applies to all bots."]));
  form.append(advancedBox("Advanced settings", adv));
  win.body.append(form);
}
