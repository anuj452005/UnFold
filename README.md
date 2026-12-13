<div align="center">

# unfold

### Code images that keep their code.

Make beautiful, annotated images of code — and every image carries its own source.
Drop an Unfold image back in and the code *unfolds*: editable, copyable, exactly as it was.

**[Open Unfold →](https://unfold-flame-mu.vercel.app)** · [Use it from Claude Code / Cursor](#-let-your-ai-agent-make-them) · [CLI](#-cli)

<img src="docs/hero.svg" alt="Code image of rate-limit.ts: 16 lines of TypeScript with line 8 spotlit, line 10 marked removed, line 11 marked added, a handwritten margin note, and a redacted API key." width="860" />

</div>

---

## Why another code-image tool?

Code screenshots have a dirty secret: **they are dead pixels.** Nobody can copy the code, screen readers can't read it, and the API key you forgot about is now on the internet forever.

Unfold fixes the format itself:

| | ray.so / Carbon | **Unfold** |
|---|---|---|
| Image remembers its source | ✗ | **✓ code + style embedded in the PNG/SVG** |
| Get code back from an image | ✗ | **✓ drop it in, it unfolds** |
| Spotlight lines, diff marks | partial / paid | **✓ free** |
| Handwritten margin notes | ✗ | **✓** |
| Secrets auto-redacted | ✗ | **✓ stripped from pixels, file and links** |
| Alt text written for you | ✗ | **✓ describes, doesn't recite** |
| Usable by AI agents | ✗ | **✓ CLI + MCP server, zero dependencies** |

## Screenshot

<!-- Replace docs/screenshot.png with a fresh capture of your deployed app (1440×900 looks best). -->
<img src="docs/screenshot.png" alt="The Unfold studio: code editor on the left, live preview in the middle, style controls on the right." width="100%" />

<table>
  <tr>
    <td><img src="docs/example-ink.svg" alt="Dark 'Ink' stock with a terminal frame and a spotlit return statement." /></td>
    <td><img src="docs/example-blueprint.svg" alt="Blueprint stock with an index-card frame and a margin note." /></td>
  </tr>
</table>

## Features

- **Folded source** — every downloaded PNG stores its code and settings in a standard `iTXt` chunk (SVGs use `<metadata>`). The image still opens everywhere; Unfold can read it back.
- **Story tools** — click a line number to **spotlight** it (everything else dims), mark it **added / removed**, or pin a **handwritten margin note** with an arrow.
- **Secret radar** — OpenAI, Anthropic, AWS, GitHub, Stripe, Slack, Google keys, JWTs, private keys, passwords and connection strings are blacked out, and never written into the image file or share links.
- **Paper stocks** — Paper, Riso, Blueprint, Ink and Clear, with matching inks and three frames (Editor, Index card, Terminal).
- **Formats** — fit to code, Square 1080, Portrait 4:5, Slide 16:9, Link card 1200×630. Exports at 1×, 2× or 3×.
- **Share links** — the whole snippet lives in the URL hash (compressed). No server, no account, nothing uploaded.
- **Alt text** — generated from the code's structure, highlights and notes. One click to copy.
- **Private by default** — everything runs in your browser. Zero dependencies, zero tracking.

## 🤖 Let your AI agent make them

Unfold ships an **MCP server** and a **CLI**, so Claude Code, Cursor, Windsurf, Codex — any agent — can turn code into annotated images in one step. No install: it runs straight from GitHub with `npx` and has zero dependencies.

Ask things like:

> *"Make an Unfold image of the retry logic in `src/http.ts`, spotlight the backoff line and explain it in a note."*
>
> *"Create a link-card image of the diff you just made for my PR description."*

### Claude Code

```bash
claude mcp add unfold --env UNFOLD_URL=https://unfold-flame-mu.vercel.app -- npx -y github:anuj452005/UnFold mcp
```

Optional: install the skill so Claude knows how to make *good* images (focus 1–3 lines, short notes, crop to <40 lines):

```bash
mkdir -p ~/.claude/skills/unfold && curl -fsSL https://raw.githubusercontent.com/anuj452005/UnFold/main/skills/unfold/SKILL.md -o ~/.claude/skills/unfold/SKILL.md
```

### Cursor / Windsurf / any MCP client

Add to `.cursor/mcp.json` (or your client's MCP config):

```json
{
  "mcpServers": {
    "unfold": {
      "command": "npx",
      "args": ["-y", "github:anuj452005/UnFold", "mcp"],
      "env": { "UNFOLD_URL": "https://unfold-flame-mu.vercel.app" }
    }
  }
}
```

### Tools the agent gets

| Tool | What it does |
|---|---|
| `unfold_render_svg` | Writes `<file>.unfold.svg` with focus, diff marks, notes and redaction. Returns path, alt text and a one-click PNG link. |
| `unfold_share_link` | Returns an **edit** link and a **png** link that opens Unfold and downloads the PNG immediately — perfect for X and LinkedIn. |
| `unfold_read_image` | Reads the code and annotations back out of any Unfold PNG or SVG. |

Line numbers always refer to the **original file**, so agents never have to count.

## ⌨️ CLI

```bash
npx -y github:anuj452005/UnFold svg src/http.ts --lines 40-72 --focus 51-53 --note "52:jittered backoff" --stock riso
npx -y github:anuj452005/UnFold png src/http.ts --lines 40-72 --focus 52        # opens the browser, PNG downloads
npx -y github:anuj452005/UnFold read screenshot.png                            # prints the code inside
pbpaste | npx -y github:anuj452005/UnFold svg - --lang python --title "the fix"   # from stdin
```

Run `unfold --help` for every option (`--add`, `--del`, `--frame`, `--format`, `--signature`, `--no-redact`, `--json`, …).

## Run locally

Requires Node 20+ (tests and CLI) and Python 3 (static server). No `npm install` needed.

```bash
git clone https://github.com/anuj452005/UnFold.git && cd UnFold
npm test        # 18 tests: highlighter, secrets, PNG chunks, share links, SVG, CLI, MCP
npm run dev     # open http://localhost:4173
```

## Deploy your own (Vercel, free)

1. Fork this repo, then on [vercel.com](https://vercel.com) choose **Add New → Project** and import it.
2. Framework preset **Other**, leave build/output empty, click **Deploy**.
3. Put your URL in `package.json` → `unfold.appUrl` (or set `UNFOLD_URL`) so agents generate links to your site.

## How the folding works

```
PNG  = [signature][IHDR][IDAT…][iTXt "unfold" → {"app":"unfold","v":1,"state":{code, marks, notes, style…}}][IEND]
SVG  = <svg>…<metadata id="unfold-source"><![CDATA[ same JSON ]]></metadata>…</svg>
Link = https://your-app/#p=<deflate-raw + base64url of the same JSON>
```

Viewers ignore the extra chunk, so the image looks normal everywhere. Some platforms (X, Slack) re-encode uploads and strip it, so keep the original file or share the link.

## Project layout

```
index.html, styles.css   the studio
src/render.js            canvas renderer (the PNG you download)
src/svg.js               SVG renderer sharing the same layout
src/highlight.js         zero-dependency highlighter for 20+ languages
src/secrets.js           secret detection + redaction
src/png.js               iTXt read/write with CRC32
src/state.js             state, share links, payloads
src/agent.js             options → state for CLI and MCP
bin/unfold.mjs, mcp.mjs  CLI and MCP server
```

## License

MIT © [Anuj Tripathi](https://github.com/anuj452005)
