import assert from "node:assert/strict";
import { launch, step } from "./launch.js";
import { requests } from "./server.js";

const browser = await launch(8931);
const { page, worker, errors, strip, status, has, press, slide, visit, leave, openOptions, visible } = browser;
const selected = page.locator(".strip-stop.on");
const note = page.locator(".strip-note");
const boxes = page.locator(".strip-topics input");
const topics = () => page.locator(".strip-toggle").click();
try {
  const original = await visit("article");
  await has(status, "The original, 13 min");
  assert.deepEqual(await page.locator(".strip-stop").allInnerTexts(), ["Key points", "3 min", "6 min", "13 min original"]);
  await page.waitForTimeout(600);
  assert.equal(requests.length, 0);
  assert.ok((await strip.boundingBox()).height <= 34, "one slim line");
  assert.equal(await strip.evaluate((n) => getComputedStyle(n).borderRadius), "10px", "it has its look under a strict CSP");
  const whole = await visible();
  step("sits above the text of a page with a strict CSP, on the original, and sends nothing");

  await slide(2);
  await has(page.locator(".strip-message"), "add your API key");
  assert.deepEqual(await visible(), whole);
  step("asks for a key, and leaves the text alone");

  let options = await openOptions();
  await options.fill('[name="anthropicKey"]', "wrong");
  await options.click("#form > button");
  await has(options.locator("#result"), "The API key was refused");
  await options.fill('[name="anthropicKey"]', "sk-test");
  await options.fill('[name="wpm"]', "190");
  await options.fill('[name="instructions"]', "Keep the jokes.");
  await options.click("#form > button");
  await has(options.locator("#result"), "the connection works");
  await options.close();
  await page.bringToFront();
  await has(status, "The original, 16 min");
  assert.ok(await page.locator(".strip-message").isHidden());
  step("settings save and test the key, and the page takes them over");

  await slide(3);
  await has(status, "8 min, from an original of 16 min");
  assert.match(requests.find((r) => /This is a cut/.test(JSON.stringify(r.body))).body.messages[0].content[1].text, /Keep the jokes\./);
  const cut = await visible();
  assert.ok(cut.length < whole.length && cut.every((t) => whole.includes(t)), "the author's own paragraphs");
  step("the model kept everything, the extension still cut it to 8 min, with the reader's instructions sent");

  await topics();
  await has(page.locator(".strip-topics li"), "How a lithium-ion battery works");
  assert.equal(await page.locator(".strip-topics input:checked").count(), 6);
  for (const i of [0, 1, 2, 3]) await page.locator(".strip-topics label").nth(i).click();
  await has(selected, "6 min");
  await has(status, "6 min, from an original of 16 min");
  const spent = requests.length;
  for (const i of [0, 1, 2, 3]) await boxes.nth(i).click();
  await has(selected, "8 min");
  assert.equal(requests.length, spent);
  await page.waitForTimeout(3800);
  assert.deepEqual(await visible(), cut);
  step("unticking four topics turns 8 min into 6, ticking them turns it back for free");

  const inView = (state) => page.locator(`[data-article-slider=${state}]`).evaluateAll((l) => l.some((n) => n.getBoundingClientRect().bottom > 120 && n.getBoundingClientRect().top < innerHeight));
  const count = (state) => page.locator(`[data-article-slider=${state}]`).count();
  await boxes.first().click();
  await has(note, "taken out");
  assert.ok((await count("going")) > 0);
  await page.waitForTimeout(700);
  assert.ok(await inView("going"), "what leaves is on screen");
  await page.waitForTimeout(2200);
  assert.equal(await count("going"), 0);
  assert.ok((await visible()).length < cut.length);
  await boxes.first().click();
  await has(note, "put back");
  await page.waitForTimeout(700);
  assert.ok(await inView("coming"), "what arrives is on screen");
  await page.waitForTimeout(3800);
  assert.equal((await count("coming")) + (await count("settling")), 0);
  assert.deepEqual(await visible(), cut);
  step("unticking a topic shows the text that leaves, ticking it shows the text that returns");

  await slide(0);
  await page.locator("ul[data-article-slider-made] li").first().waitFor();
  const points = await visible();
  await boxes.nth(3).click();
  await has(note, "point");
  await page.waitForTimeout(3800);
  assert.notDeepEqual(await visible(), points);
  await boxes.nth(3).click();
  await has(note, "put back");
  await page.waitForTimeout(3800);
  assert.deepEqual((await visible()).sort(), points.sort());
  step("the same with key points");

  await boxes.first().click();
  await boxes.nth(1).click();
  await page.waitForTimeout(300);
  options = await openOptions();
  assert.deepEqual(await options.locator("#known li").evaluateAll((l) => l.map((n) => n.firstChild.data)), ["How a lithium-ion battery works", "What a charge cycle is"]);
  await options.selectOption('[name="startAt"]', "minutes");
  await options.fill('[name="minutes"]', "5");
  await options.click("#form > button");
  await has(options.locator("#result"), "the connection works");
  await options.locator("#known button").first().click();
  await options.fill('[name="topic"]', "What voltage is");
  await options.click("#add button");
  await has(options.locator("#known li"), "What voltage is");
  await options.close();
  await page.bringToFront();
  assert.equal(await leave(), original, "nothing is left behind");
  await press();
  await has(status, "4 min, from");
  await topics();
  await has(page.locator(".strip-topics li"), "What a charge cycle is");
  assert.deepEqual(await boxes.evaluateAll((l) => l.map((b) => b.checked)), [true, false, true, true, true, true]);
  await topics();
  step("known topics are remembered and editable in settings, and articles open where the reader prefers");

  const sent = requests.at(-1);
  assert.equal(sent.headers["anthropic-dangerous-direct-browser-access"], "true");
  assert.equal(sent.body.model, "claude-opus-5-6");
  assert.equal(sent.body.messages[0].content[0].cache_control.type, "ephemeral");
  assert.equal(await leave(), original);
  step("pressing the button again leaves the page exactly as it was");
  await worker.evaluate(() => chrome.storage.local.set({ start: "original" }));

  await page.goto(`http://127.0.0.1:8931/empty`);
  await press();
  await has(page.locator(".strip-message"), "No article was found");
  await page.getByRole("button", { name: "Close" }).click();
  await strip.waitFor({ state: "detached" });
  step("says so when there is no article");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
