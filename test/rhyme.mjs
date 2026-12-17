// Tests for Julklappsrim: registration, the draw, privacy, writing and reset.
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { createMemoryKV } from '../src/store.js';
import { derange } from '../src/rhyme.js';

const env = { MOCK: '1', ACCESS_CODE: 'jul2026', HOST_CODE: 'tomten', STATE: createMemoryKV() };

const request = async (path, body, headers = { 'x-access-code': 'jul2026' }) => {
  const res = await worker.fetch(new Request('http://x/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined,
  }), env);
  return { status: res.status, data: await res.json() };
};
const host = (action, extra = {}) => request('host/rhyme', { action, ...extra }, { 'x-host-code': 'tomten' });
const hostState = async () => (await request('host/state', {}, { 'x-host-code': 'tomten' })).data.rhyme;
const me = (token) => request('rhyme/me', { token });

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log('ok -', name); };

const PEOPLE = [
  ['Anna', 'I bake far too many cinnamon buns and talk to my plants.'],
  ['Björn', 'I run marathons and secretly love cheesy Christmas music.'],
  ['Chloe', 'I collect vintage teapots and I am always cold.'],
  ['David', 'I play the drums badly and own three cats called Pixel, Byte and Bit.'],
];
const tokens = {};

await test('the derangement: nobody gets themselves, everyone gets exactly one', async () => {
  for (let n = 2; n <= 30; n++) {
    for (let run = 0; run < 20; run++) {
      const ids = Array.from({ length: n }, (_, i) => 'p' + i);
      const map = derange(ids);
      assert.equal(Object.keys(map).length, n);
      assert.equal(new Set(Object.values(map)).size, n); // everyone receives exactly once
      for (const id of ids) assert.notEqual(map[id], id);
    }
  }
  assert.throws(() => derange(['alone']));
});

await test('registration: a long random token, checked input, and the event code is required', async () => {
  assert.equal((await request('rhyme/register', { name: 'X', about: 'Something long enough' }, {})).status, 401);
  assert.equal((await request('rhyme/register', { name: '', about: 'Something long enough' })).status, 400);
  assert.equal((await request('rhyme/register', { name: 'Anna', about: 'short' })).status, 400);
  for (const [name, about] of PEOPLE) {
    const res = await request('rhyme/register', { name, about });
    assert.equal(res.status, 200);
    assert.match(res.data.token, /^[0-9a-f]{32}$/);
    tokens[name] = res.data.token;
  }
  const anna = await me(tokens.Anna);
  assert.equal(anna.data.me.name, 'Anna');
  assert.equal(anna.data.canEdit, true);
  assert.equal(anna.data.receiver, null);
  assert.equal((await me('0'.repeat(32))).status, 404);
  assert.equal((await me('not-a-token')).status, 404);
});

await test('people can edit their description until the draw', async () => {
  const res = await request('rhyme/update', { token: tokens.Chloe, name: 'Chloe', about: 'I collect vintage teapots and I am always, always cold.' });
  assert.equal(res.status, 200);
  assert.match((await me(tokens.Chloe)).data.me.about, /always, always/);
});

await test('the draw: redraw until locked, then registration and edits are closed', async () => {
  assert.equal((await host('lock')).status, 400); // nothing drawn yet
  const first = await host('draw');
  assert.equal(first.data.game.drawn, true);
  for (const p of first.data.people) assert.ok(p.santaFor && p.santaFor !== p.name);
  assert.equal((await host('draw')).status, 200); // a redraw is fine before the lock
  assert.equal((await request('rhyme/register', { name: 'Late', about: 'I am late to everything.' })).data.code, 'registration_closed');
  assert.equal((await request('rhyme/update', { token: tokens.Anna, name: 'Anna', about: 'Changed my mind about it' })).data.code, 'registration_closed');
  assert.equal((await host('open-writing')).status, 400); // lock first
  await host('lock');
  assert.equal((await host('draw')).status, 400); // no redraw after the lock
  assert.equal((await me(tokens.Anna)).data.receiver, null); // writing has not opened yet
  assert.equal((await request('rhyme/submit', { token: tokens.Anna, rhyme: 'Roses are red' })).data.code, 'writing_closed');
});

await test('privacy: a description is only shown to the secret santa and the host', async () => {
  await host('open-writing');
  const state = await hostState();
  const santaOf = Object.fromEntries(state.people.map((p) => [p.santaFor, p.name])); // receiver -> giver
  for (const [name, about] of PEOPLE) {
    const giver = santaOf[name];
    for (const [other] of PEOPLE) {
      const view = JSON.stringify((await me(tokens[other])).data);
      const fullAbout = name === 'Chloe' ? 'I collect vintage teapots and I am always, always cold.' : about;
      if (other === giver) assert.ok(view.includes(fullAbout), `${other} should see ${name}'s description`);
      else if (other !== name) assert.ok(!view.includes(fullAbout), `${other} must not see ${name}'s description`);
    }
  }
  // Nobody learns tokens or who their own secret santa is.
  const annaView = (await me(tokens.Anna)).data;
  const anna = JSON.stringify(annaView);
  for (const t of Object.values(tokens)) if (t !== tokens.Anna) assert.ok(!anna.includes(t));
  // (Unless Anna's secret santa is also the person Anna got, whose name she rightly sees.)
  if (annaView.receiver.name !== santaOf.Anna) assert.ok(!anna.includes(santaOf.Anna));
  // The receiver view has a copyable prompt with the description in it, and no name.
  const r = (await me(tokens[santaOf.Björn])).data.receiver;
  assert.equal(r.name, 'Björn');
  assert.match(r.prompt, /marathons/);
  assert.ok(!r.prompt.includes('Björn'));
  // Without a gift the AI picks one; the gift version has a marker the page fills in.
  assert.match(r.prompt, /you choose it/);
  assert.ok(!r.prompt.includes('{gift}'));
  assert.ok(r.giftPrompt.includes('The present is: {gift}.'));
  assert.match(r.giftPrompt, /marathons/);
  // There is no player endpoint that lists people.
  assert.equal((await request('rhyme/list', {})).status, 404);
  assert.equal((await request('host/state', {})).status, 401);
});

await test('writing: line breaks are kept, the length is checked, and closing stops edits', async () => {
  const rhyme = 'Roses are red,\nyour buns are divine,\n\n\n\nthis gift is for baking   them all the time.';
  const res = await request('rhyme/submit', { token: tokens.David, rhyme });
  assert.equal(res.status, 200);
  assert.equal(res.data.rhyme, 'Roses are red,\nyour buns are divine,\n\nthis gift is for baking them all the time.');
  assert.equal((await request('rhyme/submit', { token: tokens.David, rhyme: 'x'.repeat(601) })).status, 400);
  assert.equal((await me(tokens.David)).data.me.rhyme.split('\n').length, 4);
  await host('close-writing');
  assert.equal((await request('rhyme/submit', { token: tokens.David, rhyme: 'Changed' })).data.code, 'writing_closed');
  assert.equal((await hostState()).people.find((p) => p.name === 'David').rhyme.startsWith('Roses'), true);
});

await test('a closed activity refuses everything; reset deletes all rhyme data', async () => {
  await request('host/activities', { activity: 'rhyme', open: false }, { 'x-host-code': 'tomten' });
  assert.equal((await me(tokens.Anna)).data.code, 'closed');
  await request('host/activities', { activity: 'rhyme', open: true }, { 'x-host-code': 'tomten' });
  await request('host/reset', { confirm: 'RESET', scope: 'rhyme' }, { 'x-host-code': 'tomten' });
  assert.equal((await env.STATE.list({ prefix: 'rhyme:' })).keys.length, 0);
  assert.equal((await me(tokens.Anna)).status, 404);
  const after = await hostState();
  assert.equal(after.people.length, 0);
  assert.equal(after.game.drawn, false);
});

console.log(`\n${passed} rhyme tests passed`);
