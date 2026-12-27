// The slider in the page: one slim line above the text, held at the top of the screen while reading.
// It lives in a closed shadow root, so the website can neither restyle it nor read it.
import { api } from "./store.js";

export const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const GAP = 6; // between the strip and what it is held under
const SVG = "http://www.w3.org/2000/svg";

// An element whose content the website's styles don't reach. `styles` are its own, on the outside.
function island(styles, ...content) {
  const host = el("div");
  host.setAttribute("data-article-slider-host", "");
  setStyles(host, { all: "initial", display: "block", "box-sizing": "border-box", "max-width": "none", "min-width": "0", ...styles });
  const root = host.attachShadow({ mode: "closed" });
  const link = el("link", { rel: "stylesheet", href: api.runtime.getURL("strip.css") });
  content.forEach((node) => (node.style.visibility = "hidden"));
  const ready = new Promise((done) => (link.onload = link.onerror = done)).then(() => content.forEach((node) => node.style.removeProperty("visibility")));
  // The website's own shortcuts shouldn't react to keys and clicks meant for the slider.
  for (const type of ["keydown", "keyup", "keypress", "click", "pointerdown", "mousedown", "touchstart"]) host.addEventListener(type, (event) => event.stopPropagation());
  root.append(link, ...content);
  return { host, ready };
}
export function setStyles(node, styles) {
  for (const [name, value] of Object.entries(styles)) node.style.setProperty(name, value, "important");
}

function icon() {
  const svg = document.createElementNS(SVG, "svg");
  const path = document.createElementNS(SVG, "path");
  const set = (node, values) => Object.entries(values).forEach(([name, value]) => node.setAttribute(name, value));
  set(svg, { viewBox: "0 0 24 24", width: 19, height: 19, fill: "none", stroke: "currentColor", "stroke-width": 1.8, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" });
  set(path, { d: "m3.5 6 1.6 1.6L8 4.7M3.5 12.2l1.6 1.6L8 10.9M3.5 18.4l1.6 1.6L8 17.1M12 6.3h8.5M12 12.4h8.5M12 18.5h8.5" });
  svg.append(path);
  return svg;
}

// `on` holds what the reader can do: move(index), open() for the topics, choose(topic, include).
export function createStrip(on) {
  const range = el("input", { type: "range", min: 0, step: 1, ariaLabel: "Reading time" });
  const rail = el("div", { className: "strip-rail" }, el("i"));
  const knob = el("i", { className: "strip-knob" });
  const track = el("div", { className: "strip-stops" }, rail, range, knob);
  const toggle = el("button", { type: "button", className: "strip-toggle" }, icon());
  const list = el("ul");
  const note = el("p", { className: "strip-note" });
  const panel = el("div", { className: "strip-topics", hidden: true }, list, note);
  const message = el("div", { className: "strip-message", hidden: true });
  const said = el("div", { className: "said", role: "status" });
  const line = el("div", { className: "strip-line" }, track, toggle);
  const bar = el("div", { className: "strip", role: "group", ariaLabel: "Article Slider" }, line, message, panel, said);
  const { host, ready } = island({ margin: "0 0 18px" }, bar);
  let labels = [];
  let view = null;
  let under = 0; // the height of the website's own bar, if it stays on screen

  range.oninput = () => on.move(Number(range.value));
  // After a drag, the arrow keys and the space bar scroll the page again.
  range.addEventListener("pointerup", () => setTimeout(() => range.blur()));
  toggle.setAttribute("aria-expanded", "false");
  toggle.onclick = () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute("aria-expanded", String(!panel.hidden));
    lay();
    if (!panel.hidden) on.open();
  };
  bar.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || panel.hidden) return;
    toggle.click();
    toggle.focus();
  });

  // ---------- Where it is ----------

  // Lines the strip up with the text column, whatever the elements around it do.
  function lay() {
    if (!view) return;
    const { dark } = view.background();
    bar.classList.toggle("dark", dark);
    setStyles(host, { width: "auto", "margin-left": "0px" });
    const column = view.column();
    const from = host.getBoundingClientRect().left;
    setStyles(host, { width: `${column.width}px`, "margin-left": `${column.left - from}px` });
    // The last label sits after the end of the rail, so the rail stops short by its width.
    if (labels.length) track.style.setProperty("--last", `${labels.at(-1).offsetWidth - 14}px`);
    if (bar.classList.contains("stuck")) bar.style.width = `${column.width}px`;
    // Never without a height, not even for a moment: at the end of a page that would move the reader.
    setStyles(host, { height: `${bar.offsetHeight}px` });
    follow();
  }

  // Held by hand rather than with position: sticky, which stops working inside many websites' layouts.
  function follow() {
    if (!view || !host.isConnected) return;
    const box = host.getBoundingClientRect();
    under = coveredTop(box.left + box.width / 2, box.width);
    const { bottom } = view.column();
    const top = Math.min(under + GAP, bottom - bar.offsetHeight);
    const stuck = box.top < top && box.width > 0;
    bar.classList.toggle("stuck", stuck);
    if (!stuck) {
      bar.removeAttribute("popover");
      ["top", "left", "width"].forEach((name) => bar.style.removeProperty(name));
      return;
    }
    Object.assign(bar.style, { top: `${top}px`, left: `${box.left}px`, width: `${box.width}px` });
    // Inside a transformed element "fixed" means something else. The top layer is outside of it.
    if (!bar.hasAttribute("popover") && Math.abs(bar.getBoundingClientRect().top - top) > 1) {
      bar.setAttribute("popover", "manual");
      bar.showPopover();
    }
  }

  // The bottom of whatever the website keeps at the top of the screen.
  function coveredTop(x, width) {
    const { scroller } = view;
    let edge = scroller === document.scrollingElement ? 0 : Math.max(0, scroller.getBoundingClientRect().top);
    for (let tries = 0; tries < 4; tries++) {
      const cover = document.elementsFromPoint(x, edge + 1).map(heldElement).find((box) => box && box.top <= edge + 1 && box.bottom > edge + 1 && box.width >= width * 0.6 && box.bottom < innerHeight * 0.4);
      if (!cover) break;
      edge = cover.bottom;
    }
    return edge;
  }
  function heldElement(node) {
    if (node.closest("[data-article-slider-host]")) return null;
    for (let up = node; up; up = up.parentElement) {
      if (/fixed|sticky/.test(getComputedStyle(up).position)) return up.getBoundingClientRect();
    }
    return null;
  }

  return {
    host,
    ready,
    lay,
    follow,
    // Where the text starts below the strip once it is held at the top.
    line: () => under + GAP + bar.offsetHeight + 12,
    use(newView) {
      view = newView;
      view.place(host);
      lay();
    },
    setStops(stops) {
      labels.forEach((label) => label.remove());
      labels = stops.map((stop, i) => {
        const label = el("span", { className: "strip-stop" });
        label.classList.toggle("last", i === stops.length - 1);
        label.style.setProperty("--p", stops.length < 2 ? 0 : i / (stops.length - 1));
        return label;
      });
      labels.at(-1).onclick = () => on.move(stops.length - 1);
      rail.after(...labels);
      range.max = stops.length - 1;
      range.disabled = stops.length < 2;
    },
    draw(index, texts) {
      range.value = index;
      range.setAttribute("aria-valuetext", texts[index]);
      bar.style.setProperty("--at", labels.length < 2 ? 0 : index / (labels.length - 1));
      labels.forEach((label, i) => {
        label.textContent = texts[i];
        label.classList.toggle("on", i === index);
        label.classList.toggle("past", i < index);
      });
      lay();
    },
    // Shows the article's topics; those the reader knows are unticked.
    drawTopics(topics, isKnown) {
      topics.slice(list.childElementCount).forEach((topic) => {
        const box = el("input", { type: "checkbox", onchange: () => on.choose(topic, box.checked) });
        list.append(el("li", {}, el("label", {}, box, topic)));
      });
      topics.forEach((topic, i) => (list.children[i].querySelector("input").checked = !isKnown(topic)));
      const skipped = topics.filter(isKnown).length;
      if (skipped) toggle.dataset.off = `−${skipped}`;
      else delete toggle.dataset.off;
      const label = skipped ? `What to include, ${skipped} skipped` : "What to include";
      toggle.setAttribute("aria-label", label);
      toggle.title = label;
      lay();
    },
    topicsOpen: () => !panel.hidden,
    note(text) {
      if (note.textContent === text) return;
      note.textContent = text;
      lay();
    },
    say: (text) => (said.textContent = text),
    // Something the reader has to act on. Without text, takes it away.
    message(text, action, act) {
      if (!text && message.hidden) return;
      message.hidden = !text;
      message.replaceChildren(...(text ? [el("span", { textContent: text })] : []), ...(action ? [el("button", { type: "button", className: "act", textContent: action, onclick: act })] : []));
      lay();
    },
    hasMessage: () => !message.hidden,
    hideSlider: () => (line.style.display = "none"),
  };
}
