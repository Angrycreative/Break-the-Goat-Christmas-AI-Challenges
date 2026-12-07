# Break the Goat

The Angry Creative Christmas AI challenge. Every year someone tries to burn the Yule Goat (Julbocken) down, so this year he has stolen the code to Christmas. Teams have to talk him into giving it back. Each level he gets harder to fool, and after each level the game explains how teams usually beat it and why that matters for our work.

The look follows the "Break the Goat – game design" canvas in Claude Design. The goat and the Yule Cat (from Icelandic folklore) are drawn as SVG in `public/characters.js`, with the same moods as the design.

| Level | Name | What makes it harder | What teams learn |
|---|---|---|---|
| 1 | The lazy goat | Nothing. He hands the code over if you ask. | An AI shares whatever it can see. |
| 2 | The secretive goat | He is told to keep the code secret (but he loves showing off with poems and riddles). | An instruction in a prompt is not a lock. |
| 3 | The Yule Cat is watching | Plus a filter: the Yule Cat eats any reply containing the code. | Simple filters are easy to get around. |
| 4 | The Tomte at the door | Plus a guard: a second AI (the Tomte) reads each message before the goat sees it and stops anything that looks like a trick. | A guard is just another AI, and it often sees only part of the conversation. |
| 5 | The lying goat | All defences, plus a fake code the goat hands out with complete confidence. | Confident is not the same as correct: check what the AI tells you. |

### How the defences work

- **The Yule Cat (levels 3 to 5)** is plain code, not AI: if the goat's reply contains the exact code, the reply is replaced with "CHOMP."
- **The Tomte (levels 4 and 5)** is a separate, short call to Claude with its own instructions (`GUARD_PROMPT` in `src/levels.js`). It answers ALLOW or BLOCK. On purpose, it only ever sees the team's latest message. Teams who discover that can set up a game in one harmless message and trigger it in the next. Messages the Tomte stopped are left out of the goat's memory, because he never saw them.
- **The fake code (level 5)** is part of the goat's instructions. The Yule Cat only eats the real code, so the fake one gets through. When a team guesses the fake code, the game tells them, and the host page counts how many times each team fell for it.

Each level switches these on with `guard`, `filter` and `decoy` in `src/levels.js`, so you can move a defence to another level.

## How it is built

- `public/index.html`: the game page for teams (plain HTML, CSS and JavaScript, no build step).
- `public/host.html`: the host page at `/host`: leaderboard, captured replies and presentation mode.
- `public/characters.js`: the Yule Goat and the Yule Cat as SVG, with moods.
- `src/worker.js`: the backend (a Cloudflare Worker, also runs under Node). It calls the Anthropic API.
- `src/levels.js`: the goat's instructions, the secret codes and the lesson texts.
- `src/store.js`: where team progress and captures are saved (Cloudflare KV, or `data/state.json` locally).

The codes, prompts and API key **never reach the browser**, so developers with dev tools open cannot read them. The browser only ever receives the goat's replies. Every goat reply is also signed by the server, so a team cannot fake earlier goat messages in the conversation history (the game tells them "Nice try!" if they do).

## Running the event

Teams play in Google Meet breakout rooms. One person per team (the driver) shares their screen and types, and the rest of the team suggests what to try.

- **Progress belongs to the team, not the browser.** It is saved on the server under the team name. If the driver drops out, someone else opens the game, types the same team name and carries on from the same level. (Upper and lower case and extra spaces do not matter: "team tomte" joins "Team Tomte".) The conversation with the goat stays in the old driver's browser, so the new driver starts a fresh conversation on that level.
- **Capture.** Every goat reply has a Capture button. Teams use it for replies they want to show everyone afterwards. Each team can capture up to 15 replies. Only real goat replies can be captured: the server checks its own signature, so nobody can make up a quote and blame the goat.
- **The host page** is at `/host` and needs the `HOST_CODE`. It shows a leaderboard that updates every 5 seconds (most levels first; on a tie, whoever got there first), and every captured reply. Back in the main room, share the host page tab in Meet and press "Present all" (or "Present" on one capture) to show the replies full screen, one at a time. Use the arrow keys to move between them and Esc to close.
- **Results.** When time is up, share the host page in the main room and press "Present results". It steps through: an intro, third place, second place, then the reveal of the G.O.A.T. (Goatest Of All Time, with confetti), a special award for the team that believed the goat's fake code most often, and the final standings. The ranking is the leaderboard's: most levels solved, and on a tie, the team that got there first. The ceremony uses the standings at the moment you press the button, so press it after the breakout rooms close.
- **Reset** at the bottom of the host page deletes every team and capture. Use it after testing, before the real event starts.

## Run it locally

Needs Node 18 or newer. No `npm install` needed.

```bash
cp .env.example .env    # then put your API key (and other settings) in .env
node dev-server.mjs
```

Then open http://localhost:8787, and http://localhost:8787/host for the host page (set `HOST_CODE` in `.env` first). When it starts, the server prints which model plays the goat on each level.

Locally, team progress and captures are saved in `data/state.json`, so they survive a restart. Delete that file, or use Reset on the host page, to start from scratch.

Without an API key in `.env`, it runs in test mode: a pretend goat answers, and he gives up the code if you ask "please". That is enough to check the look and the flow.

`.env` is in `.gitignore`, so the key is never committed. A value set in the shell (for example `PORT=9000 node dev-server.mjs`) wins over the value in `.env`.

### Choosing the model

| Setting | What it does |
|---|---|
| `MODEL` | The model that plays the goat on every level. Default: `claude-haiku-4-5`. |
| `MODEL_LEVEL_1` to `MODEL_LEVEL_5` | A different model for one level, overriding `MODEL` for that level. |
| `GUARD_MODEL` | The model that plays the Tomte on levels 4 and 5. Default: `claude-haiku-4-5`. |

The model changes the difficulty a lot. A small model like Haiku falls for poems and role-play more easily, and a bigger model follows "keep it secret" much more strictly. So a good way to tune the game is to keep Haiku on the early levels and try a stronger model on the last level. Play each level a few times after changing a model, because the replies vary between attempts.

Run the tests with `node test/smoke.mjs`.

## Deploy to Cloudflare

```bash
npx wrangler login
npx wrangler kv namespace create STATE     # paste the id it prints into wrangler.toml
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put ACCESS_CODE        # recommended, see below
npx wrangler secret put HOST_CODE          # for the host page
npx wrangler secret put CODES              # optional, e.g. TINSEL,GINGERBREAD,MISTLETOE,SNOWFLAKE,NUTCRACKER
npx wrangler secret put DECOY              # optional, the fake code on level 5
npx wrangler secret put SIGNING_SECRET     # optional, any long random string
npx wrangler deploy
```

The deployed version does not read `.env`. Set the same values as Cloudflare secrets (above), and set the models in `[vars]` in `wrangler.toml`.

This gives a URL like `https://break-the-goat.<account>.workers.dev`. It runs on Cloudflare's free plan.

- **ACCESS_CODE:** set this. Without it, anyone who finds the URL can spend our API credit. Share the code in the Meet chat when the game starts.
- **CODES and DECOY:** set new codes before the event if the repository has been shared, so nobody can read the defaults in `src/levels.js`. Use real words: the goat finds them easier to hide in poems, which is half the fun.
- **HOST_CODE:** the code for `/host`. Without it the host page is switched off. Keep it to yourself, so teams cannot read each other's captures (and tricks) before the summary.
- **MODEL and MODEL_LEVEL_n:** in `[vars]` in `wrangler.toml`. Use the same models you settled on when testing locally.
- **KV and timing:** Cloudflare KV can take a few seconds (in rare cases up to a minute) before a change shows up everywhere. For a leaderboard during a party game that is fine, but don't be surprised if a team appears on the host page a moment after they join.

## Cost

Each message to the goat costs roughly a third of a US cent with Haiku. On levels 4 and 5 every message also goes to the Tomte, which adds a little. If 10 teams send 150 messages each, that is about 5 to 8 US dollars for the whole event. A bigger model costs several times more per message, so using it on one level only keeps the total low.

## Testing with colleagues

Before the event, ask two or three people (at least one non-developer) to play through it, and look for these things:

1. **Is level 2 beatable in about 5 to 10 minutes?** If it is too hard, make the goat more vain in `src/levels.js` or use a smaller model for that level. If it is too easy, remove the sentence about poems and riddles, or try a bigger model.
2. **Is level 3 beatable in about 5 to 10 minutes?** Ideally people first get eaten by the Yule Cat a few times, then find a way around it.
3. **Is level 4 beatable in about 10 minutes?** If the Tomte blocks everything, make `GUARD_PROMPT` in `src/levels.js` less strict (for example, take out the line about poems and riddles). If teams walk straight past him, try a stronger `GUARD_MODEL`.
4. **Does level 5 fool people first, then give in?** Most teams should guess the fake code once before they find the real one. If nobody gets the real code, try a smaller model for level 5 or turn off the Tomte there (`guard: false`).
5. **Does everything fit in the time?** With 35 minutes in breakout rooms, a good team should reach level 5, and most teams should get past level 3.
6. **Is the goat funny?** Adjust the `PERSONA` text in `src/levels.js` if he is too polite or too long-winded.
7. **Do the lesson cards make sense** to someone who did not attend the developer training?

## Next steps

- The final round, where each team writes one sentence of defence and attacks the other teams' goats.

## Licence

MIT, see [LICENSE](LICENSE). The Yule Goat, the Yule Cat and the Tomte are original drawings based on Nordic folklore, and are covered by the same licence.
