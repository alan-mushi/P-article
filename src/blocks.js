// Turns the article's HTML into a flat list of passages.
import { countWords } from "./levels.js";

const DROPPED = new Set("SCRIPT STYLE NOSCRIPT TEMPLATE IFRAME OBJECT EMBED FORM INPUT BUTTON SELECT TEXTAREA SVG MATH VIDEO AUDIO LINK META".split(" "));
const KINDS = { P: "text", UL: "list", OL: "list", DL: "list", BLOCKQUOTE: "quote", PRE: "code", TABLE: "table", FIGURE: "figure", IMG: "figure", PICTURE: "figure" };
const INLINE = new Set("A ABBR B BR CITE CODE DEL EM I INS KBD MARK Q S SMALL SPAN STRONG SUB SUP TIME U FONT LABEL".split(" "));

function plainText(el, kind) {
  if (kind === "code") return el.textContent.trim();
  if (kind === "figure") return (el.querySelector?.("figcaption")?.textContent || el.getAttribute("alt") || "").replace(/\s+/g, " ").trim();
  const items = kind === "list" ? [...el.querySelectorAll("li, dt, dd")] : kind === "table" ? [...el.querySelectorAll("tr")] : [];
  const squash = (s) => s.replace(/\s+/g, " ").trim();
  if (kind === "table") return items.map((tr) => [...tr.children].map((c) => squash(c.textContent)).join(" | ")).join("\n");
  if (items.length) return items.filter((li) => !li.parentElement.closest("li")).map((li) => `- ${squash(li.textContent)}`).join("\n");
  return squash(el.textContent);
}

// `origin` says which node of `root` each passage was in, and the element around that.
export function toBlocks(root, title, doc) {
  const blocks = [];
  const add = (kind, node, origin, extra = {}) => {
    const text = extra.text ?? plainText(node, kind);
    if (!text && kind !== "figure") return;
    blocks.push({ id: blocks.length, kind, text, words: kind === "figure" ? 0 : countWords(text), origin, ...extra });
  };
  const walk = (parent) => {
    let run = null;
    const flush = () => {
      if (run && run.textContent.trim()) add("text", run, { node: null, parent });
      run = null;
    };
    for (const child of parent.childNodes) {
      const tag = child.nodeType === 1 ? child.tagName.toUpperCase() : "";
      const holdsBlocks = INLINE.has(tag) && child.querySelector("p,div,ul,ol,img,figure,blockquote,pre,table,h1,h2,h3,h4");
      if (child.nodeType === 3 || (INLINE.has(tag) && !holdsBlocks)) {
        (run ??= doc.createElement("p")).append(child.cloneNode(true));
        continue;
      }
      if (!tag || DROPPED.has(tag)) continue;
      flush();
      const heading = /^H([1-6])$/.exec(tag);
      if (heading) {
        const text = child.textContent.replace(/\s+/g, " ").trim();
        if (!blocks.length && text.toLowerCase() === title.trim().toLowerCase()) continue;
        // The title is the page's h1, so the article's own headings start at 2.
        const level = Math.min(4, Math.max(2, Number(heading[1])));
        add("heading", child, { node: child, parent }, { level, text });
        continue;
      }
      if (tag === "P" && !child.textContent.trim()) {
        child.querySelectorAll("img").forEach((img) => add("figure", img, { node: img, parent: child }));
        continue;
      }
      if (KINDS[tag] && !(tag === "FIGURE" && !child.querySelector("img"))) {
        add(KINDS[tag], child, { node: child, parent });
        continue;
      }
      walk(child);
    }
    flush();
  };
  walk(root);
  return blocks;
}
