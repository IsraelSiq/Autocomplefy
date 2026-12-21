import { existsSync, readFileSync } from "node:fs";

const dist = new URL("../dist/", import.meta.url);
const requiredFiles = ["manifest.json", "index.html", "popup.js", "content.js"];

for (const file of requiredFiles) {
  if (!existsSync(new URL(file, dist))) {
    throw new Error(`Build output is missing required file: ${file}`);
  }
}

const manifest = JSON.parse(readFileSync(new URL("manifest.json", dist), "utf8"));
if (manifest.manifest_version !== 3) throw new Error("Extension manifest must use Manifest V3.");
if (manifest.action?.default_popup !== "index.html") throw new Error("Popup entry does not match the manifest.");
for (const permission of ["storage", "activeTab", "scripting"]) {
  if (!manifest.permissions?.includes(permission)) {
    throw new Error(`Missing required extension permission: ${permission}`);
  }
}

const contentBundle = readFileSync(new URL("content.js", dist), "utf8");
if (/^\\s*import\\s/m.test(contentBundle)) {
  throw new Error("Content script must be a self-contained bundle.");
}

console.log("Extension package verified: manifest, popup, and self-contained content script are present.");
