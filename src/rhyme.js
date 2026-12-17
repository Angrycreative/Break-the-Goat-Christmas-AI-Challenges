// Julklappsrim: secret santa gift rhymes.
//
// Before the event, each person registers with their name and two sentences about
// themselves, and gets a personal link with a random token (128 bits). The host draws
// secret santas (a derangement: nobody gets themselves), can redraw, and then locks the
// draw. On the day the host opens writing: each person sees who they got, and that
// person's two sentences, and submits a rhyme. The host reveals the rhymes one by one.
//
// Privacy: a person's description is only ever shown to their secret santa and the host.
// /api/rhyme/me returns only the caller's own registration, assignment and rhyme.
//
// Storage:
//   rhyme:person:<token>  { token, pid, name, about, rhyme, createdAt, rhymeAt }
//   rhyme:game            { drawn, locked, writing ('not_yet' | 'open' | 'closed'), assignments: { giverPid: receiverPid } }

import { getStore } from './store.js';

const MAX_NAME = 60;
const MAX_ABOUT = 400;
const MAX_RHYME = 600;
const NEW_GAME = { drawn: false, locked: false, writing: 'not_yet', assignments: {} };

const hex = (bytes) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
const clean = (s, max) => String(s || '').replace(/[^\S\n]+/g, ' ').trim().slice(0, max);

async function loadGame(store) {
  return { ...NEW_GAME, ...((await store.get('rhyme:game')) || {}) };
}

async function loadPerson(store, token) {
  if (typeof token !== 'string' || !/^[0-9a-f]{32}$/.test(token)) return null;
  return store.get(`rhyme:person:${token}`);
}

// A random derangement of the ids: nobody gets themselves, everyone gets exactly one.
// Shuffle until there is no fixed point; with 2 or more people that takes about 3 tries.
export function derange(ids) {
  if (ids.length < 2) throw new Error('A draw needs at least 2 people.');
  for (;;) {
    const shuffled = ids.slice();
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    if (shuffled.every((id, i) => id !== ids[i])) return Object.fromEntries(ids.map((id, i) => [id, shuffled[i]]));
  }
}

// The prompt people can paste into their own Claude. Server-side, so its wording is in one place.
// With a gift, it holds GIFT_MARKER, which the page swaps for the gift the writer typed;
// without one, the AI picks an imaginary gift itself.
export const GIFT_MARKER = '{gift}';
function promptFor(about, gift) {
  const present = gift
    ? `The present is: ${gift}. `
    : 'The present is an imaginary, perfect gift for them: you choose it. ';
  return 'Write a julklappsrim: a short, funny Swedish-style Christmas gift rhyme in English, 4 to 6 lines with rhyming couplets. ' +
    'It goes on a present for my colleague. ' + present +
    'Hint at what the gift is without saying it directly, and tease them gently. ' +
    `Here is what they told us about themselves: "${about}". Do not use their name.`;
}

// --- People ---

export async function rhymeRegister(body, env, json) {
  const store = getStore(env);
  const game = await loadGame(store);
  if (game.drawn) return json({ error: 'Registration has closed: the secret santas have been drawn.', code: 'registration_closed' }, 403);
  const name = clean(body.name, MAX_NAME);
  const about = clean(body.about, MAX_ABOUT);
  if (!name) return json({ error: 'Write your name first.' }, 400);
  if (about.length < 10) return json({ error: 'Write a sentence or two about yourself, so your secret santa has something to rhyme about.' }, 400);
  const token = hex(16);
  await store.put(`rhyme:person:${token}`, { token, pid: hex(8), name, about, rhyme: '', createdAt: Date.now(), rhymeAt: null });
  return json({ token });
}

export async function rhymeMe(body, env, json) {
  const store = getStore(env);
  const me = await loadPerson(store, body.token);
  if (!me) return json({ error: 'We could not find your registration. Check your personal link, or register again.', code: 'unknown_person' }, 404);
  const game = await loadGame(store);
  let receiver = null;
  if (game.locked && game.writing !== 'not_yet') {
    const receiverPid = game.assignments[me.pid];
    const people = await store.list('rhyme:person:');
    const r = people.find((p) => p.pid === receiverPid);
    if (r) receiver = { name: r.name, about: r.about, prompt: promptFor(r.about), giftPrompt: promptFor(r.about, GIFT_MARKER) };
  }
  return json({
    me: { name: me.name, about: me.about, rhyme: me.rhyme },
    canEdit: !game.drawn,
    drawn: game.drawn,
    writing: game.locked ? game.writing : 'not_yet',
    receiver,
  });
}

export async function rhymeUpdate(body, env, json) {
  const store = getStore(env);
  const me = await loadPerson(store, body.token);
  if (!me) return json({ error: 'We could not find your registration.', code: 'unknown_person' }, 404);
  if ((await loadGame(store)).drawn) return json({ error: 'The secret santas have been drawn, so your description is fixed now.', code: 'registration_closed' }, 403);
  const name = clean(body.name, MAX_NAME);
  const about = clean(body.about, MAX_ABOUT);
  if (!name || about.length < 10) return json({ error: 'Write your name and a sentence or two about yourself.' }, 400);
  await store.update(`rhyme:person:${me.token}`, (p) => (p ? { ...p, name, about } : undefined));
  return json({ ok: true });
}

export async function rhymeSubmit(body, env, json) {
  const store = getStore(env);
  const me = await loadPerson(store, body.token);
  if (!me) return json({ error: 'We could not find your registration.', code: 'unknown_person' }, 404);
  const game = await loadGame(store);
  if (!game.locked || game.writing !== 'open') {
    return json({ error: game.writing === 'closed' ? 'The host has closed the rhymes. Yours is saved as it was.' : 'Writing has not opened yet.', code: 'writing_closed' }, 403);
  }
  // Keep line breaks, tidy the rest.
  const rhyme = String(body.rhyme || '').replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/[^\S\n]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!rhyme) return json({ error: 'Write or paste your rhyme first.' }, 400);
  if (rhyme.length > MAX_RHYME) return json({ error: `Keep it to ${MAX_RHYME} characters. Ask the AI for a shorter one!` }, 400);
  await store.update(`rhyme:person:${me.token}`, (p) => (p ? { ...p, rhyme, rhymeAt: Date.now() } : undefined));
  return json({ ok: true, rhyme });
}

// --- Host ---

export async function rhymeHostState(env) {
  const store = getStore(env);
  const game = await loadGame(store);
  const people = (await store.list('rhyme:person:')).sort((a, b) => a.createdAt - b.createdAt);
  const byPid = Object.fromEntries(people.map((p) => [p.pid, p]));
  return {
    game: { drawn: game.drawn, locked: game.locked, writing: game.writing },
    people: people.map((p) => ({
      pid: p.pid,
      token: p.token,
      name: p.name,
      about: p.about,
      rhyme: p.rhyme,
      santaFor: game.drawn && byPid[game.assignments[p.pid]] ? byPid[game.assignments[p.pid]].name : null,
    })),
  };
}

export async function rhymeHost(body, env, json) {
  const store = getStore(env);
  const game = await loadGame(store);
  let next;
  if (body.action === 'draw') {
    if (game.locked) return json({ error: 'The draw is locked.' }, 400);
    const people = await store.list('rhyme:person:');
    if (people.length < 2) return json({ error: 'The draw needs at least 2 people.' }, 400);
    next = { ...game, drawn: true, assignments: derange(people.map((p) => p.pid)) };
  } else if (body.action === 'undraw') {
    if (game.locked) return json({ error: 'The draw is locked.' }, 400);
    next = { ...game, drawn: false, assignments: {} }; // registration opens again
  } else if (body.action === 'lock') {
    if (!game.drawn) return json({ error: 'Draw the secret santas first.' }, 400);
    next = { ...game, locked: true };
  } else if (body.action === 'open-writing' || body.action === 'close-writing') {
    if (!game.locked) return json({ error: 'Lock the draw first.' }, 400);
    next = { ...game, writing: body.action === 'open-writing' ? 'open' : 'closed' };
  } else if (body.action === 'remove') {
    if (game.drawn) return json({ error: 'Undo the draw before removing someone.' }, 400);
    const people = await store.list('rhyme:person:');
    const p = people.find((x) => x.pid === body.pid);
    if (!p) return json({ error: 'Unknown person.' }, 400);
    await store.delete(`rhyme:person:${p.token}`);
    next = game;
  } else {
    return json({ error: 'Unknown rhyme action.' }, 400);
  }
  await store.put('rhyme:game', next);
  return json(await rhymeHostState(env));
}
