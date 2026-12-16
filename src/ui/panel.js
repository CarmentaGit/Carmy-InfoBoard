// The sidebar: building it and rendering a board.
import { getLastBotMessageIndex } from "../board-store.js";
import { refreshFromChat } from "../chat.js";
import { manualPullInfoBoard } from "../generation.js";
import { parseBar, splitToChips } from "../parser.js";
import { persistSettings, savePrefs } from "../settings.js";
import { showToast } from "../st.js";
import { prefs, active, view } from "../state.js";
import { openSettings } from "./settings-window.js";
import { el, clamp } from "../utils.js";
import { MIN_PANEL_OPACITY } from "../constants.js";

export let root, panel, content, generateBtn;

export function buildUI() {
  root = el("div", { id: "ibs-root", class: "ibs-root" });

  const toggleBtn = el(
    "button",
    {
      id: "ibs-toggle",
      class: "ibs-toggle",
      title: "Toggle panel",
      onclick: () => {
        prefs.open = !prefs.open;
        savePrefs();
        renderOpenState();
      },
    },
    ["≡"]
  );

  panel = el("div", { id: "ibs-panel", class: "ibs-panel" });

  applyPanelOpacity();

  // Create generate button (for manual mode)
  generateBtn = el("button", { 
    class: "ibs-mini ibs-generate-btn", 
    title: "Generate InfoBoard",
    onclick: manualPullInfoBoard 
  }, ["📥"]);

  const header = el("div", { class: "ibs-header" }, [
    el("div", { class: "ibs-titlewrap" }, [
      el("div", { class: "ibs-title" }, ["Current State"]),
      el("div", { class: "ibs-subtitle", id: "ibs-subtitle" }, [
        active.pullMode === "manual" ? "Manual mode" : "Auto mode"
      ]),
    ]),
    el("div", { class: "ibs-actions" }, [
      generateBtn,
      el("button", { class: "ibs-mini", title: "Re-read the board from chat", onclick: () => {
        refreshFromChat();
        showToast(view.shownBoardIndex >= 0 ? `Showing the board from message #${view.shownBoardIndex}` : "No board found in this chat", "info");
      } }, ["↻"]),
      el("button", { class: "ibs-mini", title: "Settings", onclick: openSettings }, ["⚙"]),
      el(
        "button",
        {
          class: "ibs-mini",
          title: "Close",
          onclick: () => {
            prefs.open = false;
            savePrefs();
            renderOpenState();
          },
        },
        ["✕"]
      ),
    ]),
  ]);

  content = el("div", { class: "ibs-content" }, [
    emptyState()
  ]);

  panel.append(header, content);
  root.append(toggleBtn, panel);
  document.body.append(root);

  renderOpenState();
  updateGenerateButtonVisibility();
}

export function emptyState() {
  const manual = active.pullMode === "manual";
  return el("div", { class: "ibs-empty" }, [
    el("div", { class: "ibs-empty-icon" }, ["✦"]),
    el("div", { class: "ibs-empty-title" }, ["No info board yet"]),
    el("div", { class: "ibs-empty-hint" }, [
      manual
        ? "Press 📥 to generate one for the latest message."
        : "It will show up after the next reply.",
    ]),
  ]);
}

export function updateGenerateButton(loading = false) {
  if (!generateBtn) return;
  generateBtn.textContent = loading ? "" : "📥";
  generateBtn.disabled = loading;
  generateBtn.classList.toggle("loading", loading);
  generateBtn.title = loading ? "Generating…" : "Generate InfoBoard";
}

export function updateGenerateButtonVisibility() {
  if (!generateBtn) return;
  generateBtn.style.display = active.pullMode === "manual" ? "" : "none";
  
  updateSubtitle();
}

// "Manual mode · from #26": shows which message the board belongs to, so a stale board is obvious
export function updateSubtitle() {
  const subtitle = document.getElementById("ibs-subtitle");
  if (!subtitle) return;
  const mode = active.pullMode === "manual" ? "Manual mode" : "Auto mode";
  const lastIdx = getLastBotMessageIndex();
  let where = "";
  if (view.shownBoardIndex >= 0) {
    where = view.shownBoardIndex === lastIdx ? ` · from #${view.shownBoardIndex} (latest)` : ` · from #${view.shownBoardIndex} (older)`;
  }
  subtitle.textContent = mode + where;
  subtitle.classList.toggle("ibs-stale", view.shownBoardIndex >= 0 && view.shownBoardIndex !== lastIdx);
}

export function renderOpenState() {
  root.classList.toggle("open", prefs.open);
  updatePanelBounds();
}

// Keep the panel above SillyTavern's message box when they overlap (phones, narrow windows)
export function updatePanelBounds() {
  if (!root || !panel) return;
  const form = document.getElementById("send_form");
  let gap = 0;
  if (form && form.getClientRects().length) {
    const f = form.getBoundingClientRect();
    const r = root.getBoundingClientRect();
    const right = r.right - (parseFloat(getComputedStyle(panel).right) || 0);
    const left = right - panel.offsetWidth;
    const overlapsSideways = f.left < right && f.right > left;
    // Only when the box sits in the lower part of the screen (ignore odd layouts)
    const inLowerHalf = f.top > r.top + r.height / 2 && f.top < r.bottom;
    if (overlapsSideways && inLowerHalf) gap = Math.round(r.bottom - f.top + 8);
  }
  if (gap > 12) panel.style.setProperty("--ibs-bottom-gap", `${gap}px`);
  else panel.style.removeProperty("--ibs-bottom-gap");
}

let boundsFrame = 0;
function scheduleBoundsUpdate() {
  if (boundsFrame) return;
  boundsFrame = requestAnimationFrame(() => {
    boundsFrame = 0;
    updatePanelBounds();
  });
}

export function watchPanelBounds() {
  window.addEventListener("resize", scheduleBoundsUpdate);
  window.visualViewport?.addEventListener("resize", scheduleBoundsUpdate);
  const form = document.getElementById("send_form");
  // The message box grows while typing long messages
  if (form && typeof ResizeObserver === "function") new ResizeObserver(scheduleBoundsUpdate).observe(form);
  scheduleBoundsUpdate();
}

export function applyPanelOpacity() {
  root?.classList.toggle("ibs-theme-st", !!prefs.useThemeColors);
  root?.classList.toggle("ibs-no-blur", prefs.panelBlur === false);
  if (!panel) return;
  const opacity = clamp(Number(prefs.panelOpacity) || 0, MIN_PANEL_OPACITY, 1);
  const pct = Math.round(opacity * 100);
  panel.style.backgroundColor = prefs.useThemeColors
    ? `color-mix(in srgb, var(--SmartThemeBlurTintColor, rgb(16,16,16)) ${pct}%, transparent)`
    : `rgba(16,16,16,${opacity})`;
}

// ----- rendering helpers -----
// Click a section title to fold it; remembered per section title
export function section(title, bodyNodes = []) {
  const collapsed = !!prefs.collapsedSections?.[title];
  const wrap = el("div", { class: `ibs-section ${collapsed ? "collapsed" : ""}`.trim() });
  const head = el("button", {
    class: "ibs-section-title",
    type: "button",
    title: "Click to fold / unfold",
    "aria-expanded": String(!collapsed),
    onclick: () => {
      prefs.collapsedSections = prefs.collapsedSections || {};
      const now = !wrap.classList.contains("collapsed");
      wrap.classList.toggle("collapsed", now);
      head.setAttribute("aria-expanded", String(!now));
      if (now) prefs.collapsedSections[title] = true;
      else delete prefs.collapsedSections[title];
      persistSettings();
    },
  }, [title]);
  wrap.append(head);
  const body = el("div", { class: "ibs-section-body" });
  for (const n of bodyNodes) if (n) body.append(n);
  wrap.append(body);
  return wrap;
}

export function field(label, value, { subtle = false, mono = false } = {}) {
  if (value == null || String(value).trim() === "") return null;

  const labelNode = el("div", { class: "ibs-field-label" }, [label]);

  const valNode = mono
    ? el("div", { class: `ibs-field-value ibs-mono ${subtle ? "subtle" : ""}`.trim() }, [String(value)])
    : el("div", { class: `ibs-field-value ${subtle ? "subtle" : ""}`.trim() }, [String(value)]);

  const wrap = el("div", { class: "ibs-field" });
  wrap.append(labelNode, valNode);
  return wrap;
}

export function chips(label, items) {
  if (!items || items.length === 0) return null;
  const wrap = el("div", { class: "ibs-field" }, [
    el("div", { class: "ibs-field-label" }, [label]),
  ]);
  const row = el("div", { class: "ibs-chips" });
  for (const it of items) row.append(el("span", { class: "ibs-chip" }, [it]));
  wrap.append(row);
  return wrap;
}

export function barOnly(label, textValue, maxValue = 0) {
  if (!textValue || String(textValue).trim() === "") return null;
  const bar = parseBar(textValue, maxValue);
  if (!bar) return null;

  // "18/20" style values: show the numbers too, a bar alone can't tell 18/20 from 90/100
  const labelRow = el("div", { class: "ibs-field-label" }, [label]);
  if (bar.kind === "ratio") labelRow.append(el("span", { class: "ibs-bar-count" }, [`${fmtNumber(bar.current)}/${fmtNumber(bar.max)}`]));

  return el("div", { class: "ibs-field" }, [
    labelRow,
    el("div", { class: "ibs-bar" }, [
      el("div", { class: "ibs-bar-fill", style: `width:${bar.pct}%;` })
    ])
  ]);
}

export function barWithText(label, textValue, maxValue = 0) {
  if (!textValue || String(textValue).trim() === "") return null;
  const pct = parseBar(textValue, maxValue)?.pct ?? 0;

  return el("div", { class: "ibs-field" }, [
    el("div", { class: "ibs-field-label" }, [label]),
    el("div", { class: "ibs-bar" }, [
      el("div", { class: "ibs-bar-fill", style: `width:${pct}%;` })
    ]),
    el("div", { class: "ibs-field-value subtle" }, [String(textValue)]),
  ]);
}

// A field's fixed max ("Current / max" bars with a max set), else 0
function barMaxOf(f) {
  return f?.barFormat === "ratio" && Number(f.barMax) > 0 ? Number(f.barMax) : 0;
}

// 18 -> "18", 2.5 -> "2.5", 0.30000000000000004 -> "0.3"
function fmtNumber(n) {
  return String(Math.round(n * 100) / 100);
}

export function normalizeForCompare(v) {
  return String(v ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

// Glow on values that changed since the previous board, plus a +/- badge for bars
export function decorateChange(node, key, value, isBar, maxValue = 0) {
  if (!node || !prefs.highlightChanges || !view.previousBoard) return node;
  const before = view.previousBoard[key];
  if (before === undefined || normalizeForCompare(before) === normalizeForCompare(value)) return node;

  node.classList.add("ibs-changed");
  node.setAttribute("title", `Before: ${before}`);

  if (isBar) {
    const a = parseBar(before, maxValue);
    const b = parseBar(value, maxValue);
    // Same kind: difference in its own units (18/20 -> 15/20 is ▼3); else in percent points
    const diff = a && b ? (a.kind === b.kind ? b.current - a.current : Math.round(b.pct - a.pct)) : 0;
    if (diff) {
      const badge = el("span", { class: `ibs-delta ${diff > 0 ? "up" : "down"}` }, [`${diff > 0 ? "▲" : "▼"}${fmtNumber(Math.abs(diff))}`]);
      node.querySelector(".ibs-field-label")?.append(badge);
    }
  }
  return node;
}

export function renderBoard(data, prevData = null) {
  view.currentBoard = data && Object.keys(data).length ? data : null;
  view.previousBoard = prevData && Object.keys(prevData).length ? prevData : null;
  if (!content) return;
  content.innerHTML = "";

  if (!data || Object.keys(data).length === 0) {
    content.append(emptyState());
    return;
  }

  const usedKeys = new Set();
  const nodes = [];

  for (const sec of active.layout.sections || []) {
    const bodyNodes = [];
    for (const f of sec.fields || []) {
      if (!f?.key) continue;

      const key = String(f.key);
      const label = f.label ? String(f.label) : key;
      const value = data[key];
      const subtle = !!f.subtle;

      let node = null;
      switch (f.display) {
        case "chips":
          node = chips(label, splitToChips(value));
          break;
        case "mono":
          node = field(label, value, { mono: true, subtle });
          break;
        case "bar_only":
          node = barOnly(label, value, barMaxOf(f));
          break;
        case "bar_text":
          node = barWithText(label, value, barMaxOf(f));
          break;
        case "text":
        default:
          node = field(label, value, { subtle });
          break;
      }

      if (node) {
        usedKeys.add(key);
        decorateChange(node, key, value, f.display === "bar_only" || f.display === "bar_text", barMaxOf(f));
        bodyNodes.push(node);
      }
    }

    if (bodyNodes.length) nodes.push(section(sec.title || "Section", bodyNodes));
  }

  for (const n of nodes) content.append(n);

  const extras = Object.entries(data).filter(([k]) => !usedKeys.has(k));
  if (extras.length) {
    content.append(section(active.layout.extrasSectionTitle || "Extra",
      extras.map(([k, v]) => decorateChange(field(k, v, { subtle: true }), k, v, false))
    ));
  }
}
