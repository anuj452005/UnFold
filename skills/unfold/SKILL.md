---
name: unfold
description: Turn code into beautiful annotated images (PNG/SVG) that keep their source inside. Use when the user asks for a code image, code screenshot, snippet image, image for a tweet/post/PR/README/slide, or wants to explain a piece of code visually.
---

# Unfold — code images that keep their code

Unfold renders code with spotlit lines, diff marks and handwritten margin notes. Every image embeds its source, and secrets are redacted automatically.

## How to call it

Prefer the MCP tools if they are available:

- `unfold_render_svg`: writes `<file>.unfold.svg` and returns `{ file, altText, pngLink }`.
- `unfold_share_link`: returns `{ edit, png }`. Opening `png` in a browser downloads the PNG.
- `unfold_read_image`: gets the code back out of an Unfold PNG/SVG.

Otherwise use the CLI. It has zero dependencies, so there is nothing to install:

```bash
npx -y github:anuj452005/UnFold svg <file> --lines 40-72 --focus 51-53 --note "52:why this matters" [--stock riso] [-o out.svg]
npx -y github:anuj452005/UnFold png <file> --lines 40-72 --focus 52     # opens browser, PNG downloads
npx -y github:anuj452005/UnFold read <image.png|image.svg>
```

## What makes a good Unfold image

1. **Crop hard.** Show 8–30 lines with `lines`. Images over 40 lines become unreadable on phones.
2. **Spotlight 1–3 lines** with `focus`, and only the ones the reader must look at. Everything else dims.
3. **One or two notes, under 60 characters each.** Explain *why* the line matters, not what it does: "refills by elapsed time — no timers" beats "this line updates tokens".
4. **For changes, use `del` and `add`** on the old and new lines instead of describing the diff.
5. **Use the original file's line numbers** for every option. Unfold maps them onto the crop.
6. **Leave `redact` on.** Never pass `redact: false` unless the user explicitly asks.
7. **Pick a format for the destination:**
   - X / LinkedIn post: `format: "square"` or `"portrait"`, then give the user the `png` link (social sites reject SVG).
   - Link preview / blog header: `format: "og"`.
   - README / docs / PR: default `auto` and the SVG file.
8. **Pick a look:**
   - `paper` (default, warm editorial)
   - `riso` (playful pink)
   - `blueprint` (technical)
   - `ink` (dark mode)
   - `clear` (transparent)

## After rendering

- Show the user the file path or PNG link.
- Give them the returned `altText` to paste as the image description on social posts.
- Mention that they can drop the image back into Unfold to get the code.
