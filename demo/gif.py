"""Turns the pictures taken by record.js into docs/*.gif, with the cursor drawn in. Needs Pillow."""
import json
from pathlib import Path
from PIL import Image, ImageDraw

ARROW = [(0, 0), (0, 17), (4, 13.4), (6.8, 19.6), (9.6, 18.4), (6.9, 12.4), (12.2, 12.2)]


def cursor(image, x, y, down, scale):
    draw = ImageDraw.Draw(image, "RGBA")
    if down:
        r = 15 * scale
        draw.ellipse((x - r, y - r, x + r, y + r), fill=(11, 97, 88, 70))
    draw.polygon([(x + a * scale * 1.15, y + b * scale * 1.15) for a, b in ARROW], fill=(20, 20, 20, 255), outline=(255, 255, 255, 255), width=2 * scale)


for plan in sorted(Path("artifacts/frames").glob("*.json")):
    shots = json.loads(plan.read_text())
    frames, times = [], []
    for shot in shots:
        image = Image.open(plan.parent / shot["file"]).convert("RGB")
        cursor(image, *(v * shot["scale"] for v in shot["mouse"]), shot["down"], shot["scale"])
        if frames and image.tobytes() == frames[-1].tobytes():
            times[-1] += shot["ms"]
            continue
        frames.append(image)
        times.append(shot["ms"])
    if not frames:
        continue
    # One palette for the whole film, so nothing flickers.
    picks = frames[:: max(1, len(frames) // 8)]
    sample = Image.new("RGB", (frames[0].width, frames[0].height * len(picks) + 300))
    # Small areas of colour would be lost in the picks: the tints of arriving text, and the reds of the sample newspaper.
    for n, colour in enumerate(((198, 237, 232), (22, 63, 63), (155, 28, 49), (226, 72, 61))):
        top = sample.height - 100 * (n + 1)
        sample.paste(colour, (0, top, sample.width, top + 100))
    for i, frame in enumerate(picks):
        sample.paste(frame, (0, i * frame.height))
    palette = sample.quantize(255, dither=Image.Dither.NONE)
    frames = [f.quantize(palette=palette, dither=Image.Dither.NONE) for f in frames]
    out = Path("docs") / f"{plan.stem}.gif"
    frames[0].save(out, save_all=True, append_images=frames[1:], duration=times, loop=0, optimize=False, disposal=1)
    print(out, len(frames), "frames", round(sum(times) / 1000, 1), "s", out.stat().st_size // 1024, "KB")
