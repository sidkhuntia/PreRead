// Checks the Worker against an export made by the Python exporter. Skipped unless PREREAD_PARITY_DIR points
// at a directory with index.json, the pack, and expected.json ([{path, status, body?, code?}]); tests/test_snapshot_worker.py sets it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { resetIndexCache } from "../lib.js";
import worker from "../worker.js";
import { mockBucket } from "./mock-r2.mjs";

const dir = process.env.PREREAD_PARITY_DIR;

describe("worker parity with the exporter", { skip: !dir }, () => {
  it("answers every expected request with the same status and JSON", async () => {
    resetIndexCache();
    const index = JSON.parse(readFileSync(join(dir, "index.json"), "utf8"));
    const objects = new Map([
      ["v1/index.json", new Uint8Array(readFileSync(join(dir, "index.json")))],
      [`v1/${index.pack}`, new Uint8Array(readFileSync(join(dir, index.pack)))],
    ]);
    const env = { JUDGE_PASS: "p", SNAPSHOT: mockBucket(objects), SNAPSHOT_PREFIX: "v1/" };
    const auth = "Basic " + Buffer.from("judge:p").toString("base64");
    const expected = JSON.parse(readFileSync(join(dir, "expected.json"), "utf8"));
    assert.ok(expected.length > 100, "expected a substantial request list");
    for (const { path, status, body, code } of expected) {
      const res = await worker.fetch(new Request(`https://judge.example${path}`, { headers: { Authorization: auth } }), env);
      assert.equal(res.status, status, path);
      const got = await res.json();
      if (body !== undefined) assert.deepEqual(got, body, path);
      if (code !== undefined) assert.equal(got.detail.code, code, path);
    }
  });
});
