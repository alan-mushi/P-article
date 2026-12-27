// Presses the real toolbar action, so this also proves activeTab is all the extension needs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { Builder, By, until } from "selenium-webdriver";
import firefox from "selenium-webdriver/firefox.js";
import { requests, start } from "./server.js";
import { prepare } from "./prepare.js";

const port = 8932;
const dir = "/tmp/slider-firefox";
const server = await start(port, { slow: 300 });
await prepare(dir, port);
execFileSync("npx", ["web-ext", "build", "-s", dir, "-a", "/tmp/slider-xpi", "-n", "slider.zip", "-o"], { stdio: "ignore" });

const options = new firefox.Options().addArguments("-headless", "--width=1200", "--height=900");
if (process.env.FIREFOX) options.setBinary(process.env.FIREFOX);
const driver = await new Builder().forBrowser("firefox").setFirefoxOptions(options).setFirefoxService(new firefox.ServiceBuilder(process.env.GECKODRIVER).addArguments("--allow-system-access")).build();
const step = (name) => console.log("ok", name);
try {
  await driver.installAddon("/tmp/slider-xpi/slider.zip", true);
  await driver.sleep(1200);
  const inBrowser = async (script, ...args) => {
    await driver.setContext(firefox.Context.CHROME);
    try {
      return await driver.executeScript(script, ...args);
    } finally {
      await driver.setContext(firefox.Context.CONTENT);
    }
  };
  const base = await inBrowser(`return WebExtensionPolicy.getByID("article-slider@local.extension").getURL("");`);
  const press = () => inBrowser(`
    const { ExtensionParent } = ChromeUtils.importESModule("resource://gre/modules/ExtensionParent.sys.mjs");
    const extension = WebExtensionPolicy.getByID("article-slider@local.extension").extension;
    ExtensionParent.apiManager.global.browserActionFor(extension).triggerAction(Services.wm.getMostRecentWindow("navigator:browser"));`);
  // Runs in the page, with `strip` as the inside of the slider.
  const look = (body, ...args) => driver.executeScript(`const strip = [...document.querySelectorAll("[data-article-slider-host]")].map((n) => n.shadowRoot).find((n) => n?.querySelector(".strip")); ${body}`, ...args);
  const has = (css, text) => driver.wait(async () => (await look("return strip?.querySelector(arguments[0])?.textContent || ''", css)).includes(text), 8000, `${css} never said: ${text}`);
  const slide = (i) => look("const s = strip.querySelector('input[type=range]'); s.value = arguments[0]; s.dispatchEvent(new Event('input'))", i);
  const click = (css, i = 0) => look("strip.querySelectorAll(arguments[0])[arguments[1]].click()", css, i);
  const count = (state) => look(`return document.querySelectorAll("[data-article-slider=${state}]").length`);

  const main = await driver.getWindowHandle();
  await driver.switchTo().newWindow("tab");
  await driver.get(`${base}options.html`);
  await (await driver.wait(until.elementLocated(By.css('[name="anthropicKey"]')), 8000)).sendKeys("sk-test");
  const wpm = await driver.findElement(By.css('[name="wpm"]'));
  await wpm.clear();
  await wpm.sendKeys("190");
  await driver.executeScript("document.querySelector('#form > button').click()");
  await driver.wait(async () => (await driver.executeScript("return document.querySelector('#result').textContent")).includes("the connection works"), 8000);
  step("settings save and test the key");
  await driver.close();
  await driver.switchTo().window(main);

  await driver.get(`http://127.0.0.1:${port}/article`);
  const before = await driver.getPageSource();
  await press();
  await has(".said", "The original, 16 min");
  assert.equal(await look("return getComputedStyle(strip.querySelector('.strip')).borderRadius"), "10px");
  step("the toolbar button puts the slider in a page with a strict CSP");

  await slide(2);
  await driver.wait(async () => (await count("wait")) > 0, 4000, "the text never dimmed");
  assert.equal(await look("return document.querySelectorAll('canvas').length"), 1);
  await has(".said", "4 min, from an original of 16 min");
  assert.equal((await count("wait")) + (await look("return document.querySelectorAll('canvas').length")), 0);
  await slide(3);
  await has(".said", "8 min, from an original of 16 min");
  step("the pen writes while the text is being shortened");

  await click(".strip-toggle");
  await has(".strip-topics", "How a lithium-ion battery works");
  for (const i of [0, 1, 2, 3]) await click(".strip-topics input", i);
  await has(".strip-stop.on", "6 min");
  for (const i of [0, 1, 2, 3]) await click(".strip-topics input", i);
  await has(".strip-stop.on", "8 min");
  step("topics shorten the read and bring it back");

  await click(".strip-topics input");
  await has(".strip-note", "taken out");
  assert.ok((await count("going")) > 0);
  await driver.sleep(3200);
  assert.equal(await count("going"), 0);
  step("the text that leaves is shown, then closes up");

  await click(".strip-topics input");
  await slide(4);
  await has(".said", "The original");
  await click(".strip-toggle");
  const heading = "[...document.querySelectorAll('h2')].find((h) => h.textContent.startsWith('Is fast')).getBoundingClientRect().top";
  await driver.executeScript(`scrollBy(0, ${heading} - 62)`);
  await driver.sleep(300);
  assert.equal(Math.round(await look("return strip.querySelector('.strip').getBoundingClientRect().top")), 6);
  const top = await driver.executeScript(`return ${heading}`);
  await slide(2);
  await has(".said", "4 min");
  await slide(4);
  await has(".said", "The original");
  assert.equal(await driver.executeScript(`return ${heading}`), top);
  step("the slider stays at the top, and moving it keeps the place");
  assert.equal(requests.at(-1).body.model, "claude-opus-5-6");

  await press();
  await driver.wait(async () => !(await driver.findElements(By.css("[data-article-slider-host]"))).length, 4000);
  assert.equal(await driver.getPageSource(), before);
  step("pressing again leaves the page exactly as it was");

  await driver.get(`http://127.0.0.1:${port}/volt`);
  await press();
  await has(".said", "The original");
  await slide(2);
  await has(".said", "4 min");
  assert.ok(await look("return strip.querySelector('.strip').classList.contains('dark')"));
  writeFileSync("artifacts/firefox.png", await driver.takeScreenshot(), "base64");
  step("dark on a dark website");
} finally {
  await driver.quit();
  server.close();
}
