// Small form building blocks shared by the settings tabs.
import { persistSettings } from "../settings.js";
import { prefs } from "../state.js";
import { el } from "../utils.js";

// --- Shared small form components ---
export function labeled(labelText, inputEl) {
  return el("div", { class: "ibs-group" }, [
    el("div", { class: "ibs-field-label" }, [labelText]),
    inputEl
  ]);
}

export function toggleRow(labelText, checked, onChange, hintText = "") {
  const row = el("div", { class: "ibs-toggle-row" });

  const left = el("div", { class: "ibs-toggle-left" }, [
    el("div", { class: "ibs-toggle-title" }, [labelText]),
    hintText ? el("div", { class: "ibs-toggle-hint" }, [hintText]) : el("span")
  ]);

  const input = el("input", { type: "checkbox" });
  input.checked = !!checked;
  input.addEventListener("change", () => onChange(!!input.checked));

  const right = el("label", { class: "ibs-switch" }, [
    input,
    el("span", { class: "ibs-slider" })
  ]);

  row.append(left, right);
  return row;
}

export function checkboxRow(labelText, checked, hintText = "") {
  const row = el("div", { class: "ibs-toggle-row" });

  const left = el("div", { class: "ibs-toggle-left" }, [
    el("div", { class: "ibs-toggle-title" }, [labelText]),
    hintText ? el("div", { class: "ibs-toggle-hint" }, [hintText]) : el("span")
  ]);

  const input = el("input", { type: "checkbox" });
  input.checked = !!checked;

  const right = el("label", { class: "ibs-checkline" }, [
    input,
    el("span", { class: "ibs-checkbox" })
  ]);

  row.append(left, right);
  return row;
}

export function selectRow(labelText, value, options, onChange) {
  const wrap = el("div", { class: "ibs-group" });
  const label = el("div", { class: "ibs-field-label" }, [labelText]);
  const select = el("select", { class: "ibs-select" });

  for (const opt of options) {
    select.append(el("option", { value: opt.value }, [opt.label]));
  }
  select.value = value;

  select.addEventListener("change", () => onChange(select.value));
  wrap.append(label, select);
  return wrap;
}

export function sliderRow(labelText, value, min, max, step, onChange, displayValue) {
  const row = el("div", { class: "ibs-toggle-row" });

  const left = el("div", { class: "ibs-toggle-left" }, [
    el("div", { class: "ibs-toggle-title" }, [labelText]),
    el("div", { class: "ibs-toggle-hint" }, [displayValue || String(value)])
  ]);

  const slider = el("input", { 
    type: "range", 
    min: String(min), 
    max: String(max), 
    step: String(step),
    value: String(value),
    class: "ibs-range-slider"
  });
  
  slider.addEventListener("input", () => {
    const val = parseFloat(slider.value);
    const display = displayValue ? `${Math.round(val * 100)}%` : String(val);
    left.querySelector(".ibs-toggle-hint").textContent = display;
    onChange(val);
  });

  const right = el("div", { class: "ibs-slider-wrap" }, [slider]);

  row.append(left, right);
  return row;
}

export function textRow(labelText, value, onInput) {
  const input = el("input", { class: "ibs-input", value: value || "" });
  input.addEventListener("input", () => onInput(input.value));
  return labeled(labelText, input);
}

// Collapsible "Advanced" box for settings most people never need
export function advancedBox(title, children) {
  const box = el("details", { class: "ibs-adv" });
  box.open = !!prefs.showAdvanced;
  box.addEventListener("toggle", () => {
    prefs.showAdvanced = box.open;
    persistSettings();
  });
  box.append(
    el("summary", { class: "ibs-adv-sum" }, [title]),
    el("div", { class: "ibs-adv-body ibs-form" }, children.filter(Boolean)),
  );
  return box;
}

export function prettyDisplay(d) {
  switch (d) {
    case "text": return "Text";
    case "bar_text": return "Text + Bar";
    case "bar_only": return "Bar only";
    case "chips": return "Chips";
    case "mono": return "Monospace";
    default: return "Text";
  }
}
