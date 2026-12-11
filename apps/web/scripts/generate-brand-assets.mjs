// Generates the App's icons, favicon, logo copies and iOS launch screens from
// the Brand's source SVGs in packages/brand/logo (ADR-024: each app generates
// its own sizes into its own public/). Run it after changing a source SVG or
// src/components/shared/launch-screens.ts, and commit the output:
//
//   pnpm --filter @freshcast/web brand:assets

import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const web = path.resolve(import.meta.dirname, "..");
const logoDir = path.resolve(web, "../../packages/brand/logo");
const logo = (file) => readFileSync(path.join(logoDir, file));
const pub = (file) => path.join(web, "public", file);

// Mirrors LAUNCH_BACKGROUND in src/components/shared/theme-color.ts.
const LAUNCH_BACKGROUND = "#20341A";

// Rasterise an SVG at an exact pixel size from its vectors.
async function render(svg, width, height = width) {
  const meta = await sharp(svg).metadata();
  const density = Math.ceil(72 * Math.max(width / meta.width, height / meta.height) * 1.0001);
  return sharp(svg, { density }).resize(width, height, { fit: "contain", background: "#0000" });
}

// A PNG-in-ICO file: each entry holds a whole PNG.
function ico(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, i) => {
    const entry = 6 + 16 * i;
    header.writeUInt8(size >= 256 ? 0 : size, entry);
    header.writeUInt8(size >= 256 ? 0 : size, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map((image) => image.data)]);
}

// The portrait screen sizes listed in launch-screens.ts, if it exists yet.
function launchScreens() {
  const file = path.join(web, "src/components/shared/launch-screens.ts");
  if (!existsSync(file)) return [];
  return [...readFileSync(file, "utf8").matchAll(/\{ width: (\d+), height: (\d+), ratio: (\d) \}/g)].map((m) =>
    m.slice(1).map(Number),
  );
}

const png = (image) => image.png({ compressionLevel: 9 });

await png(await render(logo("app-icon.svg"), 192)).toFile(pub("icons/icon-192.png"));
await png(await render(logo("app-icon.svg"), 512)).toFile(pub("icons/icon-512.png"));
await png(await render(logo("app-icon-full-bleed.svg"), 512)).toFile(pub("icons/icon-512-maskable.png"));
// iOS fills transparency with black and rounds the corners itself.
await png(await render(logo("app-icon-full-bleed.svg"), 180)).toFile(pub("apple-touch-icon.png"));

copyFileSync(path.join(logoDir, "mark.svg"), pub("icons/favicon.svg"));
mkdirSync(pub("brand"), { recursive: true });
for (const file of ["lockup.svg", "lockup-dark.svg", "lockup-reversed.svg"]) {
  copyFileSync(path.join(logoDir, file), pub(`brand/${file}`));
}

// The .ico can't follow the browser's colour scheme, so it keeps the green F.
const favicons = [];
for (const size of [16, 32, 48]) {
  favicons.push({ size, data: await (await render(logo("mark.svg"), size)).png().toBuffer() });
}
writeFileSync(path.join(web, "src/app/favicon.ico"), ico(favicons));

// Launch screens: the reversed lockup centred on LAUNCH_BACKGROUND, 160 CSS px
// wide on a 393 px phone as in Figma, and no wider than 200 CSS px.
const screens = launchScreens();
if (screens.length) mkdirSync(pub("launch"), { recursive: true });
for (const [width, height, ratio] of screens) {
  const lockupWidth = Math.round(Math.min((width * 160) / 393, 200) * ratio);
  const lockupHeight = Math.round((lockupWidth * 587.94) / 1950.42);
  const lockup = await (await render(logo("lockup-reversed.svg"), lockupWidth, lockupHeight)).png().toBuffer();
  await sharp({ create: { width: width * ratio, height: height * ratio, channels: 3, background: LAUNCH_BACKGROUND } })
    .composite([{ input: lockup, gravity: "centre" }])
    .png({ compressionLevel: 9, palette: true })
    .toFile(pub(`launch/launch-${width * ratio}x${height * ratio}.png`));
}

console.log(`Brand assets generated (${screens.length} launch screens).`);
