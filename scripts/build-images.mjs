// Turn source photos (scripts/source-images/<name>.jpg) into responsive
// WebP renditions (supported by every current browser) in public/img/murals, plus a tiny blurred
// placeholder (LQIP) baked into src/data/images.json.
//
// Usage: node scripts/build-images.mjs [sourceDir]
import { readdir, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.resolve(process.argv[2] ?? path.join(root, 'scripts/source-images'));
const outDir = path.join(root, 'public/img/murals');
const WIDTHS = [640, 1280];

await mkdir(outDir, { recursive: true });
const files = (await readdir(srcDir)).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort();
const meta = {};

for (const file of files) {
  const name = file.replace(/\.[^.]+$/, '');
  const img = sharp(path.join(srcDir, file)).rotate();
  const { info: { width, height } } = await img.clone().toBuffer({ resolveWithObject: true });
  for (const w of WIDTHS) {
    const resized = img.clone().resize({ width: Math.min(w, width), withoutEnlargement: true });
    await resized.clone().webp({ quality: 74 }).toFile(path.join(outDir, `${name}-${w}.webp`));
  }
  const lqip = await img.clone().resize(24).blur().webp({ quality: 40 }).toBuffer();
  meta[name] = { width, height, lqip: `data:image/webp;base64,${lqip.toString('base64')}` };
  console.log(`✓ ${name} (${width}×${height})`);
}

await writeFile(path.join(root, 'src/data/images.json'), JSON.stringify(meta, null, 2) + '\n');
console.log(`\n${files.length} images → public/img/murals, metadata → src/data/images.json`);
