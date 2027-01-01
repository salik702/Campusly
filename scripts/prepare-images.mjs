/**
 * Converts the original photographs in /Images into optimised WebP files under
 * public/images/campus/. The originals are never modified or deleted.
 *
 *   npm run prepare:images
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const srcDir = path.join(root, "Images");
const outDir = path.join(root, "public", "images", "campus");
fs.mkdirSync(outDir, { recursive: true });

// Original file -> public photo id (must match scripts/seed-campus.mjs).
const MAP = {
  "basketball.jpeg": "basketball",
  "cafe.jpeg": "cafe",
  "cafe_1.jpeg": "cafe-1",
  "classc.jpeg": "classroom",
  "classc_1.jpeg": "classroom-1",
  "classc_2.jpeg": "classroom-2",
  "HBS1.jpeg": "hbs1",
  "HBS1_1.jpeg": "hbs1-1",
  "HBS1_2.jpeg": "hbs1-2",
  "HBS1_3.jpeg": "hbs1-3",
  "HBS2.jpeg": "hbs2",
  "HBS2_1.jpeg": "hbs2-1",
  "HBS2_2.jpeg": "hbs2-2",
  "HBS2_3.jpeg": "hbs2-3",
  "HBS2_4.jpeg": "hbs2-4",
  "HBS2_5.jpeg": "hbs2-5",
  "HBS2_6.jpeg": "hbs2-6",
  "HBS2_7.jpeg": "hbs2-7",
  "HBS2_8.jpeg": "hbs2-8",
  "lovegarden.jpeg": "lovegarden",
  "playground.jpeg": "playground",
  "RC.jpeg": "rc",
  "RC_1.jpeg": "rc-1",
  "RC_2.jpeg": "rc-2",
};

let converted = 0;
for (const [file, id] of Object.entries(MAP)) {
  const input = path.join(srcDir, file);
  if (!fs.existsSync(input)) {
    console.warn(`skip (missing original): ${file}`);
    continue;
  }
  const out = path.join(outDir, `${id}.webp`);
  const meta = await sharp(input).metadata();
  const portrait = (meta.height ?? 0) > (meta.width ?? 0);
  await sharp(input)
    .rotate()
    .resize({ width: portrait ? 800 : 1280, withoutEnlargement: true })
    .webp({ quality: 78, effort: 5 })
    .toFile(out);
  converted += 1;
}
console.log(`Prepared ${converted} WebP images in public/images/campus (originals untouched).`);
