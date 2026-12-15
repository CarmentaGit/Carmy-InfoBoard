// Thin helpers around SillyTavern's API: context, popups, toasts, debug log.
import { prefs } from "./state.js";
import { el } from "./utils.js";

export function log(...args) {
  if (prefs.debug) console.log("[IBS]", ...args);
}

// SillyTavern API Helpers
export function getSTContext() {
  try {
    if (typeof SillyTavern !== "undefined" && SillyTavern.getContext) {
      return SillyTavern.getContext();
    }
  } catch (e) {
    console.warn("[IBS] Could not get SillyTavern context:", e);
  }
  return null;
}

// ST popups instead of native prompt/alert/confirm (those are blocked in some mobile webviews)
export async function popupInput(message, defaultValue = "") {
  const ctx = getSTContext();
  if (ctx?.callGenericPopup && ctx?.POPUP_TYPE) {
    const res = await ctx.callGenericPopup(message, ctx.POPUP_TYPE.INPUT, defaultValue);
    return typeof res === "string" ? res : null;
  }
  return window.prompt(message, defaultValue);
}

export async function popupConfirm(message) {
  const ctx = getSTContext();
  if (ctx?.callGenericPopup && ctx?.POPUP_TYPE) {
    const res = await ctx.callGenericPopup(message, ctx.POPUP_TYPE.CONFIRM);
    return !!res;
  }
  return window.confirm(message);
}

export function showToast(message, type = "info") {
  // Try to use ST's toast if available
  const context = getSTContext();
  if (context?.toastr) {
    if (type === "error") context.toastr.error(message);
    else if (type === "warning") context.toastr.warning(message);
    else if (type === "success") context.toastr.success(message);
    else context.toastr.info(message);
    return;
  }

  // Fallback: simple toast
  const bgColors = {
    error: "rgba(255,80,80,0.9)",
    warning: "rgba(255,180,50,0.9)",
    success: "rgba(74,200,120,0.9)",
    info: "rgba(74,163,255,0.9)"
  };
  const toast = el("div", {
    class: "ibs-toast",
    // Position and look live in style.css (.ibs-toast); only the color is set here
    style: `background: ${bgColors[type] || bgColors.info};`,
  }, [message]);

  document.body.append(toast);
  setTimeout(() => toast.remove(), 3000);
}
