// Pairs up two versions of the text. A piece with the same words is the same; one that comes from
// the same passage of the article but reads differently was rewritten.
export function compare(before, after) {
  const free = new Set(after);
  const pairs = new Map();
  const pair = (test) => {
    for (const old of before) {
      if (pairs.has(old)) continue;
      const match = [...free].find((piece) => test(old, piece));
      if (!match) continue;
      pairs.set(old, match);
      free.delete(match);
    }
  };
  pair((a, b) => a.text === b.text);
  pair((a, b) => a.source !== undefined && a.source === b.source);
  return {
    pairs,
    gone: before.filter((p) => !pairs.has(p)),
    added: after.filter((p) => free.has(p)),
    rewritten: [...pairs].filter(([a, b]) => a.text !== b.text).map(([, b]) => b),
  };
}
