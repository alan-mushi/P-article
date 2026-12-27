// The article's text in the page. Passages that a version keeps are the site's own elements, left
// where they are. Those it drops are hidden, never removed, so the original is always intact.
// New paragraphs are made from an empty copy of one of the site's own, so they look the same.
import { compare } from "./changes.js";
import { countWords } from "./levels.js";
import { inline, markdown, takeSources } from "./markdown.js";
import { visibleBlocks } from "./plan.js";
import { unwrap } from "./find.js";

const STATE = "data-article-slider";
const HOLD = 1500; // long enough to see what is going
const CLOSE = 500;
const TINT = 2600;

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
// "" takes the attribute away.
const setState = (node, state) => (state ? node.setAttribute(STATE, state) : node.removeAttribute(STATE));

export function createView(article, { line, onLayout }) {
  const { blocks } = article;
  const texts = blocks.filter((b) => b.kind !== "figure");
  const root = commonParent(blocks.map((b) => b.live));
  const scroller = scrollerOf(root);
  const typical = mostCommon(texts.filter((b) => b.kind === "text")) ?? texts[0];
  setState(scroller, "on");

  // On old pages the line breaks after a passage are its margin, and go with it.
  const breaks = new Map(blocks.map(({ live }) => {
    const after = [];
    for (let next = live.nextSibling; next && (next.nodeName === "BR" || (next.nodeType === 3 && !next.data.trim())); next = next.nextSibling) if (next.nodeName === "BR") after.push(next);
    return [live, after];
  }));
  const hide = (live, hidden) => [live, ...breaks.get(live)].forEach((node) => setState(node, hidden ? "off" : ""));

  const own = (block) => ({ element: block.live, text: block.text, words: block.words, source: block.id, heading: block.kind === "heading", figure: block.kind === "figure", live: true });
  const everything = blocks.map(own);
  let pieces = everything;
  let settle = () => {}; // finishes a change that is still being shown
  const scroll = (top, behavior = "instant") => scroller.scrollBy({ top, behavior });
  const topOf = (node) => node.getBoundingClientRect().top;

  // ---------- Making paragraphs ----------

  // An empty copy of the element that holds a passage, with the wrappers that belong to it.
  function shell(block) {
    const copies = [];
    for (let node = block.inner; ; node = node.parentElement) {
      const copy = node.hasAttribute("data-article-slider-wrap") ? document.createElement("p") : node.cloneNode(false);
      ["id", "name", STATE, "data-article-slider-wrap"].forEach((name) => copy.removeAttribute(name));
      copies.push(copy);
      if (node === block.live) break;
    }
    copies.reduce((inside, around) => (around.append(inside), around));
    return { inner: copies[0], outer: copies.at(-1) };
  }
  // Some sites style the text on a span inside the paragraph, which the empty copy doesn't have.
  function lookOf(block) {
    const walk = document.createTreeWalker(block.inner, 4);
    let longest = null;
    while (walk.nextNode()) if ((longest?.data.trim().length ?? 0) < walk.currentNode.data.trim().length) longest = walk.currentNode;
    const { fontFamily, fontSize, fontWeight, lineHeight, letterSpacing, color } = getComputedStyle(longest?.parentElement ?? block.inner);
    return { fontFamily, fontSize, fontWeight, lineHeight, letterSpacing, color };
  }
  const look = lookOf(typical);
  const plain = Object.entries(look).every(([name, value]) => getComputedStyle(typical.inner)[name] === value);

  function paragraph(content, block = typical) {
    const { inner, outer } = shell(block);
    if (!plain) Object.assign(inner.style, look);
    inner.append(content);
    return outer;
  }
  function bullet(content) {
    const li = document.createElement("li");
    Object.assign(li.style, { ...look, display: "list-item", listStyle: "disc outside", margin: "0 0 .6em", padding: "0" });
    li.append(content);
    return li;
  }
  function heading(content, level) {
    const all = texts.filter((b) => b.kind === "heading");
    const like = all.find((b) => b.level === level) ?? all[0];
    if (like) {
      const { inner, outer } = shell(like);
      inner.append(content);
      return outer;
    }
    const h = document.createElement("h2");
    h.append(content);
    return h;
  }

  function piecesOf({ kind, plan, text }) {
    if (kind === "original") return everything;
    if (kind === "plan") {
      const visible = visibleBlocks(plan, blocks);
      const units = new Map(plan.flatMap((u) => u.ids.map((id) => [id, u])));
      return blocks.flatMap((block) => {
        if (!visible.has(block.id)) return [];
        const unit = units.get(block.id);
        if (unit?.action !== "condense") return [own(block)];
        if (block.id !== unit.ids[0]) return [];
        const like = block.kind === "text" ? block : typical;
        return [{ element: paragraph(inline(unit.condensed, document), like), text: unit.condensed, words: countWords(unit.condensed), source: block.id }];
      });
    }
    return [...takeSources(markdown(text, document)).childNodes].flatMap((node) => {
      const list = [...node.querySelectorAll("li")];
      return (list.length ? list : [node]).map((part) => {
        const source = Number(part.dataset.source);
        const words = part.textContent.trim();
        const content = document.createDocumentFragment();
        content.append(...part.childNodes);
        const level = Number(/^H(\d)$/.exec(part.tagName)?.[1]);
        const element = level ? heading(content, level) : part.tagName === "LI" ? bullet(content) : paragraph(content);
        return { element, text: words, words: countWords(words), source: blocks[source] ? source : undefined, heading: Boolean(level), bullet: part.tagName === "LI" };
      });
    });
  }

  // ---------- Putting them in the page ----------

  // Where something can go next to a passage: never inside a list, a table or a quote.
  function besides(node) {
    let at = node;
    for (let up = node.parentElement; up && up !== root && root.contains(up); up = up.parentElement) {
      if (["UL", "OL", "DL", "TABLE", "BLOCKQUOTE", "FIGURE"].includes(up.tagName)) at = up;
    }
    return at;
  }
  const outside = (piece) => (piece.bullet ? piece.element.parentElement : besides(piece.element));

  function place(next, points) {
    let last = null;
    let reached = 0;
    for (const piece of next) {
      const { element } = piece;
      if (!element.isConnected) {
        let node = element;
        const list = points && !last && next.find((p) => p.bullet && p.element.isConnected);
        if (piece.bullet && last?.bullet) last.element.after(element);
        else if (list) list.element.before(element);
        else {
          if (piece.bullet) {
            node = document.createElement("ul");
            node.setAttribute("data-article-slider-made", "");
            Object.assign(node.style, { margin: "0 0 1.2em", padding: "0 0 0 1.3em", listStyle: "disc outside" });
            node.append(element);
          }
          const from = besides(blocks[piece.source ?? reached].live);
          const isAhead = !last || outside(last).compareDocumentPosition(from) & Node.DOCUMENT_POSITION_FOLLOWING;
          if (points && !last) besides(texts[0].live).before(node);
          else if (isAhead && (piece.source ?? -1) > reached) from.after(node);
          else if (last) outside(last).after(node);
          else from.after(node);
        }
      }
      reached = Math.max(reached, piece.source ?? 0);
      last = piece;
    }
  }

  // A rewrite keeps the pictures that still have text between them.
  function figuresFor(next, points) {
    const first = texts[0].id;
    let before = -1;
    return blocks.filter((b) => {
      if (b.kind !== "figure") return false;
      const stays = b.id < first || (!points && next.some((p) => p.source > before && p.source < b.id));
      if (stays) before = b.id;
      return stays;
    });
  }

  const discard = (piece) => {
    if (piece.live) return hide(piece.element, true);
    const list = piece.bullet && piece.element.parentElement;
    piece.element.remove();
    if (list && !list.childElementCount) list.remove();
  };

  function hideTheRest(next, kind, points) {
    const stay = new Set(next.filter((p) => p.live).map((p) => p.element));
    if (kind === "text") figuresFor(next, points).forEach((b) => stay.add(b.live));
    blocks.forEach((b) => hide(b.live, !stay.has(b.live)));
  }

  // ---------- Keeping the place ----------

  // Several moves of the slider in a row all aim for the place they started from, until the reader scrolls.
  let aim = null;
  function currentPlace() {
    const seen = pieces.filter((p) => !p.figure && p.source !== undefined && p.element.isConnected);
    if (aim && Math.abs(scroller.scrollTop - aim.at) < 2) return aim.place;
    if (!seen.length || topOf(seen[0].element) > line()) return null;
    const piece = seen.find((p) => p.element.getBoundingClientRect().bottom > line() + 2);
    return piece ? { source: piece.source, top: topOf(piece.element) } : null;
  }
  function returnTo(where) {
    aim = null;
    if (!where) return;
    const seen = pieces.filter((p) => !p.figure && p.source !== undefined);
    if (!seen.length) return;
    const source = closestSource(seen.map((p) => p.source), where.source);
    const { element } = seen.find((p) => p.source === source);
    // A long passage may start above the screen; a shorter version of it should still be in view.
    const fits = where.top + element.offsetHeight > line() + 2;
    scroll(topOf(element) - (fits ? where.top : line()));
    aim = { place: where, at: scroller.scrollTop };
  }

  // ---------- Showing a version ----------

  // Replaces the text at once, on the same part of the article.
  function show(version, { points = false } = {}) {
    settle();
    const where = currentPlace();
    const next = piecesOf(version);
    const old = pieces;
    pieces = next;
    place(next, points);
    old.filter((p) => !p.live).forEach(discard);
    hideTheRest(next, version.kind, points);
    onLayout();
    returnTo(where);
  }

  // Shows what a change of topics does: what leaves is struck through and then closes up, what
  // arrives is tinted for a moment. Returns how many paragraphs or bullets left and arrived.
  function change(version, { points = false } = {}) {
    settle();
    const seen = pieces.filter((p) => !p.figure);
    const next = piecesOf(version);
    const { pairs, gone, added, rewritten } = compare(seen, next.filter((p) => !p.figure));
    // What reads the same stays the same element.
    for (const [old, piece] of pairs) if (old.text === piece.text && !piece.live && !old.live) piece.element = old.element;
    const replaced = [...pairs].filter(([old, piece]) => old.element !== piece.element).map(([old]) => old);
    const anchor = seen.find((p) => p.element.getBoundingClientRect().bottom > line());
    const top = anchor && topOf(anchor.element);
    pieces = next;
    place(next, points);
    replaced.forEach(discard);
    hideTheRest(next, version.kind, points);
    gone.forEach((p) => setState(p.element, "going"));
    const arrived = [...added, ...rewritten].filter((p) => !p.figure);
    arrived.forEach((p) => setState(p.element, "coming"));
    onLayout();

    // First exactly where the reader was, then to the nearest change if none is on screen.
    if (anchor) scroll(topOf((replaced.includes(anchor) ? pairs.get(anchor) : anchor).element) - top);
    const boxes = [...gone, ...arrived].map((p) => p.element.getBoundingClientRect());
    let wait = HOLD;
    if (boxes.length && !boxes.some((b) => b.bottom > line() + 30 && b.top < innerHeight - 60)) {
      const nearest = boxes.reduce((a, b) => (Math.abs(b.top - line()) < Math.abs(a.top - line()) ? b : a));
      scroll(nearest.top - line() - 40, calm() ? "instant" : "smooth");
      wait += 600;
    }
    aim = null;

    const timers = [
      setTimeout(() => gone.forEach(close), wait),
      setTimeout(() => arrived.forEach((p) => setState(p.element, "settling")), wait + TINT - HOLD),
      setTimeout(() => settle(), wait + TINT - HOLD + 1000),
    ];
    settle = () => {
      settle = () => {};
      timers.forEach(clearTimeout);
      gone.filter((p) => p.element.getAttribute(STATE) === "going").forEach(discard);
      arrived.forEach((p) => setState(p.element, ""));
      onLayout();
    };
    const count = (list) => list.filter((p) => !p.heading && !p.figure).length;
    return { gone: count(gone), added: count(added) };
  }

  function close(piece) {
    const { element } = piece;
    if (!element.isConnected || element.getAttribute(STATE) !== "going") return;
    const above = element.getBoundingClientRect().bottom <= line();
    if (above || calm()) {
      // Something closing above the screen must not move what is being read.
      const next = pieces.find((p) => p.element.getBoundingClientRect().bottom > line());
      const top = next && topOf(next.element);
      discard(piece);
      if (above && next) scroll(topOf(next.element) - top);
      return;
    }
    const { height, marginTop, marginBottom, paddingTop, paddingBottom } = getComputedStyle(element);
    const none = "0px";
    element.animate(
      [
        { overflow: "hidden", height, marginTop, marginBottom, paddingTop, paddingBottom, opacity: 0.55 },
        { overflow: "hidden", height: none, marginTop: none, marginBottom: none, paddingTop: none, paddingBottom: none, opacity: 0 },
      ],
      { duration: CLOSE, easing: "ease-in-out" },
    ).onfinish = () => element.getAttribute(STATE) === "going" && discard(piece);
  }

  // The text column on screen, which the slider and the pen line up with.
  function column() {
    const piece = pieces.find((p) => p.source === typical.id && p.element.isConnected && !p.bullet) ?? pieces.find((p) => !p.figure && !p.heading && !p.bullet && p.element.isConnected);
    const list = pieces.find((p) => p.bullet)?.element.parentElement;
    const box = (piece?.element ?? list ?? pieces[0].element).getBoundingClientRect();
    const first = pieces.find((p) => !p.figure) ?? pieces[0];
    const last = pieces.at(-1);
    return { left: box.left, width: box.width, top: topOf(first.element), bottom: last.element.getBoundingClientRect().bottom };
  }

  return {
    root,
    scroller,
    column,
    show,
    change,
    // Puts the slider above the first passage, without moving what is being read.
    place(host) {
      const seen = pieces.find((p) => p.element.getBoundingClientRect().bottom > 0) ?? pieces[0];
      const top = topOf(seen.element);
      const first = besides(texts[0].live);
      first.before(host);
      if (getComputedStyle(first.parentElement).display.includes("grid")) host.style.setProperty("grid-column", getComputedStyle(first).gridColumn, "important");
      if (top < 0 || topOf(texts[0].live) < 0) scroll(topOf(seen.element) - top);
    },
    background: () => backgroundOf(typical.inner),
    words: () => pieces.reduce((n, p) => n + p.words, 0),
    // Dims the text. `light` is where it is lit, in pixels from the left of the column.
    waiting(on) {
      settle();
      pieces.filter((p) => !p.figure).forEach((p) => setState(p.element, on ? "wait" : ""));
      if (!on) ["--article-slider-light", "--article-slider-lit"].forEach((name) => root.style.removeProperty(name));
      if (!root.getAttribute("style")) root.removeAttribute("style");
    },
    light(at, lit) {
      root.style.setProperty("--article-slider-light", `${at}px`);
      root.style.setProperty("--article-slider-lit", lit);
    },
    // Leaves the page as it was found.
    remove(host) {
      settle();
      const where = currentPlace();
      host.remove();
      pieces.filter((p) => !p.live).forEach(discard);
      pieces = everything;
      blocks.forEach((b) => hide(b.live, false));
      returnTo(where);
      unwrap(document);
      setState(scroller, "");
    },
  };
}

// The passage itself or, if this version doesn't have it, the closest one before it.
export function closestSource(sources, wanted) {
  const before = sources.filter((s) => s <= wanted);
  return before.length ? Math.max(...before) : Math.min(...sources);
}

function commonParent(nodes) {
  let parent = nodes[0].parentElement;
  while (!nodes.every((n) => parent.contains(n))) parent = parent.parentElement;
  return parent;
}

function mostCommon(list) {
  const groups = new Map();
  for (const block of list) {
    const key = `${block.inner.tagName} ${block.inner.className} ${block.live.tagName}`;
    groups.set(key, [...(groups.get(key) ?? []), block]);
  }
  const longest = (group) => group.reduce((n, b) => n + b.words, 0);
  const group = [...groups.values()].sort((a, b) => longest(b) - longest(a))[0];
  // Not the first one, which sites like to give a big initial.
  return group && (group[1] ?? group[0]);
}

function scrollerOf(node) {
  for (let up = node; up && up !== document.body && up !== document.documentElement; up = up.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(up).overflowY) && up.scrollHeight > up.clientHeight + 1) return up;
  }
  return document.scrollingElement ?? document.documentElement;
}

// The colour behind the text, and whether it is a dark one.
function backgroundOf(node) {
  const ctx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  // Sites write colours in many ways. Painting one gives its red, green, blue and alpha.
  const read = (color) => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    return ctx.getImageData(0, 0, 1, 1).data;
  };
  const light = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;
  for (let up = node; up; up = up.parentElement) {
    const color = read(getComputedStyle(up).backgroundColor);
    if (color[3] > 128) return { color: `rgb(${color[0]}, ${color[1]}, ${color[2]})`, dark: light(color) < 128 };
  }
  // Nothing is painted, so it is the browser's own ground: the text tells which.
  const dark = light(read(getComputedStyle(node).color)) > 140;
  return { color: dark ? "#121212" : "#ffffff", dark };
}
