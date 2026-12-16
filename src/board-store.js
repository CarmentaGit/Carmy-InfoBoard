// Boards saved on chat messages (one per message and swipe).
import { extractBoardFromText } from "./parser.js";
import { getProfileName } from "./settings.js";
import { getSTContext } from "./st.js";
import { active } from "./state.js";

// Message metadata (one board per message, per swipe)
export function currentSwipeId(msg) {
  return Number.isInteger(msg?.swipe_id) ? msg.swipe_id : 0;
}

// The board that belongs to the message's *current* swipe, if any.
export function getStoredBoard(msg) {
  const ib = msg?.extra?.infoboard;
  if (!ib?.data) return null;
  // Boards saved by v2.0 have no swipeId; trust them for swipe 0 only
  const sid = Number.isInteger(ib.swipeId) ? ib.swipeId : 0;
  return sid === currentSwipeId(msg) ? ib : null;
}

export function storeBoardOnMessage(index, data, source) {
  const ctx = getSTContext();
  const msg = ctx?.chat?.[index];
  if (!msg || msg.is_user) return false;

  const prev = getStoredBoard(msg);
  if (prev && JSON.stringify(prev.data) === JSON.stringify(data)) return false; // unchanged

  msg.extra = msg.extra || {};
  msg.extra.infoboard = {
    data,
    swipeId: currentSwipeId(msg),
    source, // "reply" | "manual"
    generatedAt: Date.now(),
    profile: source === "manual" ? (getProfileName(active.manualProfileId) || "current") : undefined,
  };
  return true;
}

// Look at one message: parse the board from its text, or fall back to stored metadata.
// Returns { data } or null. Saves metadata when the text board changed.
export function resolveBoardForMessage(index) {
  const ctx = getSTContext();
  const msg = ctx?.chat?.[index];
  if (!msg || msg.is_user || msg.is_system) return { board: null, changed: false };

  const stored = getStoredBoard(msg);
  // A board made with 📥 for this swipe beats a board written in the message text.
  // (Some presets make the bot write a board even in On demand mode; that one is older.)
  if (stored?.source === "manual") return { board: stored.data, changed: false };

  const fromText = extractBoardFromText(msg.mes);
  if (fromText) {
    const changed = storeBoardOnMessage(index, fromText.data, "reply");
    return { board: fromText.data, changed };
  }

  // A "reply" board whose text is gone (message edited) is stale
  if (stored && stored.source !== "reply") return { board: stored.data, changed: false };
  return { board: null, changed: false };
}

export function getStoredBoardsFromChat() {
  const ctx = getSTContext();
  if (!ctx?.chat) return [];
  const boards = [];
  ctx.chat.forEach((msg, i) => {
    if (msg?.is_user) return;
    const b = getStoredBoard(msg);
    if (b) boards.push({ index: i, data: b.data });
  });
  return boards;
}

export function getLastBotMessageIndex() {
  const ctx = getSTContext();
  if (!ctx?.chat) return -1;
  for (let i = ctx.chat.length - 1; i >= 0; i--) {
    const m = ctx.chat[i];
    if (!m.is_user && !m.is_system) return i;
  }
  return -1;
}
