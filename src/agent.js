import { languageFromFilename } from "./highlight.js";
import { isPng, readText } from "./png.js";
import { altText as describe } from "./describe.js";
import { prepare } from "./render.js";
import { countSecrets, redactCode } from "./secrets.js";
import { DEFAULT_STATE, encodeShare, parsePrintPayload, PRINT_KEYWORD, sanitizeState } from "./state.js";
import { extractSvgPayload, renderSvg } from "./svg.js";
import { FORMATS, FRAMES, MARGINS, STOCKS, THEMES } from "./themes.js";

export const STYLE_OPTIONS = {
  stock: Object.keys(STOCKS),
  theme: Object.keys(THEMES),
  frame: Object.keys(FRAMES),
  format: Object.keys(FORMATS),
  margin: Object.keys(MARGINS),
};

/** "3-5,9" or [3, "7-8"] → sorted unique 1-based line numbers. */
export function parseLineSpec(spec) {
  if (spec === undefined || spec === null || spec === "") return [];
  const items = Array.isArray(spec) ? spec : String(spec).split(",");
  const out = new Set();
  for (const item of items) {
    const match = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(String(item));
    if (!match) throw new Error(`Bad line spec "${item}". Use numbers and ranges like 3-5,9.`);
    const from = Number(match[1]);
    const to = Number(match[2] ?? match[1]);
    if (to < from) throw new Error(`Bad range "${item}": end is before start.`);
    if (to - from > 10_000) throw new Error(`Range "${item}" is too large.`);
    for (let line = from; line <= to; line += 1) out.add(line);
  }
  return [...out].sort((a, b) => a - b);
}

function parseNotes(notes) {
  if (!notes) return [];
  if (Array.isArray(notes)) {
    return notes.map((note) => {
      if (typeof note === "string") {
        const match = /^\s*(\d+)\s*[:=]\s*([\s\S]+)$/.exec(note);
        if (!match) throw new Error(`Bad note "${note}". Use "LINE:text", e.g. "12:retries with backoff".`);
        return { line: Number(match[1]), text: match[2].trim() };
      }
      return { line: Number(note.line), text: String(note.text ?? "").trim() };
    });
  }
  return Object.entries(notes).map(([line, text]) => ({ line: Number(line), text: String(text).trim() }));
}

const basename = (path) => String(path).split(/[\\/]/).pop();

/**
 * Builds a valid Unfold state from agent-friendly options.
 * Line numbers in `focus`, `add`, `del`, `notes` and `lines` are 1-based lines of the original file.
 */
export function buildState(options) {
  if (typeof options.code !== "string") throw new Error("No code given. Pass a file path or code.");
  let code = options.code.replace(/\r\n?/g, "\n").replace(/\n+$/, "");
  let startLine = Number.isInteger(options.startLine) ? options.startLine : 1;
  if (options.lines) {
    const range = parseLineSpec(options.lines);
    const from = range[0];
    const to = range[range.length - 1];
    const all = code.split("\n");
    if (from > all.length) throw new Error(`Line ${from} is past the end of the file (${all.length} lines).`);
    code = all.slice(from - 1, to).join("\n");
    startLine = from;
  }
  const lineCount = code.split("\n").length;
  const toIndex = (line) => {
    const index = line - startLine;
    if (index < 0 || index >= lineCount) throw new Error(`Line ${line} is outside the snippet (lines ${startLine}–${startLine + lineCount - 1}).`);
    return index;
  };
  const marks = {};
  for (const type of ["focus", "add", "del"]) {
    for (const line of parseLineSpec(options[type])) marks[toIndex(line)] = type;
  }
  const notes = {};
  for (const { line, text } of parseNotes(options.notes)) if (text) notes[toIndex(line)] = text;

  for (const [key, allowed] of Object.entries(STYLE_OPTIONS)) {
    if (options[key] !== undefined && !allowed.includes(options[key])) throw new Error(`Unknown ${key} "${options[key]}". Choose one of: ${allowed.join(", ")}.`);
  }
  const stock = options.stock || DEFAULT_STATE.stock;
  const title = options.title ?? (options.path ? basename(options.path) : "snippet");
  const language = options.language || (options.path && languageFromFilename(options.path)) || "auto";
  return sanitizeState({
    code,
    title,
    language,
    stock,
    theme: options.theme || STOCKS[stock].theme,
    frame: options.frame,
    format: options.format,
    margin: options.margin,
    lineNumbers: options.lineNumbers ?? true,
    redact: options.redact ?? true,
    showSignature: options.signature === false ? false : options.showSignature ?? Boolean(options.signature),
    signature: typeof options.signature === "string" ? options.signature : "",
    scale: options.scale,
    startLine,
    marks,
    notes,
  });
}

export const embeddedCode = (state) => (state.redact ? redactCode(state.code) : state.code);

export function summarize(state) {
  const model = prepare(state);
  const secretCount = countSecrets(model.secrets);
  return { language: model.languageLabel, secretCount, altText: describe(state, { languageLabel: model.languageLabel, secretCount }) };
}

export function svgFor(state) {
  return renderSvg(state, { embedCode: embeddedCode(state) });
}

/** Share links never contain redacted secrets. `&dl` makes the app download the PNG on open. */
export async function shareLinks(state, baseUrl) {
  if (!baseUrl) return null;
  const encoded = await encodeShare({ ...state, code: embeddedCode(state) });
  const base = baseUrl.replace(/[#?].*$/, "").replace(/\/?$/, "/");
  return { edit: `${base}#p=${encoded}`, png: `${base}#p=${encoded}&dl` };
}

/** Recovers the state folded into an Unfold PNG or SVG, or `null`. */
export function readImage(bytes) {
  if (isPng(bytes)) return parsePrintPayload(readText(bytes, PRINT_KEYWORD) || "");
  const text = new TextDecoder().decode(bytes);
  const payload = extractSvgPayload(text);
  return payload ? parsePrintPayload(payload) : null;
}
