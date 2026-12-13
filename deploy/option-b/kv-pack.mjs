#!/usr/bin/env node
// Stage the exported snapshot for Workers KV (layout in kv-layout.js). Reads only EXPORT_DIR (index.json and
// the pack) and writes only OUT_DIR. Nothing is uploaded here; upload.sh does that.
//
//   node kv-pack.mjs prepare EXPORT_DIR OUT_DIR [--chunk-size BYTES]
//
// OUT_DIR gets: manifest.json, index.json, c0 ... cN (the pack, cut losslessly), active.json, and plan.tsv
// ("kv key<TAB>staged file<TAB>bytes", the pack and index first, active.json last).
// Before it writes anything it checks the pack against index.json (size, SHA-256, every entry range) and, after
// cutting, re-joins the chunks and checks that the bytes are identical.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ACTIVE_KEY, CHUNK_SIZE, ID_PATTERN, KV_LAYOUT_VERSION, chunkKey, indexKey, manifestKey } from "./kv-layout.js";

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const MAX_PACK_BYTES = 60_000_000; // same cap as selection.toml max_total_mb
export const FREE_WRITES_PER_DAY = 1000;

/** Pure function: returns { id, files: [{ key, name, bytes }] } where `files` are in upload order, active pointer last. */
export function stage(indexBytes, packBytes, chunkSize = CHUNK_SIZE) {
  const index = JSON.parse(new TextDecoder().decode(indexBytes));
  if (index.version !== 1 || typeof index.entries !== "object" || index.entries === null) throw new Error("index.json is not a version 1 snapshot index");
  if (packBytes.length !== index.packBytes) throw new Error("pack size does not match index.json");
  if (sha256(packBytes) !== index.packSha256) throw new Error("pack SHA-256 does not match index.json");
  if (packBytes.length > MAX_PACK_BYTES) throw new Error(`pack is above ${MAX_PACK_BYTES} bytes`);
  for (const [key, range] of Object.entries(index.entries)) {
    const [offset, length] = range;
    if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || offset < 0 || length <= 0 || offset + length > packBytes.length) {
      throw new Error(`entry ${key}: range outside the pack`);
    }
  }
  const indexSha256 = sha256(indexBytes);
  const id = indexSha256.slice(0, 16);
  if (!ID_PATTERN.test(id)) throw new Error("bad snapshot id");

  const chunks = [];
  for (let at = 0, n = 0; at < packBytes.length; at += chunkSize, n++) chunks.push(packBytes.subarray(at, at + chunkSize));
  if (Buffer.concat(chunks).compare(packBytes) !== 0) throw new Error("chunking was not lossless");

  const manifest = {
    version: KV_LAYOUT_VERSION, id, generatedAt: index.generatedAt ?? null, packName: index.pack,
    packBytes: packBytes.length, packSha256: index.packSha256, indexSha256, chunkSize, chunks: chunks.map(sha256),
  };
  const enc = (v) => Buffer.from(JSON.stringify(v));
  const files = [
    ...chunks.map((bytes, n) => ({ key: chunkKey(id, n), name: `c${n}`, bytes: Buffer.from(bytes) })),
    { key: indexKey(id), name: "index.json", bytes: Buffer.from(indexBytes) },
    { key: manifestKey(id), name: "manifest.json", bytes: enc(manifest) },
    { key: ACTIVE_KEY, name: "active.json", bytes: enc({ version: KV_LAYOUT_VERSION, id }) },
  ];
  return { id, manifest, files };
}

function main(argv) {
  const [cmd, exportDir, outDir, ...rest] = argv;
  if (cmd !== "prepare" || !exportDir || !outDir) {
    console.error("usage: node kv-pack.mjs prepare EXPORT_DIR OUT_DIR [--chunk-size BYTES]");
    process.exit(2);
  }
  const i = rest.indexOf("--chunk-size");
  const chunkSize = i >= 0 ? Number(rest[i + 1]) : CHUNK_SIZE;
  const indexBytes = readFileSync(join(exportDir, "index.json"));
  const packName = JSON.parse(indexBytes.toString("utf8")).pack;
  if (typeof packName !== "string" || /[\\/]/.test(packName)) throw new Error("index.json names an unsafe pack file");
  const { id, files } = stage(indexBytes, readFileSync(join(exportDir, packName)), chunkSize);
  mkdirSync(outDir, { recursive: true });
  for (const f of files) writeFileSync(join(outDir, f.name), f.bytes);
  writeFileSync(join(outDir, "plan.tsv"), files.map((f) => `${f.key}\t${join(outDir, f.name)}\t${f.bytes.length}`).join("\n") + "\n");
  const total = files.reduce((n, f) => n + f.bytes.length, 0);
  if (files.length > FREE_WRITES_PER_DAY * 0.9) throw new Error(`${files.length} writes would approach the free daily limit of ${FREE_WRITES_PER_DAY}`);
  console.log(`prepared snapshot ${id}: ${files.length} KV writes (${files.length - 3} chunks), ${total} bytes`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try { main(process.argv.slice(2)); } catch (err) { console.error("error:", err.message); process.exit(1); }
}
