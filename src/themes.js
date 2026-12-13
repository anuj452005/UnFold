export const STOCKS = {
  paper: {
    label: "Paper",
    bg: "#efe7d8",
    texture: "grain",
    ink: "#1d1a14",
    muted: "#7d7466",
    accent: "#ff5b1f",
    shadow: { type: "offset", color: "#1d1a14" },
    theme: "ink",
  },
  riso: {
    label: "Riso",
    bg: "#ffd9e4",
    texture: "halftone",
    textureColor: "#ff4f86",
    ink: "#21306e",
    muted: "#6b5a8c",
    accent: "#2f49d1",
    shadow: { type: "offset", color: "#2f49d1" },
    theme: "riso",
  },
  blueprint: {
    label: "Blueprint",
    bg: "#1f3fa6",
    texture: "grid",
    textureColor: "rgba(255,255,255,0.13)",
    ink: "#f3f6ff",
    muted: "#aab9ec",
    accent: "#ffd166",
    shadow: { type: "offset", color: "#0e1f5c" },
    theme: "blueprint",
  },
  ink: {
    label: "Ink",
    bg: "#121110",
    texture: "glow",
    textureColor: "#ff5b1f",
    ink: "#f1ece3",
    muted: "#8b857a",
    accent: "#ff7a45",
    shadow: { type: "soft", color: "rgba(0,0,0,0.6)" },
    theme: "night",
  },
  clear: {
    label: "Clear",
    bg: null,
    texture: null,
    ink: "#1d1a14",
    muted: "#7d7466",
    accent: "#ff5b1f",
    shadow: { type: "soft", color: "rgba(0,0,0,0.22)" },
    theme: "ink",
  },
};

export const THEMES = {
  ink: {
    label: "Ink",
    bg: "#fffdf8", border: "#1d1a14", header: "#f6f0e4",
    text: "#1d1a14", muted: "#9a9284", lineNo: "#b6ad9d",
    keyword: "#e8590c", string: "#2f7d32", comment: "#9a9284", function: "#2346b5",
    number: "#c2185b", literal: "#c2185b", type: "#6d3fd1", tag: "#e8590c",
    attr: "#2346b5", property: "#8a5a00", operator: "#5b554b", punct: "#7a7366", meta: "#8a5a00",
    add: "rgba(47,125,50,0.12)", addSign: "#2f7d32", del: "rgba(204,40,40,0.11)", delSign: "#c62828",
    redact: "#1d1a14",
  },
  riso: {
    label: "Riso",
    bg: "#fff6f8", border: "#21306e", header: "#ffe9f0",
    text: "#21306e", muted: "#a08aa8", lineNo: "#c2a9c4",
    keyword: "#ff2f75", string: "#0a7bc2", comment: "#a08aa8", function: "#3a2ad1",
    number: "#e0115f", literal: "#e0115f", type: "#7a3ee0", tag: "#ff2f75",
    attr: "#3a2ad1", property: "#0a7bc2", operator: "#5b4f86", punct: "#8a7aa6", meta: "#7a3ee0",
    add: "rgba(10,123,194,0.12)", addSign: "#0a7bc2", del: "rgba(255,47,117,0.12)", delSign: "#e0115f",
    redact: "#21306e",
  },
  night: {
    label: "Night shift",
    bg: "#1a1917", border: "#34312c", header: "#211f1c",
    text: "#ece6da", muted: "#77716a", lineNo: "#57524a",
    keyword: "#ff8a4c", string: "#a6e08a", comment: "#77716a", function: "#8fb8ff",
    number: "#ffb1cc", literal: "#ffb1cc", type: "#c9a8ff", tag: "#ff8a4c",
    attr: "#8fb8ff", property: "#ffd27a", operator: "#c9c1b3", punct: "#8d867a", meta: "#ffd27a",
    add: "rgba(166,224,138,0.12)", addSign: "#a6e08a", del: "rgba(255,110,110,0.13)", delSign: "#ff7b7b",
    redact: "#ece6da",
  },
  blueprint: {
    label: "Blueprint",
    bg: "#132c80", border: "#9fb4ff", header: "#18348f",
    text: "#eef2ff", muted: "#8ea3e0", lineNo: "#6f86cf",
    keyword: "#ffd166", string: "#9ef0ff", comment: "#8ea3e0", function: "#ffffff",
    number: "#ffb38a", literal: "#ffb38a", type: "#c7b8ff", tag: "#ffd166",
    attr: "#9ef0ff", property: "#ffe3a3", operator: "#c6d2ff", punct: "#9fb0e6", meta: "#ffe3a3",
    add: "rgba(158,240,255,0.13)", addSign: "#9ef0ff", del: "rgba(255,140,140,0.15)", delSign: "#ff9d9d",
    redact: "#eef2ff",
  },
};

export const FRAMES = {
  editor: { label: "Editor" },
  card: { label: "Index card" },
  terminal: { label: "Terminal" },
};

export const FORMATS = {
  auto: { label: "Fit to code", size: null },
  square: { label: "Square", size: [1080, 1080] },
  portrait: { label: "Portrait", size: [1080, 1350] },
  wide: { label: "Slide", size: [1600, 900] },
  og: { label: "Link card", size: [1200, 630] },
};

export const MARGINS = { s: 32, m: 72, l: 120 };

export const MARK_TYPES = ["focus", "add", "del"];
