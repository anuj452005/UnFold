#!/usr/bin/env node
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildState, readImage, shareLinks, STYLE_OPTIONS, summarize, svgFor } from "../src/agent.js";
import { serveMcp } from "./mcp.mjs";

const pkg = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../package.json"), "utf8"));
export const appUrl = () => process.env.UNFOLD_URL || pkg.unfold?.appUrl || "";

const HELP = `unfold ${pkg.version} — code images that keep their code

Usage
  unfold svg  <file|->  [options]   Write a styled SVG (source embedded) next to the file
  unfold link <file|->  [options]   Print an edit link and a one-click PNG link
  unfold png  <file|->  [options]   Open the browser and download the PNG
  unfold read <image>   [--json]    Print the code folded inside an Unfold PNG/SVG
  unfold mcp                        Run as an MCP server (Claude Code, Cursor, …)

Snippet
  --lines 40-72         Crop to these lines; numbering starts at 40
  --focus 44-46,50      Spotlight lines (others dim)
  --add 47  --del 45    Mark lines as added / removed
  --note "46:why this"  Pin a margin note (repeatable)
  --title name.ts       Tab title (default: file name)
  --lang tsx            Language (default: from extension, else auto)

Style
  --stock   ${STYLE_OPTIONS.stock.join(" | ")}
  --theme   ${STYLE_OPTIONS.theme.join(" | ")}  (default: matches stock)
  --frame   ${STYLE_OPTIONS.frame.join(" | ")}
  --format  ${STYLE_OPTIONS.format.join(" | ")}
  --margin  ${STYLE_OPTIONS.margin.join(" | ")}
  --signature "@you"  --no-numbers  --no-redact

Output
  -o, --out file.svg    SVG path (svg command)
  --json                Machine-readable output

Line numbers always refer to the original file. Secrets are redacted by default.
Links use $UNFOLD_URL (currently: ${appUrl() || "not set"}).`;

const FLAGS = {
  "--lines": "lines", "--focus": "focus", "--add": "add", "--del": "del", "--title": "title", "--lang": "language",
  "--stock": "stock", "--theme": "theme", "--frame": "frame", "--format": "format", "--margin": "margin",
  "--signature": "signature", "-o": "out", "--out": "out", "--base": "base",
};

export function parseArgs(argv) {
  const opts = { notes: [] };
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--note") opts.notes.push(argv[++i]);
    else if (arg === "--no-numbers") opts.lineNumbers = false;
    else if (arg === "--no-redact") opts.redact = false;
    else if (arg === "--json") opts.json = true;
    else if (arg === "-h" || arg === "--help") opts.help = true;
    else if (FLAGS[arg]) {
      if (i + 1 >= argv.length) throw new Error(`${arg} needs a value.`);
      opts[FLAGS[arg]] = argv[++i];
    } else if (arg.startsWith("-") && arg !== "-") throw new Error(`Unknown option ${arg}. Run "unfold --help".`);
    else positional.push(arg);
  }
  return { opts, positional };
}

function readSource(input) {
  if (!input) throw new Error("Give a file path, or - to read from stdin.");
  if (input === "-") return { code: readFileSync(0, "utf8"), path: null };
  return { code: readFileSync(input, "utf8"), path: input };
}

function openUrl(url) {
  const [cmd, args] = process.platform === "darwin" ? ["open", [url]] : process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : ["xdg-open", [url]];
  spawn(cmd, args, { stdio: "ignore", detached: true }).unref();
}

async function main(argv) {
  const [command, ...rest] = argv;
  if (!command || command === "-h" || command === "--help" || command === "help") return console.log(HELP);
  if (command === "-v" || command === "--version") return console.log(pkg.version);
  if (command === "mcp") return serveMcp({ version: pkg.version, appUrl });

  const { opts, positional } = parseArgs(rest);
  if (opts.help) return console.log(HELP);

  if (command === "read") {
    const state = readImage(new Uint8Array(readFileSync(positional[0] || "")));
    if (!state) throw new Error("No Unfold source inside that image.");
    return console.log(opts.json ? JSON.stringify(state, null, 2) : state.code);
  }

  if (!["svg", "link", "png"].includes(command)) throw new Error(`Unknown command "${command}". Run "unfold --help".`);
  const source = readSource(positional[0]);
  const state = buildState({ ...opts, ...source, path: source.path });
  const info = summarize(state);
  const links = await shareLinks(state, opts.base || appUrl());

  if (command === "svg") {
    const stem = source.path ? basename(source.path, extname(source.path)) : "snippet";
    const out = resolve(opts.out || `${source.path ? join(dirname(source.path), stem) : stem}.unfold.svg`);
    writeFileSync(out, svgFor(state));
    if (opts.json) return console.log(JSON.stringify({ file: out, ...info, links }, null, 2));
    console.log(`✓ ${out}`);
    console.log(`  alt: ${info.altText}`);
    if (info.secretCount) console.log(`  ${info.secretCount} secret(s) redacted`);
    if (links) console.log(`  png: ${links.png}`);
    return;
  }

  if (!links) throw new Error("Set UNFOLD_URL to your deployed Unfold site (e.g. https://your-app.vercel.app) or pass --base.");
  if (command === "link") {
    if (opts.json) return console.log(JSON.stringify({ ...links, ...info }, null, 2));
    console.log(`edit: ${links.edit}\npng:  ${links.png}\nalt:  ${info.altText}`);
    return;
  }
  openUrl(links.png);
  console.log(`Opening your browser — the PNG downloads in a second.\nalt: ${info.altText}`);
}

main(process.argv.slice(2)).catch((error) => {
  console.error(`unfold: ${error.message}`);
  process.exit(1);
});
