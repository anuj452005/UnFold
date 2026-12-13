import { LANGUAGES } from "./highlight.js";
import { FORMATS, FRAMES, MARGINS, MARK_TYPES, STOCKS, THEMES } from "./themes.js";

export const SAMPLE_CODE = `// A tiny token bucket rate limiter
export function createLimiter(capacity: number, perSecond: number) {
  let tokens = capacity;
  let last = Date.now();

  return function take(): boolean {
    const now = Date.now();
    tokens = Math.min(capacity, tokens + ((now - last) / 1000) * perSecond);
    last = now;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}

const OPENAI_KEY = "sk-proj-9f8a7b6c5d4e3f2a1b0c9d8e7f6a";`;

export const DEFAULT_STATE = Object.freeze({
  v: 1,
  code: SAMPLE_CODE,
  title: "rate-limit.ts",
  language: "auto",
  stock: "paper",
  theme: "ink",
  frame: "editor",
  format: "auto",
  margin: "m",
  lineNumbers: true,
  redact: true,
  showSignature: true,
  signature: "@yourhandle",
  scale: 2,
  startLine: 1,
  marks: { 7: "focus", 8: "focus" },
  notes: { 7: "refills by elapsed time — no timers" },
});

const pick = (value, allowed, fallback) => (Object.hasOwn(allowed, value) ? value : fallback);
const text = (value, fallback, max) => (typeof value === "string" ? value.slice(0, max) : fallback);
const bool = (value, fallback) => (typeof value === "boolean" ? value : fallback);

function lineMap(value, accept, lineCount) {
  const out = {};
  if (!value || typeof value !== "object") return out;
  for (const [key, entry] of Object.entries(value)) {
    const line = Number(key);
    if (Number.isInteger(line) && line >= 0 && line < lineCount && accept(entry)) out[line] = entry;
  }
  return out;
}

/** Coerces untrusted input (URL, storage, image metadata) into a valid state. */
export function sanitizeState(input) {
  const src = input && typeof input === "object" ? input : {};
  const code = text(src.code, DEFAULT_STATE.code, 50_000).replace(/\r\n?/g, "\n");
  const lineCount = code.split("\n").length;
  const languages = { auto: true, ...LANGUAGES };
  return {
    v: 1,
    code,
    title: text(src.title, DEFAULT_STATE.title, 60),
    language: pick(src.language, languages, "auto"),
    stock: pick(src.stock, STOCKS, DEFAULT_STATE.stock),
    theme: pick(src.theme, THEMES, DEFAULT_STATE.theme),
    frame: pick(src.frame, FRAMES, DEFAULT_STATE.frame),
    format: pick(src.format, FORMATS, DEFAULT_STATE.format),
    margin: pick(src.margin, MARGINS, DEFAULT_STATE.margin),
    lineNumbers: bool(src.lineNumbers, DEFAULT_STATE.lineNumbers),
    redact: bool(src.redact, DEFAULT_STATE.redact),
    showSignature: bool(src.showSignature, DEFAULT_STATE.showSignature),
    signature: text(src.signature, DEFAULT_STATE.signature, 40),
    scale: [1, 2, 3].includes(src.scale) ? src.scale : DEFAULT_STATE.scale,
    startLine: Number.isInteger(src.startLine) && src.startLine >= 1 && src.startLine <= 1_000_000 ? src.startLine : 1,
    marks: lineMap(src.marks, (mark) => MARK_TYPES.includes(mark), lineCount),
    notes: lineMap(src.notes, (note) => typeof note === "string" && note.trim().length > 0, lineCount),
  };
}

/**
 * Keeps line marks and notes attached to the same code after an edit.
 * Lines after the first changed line move by the change in line count;
 * lines removed by the edit lose their annotations.
 */
export function shiftAnnotations(previousCode, nextCode, marks, notes) {
  const before = previousCode.split("\n");
  const after = nextCode.split("\n");
  const delta = after.length - before.length;
  let first = 0;
  while (first < before.length && first < after.length && before[first] === after[first]) first += 1;
  const move = (map) => {
    const out = {};
    for (const [key, value] of Object.entries(map)) {
      const line = Number(key);
      if (delta === 0 || line < first) {
        if (line < after.length) out[line] = value;
        continue;
      }
      if (delta < 0 && line < first - delta) continue;
      const next = line + delta;
      if (next >= 0 && next < after.length) out[next] = value;
    }
    return out;
  };
  return { marks: move(marks), notes: move(notes) };
}

const toBase64Url = (bytes) => {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const fromBase64Url = (value) => {
  const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
};

async function pipe(bytes, stream) {
  const response = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await response.arrayBuffer());
}

/** Encodes state for a share link: `z` + deflate-raw + base64url, or `j` + base64url JSON. */
export async function encodeShare(state) {
  const json = new TextEncoder().encode(JSON.stringify(state));
  if (typeof CompressionStream === "function") return `z${toBase64Url(await pipe(json, new CompressionStream("deflate-raw")))}`;
  return `j${toBase64Url(json)}`;
}

export async function decodeShare(value) {
  try {
    const bytes = fromBase64Url(value.slice(1));
    let json;
    if (value[0] === "z") json = await pipe(bytes, new DecompressionStream("deflate-raw"));
    else if (value[0] === "j") json = bytes;
    else return null;
    return sanitizeState(JSON.parse(new TextDecoder().decode(json)));
  } catch {
    return null;
  }
}

export const PRINT_KEYWORD = "unfold";

export function printPayload(state, code) {
  return JSON.stringify({ app: "unfold", v: 1, state: { ...state, code } });
}

/** Parses the iTXt payload of an Unfold image back into a state, or `null`. */
export function parsePrintPayload(raw) {
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.app !== "unfold" || !parsed.state) return null;
    return sanitizeState(parsed.state);
  } catch {
    return null;
  }
}
