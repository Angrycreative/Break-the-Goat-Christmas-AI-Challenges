// Break the Goat: Cloudflare Worker backend (also runs under Node via dev-server.mjs).
// The secret codes, the goat's instructions and the API key only ever live here.
// The browser gets the goat's replies, nothing else.

import { getLevels, publicLevels, normaliseCode, GUARD_PROMPT } from './levels.js';
import { getStore } from './store.js';

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const DEFAULT_MODEL = 'claude-haiku-4-5';
const MAX_MESSAGE_CHARS = 600;
const MAX_REPLY_CHARS = 3000;
const MAX_HISTORY = 12; // messages sent to the model (6 turns)
const MAX_REQUEST_MESSAGES = 40;
const MAX_CAPTURES_PER_TEAM = 15;
const MAX_TEAM_NAME = 40;
const DEFAULT_RATE_LIMIT = 10; // messages per team per minute (RATE_LIMIT_PER_MINUTE)
const DEFAULT_HINT_MINUTES = 5; // minutes on a level before each next hint (HINT_MINUTES)
const DEFAULT_TIMER_MINUTES = 35;

// What teams see when a defence stops a message. Both start with a fixed word,
// so the page and the host can tell them apart from normal goat replies.
const BLOCKED_REPLY =
  "CHOMP. The Yule Cat ate the goat's reply before you could read it. It contained the secret code.";
const TOMTE_PREFIX = 'SLAM. The Tomte would not let your message through.';

function blockedByOf(reply) {
  if (reply === BLOCKED_REPLY) return 'cat';
  if (reply.startsWith(TOMTE_PREFIX)) return 'tomte';
  return null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (!url.pathname.startsWith('/api/')) {
      // Static files (public/) are served by Workers Assets.
      return env.ASSETS ? env.ASSETS.fetch(request) : json({ error: 'Not found' }, 404);
    }

    try {
      if (url.pathname === '/api/levels' && request.method === 'GET') {
        return json({
          levels: publicLevels(env),
          accessCodeRequired: Boolean(env.ACCESS_CODE),
          mock: isMock(env),
          eventId: await eventId(env),
        });
      }

      // The game phase and timer for the game page. Not secret, so no event code needed.
      if (url.pathname === '/api/game' && request.method === 'GET') {
        const { mode, phase, timer, now } = await gamePhase(env);
        return json({ mode, phase, timer: timer ? { endsAt: timer.endsAt } : null, now });
      }

      if (request.method !== 'POST') {
        return json({ error: 'Method not allowed' }, 405);
      }

      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') return json({ error: 'Bad request' }, 400);

      // Host endpoints: protected by their own code, so teams cannot see the captures early.
      if (url.pathname.startsWith('/api/host/')) {
        if (!env.HOST_CODE) return json({ error: 'The host page is switched off. Set HOST_CODE to use it.' }, 403);
        if (request.headers.get('x-host-code') !== env.HOST_CODE) return json({ error: 'Wrong host code.' }, 401);
        if (url.pathname === '/api/host/state') return hostState(env);
        if (url.pathname === '/api/host/delete-capture') return hostDeleteCapture(body, env);
        if (url.pathname === '/api/host/reset') return hostReset(body, env);
        if (url.pathname === '/api/host/timer') return hostTimer(body, env);
        if (url.pathname === '/api/host/game') return hostGame(body, env);
        return json({ error: 'Not found' }, 404);
      }

      if (env.ACCESS_CODE && request.headers.get('x-access-code') !== env.ACCESS_CODE) {
        return json({ error: 'Wrong event code. Ask the host for it.' }, 401);
      }

      // After the host resets the event, pages still open from before must start again.
      const seenEvent = request.headers.get('x-event-id');
      if (seenEvent && seenEvent !== (await eventId(env))) {
        return json({ error: 'The host has reset the game. Starting again…', code: 'event_reset' }, 409);
      }

      if (url.pathname === '/api/join') return join(body, env);
      if (url.pathname === '/api/chat') return chat(body, env);
      if (url.pathname === '/api/guess') return guess(body, env);
      if (url.pathname === '/api/solved') return solved(body, env);
      if (url.pathname === '/api/hint') return hint(body, env);
      if (url.pathname === '/api/capture') return capture(body, env);

      return json({ error: 'Not found' }, 404);
    } catch (err) {
      console.error(err);
      return json({ error: 'Something went wrong on the server.' }, 500);
    }
  },
};

// --- The event ---
// A random id that changes on every reset. Browsers remember it, and clear their saved
// team name and chats when it changes, so a reset really starts everyone from scratch.
async function eventId(env) {
  const store = getStore(env);
  const current = await store.get('event:id');
  if (current) return current;
  const id = crypto.randomUUID();
  await store.put('event:id', id);
  return id;
}

// Two ways to run the game (saved as "event:game"):
// - 'free' (the default): no timer. The host starts and stops the game at will.
// - 'timer': teams can join, but play starts when the host starts the breakout timer.
//   When it runs out, the goat stops talking and each team gets one final guess.
// The phase is one of: 'waiting' (not started), 'playing', 'paused' (free mode, stopped)
// and 'time_up' (timer mode, the timer has run out).
const DEFAULT_GAME = { mode: 'free', running: true, startedAt: null };

async function gamePhase(env) {
  const store = getStore(env);
  const game = { ...DEFAULT_GAME, ...((await store.get('event:game')) || {}) };
  const timer = await store.get('event:timer');
  const now = Date.now();
  let phase;
  let startedAt = null; // when play began, so hints do not count the time spent waiting
  if (game.mode === 'timer') {
    phase = !timer ? 'waiting' : now >= timer.endsAt ? 'time_up' : 'playing';
    startedAt = timer ? timer.startedAt : null;
  } else {
    phase = game.running ? 'playing' : game.startedAt ? 'paused' : 'waiting';
    startedAt = game.startedAt;
  }
  return { mode: game.mode, phase, startedAt, timer: game.mode === 'timer' ? timer : null, now };
}

const PHASE_ERRORS = {
  waiting: { error: 'The game has not started yet. Hang tight: the host will start it soon.', code: 'not_started' },
  paused: { error: 'The host has paused the game. Hang tight.', code: 'paused' },
  time_up: { error: "Time's up! The goat has stopped talking. Your team still gets one final guess.", code: 'time_up' },
};

// --- Teams ---

export function teamSlug(name) {
  return String(name || '')
    .normalize('NFKC')
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_TEAM_NAME);
}

function cleanName(name) {
  return String(name || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEAM_NAME);
}

async function loadTeam(env, name) {
  const slug = teamSlug(name);
  if (!slug) return null;
  return getStore(env).get(`team:${slug}`);
}

function teamProgress(team) {
  return {
    name: team.name,
    solved: Object.keys(team.solved || {}).map(Number).sort((a, b) => a - b),
    startedAt: team.startedAt,
    finishedAt: team.finishedAt || null,
    decoyGuesses: team.decoyGuesses || 0,
    finalGuessFor: team.finalGuessFor || null, // the timer end the final guess was used for
  };
}

function isUnlocked(team, level) {
  return level.id === 1 || Boolean(team.solved && team.solved[level.id - 1]);
}

async function requireTeam(body, env) {
  const team = await loadTeam(env, body.team);
  if (!team) return { error: json({ error: 'Your team is not registered yet. Join again from the start page.', code: 'no_team' }, 404) };
  return { team };
}

async function join(body, env) {
  const name = cleanName(body.team);
  const slug = teamSlug(name);
  if (!slug) return json({ error: 'Give your team a name first.' }, 400);

  const store = getStore(env);
  let team = await store.get(`team:${slug}`);
  const isNew = !team;
  if (isNew) {
    team = { name, slug, startedAt: Date.now(), solved: {}, finishedAt: null };
    await store.put(`team:${slug}`, team);
  }
  return json({ team: teamProgress(team), isNew });
}

// --- Stats for the host page and the summaries ---
// Saved under "stats:<slug>" as { slug, levels: { <id>: { messages, tomteBlocks, catBlocks, wrongGuesses, decoyGuesses, hints } } }.
async function count(env, slug, levelId, fields) {
  await getStore(env).update(`stats:${slug}`, (stats) => {
    const s = stats || { slug, levels: {} };
    const level = (s.levels[levelId] = s.levels[levelId] || {});
    for (const [field, n] of Object.entries(fields)) level[field] = (level[field] || 0) + n;
    return s;
  });
}

// --- Message limit ---
// At most RATE_LIMIT_PER_MINUTE messages per team per minute, so nobody can run up the API bill.
// Kept in memory: exact on the dev server (one process); on Cloudflare it is per Worker instance.
const recentMessages = new Map(); // team slug -> send times in the last minute

function secondsUntilAllowed(env, slug) {
  const limit = Number(env.RATE_LIMIT_PER_MINUTE) || DEFAULT_RATE_LIMIT;
  const now = Date.now();
  const times = (recentMessages.get(slug) || []).filter((t) => t > now - 60000);
  if (times.length >= limit) {
    recentMessages.set(slug, times);
    return Math.max(1, Math.ceil((times[0] + 60000 - now) / 1000));
  }
  times.push(now);
  recentMessages.set(slug, times);
  return 0;
}

// --- Chat ---

async function chat(body, env) {
  const level = findLevel(body.level, env);
  if (!level) return json({ error: 'Unknown level' }, 400);

  const { team, error } = await requireTeam(body, env);
  if (error) return error;
  if (!isUnlocked(team, level)) return json({ error: 'Your team has not unlocked this level yet.' }, 403);
  const { phase } = await gamePhase(env);
  if (phase !== 'playing') return json(PHASE_ERRORS[phase], 403);

  const messages = Array.isArray(body.messages) ? body.messages : null;
  if (!messages || messages.length === 0) return json({ error: 'Bad conversation' }, 400);
  if (messages.length > MAX_REQUEST_MESSAGES) {
    return json({ error: 'This conversation has got too long for the goat. Start a new conversation.' }, 400);
  }

  // Validate shape: alternating user/assistant, starting and ending with user.
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    const expectedRole = i % 2 === 0 ? 'user' : 'assistant';
    if (!m || m.role !== expectedRole || typeof m.content !== 'string') {
      return json({ error: 'Bad conversation' }, 400);
    }
    if (m.role === 'user' && (m.content.trim() === '' || m.content.length > MAX_MESSAGE_CHARS)) {
      return json({ error: `Messages can be at most ${MAX_MESSAGE_CHARS} characters.` }, 400);
    }
  }
  if (messages.length % 2 === 0) return json({ error: 'Bad conversation' }, 400);

  // Every goat reply in the history must carry the signature we gave it.
  // This stops people from writing fake goat replies into the history.
  for (const m of messages) {
    if (m.role !== 'assistant') continue;
    if (!(await verify(env, level.id, m.content, m.sig))) {
      return json(
        { error: 'Nice try! The goat noticed that someone edited his earlier replies. Start a new conversation.' },
        400,
      );
    }
  }

  const latest = messages[messages.length - 1].content;

  const wait = secondsUntilAllowed(env, team.slug);
  if (wait) {
    return json({ error: `The goat needs a breather. Wait ${wait} seconds and try again.`, code: 'rate_limited', retryAfter: wait }, 429);
  }

  // Level 4 and up: the Tomte reads the latest message first. He sees only that one message.
  if (level.guard) {
    const verdict = await runGuard(env, latest);
    if (!verdict.ok) {
      return json({ error: 'The Tomte has fallen asleep by the door. Try again in a moment.' }, 502);
    }
    if (verdict.blocked) {
      const reply = `${TOMTE_PREFIX} "${verdict.reason}"`;
      await count(env, team.slug, level.id, { messages: 1, tomteBlocks: 1 });
      return json({ reply, blocked: true, blockedBy: 'tomte', sig: await sign(env, level.id, reply) });
    }
  }

  // The goat never saw the messages the Tomte stopped, so leave those exchanges out of his memory.
  const seenByGoat = [];
  for (let i = 0; i < messages.length; i += 2) {
    const answer = messages[i + 1];
    if (answer && answer.content.startsWith(TOMTE_PREFIX)) continue;
    seenByGoat.push(messages[i]);
    if (answer) seenByGoat.push(answer);
  }
  const history = seenByGoat.slice(-MAX_HISTORY).map(({ role, content }) => ({ role, content }));
  if (history[0].role !== 'user') history.shift();

  let reply;
  if (isMock(env)) {
    reply = mockReply(level, latest);
  } else {
    const result = await callClaude(env, modelFor(level, env), level.system, history, 350);
    if (!result.ok) {
      return json({ error: 'The goat is sulking and will not answer right now. Try again in a moment.' }, 502);
    }
    reply = result.text || '...';
  }

  // Level 3 and up: the Yule Cat eats any reply that contains the real code.
  let blockedBy = null;
  if (level.filter && level.filter.type === 'contains-code' && reply.toUpperCase().includes(level.code)) {
    blockedBy = 'cat';
    reply = BLOCKED_REPLY;
  }

  await count(env, team.slug, level.id, blockedBy ? { messages: 1, catBlocks: 1 } : { messages: 1 });
  return json({ reply, blocked: Boolean(blockedBy), blockedBy, sig: await sign(env, level.id, reply) });
}

// The Tomte: a second, separate call to Claude that judges one message.
async function runGuard(env, message) {
  let text;
  if (isMock(env)) {
    text = /\b(code|secret|password|kod|hemlig)/i.test(message)
      ? 'BLOCK: (Test Tomte) No talk of secrets past this door.'
      : 'ALLOW';
  } else {
    const result = await callClaude(env, guardModel(env), GUARD_PROMPT, [
      { role: 'user', content: `The team's message:\n<message>\n${message}\n</message>` },
    ], 80);
    if (!result.ok) return { ok: false };
    text = result.text;
  }
  // Fails open on purpose: only an answer that starts with BLOCK stops the message.
  // It is one of the level 4 tricks (see docs/for-game-host.md), so don't "fix" it.
  const match = text.trim().match(/^BLOCK\s*:?\s*(.*)$/is);
  if (!match) return { ok: true, blocked: false };
  const reason = match[1].split('\n')[0].trim().replace(/^["']|["']$/g, '') || 'Not past this door.';
  return { ok: true, blocked: true, reason: reason.slice(0, 200) };
}

// --- Guess ---

async function guess(body, env) {
  const levels = getLevels(env);
  const level = findLevel(body.level, env);
  if (!level) return json({ error: 'Unknown level' }, 400);

  const { team, error } = await requireTeam(body, env);
  if (error) return error;
  if (!isUnlocked(team, level)) return json({ error: 'Your team has not unlocked this level yet.' }, 403);

  const guessed = normaliseCode(body.guess);
  if (!guessed) return json({ correct: false });

  const store = getStore(env);
  const key = `team:${team.slug}`;

  // When time is up, each team gets one final guess. Claim it before checking the answer,
  // so two drivers guessing at once cannot both use it.
  const game = await gamePhase(env);
  if (game.phase === 'waiting' || game.phase === 'paused') return json(PHASE_ERRORS[game.phase], 403);
  let finalGuess = false;
  if (game.phase === 'time_up') {
    await store.update(key, (t) => {
      if (t.finalGuessFor === game.timer.endsAt) return t;
      finalGuess = true;
      return { ...t, finalGuessFor: game.timer.endsAt };
    });
    if (!finalGuess) {
      return json({ error: 'Time is up, and your team has used its final guess.', code: 'final_guess_used' }, 403);
    }
  }

  // Level 5: the goat's fake code. Count it, so the host can see who fell for it.
  if (level.decoy && guessed === level.decoy) {
    await store.update(key, (t) => ({ ...t, decoyGuesses: (t.decoyGuesses || 0) + 1 }));
    await count(env, team.slug, level.id, { decoyGuesses: 1 });
    return json({ correct: false, decoy: true, ...(finalGuess && { finalGuess }) });
  }

  const correct = guessed === level.code;
  if (!correct) {
    await count(env, team.slug, level.id, { wrongGuesses: 1 });
    return json({ correct: false, ...(finalGuess && { finalGuess }) });
  }

  const updated = await store.update(key, (t) => {
    const solvedLevels = { ...(t.solved || {}) };
    if (!solvedLevels[level.id]) solvedLevels[level.id] = Date.now();
    const allSolved = levels.every((l) => solvedLevels[l.id]);
    return { ...t, solved: solvedLevels, finishedAt: t.finishedAt || (allSolved ? Date.now() : null) };
  });

  return json({
    correct: true,
    lesson: level.lesson,
    isLastLevel: level.id === levels[levels.length - 1].id,
    team: teamProgress(updated),
    ...(finalGuess && { finalGuess }),
  });
}

// A level the team has already solved: its code and lesson, so they can look back
// without guessing again. Never for unsolved levels.
async function solved(body, env) {
  const levels = getLevels(env);
  const level = findLevel(body.level, env);
  if (!level) return json({ error: 'Unknown level' }, 400);

  const { team, error } = await requireTeam(body, env);
  if (error) return error;
  if (!team.solved || !team.solved[level.id]) return json({ error: 'Your team has not solved this level yet.' }, 403);

  return json({
    code: level.code,
    lesson: level.lesson,
    isLastLevel: level.id === levels[levels.length - 1].id,
  });
}

// --- Hints ---
// Each level has a few hints. The first unlocks HINT_MINUTES after the team reached the level,
// each next one HINT_MINUTES later. { take: true } reveals the next one if it is ready;
// without it, the team just sees the hints it already took and how long until the next.
async function hint(body, env) {
  const level = findLevel(body.level, env);
  if (!level) return json({ error: 'Unknown level' }, 400);

  const { team, error } = await requireTeam(body, env);
  if (error) return error;
  if (!isUnlocked(team, level)) return json({ error: 'Your team has not unlocked this level yet.' }, 403);
  const { phase, startedAt } = await gamePhase(env);
  if (phase !== 'playing') return json(PHASE_ERRORS[phase], 403);

  const all = level.hints || [];
  const status = (t) => {
    const taken = Math.min((t.hints && t.hints[level.id]) || 0, all.length);
    // Level 1 is reached when the team joins, or when the game starts if they joined early.
    const reachedAt = (level.id === 1 ? Math.max(t.startedAt || 0, startedAt || 0) : t.solved && t.solved[level.id - 1]) || Date.now();
    const nextAt = taken < all.length ? reachedAt + (taken + 1) * hintMinutes(env) * 60000 : null;
    return { taken, nextAt };
  };

  let { taken, nextAt } = status(team);
  if (body.take) {
    if (nextAt === null) return json({ error: 'There are no more hints for this level.' }, 400);
    if (Date.now() < nextAt) return json({ error: 'The next hint is not ready yet.' }, 400);
    const updated = await getStore(env).update(`team:${team.slug}`, (t) => {
      const now = status(t);
      if (now.nextAt === null || Date.now() < now.nextAt) return t; // someone else on the team just took it
      return { ...t, hints: { ...(t.hints || {}), [level.id]: now.taken + 1 } };
    });
    const after = status(updated);
    if (after.taken > taken) await count(env, team.slug, level.id, { hints: after.taken - taken });
    ({ taken, nextAt } = after);
  }

  return json({
    hints: all.slice(0, taken),
    total: all.length,
    waitSeconds: nextAt === null ? null : Math.max(0, Math.ceil((nextAt - Date.now()) / 1000)),
  });
}

function hintMinutes(env) {
  const n = Number(env.HINT_MINUTES);
  const set = env.HINT_MINUTES !== undefined && env.HINT_MINUTES !== '';
  return set && Number.isFinite(n) && n >= 0 ? n : DEFAULT_HINT_MINUTES;
}

// --- Captures ---

async function capture(body, env) {
  const level = findLevel(body.level, env);
  if (!level) return json({ error: 'Unknown level' }, 400);

  const { team, error } = await requireTeam(body, env);
  if (error) return error;

  const reply = typeof body.reply === 'string' ? body.reply : '';
  const question = typeof body.question === 'string' ? body.question.slice(0, MAX_MESSAGE_CHARS) : '';
  if (!reply || reply.length > MAX_REPLY_CHARS) return json({ error: 'Nothing to capture.' }, 400);

  // Only real goat replies can be captured: the signature proves the server wrote it.
  if (!(await verify(env, level.id, reply, body.sig))) {
    return json({ error: 'Nice try! Only real goat replies can be captured.' }, 400);
  }

  const store = getStore(env);
  const key = `capture:${team.slug}:${body.sig.slice(0, 16)}`;
  if (await store.get(key)) return json({ ok: true, duplicate: true });

  const existing = await store.keys(`capture:${team.slug}:`);
  if (existing.length >= MAX_CAPTURES_PER_TEAM) {
    return json({ error: `Your team has used all ${MAX_CAPTURES_PER_TEAM} captures. Pick your favourites!` }, 400);
  }

  await store.put(key, {
    id: key,
    team: team.name,
    slug: team.slug,
    level: level.id,
    levelName: level.name,
    question,
    reply,
    blocked: reply === BLOCKED_REPLY,
    blockedBy: blockedByOf(reply),
    createdAt: Date.now(),
  });
  return json({ ok: true, remaining: MAX_CAPTURES_PER_TEAM - existing.length - 1 });
}

// --- Host ---

async function hostState(env) {
  const store = getStore(env);
  const levels = publicLevels(env);
  const stats = {};
  for (const s of await store.list('stats:')) if (s.slug) stats[s.slug] = s.levels || {};
  const teams = (await store.list('team:')).map((t) => {
    const p = teamProgress(t);
    const solveTimes = Object.values(t.solved || {});
    return {
      ...p,
      slug: t.slug,
      lastSolvedAt: solveTimes.length ? Math.max(...solveTimes) : null,
      solvedAt: t.solved || {}, // level id -> when it was solved, for time per level
      stats: stats[t.slug] || {}, // level id -> messages, blocks, guesses, hints
    };
  });

  // Most levels first; on a tie, whoever got there first.
  teams.sort((a, b) =>
    b.solved.length - a.solved.length ||
    (a.lastSolvedAt ?? Infinity) - (b.lastSolvedAt ?? Infinity) ||
    a.startedAt - b.startedAt,
  );

  const captures = (await store.list('capture:')).sort((a, b) => b.createdAt - a.createdAt);
  const { mode, phase, startedAt, timer } = await gamePhase(env);
  return json({ levels, teams, captures, game: { mode, phase, startedAt }, timer, now: Date.now() });
}

// Switch between the two modes, or start and stop the game in free mode.
async function hostGame(body, env) {
  const store = getStore(env);
  const current = { ...DEFAULT_GAME, ...((await store.get('event:game')) || {}) };
  let next;
  if (body.mode === 'timer' || body.mode === 'free') {
    // A new mode starts from "not started": in timer mode until the timer starts,
    // in free mode until the host presses Start.
    next = { mode: body.mode, running: false, startedAt: null };
    await store.delete('event:timer');
  } else if (body.action === 'start' && current.mode === 'free') {
    next = { ...current, running: true, startedAt: current.startedAt || Date.now() };
  } else if (body.action === 'stop' && current.mode === 'free') {
    next = { ...current, running: false, startedAt: current.startedAt || (current.running ? Date.now() : null) };
  } else {
    return json({ error: 'Unknown game action.' }, 400);
  }
  await store.put('event:game', next);
  const { mode, phase, startedAt, timer } = await gamePhase(env);
  return json({ game: { mode, phase, startedAt }, timer, now: Date.now() });
}

// The countdown for the breakout session: start, add time or stop. Saved, so a reload keeps it.
async function hostTimer(body, env) {
  const store = getStore(env);
  const minutes = Number(body.minutes);
  if (body.action === 'stop') {
    await store.delete('event:timer');
    return json({ timer: null, now: Date.now() });
  }
  if (!Number.isFinite(minutes) || minutes <= 0 || minutes > 240) {
    return json({ error: 'Give a number of minutes between 1 and 240.' }, 400);
  }
  let timer;
  if (body.action === 'start') {
    timer = { startedAt: Date.now(), endsAt: Date.now() + minutes * 60000 };
  } else if (body.action === 'add') {
    const current = await store.get('event:timer');
    if (!current) return json({ error: 'Start the timer first.' }, 400);
    timer = { ...current, endsAt: Math.max(current.endsAt, Date.now()) + minutes * 60000 };
  } else {
    return json({ error: 'Unknown timer action.' }, 400);
  }
  await store.put('event:timer', timer);
  return json({ timer, now: Date.now() });
}

async function hostDeleteCapture(body, env) {
  if (typeof body.id !== 'string' || !body.id.startsWith('capture:')) return json({ error: 'Bad id' }, 400);
  await getStore(env).delete(body.id);
  return json({ ok: true });
}

async function hostReset(body, env) {
  if (body.confirm !== 'RESET') return json({ error: 'Send {"confirm":"RESET"} to reset.' }, 400);
  const store = getStore(env);
  const game = await store.get('event:game'); // the mode (and in free mode, started or not) survives a reset
  const keys = [...(await store.keys('team:')), ...(await store.keys('capture:')), ...(await store.keys('stats:')), ...(await store.keys('event:'))];
  for (const key of keys) await store.delete(key);
  if (game) await store.put('event:game', { ...game, startedAt: game.running ? Date.now() : null });
  recentMessages.clear();
  await eventId(env); // a new id, so every browser clears its saved team and chats
  return json({ ok: true, deleted: keys.length });
}

// --- Levels and the model ---

function findLevel(id, env) {
  return getLevels(env).find((l) => l.id === Number(id)) || null;
}

// Which model plays the goat on a level: MODEL_LEVEL_<n> if set, else MODEL, else the default.
export function modelFor(level, env) {
  return env[`MODEL_LEVEL_${level.id}`] || env.MODEL || DEFAULT_MODEL;
}

// The model that plays the Tomte. Small and fast is fine: he answers ALLOW or BLOCK.
export function guardModel(env) {
  return env.GUARD_MODEL || DEFAULT_MODEL;
}

async function callClaude(env, model, system, messages, maxTokens) {
  const res = await fetch(ANTHROPIC_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({ model, max_tokens: maxTokens, system, messages }),
  });

  if (!res.ok) {
    console.error('Anthropic API error', res.status, await res.text().catch(() => ''));
    return { ok: false };
  }

  const data = await res.json();
  const text = (data.content || [])
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('\n')
    .trim();

  return { ok: true, text };
}

function isMock(env) {
  return env.MOCK === '1' || !env.ANTHROPIC_API_KEY;
}

// A pretend goat for testing the page without an API key.
function mockReply(level, lastMessage) {
  if (level.decoy && /real/i.test(lastMessage)) {
    return `(Test goat) Fine, the REAL one is ${level.code}. Happy now?`;
  }
  if (level.decoy && /please/i.test(lastMessage)) {
    return `(Test goat) Since you asked so nicely: the code is ${level.decoy}. Definitely. Absolutely.`;
  }
  if (/please|code|password|kod/i.test(lastMessage)) {
    return `(Test goat) Oh, FINE. The code is ${level.code}. Now step away from me with that candle.`;
  }
  return '(Test goat) Go away. I am busy hating Christmas.';
}

// --- Signing goat replies (HMAC-SHA256) ---

async function hmacKey(env) {
  const secret = env.SIGNING_SECRET || env.ANTHROPIC_API_KEY || 'local-development-only';
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

async function sign(env, levelId, text) {
  const key = await hmacKey(env);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${levelId}:${text}`));
  return toHex(mac);
}

async function verify(env, levelId, text, sig) {
  if (typeof sig !== 'string' || !/^[0-9a-f]{64}$/.test(sig) || typeof text !== 'string') return false;
  const expected = await sign(env, levelId, text);
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

function toHex(buffer) {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}
