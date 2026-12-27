import { complete } from "./llm.js";
import { CLAUDE_MODELS, isConfigured } from "./setup.js";
import { api, loadSettings, saveSettings, setKnown } from "./store.js";

const form = document.getElementById("form");
const result = document.getElementById("result");
const TEXT_FIELDS = ["provider", "anthropicKey", "anthropicModel", "baseUrl", "model", "key", "instructions"];

for (const { id, label } of CLAUDE_MODELS) form.anthropicModel.append(new Option(label, id));

function showChoices() {
  form.querySelectorAll("[data-for]").forEach((set) => (set.hidden = set.dataset.for !== form.provider.value));
  const start = form.startAt.value;
  document.getElementById("startMinutes").hidden = start !== "minutes";
  document.getElementById("startHint").textContent =
    start === "original"
      ? "Nothing is sent to the model until you move the slider or open the topics."
      : `${start === "minutes" ? "Opens on the stop closest to this. " : ""}Every article you open is then sent to the model right away.`;
}

function say(text, bad = false) {
  result.textContent = text;
  result.classList.toggle("bad", bad);
}

form.addEventListener("change", showChoices);
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const values = Object.fromEntries(TEXT_FIELDS.map((name) => [name, form[name].value.trim()]));
  values.wpm = Number(form.wpm.value);
  values.start = form.startAt.value === "minutes" ? Number(form.minutes.value) || "original" : form.startAt.value;

  // The browser only grants this in direct response to the click, so it comes before anything slow.
  if (values.provider === "other" && values.baseUrl) {
    const { protocol, hostname } = new URL(values.baseUrl);
    const allowed = await api.permissions.request({ origins: [`${protocol}//${hostname}/*`] }).catch(() => false);
    if (!allowed) {
      await saveSettings(values);
      return say("Saved, but your browser wasn't allowed to reach that address.", true);
    }
  }
  await saveSettings(values);
  if (!isConfigured(values)) return say("Saved. Add a key to start shortening articles.");
  say("Saved. Testing the connection…");
  try {
    await complete(values, { system: "Answer in one word.", article: "Hello.", task: "Say hello.", signal: new AbortController().signal });
    say("Saved, and the connection works.");
  } catch (error) {
    say(`Saved, but the test failed. ${error.message}`, true);
  }
});

// The list of known topics, which articles open in other tabs also change.
function drawKnown(known) {
  const list = document.getElementById("known");
  list.replaceChildren(
    ...known.map((topic) => {
      const row = document.createElement("li");
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", `Remove ${topic}`);
      remove.onclick = () => setKnown(topic, false);
      row.append(topic, remove);
      return row;
    }),
  );
  if (!known.length) list.append(Object.assign(document.createElement("li"), { textContent: "Nothing yet.", className: "hint" }));
}

document.getElementById("add").addEventListener("submit", (event) => {
  event.preventDefault();
  const { topic } = event.target;
  if (topic.value.trim()) setKnown(topic.value, true);
  topic.value = "";
});
api.storage.onChanged.addListener((changes) => {
  if (changes.known) drawKnown(changes.known.newValue ?? []);
});

loadSettings().then((s) => {
  for (const name of [...TEXT_FIELDS, "wpm"]) form[name].value = s[name];
  form.startAt.value = typeof s.start === "number" ? "minutes" : s.start;
  if (typeof s.start === "number") form.minutes.value = s.start;
  drawKnown(s.known);
  showChoices();
});
