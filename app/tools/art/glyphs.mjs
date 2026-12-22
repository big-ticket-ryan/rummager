// Draws the map's label font into the format the phone map reads: node tools/art/glyphs.mjs (needs Playwright).
// The browser map uses the font file directly; the phone map only takes ready-made glyph files.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const NAME = 'Barlow-SemiBold';
const font = readFileSync('node_modules/@expo-google-fonts/barlow/600SemiBold/Barlow_600SemiBold.ttf').toString('base64');
const sdf = readFileSync('node_modules/@mapbox/tiny-sdf/index.js', 'utf8').replace('export default class', 'window.TinySDF = class');

const varint = (n) => {
  const out = [];
  for (; n > 127; n = Math.floor(n / 128)) out.push((n % 128) | 128);
  return Buffer.from([...out, n]);
};
const bytes = (field, data) => Buffer.concat([varint(field * 8 + 2), varint(data.length), data]);
const number = (field, n) => Buffer.concat([varint(field * 8), varint(n)]);
const signed = (field, n) => number(field, n < 0 ? -n * 2 - 1 : n * 2);

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<canvas></canvas>');
await page.addScriptTag({ content: sdf });
mkdirSync(`assets/glyphs/${NAME}`, { recursive: true });
for (const start of [0, 8192]) {
  const glyphs = await page.evaluate(
    async ([font, start]) => {
      const face = new FontFace('Label', `url(data:font/ttf;base64,${font})`);
      document.fonts.add(await face.load());
      const draw = new window.TinySDF({ fontFamily: 'Label', fontSize: 24, buffer: 3, radius: 8, cutoff: 0.25 });
      const out = [];
      for (let id = Math.max(start, 32); id < start + 256; id++) {
        if (id >= 127 && id < 160) continue;
        const g = draw.draw(String.fromCodePoint(id));
        out.push({ id, w: g.glyphWidth, h: g.glyphHeight, left: g.glyphLeft, top: g.glyphTop, advance: g.glyphAdvance, data: [...g.data] });
      }
      return out;
    },
    [font, start],
  );
  const stack = [bytes(1, Buffer.from(NAME)), bytes(2, Buffer.from(`${start}-${start + 255}`))];
  for (const g of glyphs) {
    const blank = g.w === 0 || g.h === 0;
    stack.push(
      bytes(3, Buffer.concat([
        number(1, g.id),
        ...(blank ? [] : [bytes(2, Buffer.from(g.data))]),
        number(3, blank ? 0 : g.w),
        number(4, blank ? 0 : g.h),
        signed(5, Math.round(g.left)),
        // Glyph files measure from the top of the line, 27 px above the baseline at this size.
        signed(6, Math.round(g.top) - 27),
        number(7, Math.round(g.advance)),
      ])),
    );
  }
  writeFileSync(`assets/glyphs/${NAME}/${start}-${start + 255}.pbf`, bytes(1, Buffer.concat(stack)));
}
await browser.close();
