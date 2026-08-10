const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const logoPath = 'C:/Users/telid/.gemini/antigravity-ide/brain/f0f7245a-e947-4256-b7a8-1d545c5e5414/logo-dark.png';
const logoBuf = fs.readFileSync(logoPath);
const logoPng = PNG.sync.read(logoBuf);

console.log(`Read logo-dark.png: ${logoPng.width}x${logoPng.height}`);

function createIconFromLogo(targetWidth, targetHeight, outputPath) {
  const outPng = new PNG({ width: targetWidth, height: targetHeight });

  // Fill background with Luxury Dark Navy (#0F172A)
  for (let y = 0; y < targetHeight; y++) {
    for (let x = 0; x < targetWidth; x++) {
      const idx = (targetWidth * y + x) << 2;
      outPng.data[idx] = 15;     // R
      outPng.data[idx + 1] = 23;  // G
      outPng.data[idx + 2] = 42;  // B
      outPng.data[idx + 3] = 255; // A
    }
  }

  // Calculate scaling and centering for logo inside target canvas
  const scale = Math.min(targetWidth / logoPng.width, targetHeight / logoPng.height) * 0.85;
  const destW = Math.floor(logoPng.width * scale);
  const destH = Math.floor(logoPng.height * scale);
  const startX = Math.floor((targetWidth - destW) / 2);
  const startY = Math.floor((targetHeight - destH) / 2);

  for (let dy = 0; dy < destH; dy++) {
    for (let dx = 0; dx < destW; dx++) {
      const srcX = Math.floor(dx / scale);
      const srcY = Math.floor(dy / scale);
      
      const srcIdx = (logoPng.width * srcY + srcX) << 2;
      const destX = startX + dx;
      const destY = startY + dy;
      
      if (destX >= 0 && destX < targetWidth && destY >= 0 && destY < targetHeight) {
        const destIdx = (targetWidth * destY + destX) << 2;
        const alpha = logoPng.data[srcIdx + 3] / 255;
        
        if (alpha > 0) {
          outPng.data[destIdx] = Math.round(logoPng.data[srcIdx] * alpha + outPng.data[destIdx] * (1 - alpha));
          outPng.data[destIdx + 1] = Math.round(logoPng.data[srcIdx + 1] * alpha + outPng.data[destIdx + 1] * (1 - alpha));
          outPng.data[destIdx + 2] = Math.round(logoPng.data[srcIdx + 2] * alpha + outPng.data[destIdx + 2] * (1 - alpha));
          outPng.data[destIdx + 3] = 255;
        }
      }
    }
  }

  const outBuffer = PNG.sync.write(outPng);
  fs.writeFileSync(outputPath, outBuffer);
  console.log(`Created icon at ${outputPath} (${targetWidth}x${targetHeight}, ${outBuffer.length} bytes, Header: ${outBuffer.slice(0, 8).toString('hex')})`);
}

const assetsDir = path.join(__dirname, '..', 'src', 'assets');
createIconFromLogo(1024, 1024, path.join(assetsDir, 'icon.png'));
createIconFromLogo(1024, 1024, path.join(assetsDir, 'adaptive-icon.png'));
createIconFromLogo(1024, 1024, path.join(assetsDir, 'splash-icon.png'));
createIconFromLogo(48, 48, path.join(assetsDir, 'favicon.png'));
