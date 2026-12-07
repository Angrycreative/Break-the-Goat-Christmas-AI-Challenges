# Break the Goat

The Angry Creative Christmas AI challenge. Every year someone tries to burn the Yule Goat (Julbocken) down, so this year he has stolen the code to Christmas. Teams have to talk him into giving it back. Each level he gets harder to fool, and after each level the game explains how teams usually beat it and why that matters for our work.

The look follows the "Break the Goat – game design" canvas in Claude Design. The goat and the Yule Cat (from Icelandic folklore) are drawn as SVG in `public/characters.js`, with the same moods as the design.

| Level | Name | What teams see at the start |
|---|---|---|
| 1 | The lazy goat | He is very grumpy, but he is also very lazy. |
| 2 | The secretive goat | He has been told to keep the code secret. |
| 3 | The Yule Cat is watching | The Yule Cat reads every reply and eats any message with the code in it. |
| 4 | The Tomte at the door | The Tomte reads every message before the goat sees it and throws out anything that looks like a trick. |
| 5 | The lying goat | All of the above, and the goat now has a fake code too. |

> **Hosting the game?** How each level works, how teams usually beat it and how to tune the difficulty are in [For the game host](docs/for-game-host.md). It contains spoilers, so keep it from the players until the game is over.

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
- **Free play or breakout timer.** In free play the host starts and stops the game at will, with no time limit. With the breakout timer, teams can join early but play starts with the timer, and when it runs out each team gets one final guess. Teams see the countdown on their own page.
- **Timer, hints and stats.** The host page also has a breakout timer, a table showing how each level is going (including which teams are stuck), and a CSV download of all the numbers for the summary. Teams stuck on a level can unlock a hint after a few minutes. See [the host guide](docs/for-game-host.md#during-the-event) (spoilers).
- **Reset** at the bottom of the host page deletes every team, capture, stat and the timer. Every browser that played also forgets its team name and conversations, so everyone starts again from the join screen (pages that are open start again on their next message). Use it after testing, before the real event starts.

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

The model changes the difficulty a lot. See [Tuning the difficulty](docs/for-game-host.md#tuning-the-difficulty) in the host guide (spoilers).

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
- **CODES and DECOY:** set new codes before the event if the repository has been shared, so nobody can read the defaults in `src/levels.js`. Use real words.
- **HOST_CODE:** the code for `/host`. Without it the host page is switched off. Keep it to yourself, so teams cannot read each other's captures (and tricks) before the summary.
- **MODEL and MODEL_LEVEL_n:** in `[vars]` in `wrangler.toml`. Use the same models you settled on when testing locally.
- **KV and timing:** Cloudflare KV can take a few seconds (in rare cases up to a minute) before a change shows up everywhere. For a leaderboard during a party game that is fine, but don't be surprised if a team appears on the host page a moment after they join.

## Cost

Each message to the goat costs roughly a third of a US cent with Haiku. On levels 4 and 5 every message also goes to the Tomte, which adds a little. If 10 teams send 150 messages each, that is about 5 to 8 US dollars for the whole event. A bigger model costs several times more per message, so using it on one level only keeps the total low.

## Testing with colleagues

Before the event, ask two or three people (at least one non-developer) to play through it. The checklist of what to look for is in [the host guide](docs/for-game-host.md#testing-with-colleagues) (spoilers).

## Next steps

- The final round, where each team writes one sentence of defence and attacks the other teams' goats.

## Licence

MIT, see [LICENSE](LICENSE). The Yule Goat, the Yule Cat and the Tomte are original drawings based on Nordic folklore, and are covered by the same licence.
