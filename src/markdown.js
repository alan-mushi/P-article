// Builds DOM from the small part of Markdown the prompts ask for. Text only: no HTML gets through.
export function inline(text, doc) {
  const out = doc.createDocumentFragment();
  for (const part of text.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|_[^_\s][^_]*_(?!\w)|`[^`]+`)/)) {
    const [, tag, body] =
      (/^\*\*(.+)\*\*$/s.exec(part) && [0, "strong", part.slice(2, -2)]) ||
      (/^([*_])(.+)\1$/s.exec(part) && [0, "em", part.slice(1, -1)]) ||
      (/^`(.+)`$/s.exec(part) && [0, "code", part.slice(1, -1)]) ||
      [];
    if (tag) out.append(Object.assign(doc.createElement(tag), { textContent: body }));
    else if (part) out.append(part);
  }
  return out;
}

export function markdown(text, doc) {
  const out = doc.createDocumentFragment();
  const make = (tag, body) => {
    const el = doc.createElement(tag);
    el.append(inline(body, doc));
    return el;
  };
  let list = null;
  let paragraph = [];
  const flush = () => {
    if (paragraph.length) out.append(make("p", paragraph.join(" ")));
    paragraph = [];
  };
  for (const line of text.split("\n")) {
    const heading = /^(#{1,4})\s+(.+)/.exec(line);
    const item = /^\s*(?:([-*•])|\d+[.)])\s+(.+)/.exec(line);
    const quote = /^>\s?(.*)/.exec(line);
    if (item) {
      flush();
      const tag = item[1] ? "UL" : "OL";
      if (list?.tagName !== tag) out.append((list = doc.createElement(tag)));
      list.append(make("li", item[2]));
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    list = null;
    if (heading) {
      flush();
      out.append(make(`h${Math.max(2, heading[1].length)}`, heading[2]));
    } else if (quote) {
      flush();
      out.append(make("blockquote", quote[1]));
    } else paragraph.push(line.trim());
  }
  flush();
  return out;
}

// Takes the "[12]" off the start of each paragraph and bullet, and keeps it as data-source.
export function takeSources(root) {
  for (const node of root.querySelectorAll("p, li, blockquote")) {
    const text = node.firstChild;
    const mark = text?.nodeType === 3 && /^\s*\[(?:(\d+)\]\s*|\d*$)/.exec(text.data);
    if (!mark) continue;
    text.data = text.data.slice(mark[0].length);
    if (mark[1]) node.dataset.source = mark[1];
  }
  return root;
}
