import test from "node:test";
import assert from "node:assert/strict";
import { complete } from "../../src/llm.js";
import { requests, start } from "../browser/server.js";

const request = (extra) => ({ system: "s", article: "<article>", task: "Turn this into bullet points", signal: new AbortController().signal, ...extra });

test("an OpenAI-compatible provider streams, and a bad key is explained", async (t) => {
  const server = await start(8933);
  t.after(() => server.close());
  const settings = { provider: "other", baseUrl: "http://127.0.0.1:8933/v1/", model: "m", key: "k" };
  const text = await complete(settings, request());
  assert.ok(text.startsWith("- [") && text.length > 400);
  assert.equal(requests.at(-1).url, "/v1/chat/completions");
  await assert.rejects(complete({ ...settings, key: "wrong" }, request()), { message: /key was refused/, settings: true });
  await assert.rejects(complete({ ...settings, baseUrl: "http://127.0.0.1:1/v1" }, request()), /Couldn't reach/);
});
