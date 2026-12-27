import { build } from "esbuild";
import { cp, rm } from "node:fs/promises";

await rm("dist", { recursive: true, force: true });
await cp("static", "dist", { recursive: true });
await build({
  entryPoints: ["src/background.js", "src/content.js", "src/options.js"],
  bundle: true,
  format: "iife",
  target: ["chrome121", "firefox140"],
  outdir: "dist",
  legalComments: "eof",
});
