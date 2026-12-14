// Exercise the actual demo bundle in Chrome. No real API, cache or judge credentials.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { preview } from "vite";

const server = await preview({ preview: { host: "127.0.0.1", port: 0 }, build: { outDir: "dist-demo" } });
const base = server.resolvedUrls.local[0];
let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
  for (const [width, height] of [[1280, 800], [1440, 900], [1024, 768], [768, 1024], [390, 844]]) {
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
    assert.equal(await page.getByRole("tab", { name: /Before site hits/ }).count(), 1);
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
    await page.getByRole("heading", { name: "Repeated setups" }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Copy scouting note" }).count(), 0);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await check("brief", true);
    const briefUrl = page.url();
    const checkPanelFocus = async () => {
      await page.locator("#view-panel:focus").waitFor();
    };
    const watch = button("Watch a round");
    const box = await watch.boundingBox();
    assert.ok(box, "Watch a round has no box at " + width);
    if (width >= 1280) assert.ok(box.y >= 0 && box.y + box.height <= height, "Watch a round outside viewport at " + width);
    await watch.click();
    const castMarker = page.getByText(/^Scouted cast \(/).first();
    await castMarker.waitFor();
    await checkPanelFocus();
    const castLabel = await castMarker.innerText();
    await page.reload();
    await castMarker.waitFor();
    assert.equal(await castMarker.innerText(), castLabel);
    await page.goto(briefUrl);
    await page.getByRole("heading", { name: "Repeated setups" }).waitFor();
    await page.locator(".setup-detail summary", { hasText: "Review setup rounds" }).click();
    await page.locator(".setup-detail summary", { hasText: "Show the evidence" }).click();
    const lists = page.locator(".setup-detail");
    const setup = lists.locator(".round-review").filter({ hasText: "Rounds with this setup" });
    const chain = lists.locator(".round-review").filter({ hasText: "Planted rounds with this chain" });
    await chain.waitFor();
    for (const [target, other] of [[chain, setup], [setup, chain]]) {
      const before = await target.locator("li").count();
      const unchanged = await other.locator("li").allTextContents();
      await target.getByRole("button", { name: "See every round" }).click();
      assert.ok(await target.locator("li").count() > before);
      assert.deepEqual(await other.locator("li").allTextContents(), unchanged);
      await check("expanded rounds");
      await target.getByRole("button", { name: "Show fewer rounds" }).click();
      assert.equal(await target.locator("li").count(), before);
    }
    await chain.locator(".round-pick").first().click();
    await page.locator(".replay-tab-body").waitFor();
    await checkPanelFocus();
    const chainQuery = new URL(page.url()).searchParams;
    for (const key of ["agent", "ability", "cast"]) assert.equal(chainQuery.has(key), false);
    assert.equal(await castMarker.count(), 0);
    await page.goto(base + "?mode=mirror");
    await button("Copy scouting note").waitFor();
    await page.evaluate(() => { window.denyCopy = true; });
    await button("Copy scouting note").click();
    const fallback = page.getByRole("textbox", { name: "Scouting note text" });
    await fallback.waitFor();
    assert.match(await fallback.inputValue(), /Synthetic demo data/);
    await check("fallback");
    assert.equal(await page.getByRole("main").count(), 1);
    const guide = button("Guide");
    await guide.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    for (const key of [null, "Shift+Tab", "Tab", "Tab"]) {
      if (key) await page.keyboard.press(key);
      assert.ok(await dialog.evaluate(el => el.contains(document.activeElement)), "Guide lost focus");
    }
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.ok(await guide.evaluate(el => document.activeElement === el), "Guide did not restore focus");
    await guide.click();
    await button("Open Before site hits").click();
    await page.getByRole("tab", { name: /Before site hits/, selected: true }).waitFor();
    await checkPanelFocus();
    await page.getByRole("tabpanel", { name: /Before site hits/ }).waitFor();
    await page.goto(base + "?tab=window");
    await page.getByRole("tab", { name: /Before site hits/, selected: true }).waitFor();
    await check("research");
    await page.goto(base + "?tab=replay&series=demo-series-1&game=demo-lotus-1&round=99");
    await page.getByRole("heading", { name: "This replay link can't be opened" }).waitFor();
    assert.equal(await page.locator(".replay-tab-body").count(), 0);
    assert.equal(new URL(page.url()).searchParams.get("round"), "99");
    await check("unavailable replay");
    await page.getByRole("button", { name: /Open the synthetic example/ }).click();
    await page.locator(".replay-tab-body").waitFor();
    await checkPanelFocus();
    assert.equal(new URL(page.url()).searchParams.get("round"), "3");
    assert.deepEqual(errors, []);
    await page.close();
    console.log("Passed", width, height);
  }
} finally {
  await browser?.close();
  server.httpServer.closeAllConnections();
  server.httpServer.close();
}
