import { readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { buildState, readImage, shareLinks, STYLE_OPTIONS, summarize, svgFor } from "../src/agent.js";

const lineSpec = { type: "string", description: "1-based lines of the ORIGINAL file, e.g. \"12-14,20\"." };

const SNIPPET_SCHEMA = {
  type: "object",
  properties: {
    path: { type: "string", description: "File to read code from. Prefer this over `code` so line numbers match the file." },
    code: { type: "string", description: "Raw code, when there is no file." },
    lines: { type: "string", description: "Crop to a range like \"40-72\". Numbering in the image starts at 40. Keep images under ~40 lines." },
    focus: lineSpec,
    add: { ...lineSpec, description: "Lines to mark as added (green +). Same numbering as `focus`." },
    del: { ...lineSpec, description: "Lines to mark as removed (red −). Same numbering as `focus`." },
    notes: {
      type: "array",
      description: "Handwritten margin notes. Keep each under ~60 characters.",
      items: { type: "object", properties: { line: { type: "integer" }, text: { type: "string" } }, required: ["line", "text"] },
    },
    title: { type: "string", description: "Tab title. Defaults to the file name." },
    language: { type: "string", description: "Language id like tsx, python, go, rust, sql. Defaults to the file extension." },
    stock: { type: "string", enum: STYLE_OPTIONS.stock, description: "Background. paper (default), riso, blueprint, ink (dark), clear (transparent)." },
    theme: { type: "string", enum: STYLE_OPTIONS.theme, description: "Syntax colors. Defaults to the stock's pairing." },
    frame: { type: "string", enum: STYLE_OPTIONS.frame },
    format: { type: "string", enum: STYLE_OPTIONS.format, description: "auto fits the code; og = 1200×630 link card; square/portrait for social." },
    margin: { type: "string", enum: STYLE_OPTIONS.margin },
    lineNumbers: { type: "boolean" },
    redact: { type: "boolean", description: "Hide API keys, tokens and passwords. Default true — leave it on." },
    signature: { type: "string", description: "Handle shown under the image, e.g. \"@anuj\"." },
  },
};

const TOOLS = [
  {
    name: "unfold_render_svg",
    description: "Render code as a beautiful, annotated image (SVG) with the source embedded inside it. Returns the file path, alt text, and — if configured — a one-click PNG link. Use for READMEs, docs, PR descriptions and posts.",
    inputSchema: { ...SNIPPET_SCHEMA, properties: { ...SNIPPET_SCHEMA.properties, output: { type: "string", description: "Where to write the .svg. Defaults to <file>.unfold.svg." } } },
  },
  {
    name: "unfold_share_link",
    description: "Create Unfold links for a snippet: `edit` opens it styled in the Unfold editor, `png` opens and immediately downloads a PNG (best for X/LinkedIn, which reject SVG). Secrets are stripped from links.",
    inputSchema: SNIPPET_SCHEMA,
  },
  {
    name: "unfold_read_image",
    description: "Read the source code and annotations folded inside an Unfold PNG or SVG.",
    inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
  },
];

function snippetOptions(args) {
  const options = { ...args };
  if (args.path && args.code === undefined) options.code = readFileSync(args.path, "utf8");
  return options;
}

async function callTool(name, args, { appUrl }) {
  if (name === "unfold_read_image") {
    const state = readImage(new Uint8Array(readFileSync(args.path)));
    if (!state) throw new Error("No Unfold source inside that image.");
    return state;
  }
  const state = buildState(snippetOptions(args));
  const info = summarize(state);
  const links = await shareLinks(state, appUrl());
  if (name === "unfold_share_link") {
    if (!links) throw new Error("UNFOLD_URL is not set. Add it to the MCP server env, e.g. UNFOLD_URL=https://your-app.vercel.app.");
    return { ...links, ...info };
  }
  if (name === "unfold_render_svg") {
    const stem = args.path ? basename(args.path, extname(args.path)) : "snippet";
    const file = resolve(args.output || (args.path ? join(dirname(args.path), `${stem}.unfold.svg`) : `${stem}.unfold.svg`));
    writeFileSync(file, svgFor(state));
    return { file, ...info, ...(links ? { pngLink: links.png, editLink: links.edit } : {}) };
  }
  throw new Error(`Unknown tool ${name}`);
}

/** Minimal MCP server over stdio (newline-delimited JSON-RPC 2.0). */
export function serveMcp({ version, appUrl }) {
  const send = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);
  const rl = createInterface({ input: process.stdin });
  rl.on("line", async (line) => {
    if (!line.trim()) return;
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
      return;
    }
    const { id, method, params } = message;
    if (id === undefined) return;
    const reply = (result) => send({ jsonrpc: "2.0", id, result });
    try {
      if (method === "initialize") {
        reply({
          protocolVersion: params?.protocolVersion || "2025-06-18",
          capabilities: { tools: {} },
          serverInfo: { name: "unfold", version },
          instructions: "Use unfold_render_svg to turn code into annotated images. Spotlight the 1–3 lines that matter, add a short note explaining why, keep snippets under ~40 lines, and keep redact on.",
        });
      } else if (method === "ping") reply({});
      else if (method === "tools/list") reply({ tools: TOOLS });
      else if (method === "tools/call") {
        try {
          const result = await callTool(params.name, params.arguments || {}, { appUrl });
          reply({ content: [{ type: "text", text: JSON.stringify(result, null, 2) }], structuredContent: result });
        } catch (error) {
          reply({ content: [{ type: "text", text: error.message }], isError: true });
        }
      } else send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
    } catch (error) {
      send({ jsonrpc: "2.0", id, error: { code: -32603, message: error.message } });
    }
  });
}
