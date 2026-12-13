import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { buildState, parseLineSpec, readImage, shareLinks, svgFor } from "../src/agent.js";
import { embedText } from "../src/png.js";
import { decodeShare, PRINT_KEYWORD, printPayload } from "../src/state.js";
import { extractSvgPayload } from "../src/svg.js";

const CLI = new URL("../bin/unfold.mjs", import.meta.url).pathname;
const SECRET = "sk-proj-9f8a7b6c5d4e3f2a1b0c9d8e7f6a";
const FILE = Array.from({ length: 30 }, (_, i) => (i === 19 ? `const key = "${SECRET}";` : `const line${i + 1} = ${i + 1};`)).join("\n");

test("parseLineSpec accepts lists and ranges and rejects nonsense", () => {
  assert.deepEqual(parseLineSpec("3-5, 9,4"), [3, 4, 5, 9]);
  assert.deepEqual(parseLineSpec([7, "1-2"]), [1, 2, 7]);
  assert.deepEqual(parseLineSpec(undefined), []);
  assert.throws(() => parseLineSpec("5-3"), /end is before start/);
  assert.throws(() => parseLineSpec("a-b"), /Bad line spec/);
});

test("buildState crops a file and maps original line numbers onto the snippet", () => {
  const state = buildState({ code: FILE, path: "src/config.ts", lines: "18-22", focus: "20", add: "21", del: "19", notes: ["20:never ship keys"] });
  assert.equal(state.startLine, 18);
  assert.equal(state.code.split("\n").length, 5);
  assert.equal(state.title, "config.ts");
  assert.equal(state.language, "typescript");
  assert.deepEqual(state.marks, { 2: "focus", 3: "add", 1: "del" });
  assert.deepEqual(state.notes, { 2: "never ship keys" });
  assert.equal(state.stock, "ink", "Ink is the default stock");
  assert.equal(state.theme, "night", "theme follows the stock by default");
  assert.equal(buildState({ code: FILE, stock: "paper" }).theme, "ink");
  assert.throws(() => buildState({ code: FILE, lines: "18-22", focus: "40" }), /outside the snippet \(lines 18–22\)/);
  assert.throws(() => buildState({ code: FILE, stock: "neon" }), /Unknown stock "neon"/);
  assert.throws(() => buildState({}), /No code/);
});

test("SVG output is self-describing, unfoldable and never contains secrets", () => {
  const state = buildState({ code: FILE, path: "config.ts", lines: "18-22", focus: "20", notes: [{ line: 20, text: "a < b & \"c\"" }], signature: "@me" });
  const svg = svgFor(state);
  assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
  assert.ok(!svg.includes(SECRET), "secret is not in the SVG markup or metadata");
  assert.ok(!/&(?![a-z]+;|#\d+;)/.test(svg.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "")), "every & outside CDATA is an entity");
  assert.match(svg, /a &lt; b &amp; &quot;c&quot;/);
  const restored = readImage(new TextEncoder().encode(svg));
  assert.equal(restored.startLine, 18);
  assert.deepEqual(restored.notes, state.notes);
  assert.match(restored.code, /const key = "•+";/);

  const tricky = buildState({ code: "const s = ']]>';", path: "x.js", redact: false });
  assert.equal(JSON.parse(extractSvgPayload(svgFor(tricky))).state.code, "const s = ']]>';", "CDATA terminators survive");
});

test("readImage reads Unfold PNGs too and ignores plain images", () => {
  const png = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64"));
  const state = buildState({ code: "print('hi')", path: "a.py" });
  assert.equal(readImage(embedText(png, PRINT_KEYWORD, printPayload(state, state.code))).code, "print('hi')");
  assert.equal(readImage(png), null);
  assert.equal(readImage(new TextEncoder().encode("<svg></svg>")), null);
});

test("share links strip secrets and offer a one-click PNG variant", async () => {
  const state = buildState({ code: FILE, path: "config.ts", lines: "19-21" });
  assert.equal(await shareLinks(state, ""), null);
  const links = await shareLinks(state, "https://unfold.example/editor?x=1#old");
  assert.match(links.edit, /^https:\/\/unfold\.example\/editor\/#p=z[\w-]+$/);
  assert.equal(links.png, `${links.edit}&dl`);
  const decoded = await decodeShare(links.edit.split("#p=")[1]);
  assert.ok(!decoded.code.includes(SECRET));
  assert.equal(decoded.startLine, 19);
});

test("CLI writes SVGs, reads them back, and explains bad input", () => {
  const dir = mkdtempSync(join(tmpdir(), "unfold-"));
  const file = join(dir, "config.ts");
  writeFileSync(file, FILE);
  const run = (...args) => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", env: { ...process.env, UNFOLD_URL: "" } });

  const made = run("svg", file, "--lines", "18-22", "--focus", "20", "--note", "20:why", "--json");
  assert.equal(made.status, 0, made.stderr);
  const out = JSON.parse(made.stdout);
  assert.equal(out.file, join(dir, "config.unfold.svg"));
  assert.equal(out.secretCount, 1);
  assert.match(out.altText, /Highlights line 20\./);

  const read = run("read", out.file);
  assert.equal(read.status, 0, read.stderr);
  assert.match(read.stdout, /^const line18 = 18;/);

  const bad = run("svg", file, "--frame", "polaroid");
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /Unknown frame "polaroid"/);
  assert.match(run("link", file).stderr, /Set UNFOLD_URL/);
  assert.match(run("--help").stdout, /unfold mcp/);

  const piped = spawnSync(process.execPath, [CLI, "svg", "-", "-o", join(dir, "piped.svg"), "--lang", "python"], { input: "def f():\n    return 1\n", encoding: "utf8" });
  assert.equal(piped.status, 0, piped.stderr);
  assert.match(readFileSync(join(dir, "piped.svg"), "utf8"), /PYTHON/);
});

test("MCP server speaks JSON-RPC over stdio: initialize, list, call, errors", async () => {
  const dir = mkdtempSync(join(tmpdir(), "unfold-mcp-"));
  const file = join(dir, "app.py");
  writeFileSync(file, "import os\n\ndef main():\n    print(os.getcwd())\n");
  const child = spawn(process.execPath, [CLI, "mcp"], { env: { ...process.env, UNFOLD_URL: "https://unfold.example" } });
  const replies = new Map();
  let buffer = "";
  child.stdout.on("data", (chunk) => {
    buffer += chunk;
    let index;
    while ((index = buffer.indexOf("\n")) >= 0) {
      const message = JSON.parse(buffer.slice(0, index));
      buffer = buffer.slice(index + 1);
      replies.get(message.id)?.(message);
    }
  });
  let nextId = 0;
  const call = (method, params) => new Promise((resolve) => {
    const id = ++nextId;
    replies.set(id, resolve);
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
  });

  const init = await call("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } });
  assert.equal(init.result.serverInfo.name, "unfold");
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);
  const list = await call("tools/list", {});
  assert.deepEqual(list.result.tools.map((t) => t.name), ["unfold_render_svg", "unfold_share_link", "unfold_read_image"]);

  const render = await call("tools/call", { name: "unfold_render_svg", arguments: { path: file, focus: "4", notes: [{ line: 4, text: "prints cwd" }], stock: "blueprint" } });
  assert.equal(render.result.isError, undefined);
  const rendered = render.result.structuredContent;
  assert.equal(rendered.file, join(dir, "app.unfold.svg"));
  assert.match(rendered.pngLink, /^https:\/\/unfold\.example\/#p=z[\w-]+&dl$/);

  const read = await call("tools/call", { name: "unfold_read_image", arguments: { path: rendered.file } });
  assert.equal(read.result.structuredContent.notes[3], "prints cwd");

  const link = await call("tools/call", { name: "unfold_share_link", arguments: { code: "x = 1", language: "python" } });
  assert.match(link.result.structuredContent.edit, /#p=z/);

  const failed = await call("tools/call", { name: "unfold_render_svg", arguments: { path: file, focus: "99" } });
  assert.equal(failed.result.isError, true);
  assert.match(failed.result.content[0].text, /outside the snippet/);
  const unknown = await call("resources/list", {});
  assert.equal(unknown.error.code, -32601);
  child.kill();
});
