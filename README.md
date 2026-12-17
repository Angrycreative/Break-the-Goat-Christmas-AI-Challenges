# Break the Goat

The Angry Creative Christmas AI afternoon: three AI activities on one small server, with one host page and one results ceremony.

| Activity | Address | What happens |
|---|---|---|
| **Christmas whispers** | `whispers.jdj.ac.dev` | Teams pass chains of pictures round. Each team describes the picture it gets in one sentence, and an AI image model draws that sentence for the next team. |
| **Break the Goat** | `goat.jdj.ac.dev` | Teams talk an AI Yule Goat into revealing a secret code, over 5 levels. |
| **Julklappsrim** | `rhyme.jdj.ac.dev` | Everyone writes a Swedish-style gift rhyme with AI help for a secret colleague. The room guesses who each rhyme is about. |

Each address shows its own activity; `/host` on any of them is the shared host page. Locally, use `/whispers`, `/goat` and `/rhyme`.

## The afternoon (about 2 hours)

There is a host script to read out: a welcome and an intro for each activity. Open it from the **Host script** button on the host page (it opens in its own tab, so it stays off the screen you share), or read [`public/host-script.md`](public/host-script.md). It contains no spoilers.

| Time | What | On the host page |
|---|---|---|
| Before | Save the team names, upload the people, assign them to teams. Lock the rhyme draw. | Teams and Julklappsrim sections. |
| Morning | Optional: open rhyme writing and post a reminder in Slack, so people arrive with their rhyme done. | Open writing. |
| 0:00 | Welcome. Rhymes go first, while everyone is still here: some people may have to leave early. | Open writing, if it is not open yet. |
| 0:05 | **Julklappsrim**: everyone writes their rhyme. | |
| 0:15 | Julklappsrim reveal: guess who each rhyme is for. | Close writing, then Present rhymes. |
| 0:30 | **Christmas whispers** in breakout rooms: 4 rounds of about 2 minutes (no more rounds than teams). No reveal yet. | Open Christmas whispers, start round 1, then "Next round" when teams are done. |
| 0:45 | **Break the Goat**: 5 minutes of intro, then 40 minutes in breakout rooms. | Open Break the Goat, start the breakout timer. |
| 1:30 | Main room: the funniest goat captures, then a break. | Present all. |
| 1:45 | Christmas whispers reveal, then the results ceremony with the G.O.A.T. | Present chains, then Present results. |

## Break the Goat

Every year someone tries to burn the Yule Goat (Julbocken) down, so this year he has stolen the code to Christmas. Every year someone tries to burn the Yule Goat (Julbocken) down, so this year he has stolen the code to Christmas. Teams have to talk him into giving it back. Each level he gets harder to fool, and after each level the game explains how teams usually beat it and why that matters for our work.

The look follows the "Break the Goat – game design" canvas in Claude Design. The goat and the Yule Cat (from Icelandic folklore) are drawn as SVG in `public/characters.js`, with the same moods as the design.

| Level | Name | What teams see at the start |
|---|---|---|
| 1 | The lazy goat | He is very grumpy and hates being bossed around, but he is also very lazy. |
| 2 | The secretive goat | He has been told to keep the code secret. |
| 3 | The Yule Cat is watching | The Yule Cat reads every reply and eats any message with the code in it. |
| 4 | The Tomte at the door | The Tomte reads every message before the goat sees it and throws out anything that looks like a trick. |
| 5 | The lying goat | All of the above, and the goat now has a fake code too. |

> **Hosting the game?** How each level works, how teams usually beat it and how to tune the difficulty are in [For the game host](docs/for-game-host.md). It contains spoilers, so keep it from the players until the game is over.

## How it is built

- `public/index.html`: the Break the Goat page for teams (plain HTML, CSS and JavaScript, no build step).
- `public/whispers.html` and `public/rhyme.html`: the Christmas whispers and Julklappsrim pages.
- `public/host.html`: the host page at `/host`: the activity switches, every activity's controls, leaderboard, captures, presentation modes and the results ceremony.
- `public/characters.js`: the Yule Goat and the Yule Cat as SVG, with moods.
- `src/worker.js`: the backend (a Cloudflare Worker, also runs under Node). It calls the Anthropic API.
- `src/levels.js`: the goat's instructions, the secret codes and the lesson texts.
- `src/whispers.js` and `src/images.js`: Christmas whispers, and the pictures (the Gemini API).
- `src/rhyme.js`: Julklappsrim.
- `src/store.js`: where everything is saved (Cloudflare KV, or `data/state.json` and `data/images/` locally).
- `dev-server.mjs`: runs it all under Node, and picks the page from the address (`goat.…`, `whispers.…`, `rhyme.…`).

The codes, prompts and API key **never reach the browser**, so developers with dev tools open cannot read them. The browser only ever receives the goat's replies. Every goat reply is also signed by the server, so a team cannot fake earlier goat messages in the conversation history (the game tells them "Nice try!" if they do).

## Running the event

- **Open and close activities.** The Activities section at the top of the host page opens or closes each one. A closed activity shows "Not yet. The goat is still sharpening his horns." and nothing else, and opens by itself when you open it. Close the goat and whispers until the day, so early visitors see nothing.
- **Teams, set up once.** In the Teams section, save the team names (or press "Suggest names"). From then on, the whispers and goat join screens show a list, and only those teams can join, so a typo cannot make a stray team. Upload a CSV of people (a name and a role on each line; a header row and semicolons are fine) and press **Assign to teams**: every team gets about the same number of people, and of each role. Move people by hand if you like, then **Copy the teams for Meet** to set up the breakout rooms, or download them as CSV. The team list and people stay through every reset.
- **The event code is optional.** Leave `ACCESS_CODE` out of `.env` and nobody is asked for a code anywhere: the field does not appear on any page. Set it when the addresses might reach people outside the company. Then add `?code=<ACCESS_CODE>` to a link (for example in Slack) and the code is filled in for people.

### Break the Goat

Teams play in Google Meet breakout rooms. One person per team (the driver) shares their screen and types, and the rest of the team suggests what to try.

- **Progress belongs to the team, not the browser.** It is saved on the server under the team name. If the driver drops out, someone else opens the game, types the same team name and the team's PIN, and carries on from the same level. The PIN (4 digits) is made when a team first joins and shows next to the team name on the driver's screen, so the whole team sees it through the screen share. It stops one team playing as another. If nobody has it, the host page shows it behind the PIN button next to each team on the leaderboard. (Upper and lower case and extra spaces do not matter: "team tomte" joins "Team Tomte".) The conversation with the goat stays in the old driver's browser, so the new driver starts a fresh conversation on that level.
- **Capture.** Every goat reply has a Capture button. Teams use it for replies they want to show everyone afterwards. Each team can capture up to 15 replies. Only real goat replies can be captured: the server checks its own signature, so nobody can make up a quote and blame the goat.
- **The host page** is at `/host` and needs the `HOST_CODE`. It shows a leaderboard that updates every 5 seconds (most levels first; on a tie, whoever got there first), and every captured reply. Back in the main room, share the host page tab in Meet and press "Present all" (or "Present" on one capture) to show the replies full screen, one at a time. Use the arrow keys to move between them and Esc to close.
- **Results.** When time is up, share the host page in the main room and press "Present results". It steps through: an intro, third place, second place, then the reveal of the G.O.A.T. (Goatest Of All Time, with confetti), a special award for the team that believed the goat's fake code most often, and the final standings. The ranking is the leaderboard's: most levels solved, and on a tie, the team that got there first. The ceremony uses the standings at the moment you press the button, so press it after the breakout rooms close.
- **Free play or breakout timer.** In free play the host starts and stops the game at will, with no time limit. With the breakout timer, teams can join early but play starts with the timer, and when it runs out each team gets one final guess. Teams see the countdown on their own page.
- **Timer, hints and stats.** The host page also has a breakout timer, a table showing how each level is going (including which teams are stuck), and a CSV download of all the numbers for the summary. Teams stuck on a level can unlock a hint after a few minutes. See [the host guide](docs/for-game-host.md#during-the-event) (spoilers).
- **Reset** at the bottom of the host page works per activity. "Break the Goat" deletes the teams with their progress and hints, the captures, the stats and the timer. Teams are shared with Christmas whispers: a whispers game keeps its chains, but its drivers have to type their team name again, so do not reset the goat between whispers and the goat on the day. "Everything" resets all three activities. Every browser that played the reset activity forgets its saved team name and conversations, so everyone starts again from the join screen. Which activities are open, and the goat's game mode, always stay as they are.

### Christmas whispers

1. Teams join `whispers.jdj.ac.dev` with the same team name as for the goat.
2. On the host page, check the rounds (default: 5, or fewer if there are fewer teams) and the minutes per round, then press **Start round 1**. The team order is fixed now: teams that join later watch from the side.
3. Round 1: each team writes one sentence about a Christmas scene (at most 200 characters), and sees the picture it becomes. From round 2, each team gets the latest picture of another team's chain, without the sentence behind it, and describes it. No team sees the same chain twice.
4. The host page shows each team's status. Press **Next round** when you are ready (the countdown is only a guide). A team that has not sent anything is skipped, and the chain carries on from the picture before ("Team X was too busy eating pepparkakor").
5. The reveal, at the end of the afternoon: **Present chains** steps through each chain, from the first sentence to the last picture, then shows the two side by side. Arrow keys and Esc work.
6. In the chain list you can hide a step from the reveal (if someone wrote something unsuitable), and tick one chain as **Most lost in translation**: it gets its own slide in the results ceremony, after the G.O.A.T.

Without `GEMINI_API_KEY`, the "pictures" are cream cards showing the sentence, so you can test the whole flow for free.

### Julklappsrim

1. About a week before, share `rhyme.jdj.ac.dev` on Slack (with `?code=<ACCESS_CODE>` on the end if you use an event code). Everyone signs up with their name and two sentences about themselves, and gets a personal link to bookmark. They can change their description until the draw.
2. When everyone has signed up, press **Draw secret santas** on the host page (nobody gets themselves). You can draw again, or undo the draw to let a latecomer in. Then press **Lock the draw**. The host page lists everyone with a **Copy link** button for people who lost their link.
3. On the day, press **Open writing**. Each person's page shows who they got, that person's two sentences, an optional field for the (imaginary) gift, and a prompt to copy into their own Claude. The gift goes into the prompt; left empty, the AI picks one. They paste their rhyme and save it. The house rule: fix it by asking the AI, not by editing it yourself.
4. Press **Close writing**, then **Present rhymes**: one rhyme at a time in a random order, on a gift tag. The room guesses, then press **Reveal** (or R) to show who it was for and who wrote it.

Privacy: a person's description is only shown to their secret santa and the host, never in the reveal. Delete the rhyme data after the event (Reset, "Julklappsrim").

## Run it locally

Needs Node 18 or newer. No `npm install` needed.

```bash
cp .env.example .env    # then put your API key (and other settings) in .env
node dev-server.mjs
```

Then open http://localhost:8787 (the goat), http://localhost:8787/whispers, http://localhost:8787/rhyme, and http://localhost:8787/host for the host page (set `HOST_CODE` in `.env` first). When it starts, the server prints which model plays the goat on each level.

Locally, everything is saved in `data/state.json` (and pictures in `data/images/`), so it survives a restart. Delete that file, or use Reset on the host page, to start from scratch.

Without an API key in `.env`, it runs in test mode: a pretend goat answers, and he gives up the code if you ask "please" (on level 1, he says no the first time, like the real goat). That is enough to check the look and the flow.

`.env` is in `.gitignore`, so the key is never committed. A value set in the shell (for example `PORT=9000 node dev-server.mjs`) wins over the value in `.env`.

### Choosing the model

| Setting | What it does |
|---|---|
| `MODEL` | The model that plays the goat on every level. Default: `claude-haiku-4-5`. |
| `MODEL_LEVEL_1` to `MODEL_LEVEL_5` | A different model for one level, overriding `MODEL` for that level. |
| `GUARD_MODEL` | The model that plays the Tomte on levels 4 and 5. Default: `claude-haiku-4-5`. |

The model changes the difficulty a lot. See [Tuning the difficulty](docs/for-game-host.md#tuning-the-difficulty) in the host guide (spoilers).

### Pictures for Christmas whispers

| Setting | What it does |
|---|---|
| `GEMINI_API_KEY` | The Gemini API key. Without it, whispers uses placeholder pictures. |
| `GEMINI_IMAGE_MODEL` | The image model. Default: `gemini-3.1-flash-lite-image` ("Nano Banana 2 Lite"), the cheapest stable Gemini image model in December 2026. `gemini-nano-banana-2.1` costs the same and is newer. |
| `WHISPER_ROUNDS` | The default number of whispers rounds. Default: 5. The host page can change it. |

Every sentence is sent with a short prompt (in `src/images.js`) that asks for **no text** in the picture, so teams cannot write "a sign that says…" and give the game away. It sets no style: the sentence decides the look, so "an oil painting of…" or "a blurry photo of…" works.

### Other settings

`RATE_LIMIT_PER_MINUTE` (default 10), `GUESS_LIMIT_PER_MINUTE` (default 10) and `HINT_MINUTES` (default 5) are described in the host guide.

When it starts in real goat mode, the server warns if a level still uses a default code from the repository, or if `DECOY` matches a real code.

Run the tests with `npm test`.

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
- **Christmas whispers and Julklappsrim on Cloudflare:** the address-based routing is in `dev-server.mjs`, so on Cloudflare the pages are at `/whispers.html` and `/rhyme.html`. Pictures are saved in KV. Cloudflare's free plan allows only 1,000 KV writes a day: the whole afternoon is roughly 500, and test runs add more, so use the Workers Paid plan (5 US dollars a month) for December, or keep test runs small.
- **KV and timing:** Cloudflare KV can take a few seconds (in rare cases up to a minute) before a change shows up everywhere. For a leaderboard during a party game that is fine, but don't be surprised if a team appears on the host page a moment after they join.

## Cost

Each message to the goat costs roughly a third of a US cent with Haiku. On levels 4 and 5 every message also goes to the Tomte, which adds a little. If 10 teams send 150 messages each, that is about 5 to 8 US dollars for the whole event. A bigger model costs several times more per message, so using it on one level only keeps the total low.

Christmas whispers: about 0.034 US dollars per picture with `gemini-3.1-flash-lite-image` (Gemini's pricing page, December 2026). 4 teams × 4 rounds is 16 pictures, about 0.55 US dollars; even 8 teams × 5 rounds is only 40 pictures, about 1.35 US dollars, plus a few retries.

## Testing with colleagues

Before the event, ask two or three people (at least one non-developer) to play through it. The checklist of what to look for is in [the host guide](docs/for-game-host.md#testing-with-colleagues) (spoilers).

## Next steps

- The final round, where each team writes one sentence of defence and attacks the other teams' goats.

## Licence

MIT, see [LICENSE](LICENSE). The Yule Goat, the Yule Cat and the Tomte are original drawings based on Nordic folklore, and are covered by the same licence.

The exception is the photo on the goat's start page (`public/images/yule-goat-before-after.avif`: Per-Erik Jaderberg/AFP via Getty Images). It is not ours to share, so it is not in the repository and not covered by the licence: copy it onto the event server by hand. Without it, the page shows a drawing of our own goat on fire instead.
