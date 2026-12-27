import { DEFAULT_WPM } from "./levels.js";
import { PROMPT_VERSION } from "./prompts.js";
import { isConfigured } from "./setup.js";

export const api = globalThis.browser ?? globalThis.chrome;

const DEFAULTS = {
  provider: "anthropic",
  anthropicKey: "",
  anthropicModel: "claude-opus-5-6",
  baseUrl: "",
  key: "",
  model: "",
  wpm: DEFAULT_WPM,
  known: [], // topics the reader knows, remembered across articles
  instructions: "",
  start: "original", // or "points", or a number of minutes
};

export const loadSettings = () => api.storage.local.get(DEFAULTS);
// What the website's side needs to know. Keys stay with the background script.
export async function shareableSettings() {
  const { anthropicKey, key, ...rest } = await loadSettings();
  return { ...rest, configured: isConfigured({ ...rest, anthropicKey, key }) };
}
export const askSettings = () => api.runtime.sendMessage({ type: "settings" });
export const openSettings = () => api.runtime.sendMessage({ type: "openSettings" });
export const saveSettings = (values) => api.storage.local.set(values);

export const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

// Tells a page's own changes to the list from those made in another tab.
const ownWrites = new Set();
export const isOwnWrite = (known) => ownWrites.delete(JSON.stringify(known));

// One change at a time, or two quick clicks would overwrite each other.
let last = Promise.resolve();
export function setKnown(topic, isKnown) {
  last = last.then(async () => {
    const { known } = await api.storage.local.get({ known: [] });
    const others = known.filter((k) => !same(k, topic));
    const next = isKnown ? [...others, topic.trim()] : others;
    ownWrites.add(JSON.stringify(next));
    await saveSettings({ known: next });
  });
  return last;
}

const KEEP = 60;

// `purpose` names what was asked and everything that shaped the answer.
export function resultKey(article, purpose, settings) {
  const model = settings.provider === "anthropic" ? settings.anthropicModel : `${settings.baseUrl} ${settings.model}`;
  return digest(JSON.stringify([PROMPT_VERSION, article.title, article.blocks.map((b) => b.text), purpose, model]));
}

// Browsers offer their own hashing only on https pages. This tells texts apart, it doesn't protect them.
function digest(text) {
  return [1, 2, 3].map((seed) => {
    let hash = 0x811c9dc5 ^ (seed * 0x9e3779b1);
    for (let i = 0; i < text.length; i++) {
      hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
      hash ^= hash >>> 15;
    }
    return (hash >>> 0).toString(16).padStart(8, "0");
  }).join("") + text.length.toString(16);
}

export async function savedResult(key) {
  const { results } = await api.storage.local.get({ results: {} });
  return results[key]?.result ?? null;
}

export async function saveResult(key, result) {
  const { results } = await api.storage.local.get({ results: {} });
  results[key] = { at: Date.now(), result };
  const recent = Object.entries(results).sort((a, b) => b[1].at - a[1].at).slice(0, KEEP);
  await api.storage.local.set({ results: Object.fromEntries(recent) });
}
