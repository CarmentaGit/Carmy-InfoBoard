// Reading the current board from chat, hiding boards in chat, and ST event hooks.
import { resolveBoardForMessage } from "./board-store.js";
import { updateInjection } from "./generation.js";
import { looksLikeInfoBoard } from "./parser.js";
import { activateScope } from "./scope.js";
import { fetchConnectionProfiles } from "./settings.js";
import { log, getSTContext } from "./st.js";
import { prefs, view } from "./state.js";
import { updateSubtitle, renderBoard } from "./ui/panel.js";
import { debounce } from "./utils.js";

// Chat: find the current board + hide boards in chat
export const HIDDEN_CLASS = "ibs-board-in-chat";

// Tag rendered board code blocks inside one message element (CSS hides them
// when body has .ibs-hide-boards, so toggling the setting is instant).
export function markBoardsInMessageElement(mesEl) {
  if (!mesEl) return;
  for (const code of mesEl.querySelectorAll(".mes_text pre code, .mes_text code")) {
    const pre = code.closest("pre") || code;
    if (pre.classList.contains(HIDDEN_CLASS)) continue;
    if (looksLikeInfoBoard(code.textContent || "")) pre.classList.add(HIDDEN_CLASS);
  }
}

export function markBoardsInMessage(index) {
  markBoardsInMessageElement(document.querySelector(`#chat .mes[mesid="${index}"]`));
}

export function markAllBoardsInChat() {
  for (const mesEl of document.querySelectorAll("#chat .mes")) markBoardsInMessageElement(mesEl);
}

export function applyHideSetting() {
  document.body.classList.toggle("ibs-hide-boards", !!prefs.hideInChat);
}

// Walk back from the newest message to the most recent one that has a board
// (in its text for the current swipe, or generated in Manual mode).
export function refreshFromChat() {
  const ctx = getSTContext();
  if (!ctx?.chat) {
    renderBoard(null);
    return;
  }

  let found = null;
  let foundIndex = -1;
  let prevFound = null;
  let needsSave = false;
  for (let i = ctx.chat.length - 1; i >= 0; i--) {
    const { board, changed } = resolveBoardForMessage(i);
    if (changed) needsSave = true;
    if (!board) continue;
    if (!found) { found = board; foundIndex = i; continue; }
    prevFound = board;
    break;
  }

  if (needsSave) ctx.saveChat?.();

  if (found) view.lastDetectedKeys = Object.keys(found).sort((a, b) => a.localeCompare(b));
  view.shownBoardIndex = foundIndex;
  renderBoard(found, prevFound);
  updateSubtitle();
}

export const refreshSoon = debounce(() => refreshFromChat(), 120);

export function installEventHooks() {
  const ctx = getSTContext();
  const es = ctx?.eventSource;
  const et = ctx?.eventTypes || ctx?.event_types;
  if (!es || !et) {
    console.warn("[IBS] SillyTavern events not available; the board will only refresh with ↻");
    return;
  }

  const onMessage = (id) => {
    const idx = Number(id);
    if (Number.isInteger(idx)) markBoardsInMessage(idx);
    else markAllBoardsInChat();
    refreshSoon();
  };

  // New/changed messages
  for (const evt of [et.CHARACTER_MESSAGE_RENDERED, et.MESSAGE_EDITED, et.MESSAGE_UPDATED, et.MESSAGE_SWIPED]) {
    if (evt) es.on(evt, onMessage);
  }

  // The swipe/edit events can fire before the DOM is re-rendered; check again after
  if (et.MESSAGE_SWIPED) es.on(et.MESSAGE_SWIPED, (id) => setTimeout(() => onMessage(id), 300));

  // Deleted messages: the board may now come from an earlier message
  if (et.MESSAGE_DELETED) es.on(et.MESSAGE_DELETED, () => refreshSoon());

  // Chat switched or older messages loaded
  for (const evt of [et.CHAT_CHANGED, et.MORE_MESSAGES_LOADED]) {
    if (!evt) continue;
    es.on(evt, () => {
      setTimeout(() => {
        activateScope();
        markAllBoardsInChat();
        updateInjection();
        refreshFromChat();
      }, 50);
    });
  }

  // Profiles created/renamed/deleted
  for (const evt of [et.CONNECTION_PROFILE_CREATED, et.CONNECTION_PROFILE_UPDATED, et.CONNECTION_PROFILE_DELETED]) {
    if (evt) es.on(evt, () => fetchConnectionProfiles());
  }

  log("Hooked into ST events");
}
