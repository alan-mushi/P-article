// Chromium with the extension in it, and the moves the tests make.
import { createRequire } from "node:module";
import { start } from "./server.js";
import { prepare } from "./prepare.js";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || "playwright");

export const step = (name) => console.log("ok", name);

// `sample` is for the pictures: the web fonts of the invented sites.
export async function launch(port, { sample = false, slow = 150, viewport = { width: 1200, height: 800 }, scale = 1 } = {}) {
  const dir = `/tmp/slider-chromium-${port}`;
  const server = await start(port, { sample, slow });
  // Playwright can't press a toolbar button, so the test copy gets page access in place of activeTab.
  await prepare(dir, port, { pageAccess: true });
  const context = await chromium.launchPersistentContext("", { channel: "chromium", viewport, deviceScaleFactor: scale, ...(sample && process.env.HTTPS_PROXY && { proxy: { server: process.env.HTTPS_PROXY, bypass: "127.0.0.1" }, ignoreHTTPSErrors: true }), args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`] });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  // The settings open by themselves after installing. A page opened before that would be replaced.
  for (let i = 0; i < 50 && !context.pages().some((p) => p.url().endsWith("options.html")); i++) await new Promise((r) => setTimeout(r, 100));
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && /chrome-extension/.test(m.location().url) && errors.push(m.text()));

  const strip = page.locator(".strip");
  const status = page.locator(".said");
  const has = (locator, text) => locator.filter({ hasText: text }).first().waitFor({ state: "attached" });
  const press = async () => {
    await page.bringToFront();
    await worker.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ url: "http://127.0.0.1/*" });
      chrome.action.onClicked.dispatch(tab);
    });
  };
  return {
    page, worker, errors, strip, status, has, press,
    slide: (i) => page.locator(".strip input[type=range]").fill(String(i)),
    async visit(name) {
      await page.goto(`http://127.0.0.1:${port}/${name}`);
      const before = await page.content();
      await press();
      await has(status, "The original");
      return before;
    },
    async leave() {
      await press();
      await strip.waitFor({ state: "detached" });
      return page.content();
    },
    async openOptions() {
      const options = await context.newPage();
      await options.goto(`chrome-extension://${new URL(worker.url()).host}/options.html`);
      return options;
    },
    // The article's text as the reader sees it
    visible: (selector = "p, h2, li") => page.evaluate((selector) => [...document.querySelectorAll(`article :is(${selector}), .body :is(${selector})`)].filter((n) => n.checkVisibility() && n.textContent.trim() && !n.closest("ul ul")).map((n) => n.textContent.trim()), selector),
    async close() {
      await context.close();
      server.close();
    },
  };
}
