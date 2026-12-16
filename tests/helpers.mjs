// Test helpers: bundle the extension and run it in jsdom against a fake SillyTavern context.
import { build } from "esbuild";
import { JSDOM } from "jsdom";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let bundled = null;

async function getBundle() {
  if (!bundled) {
    const res = await build({
      entryPoints: [path.join(ROOT, "index.js")],
      bundle: true,
      format: "iife",
      write: false,
      logLevel: "silent",
    });
    bundled = res.outputFiles[0].text;
  }
  return bundled;
}

export const board = (overrides = {}) => {
  const values = {
    Posture: "standing",
    Mood: "happy, shy",
    Arousal: "20% - calm",
    Location: "park",
    Thought: '"Hmm: nice"',
    ...overrides,
  };
  const lines = Object.entries(values).map(([k, v]) => `${k}: ${v}`).join("\n");
  return `Hi!\n<info_board>\n\`\`\`\n${lines}\n\`\`\`\n</info_board>\nStory text.`;
};

/**
 * Boot the extension against a fake ST. Returns handles to inspect and drive it.
 * @param {object} opts
 * @param {object[]} [opts.chat]
 * @param {object} [opts.settings] initial extensionSettings.infoboard_sidebar
 * @param {object} [opts.legacyLocalStorage] key -> value written before boot
 * @param {object[]} [opts.characters]
 * @param {(profileId: string, messages: object[], maxTokens: number) => any} [opts.sendRequest]
 */
export async function bootExtension(opts = {}) {
  const dom = new JSDOM(opts.html || `<body><div id="chat"></div></body>`, { runScripts: "outside-only", pretendToBeVisual: true, url: "http://localhost/" });
  const w = dom.window;
  w.structuredClone = structuredClone;
  for (const [k, v] of Object.entries(opts.legacyLocalStorage || {})) w.localStorage.setItem(k, v);

  const listeners = {};
  const calls = { injected: null, sent: [], chatSaves: 0, settingsSaves: 0, cardWrites: [], macros: {}, commands: {}, popups: [] };
  const ext = {
    disabledExtensions: [],
    connectionManager: { profiles: [{ id: "p1", name: "DeepSeek" }] },
  };
  if (opts.settings) ext.infoboard_sidebar = opts.settings;

  // Minimal stand-in for ST's Popup class. Tests drive it with popup.ok() / popup.cancel().
  class FakePopup {
    constructor(content, type, inputValue, options = {}) {
      this.content = content;
      this.options = options;
      this.result = undefined;
      calls.popups.push(this);
    }
    show() {
      return new Promise((resolve) => { this._resolve = resolve; });
    }
    _close(result) {
      this.result = result;
      if (this.options.onClosing && this.options.onClosing(this) === false) return false;
      this._resolve(result);
      return true;
    }
    ok() { return this._close(1); }
    cancel() { return this._close(0); }
    input(placeholder) { return this.content.querySelector(`input[placeholder^="${placeholder}"]`); }
  }

  const state = {
    chat: opts.chat || [],
    characterId: 0,
    characters: opts.characters || [{ name: "Ann", avatar: "a.png" }, { name: "Bob", avatar: "b.png" }],
  };

  w.SillyTavern = {
    getContext: () => ({
      extensionSettings: ext,
      saveSettingsDebounced: () => calls.settingsSaves++,
      chat: state.chat,
      name1: "Me",
      name2: state.characters[state.characterId]?.name,
      characterId: state.characterId,
      characters: state.characters,
      groups: [],
      saveChat: async () => calls.chatSaves++,
      setExtensionPrompt: (...a) => { calls.injected = a; },
      eventSource: { on: (e, f) => { (listeners[e] ||= []).push(f); if (e === "app_ready") f(); } },
      eventTypes: {
        APP_READY: "app_ready", CHARACTER_MESSAGE_RENDERED: "cmr", CHAT_CHANGED: "cc",
        MESSAGE_SWIPED: "ms", MESSAGE_EDITED: "me", MESSAGE_DELETED: "md",
      },
      ConnectionManagerRequestService: {
        getSupportedProfiles: () => ext.connectionManager.profiles,
        sendRequest: async (id, messages, maxTokens) => {
          calls.sent.push({ id, messages, maxTokens });
          return opts.sendRequest ? opts.sendRequest(id, messages, maxTokens) : { content: "" };
        },
      },
      generateRaw: async () => "",
      callGenericPopup: async () => true,
      POPUP_TYPE: { TEXT: 1, CONFIRM: 2, INPUT: 3 },
      POPUP_RESULT: { AFFIRMATIVE: 1, NEGATIVE: 0, CANCELLED: null },
      Popup: FakePopup,
      macros: { category: { CHAT: "chat" }, register: (name, o) => { calls.macros[name] = o; } },
      SlashCommandParser: { addCommandObject: (c) => { calls.commands[c.name] = c; } },
      SlashCommand: { fromProps: (p) => p },
      SlashCommandArgument: { fromProps: (p) => p },
      ARGUMENT_TYPE: { STRING: "string" },
      writeExtensionField: async (id, key, value) => { calls.cardWrites.push({ id, key, value }); },
    }),
  };

  // Keep the console quiet during tests
  w.console = { ...console, log: () => {}, warn: () => {}, error: () => {} };
  w.eval(await getBundle());

  const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));
  const emit = async (evt, ...args) => { for (const f of listeners[evt] || []) f(...args); await tick(200); };

  return {
    w, doc: w.document, ext, state, calls, emit, tick,
    settings: () => ext.infoboard_sidebar,
    interceptor: (chat, type = "normal") => w.infoboardSidebarInterceptor(chat, 0, () => {}, type),
    switchCharacter: async (id) => { state.characterId = id; await emit("cc"); },
    openSettings: async (tab = 0) => {
      w.document.querySelector('.ibs-actions button[title="Settings"]').click();
      await tick(20);
      w.document.querySelectorAll(".ibs-tab")[tab].click();
      await tick(20);
    },
    scopeButton: (label) => [...w.document.querySelectorAll(".ibs-scope-bar button")].find(b => b.textContent.startsWith(label)),
  };
}
