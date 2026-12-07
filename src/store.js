// Storage for team progress and captures.
//
// - On Cloudflare: a KV namespace bound as STATE (see wrangler.toml).
// - Locally (dev-server.mjs): a KV-like object that saves to data/state.json.
// - In tests, or with nothing configured: memory, which is lost on restart.
//
// Everything is stored as small JSON documents under keys like
// "team:<slug>" and "capture:<slug>:<id>".

const fallbackKV = createMemoryKV();

export function getStore(env) {
  const kv = env.STATE || fallbackKV;
  return {
    async get(key) {
      return kv.get(key, 'json');
    },
    async put(key, value) {
      await kv.put(key, JSON.stringify(value));
    },
    async delete(key) {
      await kv.delete(key);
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
}

// A tiny stand-in for Cloudflare KV, kept in memory.
// `onChange(data)` is called after every write, so the dev server can save to disk.
export function createMemoryKV(initial = {}, onChange = () => {}) {
  const data = { ...initial };
  return {
    async get(key, type) {
      const raw = Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
      if (raw === null) return null;
      return type === 'json' ? JSON.parse(raw) : raw;
    },
    async put(key, value) {
      data[key] = String(value);
      onChange(data);
    },
    async delete(key) {
      delete data[key];
      onChange(data);
    },
    async list({ prefix = '' } = {}) {
      const keys = Object.keys(data)
        .filter((k) => k.startsWith(prefix))
        .sort()
        .map((name) => ({ name }));
      return { keys, list_complete: true };
    },
  };
}
