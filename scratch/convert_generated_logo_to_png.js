const fs = require('fs');
const path = require('path');
const { generateImageAsync } = require('@expo/image-utils');

async function convertLogoToPng() {
  const logoInput = 'C:/Users/telid/.gemini/antigravity-ide/brain/f0f7245a-e947-4256-b7a8-1d545c5e5414/logo-dark.png';
  const assetsDir = path.join(__dirname, '..', 'src', 'assets');

  if (!fs.existsSync(assetsDir)) {
    fs.mkdirSync(assetsDir, { recursive: true });
  }

  const targets = [
    { name: 'icon.png', width: 1024, height: 1024 },
    { name: 'adaptive-icon.png', width: 1024, height: 1024 },
    { name: 'splash-icon.png', width: 1024, height: 1024 },
    { name: 'favicon.png', width: 48, height: 48 },
  ];

  for (const t of targets) {
    const res = await generateImageAsync(
      { projectRoot: process.cwd(), cacheType: 'icon' },
      { src: logoInput, width: t.width, height: t.height, format: 'png', resizeMode: 'contain' }
    );
    const destPath = path.join(assetsDir, t.name);
    fs.writeFileSync(destPath, res.source);
    console.log(`Converted ${t.name} (${t.width}x${t.height}) -> Header: ${res.source.slice(0, 8).toString('hex')}`);
  }

  console.log('All app icon assets converted to genuine 89504e47 PNG successfully!');
}

convertLogoToPng().catch(err => {
  console.error('Conversion error:', err);
  process.exit(1);
});
