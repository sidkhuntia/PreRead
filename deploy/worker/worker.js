// Cloudflare Worker for judge.preread.sidkhuntia.in.
// 1. Enforces HTTP Basic Auth (secrets JUDGE_USER, JUDGE_PASS) so the Space never sees anonymous traffic.
// 2. Forwards to a PRIVATE Hugging Face Space, adding the read token (secret HF_TOKEN) so the derived
//    data inside the Space repo is never public.
// 3. Shows a wake-up page while a sleeping Space starts.
// Secrets are set with `wrangler secret put`; none are committed.

async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return new Uint8Array(buf);
}

async function credsOk(header, env) {
  if (!env.JUDGE_PASS || !header || !header.startsWith("Basic ")) return false;
  let given;
  try {
    given = atob(header.slice(6));
  } catch (_) {
    return false;
  }
  const want = `${env.JUDGE_USER || "judge"}:${env.JUDGE_PASS}`;
  const [a, b] = await Promise.all([sha256(given), sha256(want)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export default {
  async fetch(request, env) {
    if (!(await credsOk(request.headers.get("Authorization"), env))) {
      return new Response("Judges only.", {
        status: 401,
        headers: { "WWW-Authenticate": 'Basic realm="PreRead judges", charset="UTF-8"' },
      });
    }
    const url = new URL(request.url);
    url.hostname = env.SPACE_HOST; // e.g. owner-preread-judge.hf.space
    url.protocol = "https:";
    url.port = "";
    const headers = new Headers(request.headers);
    headers.delete("Authorization");
    if (env.HF_TOKEN) headers.set("Authorization", `Bearer ${env.HF_TOKEN}`);
    try {
      const upstream = await fetch(new Request(url, { method: request.method, headers, body: request.body }), {
        cf: { cacheEverything: false },
      });
      if (upstream.status < 500) return upstream;
    } catch (_) {}
    return new Response(
      "<!doctype html><meta charset=utf-8><meta http-equiv=refresh content=15><title>PreRead</title>" +
        "<p style='font:16px system-ui;margin:3rem auto;max-width:32rem'>The demo server is waking up. This page reloads in 15 seconds.</p>",
      { status: 503, headers: { "content-type": "text/html" } }
    );
  },
};
