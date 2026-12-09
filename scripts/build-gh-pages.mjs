import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

const distAppHtmlPath = path.join(distDir, 'app.html');
const distIndexHtmlPath = path.join(distDir, 'index.html');
const sourceHtmlPath = fs.existsSync(distAppHtmlPath) ? distAppHtmlPath : distIndexHtmlPath;

if (!fs.existsSync(sourceHtmlPath)) {
  console.error('Derlenmiş HTML bulunamadı. Önce vite build çalıştırın.');
  process.exit(1);
}

const standardDistHtml = fs.readFileSync(sourceHtmlPath, 'utf8');
fs.writeFileSync(distIndexHtmlPath, standardDistHtml, 'utf8');
fs.writeFileSync(path.join(distDir, '.nojekyll'), '', 'utf8');

console.log('[Build] dist/index.html oluşturuldu (kök index.html korundu).');
