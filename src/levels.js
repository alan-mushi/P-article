// The slider's stops come from the article itself: the original on the right, and each stop
// to the left takes half the time of the next, down to about two minutes. Then the key points.
const POINTS = { id: "points", label: "Key points", mode: "points", target: 0.35, max: 0.5 };
const SHORTEST = 1.9;

// Average silent reading speed for non-fiction in English (Brysbaert, 2019).
export const DEFAULT_WPM = 238;

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu;

export function countWords(text) {
  const cjk = (text.match(CJK) || []).length;
  const spaced = text.replace(CJK, " ").match(/[^\s]*[\p{L}\p{N}][^\s]*/gu) || [];
  // Two characters is roughly one word in Chinese and Japanese.
  return spaced.length + Math.round(cjk / 2);
}

export const wordsFor = (minutes, wpm) => Math.round(minutes * wpm);

export function stopsFor(articleWords, wpm) {
  const minutes = articleWords / wpm;
  const stops = [{ id: "original", label: formatTime(articleWords, wpm), note: "original", mode: "original", minutes }];
  for (let m = minutes / 2; m >= SHORTEST; m /= 2) {
    const mode = m >= 7 ? "cut" : "rewrite";
    // Cuts can be brought to time exactly. A rewrite gets some leeway, as redoing it costs a second request.
    stops.unshift({ id: String(Math.round(m)), label: `${Math.round(m)} min`, mode, minutes: m, min: m * 0.8, target: m * 0.9, max: mode === "cut" ? m : m * 1.1 });
  }
  return minutes > POINTS.max ? [POINTS, ...stops] : stops;
}

// Where the slider is when an article opens. `start` is "original", "points" or a number of minutes.
// An article shorter than that number opens as the original, since that is its closest stop.
export function startIndex(stops, start) {
  if (start === "points") return 0;
  const minutes = Number(start);
  if (!minutes) return stops.length - 1;
  const distance = (stop) => (stop.minutes ? Math.abs(stop.minutes - minutes) : Infinity);
  return stops.reduce((best, stop, i) => (distance(stop) <= distance(stops[best]) ? i : best), 0);
}

export function formatTime(words, wpm) {
  const minutes = words / wpm;
  if (minutes < 0.95) return `${Math.max(5, Math.round((minutes * 60) / 5) * 5)} sec`;
  return `${Math.round(minutes)} min`;
}
