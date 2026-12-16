// Settings > Fields tab: categories, fields, and the field editor.
import { refreshFromChat } from "../chat.js";
import { saveLayout } from "../settings.js";
import { getSTContext, popupInput, popupConfirm, showToast } from "../st.js";
import { active, view } from "../state.js";
import { labeled, checkboxRow, prettyDisplay } from "./components.js";
import { scopeBar } from "./scope-bar.js";
import { el, shallowText } from "../utils.js";

export function renderFieldsTab(win) {
  win.body.innerHTML = "";
  win.body.append(scopeBar(win));
  win.body.append(el("div", { class: "ibs-hint ibs-tab-intro" }, [
    'Each field is one line the bot fills in, like "Mood: happy". Categories are the headings they sit under in the sidebar.'
  ]));

  const wrap = el("div", { class: "ibs-layout-wrap" });

  const catRow = el("div", { class: "ibs-row" });
  const catLabel = el("div", { class: "ibs-field-label" }, ["Category"]);
  const catSelect = el("select", { class: "ibs-select" });

  active.layout.sections.forEach((s, idx) => {
    catSelect.append(el("option", { value: String(idx) }, [s.title || `Category ${idx + 1}`]));
  });

  if (win.selectedCategoryIndex >= active.layout.sections.length) win.selectedCategoryIndex = 0;
  catSelect.value = String(win.selectedCategoryIndex);

  catSelect.addEventListener("change", () => {
    win.selectedCategoryIndex = parseInt(catSelect.value, 10) || 0;
    win.render();
  });

  const addCatBtn = el("button", { class: "ibs-btn" , onclick: async () => {
    const title = await popupInput("New category name?", "New Category");
    if (!title) return;
    active.layout.sections.push({ title: String(title), fields: [] });
    saveLayout();
    win.selectedCategoryIndex = active.layout.sections.length - 1;
    win.render();
  }}, ["+ Add category"]);

  const renameCatBtn = el("button", { class: "ibs-btn", onclick: async () => {
    const sec = active.layout.sections[win.selectedCategoryIndex];
    if (!sec) return;
    const title = await popupInput("Rename category:", sec.title || "");
    if (!title) return;
    sec.title = String(title);
    saveLayout();
    win.render();
  }}, ["Rename"]);

  const delCatBtn = el("button", { class: "ibs-btn danger", onclick: async () => {
    if (active.layout.sections.length <= 1) {
      showToast("You need at least one category.", "warning");
      return;
    }
    const sec = active.layout.sections[win.selectedCategoryIndex];
    const ok = await popupConfirm(`Delete category "${sec?.title || "Untitled"}"?`);
    if (!ok) return;
    active.layout.sections.splice(win.selectedCategoryIndex, 1);
    saveLayout();
    win.selectedCategoryIndex = Math.max(0, win.selectedCategoryIndex - 1);
    win.render();
  }}, ["Delete"]);

  catRow.append(catLabel, catSelect, addCatBtn, renameCatBtn, delCatBtn);

  const sec = active.layout.sections[win.selectedCategoryIndex];
  const listTitle = el("div", { class: "ibs-detected-title" }, [`Fields in "${sec?.title || "Category"}"`]);

  const list = el("div", { class: "ibs-list" });

  (sec?.fields || []).forEach((f, idx) => {
    const item = el("div", { class: "ibs-list-item" });

    const left = el("div", { class: "ibs-li-left" }, [
      el("div", { class: "ibs-li-key" }, [f.key || "(no key)"]),
      el("div", { class: "ibs-li-meta" }, [
        `${f.label || f.key || ""} • ${prettyDisplay(f.display)}${f.barFormat === "ratio" && String(f.display).startsWith("bar") ? (Number(f.barMax) > 0 ? ` (of ${f.barMax})` : " (18/20)") : ""}${f.subtle ? " • subtle" : ""}`
      ])
    ]);

    const upBtn = el("button", { class: "ibs-icon", title: "Move up", onclick: () => {
      if (idx === 0) return;
      const arr = sec.fields;
      [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
      saveLayout();
      refreshFromChat();
      win.render();
    }}, ["↑"]);

    const downBtn = el("button", { class: "ibs-icon", title: "Move down", onclick: () => {
      const arr = sec.fields;
      if (idx >= arr.length - 1) return;
      [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
      saveLayout();
      refreshFromChat();
      win.render();
    }}, ["↓"]);

    const editBtn = el("button", { class: "ibs-icon", title: "Edit", onclick: () => {
      openFieldEditor(win, win.selectedCategoryIndex, idx, "edit");
    }}, ["✎"]);

    const delBtn = el("button", { class: "ibs-icon danger", title: "Remove", onclick: async () => {
      const ok = await popupConfirm(`Remove field "${f.key}"?`);
      if (!ok) return;
      sec.fields.splice(idx, 1);
      saveLayout();
      refreshFromChat();
      win.render();
    }}, ["🗑"]);

    const right = el("div", { class: "ibs-li-right" }, [upBtn, downBtn, editBtn, delBtn]);
    item.append(left, right);
    list.append(item);
  });

  const addInfoBtn = el("button", { class: "ibs-btn primary", onclick: () => {
    openFieldEditor(win, win.selectedCategoryIndex, -1, "add");
  }}, ["+ Add field"]);

  const detected = el("div", { class: "ibs-detected" }, [
    el("div", { class: "ibs-detected-title" }, ["Fields found in the last board (click to add):"])
  ]);
  const dkRow = el("div", { class: "ibs-detected-chips" });
  for (const k of (view.lastDetectedKeys || []).slice(0, 30)) {
    dkRow.append(el("button", {
      class: "ibs-dk",
      onclick: () => {
        if (!sec) return;
        sec.fields = sec.fields || [];
        if (sec.fields.some(x => String(x.key) === k)) return;
        sec.fields.push({ key: k, label: k, display: "text" });
        saveLayout();
        refreshFromChat();
        win.render();
      }
    }, [k]));
  }
  detected.append(dkRow);

  wrap.append(catRow, listTitle, list, addInfoBtn, detected);
  win.body.append(wrap);
}

// Add/edit one field in ST's own popup (keeps validation errors inside the popup)
async function openFieldEditor(win, sectionIndex, fieldIndex, mode) {
  const sec = active.layout.sections[sectionIndex];
  if (!sec) return;

  const current = (mode === "edit" && fieldIndex >= 0) ? sec.fields[fieldIndex] : {
    key: "",
    label: "",
    display: "text",
    subtle: false
  };

  const keyInput = el("input", { class: "ibs-input", value: current.key || "", placeholder: "Key (e.g. Posture)" });
  const labelInput = el("input", { class: "ibs-input", value: current.label || "", placeholder: "Label (optional, shown in the sidebar)" });

  const displaySelect = el("select", { class: "ibs-select" });
  displaySelect.append(
    el("option", { value: "text" }, ["Text"]),
    el("option", { value: "bar_text" }, ["Text + Bar"]),
    el("option", { value: "bar_only" }, ["Bar only"]),
    el("option", { value: "chips" }, ["Chips (comma-separated)"]),
    el("option", { value: "mono" }, ["Monospace (thought)"])
  );
  displaySelect.value = current.display || "text";

  // Only for bars: "45%" or "18/20" (HP, mana, counters...)
  const barFormatSelect = el("select", { class: "ibs-select" });
  barFormatSelect.append(
    el("option", { value: "percent" }, ["Percent (45%)"]),
    el("option", { value: "ratio" }, ["Current / max (18/20)"])
  );
  barFormatSelect.value = current.barFormat === "ratio" ? "ratio" : "percent";
  const barFormatRow = labeled("Bar value", barFormatSelect);
  barFormatRow.append(el("div", { class: "ibs-hint" }, ["What the bot is asked to write. Both kinds always show as a bar."]));

  const barMaxInput = el("input", {
    class: "ibs-input", type: "number", min: "1", step: "any",
    value: Number(current.barMax) > 0 ? String(current.barMax) : "",
    placeholder: "Max (e.g. 20). Empty: the bot decides",
  });
  const barMaxRow = labeled("Max", barMaxInput);
  barMaxRow.append(el("div", { class: "ibs-hint" }, ["Set it for a fixed max like 20 HP. Leave it empty if the max can change (the bot writes it, like 18/25)."]));

  const isBar = () => displaySelect.value === "bar_only" || displaySelect.value === "bar_text";
  const syncBarFormat = () => {
    barFormatRow.style.display = isBar() ? "" : "none";
    barMaxRow.style.display = isBar() && barFormatSelect.value === "ratio" ? "" : "none";
  };
  displaySelect.addEventListener("change", syncBarFormat);
  barFormatSelect.addEventListener("change", syncBarFormat);
  syncBarFormat();

  const subtleToggle = checkboxRow("Subtle text", !!current.subtle, "Softer color (good for secondary info).");
  const error = el("div", { class: "ibs-hint ibs-form-error" });

  const content = el("div", { class: "ibs-field-editor" }, [
    el("div", { class: "ibs-dialog-title" }, [mode === "edit" ? "Edit field" : "Add field"]),
    el("div", { class: "ibs-hint" }, [
      'The key must match what the bot writes (e.g. "Posture"). Display type controls how it looks in the sidebar.'
    ]),
    el("div", { class: "ibs-form" }, [
      labeled("Key", keyInput),
      labeled("Label", labelInput),
      labeled("Display type", displaySelect),
      barFormatRow,
      barMaxRow,
      subtleToggle,
      error,
    ]),
  ]);

  // Returns the new field, or an error message
  const readField = () => {
    const key = shallowText(keyInput.value);
    if (!key) return { error: "Key is required." };
    const dup = (sec.fields || []).some((f, i) => String(f.key) === key && i !== fieldIndex);
    if (dup) return { error: `"${key}" already exists in this category.` };
    const field = {
      key,
      label: shallowText(labelInput.value) || key,
      display: displaySelect.value || "text",
      subtle: subtleToggle.querySelector("input")?.checked || false,
    };
    if (isBar() && barFormatSelect.value === "ratio") {
      field.barFormat = "ratio";
      const max = Number(barMaxInput.value);
      if (barMaxInput.value.trim() && !(max > 0)) return { error: "Max must be a number above 0 (or empty)." };
      if (max > 0) field.barMax = max;
    }
    return { field };
  };

  const save = (newField) => {
    sec.fields = sec.fields || [];
    if (mode === "edit" && fieldIndex >= 0) sec.fields[fieldIndex] = newField;
    else sec.fields.push(newField);
    saveLayout();
    refreshFromChat();
    win.render();
  };

  const ctx = getSTContext();
  if (ctx?.Popup && ctx?.POPUP_TYPE && ctx?.POPUP_RESULT) {
    const popup = new ctx.Popup(content, ctx.POPUP_TYPE.CONFIRM, "", {
      okButton: "Save",
      cancelButton: "Cancel",
      leftAlign: true,
      onClosing: (p) => {
        if (p.result !== ctx.POPUP_RESULT.AFFIRMATIVE) return true;
        const res = readField();
        error.textContent = res.error || "";
        return !res.error;
      },
    });
    setTimeout(() => keyInput.focus(), 50);
    const result = await popup.show();
    if (result === ctx.POPUP_RESULT.AFFIRMATIVE) save(readField().field);
    return;
  }

  // Older ST without Popup: simple fallback
  const res = { field: null };
  const key = window.prompt("Field key (what the bot writes, e.g. Posture):", current.key || "");
  if (key === null) return;
  keyInput.value = key;
  Object.assign(res, readField());
  if (res.error) {
    showToast(res.error, "warning");
    return;
  }
  save(res.field);
}
