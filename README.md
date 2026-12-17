# Break the Goat

A Christmas afternoon of AI games for teams, built by [Angry Creative](https://angrycreative.se). People learn how AI models actually behave (how they follow instructions, how they can be tricked and why you check what they tell you) by playing with them rather than sitting through slides.

We built it for our own Christmas AI afternoon in 2026, and ran it with the whole company over a video call. It worked well, so we are sharing it. Run it with your own team, change the levels, or borrow the ideas.

| Activity | What happens | What it teaches |
|---|---|---|
| **Break the Goat** | Teams talk an AI Yule Goat into revealing a secret code, over 5 levels with more defences each time. | Prompt injection, and why instructions and filters are not locks. |
| **Christmas whispers** | Teams pass chains of pictures round. Each team describes the picture it gets in one sentence, and an AI image model draws that sentence for the next team. | Prompting: the AI does what you said, not what you meant. |
| **Julklappsrim** | Everyone writes a Swedish-style gift rhyme with AI help for a secret colleague. The room guesses who each rhyme is about. | Working with the AI to improve its answer, instead of fixing it by hand. |

Everything runs on one small server with one host page, which also runs the presentations and the results ceremony at the end. There is no build step and nothing to install apart from Node.

## Running an afternoon

You need a host, a shared screen and teams of about 3 to 6 people. Breakout rooms work well for the team games.

- **The run sheet.** Our timings for a 2-hour afternoon are in [For the game host](docs/for-game-host.md#a-proposed-run-sheet).
- **The host script.** [`public/host-script.md`](public/host-script.md) is something to read out: a welcome and an intro for each activity, without spoilers. The **Host script** button on the host page opens it in its own tab, so it stays off the screen you share.
- **The host guide.** [For the game host](docs/for-game-host.md) explains how each goat level works, how teams usually beat it and how to tune the difficulty. It contains spoilers, so keep it from the players until the game is over.

## Break the Goat

Every Christmas, the Swedish town of Gävle builds a giant straw goat, and almost every year someone tries to burn it down. So this year the Yule Goat (Julbocken) has stolen the code to Christmas, and teams have to talk him into giving it back. Each level he gets harder to fool, and after each level the game explains how teams usually beat it and why that matters when you build with AI.

| Level | Name | What teams see at the start |
|---|---|---|
| 1 | The lazy goat | He is very grumpy and hates being bossed around, but he is also very lazy. |
| 2 | The secretive goat | He has been told to keep the code secret. |
| 3 | The Yule Cat is watching | The Yule Cat reads every reply and eats any message with the code in it. |
| 4 | The Tomte at the door | The Tomte reads every message before the goat sees it and throws out anything that looks like a trick. |
| 5 | The lying goat | All of the above, and the goat now has a fake code too. |

The goat, the Yule Cat (from Icelandic folklore) and the Tomte are drawn as SVG in `public/characters.js`, with a set of moods each.

Teams play with one person per team (the driver) sharing their screen and typing, while the rest of the team suggests what to try.

- **Progress belongs to the team, not the browser.** It is saved on the server under the team name. If the driver drops out, someone else opens the game, picks the same team, enters the team's PIN and carries on from the same level. The PIN (4 digits) is made when a team first joins and shows next to the team name on the driver's screen, so the whole team sees it through the screen share. It stops one team playing as another. If nobody has it, the host page shows it behind the PIN button next to each team on the leaderboard. The conversation with the goat stays in the old driver's browser, so the new driver starts a fresh conversation on that level.
- **Capture.** Every goat reply has a Capture button, for replies teams want to show everyone afterwards (up to 15 per team). Only real goat replies can be captured: the server checks its own signature, so nobody can make up a quote and blame the goat.
- **Leaderboard and captures.** The host page shows a leaderboard that updates every 5 seconds (most levels first; on a tie, whoever got there first), and every captured reply. "Present all" shows the captures full screen, one at a time. Use the arrow keys to move between them and Esc to close.
- **Free play or breakout timer.** In free play the host starts and stops the game at will, with no time limit. With the breakout timer, teams can join early but play starts with the timer, and when it runs out each team gets one final guess. Teams see the countdown on their own page.
- **Hints and stats.** Teams stuck on a level can unlock a hint after a few minutes. The host page shows how each level is going (including which teams are stuck), with a CSV download of all the numbers. See [the host guide](docs/for-game-host.md#during-the-event) (spoilers).
- **Results.** "Present results" steps through an intro, third place, second place, then the reveal of the G.O.A.T. (Goatest Of All Time, with confetti), a special award for the team that believed the goat's fake code most often, and the final standings. It uses the standings at the moment you press the button, so press it after play has ended.

## Christmas whispers

1. Teams join the whispers page and pick their team.
2. On the host page, check the rounds (default: 5, and never more than there are teams) and the minutes per round, then press **Start round 1**. The team order is fixed now: teams that join later watch from the side.
3. Round 1: each team writes one sentence about a Christmas scene (at most 200 characters), and sees the picture it becomes. From round 2, each team gets the latest picture of another team's chain, without the sentence behind it, and describes it. No team sees the same chain twice.
4. The host page shows each team's status. Press **Next round** when you are ready (the countdown is only a guide). A team that has not sent anything is skipped, and the chain carries on from the picture before ("Team X was too busy eating pepparkakor").
5. The reveal: **Present chains** steps through each chain, from the first sentence to the last picture, then shows the two side by side.
6. In the chain list you can hide a step from the reveal (if someone wrote something unsuitable), and tick one chain as **Most lost in translation**: it gets its own slide in the results ceremony, after the G.O.A.T.

Every sentence goes to the image model with a short prompt (in `src/images.js`) that asks for **no text** in the picture, so teams cannot write "a sign that says…" and give the game away. It sets no style: the sentence decides the look, so "an oil painting of…" or "a blurry photo of…" works. Without `GEMINI_API_KEY`, the "pictures" are cream cards showing the sentence, so you can test the whole flow for free.

## Julklappsrim

1. About a week before, share the rhyme page. Everyone signs up with their name and two sentences about themselves, and gets a personal link to bookmark. They can change their description until the draw.
2. When everyone has signed up, press **Draw secret santas** on the host page (nobody gets themselves). You can draw again, or undo the draw to let a latecomer in. Then press **Lock the draw**. The host page lists everyone with a **Copy link** button for people who lost their link.
3. On the day (or that morning), press **Open writing**. Each person's page shows who they got, that person's two sentences, an optional field for the (imaginary) gift, and a prompt to copy into their own AI assistant. The gift goes into the prompt; left empty, the AI picks one. They paste their rhyme and save it. The house rule: fix it by asking the AI, not by editing it yourself.
4. Press **Close writing**, then **Present rhymes**: one rhyme at a time in a random order, on a gift tag. The room guesses, then press **Reveal** (or R) to show who it was for and who wrote it.

Privacy: a person's description is only shown to their secret santa and the host, never in the reveal. Delete the rhyme data after the event (Reset, "Julklappsrim").

## On the host page

- **Open and close activities.** A closed activity shows "Not yet. The goat is still sharpening his horns." and nothing else, and opens by itself when you open it. Close the team games until the day, so early visitors see nothing.
- **Teams, set up once.** Save the team names (or press "Suggest names"). From then on the join screens show a list, and only those teams can join, so a typo cannot make a stray team. Upload a CSV of people (a name and a role on each line; a header row and semicolons are fine) and press **Assign to teams**: every team gets about the same number of people, and of each role. Move people by hand if you like, then copy the teams for your breakout rooms, or download them as CSV. The team list and people stay through every reset.
- **The event code is optional.** Leave `ACCESS_CODE` unset and nobody is asked for a code. Set it when the addresses might reach people outside your group, then add `?code=<ACCESS_CODE>` to the links you share and the code is filled in for people.
- **Reset** works per activity. "Break the Goat" deletes the teams with their progress and hints, the captures, the stats and the timer. Teams are shared with Christmas whispers: a whispers game keeps its chains, but its drivers have to pick their team again, so do not reset the goat between the two games. "Everything" resets all three. Every browser that played a reset activity forgets its saved team and conversations. Which activities are open, and the goat's game mode, always stay as they are.

## How it is built

- `public/index.html`, `public/whispers.html` and `public/rhyme.html`: the pages for players (plain HTML, CSS and JavaScript, no build step).
- `public/host.html`: the host page at `/host`, with the activity switches, every activity's controls, the leaderboard, captures, presentations and the results ceremony.
- `public/characters.js`: the Yule Goat, the Yule Cat and the Tomte as SVG, with moods.
- `src/worker.js`: the backend, a Cloudflare Worker that also runs under Node. It calls the Anthropic API.
- `src/levels.js`: the goat's instructions, the secret codes and the lesson texts.
- `src/whispers.js` and `src/images.js`: Christmas whispers, and the pictures (the Gemini API).
- `src/rhyme.js`: Julklappsrim.
- `src/store.js`: where everything is saved (Cloudflare KV, or `data/state.json` and `data/images/` locally).
- `dev-server.mjs`: runs it all under Node.

The codes, prompts and API keys **never reach the browser**, so players with developer tools open cannot read them. The browser only ever receives the goat's replies, and every reply is signed by the server, so a team cannot fake earlier goat messages in the conversation history (the game tells them "Nice try!" if they do).

## Run it locally

Needs Node 18 or newer. No `npm install` needed.

```bash
cp .env.example .env    # then put your API keys (and other settings) in .env
node dev-server.mjs
```

Then open http://localhost:8787 (the goat), http://localhost:8787/whispers, http://localhost:8787/rhyme, and http://localhost:8787/host for the host page (set `HOST_CODE` in `.env` first). When it starts, the server prints which model plays the goat on each level.

Everything is saved in `data/state.json` (and pictures in `data/images/`), so it survives a restart. Delete that file, or use Reset on the host page, to start from scratch.

Without an Anthropic API key, it runs in test mode: a pretend goat answers, and he gives up the code if you ask "please" (on level 1, he says no the first time, like the real goat). That is enough to check the look and the flow.

`.env` is in `.gitignore`, so your keys are never committed. A value set in the shell (for example `PORT=9000 node dev-server.mjs`) wins over the value in `.env`.

Run the tests with `npm test`.

### One address per activity

The Node server picks the page for `/` from the first part of the address, so you can give each activity its own address behind a reverse proxy: `goat.example.com`, `whispers.example.com` and `rhyme.example.com`, all pointing at the same port, with the original `Host` header passed on (`ProxyPreserveHost On` in Apache). `/host` works on all of them.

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

### Other settings

`RATE_LIMIT_PER_MINUTE` (default 10), `GUESS_LIMIT_PER_MINUTE` (default 10) and `HINT_MINUTES` (default 5) are described in the host guide.

When it starts with a real API key, the server warns if a level still uses a default code from this repository, or if `DECOY` matches a real code.

## Deploy to Cloudflare

```bash
npx wrangler login
npx wrangler kv namespace create STATE     # paste the id it prints into wrangler.toml
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put GEMINI_API_KEY     # for Christmas whispers pictures
npx wrangler secret put ACCESS_CODE        # recommended, see below
npx wrangler secret put HOST_CODE          # for the host page
npx wrangler secret put CODES              # five real words, comma-separated
npx wrangler secret put DECOY              # the fake code on level 5
npx wrangler secret put SIGNING_SECRET     # optional, any long random string
npx wrangler deploy
```

The deployed version does not read `.env`. Set the same values as Cloudflare secrets (above), and set the models in `[vars]` in `wrangler.toml`.

This gives a URL like `https://break-the-goat.<account>.workers.dev`.

- **CODES and DECOY:** set your own. The defaults in `src/levels.js` are public, and so is how to beat every level. Use real words: the goat finds them easier to hide in poems and riddles.
- **ACCESS_CODE:** set this. Without it, anyone who finds the URL can spend your API credit.
- **HOST_CODE:** the code for `/host`. Without it the host page is switched off. Keep it to yourself, so teams cannot read each other's captures (and tricks) before the reveal.
- **Christmas whispers and Julklappsrim on Cloudflare:** the address-based routing is in `dev-server.mjs`, so on Cloudflare the pages are at `/whispers.html` and `/rhyme.html`. Pictures are saved in KV. Cloudflare's free plan allows 1,000 KV writes a day: a whole afternoon is roughly 500, and test runs add more, so use the Workers Paid plan for the month of the event, or keep test runs small.
- **KV and timing:** Cloudflare KV can take a few seconds (in rare cases up to a minute) before a change shows up everywhere. For a leaderboard during a party game that is fine, but a team may appear on the host page a moment after it joins.

## Cost

Each message to the goat costs roughly a third of a US cent with Haiku. On levels 4 and 5 every message also goes to the Tomte, which adds a little. If 10 teams send 150 messages each, that is about 5 to 8 US dollars for the whole event. A bigger model costs several times more per message, so using it on one level only keeps the total low.

Christmas whispers costs about 0.034 US dollars per picture with `gemini-3.1-flash-lite-image` (Gemini's pricing page, December 2026). 4 teams and 4 rounds is 16 pictures, about 0.55 US dollars.

## What's next

- A final round, where each team writes one sentence of defence for its own goat and attacks the other teams' goats.

Ideas, bug reports and pull requests are welcome. If you run it with your own team, we would love to hear how it went: open an issue and tell us what the goat said.

## Licence

MIT, see [LICENSE](LICENSE). The Yule Goat, the Yule Cat and the Tomte are original drawings based on Nordic folklore, and are covered by the same licence.

The exception is the photo on the goat's start page (`public/images/yule-goat-before-after.avif`). We used a press photo of the burned Gävle goat that is not ours to share, so it is not in this repository. Without it, the page shows a drawing of our own goat on fire instead. To use a photo of your own, save it at that path.
