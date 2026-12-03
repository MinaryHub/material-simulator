const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const webDir = path.join(root, 'web');
const wwwDest = path.join(root, 'android', 'app', 'src', 'main', 'assets', 'www');
const jsSrc = path.join(webDir, 'js');
const jsDest = path.join(wwwDest, 'js');
const mipmapDest = path.join(root, 'android', 'app', 'src', 'main', 'res', 'mipmap-xxxhdpi');

fs.mkdirSync(wwwDest, { recursive: true });
fs.mkdirSync(jsDest, { recursive: true });
fs.mkdirSync(mipmapDest, { recursive: true });

for (const file of ['index.html', 'styles.css']) {
  const src = path.join(webDir, file);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing ${src}. Run "npm run build:css" first.`);
  }
  fs.copyFileSync(src, path.join(wwwDest, file));
}

for (const file of fs.readdirSync(jsSrc)) {
  if (file.endsWith('.js')) {
    fs.copyFileSync(path.join(jsSrc, file), path.join(jsDest, file));
  }
}

fs.copyFileSync(
  path.join(root, 'assets', 'icon.png'),
  path.join(mipmapDest, 'ic_launcher.png')
);

console.log('Synced web HTML/CSS/JS modules and launcher icon into android/app/src/main/.');
