// Tests for the team list: fixed team names, uploading people and assigning them to teams.
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { createMemoryKV } from '../src/store.js';
import { assignTeams } from '../src/roster.js';
import { withPin, rememberPin } from './pins.mjs';

const env = { MOCK: '1', ACCESS_CODE: 'jul2026', HOST_CODE: 'tomten', STATE: createMemoryKV() };
const request = async (path, body, headers = { 'x-access-code': 'jul2026' }) => {
  const res = await worker.fetch(new Request('http://x/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', ...headers },
    body: body ? JSON.stringify(withPin(env, body)) : undefined,
  }), env);
  const data = await res.json();
  rememberPin(env, body, data);
  return { status: res.status, data };
};
const host = (action, extra = {}) => request('host/teams', { action, ...extra }, { 'x-host-code': 'tomten' });

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log('ok -', name); };

await test('without a team list, any name can join (as before)', async () => {
  assert.deepEqual((await request('activities')).data.teams, []);
  assert.equal((await request('join', { team: 'Team Anything' })).status, 200);
});

await test('with a team list, only those teams can join, under the host\'s spelling', async () => {
  const set = await host('set-teams', { teams: ['Team Tomte', ' team tomte ', 'Team Glögg', '', 'Team Pepparkaka'] });
  assert.deepEqual(set.data.roster.teams, ['Team Tomte', 'Team Glögg', 'Team Pepparkaka']); // duplicates and blanks dropped
  assert.deepEqual((await request('activities')).data.teams, ['Team Tomte', 'Team Glögg', 'Team Pepparkaka']);
  assert.deepEqual((await request('levels')).data.teams, ['Team Tomte', 'Team Glögg', 'Team Pepparkaka']);
  const typo = await request('join', { team: 'Team Tomtar' });
  assert.equal(typo.status, 400);
  assert.equal(typo.data.code, 'unknown_team');
  const ok = await request('join', { team: 'TEAM GLÖGG' });
  assert.equal(ok.data.team.name, 'Team Glögg');
});

await test('assignment: team sizes differ by at most one, and so does each role', async () => {
  const roles = { Developer: 11, CSM: 5, Designer: 4, PM: 3, Sales: 2, SEO: 1 };
  const people = Object.entries(roles).flatMap(([role, n]) => Array.from({ length: n }, (_, i) => ({ name: role + ' ' + i, role })));
  for (const teamCount of [2, 3, 4, 5]) {
    const teams = Array.from({ length: teamCount }, (_, i) => 'T' + i);
    for (let run = 0; run < 25; run++) {
      const out = assignTeams(people, teams);
      assert.equal(out.length, people.length);
      const sizes = teams.map((t) => out.filter((p) => p.team === t).length);
      assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, `sizes ${sizes}`);
      for (const role of Object.keys(roles)) {
        const per = teams.map((t) => out.filter((p) => p.team === t && p.role === role).length);
        assert.ok(Math.max(...per) - Math.min(...per) <= 1, `${role}: ${per} with ${teamCount} teams`);
      }
    }
  }
});

await test('people: upload, assign, move by hand; renaming a team keeps or clears its people', async () => {
  assert.equal((await host('assign')).status, 400); // no people yet
  const people = [
    { name: 'Anna', role: 'Developer' }, { name: 'Björn', role: 'CSM' }, { name: 'Chloe', role: 'Developer' },
    { name: 'David', role: 'Designer' }, { name: '', role: 'Nobody' }, { name: 'Ewa', role: 'CSM' }, { name: 'Fred', role: 'PM' },
  ];
  const up = await host('set-people', { people });
  assert.equal(up.data.roster.people.length, 6); // the row without a name is dropped
  const assigned = (await host('assign')).data.roster;
  assert.ok(assigned.people.every((p) => assigned.teams.includes(p.team)));
  const moved = (await host('move', { index: 0, team: 'Team Pepparkaka' })).data.roster;
  assert.equal(moved.people[0].team, 'Team Pepparkaka');
  assert.equal((await host('move', { index: 0, team: 'Team Nope' })).status, 400);
  const renamed = (await host('set-teams', { teams: ['TEAM TOMTE', 'Team Glögg'] })).data.roster;
  assert.equal(renamed.people[0].team, null); // Team Pepparkaka is gone
  moved.people.forEach((p, i) => {
    if (p.team === 'Team Tomte') assert.equal(renamed.people[i].team, 'TEAM TOMTE'); // only the spelling changed
    if (p.team === 'Team Glögg') assert.equal(renamed.people[i].team, 'Team Glögg');
  });
});

await test('privacy: players only ever see team names; the list survives every reset', async () => {
  for (const path of ['activities', 'levels']) {
    const raw = JSON.stringify((await request(path)).data);
    assert.ok(!raw.includes('Anna') && !raw.includes('Developer'), `${path} leaks people`);
  }
  assert.equal((await request('host/teams', { action: 'assign' })).status, 401); // the event code is not enough
  await request('host/reset', { confirm: 'RESET', scope: 'all' }, { 'x-host-code': 'tomten' });
  const after = (await request('host/state', {}, { 'x-host-code': 'tomten' })).data.roster;
  assert.equal(after.teams.length, 2);
  assert.equal(after.people.length, 6);
});

console.log(`\n${passed} team tests passed`);
