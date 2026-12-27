// A copy of dist/ whose Claude requests go to the stand-in server.
import { cp, readFile, writeFile, rm } from "node:fs/promises";

export async function prepare(dir, port, { pageAccess = false } = {}) {
  await rm(dir, { recursive: true, force: true });
  await cp("dist", dir, { recursive: true });
  for (const file of ["background.js", "options.js"]) {
    const code = await readFile(`${dir}/${file}`, "utf8");
    await writeFile(`${dir}/${file}`, code.replaceAll("https://api.anthropic.com", `http://127.0.0.1:${port}`));
  }
  // The slider hides its insides from the website. The tests need to look into them.
  const content = await readFile(`${dir}/content.js`, "utf8");
  await writeFile(`${dir}/content.js`, content.replaceAll('mode: "closed"', 'mode: "open"'));
  if (!pageAccess) return;
  const manifest = JSON.parse(await readFile(`${dir}/manifest.json`, "utf8"));
  manifest.host_permissions.push("http://127.0.0.1/*");
  await writeFile(`${dir}/manifest.json`, JSON.stringify(manifest));
}
