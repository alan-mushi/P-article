import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { countWords, formatTime, startIndex, stopsFor } from "../../src/levels.js";
import { balancePlan, parsePlan, planWords, visibleBlocks } from "../../src/plan.js";
import { toBlocks } from "../../src/blocks.js";
import { markdown, takeSources } from "../../src/markdown.js";
import { closestSource } from "../../src/view.js";
import { compare } from "../../src/changes.js";
import { resize } from "../../src/resize.js";
import { taskText } from "../../src/prompts.js";

const words = (n) => Array(n).fill("word").join(" ");
const block = (id, n, extra = {}) => ({ id, kind: "text", text: words(n), words: n, ...extra });
const ids = (stops) => stops.map((s) => s.id);
const dom = (html) => new JSDOM(`<body>${html}</body>`).window.document;

const labels = (minutes) => stopsFor(minutes * 200, 200).map((s) => s.label);

test("stops follow the article's length, each about half the next", () => {
  assert.deepEqual(labels(0.4), ["25 sec"]);
  assert.deepEqual(labels(3), ["Key points", "3 min"]);
  assert.deepEqual(labels(4), ["Key points", "2 min", "4 min"]);
  assert.deepEqual(labels(12), ["Key points", "3 min", "6 min", "12 min"]);
  assert.deepEqual(labels(30), ["Key points", "4 min", "8 min", "15 min", "30 min"]);
});

test("the starting stop follows the preference", () => {
  const start = (minutes, wish) => labels(minutes)[startIndex(stopsFor(minutes * 200, 200), wish)];
  assert.equal(start(30, "original"), "30 min");
  assert.equal(start(30, "points"), "Key points");
  assert.equal(start(30, 5), "4 min");
  assert.equal(start(3, 10), "3 min", "a short article opens as the original");
  assert.equal(start(0.4, "points"), "25 sec");
});

test("known passages shorten the read and are not replaced", () => {
  const blocks = Array.from({ length: 10 }, (_, i) => block(i, 100));
  const lines = (verb) => blocks.map((b) => `${b.id} ${b.id < 2 ? verb : "keep"} ${b.id < 5 ? 9 : 3}`).join("\n");
  const words = (verb) => planWords(balancePlan(parsePlan(lines(verb), blocks), blocks, { min: 400, max: 500 }), blocks);
  assert.equal(words("keep"), 500);
  assert.equal(words("known"), 300);
});

test("passage numbers are taken out of the text and used to keep the place", () => {
  const doc = dom("");
  const box = doc.createElement("div");
  box.append(takeSources(markdown("[4] One.\n\n- [12] Two\n\nThree [5].\n\n[1", doc)));
  assert.equal(box.innerHTML, '<p data-source="4">One.</p><ul><li data-source="12">Two</li></ul><p>Three [5].</p><p></p>');
  assert.equal(closestSource([1, 4, 9], 4), 4);
  assert.equal(closestSource([1, 4, 9], 8), 4);
  assert.equal(closestSource([6, 9], 2), 6);
});

test("words and times", () => {
  assert.equal(countWords("L'été, c'est 3 mots — non ?"), 5);
  assert.equal(countWords("日本語の文章です"), 4);
  assert.equal(formatTime(119, 238), "30 sec");
  assert.equal(formatTime(1190, 238), "5 min");
});

test("plan lines are parsed, including ranges and useless condensing", () => {
  const blocks = [block(0, 10), block(1, 10), block(2, 10), block(3, 10)];
  const plan = parsePlan("0 keep 9\n[1-2] cut 2\n3 condense 6 | " + words(20), blocks);
  assert.deepEqual(plan.map((u) => [u.ids, u.action, u.priority]), [[[0], "keep", 9], [[1, 2], "cut", 2], [[3], "keep", 6]]);
});

test("a forgotten passage is kept, a mostly empty answer is refused", () => {
  const blocks = [0, 1, 2, 3].map((i) => block(i, 10));
  assert.equal(parsePlan("0 keep 9\n1 cut 1\n2 keep 4", blocks).at(-1).action, "keep");
  assert.throws(() => parsePlan("0 keep 9", blocks), /incomplete/);
});

test("the reading time is enforced whatever the model decided", () => {
  const blocks = Array.from({ length: 10 }, (_, i) => block(i, 100));
  const all = blocks.map((b) => `${b.id} keep ${b.id === 9 ? 9 : (b.id % 8) + 1}`).join("\n");
  const long = balancePlan(parsePlan(all, blocks), blocks, { min: 300, max: 500 });
  assert.equal(planWords(long, blocks), 500);
  assert.equal(long[9].action, "keep");
  const none = blocks.map((b) => `${b.id} cut ${b.id < 5 ? 7 : 2}`).join("\n");
  const short = balancePlan(parsePlan(none, blocks), blocks, { min: 300, max: 500 });
  assert.equal(planWords(short, blocks), 300);
  assert.ok(short.slice(5).every((u) => u.action === "cut"), "filler never returns to fill time");
});

test("headings follow their content and figures follow their passage", () => {
  const blocks = [block(0, 5, { kind: "heading", level: 2 }), block(1, 50), block(2, 0, { kind: "figure" }), block(3, 5, { kind: "heading", level: 2 }), block(4, 5, { kind: "heading", level: 3 }), block(5, 50)];
  assert.deepEqual([...visibleBlocks(parsePlan("1 cut 1\n5 keep 9", blocks), blocks)].sort(), [3, 4, 5]);
});

test("the article's HTML becomes passages that say where they came from", () => {
  const doc = dom(`<div><h1>Title</h1>Loose text <b>bold</b><p>One <a href="#">link</a></p>
    <div><p><img src="https://x.test/a.png"></p><h2>Part</h2><ul><li>a</li><li>b<ul><li>c</li></ul></li></ul></div>
    <span><p>Inside a span</p></span><iframe src="https://x.test"></iframe></div>`);
  const blocks = toBlocks(doc.body, "Title", doc);
  assert.deepEqual(blocks.map((b) => b.kind), ["text", "text", "figure", "heading", "list", "text"]);
  assert.deepEqual(blocks.map((b) => b.origin.node?.tagName), [undefined, "P", "IMG", "H2", "UL", "P"]);
  assert.equal(blocks[0].text, "Loose text bold");
  assert.equal(blocks[4].text, "- a\n- bc");
});

test("model output can't inject markup", () => {
  const doc = dom("");
  const box = doc.createElement("div");
  box.append(markdown("## Hi\n\nA **bold** <img src=x onerror=1> 2 * 3 * 4\n\n- one\n- two", doc));
  assert.equal(box.innerHTML, "<h2>Hi</h2><p>A <strong>bold</strong> &lt;img src=x onerror=1&gt; 2 * 3 * 4</p><ul><li>one</li><li>two</li></ul>");
});

test("a rewrite over the limit is tightened once", async () => {
  const answers = ["[0] " + words(1700), "[0] " + words(900)];
  const tasks = [];
  const article = { title: "T", blocks: [block(0, 3000)], words: 3000 };
  const result = await resize(
    { article, level: stopsFor(3000, 238)[2], wpm: 238, known: [], instructions: "", signal: null },
    async ({ task }) => (tasks.push(task), answers.shift()),
  );
  assert.equal(result.words, 900);
  assert.match(tasks[1], /1700 words and the limit is 1650/);
});

test("known topics and instructions reach the model only when there are some", () => {
  const article = { title: "T", blocks: [block(0, 3000)], words: 3000 };
  for (const level of stopsFor(9000, 238).slice(0, -1)) {
    const bare = taskText(level, article, 238, { known: [], instructions: " " });
    const full = taskText(level, article, 238, { known: ["Inflation"], instructions: "Keep the jokes." });
    assert.ok(!/<known>|<instructions>/.test(bare));
    assert.match(full, /<known>\n- Inflation\n<\/known>[\s\S]*<instructions>\nKeep the jokes\.\n/);
  }
});

test("a change of topics tells what left, what arrived and what was rewritten", () => {
  const piece = (source, text) => ({ source, text });
  const before = [piece("1", "a"), piece("2", "b"), piece("3", "c"), piece(undefined, "Heading")];
  const after = [piece("1", "a"), piece("3", "c, shorter"), piece(undefined, "Heading"), piece("4", "d")];
  const { gone, added, rewritten } = compare(before, after);
  assert.deepEqual([gone, added, rewritten].map((l) => l.map((p) => p.text)), [["b"], ["d"], ["c, shorter"]]);
});
