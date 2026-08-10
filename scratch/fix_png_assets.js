const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

function createSolidPng(width, height, r, g, b, a, outputPath) {
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (width * y + x) << 2;
      png.data[idx] = r;     // Red
      png.data[idx + 1] = g; // Green
      png.data[idx + 2] = b; // Blue
      png.data[idx + 3] = a; // Alpha
    }
  }

  // Draw gold "SKC" box in center
  const boxW = Math.floor(width * 0.5);
  const boxH = Math.floor(height * 0.5);
  const startX = Math.floor((width - boxW) / 2);
  const startY = Math.floor((height - boxH) / 2);

  for (let y = startY; y < startY + boxH; y++) {
    for (let x = startX; x < startX + boxW; x++) {
      const idx = (width * y + x) << 2;
      png.data[idx] = 212;   // Gold R
      png.data[idx + 1] = 175;// Gold G
      png.data[idx + 2] = 55; // Gold B
      png.data[idx + 3] = 255;
    }
  }

  const buffer = PNG.sync.write(png);
  fs.writeFileSync(outputPath, buffer);
  console.log(`Generated valid PNG at ${outputPath} (${buffer.length} bytes), Header: ${buffer.slice(0, 8).toString('hex')}`);
}

const assetsDir = path.join(__dirname, '..', 'src', 'assets');
if (!fs.existsSync(assetsDir)) {
  fs.mkdirSync(assetsDir, { recursive: true });
}

// Dark Navy (#0F172A) background with Gold accent box
createSolidPng(1024, 1024, 15, 23, 42, 255, path.join(assetsDir, 'icon.png'));
createSolidPng(1024, 1024, 15, 23, 42, 255, path.join(assetsDir, 'adaptive-icon.png'));
createSolidPng(1024, 1024, 15, 23, 42, 255, path.join(assetsDir, 'splash-icon.png'));
createSolidPng(48, 48, 15, 23, 42, 255, path.join(assetsDir, 'favicon.png'));
