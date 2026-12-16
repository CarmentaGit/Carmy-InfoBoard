// Finding and parsing <info_board> blocks in message text.
import { prefs, active } from "./state.js";
import { clamp, escapeRegExp } from "./utils.js";

// Parsing
export function getAllExpectedKeysFromLayout() {
  const keys = new Set();
  for (const sec of active.layout.sections || []) {
    for (const f of sec.fields || []) {
      if (f?.key) keys.add(String(f.key));
    }
  }
  return keys.size ? Array.from(keys) : [
    "Posture","Clothes","Affinity","Mood","Emoji","Thought","Arousal","Location","Timezone","Objective"
  ];
}

export function looksLikeInfoBoard(text) {
  const expected = getAllExpectedKeysFromLayout();
  let hits = 0;
  for (const k of expected) {
    const re = new RegExp(`(^|\\n)\\s*${escapeRegExp(k)}\\s*:`, "i");
    if (re.test(text)) hits++;
  }
  // tolerant detection
  return hits >= Math.min(4, Math.max(2, expected.length));
}

export function maybeStripBrackets(value) {
  const v = String(value ?? "").trim();
  if (!prefs.stripOuterBrackets) return v;
  if (v.startsWith("[") && v.endsWith("]")) return v.slice(1, -1).trim();
  return v;
}

// "Key: Value" lines. A line without a known "Key:" continues the previous value,
// so multi-line values are no longer dropped.
export function parseKeyValueLines(text) {
  const lines = String(text || "").split("\n");
  const data = {};
  let lastKey = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("```") || /^<\/?info_board/i.test(line)) continue;
    const idx = line.indexOf(":");
    const key = idx > 0 ? line.slice(0, idx).trim() : "";
    // Keys are short labels; "Thought: "Hmm: what now?"" must not split on the 2nd colon
    if (key && key.length <= 40 && !/["“”]/.test(key)) {
      data[key] = maybeStripBrackets(line.slice(idx + 1).trim());
      lastKey = key;
    } else if (lastKey) {
      data[lastKey] = `${data[lastKey]} ${line}`.trim();
    }
  }
  return data;
}

export const INFOBOARD_TAG_RE = /<info_board[^>]*>([\s\S]*?)<\/info_board>/i;
export const CODE_BLOCK_RE = /```[^\n`]*\n?([\s\S]*?)```/g;

// Find the board inside one message's raw text. Returns { data, raw } or null.
export function extractBoardFromText(text) {
  const src = String(text || "");
  if (!src) return null;

  const candidates = [];
  const tagMatch = src.match(INFOBOARD_TAG_RE);
  if (tagMatch) {
    const inner = tagMatch[1];
    const codeInTag = [...inner.matchAll(CODE_BLOCK_RE)].map(m => m[1]);
    candidates.push(...codeInTag, inner);
  }
  // Any code block in the message that looks like a board (not just the first one)
  for (const m of src.matchAll(CODE_BLOCK_RE)) candidates.push(m[1]);

  for (const c of candidates) {
    if (!looksLikeInfoBoard(c)) continue;
    const data = parseKeyValueLines(c);
    if (Object.keys(data).length > 0) return { data };
  }
  return null;
}

// Remove board blocks from a message's text (used to keep old boards out of the prompt)
export function stripBoardsFromText(text) {
  let out = String(text || "").replace(/<info_board[^>]*>[\s\S]*?<\/info_board>/gi, "");
  out = out.replace(/```[^\n`]*\n?[\s\S]*?```/g, (m) => (looksLikeInfoBoard(m) ? "" : m));
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

const toNumber = (s) => parseFloat(String(s).replace(",", "."));

// Bar values: "45%" or "18/20" (also "18 out of 20"). Whichever comes first in the text wins.
// With a fixed max (field setting), a bare number like "15" counts as 15/max.
// Returns { pct (0-100), current, max, kind: "percent" | "ratio" } or null.
export function parseBar(value, fixedMax = 0) {
  if (value === null || value === undefined) return null;
  const s = String(value);
  const percent = s.match(/(-?\d+(?:[.,]\d+)?)\s*%/);
  const ratio = s.match(/(-?\d+(?:[.,]\d+)?)\s*(?:\/|\bout of\b)\s*(\d+(?:[.,]\d+)?)/i);

  if (percent && (!ratio || percent.index <= ratio.index)) {
    const n = toNumber(percent[1]);
    if (!Number.isFinite(n)) return null;
    return { pct: clamp(n, 0, 100), current: n, max: 100, kind: "percent" };
  }
  if (ratio) {
    const current = toNumber(ratio[1]);
    const max = toNumber(ratio[2]);
    if (!Number.isFinite(current) || !(max > 0)) return null;
    return { pct: clamp((current / max) * 100, 0, 100), current, max, kind: "ratio" };
  }
  const max = Number(fixedMax);
  const bare = max > 0 ? s.match(/-?\d+(?:[.,]\d+)?/) : null;
  if (bare) {
    const current = toNumber(bare[0]);
    if (Number.isFinite(current)) return { pct: clamp((current / max) * 100, 0, 100), current, max, kind: "ratio" };
  }
  return null;
}

export function getPercent(value) {
  return parseBar(value)?.pct ?? null;
}

export function splitToChips(value) {
  if (!value) return [];
  return String(value)
    .replace(/^\[|\]$/g, "")
    .split(",")
    .map(s => s.trim())
    .filter(Boolean)
    .slice(0, 12);
}
