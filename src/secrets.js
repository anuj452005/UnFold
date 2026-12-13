const WHOLE_MATCH_PATTERNS = [
  ["AWS access key", /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g],
  ["GitHub token", /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b/g],
  ["API key", /\bsk-(?:proj-|ant-(?:api\d+-)?)?[A-Za-z0-9_-]{20,}/g],
  ["Stripe key", /\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g],
  ["Slack token", /\bxox[abprs]-[A-Za-z0-9-]{10,}/g],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{35}\b/g],
  ["JWT", /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g],
];

// Only the captured value is hidden so the surrounding code stays readable.
const VALUE_PATTERNS = [
  ["Credential", /(?:pass(?:word|wd)?|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|client[_-]?secret|auth[_-]?token|bearer)["']?\s*(?::|=|:=|=>)\s*["'`]([^"'`\s]{6,})["'`]/gid],
  ["Bearer token", /\bBearer\s+([A-Za-z0-9._~+/-]{16,}=*)/gd],
  ["Connection password", /\b[a-z][a-z0-9+.-]*:\/\/[^:\s/@]+:([^@\s/]{3,})@/gid],
];

function merge(ranges) {
  const sorted = ranges.sort((a, b) => a.start - b.start);
  const out = [];
  for (const range of sorted) {
    const last = out[out.length - 1];
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end);
    else out.push({ ...range });
  }
  return out;
}

/** Finds secret-looking spans in one line. Returns sorted, merged `{ start, end, kind }` ranges. */
export function findSecretsInLine(line) {
  const ranges = [];
  for (const [kind, re] of WHOLE_MATCH_PATTERNS) {
    for (const match of line.matchAll(re)) ranges.push({ start: match.index, end: match.index + match[0].length, kind });
  }
  for (const [kind, re] of VALUE_PATTERNS) {
    for (const match of line.matchAll(re)) {
      const [start, end] = match.indices[1];
      ranges.push({ start, end, kind });
    }
  }
  return merge(ranges);
}

/** Per-line secret ranges, including multi-line PEM private key bodies. */
export function findSecrets(lines) {
  let inKey = false;
  return lines.map((line) => {
    if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(line)) {
      inKey = !/-----END [A-Z ]*PRIVATE KEY-----/.test(line);
      return [];
    }
    if (inKey) {
      if (/-----END [A-Z ]*PRIVATE KEY-----/.test(line)) {
        inKey = false;
        return [];
      }
      const start = line.length - line.trimStart().length;
      return line.trim() ? [{ start, end: line.trimEnd().length, kind: "Private key" }] : [];
    }
    return findSecretsInLine(line);
  });
}

export function countSecrets(rangesByLine) {
  return rangesByLine.reduce((total, ranges) => total + ranges.length, 0);
}

/** Replaces secret spans with bullets so they never leave the browser. */
export function redactCode(code) {
  const lines = code.split("\n");
  const rangesByLine = findSecrets(lines);
  return lines.map((line, index) => {
    let out = line;
    for (const { start, end } of [...rangesByLine[index]].reverse()) {
      out = `${out.slice(0, start)}${"•".repeat(Math.min(12, Math.max(6, end - start)))}${out.slice(end)}`;
    }
    return out;
  }).join("\n");
}
