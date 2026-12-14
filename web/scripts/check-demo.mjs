// Exercise the actual demo bundle in Chrome. No real API, cache or judge credentials.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { preview } from "vite";

const server = await preview({ preview: { host: "127.0.0.1", port: 0 }, build: { outDir: "dist-demo" } });
const base = server.resolvedUrls.local[0];
let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
  for (const [width, height] of [[1280, 800], [1440, 900], [390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("request", req => {
      if (new URL(req.url()).pathname.startsWith("/api/")) errors.push("Demo requested a match API");
    });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { value: {
        async writeText(value) {
          if (window.denyCopy) throw new Error("Clipboard unavailable");
          window.copied = value;
        },
      } });
    });
    const button = name => page.getByRole("button", { name, exact: true }).first();
    const check = async (name, capture = false) => {
      await page.evaluate(() => document.fonts.ready);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + " overflow at " + width);
      if (capture && width === 1280 && process.argv.includes("--screens")) {
        await page.screenshot({ path: "../docs/screens/" + name + ".png", animations: "disabled" });
      }
    };
    await page.goto(base + "?mode=mirror");
    await button("Copy scouting note").waitFor();
    await page.reload();
    await button("Copy scouting note").waitFor();
    assert.match(await page.locator("body").innerText(), /18 of 36/);
    assert.equal(await page.getByRole("tab", { name: /Before site hits/ }).count(), 0);
    await check("mirror", true);
    await button("Copy scouting note").click();
    await page.waitForFunction(() => !!window.copied);
    const note = await page.evaluate(() => window.copied);
    assert.match(note, /Synthetic demo data/);
    assert.match(note, /6 of 12/);
    assert.doesNotMatch(note, /demo-lotus|https?:|demo-series/);
    await button("View supporting rounds").click();
    const picks = page.locator(".round-review").first();
    await picks.waitFor();
    await picks.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await check("rounds", true);
    await button("Hide supporting rounds").click();
    const evidence = page.locator(".finding-more summary").first();
    await evidence.click();
    await evidence.evaluate(el => el.scrollIntoView({ block: "start", behavior: "instant" }));
    await check("evidence", true);
    await button("Scout opponent").click();
    await page.getByRole("tab", { name: "Brief" }).waitFor();
    await button("Copy scouting note").waitFor();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await check("brief", true);
    await page.evaluate(() => { window.denyCopy = true; });
    await button("Copy scouting note").click();
    const fallback = page.getByRole("textbox", { name: "Scouting note text" });
    await fallback.waitFor();
    assert.match(await fallback.inputValue(), /Rivals/);
    await check("fallback");
    await page.getByRole("button", { name: /Guide/i }).first().click();
    await button("Open Before site hits").click();
    await page.locator(".research-bar").waitFor();
    await page.goto(base + "?tab=window");
    await page.locator(".research-bar").waitFor();
    await check("research");
    assert.deepEqual(errors, []);
    await page.close();
    console.log("Passed", width, height);
  }
} finally {
  await browser?.close();
  server.httpServer.closeAllConnections();
  server.httpServer.close();
}
