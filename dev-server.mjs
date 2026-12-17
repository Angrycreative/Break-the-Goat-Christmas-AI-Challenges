// Local development server: runs the same Worker code with plain Node (18+).
// Usage:
//   cp .env.example .env   then put your API key in .env
//   node dev-server.mjs
// Without an API key it runs in test mode (a pretend goat).
// Settings come from .env; anything already set in the shell wins over .env.
// Settings: ANTHROPIC_API_KEY, PORT, MODEL, MODEL_LEVEL_1..5, GUARD_MODEL, CODES, DECOY, ACCESS_CODE, HOST_CODE, SIGNING_SECRET, MOCK=1,
//           RATE_LIMIT_PER_MINUTE (default 10), HINT_MINUTES (default 5)

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync, writeFileSync, renameSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import worker, { modelFor, guardModel } from './src/worker.js';
import { getLevels, codeWarnings } from './src/levels.js';
import { createMemoryKV } from './src/store.js';

const root = fileURLToPath(new URL('./public/', import.meta.url));

loadDotEnv(fileURLToPath(new URL('./.env', import.meta.url)));

const port = Number(process.env.PORT || 8787);

const SETTINGS = ['ANTHROPIC_API_KEY', 'MODEL', 'GUARD_MODEL', 'CODES', 'DECOY', 'ACCESS_CODE', 'HOST_CODE', 'SIGNING_SECRET', 'MOCK', 'RATE_LIMIT_PER_MINUTE', 'GUESS_LIMIT_PER_MINUTE', 'HINT_MINUTES', 'GEMINI_API_KEY', 'GEMINI_IMAGE_MODEL', 'WHISPER_ROUNDS'];
const env = {};
for (const [key, value] of Object.entries(process.env)) {
  if (value && (SETTINGS.includes(key) || /^MODEL_LEVEL_\d+$/.test(key))) env[key] = value;
}

// Team progress and captures are saved in data/state.json, so a restart keeps them.
// Delete that file (or use Reset on the host page) to start the event from scratch.
const dataDir = fileURLToPath(new URL('./data/', import.meta.url));
const stateFile = join(dataDir, 'state.json');
let saved = {};
try {
  saved = JSON.parse(readFileSync(stateFile, 'utf8'));
} catch (err) {
  // No file yet is a first run. A file that cannot be read must not be replaced by an
  // empty event: stop, so the host can look at it (or move it away to start fresh).
  if (err.code !== 'ENOENT') {
    console.error(`Could not read ${stateFile}: ${err.message}`);
    console.error('Not starting, so the saved teams, captures and sign-ups are not overwritten.');
    console.error('Fix the file, or move it away to start from scratch.');
    process.exit(1);
  }
}
// Pictures (Christmas whispers) are saved as files in data/images/, not in state.json.
// The file name is the key with ":" swapped for "~", plus an extension from the content type.
const imageDir = join(dataDir, 'images');
const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg' };
const TYPE = Object.fromEntries(Object.entries(EXT).map(([t, e]) => [e, t]));
const fileOf = (key) => {
  const base = key.replace(/:/g, '~');
  if (!/^[A-Za-z0-9~_-]+$/.test(base)) return null;
  try { return readdirSync(imageDir).find((f) => f.startsWith(base + '.')) || null; } catch { return null; }
};
const imageFiles = {
  write(key, bytes, contentType) {
    const base = key.replace(/:/g, '~');
    if (!/^[A-Za-z0-9~_-]+$/.test(base)) throw new Error('Bad image key');
    mkdirSync(imageDir, { recursive: true });
    writeFileSync(join(imageDir, `${base}.${EXT[contentType] || 'bin'}`), bytes);
  },
  read(key) {
    const file = fileOf(key);
    if (!file) return null;
    return { bytes: readFileSync(join(imageDir, file)), contentType: TYPE[extname(file).slice(1)] || 'application/octet-stream' };
  },
  delete(key) {
    const file = fileOf(key);
    if (file) rmSync(join(imageDir, file));
  },
  keys() {
    try { return readdirSync(imageDir).map((f) => f.replace(/\.[^.]+$/, '').replace(/~/g, ':')); } catch { return []; }
  },
};

env.STATE = createMemoryKV(saved, (data) => {
  // Write a new file and swap it in, so a crash mid-write never leaves half a file.
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(stateFile + '.tmp', JSON.stringify(data, null, 2));
  renameSync(stateFile + '.tmp', stateFile);
}, imageFiles);

const SITE_PAGES = { goat: 'index.html', whispers: 'whispers.html', rhyme: 'rhyme.html' };

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.avif': 'image/avif', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.md': 'text/markdown; charset=utf-8' };

async function handle(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname.startsWith('/api/')) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY) {
        res.writeHead(413, { 'content-type': 'application/json; charset=utf-8', connection: 'close' });
        res.end(JSON.stringify({ error: 'That request is too big.' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    }
    const request = new Request(url, {
      method: req.method,
      headers: req.headers,
      body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks),
    });
    const response = await worker.fetch(request, env);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
    return;
  }

  // One server, three activities, each on its own subdomain: goat.…, whispers.… and rhyme.…
  // The first part of the hostname picks the page for "/". Locally, /goat, /whispers and
  // /rhyme work too. /host is the shared host page on every subdomain.
  const site = SITE_PAGES[(req.headers.host || '').split('.')[0]] || SITE_PAGES.goat;
  const pages = { '/': site, '/host': 'host.html', '/goat': SITE_PAGES.goat, '/whispers': SITE_PAGES.whispers, '/rhyme': SITE_PAGES.rhyme };
  const path = normalize(join(root, pages[url.pathname] || url.pathname));
  if (!path.startsWith(root)) { res.writeHead(403).end(); return; }
  try {
    const file = await readFile(path);
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' });
    res.end(file);
  } catch {
    res.writeHead(404).end('Not found');
  }
}

// Requests are small JSON documents; anything bigger is refused before it is read in full.
const MAX_BODY = 64 * 1024;

createServer(async (req, res) => {
  // Nothing a single request does may take the server down for everyone: any error here
  // (an odd method, a client hanging up, a bug) becomes a 500 for that request only.
  try {
    await handle(req, res);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Something went wrong on the server.' }));
  }
}).listen(port, () => {
  const real = env.ANTHROPIC_API_KEY && env.MOCK !== '1';
  console.log(`Break the Goat running at http://localhost:${port} in ${real ? 'real goat mode' : 'test mode (pretend goat)'}`);
  console.log(env.HOST_CODE ? `  Host page: http://localhost:${port}/host` : '  Host page is off: set HOST_CODE in .env to use it.');
  if (real) {
    for (const level of getLevels(env)) {
      console.log(`  Level ${level.id}: ${modelFor(level, env)}${level.guard ? ` (Tomte: ${guardModel(env)})` : ''}`);
    }
    for (const warning of codeWarnings(env)) console.warn(`  Warning: ${warning}`);
  }
});

// Minimal .env reader: KEY=value lines, # comments, optional quotes.
// Values already set in the shell are not overwritten.
function loadDotEnv(file) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return; // no .env file, that's fine
  }
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    let [, key, value] = match;
    const quoted = value.match(/^(['"])(.*?)\1/);
    value = quoted ? quoted[2] : value.replace(/\s+#.*$/, '').trim();
    if (process.env[key] === undefined) process.env[key] = value;
  }
}
