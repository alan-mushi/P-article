// The long levels don't rewrite the article. The model returns an edit plan,
// one line per passage, and this file applies it to the author's own text:
//   12 keep 8
//   13-15 cut 2
//   16 condense 6 | shorter version of the passage
//   17 known 7
// The number after the verb is how much the passage matters, 1 to 9.
import { countWords } from "./levels.js";

const LINE = /^\s*\[?(\d+)(?:\s*[-–]\s*(\d+))?\]?\s+(keep|cut|condense|known)\s+([1-9])\s*(?:\|\s*(.*))?$/i;

export const isEditable = (block) => block.kind !== "heading" && block.kind !== "figure";

export function parsePlan(text, blocks) {
  const editable = blocks.filter(isEditable);
  const taken = new Set();
  const units = [];
  for (const line of text.split("\n")) {
    const m = LINE.exec(line);
    if (!m) continue;
    const from = Number(m[1]);
    const to = m[2] ? Number(m[2]) : from;
    const ids = editable.map((b) => b.id).filter((id) => id >= from && id <= to && !taken.has(id));
    if (!ids.length) continue;
    ids.forEach((id) => taken.add(id));
    const originalWords = ids.reduce((n, id) => n + blocks[id].words, 0);
    let action = m[3].toLowerCase();
    const condensed = (m[5] || "").trim();
    // A "condensed" passage that is missing or isn't shorter is no use: keep the author's.
    if (action === "condense" && (!condensed || countWords(condensed) >= originalWords)) action = "keep";
    units.push({ ids, action, priority: Number(m[4]), condensed: action === "condense" ? condensed : "", originalWords });
  }
  const missing = editable.filter((b) => !taken.has(b.id));
  if (missing.length > editable.length * 0.3) throw new Error("The model's answer was incomplete. Try again.");
  // Passages the model forgot stay in, so nothing disappears without a decision.
  for (const b of missing) units.push({ ids: [b.id], action: "keep", priority: 5, condensed: "", originalWords: b.words });
  return units.sort((a, b) => a.ids[0] - b.ids[0]);
}

const unitWords = (u) => (u.action === "cut" ? 0 : u.action === "keep" ? u.originalWords : countWords(u.condensed));

// A "known" passage explains something the reader already knows. It counts towards the length
// like any other and is taken out at the end, so knowing more gives a shorter read, not other text.
// Models are poor at adding up word counts, so the reading time is settled here:
// over the limit, the least important passages go; under it, important cut ones return.
export function balancePlan(units, blocks, { min, max }) {
  const plan = units.map((u) => (u.action === "known" ? { ...u, action: "keep", known: true } : { ...u }));
  const total = () => planWords(plan, blocks);
  while (total() > max) {
    const kept = plan.filter((u) => u.action !== "cut");
    if (!kept.length) break;
    kept.reduce((low, u) => (u.priority <= low.priority ? u : low)).action = "cut";
  }
  const returnable = plan
    .filter((u) => u.action === "cut" && u.priority >= 5)
    .sort((a, b) => b.priority - a.priority);
  for (const u of returnable) {
    if (total() >= min) break;
    u.action = u.condensed ? "condense" : "keep";
    if (total() > max) u.action = "cut";
  }
  for (const u of plan) if (u.known) u.action = "cut";
  return plan;
}

// A heading stays while anything under it stays. A figure follows the passage before it.
export function visibleBlocks(plan, blocks) {
  const shown = new Set();
  for (const u of plan) if (u.action !== "cut") u.ids.forEach((id) => shown.add(id));
  let previous = true;
  for (const b of blocks) {
    if (b.kind === "figure" && previous) shown.add(b.id);
    if (isEditable(b)) previous = shown.has(b.id);
  }
  blocks.forEach((h, i) => {
    if (h.kind !== "heading") return;
    for (const b of blocks.slice(i + 1)) {
      if (b.kind === "heading" && b.level <= h.level) break;
      if (isEditable(b) && shown.has(b.id)) return void shown.add(h.id);
    }
  });
  return shown;
}

export function planWords(plan, blocks) {
  const shown = visibleBlocks(plan, blocks);
  const rest = blocks.filter((b) => !isEditable(b) && shown.has(b.id)).reduce((n, b) => n + b.words, 0);
  return rest + plan.reduce((n, u) => n + unitWords(u), 0);
}
