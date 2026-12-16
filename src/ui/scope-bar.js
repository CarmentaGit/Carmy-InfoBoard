// "Global board / Custom board for X" bar shown at the top of every settings tab.
// --- Layout tab UI (visual editor) ---
// "Global board" / "Custom board for Qi Wen" bar shown at the top of every tab
import { refreshFromChat } from "../chat.js";
import { getScopeInfo, getCurrentCharacter, getCardBoard, getParkedConfig, createPerBotConfig, removePerBotConfig, deleteParkedConfig, saveBoardToCard, loadBoardFromCard } from "../scope.js";
import { popupConfirm, showToast } from "../st.js";
import { active } from "../state.js";
import { el } from "../utils.js";

export function scopeBar(win) {
  const scope = getScopeInfo();
  const isCustom = !!active.scopeKey;
  const parked = !isCustom ? getParkedConfig() : null;
  const isChar = !!getCurrentCharacter();
  const hasCard = !!getCardBoard();
  const bar = el("div", { class: `ibs-scope-bar ${isCustom ? "custom" : ""}`.trim() });

  const text = el("div", { class: "ibs-scope-text" }, [
    el("div", { class: "ibs-scope-title" }, [isCustom ? `Custom board for ${scope?.name || "this bot"}` : "Global board"]),
    el("div", { class: "ibs-hint" }, [
      isCustom
        ? `Only ${scope?.name || "this bot"} uses these fields, prompt and mode.`
        : parked
          ? `${scope?.name || "This bot"} is using the global board. Its custom board is saved for later.`
          : `Shared by every bot that doesn't have its own. Customize it to give ${scope?.name || "this bot"} its own fields, prompt and mode.`
    ]),
  ]);

  const buttons = el("div", { class: "ibs-scope-actions" });

  if (scope && !isCustom && parked) {
    buttons.append(el("button", { class: "ibs-btn primary", title: "Switch back to the custom board you made before", onclick: () => {
      createPerBotConfig();
      refreshFromChat();
      showToast(`Back to ${scope.name}'s custom board.`, "success");
      win.render();
    } }, [`Use ${scope.name}'s board`]));
    buttons.append(el("button", { class: "ibs-btn danger", title: "Delete the saved custom board for good", onclick: async () => {
      const ok = await popupConfirm(`Delete ${scope.name}'s saved custom board for good?`);
      if (!ok) return;
      deleteParkedConfig();
      win.render();
    } }, ["Delete it"]));
  } else if (scope && !isCustom) {
    buttons.append(el("button", { class: "ibs-btn primary", title: `Give ${scope.name} its own fields, prompt, mode and model`, onclick: () => {
      createPerBotConfig();
      refreshFromChat();
      showToast(`${scope.name} now has its own InfoBoard (copied from global).`, "success");
      win.render();
    } }, [`Customize for ${scope.name}`]));
  }

  if (isCustom && isChar) {
    buttons.append(el("button", { class: "ibs-btn", title: "Store this board inside the character card, so it comes along when you share the bot", onclick: async () => {
      const ok = await popupConfirm(`Save this InfoBoard into ${scope?.name || "the character"}'s card? Anyone you share the card with gets it too (your connection profile isn't included).`);
      if (!ok) return;
      if (await saveBoardToCard()) showToast("Saved into the character card.", "success");
      win.render();
    } }, [hasCard ? "Update card" : "Save to card"]));
  }

  if (hasCard && isChar) {
    buttons.append(el("button", { class: "ibs-btn", title: "Replace this bot's board with the one stored in its card", onclick: async () => {
      if (isCustom) {
        const ok = await popupConfirm("Replace this bot's board with the version stored in its card?");
        if (!ok) return;
      }
      loadBoardFromCard();
      refreshFromChat();
      showToast("Loaded the board from the character card.", "success");
      win.render();
    } }, ["Load from card"]));
  }

  if (isCustom) {
    buttons.append(el("button", { class: "ibs-btn danger", onclick: async () => {
      const ok = await popupConfirm(`Switch ${scope?.name || "this bot"} to the global board? Its custom board is kept, so you can switch back any time.`);
      if (!ok) return;
      removePerBotConfig();
      refreshFromChat();
      win.render();
    } }, ["Use global"]));
  }

  bar.append(text, buttons);
  return bar;
}
