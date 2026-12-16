// Building the prompts: board template, Auto-mode instruction, Manual-mode request.
import { getStoredBoardsFromChat, getLastBotMessageIndex } from "./board-store.js";
import { stripBoardsFromText } from "./parser.js";
import { stripLegacyMarker } from "./settings.js";
import { getSTContext } from "./st.js";
import { prefs, active } from "./state.js";

// Chat participants (for the "describe the character, not the user" note)
export function getChatParticipants() {
  const info = { userName: "", charName: "", charNames: [], isGroup: false };
  try {
    const ctx = getSTContext();
    if (!ctx) return info;

    info.userName = ctx.name1 || "";
    info.charName = ctx.name2 || "";

    if (ctx.groupId) {
      info.isGroup = true;
      const group = (ctx.groups || []).find(g => String(g.id) === String(ctx.groupId));
      const disabled = new Set(group?.disabled_members || []);
      for (const avatar of group?.members || []) {
        if (disabled.has(avatar)) continue;
        const ch = (ctx.characters || []).find(c => c.avatar === avatar);
        if (ch?.name && !info.charNames.includes(ch.name)) info.charNames.push(ch.name);
      }
      if (info.charNames.length === 0 && info.charName) info.charNames.push(info.charName);
    } else if (!info.charName && ctx.characterId !== undefined) {
      info.charName = ctx.characters?.[ctx.characterId]?.name || "";
    }
  } catch {}
  return info;
}

export function buildPerspectiveNote() {
  const p = getChatParticipants();
  const notUser = `NOT the user${p.userName ? ` (${p.userName})` : ""}`;
  if (p.isGroup && p.charNames.length > 0) {
    return `This is a group chat with characters: ${p.charNames.join(", ")}. The info board must describe the CHARACTER(S), ${notUser}. Track the characters' states, emotions, and actions.`;
  }
  if (p.charName) {
    return `The info board must describe the CHARACTER (${p.charName}), ${notUser}. Track ${p.charName}'s state, emotions, and actions.`;
  }
  return "";
}

// Prompt building
export function buildBoardTemplate() {
  const keysInOrder = [];
  const keyToField = new Map();

  for (const sec of active.layout.sections || []) {
    for (const f of sec.fields || []) {
      if (!f?.key) continue;
      const k = String(f.key).trim();
      if (!k) continue;
      if (!keysInOrder.includes(k)) keysInOrder.push(k);
      keyToField.set(k, f);
    }
  }

  const lines = keysInOrder.length
    ? keysInOrder.map(k => {
        const field = keyToField.get(k) || {};
        const disp = field.display || "text";
        const amount = field.barFormat === "ratio"
          ? (Number(field.barMax) > 0 ? `[current]/${Number(field.barMax)}` : "[current]/[max]")
          : "[%]";
        if (disp === "bar_only") return `${k}: ${amount}`;
        if (disp === "bar_text") return `${k}: ${amount} - [...]`;
        return `${k}: [...]`;
      }).join("\n")
    : [
        "Posture: [...]",
        "Clothes: [...]",
        "Affinity: [...]",
        "Mood: [...]",
        "Emoji: [...]",
        "Thought: [...]",
        "Arousal: [%] - [...]",
        "Location: [...]",
        "Timezone: [...]",
        "Objective: [...]",
      ].join("\n");

  return `<info_board>\n\`\`\`\n${lines}\n\`\`\`\n</info_board>`;
}

// Auto mode: the instruction added to normal generations
export function getEffectiveInjectionPrompt() {
  if (active.promptMode === "custom") return stripLegacyMarker(active.customPrompt);

  const perspective = buildPerspectiveNote();
  return `At the beginning of your next reply, write an informational board inside of <info_board>, based on the current setting and what just happened. Keep it concise and consistent. Ensure ALL contents are inside a codeblock. Do NOT think or reason about it, just output the board directly.${perspective ? `\n${perspective}` : ""}

${buildBoardTemplate()}`;
}

export function selectHistoryBoards(storedBoards) {
  const limit = prefs.historyLimit;
  if (limit === "all") return storedBoards;
  const n = parseInt(limit, 10);
  if (!Number.isFinite(n) || n <= 0) return []; // 0 really means none now
  return storedBoards.slice(-n);
}

// Manual mode: the request sent to the tracker model
export function buildManualPullPrompt() {
  const lastIdx = getLastBotMessageIndex();
  const history = selectHistoryBoards(getStoredBoardsFromChat());

  let historySection = "";
  if (history.length > 0) {
    const historyLines = history.map((b) => {
      const ago = Math.max(0, lastIdx - b.index);
      const label = ago === 0 ? "[latest message]" : `[${ago} message${ago === 1 ? "" : "s"} ago]`;
      const dataLines = Object.entries(b.data).map(([k, v]) => `  ${k}: ${v}`).join("\n");
      return `${label}\n${dataLines}`;
    }).join("\n---\n");

    historySection = `Previous InfoBoard states, for consistency. Values should only change if something in the story changed them:

${historyLines}

---
`;
  }

  const perspective = buildPerspectiveNote();

  const task = active.promptMode === "custom"
    ? stripLegacyMarker(active.customPrompt)
    : `Based on the conversation so far, fill in the CURRENT info board, reflecting what just happened in the most recent message.

${buildBoardTemplate()}`;

  return `${historySection}${task}

Output ONLY the info board in the format above. Do NOT think, reason, or explain.${perspective ? `\n${perspective}` : ""}`;
}

// Manual Pull Generation
// Recent chat as plain messages, with board blocks removed to keep the context clean
export function buildChatContextMessages(maxMessages = 20) {
  const ctx = getSTContext();
  if (!ctx?.chat?.length) return [];

  const out = [];
  const start = Math.max(0, ctx.chat.length - maxMessages);
  for (let i = start; i < ctx.chat.length; i++) {
    const msg = ctx.chat[i];
    if (!msg?.mes || msg.is_system) continue;
    const text = stripBoardsFromText(msg.mes);
    if (!text) continue;
    const speaker = msg.name ? `${msg.name}: ` : "";
    out.push({ role: msg.is_user ? "user" : "assistant", content: `${speaker}${text}` });
  }
  return out;
}

export function buildTrackerSystemPrompt() {
  const perspective = buildPerspectiveNote();
  return `You generate structured info boards for roleplay. Output ONLY the info board in the exact format requested. Do NOT explain, reason, or think step-by-step. Respond immediately with the key-value pairs.${perspective ? ` ${perspective}` : ""}`;
}
