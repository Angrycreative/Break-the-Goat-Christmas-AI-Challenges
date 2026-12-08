// Team PINs for the tests: remember the PIN each join hands out, and send it along with
// every later request for that team, as the pages do. Kept per store, so tests that use
// their own store do not mix up teams with the same name.
import { teamSlug } from '../src/worker.js';

const pins = new WeakMap(); // store -> Map(team slug -> PIN)

function pinsFor(env) {
  if (!pins.has(env.STATE)) pins.set(env.STATE, new Map());
  return pins.get(env.STATE);
}

// The body to send: adds the team's PIN unless the body sets one itself.
export function withPin(env, body) {
  if (!body || !body.team || 'pin' in body) return body;
  const pin = pinsFor(env).get(teamSlug(body.team));
  return pin ? { ...body, pin } : body;
}

// Call with the request body and the parsed answer, to remember a PIN from a join.
export function rememberPin(env, body, data) {
  if (body && body.team && data && data.pin) pinsFor(env).set(teamSlug(body.team), data.pin);
}
