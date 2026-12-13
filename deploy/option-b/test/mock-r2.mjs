// Minimal in-memory stand-in for an R2 bucket binding: get(key, {range}) with text()/json()/body.
export function mockBucket(objects) {
  const calls = [];
  return {
    calls,
    async get(key, opts = {}) {
      calls.push({ key, range: opts.range });
      const data = objects.get(key);
      if (!data) return null;
      const buf = opts.range ? data.subarray(opts.range.offset, opts.range.offset + opts.range.length) : data;
      return {
        body: new Response(buf).body,
        async text() { return new TextDecoder().decode(buf); },
        async json() { return JSON.parse(new TextDecoder().decode(buf)); },
      };
    },
  };
}

/** Build index.json and a pack from {entryKey: jsonValue}, the same layout the Python exporter writes. */
export function buildSnapshot(entries, prefix = "v1/") {
  const parts = [];
  const index = { version: 1, generatedAt: "2026-01-01T00:00:00Z", pack: "pack-test.bin", entries: {} };
  let offset = 0;
  for (const key of Object.keys(entries).sort()) {
    const bytes = new TextEncoder().encode(typeof entries[key] === "string" ? entries[key] : JSON.stringify(entries[key]));
    index.entries[key] = [offset, bytes.length];
    parts.push(bytes);
    offset += bytes.length;
  }
  const pack = new Uint8Array(offset);
  let at = 0;
  for (const p of parts) { pack.set(p, at); at += p.length; }
  return new Map([[`${prefix}index.json`, new TextEncoder().encode(JSON.stringify(index))], [`${prefix}pack-test.bin`, pack]]);
}
