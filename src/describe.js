const DEFINITION_PATTERNS = [
  /\b(?:function|def|fn|func|fun)\s+\*?\s*([A-Za-z_$][\w$]*)/g,
  /\bclass\s+([A-Za-z_$][\w$]*)/g,
  /\b(?:interface|type|struct|enum|trait|record)\s+([A-Z][\w$]*)/g,
  /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/g,
];

/** Names of functions, classes, and types defined in the snippet, in order of appearance. */
export function definitions(code) {
  const found = [];
  for (const pattern of DEFINITION_PATTERNS) {
    for (const match of code.matchAll(pattern)) found.push({ name: match[1], index: match.index });
  }
  return [...new Set(found.sort((a, b) => a.index - b.index).map((d) => d.name))];
}

/** Turns zero-based line indexes into a human list such as "lines 2–4 and 9". */
export function describeLines(indexes, firstLine = 1) {
  const sorted = [...new Set(indexes)].sort((a, b) => a - b).map((i) => i + firstLine);
  if (!sorted.length) return "";
  const ranges = [];
  for (const line of sorted) {
    const last = ranges[ranges.length - 1];
    if (last && line === last[1] + 1) last[1] = line;
    else ranges.push([line, line]);
  }
  const parts = ranges.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`));
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
  return `${sorted.length === 1 ? "line" : "lines"} ${list}`;
}

const listNames = (names) => {
  const shown = names.slice(0, 3).map((n) => `\`${n}\``);
  const more = names.length - shown.length;
  if (more > 0) return `${shown.join(", ")} and ${more} more`;
  return shown.length > 1 ? `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}` : shown[0];
};

/** Generates screen-reader friendly alt text that describes, rather than recites, the code. */
export function altText(state, { languageLabel, secretCount = 0 }) {
  const lineCount = state.code.split("\n").length;
  const title = state.title.trim();
  const parts = [`Code image${title ? ` of ${title}` : ""}: ${lineCount} ${lineCount === 1 ? "line" : "lines"} of ${languageLabel}.`];
  const names = definitions(state.code);
  if (names.length) parts.push(`Defines ${listNames(names)}.`);
  const byMark = (type) => Object.entries(state.marks).filter(([, mark]) => mark === type).map(([line]) => Number(line));
  const focus = byMark("focus");
  if (focus.length) parts.push(`Highlights ${describeLines(focus, state.startLine)}.`);
  const added = byMark("add");
  const removed = byMark("del");
  if (added.length || removed.length) {
    const diff = [added.length && `${describeLines(added, state.startLine)} as added`, removed.length && `${describeLines(removed, state.startLine)} as removed`].filter(Boolean);
    parts.push(`Marks ${diff.join(" and ")}.`);
  }
  const notes = Object.entries(state.notes).sort(([a], [b]) => a - b);
  for (const [line, note] of notes) parts.push(`Note on line ${Number(line) + state.startLine}: “${note.trim()}”.`);
  if (state.redact && secretCount) parts.push(`${secretCount} ${secretCount === 1 ? "secret is" : "secrets are"} redacted.`);
  parts.push("The source code is embedded in the image file.");
  return parts.join(" ");
}
