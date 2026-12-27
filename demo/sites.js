// Invented websites, each built in its own way, for the tests and the pictures.
import { ARTICLES } from "./article.js";

const STATION = `<svg viewBox="0 0 640 300" role="img" aria-label="A phone running low at a railway station"><rect width="640" height="300" fill="#c9d6dc"/><rect y="215" width="640" height="85" fill="#7f8f97"/><path d="M0 215h640" stroke="#5e6d75" stroke-width="4"/><g fill="#a9bac2"><rect x="30" y="60" width="130" height="155"/><rect x="180" y="95" width="90" height="120"/><rect x="430" y="70" width="180" height="145"/></g><g fill="#f4e3b2"><rect x="50" y="80" width="24" height="34"/><rect x="90" y="80" width="24" height="34"/><rect x="455" y="92" width="24" height="34"/><rect x="500" y="92" width="24" height="34"/><rect x="545" y="92" width="24" height="34"/></g><g transform="rotate(-9 330 170)"><rect x="262" y="38" width="136" height="246" rx="18" fill="#1c2226"/><rect x="272" y="52" width="116" height="216" rx="7" fill="#30393f"/><rect x="298" y="128" width="58" height="30" rx="5" fill="none" stroke="#fff" stroke-width="4"/><rect x="358" y="137" width="5" height="12" fill="#fff"/><rect x="303" y="133" width="10" height="20" fill="#e2483d"/></g></svg>`;
const BATTERY = `<svg viewBox="0 0 700 250" role="img" aria-label="Lithium moving between the two sides of a battery"><rect width="700" height="250" rx="8" fill="#1b202b"/><g fill="none" stroke="#5d6880" stroke-width="5"><path d="M70 50h170M70 90h170M70 130h170M70 170h170M70 210h170"/></g><g fill="#5d6880"><rect x="460" y="42" width="170" height="26"/><rect x="460" y="88" width="170" height="26"/><rect x="460" y="134" width="170" height="26"/><rect x="460" y="180" width="170" height="26"/></g><path d="M350 35v185" stroke="#828b9c" stroke-width="2" stroke-dasharray="7 7"/><g fill="#ffb454"><circle cx="110" cy="70" r="9"/><circle cx="170" cy="110" r="9"/><circle cx="130" cy="190" r="9"/><circle cx="290" cy="80" r="9"/><circle cx="325" cy="150" r="9"/><circle cx="395" cy="105" r="9"/><circle cx="430" cy="175" r="9"/></g></svg>`;
const LOAF = `<svg viewBox="0 0 940 250" role="img" aria-label="A loaf of bread"><ellipse cx="470" cy="226" rx="330" ry="16" fill="#eab308"/><path d="M190 190c-40-75 70-140 280-140s320 65 280 140c-14 34-546 34-560 0z" fill="#b8621b"/><path d="M215 175c-22-55 75-105 255-105s277 50 255 105z" fill="#d98634"/><g fill="none" stroke="#ffe3b0" stroke-width="15" stroke-linecap="round"><path d="M315 145q22-38 60-52M430 140q22-42 60-58M548 146q20-36 54-48"/></g></svg>`;

const BASE = `* { box-sizing: border-box; } body { margin: 0; background: var(--page); color: var(--ink); } svg { display: block; width: 100%; height: auto; } a { color: inherit; text-decoration: none; } figcaption { margin-top: 6px; font-size: 13px; opacity: .7; }`;
const FONTS = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Chango&family=IBM+Plex+Mono:wght@400;700&family=IBM+Plex+Sans:wght@400;600;700&family=Libre+Franklin:wght@400;600;700&family=Nunito+Sans:wght@400;700&family=Playfair+Display:wght@800;900&family=Source+Serif+4:wght@400;700&display=swap">`;
const SMALL = `@media (max-width: 940px) { .grid { display: block !important; } aside { display: none; } nav { gap: 16px !important; } nav a:nth-of-type(n+3) { display: none; } }`;
const POST_CSS = `body { --page: #fff; --ink: #191919; --accent: #9b1c31; font: 19px/1.6 "Source Serif 4", Georgia, serif; }
.mast { text-align: center; padding: 16px 0 12px; font: 900 40px/1 "Playfair Display", serif; }
nav { position: sticky; top: 0; z-index: 4; display: flex; justify-content: center; gap: 28px; height: 41px; align-items: center; background: #fff; border-block: 1px solid #191919; font: 600 14px "Libre Franklin", sans-serif; }
.grid { display: grid; grid-template-columns: minmax(0, 640px) 250px; gap: 64px; justify-content: center; padding: 34px 24px 80px; }
.kicker { margin: 0 0 8px; color: var(--accent); font: 700 14px "Libre Franklin", sans-serif; }
h1 { margin: 0 0 12px; font: 800 42px/1.1 "Playfair Display", serif; }
.by { margin: 0 0 18px; color: #666; font: 14px/1.5 "Libre Franklin", sans-serif; }
h2 { margin: 1.5em 0 .4em; font: 800 26px/1.2 "Playfair Display", serif; }
.body p { margin: 0 0 1.1em; }
figure { margin: 0 0 20px; } figcaption { margin-top: 6px; font-size: 13px; opacity: .7; }
aside h3 { margin: 0; padding: 8px 0; border-top: 3px solid #191919; font: 700 15px "Libre Franklin", sans-serif; }
aside p { margin: 0; padding: 12px 0; border-top: 1px solid #ddd; font-size: 16px; line-height: 1.35; }`;
const VOLT_CSS = `body { --page: #12151c; --ink: #cdd3de; --accent: #ffb454; font: 16px/1.75 "IBM Plex Sans", sans-serif; }
nav { display: flex; gap: 26px; align-items: baseline; padding: 22px 40px; font: 14px "IBM Plex Mono", monospace; border-bottom: 1px solid #272c38; }
nav b { margin-right: auto; color: #fff; font-size: 18px; }
.grid { display: grid; grid-template-columns: 190px minmax(0, 700px); gap: 60px; justify-content: center; padding: 44px 24px 80px; }
aside { font: 13px/1.5 "IBM Plex Mono", monospace; color: #828b9c; } aside p { margin: 0 0 10px; }
h1 { margin: 0 0 14px; color: #fff; font: 600 34px/1.22 "IBM Plex Sans", sans-serif; }
.by { margin: 0 0 20px; color: #828b9c; font: 13px "IBM Plex Mono", monospace; }
h2 { margin: 1.8em 0 .5em; color: #fff; font: 600 22px/1.3 "IBM Plex Sans", sans-serif; }
.body p { margin: 0 0 1.2em; } figure { margin: 1.8em 0; }`;
const BREAD_CSS = `body { --page: #fff; --ink: #2b1b3d; --accent: #d9366b; font: 18px/1.7 "Nunito Sans", sans-serif; }
nav { display: flex; justify-content: center; gap: 30px; align-items: center; padding: 14px; background: #ffd23f; font-weight: 700; font-size: 15px; }
nav b { font: 30px/1 "Chango", sans-serif; margin-right: 12px; }
.top { background: #ffd23f; } .top svg { max-width: 940px; margin: 0 auto; }
.grid { max-width: 588px; margin: 0 auto; padding: 34px 24px 80px; }
h1 { margin: 0 0 12px; text-align: center; font: 38px/1.15 "Chango", sans-serif; }
.by { margin: 0 0 18px; text-align: center; font-size: 15px; }
h2 { margin: 1.5em 0 .4em; font: 23px/1.25 "Chango", sans-serif; }
.body p { margin: 0 0 1.1em; }`;

const long = ARTICLES.long;
const short = ARTICLES.short;
const picture = (svg, caption = "") => `<figure><img alt="" src="data:image/svg+xml,${encodeURIComponent(svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"'))}">${caption && `<figcaption>${caption}</figcaption>`}</figure>`;
const body = ({ blocks }, { p = (t) => `<p>${t}</p>`, h = (t) => `<h2>${t}</h2>`, after = {} } = {}) => blocks.map((b, i) => (b.h ? h(b.h) : p(b[2], i)) + (after[i] ?? "")).join("\n");
const html = (title, css, content, fonts) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title>${fonts ? FONTS : ""}${css && `<style>${BASE} img { display: block; width: 100%; } ${css} ${SMALL}</style>`}</head><body>${content}</body></html>`;

export const SITES = {
  // Bare markup, served with a policy that forbids everything. The tests count its passages.
  article: () => html(long.title, "", `<nav><a href="/">Home</a> <a href="/">Subscribe</a></nav><main><article><h1>${long.title}</h1>\n${body(long)}</article></main><aside>Related: ten more articles</aside>`),
  empty: () => "<title>Nothing</title><p></p>",
  // A newspaper: its menu stays on screen, the article sits in a grid.
  post: (fonts) => html(long.title, POST_CSS, `<div class="mast">The Eastmoor Post</div><nav><a>World</a><a>Business</a><a>Science</a><a>Culture</a><a>Opinion</a></nav>
    <div class="grid"><main><p class="kicker">Science</p><h1>${long.title}</h1><p class="by">By Ada Lindqvist, 12 December</p>${picture(STATION, "Nineteen percent, until it wasn't.")}
    <div class="body">${body(long)}</div></main><aside><h3>Most read</h3><p>The village that voted on its own clock</p><p>Why ferries still whistle twice</p><p>A quiet year for the wheat harvest</p></aside></div>`, fonts),
  // A dark blog: every passage in a wrapper of its own, the text styled on a span, a picture on the way.
  volt: (fonts) => html(long.title, `${VOLT_CSS} .row { overflow: hidden; } .row p { font-size: 10px; } .row span { font-size: 16px; }`, `<nav><b>volt&amp;solder</b><a>posts</a><a>teardowns</a><a>about</a></nav>
    <div class="grid"><aside><p>Filed under</p><p>batteries<br>phones<br>repair</p></aside><main><h1>${long.title}</h1><p class="by">2026-12-12 / m. okafor</p>
    <div class="body">${body(long, { p: (t) => `<div class="row"><p><span>${t}</span></p></div>`, h: (t) => `<div class="row"><h2 id="part">${t}</h2></div>`, after: { 29: picture(BATTERY) } })}</div></main></div>`, fonts),
  // A food magazine with a short article and a narrow column.
  loaf: (fonts) => html(short.title, BREAD_CSS, `<nav><b>Half a Loaf</b><a>Recipes</a><a>Baking</a><a>Kitchen science</a></nav><div class="top">${LOAF}</div>
    <div class="grid"><main><h1>${short.title}</h1><p class="by">Words by Jun Park</p><div class="body">${body(short)}</div></main></div>`, fonts),
  // Everything that breaks position: sticky and fixed, a named grid, a list and a quote.
  odd: () => html(long.title, `body { --page: #fdf6e3; --ink: #333; font: 17px/1.6 serif; overflow-x: hidden; } .shell { transform: translateZ(0); overflow: hidden; } article { display: grid; grid-template-columns: 1fr min(600px, 100%) 1fr; } article > * { grid-column: 2; margin: 0 0 1em; } div:empty { display: none; }`,
    `<div class="shell"><article><h1>${long.title}</h1>${body(long, { after: { 4: "<ul><li>First thing on the list, which matters</li><li>Second thing on the list, which matters less</li></ul>", 9: "<blockquote><p>Somebody said this, and it was worth a quote.</p></blockquote>" } })}</article></div>`),
  // Paragraphs that are only line breaks, in an old page.
  breaks: () => html(long.title, "", `<table><tr><td><h1>${long.title}</h1><div>${body(long, { p: (t) => `${t}<br><br>`, h: (t) => `<b>${t}</b><br><br>` })}</div></td></tr></table>`),
  // An app: the page stands still and a part of it scrolls, under a bar.
  app: () => html(long.title, `html, body { height: 100%; } body { --page: #fff; --ink: #222; font: 17px/1.6 sans-serif; display: flex; flex-direction: column; } header { flex: none; height: 56px; background: #ddd; } #scroll { flex: 1; overflow-y: auto; } article { max-width: 640px; margin: 0 auto; }`,
    `<header>App</header><div id="scroll"><article><h1>${long.title}</h1>${body(long)}</article></div>`),
};
export const STRICT = new Set(["article", "empty"]);
