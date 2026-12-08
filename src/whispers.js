// Christmas whispers: teams pass chains of pictures and sentences round.
//
// Round 1: every team writes a sentence about a Christmas scene, and it becomes a picture.
// Each next round, every chain moves on one team. The team sees only the latest picture of
// the chain it received, describes it in one sentence, and that becomes the next picture.
//
// With T teams and R rounds (R <= T), team i in round r works on chain (i - r) mod T, and
// chain c is started by team c, so no team ever sees the same chain twice. The team order
// is fixed when the host starts round 1; teams that join later watch from the side.
//
// Storage (only the host writes the shared game; each team writes only its own step):
//   whispers:game                  { status, order, names, rounds, round, roundEndsAt, hidden, award }
//   whispers:step:<round>:<slug>   { round, slug, chain, text, status, imageId }
//   image:whispers:<id>            the picture (binary, with its content type)

import { getStore } from './store.js';
import { drawPicture } from './images.js';

const MAX_SENTENCE = 150;
const DEFAULT_ROUNDS = 5;
const DEFAULT_ROUND_MINUTES = 4;
// A "drawing" claim older than this is treated as abandoned (the server stopped mid-drawing),
// so the team can send its sentence again instead of being stuck for the rest of the round.
const DRAWING_TIMEOUT = 2 * 60000;
const isDrawing = (step) => step && step.status === 'drawing' && Date.now() - (step.at || 0) < DRAWING_TIMEOUT;
const SETUP = { status: 'setup', order: [], names: {}, rounds: 0, round: 0, roundEndsAt: null, hidden: {}, award: null };

async function loadGame(store) {
  return { ...SETUP, ...((await store.get('whispers:game')) || {}) };
}

const stepKey = (round, slug) => `whispers:step:${round}:${slug}`;
const chainOf = (game, slug, round) => {
  const T = game.order.length;
  return (((game.order.indexOf(slug) - round) % T) + T) % T;
};
const teamAt = (game, chain, round) => game.order[(chain + round) % game.order.length];
export const imageUrl = (id) => (id ? `/api/image/whispers/${id}` : null);

// The picture a team must describe in `round`: the latest picture of the chain from an
// earlier round. A team that did not submit is skipped, so the chain carries on from the
// picture before.
async function latestPicture(store, game, chain, round) {
  for (let r = round - 1; r >= 0; r--) {
    const step = await store.get(stepKey(r, teamAt(game, chain, r)));
    if (step && step.status === 'done' && step.imageId) return { imageId: step.imageId, round: r };
  }
  return null;
}

// --- Players ---

export async function whispersState(team, env, json) {
  const store = getStore(env);
  const game = await loadGame(store);
  const now = Date.now();
  if (game.status === 'setup') return json({ status: 'setup', now });
  const inGame = game.order.includes(team.slug);
  const base = { status: game.status, inGame, round: game.round, rounds: game.rounds, roundEndsAt: game.roundEndsAt, now };
  if (!inGame || game.status === 'done') return json(base);

  const chain = chainOf(game, team.slug, game.round);
  const picture = game.round > 0 ? await latestPicture(store, game, chain, game.round) : null;
  let mine = await store.get(stepKey(game.round, team.slug));
  if (mine && mine.status === 'drawing' && !isDrawing(mine)) mine = null; // abandoned: free to try again
  return json({
    ...base,
    picture: picture ? imageUrl(picture.imageId) : null,
    mine: mine ? { text: mine.text, status: mine.status, picture: imageUrl(mine.imageId) } : null,
  });
}

export async function whispersSubmit(team, body, env, json) {
  const store = getStore(env);
  const game = await loadGame(store);
  if (game.status !== 'playing') return json({ error: 'There is no round running right now.', code: 'no_round' }, 409);
  if (!game.order.includes(team.slug)) {
    return json({ error: 'Your team joined after the game started, so it is watching this one from the side.', code: 'not_in_game' }, 403);
  }
  const text = String(body.text || '').replace(/\s+/g, ' ').trim();
  if (!text) return json({ error: 'Write a sentence first.' }, 400);
  if (text.length > MAX_SENTENCE) return json({ error: `Keep it to ${MAX_SENTENCE} characters.` }, 400);

  const round = game.round;
  // The page says which round its sentence is for. If the host has moved on since,
  // the sentence describes a picture from another chain, so it must not be filed here.
  if (body.round !== undefined && Number(body.round) !== round) {
    return json({ error: 'Too late: the host has started the next round. Here is your new picture.', code: 'too_late' }, 409);
  }
  const key = stepKey(round, team.slug);
  const chain = chainOf(game, team.slug, round);

  // Claim the step, so two drivers on one team cannot draw twice at once.
  let claimed = false;
  const claimedAt = Date.now();
  await store.update(key, (step) => {
    if (step && (isDrawing(step) || step.status === 'done')) return step;
    claimed = true;
    return { round, slug: team.slug, chain, text, status: 'drawing', at: claimedAt };
  });
  // Save or free the step only while this request's claim still holds, so a late answer
  // cannot overwrite a newer try by the same team.
  const isMine = (step) => step && step.status === 'drawing' && step.at === claimedAt;
  const saveIfMine = (value) => store.update(key, (step) => (isMine(step) ? value : undefined));
  const freeIfMine = async () => { if (isMine(await store.get(key))) await store.delete(key); };
  if (!claimed) return json({ error: 'Your team has already sent a sentence this round.', code: 'already_sent' }, 409);

  try {
    return await drawAndSave();
  } catch (err) {
    // Something broke while drawing or saving: free the step, so the team can try again.
    console.error(err);
    await freeIfMine();
    return json({ error: 'The picture machine is having a moment. Try again.', code: 'draw_failed' }, 502);
  }

  async function drawAndSave() {
    const result = await drawPicture(env, text);

    // The host may have moved on while the picture was being drawn. Then it is too late:
    // the next team has already seen the picture before, so this one would not fit the chain.
    const now = await loadGame(store);
    if (now.status !== 'playing' || now.round !== round) {
      await freeIfMine();
      return json({ error: 'Too late: the host moved on to the next round while the picture was being drawn.', code: 'too_late' }, 409);
    }

    if (!result.ok) {
      if (result.refused) {
        await saveIfMine({ round, slug: team.slug, chain, text, status: 'refused', at: Date.now() });
        return json({ error: 'The picture machine refused to draw that one. Try saying it a different way.', code: 'refused' }, 422);
      }
      await freeIfMine();
      return json({ error: 'The picture machine is having a moment. Try again.', code: 'draw_failed' }, 502);
    }

    const imageId = randomId();
    await store.putBinary(`image:whispers:${imageId}`, result.bytes, result.contentType);
    const saved = await saveIfMine({ round, slug: team.slug, chain, text, status: 'done', imageId, at: Date.now() });
    if (!saved) {
      // Too slow: the claim ran out and someone on the team has tried again since.
      await store.delete(`image:whispers:${imageId}`);
      return json({ error: 'That took too long, and your team has sent another sentence since.', code: 'too_late' }, 409);
    }
    return json({ ok: true, mine: { text, status: 'done', picture: imageUrl(imageId) } });
  }
}

function randomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// --- Host ---

// Everything the host page needs: the game, this round's status per team, and every chain.
export async function whispersHostState(env) {
  const store = getStore(env);
  const game = await loadGame(store);
  const teams = (await store.list('team:')).sort(byJoin);
  const result = { game, teamsReady: teams.map((t) => t.name), current: [], chains: [] };
  if (game.status === 'setup') return result;

  const steps = {};
  for (const step of await store.list('whispers:step:')) steps[`${step.round}:${step.slug}`] = step;

  if (game.status === 'playing') {
    result.current = game.order.map((slug) => {
      const step = steps[`${game.round}:${slug}`];
      return { slug, name: game.names[slug], status: step ? step.status : 'waiting' };
    });
  }

  const lastRound = game.status === 'done' ? game.rounds - 1 : game.round;
  for (let c = 0; c < game.order.length; c++) {
    const chain = { chain: c, steps: [] };
    for (let r = 0; r <= lastRound; r++) {
      const slug = teamAt(game, c, r);
      const step = steps[`${r}:${slug}`];
      const finished = r < game.round || game.status === 'done';
      chain.steps.push({
        round: r,
        slug,
        team: game.names[slug],
        text: step ? step.text : null,
        picture: step && step.status === 'done' ? imageUrl(step.imageId) : null,
        status: step ? step.status : finished ? 'skipped' : 'waiting',
        hidden: Boolean(game.hidden[`${c}:${r}`]),
      });
    }
    result.chains.push(chain);
  }
  return result;
}

const byJoin = (a, b) => (a.startedAt || 0) - (b.startedAt || 0) || String(a.slug).localeCompare(String(b.slug));

export async function whispersHost(body, env, json) {
  const store = getStore(env);
  const game = await loadGame(store);
  const minutes = clampNumber(body.minutes, 0.1, 60, DEFAULT_ROUND_MINUTES);
  let next;

  if (body.action === 'start') {
    if (game.status !== 'setup') return json({ error: 'Whispers has already started. Reset whispers to play again.' }, 400);
    const teams = (await store.list('team:')).sort(byJoin);
    if (teams.length < 2) return json({ error: 'Whispers needs at least 2 teams.' }, 400);
    const rounds = Math.min(teams.length, clampNumber(body.rounds, 1, 20, Number(env.WHISPER_ROUNDS) || DEFAULT_ROUNDS));
    next = {
      ...SETUP,
      status: 'playing',
      order: teams.map((t) => t.slug),
      names: Object.fromEntries(teams.map((t) => [t.slug, t.name])),
      rounds: Math.floor(rounds),
      round: 0,
      roundEndsAt: Date.now() + minutes * 60000,
    };
  } else if (body.action === 'next') {
    if (game.status !== 'playing') return json({ error: 'There is no round running.' }, 400);
    next = game.round + 1 < game.rounds
      ? { ...game, round: game.round + 1, roundEndsAt: Date.now() + minutes * 60000 }
      : { ...game, status: 'done', roundEndsAt: null };
  } else if (body.action === 'add-time') {
    if (game.status !== 'playing') return json({ error: 'There is no round running.' }, 400);
    next = { ...game, roundEndsAt: Math.max(game.roundEndsAt || 0, Date.now()) + minutes * 60000 };
  } else if (body.action === 'hide') {
    const k = `${Number(body.chain)}:${Number(body.round)}`;
    next = { ...game, hidden: { ...game.hidden, [k]: Boolean(body.hidden) } };
  } else if (body.action === 'award') {
    const c = body.chain === null || body.chain === undefined ? null : Number(body.chain);
    if (c !== null && !(c >= 0 && c < game.order.length)) return json({ error: 'Unknown chain.' }, 400);
    next = { ...game, award: c };
  } else {
    return json({ error: 'Unknown whispers action.' }, 400);
  }

  await store.put('whispers:game', next);
  return json(await whispersHostState(env));
}

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (value === undefined || value === null || value === '' || !Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

// GET /api/image/<activity>/<id>: pictures are unguessable ids, so no code is needed
// (an <img> cannot send headers anyway).
export async function serveImage(activity, id, env) {
  if (!/^[a-z]+$/.test(activity) || !/^[0-9a-f]{32}$/.test(id)) return new Response('Not found', { status: 404 });
  const image = await getStore(env).getBinary(`image:${activity}:${id}`);
  if (!image) return new Response('Not found', { status: 404 });
  return new Response(image.bytes, {
    headers: {
      'content-type': image.contentType,
      'cache-control': 'private, max-age=86400',
      'x-content-type-options': 'nosniff',
      // Test pictures are SVG: never let one run scripts if opened on its own.
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
