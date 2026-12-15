// {{infoboard}} macros and /infoboard-* slash commands.
import { manualPullInfoBoard } from "./generation.js";
import { savePrefs } from "./settings.js";
import { getSTContext } from "./st.js";
import { prefs, view } from "./state.js";
import { renderOpenState } from "./ui/panel.js";

// Macros + slash commands
export function boardToText(board) {
  if (!board) return "";
  return Object.entries(board).map(([k, v]) => `${k}: ${v}`).join("\n");
}

export function getBoardValue(key) {
  if (!view.currentBoard) return "";
  const want = String(key || "").trim().toLowerCase();
  const hit = Object.keys(view.currentBoard).find(k => k.toLowerCase() === want);
  return hit ? String(view.currentBoard[hit]) : "";
}

export function registerMacros() {
  const ctx = getSTContext();
  try {
    if (ctx?.macros?.register) {
      // New macro engine: {{infoboard}} and {{infoboard::Mood}}
      ctx.macros.register("infoboard", {
        category: ctx.macros.category?.CHAT || "chat",
        description: "The current InfoBoard. With a key, just that value.",
        unnamedArgs: [{ name: "key", optional: true, description: "Board key, e.g. Mood" }],
        exampleUsage: ["{{infoboard}}", "{{infoboard::Mood}}"],
        handler: ({ unnamedArgs }) => {
          const key = unnamedArgs?.[0];
          return key ? getBoardValue(key) : boardToText(view.currentBoard);
        },
      });
      return;
    }
    if (ctx?.registerMacro) {
      // Older ST: no arguments, full board only
      ctx.registerMacro("infoboard", () => boardToText(view.currentBoard), "The current InfoBoard");
    }
  } catch (e) {
    console.warn("[IBS] Could not register macros:", e);
  }
}

export function registerSlashCommands() {
  const ctx = getSTContext();
  const { SlashCommandParser, SlashCommand, SlashCommandArgument, ARGUMENT_TYPE } = ctx || {};
  if (!SlashCommandParser?.addCommandObject || !SlashCommand?.fromProps) return;

  try {
    SlashCommandParser.addCommandObject(SlashCommand.fromProps({
      name: "infoboard-generate",
      helpString: "Generate a fresh InfoBoard for the latest message (uses your Manual mode settings).",
      returns: "the board as Key: Value lines",
      callback: async () => {
        await manualPullInfoBoard();
        return boardToText(view.currentBoard);
      },
    }));

    SlashCommandParser.addCommandObject(SlashCommand.fromProps({
      name: "infoboard-get",
      helpString: "Get the current InfoBoard, or one value with a key. Example: <code>/infoboard-get Mood</code>",
      returns: "the board text or a single value",
      unnamedArgumentList: [
        SlashCommandArgument.fromProps({
          description: "key, e.g. Mood",
          typeList: [ARGUMENT_TYPE.STRING],
          isRequired: false,
        }),
      ],
      callback: (_named, key) => {
        const k = String(key ?? "").trim();
        return k ? getBoardValue(k) : boardToText(view.currentBoard);
      },
    }));

    SlashCommandParser.addCommandObject(SlashCommand.fromProps({
      name: "infoboard-toggle",
      helpString: "Show or hide the InfoBoard sidebar.",
      callback: () => {
        prefs.open = !prefs.open;
        savePrefs();
        renderOpenState();
        return "";
      },
    }));
  } catch (e) {
    console.warn("[IBS] Could not register slash commands:", e);
  }
}
