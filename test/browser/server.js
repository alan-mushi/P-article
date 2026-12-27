// The invented websites, and a stand-in for the model that speaks the real streaming protocols.
import http from "node:http";
import { ARTICLES } from "../../demo/article.js";
import { SITES, STRICT } from "../../demo/sites.js";

const longWords = (text) => new Set(text.toLowerCase().match(/[\p{L}\d]{4,}/gu) ?? []);

function answer(body) {
  const content = body.messages.at(-1).content;
  const prompt = typeof content === "string" ? content : content.map((c) => c.text).join("\n\n");
  const { points, texts, topics, blocks } = Object.values(ARTICLES).find((a) => prompt.includes(`Title: ${a.title}`)) ?? ARTICLES.long;
  const passages = [...prompt.matchAll(/^\[(\d+), \d+ words\] (.+)/gm)].map(([, id, text]) => ({ id, text, words: longWords(text) }));
  // Marks a paragraph with the passage that shares the most words with it, as the model is asked to.
  const numbered = (text) => {
    const mine = longWords(text);
    const shared = passages.map((p) => [...p.words].filter((w) => mine.has(w)).length);
    return `[${passages[shared.indexOf(Math.max(...shared))]?.id ?? 0}] ${text}`;
  };
  const known = /<known>\n([\s\S]*?)\n<\/known>/.exec(prompt)?.[1] ?? "";
  const knows = (topic) => topic && known.includes(topics[topic]);
  if (/This is a shortened version/.test(prompt)) return prompt.slice(prompt.indexOf("This is a shortened version")).match(/^- .+/gm).slice(0, 5).join("\n");
  if (/bullet points/.test(prompt)) return points.filter((p) => !knows(p[0])).map((p) => `- ${numbered(p[1])}`).join("\n");
  if (/Rewrite the article/.test(prompt)) {
    const lengths = Object.keys(texts);
    const text = /about [1-3]\d\d words/.test(prompt) ? texts[lengths[0]] : texts[lengths.at(-1)].filter((b) => b[0] !== "memory");
    return text.filter((b) => b.h || !knows(b[0])).map((b) => (b.h ? `## ${b.h}` : numbered(b[1]))).join("\n\n");
  }
  if (/List the 5 to 8/.test(prompt)) return Object.values(topics).map((t) => `- ${t}`).join("\n");
  // Keeps everything on purpose: the extension has to bring it down to time by itself.
  return passages.map(({ id, text }) => {
    const [topic, weight] = blocks.find((b) => b[2] === text) ?? [null, 5];
    return `${id} ${knows(topic) ? "known" : "keep"} ${weight}`;
  }).join("\n");
}

export const requests = [];
export function start(port, { sample = false, slow = 0 } = {}) {
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  const server = http.createServer((req, res) => {
    if (req.method === "OPTIONS") return res.writeHead(204, cors).end();
    if (req.method === "GET") {
      const name = req.url.slice(1);
      if (!SITES[name]) return res.writeHead(404).end();
      const headers = { "content-type": "text/html; charset=utf-8" };
      // As strict as the strictest sites, to prove the slider still works there.
      if (STRICT.has(name)) headers["content-security-policy"] = "default-src 'none'; style-src 'none'; frame-src 'none'";
      return res.writeHead(200, headers).end(SITES[name](sample));
    }
    let raw = "";
    req.on("data", (d) => (raw += d)).on("end", async () => {
      const body = JSON.parse(raw);
      requests.push({ url: req.url, headers: req.headers, body });
      if ((req.headers["x-api-key"] || req.headers.authorization || "").includes("wrong")) {
        res.writeHead(401, { ...cors, "content-type": "application/json" });
        return res.end(JSON.stringify({ type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }));
      }
      res.writeHead(200, { ...cors, "content-type": "text/event-stream" });
      const text = answer(body);
      await new Promise((r) => setTimeout(r, slow));
      const parts = (text || "Hello").match(/[\s\S]{1,400}/g);
      const claude = req.url.startsWith("/v1/messages");
      const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
      if (claude) {
        send("message_start", { message: { id: "msg_1", type: "message", role: "assistant", model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } });
        send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
      }
      for (const part of parts) {
        if (claude) send("content_block_delta", { index: 0, delta: { type: "text_delta", text: part } });
        else res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: part } }] })}\n\n`);
        await new Promise((r) => setTimeout(r, 15));
      }
      if (claude) {
        send("content_block_stop", { index: 0 });
        send("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 5 } });
        send("message_stop", {});
      } else res.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`);
      res.end();
    });
  });
  return new Promise((r) => server.listen(port, "127.0.0.1", () => r(server)));
}
