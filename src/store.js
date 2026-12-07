// Storage for team progress and captures.
//
// - On Cloudflare: a KV namespace bound as STATE (see wrangler.toml).
// - Locally (dev-server.mjs): a KV-like object that saves to data/state.json.
// - In tests, or with nothing configured: memory, which is lost on restart.
//
// Everything is stored as small JSON documents under keys like
// "team:<slug>" and "capture:<slug>:<id>". Pictures (Christmas whispers) are binary values
// under "image:<activity>:<id>", with their content type as metadata; locally they are
// saved as files in data/images/ rather than in state.json.

const fallbackKV = createMemoryKV();

// One queue per key, so two requests that change the same document at once
// (for example two messages from one team) do not overwrite each other.
// This only protects within one server process, which is all the dev server needs.
const queues = new Map();

export function getStore(env) {
  const kv = env.STATE || fallbackKV;
  const store = {
    async get(key) {
      return kv.get(key, 'json');
    },
    async put(key, value) {
      await kv.put(key, JSON.stringify(value));
    },
    // Read a document, change it with fn(current) and save what fn returns.
    // If fn returns undefined, nothing is saved (for example when the document was deleted
    // by a reset while the request was on its way), and update returns undefined.
    async update(key, fn) {
      const run = (queues.get(key) || Promise.resolve()).then(async () => {
        const next = await fn(await store.get(key));
        if (next !== undefined) await store.put(key, next);
        return next;
      });
      const settled = run.catch(() => {});
      queues.set(key, settled);
      settled.then(() => { if (queues.get(key) === settled) queues.delete(key); });
      return run;
    },
    async delete(key) {
      await kv.delete(key);
    },
    // Binary values, such as pictures.
    async putBinary(key, bytes, contentType) {
      await kv.put(key, bytes, { metadata: { contentType } });
    },
    async getBinary(key) {
      const { value, metadata } = await kv.getWithMetadata(key, 'arrayBuffer');
      return value ? { bytes: value, contentType: (metadata && metadata.contentType) || 'application/octet-stream' } : null;
    },
    async list(prefix) {
      const values = [];
      let cursor;
      do {
        const page = await kv.list({ prefix, cursor });
        for (const k of page.keys) {
          const value = await kv.get(k.name, 'json');
          if (value) values.push(value);
        }
        cursor = page.list_complete ? undefined : page.cursor;
      } while (cursor);
      return values;
    },
    async keys(prefix) {
      const names = [];
      let cursor;
      do {
        const page = await kv.list({ prefix, cursor });
        names.push(...page.keys.map((k) => k.name));
        cursor = page.list_complete ? undefined : page.cursor;
      } while (cursor);
      return names;
    },
  };
  return store;
}

// A tiny stand-in for Cloudflare KV, kept in memory.
// `onChange(data)` is called after every write of a text value, so the dev server can save
// them to disk. Binary values go to `files` if given (the dev server saves them as files),
// otherwise they stay in memory.
// files: { write(key, bytes, contentType), read(key) -> { bytes, contentType } | null, delete(key), keys() }
export function createMemoryKV(initial = {}, onChange = () => {}, files = null) {
  const data = { ...initial };
  const memoryFiles = new Map();
  const bin = files || {
    write: (key, bytes, contentType) => memoryFiles.set(key, { bytes, contentType }),
    read: (key) => memoryFiles.get(key) || null,
    delete: (key) => memoryFiles.delete(key),
    keys: () => [...memoryFiles.keys()],
  };
  const has = (key) => Object.prototype.hasOwnProperty.call(data, key);
  return {
    async get(key, type) {
      const raw = has(key) ? data[key] : null;
      if (raw === null) return null;
      return type === 'json' ? JSON.parse(raw) : raw;
    },
    async getWithMetadata(key) {
      const file = await bin.read(key);
      if (!file) return { value: null, metadata: null };
      const bytes = file.bytes instanceof ArrayBuffer ? file.bytes : new Uint8Array(file.bytes).slice().buffer;
      return { value: bytes, metadata: { contentType: file.contentType } };
    },
    async put(key, value, options) {
      if (typeof value !== 'string') {
        await bin.write(key, new Uint8Array(value), (options && options.metadata && options.metadata.contentType) || 'application/octet-stream');
        return;
      }
      data[key] = value;
      onChange(data);
    },
    async delete(key) {
      if (has(key)) {
        delete data[key];
        onChange(data);
      }
      await bin.delete(key);
    },
    async list({ prefix = '' } = {}) {
      const keys = [...new Set([...Object.keys(data), ...(await bin.keys())])]
        .filter((k) => k.startsWith(prefix))
        .sort()
        .map((name) => ({ name }));
      return { keys, list_complete: true };
    },
  };
}
