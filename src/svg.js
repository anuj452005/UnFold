import { computeScene, FONTS, LAYOUT, prepare } from "./render.js";
import { printPayload } from "./state.js";
import { STOCKS, THEMES } from "./themes.js";

const { CODE_PX, LINE_H, PAD_X, PAD_Y, RADIUS, NOTE_GAP, NOTE_PX, NOTE_LH } = LAYOUT;
const FONT_IMPORT = "https://fonts.googleapis.com/css2?family=Caveat:wght@500&family=Instrument+Sans:wght@400;600&family=Instrument+Serif:ital@1&family=JetBrains+Mono:ital,wght@0,400;0,600;1,400&display=swap";

// Average advance widths (em) for the bundled faces; JetBrains Mono is exactly 0.6em.
const ADVANCE = { code: 0.6, sans: 0.54, serif: 0.42, hand: 0.4 };

/** A canvas-like measuring context so the canvas layout can run without a canvas. */
export function measuringContext() {
  let font = `${CODE_PX}px ${FONTS.code}`;
  return {
    get font() { return font; },
    set font(value) { font = value; },
    measureText(text) {
      const size = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] || CODE_PX);
      const face = font.includes("JetBrains") ? "code" : font.includes("Caveat") ? "hand" : font.includes("Serif") ? "serif" : "sans";
      return { width: [...text].length * size * ADVANCE[face] };
    },
  };
}

const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n = (value) => Math.round(value * 100) / 100;
const charW = CODE_PX * ADVANCE.code;

function texture(stock, width, height) {
  if (!stock.bg) return "";
  const base = `<rect width="${width}" height="${height}" fill="${stock.bg}"/>`;
  if (stock.texture === "grain") {
    return `${base}<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 0.27 0 0 0 0 0.19 0 0 0 0 0.08 0 0 0 0.11 0"/></filter><rect width="${width}" height="${height}" filter="url(#grain)"/>`;
  }
  if (stock.texture === "halftone") {
    return `${base}<defs><pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="8" cy="8" r="5.5" fill="${stock.textureColor}"/></pattern><radialGradient id="fade" cx="${width}" cy="0" r="${n(Math.hypot(width, height) * 0.75)}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity="0.45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><mask id="fadeMask"><rect width="${width}" height="${height}" fill="url(#fade)"/></mask></defs><rect width="${width}" height="${height}" fill="url(#dots)" mask="url(#fadeMask)"/>`;
  }
  if (stock.texture === "grid") {
    return `${base}<defs><pattern id="minor" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="${stock.textureColor}" stroke-width="0.6"/></pattern><pattern id="major" width="120" height="120" patternUnits="userSpaceOnUse"><path d="M120 0H0V120" fill="none" stroke="${stock.textureColor}" stroke-width="1.2"/></pattern></defs><rect width="${width}" height="${height}" fill="url(#minor)"/><rect width="${width}" height="${height}" fill="url(#major)"/>`;
  }
  if (stock.texture === "glow") {
    return `${base}<defs><radialGradient id="glow" cx="${n(width * 0.12)}" cy="${height}" r="${n(Math.max(width, height) * 0.85)}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ff5b1f" stop-opacity="0.26"/><stop offset="1" stop-color="#ff5b1f" stop-opacity="0"/></radialGradient></defs><rect width="${width}" height="${height}" fill="url(#glow)"/>`;
  }
  return base;
}

function tokenSpans(tokens, ranges, x, y, theme) {
  const out = [];
  let col = 0;
  let cx = x;
  for (const token of tokens) {
    const color = theme[token.type] || theme.text;
    const italic = token.type === "comment" ? ' font-style="italic"' : "";
    let s = 0;
    while (s < token.text.length) {
      const abs = col + s;
      const inside = ranges.find((r) => abs >= r.start && abs < r.end);
      const next = ranges.find((r) => r.start > abs);
      const e = inside ? Math.min(token.text.length, inside.end - col) : next ? Math.min(token.text.length, next.start - col) : token.text.length;
      const piece = token.text.slice(s, e);
      const w = [...piece].length * charW;
      if (inside) {
        out.push(`<rect x="${n(cx)}" y="${n(y - 8)}" width="${n(w)}" height="16" rx="4" fill="${theme.redact}" fill-opacity="0.88"/><rect x="${n(cx)}" y="${n(y - 8)}" width="${n(w)}" height="16" rx="4" fill="url(#hatch)"/>`);
      } else if (piece.trim()) {
        out.push(`<text x="${n(cx)}" y="${n(y)}" fill="${color}"${italic}>${esc(piece.replace(/ /g, "\u00a0"))}</text>`);
      }
      cx += w;
      s = e;
    }
    col += token.text.length;
  }
  return out.join("");
}

/** Renders a state to a standalone SVG string that carries its own source in `<metadata>`. */
export function renderSvg(state, { embedCode = state.code } = {}) {
  const model = prepare(state);
  const scene = computeScene(measuringContext(), state, model);
  const stock = STOCKS[state.stock];
  const theme = THEMES[state.theme];
  const { width, height, k, ox, oy, cardW, cardH, captionH, header, signW, numW } = scene;
  const r = RADIUS[state.frame];
  const title = state.title.trim() || "untitled";
  const label = model.languageLabel.toUpperCase();
  const parts = [];

  if (captionH) {
    parts.push(`<text x="2" y="38" font-family='${FONTS.serif}' font-style="italic" font-size="34" fill="${stock.ink}">${esc(title)}</text>`);
    parts.push(`<text x="${cardW}" y="36" text-anchor="end" font-family='${FONTS.code}' font-weight="600" font-size="11" letter-spacing="1.5" fill="${stock.muted}">${esc(label)}</text>`);
  }
  const y = captionH;
  if (stock.shadow.type === "offset") parts.push(`<rect x="8" y="${y + 8}" width="${cardW}" height="${cardH}" rx="${r}" fill="${stock.shadow.color}"/>`);
  parts.push(`<rect x="0" y="${y}" width="${cardW}" height="${cardH}" rx="${r}" fill="${theme.bg}"${stock.shadow.type === "soft" ? ' filter="url(#soft)"' : ""}/>`);
  parts.push(`<g clip-path="url(#card)">`);
  if (state.frame === "card") {
    const rules = [];
    for (let ly = y + PAD_Y + LINE_H; ly < y + cardH - PAD_Y / 2; ly += LINE_H) rules.push(`M0 ${ly + 0.5}H${cardW}`);
    parts.push(`<path d="${rules.join("")}" stroke="${theme.text}" stroke-opacity="0.07"/><path d="M18.5 ${y}V${y + cardH}" stroke="${theme.keyword}" stroke-opacity="0.35"/>`);
  }
  if (header) {
    parts.push(`<rect x="0" y="${y}" width="${cardW}" height="${header}" fill="${theme.header}"/><path d="M0 ${y + header - 0.5}H${cardW}" stroke="${theme.border}" stroke-opacity="0.35"/>`);
    const mid = y + header / 2 + 4.5;
    if (state.frame === "editor") {
      const tabW = Math.min(cardW - 120, [...title].length * 13 * ADVANCE.sans + 46);
      const tx = 14;
      const ty = y + 9;
      parts.push(`<path d="M${tx} ${y + header + 1}V${ty + 8}Q${tx} ${ty} ${tx + 8} ${ty}H${n(tx + tabW - 8)}Q${n(tx + tabW)} ${ty} ${n(tx + tabW)} ${ty + 8}V${y + header + 1}" fill="${theme.bg}" stroke="${theme.border}" stroke-opacity="0.35"/>`);
      const tabMid = ty + (header - 9) / 2 + 1;
      parts.push(`<circle cx="${tx + 16}" cy="${tabMid}" r="4" fill="${theme.keyword}"/><text x="${tx + 28}" y="${tabMid + 4.5}" font-family='${FONTS.sans}' font-weight="600" font-size="13" fill="${theme.text}">${esc(title)}</text>`);
    } else {
      parts.push(`<text x="20" y="${mid}" font-family='${FONTS.code}' font-size="13"><tspan fill="${theme.keyword}">❯ </tspan><tspan fill="${theme.muted}">cat </tspan><tspan fill="${theme.text}">${esc(title)}</tspan></text>`);
    }
    parts.push(`<text x="${cardW - 18}" y="${mid}" text-anchor="end" font-family='${FONTS.code}' font-weight="600" font-size="11" letter-spacing="1.5" fill="${theme.muted}">${esc(label)}</text>`);
  }

  const top = y + header + PAD_Y;
  const x0 = PAD_X;
  const anyFocus = Object.values(state.marks).includes("focus");
  const rows = [];
  model.lines.forEach((tokens, i) => {
    const ly = top + i * LINE_H;
    const base = ly + LINE_H / 2 + 5.5;
    const mark = state.marks[i];
    if (mark === "add" || mark === "del") {
      rows.push(`<rect x="0" y="${ly}" width="${cardW}" height="${LINE_H}" fill="${mark === "add" ? theme.add : theme.del}"/><rect x="0" y="${ly}" width="3" height="${LINE_H}" fill="${mark === "add" ? theme.addSign : theme.delSign}"/>`);
    } else if (mark === "focus") {
      rows.push(`<rect x="0" y="${ly}" width="${cardW}" height="${LINE_H}" fill="${theme.keyword}" fill-opacity="0.1"/><rect x="0" y="${ly}" width="3" height="${LINE_H}" fill="${theme.keyword}" fill-opacity="0.9"/>`);
    }
    const line = [];
    if (signW && (mark === "add" || mark === "del")) {
      line.push(`<text x="${x0 - 4}" y="${base}" font-weight="600" fill="${mark === "add" ? theme.addSign : theme.delSign}">${mark === "add" ? "+" : "−"}</text>`);
    }
    if (numW) line.push(`<text x="${x0 + signW + numW - 18}" y="${base}" text-anchor="end" fill="${mark ? theme.muted : theme.lineNo}">${state.startLine + i}</text>`);
    line.push(tokenSpans(tokens, model.secrets[i] || [], x0 + signW + numW, base, theme));
    rows.push(anyFocus && !mark ? `<g opacity="0.3">${line.join("")}</g>` : line.join(""));
  });
  parts.push(`<g font-family='${FONTS.code}' font-size="${CODE_PX}">${rows.join("")}</g>`);
  parts.push(`</g>`);
  parts.push(`<rect x="0.75" y="${y + 0.75}" width="${cardW - 1.5}" height="${cardH - 1.5}" rx="${r}" fill="none" stroke="${theme.border}" stroke-width="1.5"/>`);

  const noteX = cardW + NOTE_GAP;
  for (const note of scene.notes) {
    const ty = note.top + NOTE_LH / 2;
    const ay = note.anchorY;
    const sx = noteX - 8;
    const ex = cardW + 14;
    const cx = (sx + ex) / 2;
    const cy = (ty + ay) / 2 - 14;
    const angle = Math.atan2(ay - cy, ex - cx);
    const head = [angle - 0.5, angle + 0.5].map((a) => `M${n(ex)} ${n(ay)}L${n(ex - 8 * Math.cos(a))} ${n(ay - 8 * Math.sin(a))}`).join("");
    parts.push(`<circle cx="${cardW}" cy="${n(ay)}" r="5" fill="${stock.accent}"/><path d="M${n(sx)} ${n(ty)}Q${n(cx)} ${n(cy)} ${n(ex)} ${n(ay)}${head}" fill="none" stroke="${stock.accent}" stroke-width="1.8" stroke-linecap="round"/>`);
    const text = note.wrapped.map((lineText, index) => `<tspan x="${noteX}" y="${n(note.top + index * NOTE_LH + NOTE_LH / 2 + 7)}">${esc(lineText)}</tspan>`).join("");
    parts.push(`<text font-family='${FONTS.hand}' font-size="${NOTE_PX}" fill="${stock.accent}">${text}</text>`);
  }

  if (scene.sigH) {
    const sy = scene.contentH + 39;
    const handle = state.signature.trim();
    if (handle) parts.push(`<text x="2" y="${sy}" font-family='${FONTS.sans}' font-weight="600" font-size="15" fill="${stock.ink}">${esc(handle)}</text>`);
    const badge = "source inside · unfold";
    const fx = cardW - 12;
    const fy = sy - 11;
    parts.push(`<text x="${cardW - 20}" y="${sy}" text-anchor="end" font-family='${FONTS.sans}' font-size="13" fill="${stock.muted}">${badge}</text>`);
    parts.push(`<path d="M${n(fx)} ${fy}h7.44l4.56 4.56V${fy + 12}H${n(fx)}Z" fill="none" stroke="${stock.muted}" stroke-width="1.4"/><path d="M${n(fx + 7.44)} ${fy}v4.56H${n(fx + 12)}Z" fill="${stock.muted}"/>`);
  }

  const payload = printPayload(state, embedCode).replace(/]]>/g, "]]]]><![CDATA[>");
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">`,
    `<title>${esc(title)}</title>`,
    `<metadata id="unfold-source"><![CDATA[${payload}]]></metadata>`,
    `<style><![CDATA[@import url('${FONT_IMPORT}');]]></style>`,
    `<defs><clipPath id="card"><rect x="0" y="${captionH}" width="${cardW}" height="${cardH}" rx="${r}"/></clipPath>`,
    `<pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="6" fill="${theme.bg}" fill-opacity="0.28"/></pattern>`,
    `<filter id="soft" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="18" stdDeviation="24" flood-color="#000" flood-opacity="0.45"/></filter></defs>`,
    texture(stock, width, height),
    `<g transform="translate(${n(ox)} ${n(oy)}) scale(${n(k)})">`,
    parts.join(""),
    `</g></svg>`,
  ].join("\n");
}

/** Pulls the Unfold payload JSON out of an SVG produced by `renderSvg`, or `null`. */
export function extractSvgPayload(svg) {
  const match = /<metadata id="unfold-source"><!\[CDATA\[([\s\S]*?)\]\]><\/metadata>/.exec(svg);
  return match ? match[1].replace(/]]]]><!\[CDATA\[>/g, "]]>") : null;
}
