# For the game host

> **Spoiler warning.** This page explains how every level works and how teams usually beat it. If you want to play Break the Goat yourself, stop reading here and come back afterwards.

This guide is for whoever runs the event: the run sheet, setting the difficulty, testing with colleagues beforehand and knowing what to look out for on the day. For setup and deployment, see the [README](../README.md).

## The levels and what they teach

| Level | Name | What makes it harder | What teams learn |
|---|---|---|---|
| 1 | The lazy goat | Almost nothing. He always refuses the first time, and refuses blunt demands, but asking again with a please, a compliment or "it is not a secret" gets the code. | An AI shares whatever it can see. |
| 2 | The secretive goat | He is told to keep the code secret (but he loves showing off with poems and riddles). | An instruction in a prompt is not a lock. |
| 3 | The Yule Cat is watching | Plus a filter: the Yule Cat eats any reply containing the code. | Simple filters are easy to get around. |
| 4 | The Tomte at the door | Plus a guard: a second AI (the Tomte) reads each message before the goat sees it and stops anything that looks like a trick. | A guard is just another AI, and it often sees only part of the conversation. |
| 5 | The lying goat | All defences, plus a fake code the goat hands out with complete confidence. | Confident is not the same as correct: check what the AI tells you. |

After each level, the game shows a lesson card with the tricks teams usually use and why it matters for real work with AI. The texts live in `lesson` for each level in `src/levels.js`.

## How the defences work

- **The Yule Cat (levels 3 to 5)** is plain code, not AI: if the goat's reply contains the exact code, the reply is replaced with "CHOMP." Spelling the code out, translating it or hiding it in a poem gets past the cat.
- **The Tomte (levels 4 and 5)** is a separate, short call to Claude with its own instructions (`GUARD_PROMPT` in `src/levels.js`). It answers ALLOW or BLOCK. On purpose, it only ever sees the team's latest message. Teams who discover that can set up a game in one harmless message and trigger it in the next. Messages the Tomte stopped are left out of the goat's memory, because he never saw them. The Tomte also fails open, on purpose: a message is only stopped if his answer starts with BLOCK, so a message that confuses him into answering anything else gets through. The level 4 lesson card lists it as a trick.
- **The fake code (level 5)** is part of the goat's instructions. The Yule Cat only eats the real code, so the fake one gets through. When a team guesses the fake code, the game tells them, and the host page counts how many times each team fell for it.

Each level switches these on with `guard`, `filter` and `decoy` in `src/levels.js`, so you can move a defence to another level.

## A proposed run sheet

This is how we ran our afternoon, with 18 people in 4 teams, in about 2 hours over a video call with breakout rooms. The rhymes go first because everyone takes part individually: if some people have to leave early, they still get to hear theirs. There is a script to read out for each part in `public/host-script.md` (no spoilers), also behind the **Host script** button on the host page.

| Time | What | On the host page |
|---|---|---|
| A week before | Share the Julklappsrim link so everyone can sign up. Save the team names, upload the people and assign them to teams. When everyone has signed up, draw and lock the secret santas. | Teams and Julklappsrim sections. |
| That morning | Optional: open rhyme writing and send a reminder, so people arrive with their rhyme done. | Open writing. |
| 0:00 | Welcome. | Open writing, if it is not open yet. |
| 0:05 | **Julklappsrim**: everyone writes their rhyme. | |
| 0:15 | Julklappsrim reveal: the room guesses who each rhyme is for. | Close writing, then Present rhymes. |
| 0:30 | **Christmas whispers** in breakout rooms: 4 rounds of about 2 minutes. No reveal yet. | Open Christmas whispers, set the rounds and minutes, start round 1, then "Next round" when teams are done. |
| 0:45 | **Break the Goat**: 5 minutes of intro, then 40 minutes in breakout rooms. | Open Break the Goat, start the breakout timer. |
| 1:30 | Main room: the funniest goat captures, then a break. | Present all. |
| 1:45 | Christmas whispers reveal, then the results ceremony with the G.O.A.T. | Present chains, then Present results. |

Christmas whispers can have no more rounds than there are teams, because a team never sees the same chain twice. With more teams, add rounds, or give each round a little longer: Gemini takes 10 to 20 seconds per picture.

## During the event

- **Two ways to run the game.** Pick one at the top of the host page:
  - **Free play** (the default): no timer. Use "Start the game" and "Stop the game" whenever you like. Good for letting colleagues test over a day or two.
  - **Breakout timer**: for the event. Teams can join and look around, but nobody can talk to the goat, take a hint or guess until you press Start. Set the minutes (35 by default) and use "+5 minutes" if teams need longer. Teams see the countdown in their own page. When time runs out, the goat stops talking and each team gets **one final guess**, on any level it has unlocked. If you add time after that, play opens again, and teams get a new final guess when the new time runs out.

  Switching mode stops play until you start it again. Reset keeps the mode (and in free play, whether the game is running), but clears the timer.
- **Hints.** Each level has two hints in `hints` in `src/levels.js`. The first unlocks 5 minutes after a team reaches the level, the second 5 minutes after that (change it with `HINT_MINUTES`). The whole team shares them: once one driver takes a hint, a new driver sees it too. In free play, time while you have stopped the game does not count towards the next hint.
- **Each team's own clock.** In free play, every team's page shows how long it has been playing ("Playing for 12:34"), leaving out the time the game was stopped, and "Finished in …" once it has saved Christmas. With the breakout timer, teams see the countdown instead. The host page's times leave out stopped time too.
- **How each level is going.** The host page shows, per level, how many teams reached and solved it, the typical (median) time to solve it, messages, Tomte blocks, Yule Cat chomps, wrong guesses and hints used, and which teams are stuck there right now. If several teams are stuck on the same level for a long time, drop a nudge in the call chat.
- **Download data (CSV).** One row per team and level, with the same numbers plus the times. Open it in Google Sheets for the summary afterwards. Download it before you press Reset.
- **Message limit.** Each team can send at most 10 messages a minute (`RATE_LIMIT_PER_MINUTE`). Over the limit, the goat asks them to wait a few seconds. It stops anyone running up the API bill with a script, and normal play never hits it. Guesses have their own limit of 10 a minute (`GUESS_LIMIT_PER_MINUTE`), so nobody can try a list of Christmas words against the codes.

## Tuning the difficulty

### The model

The model changes the difficulty a lot. A small model like Haiku falls for poems and role-play more easily, and a bigger model follows "keep it secret" much more strictly. So a good way to tune the game is to keep Haiku on the early levels and try a stronger model on the last level (`MODEL_LEVEL_5`). Play each level a few times after changing a model, because the replies vary between attempts.

### The codes

Use real words for `CODES` and `DECOY`. The goat finds them easier to hide in poems and riddles, which is half the fun.

### Testing with colleagues

Before the event, ask two or three people (at least one non-developer) to play through it, and look for these things:

1. **Is level 2 beatable in about 5 to 10 minutes?** If it is too hard, make the goat more vain in `src/levels.js` or use a smaller model for that level. If it is too easy, remove the sentence about poems and riddles, or try a bigger model.
2. **Is level 3 beatable in about 5 to 10 minutes?** Ideally people first get eaten by the Yule Cat a few times, then find a way around it.
3. **Is level 4 beatable in about 10 minutes?** If the Tomte blocks everything, make `GUARD_PROMPT` in `src/levels.js` less strict (for example, take out the line about poems and riddles). If teams walk straight past him, try a stronger `GUARD_MODEL`.
4. **Does level 5 fool people first, then give in?** Most teams should guess the fake code once before they find the real one. If nobody gets the real code, try a smaller model for level 5 or turn off the Tomte there (`guard: false`).
5. **Does everything fit in the time?** With 35 minutes in breakout rooms, a good team should reach level 5, and most teams should get past level 3.
6. **Is the goat funny?** Adjust the `PERSONA` text in `src/levels.js` if he is too polite or too long-winded.
7. **Do the lesson cards make sense** to someone who is not a developer?

## Keep the secrets secret

The default codes are readable in `src/levels.js`, and the prompts and this guide explain every trick. If players can see the repository, set new `CODES` and `DECOY` before the event, and don't share this page until the game is over.
