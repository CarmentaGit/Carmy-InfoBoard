// Settings > Prompt tab: schema vs custom prompt, preview.
// --- Prompt tab UI ---
import { getEffectiveInjectionPrompt, buildManualPullPrompt } from "../prompts.js";
import { savePrefs, savePrompt } from "../settings.js";
import { showToast } from "../st.js";
import { prefs, active } from "../state.js";
import { labeled } from "./components.js";
import { scopeBar } from "./scope-bar.js";
import { el } from "../utils.js";

export function renderPromptTab(win) {
  win.body.innerHTML = "";
  win.body.append(scopeBar(win));

  const modeRow = el("div", { class: "ibs-row" });
  const modeLabel = el("div", { class: "ibs-field-label" }, ["Prompt mode"]);
  const modeSelect = el("select", { class: "ibs-select" });
  modeSelect.append(
    el("option", { value: "schema" }, ["Auto (generated from layout)"]),
    el("option", { value: "custom" }, ["Custom prompt text"])
  );
  modeSelect.value = active.promptMode;

  modeSelect.addEventListener("change", () => {
    active.promptMode = modeSelect.value;
    savePrefs();
    win.render();
  });

  modeRow.append(modeLabel, modeSelect);

  const explain = el("div", { class: "ibs-hint" }, [
    active.promptMode === "schema"
      ? "Auto mode generates the injected prompt from your Layout (keys + bar types)."
      : "Custom mode lets you paste your own prompt. Make sure it outputs Key: Value lines in a codeblock."
  ]);

  const preview = el("pre", { class: "ibs-preview" });
  preview.textContent = active.pullMode === "manual" 
    ? buildManualPullPrompt() 
    : getEffectiveInjectionPrompt();

  win.body.append(modeRow, explain);

  if (active.promptMode === "custom") {
    const area = el("textarea", { class: "ibs-textarea" });
    area.value = active.customPrompt || "";
    area.addEventListener("input", () => {
      active.customPrompt = area.value;
      savePrompt();
      preview.textContent = active.pullMode === "manual" 
        ? buildManualPullPrompt() 
        : getEffectiveInjectionPrompt();
    });

    win.body.append(
      labeled("Custom prompt", area),
      labeled("Injection preview", preview)
    );
  } else {
    win.body.append(labeled("Injection preview", preview));
  }

  // Info about history in manual mode
  if (active.pullMode === "manual") {
    const historyInfo = el("div", { class: "ibs-hint", style: "margin-top: 12px;" }, [
      `In Manual mode, the prompt will include ${prefs.historyLimit === "all" ? "ALL" : prefs.historyLimit} previous InfoBoard(s) for context.`
    ]);
    win.body.append(historyInfo);
  }

  // Advanced (collapsed)
  const adv = el("details", { class: "ibs-adv" });
  const sum = el("summary", { class: "ibs-adv-sum" }, ["Advanced"]);
  const advBody = el("div", { class: "ibs-adv-win.body" });

  const rawBtn = el("button", { class: "ibs-btn", onclick: () => {
    const raw = JSON.stringify(active.layout, null, 2);
    navigator.clipboard?.writeText(raw)
      .then(() => showToast("Layout JSON copied to clipboard.", "success"))
      .catch(() => showToast("Could not copy to clipboard.", "error"));
  }}, ["Copy layout JSON"]);

  advBody.append(
    el("div", { class: "ibs-hint" }, ["Power users: you can copy the raw layout JSON for sharing or debugging."]),
    rawBtn
  );

  adv.append(sum, advBody);
  win.body.append(adv);
}
