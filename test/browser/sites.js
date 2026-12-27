// The slider on websites that are built in very different ways.
import assert from "node:assert/strict";
import { launch, step } from "./launch.js";

const browser = await launch(8933, { slow: 500 });
const { page, worker, errors, strip, status, has, slide, visit, leave, visible } = browser;
// The first text below the strip, and how far below
const reading = () =>
  page.evaluate(() => {
    const strip = document.querySelector("[data-article-slider-host]").shadowRoot.querySelector(".strip").getBoundingClientRect().bottom;
    const all = [...document.querySelectorAll("article p, article h2, article li, .body p, .body h2, .body li")].filter((n) => n.checkVisibility() && n.getBoundingClientRect().bottom > strip + 14);
    return { text: all[0].textContent.trim(), gap: Math.round(all[0].getBoundingClientRect().top - strip), next: all.slice(1, 3).map((n) => n.textContent.trim()).join(" ") };
  });
const scrollTo = (text, y) => page.locator("h2, b", { hasText: text }).first().evaluate((h, y) => {
  let up = h.parentElement;
  while (up && !(/auto|scroll/.test(getComputedStyle(up).overflowY) && up.scrollHeight > up.clientHeight)) up = up.parentElement;
  (up ?? window).scrollBy(0, h.getBoundingClientRect().top - y);
}, y);

try {
  await worker.evaluate(() => chrome.storage.local.set({ anthropicKey: "sk-test", wpm: 190 }));
  for (const [name, dark, under] of [["post", false, 41], ["volt", true, 0], ["odd", false, 0], ["breaks", false, 0], ["app", false, 56]]) {
    // The articles are the same, and what the model wrote for one would be reused for the next.
    await worker.evaluate(() => chrome.storage.local.set({ results: {} }));
    const before = await visit(name);
    const styleOf = (text) => page.evaluate((text) => {
      const all = [...document.querySelectorAll("article *, .body *, td *")].filter((n) => n.checkVisibility() && !n.closest("[data-article-slider-host]") && n.textContent.trim().startsWith(text) && !n.children.length);
      const { fontFamily, fontSize, lineHeight, color } = getComputedStyle(all[0]);
      const box = all[0].closest("p, span").getBoundingClientRect();
      return { fontFamily, fontSize, lineHeight, color, left: Math.round(box.left) };
    }, text);
    const theirs = name === "breaks" ? null : await styleOf("My phone died");
    assert.equal(await strip.evaluate((n) => n.classList.contains("dark")), dark);
    if (theirs) assert.equal(Math.round((await strip.boundingBox()).x), theirs.left, `${name}: in line with the text`);

    if (name === "volt") assert.ok((await page.locator(".by").boundingBox()).y < (await strip.boundingBox()).y, "below the author's name");

    await scrollTo("Is fast charging the villain?", under + 62);
    await page.waitForTimeout(250);
    const top = (await strip.boundingBox()).y;
    assert.equal(Math.round(top), under + 6, `${name}: held at the top`);
    if (name !== "breaks") {
      const place = await reading();
      assert.match(place.text, /Is fast charging/);
      await slide(3);
      await page.locator("[data-article-slider=wait]").first().waitFor();
      await has(status, "8 min, from");
      assert.match((await reading()).text, /Is fast|fast charg/i, `${name}: same section after the cut`);
      await slide(2);
      await has(status, "4 min, from");
      await page.waitForTimeout(100);
      const short = await reading();
      assert.ok(short.gap > -400 && short.gap < 200 && /charging|heat|fast/i.test(short.text + short.next), `${name}: ${JSON.stringify(short)}`);
      const mine = await styleOf((await visible("p"))[0].slice(0, 30));
      assert.deepEqual(mine, theirs, `${name}: new text looks like the site's`);
      assert.equal(await page.locator("[data-article-slider=wait]").count(), 0);
      await slide(4);
      await has(status, "The original");
      await page.waitForTimeout(100);
      assert.deepEqual(await reading(), place, `${name}: back where they started`);
    } else {
      await slide(0);
      await has(status, "from an original");
    }
    await slide(2);
    await has(status, "4 min, from");
    await page.evaluate(() => (document.querySelector("#scroll") ?? document.scrollingElement).scrollTo(0, 0));
    await page.waitForTimeout(400);
    await page.screenshot({ path: `artifacts/chromium-${name}.png` });
    assert.equal(await leave(), before, `${name}: as it was`);
    step(`${name}: in line, held at the top, same place, same look, and leaves nothing behind`);
  }
  assert.deepEqual(errors, []);
} catch (error) {
  await page.screenshot({ path: "artifacts/failed.png" });
  throw error;
} finally {
  await browser.close();
}
