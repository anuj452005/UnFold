import { altText } from "./describe.js";
import { LANGUAGES, languageFromFilename } from "./highlight.js";
import { embedText, isPng, readText } from "./png.js";
import { FONT_FACES, renderToCanvas, resolveLanguage } from "./render.js";
import { countSecrets, redactCode } from "./secrets.js";
import { extractSvgPayload } from "./svg.js";
import {
  DEFAULT_STATE, PRINT_KEYWORD, decodeShare, encodeShare, parsePrintPayload, printPayload, sanitizeState, shiftAnnotations,
} from "./state.js";
import { FORMATS, FRAMES, MARGINS, STOCKS, THEMES } from "./themes.js";

const STORAGE_KEY = "unfold:v1";
const MAX_TEXT_FILE = 512 * 1024;
const $ = (selector) => document.querySelector(selector);

const el = {
  code: $("#code"),
  gutter: $("#gutter"),
  title: $("#title"),
  language: $("#language"),
  preview: $("#preview"),
  holder: $("#canvas-holder"),
  stage: $("#desk-stage"),
  metaSize: $("#meta-size"),
  metaNote: $("#meta-note"),
  secretChip: $("#secret-chip"),
  altText: $("#alt-text"),
  lineNumbers: $("#line-numbers"),
  redact: $("#redact"),
  showSignature: $("#show-signature"),
  signature: $("#signature"),
  scale: $("#scale"),
  popover: $("#line-popover"),
  popoverTitle: $("#popover-title"),
  noteInput: $("#note-input"),
  veil: $("#drop-veil"),
  fileInput: $("#file-input"),
  toast: $("#toast"),
};

let state = sanitizeState(DEFAULT_STATE);
let popoverLine = null;
let renderQueued = false;
let saveTimer = 0;
let toastTimer = 0;

const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const slug = (value) => value.trim().replace(/\.[\w]+$/, "").replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase() || "unfold";

function toast(message) {
  el.toast.textContent = message;
  el.toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove("is-visible"), 3200);
}

function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* storage full or disabled */ }
  }, 250);
}

function update(patch) {
  state = sanitizeState({ ...state, ...patch });
  syncControls();
  scheduleRender();
  persist();
}

function scheduleRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    render();
  });
}

function render() {
  const availW = Math.max(120, el.stage.clientWidth - 48);
  const availH = Math.max(120, el.stage.clientHeight - 48);
  const dpr = window.devicePixelRatio || 1;
  let fit = 1;
  const { scene, model } = renderToCanvas(el.preview, state, {
    pixelRatio: (s) => {
      fit = Math.min(1, availW / s.width, availH / s.height);
      return fit * dpr;
    },
  });
  el.preview.style.width = `${Math.round(scene.width * fit)}px`;
  el.preview.style.height = `${Math.round(scene.height * fit)}px`;

  const exportW = scene.width * state.scale;
  const exportH = scene.height * state.scale;
  const format = FORMATS[state.format];
  el.metaSize.textContent = `${format.label} · ${scene.width} × ${scene.height} · exports ${exportW} × ${exportH}`;
  if (scene.k < 0.6) {
    el.metaNote.textContent = `Code is shrunk to ${Math.round(scene.k * 100)}% to fit — try “Fit to code”`;
    el.metaNote.className = "warn";
  } else {
    el.metaNote.textContent = "Source is folded into every downloaded PNG";
    el.metaNote.className = "";
  }

  const secretCount = countSecrets(model.secrets);
  el.secretChip.hidden = !(state.redact && secretCount);
  el.secretChip.textContent = `${secretCount} hidden`;
  el.altText.textContent = altText(state, { languageLabel: model.languageLabel, secretCount });
  el.preview.setAttribute("aria-label", el.altText.textContent);
  const autoOption = el.language.querySelector('option[value="auto"]');
  autoOption.textContent = `Auto · ${LANGUAGES[resolveLanguage(state)]?.label || "Plain text"}`;
}

/* Controls */

function choiceButton(value, pressed, content, className = "") {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.value = value;
  button.className = className;
  button.setAttribute("aria-pressed", String(pressed));
  button.innerHTML = content;
  return button;
}

function buildControls() {
  el.language.innerHTML = [`<option value="auto">Auto</option>`, ...Object.entries(LANGUAGES).map(([id, lang]) => `<option value="${id}">${lang.label}</option>`)].join("");

  const stocks = $("#stock-choices");
  for (const [id, stock] of Object.entries(STOCKS)) {
    stocks.append(choiceButton(id, false, `<span class="chipface stock-${id}"></span>${stock.label}`, "swatch"));
  }
  const inks = $("#theme-choices");
  for (const [id, theme] of Object.entries(THEMES)) {
    const bars = [theme.keyword, theme.function, theme.string, theme.text].map((c, i) => `<i style="background:${c};width:${[70, 45, 85, 55][i]}%"></i>`).join("");
    inks.append(choiceButton(id, false, `<span class="chipface ink-face" style="background:${theme.bg}">${bars}</span>${theme.label}`, "swatch"));
  }
  const frames = $("#frame-choices");
  for (const [id, frame] of Object.entries(FRAMES)) frames.append(choiceButton(id, false, frame.label));
  const formats = $("#format-choices");
  for (const [id, format] of Object.entries(FORMATS)) {
    const [w, h] = format.size || [18, 13];
    const scale = 18 / Math.max(w, h);
    const shape = `<span class="shape"><i style="width:${Math.round(w * scale)}px;height:${Math.round(h * scale)}px${format.size ? "" : ";border-style:dashed"}"></i></span>`;
    const dims = format.size ? `${w}×${h}` : "any size";
    formats.append(choiceButton(id, false, `${shape}<span class="fmt-label">${format.label}<small>${dims}</small></span>`));
  }
  const margins = $("#margin-choices");
  for (const id of Object.keys(MARGINS)) margins.append(choiceButton(id, false, { s: "Snug", m: "Roomy", l: "Gallery" }[id]));

  document.querySelectorAll("[data-key]").forEach((group) => {
    group.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-value]");
      if (!button) return;
      const key = group.dataset.key;
      const patch = { [key]: button.dataset.value };
      if (key === "stock") patch.theme = STOCKS[button.dataset.value].theme;
      update(patch);
    });
  });
}

function syncControls() {
  document.querySelectorAll("[data-key]").forEach((group) => {
    for (const button of group.querySelectorAll("button[data-value]")) {
      button.setAttribute("aria-pressed", String(button.dataset.value === state[group.dataset.key]));
    }
  });
  if (document.activeElement !== el.title) el.title.value = state.title;
  if (document.activeElement !== el.signature) el.signature.value = state.signature;
  el.language.value = state.language;
  el.lineNumbers.checked = state.lineNumbers;
  el.redact.checked = state.redact;
  el.showSignature.checked = state.showSignature;
  el.signature.disabled = !state.showSignature;
  el.scale.value = String(state.scale);
}

/* Editor + gutter */

function renderGutter() {
  const count = el.code.value.split("\n").length;
  const rows = [];
  for (let i = 0; i < count; i += 1) {
    const mark = state.marks[i];
    const classes = [state.notes[i] ? "has-note" : "", popoverLine === i ? "is-active" : ""].filter(Boolean).join(" ");
    const number = state.startLine + i;
    const label = `Line ${number}${mark ? `, ${{ focus: "spotlit", add: "added", del: "removed" }[mark]}` : ""}${state.notes[i] ? ", has note" : ""}`;
    rows.push(`<button type="button" data-line="${i}"${mark ? ` data-mark="${mark}"` : ""}${classes ? ` class="${classes}"` : ""} aria-label="${label}">${number}</button>`);
  }
  el.gutter.innerHTML = `<div class="gutter-inner">${rows.join("")}</div>`;
  syncGutterScroll();
}

function syncGutterScroll() {
  const inner = el.gutter.firstElementChild;
  if (inner) inner.style.transform = `translateY(${-el.code.scrollTop}px)`;
}

function insertText(text) {
  el.code.focus();
  if (!document.execCommand("insertText", false, text)) {
    el.code.setRangeText(text, el.code.selectionStart, el.code.selectionEnd, "end");
    el.code.dispatchEvent(new Event("input"));
  }
}

function setCode(code, extra = {}) {
  el.code.value = code;
  update({ code, ...extra });
  renderGutter();
}

/* Line popover */

function openPopover(line, anchor) {
  popoverLine = line;
  el.popoverTitle.textContent = `Line ${state.startLine + line}`;
  el.noteInput.value = state.notes[line] || "";
  syncPopover();
  el.popover.hidden = false;
  const rect = anchor.getBoundingClientRect();
  const width = el.popover.offsetWidth;
  const height = el.popover.offsetHeight;
  const left = Math.min(window.innerWidth - width - 12, rect.right + 10);
  const top = Math.max(12, Math.min(window.innerHeight - height - 12, rect.top - 12));
  el.popover.style.left = `${Math.max(12, left)}px`;
  el.popover.style.top = `${top}px`;
  renderGutter();
  el.popover.querySelector("[data-mark]").focus();
}

function closePopover() {
  if (popoverLine === null) return;
  popoverLine = null;
  el.popover.hidden = true;
  renderGutter();
}

function syncPopover() {
  el.popover.querySelectorAll("[data-mark]").forEach((button) => {
    button.setAttribute("aria-pressed", String(state.marks[popoverLine] === button.dataset.mark));
  });
  $("#note-remove").hidden = !state.notes[popoverLine];
}

function setMark(line, mark) {
  const marks = { ...state.marks };
  if (marks[line] === mark) delete marks[line];
  else marks[line] = mark;
  update({ marks });
  syncPopover();
  renderGutter();
}

function setNote(line, note) {
  const notes = { ...state.notes };
  if (note.trim()) notes[line] = note.trim();
  else delete notes[line];
  update({ notes });
  syncPopover();
  renderGutter();
}

/* Export, share, unfold */

function exportCode() {
  return state.redact ? redactCode(state.code) : state.code;
}

async function exportBlob() {
  const canvas = document.createElement("canvas");
  renderToCanvas(canvas, state, { pixelRatio: state.scale });
  const blob = await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not encode PNG"))), "image/png"));
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const withSource = embedText(bytes, PRINT_KEYWORD, printPayload(state, exportCode()));
  return new Blob([withSource], { type: "image/png" });
}

async function download() {
  try {
    const blob = await exportBlob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${slug(state.title)}.png`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast(`Saved ${link.download} — drop it back here any time to unfold the code.`);
  } catch (error) {
    console.error(error);
    toast("Couldn't export that image. Try a smaller scale.");
  }
}

async function copyImage() {
  try {
    if (!navigator.clipboard?.write || typeof ClipboardItem !== "function") throw new Error("unsupported");
    await navigator.clipboard.write([new ClipboardItem({ "image/png": exportBlob() })]);
    toast("Image copied. Pasted copies lose the folded code — download to keep it.");
  } catch {
    toast("This browser can't copy images. Use Download PNG instead.");
  }
}

async function copyText(text, message) {
  try {
    await navigator.clipboard.writeText(text);
    toast(message);
  } catch {
    window.prompt("Copy this:", text);
  }
}

async function copyLink() {
  const encoded = await encodeShare({ ...state, code: exportCode() });
  const url = `${location.origin}${location.pathname}#p=${encoded}`;
  await copyText(url, url.length > 8000 ? "Link copied — it's long, so some apps may cut it off." : "Link copied. Anyone who opens it gets this exact snippet.");
}

function loadState(next, message) {
  closePopover();
  state = sanitizeState(next);
  el.code.value = state.code;
  syncControls();
  renderGutter();
  render();
  persist();
  el.holder.classList.remove("unfolding");
  void el.holder.offsetWidth;
  el.holder.classList.add("unfolding");
  if (message) toast(message);
}

async function handleFile(file) {
  if (!file) return;
  const isSvg = file.type === "image/svg+xml" || /\.svg$/i.test(file.name);
  const isImage = isSvg || file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(file.name);
  if (isImage) {
    let restored = null;
    if (isSvg) restored = parsePrintPayload(extractSvgPayload(await file.text()) || "");
    else {
      const bytes = new Uint8Array(await file.arrayBuffer());
      restored = isPng(bytes) ? parsePrintPayload(readText(bytes, PRINT_KEYWORD) || "") : null;
    }
    if (!restored) {
      toast("No code folded inside this image. Only PNGs and SVGs made by Unfold carry their source.");
      return;
    }
    const lines = restored.code.split("\n").length;
    loadState(restored, `Unfolded ${restored.title || "your snippet"} — ${lines} ${lines === 1 ? "line" : "lines"} back in the editor.`);
    return;
  }
  if (file.size > MAX_TEXT_FILE) {
    toast("That file is too big for a code image. Try a smaller excerpt.");
    return;
  }
  const code = (await file.text()).replace(/\r\n?/g, "\n").replace(/\n+$/, "");
  closePopover();
  setCode(code, { title: file.name, language: languageFromFilename(file.name) || "auto", marks: {}, notes: {}, startLine: 1 });
  toast(`Opened ${file.name}.`);
}

/* Wiring */

function bindEvents() {
  el.code.addEventListener("input", () => {
    const next = el.code.value;
    const { marks, notes } = shiftAnnotations(state.code, next, state.marks, state.notes);
    update({ code: next, marks, notes });
    renderGutter();
  });
  el.code.addEventListener("scroll", syncGutterScroll);
  el.code.addEventListener("keydown", (event) => {
    if (event.key === "Tab" && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      insertText("  ");
    }
  });
  el.code.addEventListener("paste", (event) => {
    const file = event.clipboardData?.files?.[0];
    if (file && file.type.startsWith("image/")) {
      event.preventDefault();
      handleFile(file);
    }
  });

  el.gutter.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-line]");
    if (!button) return;
    const line = Number(button.dataset.line);
    if (popoverLine === line) closePopover();
    else openPopover(line, button);
  });
  el.popover.addEventListener("click", (event) => {
    const button = event.target.closest("[data-mark]");
    if (button && popoverLine !== null) setMark(popoverLine, button.dataset.mark);
  });
  $("#popover-close").addEventListener("click", closePopover);
  $("#note-save").addEventListener("click", () => {
    setNote(popoverLine, el.noteInput.value);
    closePopover();
  });
  $("#note-remove").addEventListener("click", () => {
    setNote(popoverLine, "");
    el.noteInput.value = "";
  });
  el.noteInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      setNote(popoverLine, el.noteInput.value);
      closePopover();
    }
  });
  document.addEventListener("pointerdown", (event) => {
    if (popoverLine !== null && !el.popover.contains(event.target) && !el.gutter.contains(event.target)) closePopover();
  });

  el.title.addEventListener("input", () => update({ title: el.title.value }));
  el.language.addEventListener("change", () => update({ language: el.language.value }));
  el.lineNumbers.addEventListener("change", () => update({ lineNumbers: el.lineNumbers.checked }));
  el.redact.addEventListener("change", () => update({ redact: el.redact.checked }));
  el.showSignature.addEventListener("change", () => update({ showSignature: el.showSignature.checked }));
  el.signature.addEventListener("input", () => update({ signature: el.signature.value }));
  el.scale.addEventListener("change", () => update({ scale: Number(el.scale.value) }));

  $("#clear-code").addEventListener("click", () => {
    closePopover();
    setCode("", { marks: {}, notes: {}, startLine: 1 });
    el.code.focus();
  });
  $("#shuffle").addEventListener("click", () => {
    const pickOne = (obj, current) => {
      const keys = Object.keys(obj).filter((key) => key !== current);
      return keys[Math.floor(Math.random() * keys.length)];
    };
    update({ stock: pickOne(STOCKS, state.stock), theme: pickOne(THEMES, state.theme), frame: pickOne(FRAMES, state.frame) });
  });
  $("#download").addEventListener("click", download);
  $("#copy-image").addEventListener("click", copyImage);
  $("#copy-alt").addEventListener("click", () => copyText(el.altText.textContent, "Alt text copied — paste it into your post's image description."));
  $("#copy-link").addEventListener("click", copyLink);
  $("#open-print").addEventListener("click", () => el.fileInput.click());
  el.fileInput.addEventListener("change", () => {
    handleFile(el.fileInput.files[0]);
    el.fileInput.value = "";
  });

  let dragDepth = 0;
  const hasFiles = (event) => [...(event.dataTransfer?.types || [])].includes("Files");
  window.addEventListener("dragenter", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth += 1;
    el.veil.hidden = false;
  });
  window.addEventListener("dragover", (event) => {
    if (hasFiles(event)) event.preventDefault();
  });
  window.addEventListener("dragleave", () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) el.veil.hidden = true;
  });
  window.addEventListener("drop", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth = 0;
    el.veil.hidden = true;
    handleFile(event.dataTransfer.files[0]);
  });
  document.addEventListener("paste", (event) => {
    if (event.target === el.code || event.target.closest?.("input, textarea")) return;
    const file = event.clipboardData?.files?.[0];
    if (file) handleFile(file);
  });

  window.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      download();
    } else if (event.key === "Escape") {
      closePopover();
    }
  });
  new ResizeObserver(scheduleRender).observe(el.stage);
}

async function initialState() {
  const match = location.hash.match(/^#p=([\w-]+)(&dl)?$/);
  if (match) {
    const shared = await decodeShare(match[1]);
    history.replaceState(null, "", location.pathname + location.search);
    if (shared) return { state: shared, download: Boolean(match[2]), message: `Opened shared snippet ${shared.title || ""}`.trim() };
    return { state: null, message: "That share link is damaged, so we opened your last snippet." };
  }
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return { state: sanitizeState(JSON.parse(saved)) };
  } catch { /* ignore broken storage */ }
  return { state: null };
}

async function boot() {
  $("#save-shortcut").textContent = isMac ? "⌘S" : "Ctrl S";
  buildControls();
  bindEvents();
  const initial = await initialState();
  if (initial.state) state = initial.state;
  else {
    try { const saved = localStorage.getItem(STORAGE_KEY); if (saved) state = sanitizeState(JSON.parse(saved)); } catch { /* ignore */ }
  }
  el.code.value = state.code;
  syncControls();
  renderGutter();
  render();
  await Promise.allSettled(FONT_FACES.map((face) => document.fonts.load(face)));
  render();
  document.fonts.addEventListener?.("loadingdone", scheduleRender);
  if (initial.download) await download();
  else if (initial.message) toast(initial.message);
}

boot();
