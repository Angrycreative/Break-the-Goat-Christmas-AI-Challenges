# break-the-goat

Angry Creative's Christmas AI afternoon: three activities on one server. **Break the Goat** (teams talk a Claude-played Yule Goat into revealing a code over five levels), **Christmas whispers** (picture chains drawn by Gemini) and **Julklappsrim** (secret santa gift rhymes). Read the README before changing game behaviour.

## References

@README.md
@package.json

## Conventions

### Development

- No dependencies and no build step: plain ES modules, Node 18+.
- `npm run dev` reads `.env` (copy from `.env.example`); shell variables win over `.env`. Without `ANTHROPIC_API_KEY`, or with `MOCK=1`, a pretend goat answers: he gives up the code when asked "please" (on level 1 only after a first refusal, and also for a compliment to his horns or "not a secret"; the decoy or real code on level 5 for "please" or "real").
- `npm test` runs `test/smoke.mjs` (the goat and shared parts), `test/whispers.mjs` and `test/rhyme.mjs`: plain `node:assert` with a tiny `test()` helper, run top to bottom in mock mode against `worker.fetch` directly. Run one file with `node test/<file>.mjs`. There is no single-test filter, and tests within a file share state, so add new cases in order rather than isolating them. External APIs (Anthropic, Gemini) are tested by stubbing `globalThis.fetch`.
- The deployed Worker does not read `.env`: secrets go in via `wrangler secret put`, models in `[vars]` in `wrangler.toml`.
- Local state persists in `data/state.json` (gitignored), written to a `.tmp` file and renamed into place. If the file exists but cannot be parsed, the dev server refuses to start rather than overwrite it. Delete it, or use Reset on `/host`, to start fresh.

### Architecture

One Worker (`src/worker.js`) serves `/api/*` and routes to `src/whispers.js` and `src/rhyme.js` for those activities; everything else is static files from `public/` (Workers Assets on Cloudflare, a small file server in `dev-server.mjs` locally). `dev-server.mjs` wraps Node requests in Fetch `Request` objects and calls the same `worker.fetch(request, env)`, so local and deployed behaviour share one code path. `env` is the only configuration channel.

The event runs on the dev server behind Apache vhosts (`goat.`, `whispers.`, `rhyme.jdj.ac.dev`, all proxied to one port with `ProxyPreserveHost`). `dev-server.mjs` picks the page for `/` from the first label of the `Host` header (`SITE_PAGES`); `/goat`, `/whispers`, `/rhyme` work locally, and `/host` is shared. Each activity has an open/closed switch (`event:activities`, `activities()` in `worker.js`); closed activities refuse their endpoints with code `closed`, and their pages show a "not yet" screen that polls `/api/activities` and reloads when opened.

### Invariants

- **Secrets stay server-side.** Codes, system prompts, lessons and `GUARD_PROMPT` live in `src/levels.js` and must never reach the browser. `publicLevels()` is the whitelist of fields sent to clients (`id, name, intro`, plus `guard` and `filter` as booleans); the first smoke test asserts no code, decoy, `system`, `lesson` or `BLOCK` leaks from `/api/levels`. Codes and lessons are only returned by `/api/guess` after a correct answer, and by `/api/solved` for levels the team has already solved.
- **The conversation lives in the browser; the server is stateless per chat.** The client sends the full history on every `/api/chat`. Every assistant reply is HMAC-signed (`sign`/`verify`, keyed by `level.id` + text) and history with a bad signature is rejected, so teams cannot forge earlier goat turns. Captures are also signature-checked.
- **Defence pipeline in `chat()`**, driven per level by `guard` (the Tomte), `filter` (the Yule Cat) and `decoy` in `src/levels.js`. Move a defence between levels by flipping those flags, not by editing `worker.js`. The defences have deliberate weaknesses that the lessons are built on: read `docs/for-game-host.md` before changing any of them, and don't "fix" a weakness it describes.
- **No spoilers in public docs.** How levels are beaten belongs only in `docs/for-game-host.md`, not in the README.
- Blocked replies are recognised by fixed prefixes (`BLOCKED_REPLY`, `TOMTE_PREFIX`) on the server (`blockedByOf()`, and the Tomte-history filter), and both HTML pages strip the leading `CHOMP.` / `SLAM.` when rendering. Keep them in sync if you change the wording.
- **Teams, not browsers, own progress.** Team identity is `teamSlug(name)` (NFKC, lowercased, non-alphanumerics to `-`), stored as `team:<slug>` (including hints taken per level); captures as `capture:<slug>:<sig prefix>`; per-level counters for the host page and CSV as `stats:<slug>`; the breakout timer as `event:timer`; the game mode as `event:game` (`gamePhase()` in `worker.js` turns mode + timer into a phase: `waiting`, `playing`, `paused` or `time_up`; chat, hints and guesses check it, and `time_up` allows one final guess per team, tracked as `finalGuessFor` = the timer's `endsAt`); a random `event:id` that changes on every reset. The game page stores the event id in `localStorage`, sends it as `x-event-id`, and wipes its saved team and chats when the server answers 409 `event_reset` or `/api/levels` reports a different id. A level is unlocked only when the previous one is solved, and a team reaches level n when it solves level n-1 (time per level and hint timing are derived from that). Host Reset deletes all four prefixes.
- **Team PIN.** The first `join` of a team creates a 4-digit `pin` on `team:<slug>` and returns it; every later `join`, and every team endpoint via `requireTeam()`, must send it as `body.pin` (`checkPin()`, at most 5 wrong PINs per team per minute, in memory). Without it any player could pick another team from the dropdown and read its codes from `/api/solved`. Pages add `pin` to every body that has `team`, show it next to the team name, and ask for it on `wrong_pin`. The host page shows it behind a button (the page is often screen-shared). Teams from before PINs get one on their next join.
- **Storage** (`src/store.js`) wraps a KV-shaped object: Cloudflare KV binding `STATE` in production, `createMemoryKV()` persisted to `data/state.json` locally, plain memory in tests. Only use `get/put/update/delete/list/keys` via `getStore(env)` so all three backends keep working. Use `update(key, fn)` (queued per key) for any read-change-write of a team or stats document, so concurrent requests from one team don't overwrite each other. `fn` gets `null` when the document is gone (a reset can land mid-request): return `undefined` to write nothing, and treat an `undefined` result as "deleted" (the goat answers `no_team`).
- **Errors never take the server down.** `worker.fetch` awaits `handleRequest` inside its try, and `dev-server.mjs` wraps every request, so any thrown error becomes a 500 for that request only. Keep routes as `return handler(...)` inside `handleRequest`. Request bodies over 64 KB get a 413.
- **Message limit**: `RATE_LIMIT_PER_MINUTE` (default 10) per team, and `GUESS_LIMIT_PER_MINUTE` (default 10) for code guesses so nobody can try a word list, kept in memory in `worker.js`. Exact on the dev server, per instance on Cloudflare. Tests set it high and test it separately.
- **Per-activity event ids and reset.** `event:id:<activity>` changes when that activity is reset; pages send `x-event-id: <activity>:<id>` and wipe their saved state on 409 `event_reset`. Reset (`hostReset`) takes a `scope` (`goat`, `whispers`, `rhyme`, or `all`, the default): see `RESET_PREFIXES`. The goat reset deletes teams too (whispers keeps its own copy of the order and names in `whispers:game`, so its drivers just rejoin); `event:game` and `event:activities` always survive.
- **Christmas whispers** (`src/whispers.js`): only the host writes `whispers:game`; each team writes only its own `whispers:step:<round>:<slug>` (claimed with `update`, so two drivers cannot draw twice). Team i in round r works on chain (i - r) mod T; the order is fixed at start. Pictures are binary values `image:whispers:<id>` (`putBinary`/`getBinary`; files in `data/images/` locally) served from `/api/image/<activity>/<id>` without a code, with a sandboxing CSP. Without `GEMINI_API_KEY` (or with `MOCK=1`), `src/images.js` makes a placeholder SVG; the style prompt there must keep its "no text in the picture" rule.
- **Team list** (`src/roster.js`, `event:roster`): when the host has saved team names, `join()` only accepts those (by slug) and uses the host's spelling; the join screens get the names from `/api/levels` and `/api/activities` and show a dropdown. The people list (name, role, team) is host-only and never sent to players; `assignTeams()` balances team sizes and each role. It is event setup, so no reset deletes it.
- **Julklappsrim privacy** (`src/rhyme.js`): a person's description is only ever returned to their secret santa (via `/api/rhyme/me`, with their 128-bit token) and to the host. No player endpoint lists people; `test/rhyme.mjs` checks this. The draw is a derangement (`derange()`).
- **Access control**: `ACCESS_CODE` (header `x-access-code`) gates team and person endpoints; `HOST_CODE` (header `x-host-code`) gates `/api/host/*`, and the host page is disabled when it is unset.
- **Models**: `modelFor()` picks `MODEL_LEVEL_<n>`, then `MODEL`, then `claude-haiku-4-5`; `guardModel()` uses `GUARD_MODEL`. The API is called with raw `fetch` (no SDK).

### Frontend

`public/index.html` (the goat), `public/whispers.html`, `public/rhyme.html` and `public/host.html` are single self-contained HTML files with inline CSS and JS, sharing the same colours and fonts. Pages keep their state in `localStorage` under `goat:*`, `whispers:*` and `rhyme:*` keys (they share an origin locally); the host code is kept in `sessionStorage`. All user text goes into the page with `textContent`, never `innerHTML`.

### Tuning the game

Difficulty is mostly prompt text in `src/levels.js` (`PERSONA`, `KEEP_SECRET`, `SUSPICIOUS`, `VAIN`, `CAT`, `TOMTE`, `GUARD_PROMPT`) plus model choice. Production should override `DEFAULT_CODES` via the `CODES`/`DECOY` secrets. `normaliseCode()` strips everything but A to Z, so codes must be letters only.
