// Draws the pin and app icon PNGs from the shapes below: node tools/art/render.mjs (needs Playwright).
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');

const star = 'M0-15 4.4-5.1 15.2-4 7.1 3.2 9.4 13.8 0 8.3-9.4 13.8-7.1 3.2-15.2-4-4.4-5.1Z';
const line = 'fill="none" stroke="#fff" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"';
const sticker = (fill, r, art = '') =>
  `<circle r="${r + 4}" fill="#16244A" opacity=".22" cy="2"/><circle r="${r + 3}" fill="#fff"/><circle r="${r}" fill="${fill}"/>${art}`;
const pins = {
  todo: sticker('#F26A1B', 27, '<circle r="8" fill="#fff"/>'),
  must: sticker('#D6156C', 38, `<path transform="scale(1.6)" d="${star}" fill="#fff"/>`),
  done: sticker('#3E7D3A', 27, `<path d="M-11 1-3 9 12-8" ${line}/>`),
  back: sticker('#8A5A00', 32, `<path d="M12-7A14 14 0 1 0 14 5M13-18V-6H1" ${line}/>`),
  food: sticker('#1F6FB2', 32, `<path d="M-13-10H8V5A8 8 0 0 1 0 13H-5A8 8 0 0 1-13 5ZM8-6H12A5 5 0 0 1 12 5H8" ${line}/>`),
  number: sticker('#D6156C', 38),
};
const tag = `<g transform="rotate(-10)"><circle r="150" fill="#F26A1B"/><path transform="scale(6.6)" d="${star}" fill="#fff"/></g>`;
const icons = {
  'icon.png': [1024, '-256 -256 512 512', `<rect x="-256" y="-256" width="512" height="512" fill="#16244A"/>${tag.replace('150', '188').replace('6.6', '8.2')}`],
  'android-icon-foreground.png': [1024, '-256 -256 512 512', tag],
  'android-icon-monochrome.png': [1024, '-256 -256 512 512', `<mask id="m"><circle r="150" fill="#fff"/><path transform="rotate(-10) scale(6.6)" d="${star}" fill="#000"/></mask><circle r="150" fill="#fff" mask="url(#m)"/>`],
  'favicon.png': [96, '-200 -200 400 400', tag.replace('150', '190').replace('6.6', '8.4')],
};

const browser = await chromium.launch();
const page = await browser.newPage();
async function draw(file, size, box, art) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${box}" style="display:block">${art}</svg>`);
  await page.screenshot({ path: file, omitBackground: true });
}
mkdirSync('assets/pins', { recursive: true });
for (const [name, art] of Object.entries(pins)) await draw(`assets/pins/${name}.png`, 96, '-48 -48 96 96', art);
for (const [name, [size, box, art]] of Object.entries(icons)) await draw(`assets/${name}`, size, box, art);
await browser.close();
