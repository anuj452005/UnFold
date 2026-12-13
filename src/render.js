import { detectLanguage, LANGUAGES, tokenize } from "./highlight.js";
import { findSecrets } from "./secrets.js";
import { FORMATS, MARGINS, STOCKS, THEMES } from "./themes.js";

export const FONTS = {
  code: '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace',
  serif: '"Instrument Serif", Georgia, serif',
  sans: '"Instrument Sans", system-ui, sans-serif',
  hand: '"Caveat", "Segoe Print", "Bradley Hand", cursive',
};

/** Font descriptors the renderer needs; load them before painting so measurements are stable. */
export const FONT_FACES = [
  `15px ${FONTS.code}`,
  `italic 15px ${FONTS.code}`,
  `600 13px ${FONTS.sans}`,
  `italic 34px ${FONTS.serif}`,
  `22px ${FONTS.hand}`,
];

const CODE_PX = 15;
const LINE_H = 25;
const PAD_X = 26;
const PAD_Y = 22;
const HEADER = { editor: 46, terminal: 40, card: 0 };
const RADIUS = { editor: 14, terminal: 10, card: 4 };
const CAPTION_H = 58;
const NOTE_W = 230;
const NOTE_GAP = 44;
const NOTE_PX = 22;
const NOTE_LH = 24;
const SIGNATURE_H = 52;
const MAX_UPSCALE = 2;

/** Shared geometry so other painters (SVG) line up with the canvas renderer. */
export const LAYOUT = { CODE_PX, LINE_H, PAD_X, PAD_Y, RADIUS, NOTE_W, NOTE_GAP, NOTE_PX, NOTE_LH };

const codeFont = (italic = false) => `${italic ? "italic " : ""}${CODE_PX}px ${FONTS.code}`;

export function resolveLanguage(state) {
  return state.language === "auto" ? detectLanguage(state.code, state.title) : state.language;
}

/** Turns a state into what the renderer paints: tokens per line and secret ranges per line. */
export function prepare(state) {
  const language = resolveLanguage(state);
  const source = state.code.replace(/\t/g, "  ");
  const rawLines = source.split("\n");
  const lines = tokenize(source, language);
  const secrets = state.redact ? findSecrets(rawLines) : rawLines.map(() => []);
  return { language, languageLabel: LANGUAGES[language]?.label || "Plain text", lines, rawLines, secrets };
}

export function wrapText(ctx, text, maxWidth) {
  const out = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > maxWidth) {
        out.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    out.push(line);
  }
  return out;
}

/** Measures everything and decides the final image size and where the content block sits in it. */
export function computeScene(ctx, state, model) {
  ctx.font = codeFont();
  const lineWidths = model.lines.map((tokens) => tokens.reduce((w, t) => w + ctx.measureText(t.text).width, 0));
  const n = model.lines.length;
  const codeW = Math.ceil(Math.max(280, ...lineWidths));
  const hasDiff = Object.values(state.marks).some((m) => m === "add" || m === "del");
  const signW = hasDiff ? 22 : 0;
  const numW = state.lineNumbers ? Math.ceil(ctx.measureText(String(state.startLine + n - 1)).width) + 24 : 0;
  const header = HEADER[state.frame];
  const cardW = PAD_X * 2 + signW + numW + codeW;
  const cardH = header + PAD_Y * 2 + n * LINE_H;
  const captionH = state.frame === "card" ? CAPTION_H : 0;

  ctx.font = `${NOTE_PX}px ${FONTS.hand}`;
  const notes = [];
  let cursor = -Infinity;
  const entries = Object.entries(state.notes)
    .map(([line, text]) => [Number(line), text])
    .filter(([line, text]) => line < n && text.trim())
    .sort((a, b) => a[0] - b[0]);
  for (const [line, text] of entries) {
    const wrapped = wrapText(ctx, text.trim(), NOTE_W - 6);
    const anchorY = captionH + header + PAD_Y + line * LINE_H + LINE_H / 2;
    const top = Math.max(anchorY - NOTE_LH / 2, cursor + 14);
    notes.push({ line, wrapped, top, anchorY, number: notes.length + 1 });
    cursor = top + wrapped.length * NOTE_LH;
  }

  const notesW = notes.length ? NOTE_GAP + NOTE_W : 0;
  const contentH = Math.max(captionH + cardH, notes.length ? cursor + 8 : 0);
  const sigH = state.showSignature ? SIGNATURE_H : 0;
  const blockW = cardW + notesW + 8;
  const blockH = contentH + sigH + 8;
  const margin = MARGINS[state.margin];
  const size = FORMATS[state.format].size;
  let width;
  let height;
  let k = 1;
  if (size) {
    [width, height] = size;
    k = Math.min((width - margin * 2) / blockW, (height - margin * 2) / blockH, MAX_UPSCALE);
  } else {
    width = Math.ceil(blockW + margin * 2);
    height = Math.ceil(blockH + margin * 2);
  }
  return {
    width, height, k,
    ox: (width - blockW * k) / 2,
    oy: (height - blockH * k) / 2,
    n, codeW, signW, numW, header, cardW, cardH, captionH, notes, contentH, sigH, blockW, blockH,
  };
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function setLetterSpacing(ctx, value) {
  if ("letterSpacing" in ctx) ctx.letterSpacing = value;
}

function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let grainTile = null;
function grainPattern(ctx) {
  if (!grainTile) {
    const size = 220;
    grainTile = typeof OffscreenCanvas === "function" ? new OffscreenCanvas(size, size) : Object.assign(document.createElement("canvas"), { width: size, height: size });
    const g = grainTile.getContext("2d");
    const rand = mulberry32(7);
    for (let i = 0; i < 2600; i += 1) {
      const dark = rand() > 0.35;
      g.fillStyle = dark ? `rgba(70,48,20,${0.05 + rand() * 0.09})` : `rgba(255,255,255,${0.12 + rand() * 0.2})`;
      g.fillRect(rand() * size, rand() * size, rand() > 0.85 ? 1.6 : 1, 1);
    }
  }
  return ctx.createPattern(grainTile, "repeat");
}

function paintStock(ctx, stock, width, height) {
  if (!stock.bg) return;
  ctx.fillStyle = stock.bg;
  ctx.fillRect(0, 0, width, height);
  if (stock.texture === "grain") {
    ctx.fillStyle = grainPattern(ctx);
    ctx.fillRect(0, 0, width, height);
  } else if (stock.texture === "halftone") {
    const step = 16;
    const diagonal = Math.hypot(width, height);
    ctx.fillStyle = stock.textureColor;
    ctx.globalAlpha = 0.38;
    for (let y = step / 2; y < height; y += step) {
      for (let x = step / 2 + ((y / step) % 2 ? step / 2 : 0); x < width; x += step) {
        const reach = 1 - Math.hypot(width - x, y) / (diagonal * 0.75);
        if (reach <= 0) continue;
        ctx.beginPath();
        ctx.arc(x, y, Math.min(step * 0.42, 0.6 + reach * step * 0.45), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  } else if (stock.texture === "grid") {
    ctx.strokeStyle = stock.textureColor;
    for (let x = 0, i = 0; x <= width; x += 24, i += 1) {
      ctx.lineWidth = i % 5 === 0 ? 1.2 : 0.6;
      ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, height); ctx.stroke();
    }
    for (let y = 0, i = 0; y <= height; y += 24, i += 1) {
      ctx.lineWidth = i % 5 === 0 ? 1.2 : 0.6;
      ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(width, y + 0.5); ctx.stroke();
    }
  } else if (stock.texture === "glow") {
    const glow = ctx.createRadialGradient(width * 0.12, height, 0, width * 0.12, height, Math.max(width, height) * 0.85);
    glow.addColorStop(0, "rgba(255,91,31,0.26)");
    glow.addColorStop(1, "rgba(255,91,31,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  }
}

function paintRedaction(ctx, x, mid, w, theme) {
  ctx.save();
  roundRect(ctx, x, mid - 8, w, 16, 4);
  ctx.fillStyle = theme.redact;
  ctx.globalAlpha = 0.88;
  ctx.fill();
  ctx.clip();
  ctx.globalAlpha = 0.28;
  ctx.strokeStyle = theme.bg;
  ctx.lineWidth = 2;
  for (let sx = x - 16; sx < x + w + 16; sx += 6) {
    ctx.beginPath();
    ctx.moveTo(sx, mid + 9);
    ctx.lineTo(sx + 18, mid - 9);
    ctx.stroke();
  }
  ctx.restore();
}

function paintTokens(ctx, tokens, ranges, x, mid, theme) {
  let col = 0;
  for (const token of tokens) {
    ctx.font = codeFont(token.type === "comment");
    const color = theme[token.type] || theme.text;
    const text = token.text;
    let s = 0;
    while (s < text.length) {
      const abs = col + s;
      const inside = ranges.find((r) => abs >= r.start && abs < r.end);
      let e;
      if (inside) e = Math.min(text.length, inside.end - col);
      else {
        const next = ranges.find((r) => r.start > abs);
        e = next ? Math.min(text.length, next.start - col) : text.length;
      }
      const piece = text.slice(s, e);
      const w = ctx.measureText(piece).width;
      if (inside) paintRedaction(ctx, x, mid, w, theme);
      else {
        ctx.fillStyle = color;
        ctx.fillText(piece, x, mid);
      }
      x += w;
      s = e;
    }
    col += text.length;
  }
}

function paintHeader(ctx, state, model, scene, theme, x, y) {
  const { header, cardW } = scene;
  if (!header) return;
  ctx.fillStyle = theme.header;
  ctx.fillRect(x, y, cardW, header);
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y + header - 0.5);
  ctx.lineTo(x + cardW, y + header - 0.5);
  ctx.stroke();
  ctx.restore();
  const mid = y + header / 2;
  const title = state.title.trim() || "untitled";
  ctx.textBaseline = "middle";

  if (state.frame === "editor") {
    ctx.font = `600 13px ${FONTS.sans}`;
    const tabW = Math.min(cardW - 120, ctx.measureText(title).width + 46);
    const tabX = x + 14;
    const tabY = y + 9;
    const tabH = header - 9;
    ctx.beginPath();
    ctx.moveTo(tabX, tabY + tabH + 1);
    ctx.lineTo(tabX, tabY + 8);
    ctx.arcTo(tabX, tabY, tabX + 8, tabY, 8);
    ctx.lineTo(tabX + tabW - 8, tabY);
    ctx.arcTo(tabX + tabW, tabY, tabX + tabW, tabY + 8, 8);
    ctx.lineTo(tabX + tabW, tabY + tabH + 1);
    ctx.fillStyle = theme.bg;
    ctx.fill();
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = theme.border;
    ctx.stroke();
    ctx.restore();
    const tabMid = tabY + tabH / 2 + 1;
    ctx.fillStyle = theme.keyword;
    ctx.beginPath();
    ctx.arc(tabX + 16, tabMid, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = theme.text;
    ctx.fillText(title, tabX + 28, tabMid, tabW - 38);
  } else {
    ctx.font = `13px ${FONTS.code}`;
    let px = x + 20;
    for (const [part, color] of [["❯ ", theme.keyword], ["cat ", theme.muted], [title, theme.text]]) {
      ctx.fillStyle = color;
      ctx.fillText(part, px, mid);
      px += ctx.measureText(part).width;
    }
  }

  ctx.font = `600 11px ${FONTS.code}`;
  setLetterSpacing(ctx, "1.5px");
  ctx.textAlign = "right";
  ctx.fillStyle = theme.muted;
  ctx.fillText(model.languageLabel.toUpperCase(), x + cardW - 18, mid + 1);
  ctx.textAlign = "left";
  setLetterSpacing(ctx, "0px");
}

function paintLines(ctx, state, model, scene, theme, x, y) {
  const { header, cardW, signW, numW } = scene;
  const top = y + header + PAD_Y;
  const x0 = x + PAD_X;
  const anyFocus = Object.values(state.marks).includes("focus");
  ctx.textBaseline = "middle";
  model.lines.forEach((tokens, i) => {
    const ly = top + i * LINE_H;
    const mid = ly + LINE_H / 2 + 0.5;
    const mark = state.marks[i];
    if (mark === "add" || mark === "del") {
      ctx.fillStyle = mark === "add" ? theme.add : theme.del;
      ctx.fillRect(x, ly, cardW, LINE_H);
      ctx.fillStyle = mark === "add" ? theme.addSign : theme.delSign;
      ctx.fillRect(x, ly, 3, LINE_H);
    } else if (mark === "focus") {
      ctx.save();
      ctx.globalAlpha = 0.1;
      ctx.fillStyle = theme.keyword;
      ctx.fillRect(x, ly, cardW, LINE_H);
      ctx.globalAlpha = 0.9;
      ctx.fillRect(x, ly, 3, LINE_H);
      ctx.restore();
    }
    ctx.globalAlpha = anyFocus && !mark ? 0.3 : 1;
    if (signW && (mark === "add" || mark === "del")) {
      ctx.font = `600 ${CODE_PX}px ${FONTS.code}`;
      ctx.fillStyle = mark === "add" ? theme.addSign : theme.delSign;
      ctx.fillText(mark === "add" ? "+" : "−", x0 - 4, mid);
    }
    if (numW) {
      ctx.font = codeFont();
      ctx.textAlign = "right";
      ctx.fillStyle = mark ? theme.muted : theme.lineNo;
      ctx.fillText(String(state.startLine + i), x0 + signW + numW - 18, mid);
      ctx.textAlign = "left";
    }
    paintTokens(ctx, tokens, model.secrets[i] || [], x0 + signW + numW, mid, theme);
    ctx.globalAlpha = 1;
  });
}

function paintNotes(ctx, scene, stock) {
  const noteX = scene.cardW + NOTE_GAP;
  for (const note of scene.notes) {
    const ty = note.top + NOTE_LH / 2;
    const ay = note.anchorY;
    const startX = noteX - 8;
    const endX = scene.cardW + 14;
    const cx = (startX + endX) / 2;
    const cy = (ty + ay) / 2 - 14;
    ctx.strokeStyle = stock.accent;
    ctx.fillStyle = stock.accent;
    ctx.lineWidth = 1.8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(startX, ty);
    ctx.quadraticCurveTo(cx, cy, endX, ay);
    ctx.stroke();
    const angle = Math.atan2(ay - cy, endX - cx);
    ctx.beginPath();
    ctx.moveTo(endX, ay);
    ctx.lineTo(endX - 8 * Math.cos(angle - 0.5), ay - 8 * Math.sin(angle - 0.5));
    ctx.moveTo(endX, ay);
    ctx.lineTo(endX - 8 * Math.cos(angle + 0.5), ay - 8 * Math.sin(angle + 0.5));
    ctx.stroke();
    ctx.font = `${NOTE_PX}px ${FONTS.hand}`;
    ctx.textBaseline = "middle";
    note.wrapped.forEach((line, index) => ctx.fillText(line, noteX, note.top + index * NOTE_LH + NOTE_LH / 2));
  }
}

function paintFoldMark(ctx, x, y, size, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.4;
  const f = size * 0.38;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + size - f, y);
  ctx.lineTo(x + size, y + f);
  ctx.lineTo(x + size, y + size);
  ctx.lineTo(x, y + size);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + size - f, y);
  ctx.lineTo(x + size - f, y + f);
  ctx.lineTo(x + size, y + f);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function paintSignature(ctx, state, scene, stock) {
  if (!scene.sigH) return;
  const y = scene.contentH + 34;
  ctx.textBaseline = "middle";
  const handle = state.signature.trim();
  if (handle) {
    ctx.font = `600 15px ${FONTS.sans}`;
    ctx.fillStyle = stock.ink;
    ctx.fillText(handle, 2, y);
  }
  ctx.font = `13px ${FONTS.sans}`;
  ctx.fillStyle = stock.muted;
  ctx.textAlign = "right";
  const label = "source inside · unfold";
  const right = scene.cardW;
  ctx.fillText(label, right, y);
  ctx.textAlign = "left";
  paintFoldMark(ctx, right - ctx.measureText(label).width - 20, y - 6, 12, stock.muted);
}

export function paint(ctx, state, model, scene) {
  const stock = STOCKS[state.stock];
  const theme = THEMES[state.theme];
  paintStock(ctx, stock, scene.width, scene.height);
  ctx.save();
  ctx.translate(scene.ox, scene.oy);
  ctx.scale(scene.k, scene.k);

  if (scene.captionH) {
    ctx.textBaseline = "alphabetic";
    ctx.font = `italic 34px ${FONTS.serif}`;
    ctx.fillStyle = stock.ink;
    ctx.fillText(state.title.trim() || "untitled", 2, 38, scene.cardW - 140);
    ctx.font = `600 11px ${FONTS.code}`;
    setLetterSpacing(ctx, "1.5px");
    ctx.textAlign = "right";
    ctx.fillStyle = stock.muted;
    ctx.fillText(model.languageLabel.toUpperCase(), scene.cardW, 36);
    ctx.textAlign = "left";
    setLetterSpacing(ctx, "0px");
  }

  const x = 0;
  const y = scene.captionH;
  const r = RADIUS[state.frame];
  if (stock.shadow.type === "offset") {
    roundRect(ctx, x + 8, y + 8, scene.cardW, scene.cardH, r);
    ctx.fillStyle = stock.shadow.color;
    ctx.fill();
  } else {
    ctx.save();
    ctx.shadowColor = stock.shadow.color;
    ctx.shadowBlur = 48;
    ctx.shadowOffsetY = 18;
    roundRect(ctx, x, y, scene.cardW, scene.cardH, r);
    ctx.fillStyle = theme.bg;
    ctx.fill();
    ctx.restore();
  }
  roundRect(ctx, x, y, scene.cardW, scene.cardH, r);
  ctx.fillStyle = theme.bg;
  ctx.fill();
  ctx.save();
  roundRect(ctx, x, y, scene.cardW, scene.cardH, r);
  ctx.clip();
  if (state.frame === "card") {
    ctx.save();
    ctx.globalAlpha = 0.07;
    ctx.strokeStyle = theme.text;
    ctx.lineWidth = 1;
    for (let ly = y + PAD_Y + LINE_H; ly < y + scene.cardH - PAD_Y / 2; ly += LINE_H) {
      ctx.beginPath(); ctx.moveTo(x, ly + 0.5); ctx.lineTo(x + scene.cardW, ly + 0.5); ctx.stroke();
    }
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = THEMES[state.theme].keyword;
    ctx.beginPath(); ctx.moveTo(x + 18.5, y); ctx.lineTo(x + 18.5, y + scene.cardH); ctx.stroke();
    ctx.restore();
  }
  paintHeader(ctx, state, model, scene, theme, x, y);
  paintLines(ctx, state, model, scene, theme, x, y);
  ctx.restore();
  roundRect(ctx, x + 0.75, y + 0.75, scene.cardW - 1.5, scene.cardH - 1.5, r);
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  for (const note of scene.notes) {
    ctx.fillStyle = stock.accent;
    ctx.beginPath();
    ctx.arc(scene.cardW, note.anchorY, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  paintNotes(ctx, scene, stock);
  paintSignature(ctx, state, scene, stock);
  ctx.restore();
}

/**
 * Renders `state` into `canvas`. `pixelRatio` may be a number or a function of the scene,
 * which lets the preview fit the available space while export uses a fixed scale.
 */
export function renderToCanvas(canvas, state, { pixelRatio = 1 } = {}) {
  const ctx = canvas.getContext("2d");
  const model = prepare(state);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const scene = computeScene(ctx, state, model);
  const ratio = typeof pixelRatio === "function" ? pixelRatio(scene) : pixelRatio;
  canvas.width = Math.max(1, Math.round(scene.width * ratio));
  canvas.height = Math.max(1, Math.round(scene.height * ratio));
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, scene.width, scene.height);
  paint(ctx, state, model, scene);
  return { scene, model, ratio };
}
