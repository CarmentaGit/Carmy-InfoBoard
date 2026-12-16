// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { bootExtension, board } from "./helpers.mjs";

const replyChat = () => [
  { is_user: false, name: "Ann", mes: board(), swipe_id: 0 },
  { is_user: true, name: "Me", mes: "hello" },
  { is_user: false, name: "Ann", mes: board({ Location: "cafe" }), swipe_id: 0 },
  { is_user: true, name: "Me", mes: "ok" },
  { is_user: false, name: "Ann", mes: "No board here", swipe_id: 0 },
];

test("migrates old localStorage settings into extensionSettings", async () => {
  const ib = await bootExtension({
    chat: replyChat(),
    legacyLocalStorage: {
      infoboard_sidebar_prefs_v2: JSON.stringify({ pullMode: "manual", manualProfile: "deepseek", historyLimit: "0" }),
      infoboard_sidebar_prompt_v2: "<!-- IBS_PROMPT -->\nmy custom",
    },
  });
  const s = ib.settings();
  assert.equal(s.prefs.pullMode, "manual");
  assert.equal(s.prefs.manualProfileId, "p1", "legacy profile name is mapped to its id");
  assert.equal(s.customPrompt, "my custom");
  assert.ok(!("_legacyProfileName" in s.prefs));
});

test("reads boards from chat, stores them on the message and shows the newest", async () => {
  const chat = replyChat();
  const ib = await bootExtension({ chat });
  assert.equal(chat[2].extra.infoboard.data.Location, "cafe");
  assert.equal(chat[0].extra.infoboard.data.Mood, "happy, shy");
  assert.equal(chat[4].extra, undefined, "message without a board gets nothing");
  assert.match(ib.doc.querySelector(".ibs-content").textContent, /cafe/);
});

test("multi-line values are kept", async () => {
  const chat = [{ is_user: false, name: "Ann", mes: board({ Thought: '"Hmm: nice"\n  still thinking' }), swipe_id: 0 }];
  await bootExtension({ chat });
  assert.match(chat[0].extra.infoboard.data.Thought, /still thinking/);
});

test("interceptor keeps only the latest board and never touches the real chat", async () => {
  const chat = replyChat();
  const ib = await bootExtension({ chat });
  const copy = chat.slice();
  await ib.interceptor(copy);
  assert.ok(!copy[0].mes.includes("Posture"), "older board stripped");
  assert.ok(copy[2].mes.includes("Posture"), "latest board kept");
  assert.ok(chat[0].mes.includes("Posture"), "original message untouched");
});

test("auto mode injects the prompt, but not for quiet generations", async () => {
  const ib = await bootExtension({ chat: replyChat() });
  await ib.interceptor(ib.state.chat.slice());
  assert.match(ib.calls.injected[1], /Posture/);
  await ib.interceptor(ib.state.chat.slice(), "quiet");
  assert.equal(ib.calls.injected[1], "");
});

test("manual mode: no injection, button generates via the chosen profile", async () => {
  const chat = replyChat();
  const ib = await bootExtension({
    chat,
    settings: { prefs: { pullMode: "manual", manualProfileId: "p1" } },
    sendRequest: () => ({ content: "```\nPosture: sitting\nMood: calm\nArousal: 5%\nLocation: home\n```" }),
  });
  await ib.interceptor(chat.slice());
  assert.equal(ib.calls.injected[1], "");
  const copy = chat.slice();
  await ib.interceptor(copy);
  assert.ok(!copy[2].mes.includes("Posture"), "manual mode strips every board from context");

  ib.doc.querySelector(".ibs-generate-btn").click();
  await ib.tick(50);
  assert.equal(ib.calls.sent.length, 1);
  assert.equal(ib.calls.sent[0].id, "p1");
  assert.equal(ib.calls.sent[0].maxTokens, 2000);
  assert.equal(chat[4].extra.infoboard.data.Location, "home");
  assert.equal(chat[4].extra.infoboard.source, "manual");
  assert.ok(ib.calls.chatSaves > 0);
});

test("macros and slash commands", async () => {
  const ib = await bootExtension({ chat: replyChat() });
  const macro = Object.values(ib.calls.macros)[0];
  assert.equal(macro.handler({ unnamedArgs: ["mood"] }), "happy, shy");
  assert.match(macro.handler({ unnamedArgs: [] }), /Location: cafe/);
  assert.equal(ib.calls.commands["infoboard-get"].callback({}, "Location"), "cafe");
  assert.deepEqual(Object.keys(ib.calls.commands).sort(), ["infoboard-generate", "infoboard-get", "infoboard-toggle"]);
});

test("per-bot board: custom for one bot, global for the other", async () => {
  const ib = await bootExtension({ chat: replyChat() });
  await ib.openSettings(1);
  ib.scopeButton("Custom").click();
  await ib.tick(20);
  const s = ib.settings();
  assert.ok(s.perBot["char:a.png"]);
  s.perBot["char:a.png"].layout.sections = [{ title: "Only", fields: [{ key: "Hunger", label: "Hunger", display: "bar_only" }] }];

  await ib.switchCharacter(1);
  await ib.interceptor([]);
  assert.match(ib.calls.injected[1], /Posture/);
  assert.doesNotMatch(ib.calls.injected[1], /Hunger/);

  await ib.switchCharacter(0);
  await ib.interceptor([]);
  assert.match(ib.calls.injected[1], /Hunger/);
  assert.doesNotMatch(ib.calls.injected[1], /Posture/);
});

test("'Use global' parks the custom board and it can be restored", async () => {
  const ib = await bootExtension({ chat: replyChat() });
  await ib.openSettings(1);
  ib.scopeButton("Custom").click();
  await ib.tick(20);
  const s = ib.settings();
  s.perBot["char:a.png"].layout.sections[0].title = "Mine";
  const saved = JSON.stringify(s.perBot["char:a.png"].layout);

  ib.scopeButton("Use global").click();
  await ib.tick(20);
  assert.equal(s.perBot["char:a.png"].useGlobal, true);
  assert.equal(JSON.stringify(s.perBot["char:a.png"].layout), saved);

  ib.scopeButton("Use Ann's board").click();
  await ib.tick(20);
  assert.ok(!s.perBot["char:a.png"].useGlobal);
  assert.equal(JSON.stringify(s.perBot["char:a.png"].layout), saved);
});

test("board saved in a character card is imported automatically", async () => {
  const characters = [
    { name: "Ann", avatar: "a.png" },
    { name: "Bob", avatar: "b.png", data: { extensions: { infoboard_sidebar: {
      layout: { sections: [{ title: "Card", fields: [{ key: "Mana", display: "bar_only" }] }] },
      pullMode: "manual",
    } } } },
  ];
  const ib = await bootExtension({ chat: replyChat(), characters });
  await ib.switchCharacter(1);
  const bob = ib.settings().perBot["char:b.png"];
  assert.ok(bob?.fromCard);
  assert.equal(bob.pullMode, "manual");
  assert.equal(ib.settings().prefs.pullMode, "auto", "global mode untouched");
  await ib.interceptor([]);
  assert.equal(ib.calls.injected[1], "", "Bob's manual mode wins");
});

test("field editor: validates, then adds the field", async () => {
  const ib = await bootExtension({ chat: replyChat() });
  await ib.openSettings(1);
  const addBtn = [...ib.doc.querySelectorAll(".ibs-btn")].find(b => b.textContent === "+ Add field");
  addBtn.click();
  await ib.tick(10);
  const popup = ib.calls.popups.at(-1);
  assert.ok(popup, "editor opened in ST's popup");

  assert.equal(popup.ok(), false, "empty key keeps the popup open");
  assert.match(popup.content.querySelector(".ibs-form-error").textContent, /required/);

  popup.input("Key").value = "Posture";
  assert.equal(popup.ok(), false, "duplicate key keeps the popup open");
  assert.match(popup.content.querySelector(".ibs-form-error").textContent, /already exists/);

  popup.input("Key").value = "Hunger";
  popup.input("Label").value = "Tummy";
  assert.equal(popup.ok(), true);
  await ib.tick(10);
  const fields = ib.settings().layout.sections[0].fields;
  assert.equal(JSON.stringify(fields.at(-1)), JSON.stringify({ key: "Hunger", label: "Tummy", display: "text", subtle: false }));
});

test("field editor: cancel changes nothing", async () => {
  const ib = await bootExtension({ chat: replyChat() });
  await ib.openSettings(1);
  const before = JSON.stringify(ib.settings().layout);
  ib.doc.querySelector('.ibs-icon[title="Edit"]').click();
  await ib.tick(10);
  const popup = ib.calls.popups.at(-1);
  popup.input("Key").value = "Changed";
  popup.cancel();
  await ib.tick(10);
  assert.equal(JSON.stringify(ib.settings().layout), before);
});

test("on phones the panel stops above SillyTavern's message box", async () => {
  const ib = await bootExtension({
    chat: replyChat(),
    html: `<body><div id="chat"></div><div id="send_form"></div></body>`,
  });
  const { doc, w } = ib;
  const rect = (left, top, right, bottom) => () => ({ left, top, right, bottom, width: right - left, height: bottom - top });
  const form = doc.getElementById("send_form");
  const root = doc.getElementById("ibs-root");
  const panel = doc.getElementById("ibs-panel");
  form.getClientRects = () => [1];
  root.getBoundingClientRect = rect(390, 0, 390, 800);
  Object.defineProperty(panel, "offsetWidth", { value: 360 });

  // Message box across the full width at the bottom: panel must end 8px above it
  form.getBoundingClientRect = rect(0, 730, 390, 790);
  w.dispatchEvent(new w.Event("resize"));
  await ib.tick(50);
  assert.equal(panel.style.getPropertyValue("--ibs-bottom-gap"), "78px");

  // Message box off to the side (wide desktop): default position
  form.getBoundingClientRect = rect(0, 730, 10, 790);
  w.dispatchEvent(new w.Event("resize"));
  await ib.tick(50);
  assert.equal(panel.style.getPropertyValue("--ibs-bottom-gap"), "");
});

test("'Except <bot>: only when I press 📥' keeps the global board but stops auto boards for that bot", async () => {
  const ib = await bootExtension({ chat: replyChat() });
  await ib.openSettings(0);
  const row = [...ib.doc.querySelectorAll(".ibs-toggle-row")].find(r => r.textContent.startsWith("Except Ann"));
  assert.ok(row, "switch is shown on the global board");
  const input = row.querySelector("input");
  input.checked = true;
  input.dispatchEvent(new ib.w.Event("change"));
  await ib.tick(20);

  const s = ib.settings();
  assert.equal(s.perBot["char:a.png"].onDemand, true);
  assert.equal(s.prefs.pullMode, "auto", "global mode untouched");
  await ib.interceptor([]);
  assert.equal(ib.calls.injected[1], "", "Ann: nothing injected");
  assert.notEqual(ib.doc.querySelector(".ibs-generate-btn").style.display, "none", "📥 shown for Ann");

  await ib.switchCharacter(1);
  await ib.interceptor([]);
  assert.match(ib.calls.injected[1], /Posture/, "Bob still automatic");
  assert.equal(s.prefs.pullMode, "auto");

  // Ann has no custom board, so she still uses the global fields
  await ib.switchCharacter(0);
  assert.ok(!s.perBot["char:a.png"].layout);
  assert.equal(s.prefs.pullMode, "auto", "persisting while on demand doesn't leak into global");

  // Switch off again: the empty entry is removed
  await ib.openSettings(0);
  const row2 = [...ib.doc.querySelectorAll(".ibs-toggle-row")].find(r => r.textContent.startsWith("Except Ann"));
  const input2 = row2.querySelector("input");
  assert.equal(input2.checked, true);
  input2.checked = false;
  input2.dispatchEvent(new ib.w.Event("change"));
  await ib.tick(20);
  assert.equal(s.perBot["char:a.png"], undefined);
  await ib.interceptor([]);
  assert.match(ib.calls.injected[1], /Posture/);
});

test("panel opacity can't end up invisible", async () => {
  const ib = await bootExtension({ chat: replyChat(), settings: { prefs: { panelOpacity: 0 } } });
  assert.equal(ib.settings().prefs.panelOpacity, 0.2);
  assert.match(ib.doc.getElementById("ibs-panel").style.backgroundColor, /0\.2\)/);
});

test("bars understand current/max values like 18/20", async () => {
  const chat = [
    { is_user: false, name: "Ann", mes: "<info_board>\n```\nHP: 20/20\nMana: 40%\n```\n</info_board>", swipe_id: 0 },
    { is_user: true, name: "Me", mes: "hit" },
    { is_user: false, name: "Ann", mes: "<info_board>\n```\nHP: 15 / 20 - bruised\nMana: 3 out of 4\n```\n</info_board>", swipe_id: 0 },
  ];
  const ib = await bootExtension({
    chat,
    settings: {
      prefs: { highlightChanges: true },
      layout: { sections: [{ title: "Stats", fields: [
        { key: "HP", label: "HP", display: "bar_only", barFormat: "ratio" },
        { key: "Mana", label: "Mana", display: "bar_text" },
      ] }] },
    },
  });
  const fills = [...ib.doc.querySelectorAll(".ibs-bar-fill")].map(e => e.style.width);
  assert.deepEqual(fills, ["75%", "75%"]);
  assert.equal(ib.doc.querySelector(".ibs-bar-count").textContent, "15/20");
  const deltas = [...ib.doc.querySelectorAll(".ibs-delta")].map(e => e.textContent);
  assert.deepEqual(deltas, ["▼5", "▲35"], "HP in its own units, Mana in percent points");

  await ib.interceptor([]);
  assert.match(ib.calls.injected[1], /HP: \[current\]\/\[max\]/);
  assert.match(ib.calls.injected[1], /Mana: \[%\] - \[\.\.\.\]/);
});

test("field editor can switch a bar to current/max", async () => {
  const ib = await bootExtension({ chat: replyChat() });
  await ib.openSettings(1);
  [...ib.doc.querySelectorAll(".ibs-btn")].find(b => b.textContent === "+ Add field").click();
  await ib.tick(10);
  const popup = ib.calls.popups.at(-1);
  const [display, barFormat] = popup.content.querySelectorAll("select");
  popup.input("Key").value = "HP";
  display.value = "bar_only";
  display.dispatchEvent(new ib.w.Event("change"));
  barFormat.value = "ratio";
  assert.equal(popup.ok(), true);
  await ib.tick(10);
  assert.equal(ib.settings().layout.sections[0].fields.at(-1).barFormat, "ratio");
});

test("current/max bars with a fixed max", async () => {
  const chat = [{ is_user: false, name: "Ann", mes: "<info_board>\n```\nHP: 15\nMana: 30/40\n```\n</info_board>", swipe_id: 0 }];
  const ib = await bootExtension({
    chat,
    settings: { layout: { sections: [{ title: "Stats", fields: [
      { key: "HP", label: "HP", display: "bar_only", barFormat: "ratio", barMax: 20 },
      { key: "Mana", label: "Mana", display: "bar_only", barFormat: "ratio", barMax: 20 },
    ] }] } },
  });
  const fills = [...ib.doc.querySelectorAll(".ibs-bar-fill")].map(e => e.style.width);
  assert.deepEqual(fills, ["75%", "75%"], "bare 15 is 15/20; a written max (30/40) wins");
  assert.deepEqual([...ib.doc.querySelectorAll(".ibs-bar-count")].map(e => e.textContent), ["15/20", "30/40"]);
  await ib.interceptor([]);
  assert.match(ib.calls.injected[1], /HP: \[current\]\/20/);

  // Editor: max shows only for current/max and is validated
  await ib.openSettings(1);
  [...ib.doc.querySelectorAll(".ibs-btn")].find(b => b.textContent === "+ Add field").click();
  await ib.tick(10);
  const popup = ib.calls.popups.at(-1);
  const [display, barFormat] = popup.content.querySelectorAll("select");
  const maxInput = popup.input("Max");
  assert.equal(maxInput.closest(".ibs-group").style.display, "none");
  popup.input("Key").value = "Stamina";
  display.value = "bar_text";
  display.dispatchEvent(new ib.w.Event("change"));
  barFormat.value = "ratio";
  barFormat.dispatchEvent(new ib.w.Event("change"));
  assert.equal(maxInput.closest(".ibs-group").style.display, "");
  maxInput.value = "-3";
  assert.equal(popup.ok(), false);
  maxInput.value = "50";
  assert.equal(popup.ok(), true);
  await ib.tick(10);
  const f = ib.settings().layout.sections[0].fields.at(-1);
  assert.equal(f.barMax, 50);
});

test("a 📥 board beats a board written in the message text, also after a reload", async () => {
  const chat = [{ is_user: false, name: "Ann", mes: board({ Location: "old text board" }), swipe_id: 0 }];
  const ib = await bootExtension({
    chat,
    settings: { prefs: { pullMode: "manual", manualProfileId: "p1" } },
    sendRequest: () => ({ content: "```\nPosture: sitting\nLocation: fresh manual board\n```" }),
  });
  assert.equal(chat[0].extra.infoboard.source, "reply");
  ib.doc.querySelector(".ibs-generate-btn").click();
  await ib.tick(50);
  assert.equal(chat[0].extra.infoboard.data.Location, "fresh manual board");

  // Same chat opened again (another device / page reload)
  const again = await bootExtension({ chat, settings: ib.settings() });
  assert.equal(chat[0].extra.infoboard.source, "manual", "text board didn't overwrite it");
  assert.match(again.doc.querySelector(".ibs-content").textContent, /fresh manual board/);
});
