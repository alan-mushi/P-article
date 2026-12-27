// The sign that a rewrite is in progress: a fountain pen draws one flourish across the dimmed text.
// The ink thins out behind it, and the text lights up where it passes.
const STROKE = 3000; // the pen crosses the text
const REST = 900; // the last of the ink dries before it starts again
const DRIES = 0.42; // how much of the stroke is wet at once
const LOOPS = 3;
const EDGE = 60; // room around the text for the pen itself

const NIB = "M0 0C-1.6-6-6-10.5-5.4-17.5L5.4-17.5C6-10.5 1.6-6 0 0Z";
const BARREL = "M-5.6-20L5.6-20L7-47Q7-52 0-52Q-7-52-7-47Z";

// A point of the flourish, for u from 0 to 1: loops that swell and settle, leaning like handwriting,
// between a long way in and a long way out.
function flourish(u, width, height) {
  const turn = Math.min(1, Math.max(0, (u - 0.1) / 0.74));
  const angle = turn * LOOPS * 2 * Math.PI;
  const swell = Math.sin(Math.PI * turn) ** 0.7;
  const rise = (1 - Math.cos(angle)) * swell * height * 0.42;
  const sway = Math.sin(angle) * swell * width * 0.085;
  const wave = Math.sin(u * 2 * Math.PI) * height * 0.09;
  return { x: width * (0.02 + 0.96 * u) + sway + rise * 0.3, y: height * 0.86 - rise + wave };
}

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

const PLACE = { position: "fixed", top: "0", left: "0", right: "auto", bottom: "auto", "z-index": "2147483646", display: "block", margin: "0", padding: "0", border: "0", "max-width": "none", "max-height": "none", background: "none", "pointer-events": "none" };

// `column` measures the text, `light` says how far it is lit, and `top` is the height of what covers
// the top of the screen. Returns a function that ends the animation.
export function writing({ column, light, background, top }) {
  const { dark, color: page } = background;
  const ink = dark ? "#6fdcc9" : "#0b6158";
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  for (const [name, value] of Object.entries(PLACE)) canvas.style.setProperty(name, value, "important");
  const ctx = canvas.getContext("2d");
  document.documentElement.append(canvas);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const nib = new Path2D(NIB);
  const barrel = new Path2D(BARREL);
  let began = null;
  let frame = 0;

  function pen({ x, y }, tilt, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(0.72 + tilt);
    ctx.lineJoin = "round";
    ctx.strokeStyle = page;
    ctx.lineWidth = 4;
    for (const part of [barrel, nib]) ctx.stroke(part);
    ctx.fillStyle = ink;
    for (const part of [barrel, nib]) ctx.fill(part);
    // The slit and the hole of the nib
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -2);
    ctx.lineTo(0, -11);
    ctx.stroke();
    ctx.fillStyle = page;
    ctx.beginPath();
    ctx.arc(0, -12, 1.5, 0, 7);
    ctx.fill();
    ctx.restore();
  }

  const step = (now) => {
    began ??= now;
    const box = column();
    const height = Math.min(170, box.width * 0.27);
    const width = box.width;
    const scale = devicePixelRatio || 1;
    const size = [width + 2 * EDGE, height + 2 * EDGE];
    if (canvas.width !== Math.round(size[0] * scale)) {
      [canvas.width, canvas.height] = size.map((n) => Math.round(n * scale));
      ["width", "height"].forEach((name, i) => canvas.style.setProperty(name, `${size[i]}px`, "important"));
    }
    // In the upper part of what is being read, wherever the reader has scrolled to.
    const from = Math.max(box.top, top() + 8);
    canvas.style.transform = `translate(${box.left - EDGE}px, ${from + Math.max(0, (innerHeight - from) * 0.3 - height / 2) - EDGE}px)`;

    const time = still ? STROKE * 0.6 : (now - began) % (STROKE + REST);
    const u = ease(Math.min(1, time / STROKE));
    const dry = Math.max(0, time - STROKE) / REST;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, ...size);
    ctx.translate(EDGE, EDGE);
    ctx.lineCap = "round";
    ctx.strokeStyle = ink;
    const parts = 400;
    let before = flourish(0, width, height);
    for (let i = 1; i <= parts * u; i++) {
      const at = flourish(i / parts, width, height);
      const age = (u - i / parts) / DRIES + dry * 1.1;
      if (age < 1) {
        // Broad on the way down and fine on the way up, as a flexible nib writes.
        const down = (at.y - before.y) / (Math.hypot(at.x - before.x, at.y - before.y) || 1);
        ctx.lineWidth = (1.7 + 3.4 * Math.max(0, down) ** 1.5) * (1 - age) ** 0.6;
        ctx.beginPath();
        ctx.moveTo(before.x, before.y);
        ctx.lineTo(at.x, at.y);
        ctx.stroke();
      }
      before = at;
    }
    const tip = flourish(u, width, height);
    const shown = Math.min(1, time / 250) * (1 - Math.min(1, dry * 2.5));
    pen(tip, Math.sin(u * LOOPS * 2 * Math.PI) * 0.07, shown);
    light(width * (0.02 + 0.96 * u), shown);
    if (!still) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  return () => {
    cancelAnimationFrame(frame);
    canvas.remove();
  };
}
