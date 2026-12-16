// Fixed values: ids, legacy keys, ST enums, and the defaults.

export const MODULE_ID = "infoboard_sidebar";
export const VERSION = "2.2.1";
// Below this the panel is basically invisible
export const MIN_PANEL_OPACITY = 0.2;

// Old localStorage keys (v1.x / v2.0). Only read once, for migration.
export const LEGACY_PREFS_KEY = `${MODULE_ID}_prefs_v2`;
export const LEGACY_LAYOUT_KEY = `${MODULE_ID}_layout_v2`;
export const LEGACY_PROMPT_KEY = `${MODULE_ID}_prompt_v2`;
export const LEGACY_CACHE_KEY = `${MODULE_ID}_board_cache_v1`;

// Older versions put this marker in prompts to avoid double injection.
// We no longer need it, but strip it from saved custom prompts.
export const LEGACY_MARKER = "<!-- IBS_PROMPT -->";

// SillyTavern enums (mirrors extension_prompt_types / extension_prompt_roles)
export const PROMPT_POSITION_IN_CHAT = 1;
export const PROMPT_ROLE = { system: 0, user: 1, assistant: 2 };

// Name of the global function declared as "generate_interceptor" in manifest.json
export const INTERCEPTOR_NAME = "infoboardSidebarInterceptor";

// Defaults
export const DEFAULT_PREFS = {
  open: true,
  hideInChat: true,
  stripOuterBrackets: false,

  // Pull mode: "auto" = model writes the board in its reply, "manual" = click button to generate
  pullMode: "auto",

  // Auto mode
  autoInjectPrompt: true,
  injectRole: "system", // "system" | "user"
  injectDepth: 0,       // 0 = right after the last message

  // Only keep the most recent board in the chat history sent to the model
  keepOnlyLatestBoardInContext: true,

  // Manual mode
  manualProfileId: "",  // empty = use current connection
  manualMaxTokens: 0,   // 0 = auto (current connection: your preset's length; profiles: 2000)
  manualContextMessages: 20,

  // History: "all" or a number like 5, 10, 20 (0 = none)
  historyLimit: 10,

  // prompt mode:
  // - "schema": generated from layout
  // - "custom": user edits prompt text
  promptMode: "schema",

  showAdvanced: false,
  collapsedSections: {},
  panelOpacity: 0.9,
  highlightChanges: false,
  panelBlur: true, // frosted-glass blur behind the panel
  useThemeColors: false, // follow SillyTavern's theme colors instead of the dark glass look
  debug: false,
};

// Default visual layout (your current vibe)
export const DEFAULT_LAYOUT = {
  extrasSectionTitle: "Extra",
  sections: [
    {
      title: "Presence",
      fields: [
        { key: "Posture", label: "Posture", display: "text" },
        { key: "Clothes", label: "Clothes", display: "text", subtle: true },
        { key: "Emoji", label: "Emoji", display: "text", subtle: true }
      ]
    },
    {
      title: "Mind",
      fields: [
        { key: "Mood", label: "Mood", display: "chips" },
        { key: "Thought", label: "Thought", display: "mono", subtle: true }
      ]
    },
    {
      title: "Connection",
      fields: [
        { key: "Affinity", label: "Affinity", display: "text" },
        { key: "Arousal", label: "Arousal", display: "bar_text" }
      ]
    },
    {
      title: "World",
      fields: [
        { key: "Location", label: "Location", display: "text" },
        { key: "Timezone", label: "Time", display: "text", subtle: true },
        { key: "Objective", label: "Objective", display: "text", subtle: true }
      ]
    }
  ]
};

// Default custom prompt (only used if active.promptMode="custom")
export const DEFAULT_CUSTOM_PROMPT = `At the beginning of your next reply, write an informational board inside of <info_board>, based on the current setting and what just happened. Ensure ALL contents are inside a codeblock.

<info_board>
\`\`\`
Posture: [...]
Clothes: [...]
Affinity: [...]
Mood: [...]
Emoji: [...]
Thought: [...]
Arousal: 0% - [...]
Location: [...]
Timezone: [...]
Objective: [...]
\`\`\`
</info_board>`;
// Key used inside character cards (data.extensions.infoboard_sidebar)
export const CARD_KEY = MODULE_ID;
