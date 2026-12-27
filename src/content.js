// Runs in the website when the toolbar button is pressed. Pressing it again takes the slider away.
import { findArticle } from "./find.js";
import { formatTime, startIndex, stopsFor } from "./levels.js";
import { writing } from "./pen.js";
import { findTopics, resize } from "./resize.js";
import { ReaderError } from "./setup.js";
import { api, askSettings, isOwnWrite, openSettings, resultKey, same, saveResult, savedResult, setKnown } from "./store.js";
import { createStrip, setStyles } from "./strip.js";
import { createView } from "./view.js";

const needsKey = () => new ReaderError("To shorten articles, add your API key in the settings.", { settings: true });
const describe = (error) => (error instanceof ReaderError ? error : new ReaderError(error.message || "Something went wrong."));

async function start() {
  let settings = await askSettings();
  const ending = new AbortController(); // everything that listens stops with the slider
  const { signal: ended } = ending;
  const strip = createStrip({ move: setIndex, open: loadTopics, choose: setTopic });
  const article = findArticle();
  if (!article) return nothingHere(strip);

  let stops = [];
  let index = 0; // where the slider is
  let shown = 0; // which stop the text on the page belongs to
  let job = new AbortController(); // for everything tied to the text on the page
  let timer; // waits for the slider, or the ticking of topics, to stop
  let endPen = () => {};
  // Real reading times of the stops already seen, which are shorter than planned when the reader
  // knows part of the article. Empty again whenever that changes.
  let times = {};

  const view = createView(article, { line: strip.line, onLayout: strip.lay });

  // ---------- Slider ----------

  const labelOf = (stop) => times[stop.id] ?? stop.label;
  const isPoints = () => stops[shown].mode === "points";
  const drawSlider = () => strip.draw(index, stops.map((stop) => [labelOf(stop), stop.note].filter(Boolean).join(" ")));

  function setStops() {
    stops = stopsFor(article.words, settings.wpm);
    index = startIndex(stops, settings.start);
    shown = stops.length - 1;
    times = {};
    strip.setStops(stops);
    drawSlider();
  }

  function setIndex(i) {
    if (i === index) return;
    index = i;
    drawSlider();
    // Passing over a stop on the way to another shouldn't cost a request.
    clearTimeout(timer);
    timer = setTimeout(show, 300);
  }

  // ---------- Showing a version ----------

  function wait(on) {
    endPen();
    endPen = () => {};
    view.waiting(on);
    if (on) endPen = writing({ column: view.column, light: view.light, background: view.background(), top: strip.line });
  }

  // The text stays until the new one is ready. With `compare`, what left and what arrived is shown.
  async function show({ compare = false } = {}) {
    clearTimeout(timer);
    job.abort();
    job = new AbortController();
    const { signal } = job;
    const at = index;
    const stop = stops[at];
    const before = compare && shown === at ? labelOf(stop) : null;
    strip.message("");
    strip.note(before ? "Updating the text" : "");
    wait(false);
    try {
      const version = stop.mode === "original" ? { kind: "original" } : await versionAt(stop, signal);
      if (signal.aborted) return;
      wait(false);
      const points = stop.mode === "points";
      const changes = before ? view.change(version, { points }) : void view.show(version, { points });
      shown = at;
      const time = formatTime(view.words(), settings.wpm);
      if (stop.mode === "cut" || stop.mode === "rewrite") times[stop.id] = time;
      drawSlider();
      const total = formatTime(article.words, settings.wpm);
      strip.say(stop.mode === "original" ? `The original, ${total}` : `${time}, from an original of ${total}`);
      if (changes) strip.note(describeChange(before, labelOf(stop), changes));
      if (stop.mode !== "original") loadTopics();
    } catch (error) {
      if (signal.aborted) return;
      wait(false);
      strip.note("");
      strip.say("");
      const { message, settings: inSettings } = describe(error);
      if (inSettings) strip.message(message, "Open settings", openSettings);
      else strip.message(message, "Try again", () => show());
    }
  }

  async function versionAt(stop, signal) {
    const { wpm, known, instructions } = settings;
    const key = resultKey(article, [stop.id, wpm, known, instructions.trim()], settings);
    const saved = await savedResult(key);
    if (saved || signal.aborted) return saved;
    if (!settings.configured) throw needsKey();
    strip.say(`${stop.mode === "cut" ? "Cutting to" : "Shortening to"} ${stop.mode === "points" ? "key points" : stop.label}`);
    wait(true);
    const result = await resize({ article, level: stop, wpm, known, instructions, signal });
    if (!signal.aborted) await saveResult(key, result);
    return result;
  }

  // ---------- "What to include": this article's topics, behind the icon ----------

  let topics = [];
  let topicsJob = null;
  const isKnown = (topic) => settings.known.some((k) => same(k, topic));
  const drawTopics = () => strip.drawTopics(topics, isKnown);

  function describeChange(before, now, { gone, added }) {
    const count = (n) => `${n} ${isPoints() ? "point" : "paragraph"}${n === 1 ? "" : "s"}`;
    const time = before === now ? `Still ${now}` : `${before} to ${now}`;
    return [time, gone && `${count(gone)} taken out`, added && `${count(added)} put back`].filter(Boolean).join(", ");
  }

  // A ticked topic stays in the article. Unticking it means the reader knows it, here and in later
  // articles. The pause lets them change several before the text is redone once.
  function setTopic(topic, include) {
    const others = settings.known.filter((k) => !same(k, topic));
    settings.known = include ? others : [...others, topic];
    setKnown(topic, !include);
    const current = stops[shown].id;
    times = current in times ? { [current]: times[current] } : {};
    drawTopics();
    if (stops[index].mode === "original") return strip.note("The original always has everything. Slide to a shorter version.");
    clearTimeout(timer);
    strip.note("Updating the text");
    timer = setTimeout(() => show({ compare: true }), 700);
  }

  // Runs when the topics are opened, or once a shorter version was made. Until then nothing is sent.
  async function loadTopics() {
    if (topics.length || topicsJob) return;
    if (!settings.configured) return strip.note("Add your API key in the settings to see this article's topics.");
    topicsJob = new AbortController();
    if (strip.topicsOpen()) strip.note("Finding this article's topics");
    try {
      const key = resultKey(article, ["topics"], settings);
      const saved = await savedResult(key);
      const found = saved ?? (await findTopics({ article, known: settings.known, signal: ended }));
      if (ended.aborted) return;
      if (!saved && found.length) await saveResult(key, found);
      topics = found;
      strip.note(topics.length ? "" : "This article has no topics to choose from.");
      drawTopics();
    } catch (error) {
      if (!ended.aborted) strip.note(describe(error).message);
    } finally {
      topicsJob = null;
    }
  }

  // ---------- Living in the page ----------

  let frame = 0;
  const follow = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(strip.follow);
  };
  addEventListener("scroll", follow, { capture: true, passive: true, signal: ended });
  // Some websites slide their own bar in or out a moment after the scrolling.
  addEventListener("transitionend", follow, { capture: true, passive: true, signal: ended });
  addEventListener("resize", strip.lay, { signal: ended });
  const resized = new ResizeObserver(strip.lay);
  const themed = new MutationObserver(strip.lay);

  // Coming back from the settings tab with something changed should just work.
  const onStorage = async (changes) => {
    if (!changes.results && !(changes.known && isOwnWrite(changes.known.newValue))) await adopt();
  };
  async function adopt() {
    const old = settings;
    settings = await askSettings();
    if (ended.aborted) return;
    const changed = (...names) => names.some((n) => JSON.stringify(old[n]) !== JSON.stringify(settings[n]));
    if (changed("known")) {
      times = {};
      drawTopics();
    }
    const setup = changed("configured", "provider", "anthropicModel", "baseUrl", "model");
    if (setup && strip.topicsOpen()) loadTopics();
    if (changed("wpm")) {
      view.show({ kind: "original" });
      setStops();
    }
    if (changed("wpm") || strip.hasMessage() || (changed("known", "instructions") && stops[index].mode !== "original")) show();
  }
  api.storage.onChanged.addListener(onStorage);

  strip.use(view);
  await strip.ready;
  setStops();
  drawTopics();
  resized.observe(view.root);
  for (const node of [document.documentElement, document.body]) themed.observe(node, { attributes: true, attributeFilter: ["class", "data-theme", "data-color-mode"] });
  if (strip.host.getBoundingClientRect().bottom > innerHeight) strip.host.scrollIntoView({ block: "center", behavior: "smooth" });
  show();

  return {
    host: strip.host,
    remove() {
      ending.abort();
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      job.abort();
      wait(false);
      resized.disconnect();
      themed.disconnect();
      api.storage.onChanged.removeListener(onStorage);
      view.remove(strip.host);
    },
  };
}

async function nothingHere(strip) {
  strip.hideSlider();
  document.documentElement.append(strip.host);
  setStyles(strip.host, { position: "fixed", top: "12px", right: "12px", width: "300px", "z-index": "2147483647" });
  const remove = () => strip.host.remove();
  strip.message("No article was found on this page.", "Close", remove);
  await strip.ready;
  return { host: strip.host, remove };
}

// The same button takes it away. On a website that swaps articles without loading a page, a slider
// left over from the last article makes room for a new one.
const slider = window.articleSlider;
if (!slider?.busy) {
  const wasHere = slider?.host?.isConnected && slider.address === location.pathname;
  slider?.remove?.();
  window.articleSlider = wasHere ? null : { busy: true };
  if (!wasHere) {
    start().then(
      (made) => (window.articleSlider = { ...made, address: location.pathname }),
      (error) => {
        window.articleSlider = null;
        throw error;
      },
    );
  }
}
