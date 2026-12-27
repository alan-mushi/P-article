// Finds the article in the page, and for each of its passages the element that holds it, so that
// the text can be changed where it stands.
import { Readability } from "@mozilla/readability";
import { toBlocks } from "./blocks.js";

const MARK = "data-slider-origin";
export const WRAP = "data-article-slider-wrap";
const squash = (text) => text.replace(/\s+/g, " ").trim();
const bare = (text) => text.replace(/\s+/g, "");

export function findArticle(doc = document) {
  // Readability takes its copy of the page apart. The numbers say where each piece came from.
  const copy = doc.cloneNode(true);
  const originals = [...doc.querySelectorAll("*")];
  copy.querySelectorAll("*").forEach((node, i) => node.setAttribute(MARK, i));
  const parsed = new Readability(copy).parse();
  if (!parsed?.content) return null;
  const root = new DOMParser().parseFromString(parsed.content, "text/html").body;
  const title = parsed.title || doc.title;
  const elementOf = (node) => originals[node?.getAttribute?.(MARK)];

  const taken = new Set();
  let reached = null; // the last text node used, as passages come in the order of the page
  const blocks = [];
  for (const { origin, ...block } of withoutByline(toBlocks(root, title, doc))) {
    const inner = holder(block, origin, elementOf, taken) ?? wrapText(doc, block.text, reached);
    if (!inner) continue;
    taken.add(inner);
    reached = lastText(inner) ?? reached;
    blocks.push({ ...block, id: blocks.length, inner });
  }
  if (!blocks.some((b) => b.words)) return null;
  // A wrapper with nothing else in it goes together with the passage.
  const holds = new Set(blocks.map((b) => b.inner));
  for (const block of blocks) {
    block.live = block.inner;
    for (let up = block.live.parentElement; up && up !== doc.body && !["MAIN", "ARTICLE", "SECTION", "LI"].includes(up.tagName); up = up.parentElement) {
      if (up.childElementCount !== 1 || holds.has(up) || bare(up.textContent) !== bare(block.live.textContent)) break;
      block.live = up;
    }
  }
  return { title, blocks, words: blocks.reduce((n, b) => n + b.words, 0) };
}

// Names, dates and the like above the first real paragraph aren't text to shorten. They stay as they are.
const BYLINE = 12;
function withoutByline(blocks) {
  const first = blocks.findIndex((b) => b.kind !== "heading" && b.words >= BYLINE);
  return blocks.filter((b, i) => i >= first || b.kind !== "text");
}

function holder(block, { node, parent }, elementOf, taken) {
  const fits = (el) => el && el.isConnected && !taken.has(el) && ![...taken].some((t) => el.contains(t) || t.contains(el));
  const own = elementOf(node);
  if (block.kind === "figure") return fits(own) ? own.closest("picture") ?? own : null;
  if (fits(own)) return own;
  // Text that Readability put in a paragraph of its own: often all there is in the element around it.
  for (const near of [node?.firstElementChild, parent]) {
    const el = elementOf(near);
    if (fits(el) && squash(el.textContent) === block.text) return el;
  }
  return null;
}

function lastText(element) {
  const walk = element.ownerDocument.createTreeWalker(element, 4);
  let last = null;
  while (walk.nextNode()) last = walk.currentNode;
  return last;
}

// Paragraphs separated by line breaks have no element. They get one, which is taken away at the end.
function wrapText(doc, text, after) {
  const wanted = bare(text);
  if (!wanted) return null;
  const walk = doc.createTreeWalker(doc.body, 4);
  if (after) walk.currentNode = after;
  while (walk.nextNode()) {
    const start = walk.currentNode;
    const begin = bare(start.data);
    if (!begin || !(wanted.startsWith(begin) || begin === wanted) || start.parentElement.closest("script, style, noscript, template")) continue;
    let end = start;
    let found = begin;
    const ahead = doc.createTreeWalker(doc.body, 4);
    ahead.currentNode = start;
    while (found.length < wanted.length && wanted.startsWith(found) && ahead.nextNode()) {
      end = ahead.currentNode;
      found += bare(end.data);
    }
    if (found !== wanted) continue;
    let from = start;
    while (!from.parentNode.contains(end)) from = from.parentNode;
    let to = end;
    while (to.parentNode !== from.parentNode) to = to.parentNode;
    const wrap = doc.createElement("span");
    wrap.setAttribute(WRAP, "");
    from.before(wrap);
    while (wrap.lastChild !== to) wrap.append(wrap.nextSibling);
    // The breaks after it are its margin.
    while (wrap.nextSibling && (wrap.nextSibling.nodeName === "BR" || (wrap.nextSibling.nodeType === 3 && !wrap.nextSibling.data.trim()))) wrap.append(wrap.nextSibling);
    return wrap;
  }
  return null;
}

export function unwrap(root) {
  for (const wrap of root.querySelectorAll(`[${WRAP}]`)) {
    const parent = wrap.parentNode;
    wrap.replaceWith(...wrap.childNodes);
    parent.normalize();
  }
}
