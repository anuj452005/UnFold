# Working on Unfold

- **No dependencies, no build step.** The app is static ES modules served as-is (Vercel serves the repo root). Keep it that way; don't add a bundler or npm packages.
- **Run `npm test` before committing.** It uses Node's built-in runner, needs Node 20+, and covers the highlighter, secrets, PNG chunks, state, SVG, CLI and MCP.
- **`npm run dev`** serves the app at http://localhost:4173.
- **The two renderers share layout.** `src/render.js` (canvas, browser PNG) and `src/svg.js` (Node and browser SVG) both use `computeScene` and `LAYOUT`. Geometry changes must land in both.
- **All untrusted input goes through `sanitizeState`** (`src/state.js`). That covers URL hashes, localStorage, image metadata and agent options.
- **Redaction is a promise to users.** Anything leaving the editor (PNG metadata, SVG, share links) must use redacted code when `state.redact` is on.
- **Changing the MCP tool schemas** in `bin/mcp.mjs`? Update `skills/unfold/SKILL.md` and the README tool table to match.
