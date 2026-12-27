// Renders the installed app's icons from the site icon:
//   node scripts/app-icons.mjs
// Writes public/icons/icon-{192,512}.png (the mark as it is) and icon-maskable-512.png
// (the mark inside the maskable safe zone, on the light page color). Rerun it whenever icon.svg changes.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const root = path.resolve(import.meta.dirname, "..");
const svg = fs.readFileSync(path.join(root, "src/app/icon.svg"), "utf8");
const out = path.join(root, "public/icons");
// The light --page color in src/app/styles/theme.css.
const PAGE = "#ece6d8";

fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();

async function render(file, size, background) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<style>html,body{margin:0;background:${background ?? "transparent"}}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
  );
  await page.screenshot({ path: path.join(out, file), omitBackground: !background });
}

await render("icon-192.png", 192);
await render("icon-512.png", 512);

// Maskable: launchers crop to any shape inside the central circle of 80% of the icon,
// so the mark's bounding box must fit inside that circle: its diagonal at most 0.8 of the side.
await page.setContent(svg);
const box = await page.evaluate(() => {
  const b = document.querySelector("svg").getBBox();
  return { x: b.x, y: b.y, width: b.width, height: b.height };
});
const side = Math.hypot(box.width, box.height) / 0.8;
const cx = box.x + box.width / 2;
const cy = box.y + box.height / 2;
const viewBox = `${cx - side / 2} ${cy - side / 2} ${side} ${side}`;
const maskable = svg.replace(/viewBox="[^"]*"/, `viewBox="${viewBox}"`);
if (maskable === svg) throw new Error("icon.svg has no viewBox to replace");
await page.setViewportSize({ width: 512, height: 512 });
await page.setContent(`<style>html,body{margin:0;background:${PAGE}}svg{display:block;width:512px;height:512px}</style>${maskable}`);
await page.screenshot({ path: path.join(out, "icon-maskable-512.png") });

await browser.close();
console.log(`wrote ${path.relative(root, out)}/icon-192.png, icon-512.png, icon-maskable-512.png (mark box ${JSON.stringify(box)})`);
