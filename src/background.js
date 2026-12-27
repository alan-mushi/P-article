import { complete } from "./llm.js";
import { api, loadSettings, shareableSettings } from "./store.js";

api.action.onClicked.addListener(async (tab) => {
  try {
    await api.scripting.insertCSS({ target: { tabId: tab.id }, files: ["page.css"] });
    await api.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
    await api.action.setBadgeText({ tabId: tab.id, text: "" });
  } catch {
    // Browser pages, PDFs and the extension stores don't let extensions in.
    await api.action.setBadgeText({ tabId: tab.id, text: "✕" });
    await api.action.setTitle({ tabId: tab.id, title: "This page can't be resized" });
  }
});

const answers = {
  settings: shareableSettings,
  openSettings: async () => void api.runtime.openOptionsPage(),
};
api.runtime.onMessage.addListener((message, sender, respond) => {
  answers[message.type]?.().then(respond);
  return true;
});

// The other end of remote.js. Closing the port cancels the request.
api.runtime.onConnect.addListener((port) => {
  const controller = new AbortController();
  const { signal } = controller;
  const send = (message) => signal.aborted || port.postMessage(message);
  port.onDisconnect.addListener(() => controller.abort());
  port.onMessage.addListener(async (request) => {
    if (request.ping) return;
    try {
      const text = await complete(await loadSettings(), { ...request, signal });
      send({ done: true, text });
    } catch (error) {
      send({ error: error.message || "Something went wrong.", settings: error.settings });
    }
  });
});

api.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "install") api.runtime.openOptionsPage();
});
