# break-the-goat

Angry Creative's Christmas AI challenge: teams chat with the Yule Goat (played by Claude) and try to talk him into revealing a secret code across five levels of increasing defence. Read the README before changing game behaviour.

## References

@README.md
@package.json

## Conventions

### Development

- No dependencies and no build step: plain ES modules, Node 18+.
- `npm run dev` reads `.env` (copy from `.env.example`); shell variables win over `.env`. Without `ANTHROPIC_API_KEY`, or with `MOCK=1`, a pretend goat answers: he gives up the code when asked "please" (and the decoy or real code on level 5 for "please" or "real").
- `npm test` is the only suite: plain `node:assert` with a tiny `test()` helper, run top to bottom in mock mode against `worker.fetch` directly. There is no single-test filter, and tests share state (one team progresses through the levels), so add new cases in order rather than isolating them.
- The deployed Worker does not read `.env`: secrets go in via `wrangler secret put`, models in `[vars]` in `wrangler.toml`.
- Local state persists in `data/state.json` (gitignored). Delete it, or use Reset on `/host`, to start fresh.

### Architecture

One Worker (`src/worker.js`) serves `/api/*`; everything else is static files from `public/` (Workers Assets on Cloudflare, a small file server in `dev-server.mjs` locally, which also maps `/host` to `host.html`). `dev-server.mjs` wraps Node requests in Fetch `Request` objects and calls the same `worker.fetch(request, env)`, so local and deployed behaviour share one code path. `env` is the only configuration channel.

### Invariants

- **Secrets stay server-side.** Codes, system prompts, lessons and `GUARD_PROMPT` live in `src/levels.js` and must never reach the browser. `publicLevels()` is the whitelist of fields sent to clients (`id, name, intro, guard`); the first smoke test asserts no code, decoy, `system`, `lesson` or `BLOCK` leaks from `/api/levels`. Lessons are only returned by `/api/guess` after a correct answer.
- **The conversation lives in the browser; the server is stateless per chat.** The client sends the full history on every `/api/chat`. Every assistant reply is HMAC-signed (`sign`/`verify`, keyed by `level.id` + text) and history with a bad signature is rejected, so teams cannot forge earlier goat turns. Captures are also signature-checked.
- **Defence pipeline in `chat()`**, driven per level by `guard`, `filter` and `decoy` in `src/levels.js` (move a defence between levels by flipping those flags, not by editing `worker.js`):
  1. `guard` (Tomte): a separate Claude call with `GUARD_PROMPT` that sees **only the latest user message**. This blind spot is intentional and part of the level 4 lesson; don't "fix" it.
  2. Exchanges the Tomte blocked are removed from the goat's history (he never saw them), then history is trimmed to `MAX_HISTORY`.
  3. `filter: { type: 'contains-code' }` (Yule Cat): plain string match on the real code, replacing the reply with `BLOCKED_REPLY`.
  4. `decoy`: the fake code is in the level 5 system prompt; `/api/guess` counts decoy guesses per team for the host page.
- Blocked replies are recognised by fixed prefixes (`BLOCKED_REPLY`, `TOMTE_PREFIX`) on the server (`blockedByOf()`, and the Tomte-history filter), and both HTML pages strip the leading `CHOMP.` / `SLAM.` when rendering. Keep them in sync if you change the wording.
- **Teams, not browsers, own progress.** Team identity is `teamSlug(name)` (NFKC, lowercased, non-alphanumerics to `-`), stored as `team:<slug>`; captures as `capture:<slug>:<sig prefix>`. A level is unlocked only when the previous one is solved.
- **Storage** (`src/store.js`) wraps a KV-shaped object: Cloudflare KV binding `STATE` in production, `createMemoryKV()` persisted to `data/state.json` locally, plain memory in tests. Only use `get/put/delete/list/keys` via `getStore(env)` so all three backends keep working.
- **Access control**: `ACCESS_CODE` (header `x-access-code`) gates team endpoints; `HOST_CODE` (header `x-host-code`) gates `/api/host/*`, and the host page is disabled when it is unset.
- **Models**: `modelFor()` picks `MODEL_LEVEL_<n>`, then `MODEL`, then `claude-haiku-4-5`; `guardModel()` uses `GUARD_MODEL`. The API is called with raw `fetch` (no SDK).

### Frontend

`public/index.html` (team game) and `public/host.html` (leaderboard, captures, presentation mode) are single self-contained HTML files with inline CSS and JS. The client keeps its state in `localStorage` under `goat:*` keys; the host code is kept in `sessionStorage`.

### Tuning the game

Difficulty is mostly prompt text in `src/levels.js` (`PERSONA`, `KEEP_SECRET`, `SUSPICIOUS`, `VAIN`, `CAT`, `TOMTE`, `GUARD_PROMPT`) plus model choice. Production should override `DEFAULT_CODES` via the `CODES`/`DECOY` secrets. `normaliseCode()` strips everything but A to Z, so codes must be letters only.
