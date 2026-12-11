// Cloudflare Worker for judge.preread.sidkhuntia.in: forwards to the Hugging Face Space.
// The app itself enforces the judge password; the Worker only proxies and shows a wake-up page.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    url.hostname = env.SPACE_HOST; // e.g. owner-preread-judge.hf.space
    url.protocol = "https:";
    url.port = "";
    try {
      const upstream = await fetch(new Request(url, request), { cf: { cacheEverything: false } });
      if (upstream.status < 500) return upstream;
    } catch (_) {}
    return new Response(
      "<!doctype html><meta charset=utf-8><meta http-equiv=refresh content=15><title>PreRead</title>" +
        "<p style='font:16px system-ui;margin:3rem auto;max-width:32rem'>The demo server is waking up. This page reloads in 15 seconds.</p>",
      { status: 503, headers: { "content-type": "text/html" } }
    );
  },
};
