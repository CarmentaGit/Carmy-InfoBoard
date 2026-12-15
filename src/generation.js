// Auto-mode injection (setExtensionPrompt + generate interceptor) and Manual-mode generation.
import { storeBoardOnMessage, getLastBotMessageIndex } from "./board-store.js";
import { MODULE_ID, PROMPT_POSITION_IN_CHAT, PROMPT_ROLE, INTERCEPTOR_NAME } from "./constants.js";
import { parseKeyValueLines, extractBoardFromText, stripBoardsFromText } from "./parser.js";
import { getEffectiveInjectionPrompt, buildManualPullPrompt, buildChatContextMessages, buildTrackerSystemPrompt } from "./prompts.js";
import { getProfileService, getProfileName } from "./settings.js";
import { log, getSTContext, showToast } from "./st.js";
import { prefs, active, view } from "./state.js";
import { updateGenerateButton, updateSubtitle, renderBoard } from "./ui/panel.js";
import { clamp } from "./utils.js";

export let isGenerating = false;   // Prevent double-clicks

// Auto mode injection (setExtensionPrompt + generate interceptor)
export const BLOCKED_GEN_TYPES = new Set(["quiet", "impersonate", "continue"]);

export function setInjection(text) {
  const ctx = getSTContext();
  if (!ctx?.setExtensionPrompt) return;
  const depth = clamp(parseInt(prefs.injectDepth, 10) || 0, 0, 100);
  const role = PROMPT_ROLE[prefs.injectRole] ?? PROMPT_ROLE.system;
  ctx.setExtensionPrompt(MODULE_ID, text || "", PROMPT_POSITION_IN_CHAT, depth, false, role);
}

export function updateInjection(genType) {
  const shouldInject = active.pullMode === "auto" && prefs.autoInjectPrompt && !BLOCKED_GEN_TYPES.has(genType);
  setInjection(shouldInject ? getEffectiveInjectionPrompt() : "");
}

// Declared in manifest.json as "generate_interceptor". Runs before ST builds the prompt.
// `chat` is a fresh array, but the message objects inside are the real ones,
// so we replace entries with copies instead of editing them.
globalThis[INTERCEPTOR_NAME] = async function (chat, _contextSize, _abort, type) {
  try {
    // Refresh the instruction (character names may have changed) and skip it for
    // background/quiet requests from other extensions, impersonation and continue.
    updateInjection(type);

    if (!Array.isArray(chat)) return;

    // Manual mode: the main model should never write boards, so remove ALL of them
    // from its context (otherwise it copies old boards from earlier auto-mode replies).
    const stripAll = active.pullMode === "manual";
    if (!stripAll && !prefs.keepOnlyLatestBoardInContext) return;

    let keptLatest = stripAll;
    for (let i = chat.length - 1; i >= 0; i--) {
      const msg = chat[i];
      if (!msg || msg.is_user || typeof msg.mes !== "string") continue;
      if (!extractBoardFromText(msg.mes)) continue;
      if (!keptLatest) { keptLatest = true; continue; }
      chat[i] = { ...msg, mes: stripBoardsFromText(msg.mes) };
    }
  } catch (e) {
    console.warn("[IBS] interceptor error:", e);
  }
};

export function responseToText(result) {
  if (typeof result === "string") return result;
  if (result && typeof result === "object") {
    if (typeof result.content === "string") return result.content;
    if (typeof result.text === "string") return result.text;
  }
  return String(result ?? "");
}

export async function manualPullInfoBoard() {
  if (isGenerating) return;

  const ctx = getSTContext();
  if (!ctx) {
    showToast("SillyTavern API not available", "error");
    return;
  }

  const targetIndex = getLastBotMessageIndex();
  if (targetIndex < 0) {
    showToast("No character message to attach the board to yet.", "warning");
    return;
  }

  isGenerating = true;
  updateGenerateButton(true);

  try {
    const userPrompt = buildManualPullPrompt();
    const systemPrompt = buildTrackerSystemPrompt();
    const contextMessages = buildChatContextMessages(clamp(parseInt(prefs.manualContextMessages, 10) || 20, 1, 200));
    const userMax = parseInt(prefs.manualMaxTokens, 10) || 0;
    // Reasoning models spend tokens on thinking first, so "auto" stays generous
    const maxTokens = userMax > 0 ? clamp(userMax, 50, 32000) : 2000;

    let result;
    const svc = getProfileService();

    if (active.manualProfileId) {
      if (!svc?.sendRequest) {
        throw new Error("Connection profiles need a newer SillyTavern with the Connection Manager enabled.");
      }
      // Sends with the chosen profile WITHOUT switching your active connection
      const messages = [
        { role: "system", content: systemPrompt },
        ...contextMessages,
        { role: "user", content: userPrompt },
      ];
      log("sendRequest via profile", getProfileName(active.manualProfileId), messages.length, "messages");
      result = await svc.sendRequest(active.manualProfileId, messages, maxTokens);
    } else if (typeof ctx.generateRaw === "function") {
      log("generateRaw with current connection");
      const rawArgs = {
        prompt: [...contextMessages, { role: "user", content: userPrompt }],
        systemPrompt,
      };
      // Only override the preset's response length if the user picked a number
      if (userMax > 0) rawArgs.responseLength = maxTokens;
      result = await ctx.generateRaw(rawArgs);
    } else if (typeof ctx.generateQuietPrompt === "function") {
      result = await ctx.generateQuietPrompt({ quietPrompt: `${systemPrompt}\n\n${userPrompt}`, responseLength: maxTokens });
    } else {
      throw new Error("No generation function available - is SillyTavern fully loaded?");
    }

    const text = responseToText(result);
    if (!text.trim()) {
      throw new Error(
        "Empty response from model. If using a reasoning model, it may have spent all tokens on thinking. " +
        "Try a non-reasoning model or raise the max tokens in settings."
      );
    }

    let data = extractBoardFromText(text)?.data;
    if (!data) {
      // Model skipped the tags/code block; parse the whole reply
      const loose = parseKeyValueLines(text);
      if (Object.keys(loose).length > 0) data = loose;
    }

    if (!data) {
      console.error("[IBS] Failed to parse InfoBoard. Response preview:", text.slice(0, 500));
      throw new Error("Could not parse InfoBoard from response. Check browser console (F12) for raw output.");
    }

    // The chat may have changed while we waited
    const ctxNow = getSTContext();
    if (ctxNow?.chat?.[targetIndex] && !ctxNow.chat[targetIndex].is_user) {
      if (storeBoardOnMessage(targetIndex, data, "manual")) await ctxNow.saveChat?.();
    }

    view.lastDetectedKeys = Object.keys(data).sort((a, b) => a.localeCompare(b));
    const prev = view.shownBoardIndex >= 0 && view.shownBoardIndex < targetIndex ? view.currentBoard : view.previousBoard;
    view.shownBoardIndex = targetIndex;
    renderBoard(data, prev);
    updateSubtitle();
    showToast("InfoBoard generated!", "success");
  } catch (err) {
    console.error("[IBS] Manual pull error:", err);
    const cause = err?.cause?.message ? ` (${err.cause.message})` : "";
    let msg = `${err.message}${cause}`;
    if (/No message generated/i.test(msg)) {
      msg = "The model sent back an empty reply. Reasoning models can use up all their tokens on thinking (raise max tokens in Settings), " +
        "or the API may have filtered the request. Check the browser console (F12) for details.";
    }
    showToast(`Generation failed: ${msg}`, "error");
  } finally {
    isGenerating = false;
    updateGenerateButton(false);
  }
}
