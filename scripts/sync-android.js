const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const webDir = path.join(root, 'web');
const wwwDest = path.join(root, 'android', 'app', 'src', 'main', 'assets', 'www');
const mipmapDest = path.join(root, 'android', 'app', 'src', 'main', 'res', 'mipmap-xxxhdpi');

fs.mkdirSync(wwwDest, { recursive: true });
fs.mkdirSync(mipmapDest, { recursive: true });

for (const file of ['index.html', 'styles.css']) {
  const src = path.join(webDir, file);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing ${src}. Run "npm run build:css" first.`);
  }
  fs.copyFileSync(src, path.join(wwwDest, file));
}

fs.copyFileSync(
  path.join(root, 'assets', 'icon.png'),
  path.join(mipmapDest, 'ic_launcher.png')
);

console.log('Synced web assets and launcher icon into android/app/src/main/.');
