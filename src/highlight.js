export const LANGUAGES = {
  tsx: { label: "TSX", ext: ["tsx"] },
  typescript: { label: "TypeScript", ext: ["ts", "mts", "cts"] },
  jsx: { label: "JSX", ext: ["jsx"] },
  javascript: { label: "JavaScript", ext: ["js", "mjs", "cjs"] },
  python: { label: "Python", ext: ["py"] },
  go: { label: "Go", ext: ["go"] },
  rust: { label: "Rust", ext: ["rs"] },
  java: { label: "Java", ext: ["java"] },
  kotlin: { label: "Kotlin", ext: ["kt", "kts"] },
  swift: { label: "Swift", ext: ["swift"] },
  csharp: { label: "C#", ext: ["cs"] },
  cpp: { label: "C / C++", ext: ["c", "h", "cpp", "cc", "hpp"] },
  ruby: { label: "Ruby", ext: ["rb"] },
  php: { label: "PHP", ext: ["php"] },
  html: { label: "HTML", ext: ["html", "htm", "vue", "svelte", "xml", "svg"] },
  css: { label: "CSS", ext: ["css", "scss", "less"] },
  json: { label: "JSON", ext: ["json"] },
  yaml: { label: "YAML", ext: ["yml", "yaml"] },
  bash: { label: "Shell", ext: ["sh", "bash", "zsh"] },
  sql: { label: "SQL", ext: ["sql"] },
  markdown: { label: "Markdown", ext: ["md", "mdx"] },
  plaintext: { label: "Plain text", ext: ["txt"] },
};

const words = (list) => new Set(list.split(/\s+/).filter(Boolean));

const JS_KEYWORDS = "as async await break case catch class const continue debugger default delete do else export extends finally for from function get if import in instanceof let new of return set static super switch this throw try typeof var void while with yield";
const TS_KEYWORDS = `${JS_KEYWORDS} interface type enum implements private protected public readonly abstract declare satisfies keyof infer namespace is asserts override`;
const JS_LITERALS = "true false null undefined NaN Infinity";
const TS_TYPES = "string number boolean any unknown never object bigint symbol";

const KEYWORDS = {
  python: "and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case self cls",
  go: "break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var",
  rust: "as async await break const continue crate dyn else enum extern fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait type unsafe use where while",
  java: "abstract assert break case catch class const continue default do else enum extends final finally for goto if implements import instanceof interface native new package private protected public return static strictfp super switch synchronized this throw throws transient try volatile while var record",
  kotlin: "as break class continue do else for fun if in interface is object package return super this throw try typealias val var when while by catch constructor data enum finally import init internal open override private protected public sealed suspend companion lateinit",
  swift: "associatedtype class deinit enum extension fileprivate func import init inout internal let open operator private protocol public rethrows static struct subscript typealias var break case continue default defer do else fallthrough for guard if in repeat return switch where while as catch is rethrows super self Self throw throws try async await some any",
  csharp: "abstract as base break case catch checked class const continue default delegate do else enum event explicit extern finally fixed for foreach goto if implicit in interface internal is lock namespace new operator out override params private protected public readonly ref return sealed sizeof stackalloc static struct switch this throw try typeof unchecked unsafe using virtual volatile while var async await record get set init",
  cpp: "alignas auto break case catch class const constexpr continue default delete do else enum explicit export extern for friend goto if inline mutable namespace new noexcept operator private protected public register return sizeof static static_cast struct switch template this throw try typedef typename union using virtual volatile while include define ifdef ifndef endif pragma",
  ruby: "alias and begin break case class def defined? do else elsif end ensure for if in module next not or redo rescue retry return self super then undef unless until when while yield require attr_accessor attr_reader private",
  php: "abstract and array as break callable case catch class clone const continue declare default do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile extends final finally fn for foreach function global goto if implements include instanceof insteadof interface isset list match namespace new or print private protected public readonly require return static switch throw trait try unset use var while yield",
  bash: "if then else elif fi for while until do done case esac in function return local export select time readonly declare",
  sql: "select from where and or not insert into values update set delete create table alter drop index join inner left right outer full on group by order having limit offset as distinct union all exists in is null like between case when then else end primary key foreign references default with returning view begin commit rollback asc desc count sum avg min max",
};

const LITERALS = {
  python: "True False None",
  go: "true false nil iota",
  rust: "true false None Some Ok Err",
  java: "true false null",
  kotlin: "true false null",
  swift: "true false nil",
  csharp: "true false null",
  cpp: "true false nullptr NULL",
  ruby: "true false nil",
  php: "true false null TRUE FALSE NULL",
  bash: "true false",
  sql: "true false null",
};

const TYPES = {
  go: "string int int8 int16 int32 int64 uint uint8 uint16 uint32 uint64 float32 float64 bool byte rune error any",
  rust: "i8 i16 i32 i64 i128 isize u8 u16 u32 u64 u128 usize f32 f64 bool char str String Vec Option Result Box",
  java: "int long short byte float double boolean char void String",
  kotlin: "Int Long Short Byte Float Double Boolean Char String Unit Any",
  csharp: "int long short byte float double bool char void string object decimal",
  cpp: "int long short char float double bool void unsigned signed size_t std string vector",
  swift: "Int Double Float Bool String Character Void",
};

const prevNonSpace = (src, i) => {
  for (let j = i - 1; j >= 0; j -= 1) {
    const c = src[j];
    if (c === "\n") return "\n";
    if (c !== " " && c !== "\t") return c;
  }
  return "\n";
};

const sticky = (re) => new RegExp(re.source, `${re.flags.replace(/[gy]/g, "")}y`);

const C_COMMENTS = /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/;
const HASH_COMMENT = /#[^\n]*/;
const DQ = /"(?:\\.|[^"\\\n])*"?/;
const SQ = /'(?:\\.|[^'\\\n])*'?/;
const BT = /`(?:\\[\s\S]|[^`\\])*`?/;
const NUMBER = /(?:0[xX][\da-fA-F_]+|0[bB][01_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?)[a-zA-Z]*/;
const WORD = /[A-Za-z_$][\w$]*/;
const OPERATOR = /[=+\-*/%!<>|&?:^~]+/;
const PUNCT = /[{}()[\];,.@#\\]/;

function codeWordType({ keywords, literals = new Set(), types = new Set(), tags = false, objectKeys = false, macros = false, ci = false }) {
  return (word, src, i) => {
    const key = ci ? word.toLowerCase() : word;
    if (keywords.has(key)) return "keyword";
    if (literals.has(word)) return "literal";
    if (types.has(word)) return "type";
    const after = src.slice(i + word.length, i + word.length + 48);
    if (macros && /^!\s*[([{]/.test(after)) return "function";
    if (/^\s*\(/.test(after) || /^<[\w\s,.|[\]<>]*>\(/.test(after)) return "function";
    if (tags && /^\s*=\s*["'{]/.test(after) && !/^\s*==/.test(after)) return "attr";
    if (src[i - 1] === ".") return "property";
    if (objectKeys && /^\s*:(?!:)/.test(after) && "{,\n".includes(prevNonSpace(src, i))) return "property";
    if (/^[A-Z]/.test(word) && /[a-z]/.test(word)) return "type";
    if (word.length > 1 && /^[A-Z][A-Z0-9_]+$/.test(word)) return "literal";
    return "";
  };
}

function cLike({ keywords, literals, types, comments = C_COMMENTS, strings = [DQ, SQ], tags = false, objectKeys = false, extra = [], macros = false }) {
  const rules = [["comment", comments], ...strings.map((re) => ["string", re]), ...extra];
  if (tags) rules.push(["tag", /(?<![\w$)\]])<\/?[A-Za-z][\w.:-]*/]);
  rules.push(
    ["number", NUMBER],
    [codeWordType({ keywords, literals, types, tags, objectKeys, macros }), WORD],
    ["operator", OPERATOR],
    ["punct", PUNCT],
  );
  return rules;
}

const BASH_KEYWORDS = words(KEYWORDS.bash);
const BASH_LITERALS = words(LITERALS.bash);

function buildGrammars() {
  const js = (ts, tags) => cLike({
    keywords: words(ts ? TS_KEYWORDS : JS_KEYWORDS),
    literals: words(JS_LITERALS),
    types: ts ? words(TS_TYPES) : new Set(),
    strings: [DQ, SQ, BT],
    tags,
    objectKeys: true,
  });
  const g = {
    tsx: js(true, true),
    typescript: js(true, false),
    jsx: js(false, true),
    javascript: js(false, false),
    python: cLike({
      keywords: words(KEYWORDS.python), literals: words(LITERALS.python), types: words("int str float bool list dict set tuple bytes object"),
      comments: HASH_COMMENT,
      strings: [/[rRbBuUfF]{0,2}(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)/],
      extra: [["meta", /@[\w.]+/]],
    }),
    go: cLike({ keywords: words(KEYWORDS.go), literals: words(LITERALS.go), types: words(TYPES.go), strings: [DQ, BT, SQ] }),
    rust: cLike({
      keywords: words(KEYWORDS.rust), literals: words(LITERALS.rust), types: words(TYPES.rust), macros: true,
      strings: [DQ, /'(?:\\.|[^'\\\n])'/],
      extra: [["meta", /#!?\[[^\]\n]*\]/], ["type", /'[a-z_]\w*/]],
    }),
    java: cLike({ keywords: words(KEYWORDS.java), literals: words(LITERALS.java), types: words(TYPES.java), extra: [["meta", /@\w+/]] }),
    kotlin: cLike({ keywords: words(KEYWORDS.kotlin), literals: words(LITERALS.kotlin), types: words(TYPES.kotlin), strings: [/"""[\s\S]*?(?:"""|$)/, DQ, SQ], extra: [["meta", /@\w+/]] }),
    swift: cLike({ keywords: words(KEYWORDS.swift), literals: words(LITERALS.swift), types: words(TYPES.swift), extra: [["meta", /@\w+/]] }),
    csharp: cLike({ keywords: words(KEYWORDS.csharp), literals: words(LITERALS.csharp), types: words(TYPES.csharp), strings: [/[$@]{0,2}"(?:\\.|""|[^"\\\n])*"?/, SQ], extra: [["meta", /\[[A-Z]\w*(?:\([^)\n]*\))?\]/]] }),
    cpp: cLike({ keywords: words(KEYWORDS.cpp), literals: words(LITERALS.cpp), types: words(TYPES.cpp), extra: [["meta", /#\s*\w+/]] }),
    ruby: cLike({
      keywords: words(KEYWORDS.ruby), literals: words(LITERALS.ruby), comments: HASH_COMMENT,
      extra: [["literal", /:[A-Za-z_]\w*[?!]?/], ["property", /@{1,2}\w+/]],
    }),
    php: cLike({
      keywords: words(KEYWORDS.php), literals: words(LITERALS.php), comments: /\/\/[^\n]*|#[^\n[][^\n]*|\/\*[\s\S]*?(?:\*\/|$)/,
      extra: [["meta", /<\?php|\?>/], ["property", /\$\w+/]],
    }),
    html: [
      ["comment", /<!--[\s\S]*?(?:-->|$)/],
      ["meta", /<!doctype[^>]*>/i],
      ["tag", /<\/?[A-Za-z][\w:-]*/],
      ["tag", /\/?>/],
      ["string", /"[^"]*"?|'[^']*'?/],
      ["attr", /[A-Za-z_:@][\w:.-]*(?=\s*=)/],
      ["punct", /=/],
    ],
    css: [
      ["comment", /\/\*[\s\S]*?(?:\*\/|$)/],
      ["string", DQ], ["string", SQ],
      ["keyword", /@[\w-]+/],
      [(text, _src, _i, st) => (st.depth > 0 && /^#[\da-fA-F]{3,8}$/.test(text) ? "number" : st.depth > 0 ? undefined : "attr"), /#[\w-]+/],
      [(_text, _src, _i, st) => (st.depth === 0 ? "type" : undefined), /\.[A-Za-z_-][\w-]*/],
      [(_text, _src, _i, st) => (st.depth === 0 ? "keyword" : undefined), /::?[\w-]+/],
      ["number", /-?(?:\d*\.)?\d+(?:px|r?em|%|vh|vw|vmin|vmax|ch|ex|s|ms|deg|turn|fr|dpi)?/],
      [(text, src, i, st) => {
        if (st.depth === 0) return "tag";
        if (/^\s*:/.test(src.slice(i + text.length, i + text.length + 4))) return "property";
        if (src[i + text.length] === "(") return "function";
        return "literal";
      }, /-{0,2}[A-Za-z_][\w-]*/],
      [(text, _src, _i, st) => {
        if (text === "{") st.depth += 1;
        if (text === "}") st.depth = Math.max(0, st.depth - 1);
        return "punct";
      }, /[{}();,:>+~*]/],
    ],
    json: [
      [(text, src, i) => (/^\s*:/.test(src.slice(i + text.length, i + text.length + 8)) ? "property" : "string"), /"(?:\\.|[^"\\\n])*"?/],
      ["number", /-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/],
      ["literal", /\b(?:true|false|null)\b/],
      ["punct", /[{}[\],:]/],
    ],
    yaml: [
      ["comment", /(?<=^|\s)#[^\n]*/m],
      ["meta", /^(?:---|\.\.\.)$/m],
      ["property", /[A-Za-z_"'][\w."' -]*?(?=\s*:(?:\s|$))/m],
      ["string", DQ], ["string", SQ],
      ["literal", /\b(?:true|false|null|yes|no|on|off)\b|~/],
      ["number", /-?\d+(?:\.\d+)?/],
      ["meta", /[&*][\w-]+/],
      ["operator", /^\s*-(?=\s)|[|>]-?(?=\s*$)/m],
      ["punct", /[:{}[\],]/],
    ],
    bash: [
      ["meta", /^#![^\n]*/],
      ["comment", /(?<=^|\s)#[^\n]*/m],
      ["string", /"(?:\\.|[^"\\])*"?/], ["string", /'[^']*'?/],
      ["property", /\$(?:\{[^}\n]*\}|\w+|[@#?$!*0-9])/],
      ["attr", /(?<=\s)--?[A-Za-z][\w-]*/],
      ["number", /\b\d+\b/],
      [(text, src, i) => {
        if (BASH_KEYWORDS.has(text)) return "keyword";
        if (BASH_LITERALS.has(text)) return "literal";
        return "\n|&;(".includes(prevNonSpace(src, i)) ? "function" : "";
      }, /[A-Za-z_][\w.-]*/],
      ["operator", /[|&;<>=]+/],
      ["punct", /[{}()[\]]/],
    ],
    sql: [
      ["comment", /--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/],
      ["string", SQ], ["property", /"(?:[^"\n])*"?|`[^`\n]*`?/],
      ["number", NUMBER],
      [codeWordType({ keywords: words(KEYWORDS.sql), literals: new Set(["TRUE", "FALSE", "NULL", "true", "false", "null"]), ci: true }), /[A-Za-z_][\w$]*/],
      ["operator", /[=<>!|+\-*/%]+/],
      ["punct", /[(),;.]/],
    ],
    markdown: [
      ["keyword", /^#{1,6}\s[^\n]*/m],
      ["comment", /^>[^\n]*/m],
      ["string", /```[\s\S]*?(?:```|$)|`[^`\n]+`/],
      ["type", /\*\*[^*\n]+\*\*|__[^_\n]+__/],
      ["meta", /(?<![\w*])\*[^*\n]+\*(?!\*)|(?<!\w)_[^_\n]+_(?!\w)/],
      ["function", /!?\[[^\]\n]*\]\([^)\n]*\)/],
      ["operator", /^\s*(?:[-*+]|\d+\.)(?=\s)/m],
    ],
    plaintext: [],
  };
  return Object.fromEntries(Object.entries(g).map(([lang, rules]) => [lang, rules.map(([type, re]) => [type, sticky(re)])]));
}

const GRAMMARS = buildGrammars();

/** Tokenizes source into lines of `{ text, type }` tokens. */
export function tokenize(source, language) {
  const rules = GRAMMARS[language] || GRAMMARS.plaintext;
  const tokens = [];
  const st = { depth: 0 };
  let plain = "";
  const flushPlain = () => {
    if (plain) tokens.push({ text: plain, type: "" });
    plain = "";
  };
  let i = 0;
  outer: while (i < source.length) {
    for (const [type, re] of rules) {
      re.lastIndex = i;
      const match = re.exec(source);
      if (!match || !match[0].length) continue;
      const text = match[0];
      const resolved = typeof type === "function" ? type(text, source, i, st) : type;
      if (resolved === undefined) continue;
      if (resolved) {
        flushPlain();
        tokens.push({ text, type: resolved });
      } else {
        plain += text;
      }
      i += text.length;
      continue outer;
    }
    plain += source[i];
    i += 1;
  }
  flushPlain();

  const lines = [[]];
  for (const token of tokens) {
    const parts = token.text.split("\n");
    parts.forEach((part, index) => {
      if (index > 0) lines.push([]);
      if (part) lines[lines.length - 1].push({ text: part, type: token.type });
    });
  }
  return lines;
}

export function languageFromFilename(name = "") {
  const ext = String(name).toLowerCase().split(".").pop();
  return Object.entries(LANGUAGES).find(([, lang]) => lang.ext.includes(ext))?.[0] || null;
}

/** Best-effort guess of a snippet's language. Falls back to plain text. */
export function detectLanguage(code, filename) {
  const fromName = filename ? languageFromFilename(filename) : null;
  if (fromName) return fromName;
  const src = code.trim();
  if (!src) return "plaintext";
  if (/^[{[]/.test(src)) {
    try { JSON.parse(src); return "json"; } catch { /* not JSON */ }
  }
  if (/^<\?php/.test(src)) return "php";
  if (/^(?:<!doctype html|<html|<\w+[^>]*>[\s\S]*<\/\w+>$)/i.test(src) && !/\b(?:import|const|return|function)\b/.test(src)) return "html";
  if (/^#!.*\b(?:ba|z)?sh\b/.test(src) || /^\s*(?:\$ )?(?:sudo|npm|npx|pnpm|yarn|git|cd|echo|export|curl|brew|docker|kubectl)\s/m.test(src) && !/[;{]\s*$/m.test(src)) return "bash";
  if (/^\s*(?:select|insert into|update|delete from|create (?:table|index|view)|with \w+ as)\b/im.test(src)) return "sql";
  if (/^\s*package \w+\s*$/m.test(src) || /\bfunc (?:\(\w+ \*?\w+\) )?\w+\(/.test(src) || /\w+ := /.test(src)) return "go";
  if (/\bfn \w+\s*(?:<[^>]*>)?\(/.test(src) || /\blet mut\b|\bimpl\b|println!\(|::new\(/.test(src)) return "rust";
  if (/^\s*(?:def \w+\(|class \w+(?:\([^)]*\))?:|from [\w.]+ import|import \w+$|if __name__ ==)/m.test(src) || /^\s*print\(/m.test(src) && !/;\s*$/m.test(src)) return "python";
  if (/\bpublic\s+(?:static\s+)?(?:final\s+)?(?:class|void|record|interface)\b|System\.out\.print/.test(src)) return "java";
  if (/\bfun \w+\(|\bval \w+\s*[:=]/.test(src)) return "kotlin";
  if (/\bfunc \w+\(.*\)\s*(?:->|\{)|\bguard let\b|\bimport (?:SwiftUI|UIKit|Foundation)\b/.test(src)) return "swift";
  if (/\busing System\b|\bnamespace \w+[\s\S]*\bpublic\b|Console\.Write/.test(src)) return "csharp";
  if (/#include\s*[<"]|\bstd::|\bint main\s*\(/.test(src)) return "cpp";
  if (/^\s*(?:def \w+[?!]?|end|require ['"]|puts )/m.test(src) && /\bend\b/.test(src)) return "ruby";
  if (/^[\w.-]+\s*\{[\s\S]*?[\w-]+\s*:[^;{}]+;[\s\S]*\}/m.test(src) || /^@(?:media|import|keyframes)\b/m.test(src)) return "css";
  if (/^\s*#{1,6}\s\S/m.test(src) && !/[;{}]\s*$/m.test(src)) return "markdown";
  const jsLike = /\b(?:const|let|var|function|import|export|return|=>|console\.)/.test(src);
  const hasJsx = /(?<![\w$)\]])<(?:[A-Z][\w.]*|[a-z]+)(?:\s[^<>]*)?\/?>/.test(src) && /return\s*\(?\s*<|=>\s*\(?\s*<|<\/\w*>/.test(src);
  const hasTypes = /\b(?:interface|type)\s+\w+\s*[={<]|:\s*(?:string|number|boolean|void|unknown|any)\b|\bas const\b|\w+<[A-Z]\w*>\(/.test(src);
  if (jsLike || hasJsx) {
    if (hasJsx) return hasTypes ? "tsx" : "jsx";
    return hasTypes ? "typescript" : "javascript";
  }
  if (/^[\w"'-]+:\s/m.test(src) && !/[;{}()]/.test(src)) return "yaml";
  return "plaintext";
}
