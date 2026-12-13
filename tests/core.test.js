import assert from "node:assert/strict";
import { test } from "node:test";
import { altText, definitions, describeLines } from "../src/describe.js";
import { detectLanguage, LANGUAGES, tokenize } from "../src/highlight.js";
import { crc32, embedText, readText } from "../src/png.js";
import { countSecrets, findSecrets, redactCode } from "../src/secrets.js";
import {
  DEFAULT_STATE, decodeShare, encodeShare, parsePrintPayload, printPayload, sanitizeState, shiftAnnotations,
} from "../src/state.js";

// Smallest valid PNG: 1x1 transparent pixel.
const TINY_PNG = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64"));

const typeOf = (lines, text) => lines.flat().find((t) => t.text === text)?.type;

test("tokenize keeps one token row per source line and preserves text", () => {
  for (const lang of Object.keys(LANGUAGES)) {
    const src = "const a = 1;\n\n// note \"x\"\nfunction b() { return `t`; }";
    const lines = tokenize(src, lang);
    assert.equal(lines.length, 4, lang);
    assert.equal(lines.map((l) => l.map((t) => t.text).join("")).join("\n"), src, lang);
  }
});

test("tokenize classifies common TSX, Python, CSS and JSON constructs", () => {
  const tsx = tokenize('import { useState } from "react";\nexport function App(): JSX.Element {\n  const [n] = useState<number>(0);\n  return <Button onClick={go}>hi</Button>; // done\n}', "tsx");
  assert.equal(typeOf(tsx, "import"), "keyword");
  assert.equal(typeOf(tsx, '"react"'), "string");
  assert.equal(typeOf(tsx, "App"), "function");
  assert.equal(typeOf(tsx, "useState"), "function");
  assert.equal(typeOf(tsx, "<Button"), "tag");
  assert.equal(typeOf(tsx, "onClick"), "attr");
  assert.equal(typeOf(tsx, "// done"), "comment");
  assert.equal(typeOf(tsx, "0"), "number");
  assert.notEqual(typeOf(tsx, "<number"), "tag", "generics are not JSX tags");

  const py = tokenize('@cache\ndef fib(n: int) -> int:\n    """Docs"""\n    return None  # nope', "python");
  assert.equal(typeOf(py, "@cache"), "meta");
  assert.equal(typeOf(py, "def"), "keyword");
  assert.equal(typeOf(py, '"""Docs"""'), "string");
  assert.equal(typeOf(py, "None"), "literal");
  assert.equal(typeOf(py, "# nope"), "comment");

  const css = tokenize(".card:hover {\n  color: #ff5b1f;\n  padding: 12px;\n}", "css");
  assert.equal(typeOf(css, ".card"), "type");
  assert.equal(typeOf(css, ":hover"), "keyword");
  assert.equal(typeOf(css, "color"), "property");
  assert.equal(typeOf(css, "#ff5b1f"), "number");
  assert.equal(typeOf(css, "12px"), "number");

  const json = tokenize('{"name": "unfold", "ok": true, "n": 2}', "json");
  assert.equal(typeOf(json, '"name"'), "property");
  assert.equal(typeOf(json, '"unfold"'), "string");
  assert.equal(typeOf(json, "true"), "literal");
});

test("tokenize handles empty input and unterminated strings", () => {
  assert.deepEqual(tokenize("", "typescript"), [[]]);
  const lines = tokenize('const s = "open\nnext', "javascript");
  assert.equal(lines.length, 2);
  assert.equal(typeOf(lines, '"open'), "string");
});

test("detectLanguage uses file extensions first, then content", () => {
  assert.equal(detectLanguage("anything", "x.rs"), "rust");
  assert.equal(detectLanguage("whatever", "Component.TSX"), "tsx");
  const cases = {
    json: '{"a": [1, 2]}',
    python: "def main():\n    print('hi')",
    go: "package main\n\nfunc main() {\n  x := 1\n}",
    rust: 'fn main() {\n    println!("hi");\n}',
    sql: "SELECT id, name FROM users WHERE id = 1;",
    bash: "#!/bin/bash\necho hi",
    html: "<!doctype html>\n<html><body>Hi</body></html>",
    css: ".a {\n  color: red;\n}",
    tsx: "export const A = (): JSX.Element => {\n  const x: number = 1;\n  return <div>{x}</div>;\n};",
    jsx: "export function A() {\n  return <div className=\"a\">hi</div>;\n}",
    typescript: "interface User { id: string }\nconst u: User = { id: '1' };",
    javascript: "const x = [1, 2].map((n) => n * 2);\nconsole.log(x);",
    java: "public class Main {\n  public static void main(String[] a) { System.out.println(1); }\n}",
    markdown: "# Title\n\nSome *text* here.",
    plaintext: "just some words",
  };
  for (const [expected, code] of Object.entries(cases)) assert.equal(detectLanguage(code), expected, code);
  assert.equal(detectLanguage("   "), "plaintext");
});

test("findSecrets flags tokens and credential values but leaves normal code alone", () => {
  const lines = [
    'const key = "sk-proj-9f8a7b6c5d4e3f2a1b0c9d8e7f6a";',
    "aws = AKIAIOSFODNN7EXAMPLE",
    'password: "hunter2hunter2"',
    "postgres://admin:s3cretpass@db.internal:5432/app",
    "Authorization: Bearer abcdefghijklmnop1234",
    "const tokens = Math.min(capacity, 10);",
    "-----BEGIN RSA PRIVATE KEY-----",
    "MIIEowIBAAKCAQEA",
    "-----END RSA PRIVATE KEY-----",
  ];
  const found = findSecrets(lines);
  assert.equal(lines[0].slice(found[0][0].start, found[0][0].end), "sk-proj-9f8a7b6c5d4e3f2a1b0c9d8e7f6a");
  assert.equal(lines[1].slice(found[1][0].start, found[1][0].end), "AKIAIOSFODNN7EXAMPLE");
  assert.equal(lines[2].slice(found[2][0].start, found[2][0].end), "hunter2hunter2");
  assert.equal(lines[3].slice(found[3][0].start, found[3][0].end), "s3cretpass");
  assert.equal(lines[4].slice(found[4][0].start, found[4][0].end), "abcdefghijklmnop1234");
  assert.deepEqual(found[5], []);
  assert.deepEqual(found[6], []);
  assert.equal(found[7].length, 1);
  assert.deepEqual(found[8], []);
  assert.equal(countSecrets(found), 6);
});

test("redactCode removes secret text entirely", () => {
  const code = 'const API_KEY = "sk-proj-9f8a7b6c5d4e3f2a1b0c9d8e7f6a";\nconst ok = 1;';
  const redacted = redactCode(code);
  assert.ok(!redacted.includes("9f8a7b6c"));
  assert.match(redacted, /const API_KEY = "•+";/);
  assert.ok(redacted.endsWith("const ok = 1;"));
});

test("PNG iTXt round-trips UTF-8 text and keeps a valid CRC", () => {
  const text = "const s = 'héllo — 漢字 🎉';\n".repeat(50);
  const out = embedText(TINY_PNG, "unfold", text);
  assert.equal(readText(out, "unfold"), text);
  assert.equal(readText(TINY_PNG, "unfold"), null);
  assert.equal(readText(out, "other"), null);
  const again = embedText(out, "unfold", "second");
  assert.equal(readText(again, "unfold"), "second");
  assert.equal(again.length, TINY_PNG.length + 12 + "unfold".length + 5 + "second".length, "old chunk is replaced, not duplicated");

  // Verify every chunk CRC in the output.
  const view = new DataView(again.buffer);
  for (let offset = 8; offset < again.length;) {
    const length = view.getUint32(offset);
    const crc = view.getUint32(offset + 8 + length);
    assert.equal(crc32(again.subarray(offset + 4, offset + 8 + length)), crc);
    offset += 12 + length;
  }
  assert.throws(() => embedText(new Uint8Array([1, 2, 3]), "unfold", "x"));
});

test("sanitizeState rejects junk and drops annotations past the end", () => {
  const s = sanitizeState({ code: "a\nb", stock: "neon", theme: 5, marks: { 0: "focus", 1: "nope", 9: "add", x: "add" }, notes: { 1: "hi", 2: "gone", 0: "  " }, scale: 7, lineNumbers: "yes" });
  assert.equal(s.stock, DEFAULT_STATE.stock);
  assert.equal(s.theme, DEFAULT_STATE.theme);
  assert.deepEqual(s.marks, { 0: "focus" });
  assert.deepEqual(s.notes, { 1: "hi" });
  assert.equal(s.scale, 2);
  assert.equal(s.lineNumbers, true);
  assert.equal(sanitizeState(null).code, DEFAULT_STATE.code);
  assert.equal(sanitizeState({ code: "" }).code, "");
});

test("shiftAnnotations follows lines through inserts and deletes", () => {
  const before = "a\nb\nc\nd";
  // Insert a line after "a": b, c, d move down by one.
  let r = shiftAnnotations(before, "a\nnew\nb\nc\nd", { 0: "focus", 2: "add" }, { 3: "note" });
  assert.deepEqual(r.marks, { 0: "focus", 3: "add" });
  assert.deepEqual(r.notes, { 4: "note" });
  // Delete line "b": its mark goes away, later lines move up.
  r = shiftAnnotations(before, "a\nc\nd", { 1: "del", 2: "add" }, { 3: "note" });
  assert.deepEqual(r.marks, { 1: "add" });
  assert.deepEqual(r.notes, { 2: "note" });
  // Edit within a line: nothing moves.
  r = shiftAnnotations(before, "a\nbee\nc\nd", { 1: "focus" }, {});
  assert.deepEqual(r.marks, { 1: "focus" });
});

test("share links and print payloads round-trip through sanitize", async () => {
  const state = sanitizeState({ ...DEFAULT_STATE, title: "x.py", code: "print('hi')\n" + "x = 1\n".repeat(200), stock: "riso" });
  const encoded = await encodeShare(state);
  assert.equal(encoded[0], "z");
  assert.ok(encoded.length < JSON.stringify(state).length / 3, "share link is compressed");
  assert.deepEqual(await decodeShare(encoded), state);
  assert.equal(await decodeShare("zgarbage!!"), null);
  assert.equal(await decodeShare("q123"), null);

  const payload = printPayload(state, "redacted code");
  assert.equal(parsePrintPayload(payload).code, "redacted code");
  assert.equal(parsePrintPayload("{\"app\":\"other\"}"), null);
  assert.equal(parsePrintPayload("not json"), null);
});

test("alt text describes the snippet instead of reciting it", () => {
  assert.deepEqual(definitions("export function a() {}\nclass B {}\nconst c = (x) => x;\ninterface D {}"), ["a", "B", "c", "D"]);
  assert.equal(describeLines([4, 1, 2, 3, 9]), "lines 2–5 and 10");
  assert.equal(describeLines([0]), "line 1");
  const state = sanitizeState({ code: "function go() {}\nx\ny", title: "go.js", marks: { 1: "focus", 2: "add" }, notes: { 0: "entry point" }, redact: true });
  const text = altText(state, { languageLabel: "JavaScript", secretCount: 1 });
  assert.match(text, /^Code image of go\.js: 3 lines of JavaScript\./);
  assert.match(text, /Defines `go`\./);
  assert.match(text, /Highlights line 2\./);
  assert.match(text, /Marks line 3 as added\./);
  assert.match(text, /Note on line 1: “entry point”\./);
  assert.match(text, /1 secret is redacted\./);
  assert.match(text, /source code is embedded/);
});
