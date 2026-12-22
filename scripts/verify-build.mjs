import { existsSync, readFileSync } from "node:fs";

const dist = new URL("../dist/", import.meta.url);
const iconSizes = ["16", "32", "48", "128"];
const requiredFiles = [
  "manifest.json",
  "index.html",
  "popup.js",
  "content.js",
  ...iconSizes.map((size) => `icons/icon-${size}.png`)
];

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

for (const size of iconSizes) {
  const iconPath = `icons/icon-${size}.png`;
  if (manifest.icons?.[size] !== iconPath) {
    throw new Error(`Manifest icons entry missing or incorrect for ${size}px.`);
  }
  if (manifest.action?.default_icon?.[size] !== iconPath) {
    throw new Error(`Manifest action default_icon entry missing or incorrect for ${size}px.`);
  }

  const png = readFileSync(new URL(iconPath, dist));
  const pngSignature = "89504e470d0a1a0a";
  if (png.subarray(0, 8).toString("hex") !== pngSignature || png.toString("ascii", 12, 16) !== "IHDR") {
    throw new Error(`Icon is not a valid PNG: ${iconPath}`);
  }
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  if (width !== Number(size) || height !== Number(size)) {
    throw new Error(`Icon ${iconPath} has dimensions ${width}x${height}; expected ${size}x${size}.`);
  }
}

const contentBundle = readFileSync(new URL("content.js", dist), "utf8");
if (/^\s*import\s/m.test(contentBundle)) {
  throw new Error("Content script must be a self-contained bundle.");
}

console.log("Extension package verified: manifest, popup, icons, and self-contained content script are present.");
