// Films the real extension in Chromium, with prepared answers in place of a model.
// PLAYWRIGHT=... node demo/record.js && python3 demo/gif.py   writes docs/*.gif and docs/settings.png
import { mkdir, rm, writeFile } from "node:fs/promises";
import { launch } from "../test/browser/launch.js";

const FRAMES = "artifacts/frames";
await rm(FRAMES, { recursive: true, force: true });
await mkdir("docs", { recursive: true });

async function film(name, port, { site, size = [820, 620], waits = 3600, scale = 1 }, scene) {
  await mkdir(`${FRAMES}/${name}`, { recursive: true });
  const [width, height] = size;
  const browser = await launch(port, { sample: true, slow: waits, viewport: { width, height }, scale });
  const { page, worker } = browser;
  try {
    await worker.evaluate(() => chrome.storage.local.set({ anthropicKey: "sk-ant-sample-key", wpm: 190 }));
    await browser.visit(site);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);

    const frames = [];
    let mouse = [width * 0.7, height * 0.72];
    let clip = { x: 0, y: 0, width, height };
    const cam = {
      ...browser,
      // Films only this part of the window from here on.
      crop: (part) => (clip = { ...clip, ...part }),
      // One picture, shown for `ms`. The cursor is drawn in afterwards by gif.py.
      async shot(ms, down = false) {
        const file = `${name}/${String(frames.length).padStart(3, "0")}.png`;
        await page.screenshot({ path: `${FRAMES}/${file}`, clip });
        frames.push({ file, ms, scale, mouse: [mouse[0] - clip.x, mouse[1] - clip.y], down });
      },
      async move(x, y, { steps = 6, down = false } = {}) {
        const [x0, y0] = mouse;
        for (let i = 1; i <= steps; i++) {
          const t = i / steps, ease = t * t * (3 - 2 * t);
          mouse = [x0 + (x - x0) * ease, y0 + (y - y0) * ease];
          await page.mouse.move(...mouse);
          await cam.shot(50, down);
        }
      },
      async to(locator, options = {}) {
        const box = await locator.boundingBox();
        await cam.move(box.x + (options.x ?? box.width / 2), box.y + (options.y ?? box.height / 2), options);
      },
      async click() {
        await page.mouse.down();
        await cam.shot(120, true);
        await page.mouse.up();
        await cam.shot(80);
      },
      // Films in real time.
      async live(ms, done) {
        const start = Date.now();
        for (let last = start; last - start < ms && !(done && (await done.count())); ) {
          await cam.shot(0);
          const now = Date.now();
          frames.at(-1).ms = now - last;
          last = now;
        }
      },
      // Puts the cursor on a stop without filming the way there.
      async park(stop) {
        const { x, y, width, height } = await page.locator(".strip input[type=range]").boundingBox();
        mouse = [x + 6 + (stop / 4) * (width - 12), y + height / 2];
        await page.mouse.move(...mouse);
      },
      async drag(stop) {
        const range = page.locator(".strip input[type=range]");
        const { x, y, width, height } = await range.boundingBox();
        const at = (i) => x + 6 + (i / 4) * (width - 12);
        const now = Number(await range.inputValue());
        await cam.move(at(now), y + height / 2);
        await page.mouse.down();
        await cam.shot(150, true);
        await cam.move(at(stop), y + height / 2, { steps: 5, down: true });
        await page.mouse.up();
      },
      says: (text) => page.locator(".said", { hasText: text }),
    };
    await scene(cam);
    await writeFile(`${FRAMES}/${name}.json`, JSON.stringify(frames));
    console.log(name, frames.length, "frames");
  } finally {
    await browser.close();
  }
}

// Slides to a stop, films the wait until the new text is there, and holds on it.
async function slideTo(cam, stop, text, hold) {
  await cam.drag(stop);
  await cam.live(9000, cam.says(text));
  await cam.live(300);
  await cam.shot(hold);
}

const scenes = {
  // The strip under the README's title: the slider and a few lines, nothing else.
  hero: [{ site: "post", size: [820, 300], waits: 1500, scale: 2 }, async (cam) => {
    const { page } = cam;
    await page.locator("nav").evaluate((nav) => (nav.style.visibility = "hidden"));
    await page.locator(".strip").evaluate((n) => scrollBy(0, n.getBoundingClientRect().top - 12));
    cam.crop({ height: 236 });
    // The text fades out at the lower edge instead of being cut through.
    await page.evaluate(() => {
      const fade = document.body.appendChild(document.createElement("div"));
      fade.style.cssText = `position:fixed;left:0;right:0;top:186px;height:50px;background:linear-gradient(#fff0,#fff)`;
    });
    await cam.park(4);
    await cam.shot(1300);
    await slideTo(cam, 0, "sec, from", 2000);
    await slideTo(cam, 2, "4 min, from", 1700);
    await slideTo(cam, 4, "The original", 700);
  }],
  slider: [{ site: "post", waits: 2300 }, async (cam) => {
    await cam.page.evaluate(() => scrollBy(0, 330));
    await cam.live(200);
    await cam.shot(1100);
    await slideTo(cam, 2, "4 min, from", 1500);
    await slideTo(cam, 0, "sec, from", 1900);
    await slideTo(cam, 4, "The original", 1300);
  }],
  dark: [{ site: "volt" }, async (cam) => {
    await cam.shot(1000);
    await slideTo(cam, 2, "4 min, from", 1800);
    await slideTo(cam, 4, "The original", 900);
  }],
  include: [{ site: "post", size: [820, 760], waits: 1300 }, async (cam) => {
    await cam.slide(3);
    await cam.says("8 min, from").waitFor();
    await cam.page.waitForTimeout(1800);
    await cam.page.evaluate(() => scrollBy(0, 470));
    await cam.live(200);
    await cam.shot(800);
    await cam.to(cam.page.locator(".strip-toggle"));
    await cam.click();
    await cam.shot(1000);
    const topic = cam.page.locator(".strip-topics label").first();
    await cam.to(topic, { x: 90 });
    await cam.click();
    await cam.live(6400);
    await cam.shot(700);
    await cam.click();
    await cam.live(4800);
    await cam.shot(1100);
  }],
  settings: [{ site: "post", size: [640, 900], waits: 0 }, async (cam) => {
    await cam.worker.evaluate(() => chrome.storage.local.set({ start: 5, instructions: "Keep the author's jokes. Always give figures with their source.", known: ["How a lithium-ion battery works", "What a charge cycle is", "How inflation works"] }));
    const options = await cam.openOptions();
    await options.waitForTimeout(300);
    await options.screenshot({ path: "docs/settings.png", fullPage: true });
  }],
};

const only = process.argv.slice(2);
const names = only.length ? only : Object.keys(scenes);
const results = await Promise.allSettled(names.map((name, i) => film(name, 8960 + i, ...scenes[name])));
for (const [i, r] of results.entries()) if (r.status === "rejected") console.error(names[i], r.reason.message);
process.exitCode = results.some((r) => r.status === "rejected") ? 1 : 0;
