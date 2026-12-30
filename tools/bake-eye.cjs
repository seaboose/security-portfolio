// Precompute the original registered iris and glint correction at build time.
// Run with Node + Playwright and set CHROMIUM_PATH if using a local browser.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..', 'assets');

async function bake() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage();
    const data = fs.readFileSync(path.join(root, 'silver-eye.png')).toString('base64');
    const variants = await page.evaluate(async bytes => {
      const source = new Image();
      source.src = 'data:image/png;base64,' + bytes;
      await source.decode();
      function print(n) {
        const layer = document.createElement('canvas');
        layer.width = layer.height = n;
        const ctx = layer.getContext('2d');
        ctx.scale(n / 1254, n / 1254);
        // Map the optical center to the middle of the texture rather than the page.
        ctx.drawImage(source, 4, 21, 1254, 1254);
        // Sample neighboring sectors of the same iris for the two baked-in
        // reflections. Both renderers and the return button share this surface.
        const patch = document.createElement('canvas');
        patch.width = patch.height = n;
        const c = patch.getContext('2d');
        c.scale(n / 1254, n / 1254);
        function sector(x, y, inside, outside, angle) {
          c.clearRect(0, 0, 1254, 1254);
          c.save();
          c.translate(627, 627);
          c.rotate(angle);
          c.translate(-627, -627);
          c.drawImage(source, 4, 21, 1254, 1254);
          c.restore();
          c.save();
          c.globalCompositeOperation = 'destination-in';
          const feather = c.createRadialGradient(x, y, inside, x, y, outside);
          feather.addColorStop(0, '#000');
          feather.addColorStop(1, '#0000');
          c.fillStyle = feather;
          c.fillRect(0, 0, 1254, 1254);
          c.restore();
          ctx.drawImage(patch, 0, 0, 1254, 1254);
        }
        sector(775, 461, 55, 134, -1.78);
        sector(320, 325, 117, 174, 1.19);
        return layer;
      }
      const full = print(1254);
      const first = document.createElement('canvas');
      first.width = first.height = 384;
      const ctx = first.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(full, 0, 0, 384, 384);
      return [first, print(768), full].map(layer => [
        layer.width,
        layer.toDataURL('image/webp', layer === first ? 0.85 : 0.95),
      ]);
    }, data);
    for (const [width, encoded] of variants) {
      if (!encoded.startsWith('data:image/webp;base64,')) throw Error('No WebP encoder');
      const file = path.join(root, 'silver-' + width + '.webp');
      const bytes = Buffer.from(encoded.split(',')[1], 'base64');
      fs.writeFileSync(file, bytes);
      console.log(width, bytes.length);
    }
  } finally {
    await browser.close();
  }
}
bake().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
