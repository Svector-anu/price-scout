import { cp, mkdir, rm, copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const stage = join(root, "dist", "firefox");

const PAYLOAD = ["content", "popup", "icons"];

async function main() {
  await rm(stage, { recursive: true, force: true });
  await mkdir(stage, { recursive: true });

  for (const dir of PAYLOAD) {
    await cp(join(root, dir), join(stage, dir), { recursive: true });
  }

  await copyFile(join(root, "manifest.firefox.json"), join(stage, "manifest.json"));

  console.log(`Firefox source staged at ${stage}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
