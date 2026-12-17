// Tests for Christmas whispers, in test mode (placeholder pictures) and with a stubbed
// Gemini API. `npm test` runs these after the smoke tests.
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { createMemoryKV } from '../src/store.js';
import { PICTURE_PROMPT } from '../src/images.js';
import { withPin, rememberPin } from './pins.mjs';

const env = { MOCK: '1', ACCESS_CODE: 'jul2026', HOST_CODE: 'tomten', RATE_LIMIT_PER_MINUTE: '1000', STATE: createMemoryKV() };

const request = async (path, body, headers = { 'x-access-code': 'jul2026' }, e = env) => {
  const res = await worker.fetch(
    new Request('http://x/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'content-type': 'application/json', ...headers },
      body: body ? JSON.stringify(withPin(e, body)) : undefined,
    }),
    e,
  );
  const type = res.headers.get('content-type') || '';
  const data = type.includes('json') ? await res.json() : await res.arrayBuffer();
  rememberPin(e, body, data);
  return { status: res.status, data, type };
};
const host = (action, extra = {}, e = env) => request('host/whispers', { action, ...extra }, { 'x-host-code': 'tomten' }, e);
const state = (team, e = env) => request('whispers/state', { team }, undefined, e);
const submit = (team, text, e = env) => request('whispers/submit', { team, text }, undefined, e);

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log('ok -', name); };

const TEAMS = ['Team Ett', 'Team Två', 'Team Tre', 'Team Fyra'];

await test('before the start: teams see "setup", and nobody can submit', async () => {
  for (const t of TEAMS) await request('join', { team: t });
  assert.equal((await state('Team Ett')).data.status, 'setup');
  assert.equal((await submit('Team Ett', 'Santa on a sledge')).status, 409);
  assert.equal((await host('start', {}, { ...env, STATE: createMemoryKV() })).status, 400); // fewer than 2 teams
});

await test('rotation: every team works on a different chain each round and never sees one twice', async () => {
  const started = await host('start', { rounds: 4, minutes: 4 });
  assert.equal(started.data.game.status, 'playing');
  assert.equal(started.data.game.rounds, 4);
  const order = started.data.game.order;
  assert.equal(order.length, 4);
  assert.equal((await host('start')).status, 400); // cannot start twice

  const seen = Object.fromEntries(order.map((slug) => [slug, new Set()]));
  for (let round = 0; round < 4; round++) {
    for (const name of TEAMS) {
      const s = (await state(name)).data;
      assert.equal(s.round, round);
      assert.equal(s.inGame, true);
      if (round === 0) assert.equal(s.picture, null); // round 1: write the first sentence
      else assert.match(s.picture, /^\/api\/image\/whispers\/[0-9a-f]{32}$/);
      const res = await submit(name, `${name} in round ${round + 1}`);
      assert.equal(res.status, 200, JSON.stringify(res.data));
    }
    const hostState = (await host('hide', { chain: 0, round: 0, hidden: false })).data;
    for (const chain of hostState.chains) {
      const step = chain.steps[round];
      assert.ok(!seen[step.slug].has(chain.chain), `${step.slug} saw chain ${chain.chain} twice`);
      seen[step.slug].add(chain.chain);
      if (round === 0) assert.equal(step.slug, order[chain.chain]); // chain c starts with team c
    }
    if (round < 3) await host('next');
  }
  for (const slug of order) assert.equal(seen[slug].size, 4);
  const done = await host('next');
  assert.equal(done.data.game.status, 'done');
  assert.equal(done.data.chains[0].steps.length, 4);
  assert.equal((await state('Team Ett')).data.status, 'done');
});

await test('a team that sees a picture sees the latest picture of its chain', async () => {
  const s = (await host('award', { chain: null })).data;
  const chain = s.chains[1];
  // The picture team 2 (round 1) described is the picture team 1 (round 0) produced.
  assert.ok(chain.steps[0].picture && chain.steps[1].picture);
  assert.notEqual(chain.steps[0].picture, chain.steps[1].picture);
});

await test('pictures are served, with safe headers; unknown or odd ids are not', async () => {
  const s = (await host('award', { chain: null })).data;
  const url = s.chains[0].steps[0].picture;
  const res = await worker.fetch(new Request('http://x' + url), env);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'image/svg+xml');
  assert.match(res.headers.get('content-security-policy'), /sandbox/);
  assert.match(await res.text(), /Team Ett in round 1/);
  assert.equal((await worker.fetch(new Request('http://x/api/image/whispers/' + '0'.repeat(32)), env)).status, 404);
  assert.notEqual((await worker.fetch(new Request('http://x/api/image/whispers/..%2Fstate'), env)).status, 200);
});

await test('host can hide a step and mark the "most lost in translation" chain', async () => {
  const hidden = (await host('hide', { chain: 2, round: 1, hidden: true })).data;
  assert.equal(hidden.chains[2].steps[1].hidden, true);
  const award = (await host('award', { chain: 2 })).data;
  assert.equal(award.game.award, 2);
  assert.equal((await host('award', { chain: 99 })).status, 400);
});

await test('reset whispers clears chains and pictures, but keeps the teams', async () => {
  const before = await env.STATE.list({ prefix: 'image:whispers:' });
  assert.ok(before.keys.length >= 16);
  await request('host/reset', { confirm: 'RESET', scope: 'whispers' }, { 'x-host-code': 'tomten' });
  assert.equal((await env.STATE.list({ prefix: 'image:whispers:' })).keys.length, 0);
  assert.equal((await env.STATE.list({ prefix: 'whispers:' })).keys.length, 0);
  assert.equal((await state('Team Ett')).data.status, 'setup');
  assert.equal((await request('join', { team: 'Team Ett' })).data.isNew, false);
});

await test('skipped steps: the chain carries on from the picture before', async () => {
  await host('start', { rounds: 3 });
  for (const t of TEAMS) await submit(t, `${t} starts a chain`);
  await host('next');
  const order = (await host('award', { chain: null })).data.game.order;
  // In round 2, the team at position 1 works on chain 0 and does not submit.
  const lazy = order[1];
  for (const slug of order) if (slug !== lazy) await submit(TEAMS.find((t) => teamSlug(t) === slug), 'something');
  await host('next');
  const s = (await host('award', { chain: null })).data;
  assert.equal(s.chains[0].steps[1].status, 'skipped');
  // Round 3: chain 0 is with the team at position 2, which must see round 1's picture of chain 0.
  const third = TEAMS.find((t) => teamSlug(t) === order[2]);
  const seen = (await state(third)).data;
  assert.equal(seen.picture, s.chains[0].steps[0].picture);
});

await test('late teams watch from the side; a full sentence is required; one sentence per round', async () => {
  await request('join', { team: 'Team Sen' });
  const late = await state('Team Sen');
  assert.equal(late.data.inGame, false);
  assert.equal((await submit('Team Sen', 'hello')).data.code, 'not_in_game');
  const first = (await host('award', { chain: null })).data.game.order[0];
  const name = TEAMS.find((t) => teamSlug(t) === first);
  assert.equal((await submit(name, '   ')).status, 400);
  assert.equal((await submit(name, 'x'.repeat(201))).status, 400);
  assert.equal((await submit(name, 'A goat on a roof')).status, 200);
  assert.equal((await submit(name, 'Again')).data.code, 'already_sent');
});

await test('whispers closed: players are refused, the host is not', async () => {
  await request('host/activities', { activity: 'whispers', open: false }, { 'x-host-code': 'tomten' });
  assert.equal((await state('Team Ett')).data.code, 'closed');
  assert.equal((await host('add-time', { minutes: 1 })).status, 200);
  await request('host/activities', { activity: 'whispers', open: true }, { 'x-host-code': 'tomten' });
});

await test('Gemini: request shape, model setting, picture saved; a refusal lets the team try again', async () => {
  const realFetch = globalThis.fetch;
  const calls = [];
  let refuse = true;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    if (refuse) {
      return new Response(JSON.stringify({ candidates: [{ finishReason: 'IMAGE_SAFETY', content: { parts: [{ text: 'I cannot draw that.' }] } }] }), { status: 200 });
    }
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]).toString('base64');
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [
      { inlineData: { mimeType: 'image/png', data: 'AAAA' }, thought: true }, // a draft: must be ignored
      { text: 'Here you go' },
      { inline_data: { mime_type: 'image/png', data: png } },
    ] } }] }), { status: 200 });
  };
  try {
    const e = { ...env, MOCK: '', GEMINI_API_KEY: 'g-key', GEMINI_IMAGE_MODEL: 'gemini-test-image', STATE: createMemoryKV() };
    for (const t of ['Team A', 'Team B']) await request('join', { team: t }, undefined, e);
    await host('start', {}, e);

    const refused = await submit('Team A', 'A reindeer doing yoga', e);
    assert.equal(refused.status, 422);
    assert.equal(refused.data.code, 'refused');
    const call = calls[0];
    assert.equal(call.url, 'https://generativelanguage.googleapis.com/v1/models/gemini-test-image:generateContent');
    assert.equal(call.init.headers['x-goog-api-key'], 'g-key');
    const body = JSON.parse(call.init.body);
    assert.equal(body.contents[0].parts[0].text, PICTURE_PROMPT + 'A reindeer doing yoga');
    assert.deepEqual(body.generationConfig.responseModalities, ['TEXT', 'IMAGE']);
    assert.equal(body.generationConfig.imageConfig.aspectRatio, '1:1');
    assert.ok(!JSON.stringify((await state('Team A', e)).data).includes('g-key'));

    refuse = false;
    const drawn = await submit('Team A', 'A reindeer stretching', e);
    assert.equal(drawn.status, 200);
    const res = await worker.fetch(new Request('http://x' + drawn.data.mine.picture), e);
    assert.equal(res.headers.get('content-type'), 'image/png');
    assert.deepEqual([...new Uint8Array(await res.arrayBuffer())], [0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
  } finally {
    globalThis.fetch = realFetch;
  }
});

await test('a sentence for a round that has ended is refused; an abandoned drawing frees up; a crash while drawing frees the step', async () => {
  const e = { ...env, STATE: createMemoryKV() };
  for (const t of ['Team X', 'Team Y']) await request('join', { team: t }, undefined, e);
  await host('start', { rounds: 2 }, e);
  await host('next', {}, e); // now round 2 (index 1)

  // The page still thinks it is round 1: too late, and nothing is saved.
  const stale = await request('whispers/submit', { team: 'Team X', text: 'A goat on skis', round: 0 }, undefined, e);
  assert.equal(stale.status, 409);
  assert.equal(stale.data.code, 'too_late');
  assert.equal((await e.STATE.list({ prefix: 'whispers:step:1:' })).keys.length, 0);

  // Team X has no picture to describe (its chain's first team skipped round 1).
  assert.equal((await state('Team X', e)).data.picture, null);

  // A "drawing" claim from a server that stopped mid-drawing: after 2 minutes, it is free again.
  await e.STATE.put('whispers:step:1:team-x', JSON.stringify({ round: 1, slug: 'team-x', chain: 0, text: 'old', status: 'drawing', at: Date.now() - 3 * 60000 }));
  assert.equal((await state('Team X', e)).data.mine, null);
  assert.equal((await request('whispers/submit', { team: 'Team X', text: 'A goat on skis', round: 1 }, undefined, e)).status, 200);

  // Saving the picture fails: the step is freed, so the team can simply send again.
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: '%%%not base64%%%' } }] } }] }));
  try {
    const g = { ...e, MOCK: '', GEMINI_API_KEY: 'k' };
    const broken = await request('whispers/submit', { team: 'Team Y', text: 'Elves on strike', round: 1 }, undefined, g);
    assert.equal(broken.status, 502);
    assert.equal(await e.STATE.get('whispers:step:1:team-y'), null);
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal((await request('whispers/submit', { team: 'Team Y', text: 'Elves on strike', round: 1 }, undefined, e)).status, 200);
});

function teamSlug(name) {
  return name.normalize('NFKC').toLowerCase().trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
}

console.log(`\n${passed} whispers tests passed`);
