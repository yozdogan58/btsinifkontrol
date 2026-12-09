import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const docsDir = path.join(rootDir, 'docs');

const distHtmlPath = path.join(distDir, 'index.html');
if (!fs.existsSync(distHtmlPath)) {
  console.error('dist/index.html bulunamadı. Önce vite build çalıştırın.');
  process.exit(1);
}

let html = fs.readFileSync(distHtmlPath, 'utf8');

// Inline stylesheet links from dist/assets/
html = html.replace(
  /<link\s+[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi,
  (match, href) => {
    const cleanHref = href.replace(/^\.\//, '').replace(/^\//, '');
    const cssPath = path.join(distDir, cleanHref);
    if (fs.existsSync(cssPath)) {
      const css = fs.readFileSync(cssPath, 'utf8');
      return `<style>${css}</style>`;
    }
    return match;
  }
);

// Inline module script tags from dist/assets/
html = html.replace(
  /<script\s+[^>]*type=["']module["'][^>]*src=["']([^"']+)["'][^>]*><\/script>/gi,
  (match, src) => {
    const cleanSrc = src.replace(/^\.\//, '').replace(/^\//, '');
    const jsPath = path.join(distDir, cleanSrc);
    if (fs.existsSync(jsPath)) {
      const js = fs.readFileSync(jsPath, 'utf8').replace(/<\/script/gi, '<\\/script');
      return `<script type="module">${js}</script>`;
    }
    return match;
  }
);

fs.mkdirSync(docsDir, { recursive: true });
fs.writeFileSync(path.join(docsDir, 'index.html'), html, 'utf8');
fs.writeFileSync(path.join(docsDir, '.nojekyll'), '', 'utf8');
console.log('[GitHub Pages] Tek dosya docs/index.html oluşturuldu.');
