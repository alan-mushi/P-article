// One function, `complete`, streams text from whichever provider the reader set up.
// It runs in the background script; the reader calls it through remote.js.
import Anthropic from "@anthropic-ai/sdk";
import { ReaderError } from "./setup.js";

const MAX_TOKENS = 64000;
const REFUSED = "The model declined to work on this article. The original is still available.";
const TOO_LONG = "The answer was cut off before the end. Try again.";

// `article` comes first and is cached, so moving the slider re-reads it at a fraction of the price.
export function complete(settings, request) {
  return settings.provider === "anthropic" ? anthropic(settings, request) : openaiCompatible(settings, request);
}

async function anthropic(settings, { system, article, task, signal }) {
  const client = new Anthropic({ apiKey: settings.anthropicKey, dangerouslyAllowBrowser: true });
  const model = settings.anthropicModel;
  const params = {
    model,
    max_tokens: MAX_TOKENS,
    // The same effort at every level: changing it would throw away the cached article.
    output_config: { effort: "low" },
    system,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: article, cache_control: { type: "ephemeral" } },
          { type: "text", text: task },
        ],
      },
    ],
  };
  // If a safety filter wrongly stops an article, another Claude model takes over. Haiku has no such option.
  if (!model.includes("haiku")) {
    params.betas = ["server-side-fallback-2026-07-01"];
    params.fallbacks = "default";
  }
  try {
    const stream = client.beta.messages.stream(params, { signal });
    let text = "";
    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        text += event.delta.text;
      }
    }
    const message = await stream.finalMessage();
    if (message.stop_reason === "refusal") throw new ReaderError(REFUSED);
    if (message.stop_reason === "max_tokens") throw new ReaderError(TOO_LONG);
    return text;
  } catch (error) {
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    if (error instanceof ReaderError) throw error;
    if (error instanceof Anthropic.APIConnectionError) throw new ReaderError("Couldn't reach Claude. Check your connection and try again.");
    if (error instanceof Anthropic.APIError) throw httpError(error.status, error.error?.error?.message || error.message);
    throw error;
  }
}

async function openaiCompatible(settings, { system, article, task, signal }) {
  let response;
  try {
    response = await fetch(`${settings.baseUrl.replace(/\/+$/, "")}/chat/completions`, {
      method: "POST",
      signal,
      headers: {
        "content-type": "application/json",
        ...(settings.key ? { authorization: `Bearer ${settings.key}` } : {}),
      },
      body: JSON.stringify({
        model: settings.model,
        stream: true,
        messages: [
          { role: "system", content: system },
          { role: "user", content: `${article}\n\n${task}` },
        ],
      }),
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new ReaderError(`Couldn't reach ${settings.baseUrl}. Check the address in settings.`, { settings: true });
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw httpError(response.status, body?.error?.message || response.statusText);
  }
  let text = "";
  let buffer = "";
  let finish = null;
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { done, value } = await reader.read();
    buffer += done ? "\n" : value;
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      const data = line.startsWith("data:") ? line.slice(5).trim() : "";
      if (!data || data === "[DONE]") continue;
      const event = JSON.parse(data);
      if (event.error) throw new ReaderError(event.error.message || "The provider reported an error.");
      const choice = event.choices?.[0];
      finish = choice?.finish_reason || finish;
      if (choice?.delta?.content) {
        text += choice.delta.content;
      }
    }
    if (done) break;
  }
  if (finish === "length") throw new ReaderError(TOO_LONG);
  if (finish === "content_filter") throw new ReaderError(REFUSED);
  return text;
}

function httpError(status, detail) {
  if (status === 401) return new ReaderError("The API key was refused. Check it in settings.", { settings: true });
  if (status === 403 || status === 404) return new ReaderError(`This key can't use that model: ${detail}`, { settings: true });
  if (status === 429) return new ReaderError("The provider's usage limit was reached. Wait a moment and try again.");
  if (status >= 500) return new ReaderError("The provider is overloaded or down. Try again in a moment.");
  return new ReaderError(`The provider refused the request: ${detail}`, { settings: true });
}
