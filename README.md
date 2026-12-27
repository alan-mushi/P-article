# Article Slider

![Dragging the slider above an article from the 16 minute original to the key points, then to 4 minutes, and back](docs/hero.gif)

A browser extension for Firefox and Chromium. Open an article, press the toolbar button, and drag the slider to the time you have.

## Install

**[Download article-slider.zip](https://github.com/alan-mushi/P-article/releases/latest/download/article-slider.zip)**. It is ready to use, with nothing to build.

**Chrome, Edge, Brave and other Chromium browsers** (121 or later)

1. Unzip it into a folder you will keep: the browser loads the extension from there.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose that folder, the one with `manifest.json` in it.
4. Click the puzzle piece in the toolbar and pin **Article Slider**, so its button stays visible.

**Firefox** (140 or later)

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on** and choose the zip. If the button isn't in the toolbar, it is behind the puzzle piece.

Firefox removes temporary add-ons when it closes. To keep it installed, Mozilla has to sign it: upload the zip at [addons.mozilla.org](https://addons.mozilla.org/developers/addon/submit/distribution), choose "On your own", and install the signed file you get back.

**Then add a model.** The settings page opens after installing. Paste a Claude API key, which you create at [platform.claude.com](https://platform.claude.com/settings/keys), or point it at any OpenAI-compatible provider, including a model on your own computer.

**To update** in a Chromium browser, download the zip again, replace what is in the folder, and press the reload button on the extension's card. Your settings stay.

## Use

Press the **toolbar button** or `Alt+Shift+S` on an article. The slider appears above its text, in the website itself, and stays at the top of the screen while you read. Press again to take it away and get the page back exactly as it was. The text in these films is a prepared sample, on invented websites.

### Drag to the time you have

![On a newspaper's page, dragging the slider from the 16 minute original to 4 minutes, to the key points and back, with a pen drawing a flourish while the text is rewritten](docs/slider.gif)

The right end is the original, each stop to the left takes about half the time of the next, and the left end is the key points. Moving it mid-read keeps you in the same section.

The slider looks the same on every website. It is white on light pages and dark on dark ones. The text keeps the website's own fonts and colours.

![The dark version, on a dark blog](docs/dark.gif)

### Leave out what you already know

![Unticking a topic strikes through its paragraphs and closes them up, ticking it again brings them back tinted green](docs/include.gif)

The icon beside the slider lists this article's topics. Untick what you know: the text about it is struck through, then closes up, and the read gets shorter. Tick it again and it comes back. If the change is off screen, the page moves to the nearest one. The shorter versions of later articles skip what you unticked too; the original always has everything.

## Settings

- **Model**: your API key and which model to use.
- **Open articles on**: the original, key points, or a number of minutes, which picks the closest stop.
- **Reading speed**: every time on the slider is worked out from it.
- **Your instructions**: anything every shortened version should follow, in your own words.
- **Topics you know**: the whole list, to add to or remove from.

## How each version is made

| Stop | Method |
|---|---|
| Key points | Up to 30 seconds of bullets. Facts only. |
| Under 7 minutes | Rewritten in the author's voice. |
| 7 minutes and up | The author's own paragraphs, left in place, with the rest hidden or trimmed. |
| Original | The website's own text. Nothing is ever removed from the page, only hidden. |

In the longer versions, the model decides what matters and the extension does the counting, so they stay within the time. Rewritten ones are measured, and shortened once more if they run well over. Results are kept, so going back to one is instant and free.

## Privacy

The key, your instructions, the topics you know and saved results stay in the browser. Pressing the button sends nothing, unless you chose to open articles on something other than the original. When you shorten one or open its topics, its text goes to the provider you chose, with your instructions and your topics. The website never gets your key or your settings.

## Limits

It needs an article made of ordinary text. PDFs, and pages that draw their text in frames or canvases, don't work. On a page that loads more text as you scroll, press the button again once the whole article is there.

## Work on it

With [Node.js](https://nodejs.org) 22 or later, `npm install`, then `npm run build` makes a `dist` folder to load in place of the unzipped one. After a change, build again and reload the extension. `npm test` runs the unit tests.

To publish a version, raise `version` in `static/manifest.json` and `package.json`, push, then run the **Release** workflow from the repository's Actions tab. It tests, builds and publishes the zip as a GitHub release. `npm run package` makes the same zip in `artifacts`.

- `src/content.js` runs in the website and ties the rest together: `find.js` finds the article's passages in the page, `view.js` changes them in place, `strip.js` is the slider, `pen.js` the animation.
- `src/background.js` talks to the model. Prompts are in `src/prompts.js`, stops in `src/levels.js`, providers in `src/llm.js`.
- Browser tests need `PLAYWRIGHT` (path to Playwright) for `test/browser/chromium.js` and `sites.js`, and `FIREFOX` and `GECKODRIVER` for `firefox.js`. The invented websites are in `demo/sites.js`.
- `node demo/record.js`, then `python3 demo/gif.py`, films the pictures in `docs/` again (needs `PLAYWRIGHT` and Pillow).
