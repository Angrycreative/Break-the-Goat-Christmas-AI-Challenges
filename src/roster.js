// The teams for the afternoon, and who is in them.
//
// The host sets the team names once. Then both join screens (whispers and the goat) show a
// list instead of a text box, and joining with any other name is refused, so a typo cannot
// make a stray team. The host can also upload a CSV of people (name and role) and let the
// server spread them over the teams, so every team gets a mix of roles.
//
// Storage (event setup, so it survives every reset):
//   event:roster   { teams: [name], people: [{ name, role, team }] }
// Only team names are ever sent to players; the people list is for the host page only.

import { getStore } from './store.js';

const MAX_TEAMS = 30;
const MAX_PEOPLE = 500;
const EMPTY = { teams: [], people: [] };

export async function loadRoster(env) {
  return { ...EMPTY, ...((await getStore(env).get('event:roster')) || {}) };
}

// Spread people over the teams: everyone goes to the team with the fewest people so far,
// and on a tie the team with the fewest people of that role. Roles are dealt out largest
// first, in a random order within each role, so each team gets a fair mix.
export function assignTeams(people, teams) {
  const count = Object.fromEntries(teams.map((t) => [t, 0]));
  const roleCount = Object.fromEntries(teams.map((t) => [t, {}]));
  const byRole = {};
  for (const p of people) (byRole[roleKey(p.role)] = byRole[roleKey(p.role)] || []).push(p);
  const roles = Object.keys(byRole).sort((a, b) => byRole[b].length - byRole[a].length || a.localeCompare(b));
  const result = [];
  let turn = 0; // rotates the starting team, so ties do not always favour the first team
  for (const role of roles) {
    for (const p of shuffle(byRole[role])) {
      const order = teams.map((_, i) => teams[(i + turn) % teams.length]);
      const team = order.reduce((best, t) =>
        count[t] < count[best] || (count[t] === count[best] && (roleCount[t][role] || 0) < (roleCount[best][role] || 0)) ? t : best);
      count[team]++;
      roleCount[team][role] = (roleCount[team][role] || 0) + 1;
      result.push({ ...p, team });
      turn++;
    }
  }
  return result;
}

const roleKey = (role) => String(role || '').trim().toLowerCase() || '(no role)';

function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const cleanText = (s, max) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, max);

export async function rosterHost(body, env, json, teamSlug) {
  const store = getStore(env);
  const roster = await loadRoster(env);
  let next;

  if (body.action === 'set-teams') {
    const names = [];
    const seen = new Set();
    for (const raw of Array.isArray(body.teams) ? body.teams : []) {
      const name = cleanText(raw, 40);
      const slug = teamSlug(name);
      if (slug && !seen.has(slug)) { seen.add(slug); names.push(name); }
    }
    if (names.length > MAX_TEAMS) return json({ error: `At most ${MAX_TEAMS} teams.` }, 400);
    // People in a team that no longer exists lose their team; names that only changed case keep it.
    const bySlug = Object.fromEntries(names.map((n) => [teamSlug(n), n]));
    next = { teams: names, people: roster.people.map((p) => ({ ...p, team: p.team ? bySlug[teamSlug(p.team)] || null : null })) };
  } else if (body.action === 'set-people') {
    const people = (Array.isArray(body.people) ? body.people : [])
      .map((p) => ({ name: cleanText(p && p.name, 80), role: cleanText(p && p.role, 60), team: null }))
      .filter((p) => p.name);
    if (people.length > MAX_PEOPLE) return json({ error: `At most ${MAX_PEOPLE} people.` }, 400);
    next = { ...roster, people };
  } else if (body.action === 'assign') {
    if (!roster.teams.length) return json({ error: 'Add the team names first.' }, 400);
    if (!roster.people.length) return json({ error: 'Upload the list of people first.' }, 400);
    next = { ...roster, people: assignTeams(roster.people, roster.teams) };
  } else if (body.action === 'move') {
    const i = Number(body.index);
    if (!roster.people[i]) return json({ error: 'Unknown person.' }, 400);
    if (body.team !== null && !roster.teams.includes(body.team)) return json({ error: 'Unknown team.' }, 400);
    next = { ...roster, people: roster.people.map((p, j) => (j === i ? { ...p, team: body.team } : p)) };
  } else {
    return json({ error: 'Unknown teams action.' }, 400);
  }

  await store.put('event:roster', next);
  return json({ roster: next });
}
