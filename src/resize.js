import { countWords, wordsFor } from "./levels.js";
import { parsePlan, balancePlan, planWords } from "./plan.js";
import { SYSTEM, articleText, taskText, tightenText, topicsText } from "./prompts.js";
import { ReaderError } from "./setup.js";
import { complete } from "./remote.js";

// Rewritten paragraphs start with the number of the passage they come from, which isn't text to read.
const wordsIn = (text) => countWords(text.replace(/\[\d+\]/g, ""));

// Returns { kind: "text", text, words } or { kind: "plan", plan, words }.
export async function resize({ article, level, wpm, known, instructions, signal }, ask = complete) {
  const base = { system: SYSTEM, article: articleText(article), signal };
  const task = taskText(level, article, wpm, { known, instructions });
  const max = wordsFor(level.max, wpm);

  if (level.mode === "cut") {
    const answer = await ask({ ...base, task });
    const plan = balancePlan(parsePlan(answer, article.blocks), article.blocks, { min: wordsFor(level.min, wpm), max });
    return { kind: "plan", plan, words: planWords(plan, article.blocks) };
  }

  let text = (await ask({ ...base, task })).trim();
  if (wordsIn(text) > max) {
    text = (await ask({ ...base, task: tightenText(level, text, wordsIn(text), wpm) })).trim();
  }
  const words = wordsIn(text);
  if (!words) throw new ReaderError("The model returned nothing. Try again.");
  return { kind: "text", text, words };
}

// The things this article assumes or explains, for the reader to tick off.
export async function findTopics({ article, known, signal }, ask = complete) {
  const answer = await ask({ system: SYSTEM, article: articleText(article), task: topicsText(known), signal });
  return [...answer.matchAll(/^\s*[-*•]\s+(.+)$/gm)].map((m) => m[1].trim()).slice(0, 8);
}
