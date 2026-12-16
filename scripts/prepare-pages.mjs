import { copyFile, access, writeFile } from "node:fs/promises";
import path from "node:path";

const outputDir = path.resolve("dist/client");
const indexFile = path.join(outputDir, "index.html");

await access(indexFile);
// GitHub Pages serves 404.html for unknown paths. Copying the SPA shell there
// lets direct links such as /dashboard-holding/assistente boot the router.
await copyFile(indexFile, path.join(outputDir, "404.html"));
await writeFile(path.join(outputDir, ".nojekyll"), "");
console.log(`GitHub Pages artifact prepared in ${outputDir}`);
