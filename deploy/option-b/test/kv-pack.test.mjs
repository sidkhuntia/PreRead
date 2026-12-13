// The uploader's staging step: lossless chunking, integrity checks, and upload order (active pointer last).
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import { ACTIVE_KEY, chunkKey } from "../kv-layout.js";
import { stage } from "../kv-pack.mjs";

const sha = (b) => createHash("sha256").update(b).digest("hex");
function sample(size = 10_000) {
  const pack = Buffer.alloc(size);
  for (let i = 0; i < size; i++) pack[i] = (i * 31 + 7) & 0xff;
  const index = Buffer.from(JSON.stringify({
    version: 1, generatedAt: "2026-01-01T00:00:00Z", pack: "pack-x.bin", packBytes: size, packSha256: sha(pack),
    entries: { "maps/all": [0, 100], "last/all": [size - 50, 50] },
  }));
  return { pack, index };
}

describe("kv-pack stage", () => {
  it("cuts the pack losslessly and writes the active pointer last", () => {
    const { pack, index } = sample();
    const { id, manifest, files } = stage(index, pack, 4096);
    assert.equal(files.at(-1).key, ACTIVE_KEY);
    assert.equal(files.length, 3 + 3, "3 chunks plus index, manifest and active");
    const chunks = files.filter((f) => /\/c\d+$/.test(f.key)).map((f) => f.bytes);
    assert.equal(Buffer.concat(chunks).compare(pack), 0);
    assert.deepEqual(manifest.chunks, chunks.map(sha));
    assert.equal(manifest.indexSha256.slice(0, 16), id);
    assert.equal(files[0].key, chunkKey(id, 0));
    assert.equal(JSON.parse(files.at(-1).bytes).id, id);
  });

  it("is deterministic, so a re-upload of the same export writes the same immutable keys", () => {
    const { pack, index } = sample();
    assert.deepEqual(stage(index, pack, 4096).files.map((f) => f.key), stage(index, pack, 4096).files.map((f) => f.key));
  });

  it("refuses a pack that does not match its index (size, hash, ranges)", () => {
    const { pack, index } = sample();
    const flipped = Buffer.from(pack); flipped[5] ^= 1;
    assert.throws(() => stage(index, flipped, 4096), /SHA-256/);
    assert.throws(() => stage(index, pack.subarray(0, 9000), 4096), /size/);
    const bad = JSON.parse(index.toString()); bad.entries.oops = [9990, 100];
    assert.throws(() => stage(Buffer.from(JSON.stringify(bad)), pack, 4096), /range/);
  });

  it("stays far below the free plan's write limit for the production chunk size", () => {
    const { pack, index } = sample(10_173_136);
    assert.ok(stage(index, pack).files.length < 100);
  });
});
