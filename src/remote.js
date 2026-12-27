// The website's side of llm.js. Requests are made by the background script: a website's own rules
// limit what a script inside it can reach, and the API key never enters the page.
import { ReaderError } from "./setup.js";
import { api } from "./store.js";

const aborted = () => new DOMException("Aborted", "AbortError");

export function complete({ system, article, task, signal }) {
  return new Promise((done, fail) => {
    if (signal.aborted) return fail(aborted());
    const port = api.runtime.connect({ name: "complete" });
    // Browsers stop a background script after 30 quiet seconds, and models can think for longer.
    const ping = setInterval(() => port.postMessage({ ping: true }), 15000);
    const finish = (settle, value) => {
      clearInterval(ping);
      port.disconnect();
      settle(value);
    };
    signal.addEventListener("abort", () => finish(fail, aborted()), { once: true });
    port.onDisconnect.addListener(() => finish(fail, new ReaderError("The extension was interrupted. Try again.")));
    port.onMessage.addListener((message) => {
      if (message.error) finish(fail, new ReaderError(message.error, message));
      else if (message.done) finish(done, message.text);
    });
    port.postMessage({ system, article, task });
  });
}
