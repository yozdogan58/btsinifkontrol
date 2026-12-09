import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const docsDir = path.join(rootDir, 'docs');

const distAppHtmlPath = path.join(distDir, 'app.html');
const distIndexHtmlPath = path.join(distDir, 'index.html');
const sourceHtmlPath = fs.existsSync(distAppHtmlPath) ? distAppHtmlPath : distIndexHtmlPath;

if (!fs.existsSync(sourceHtmlPath)) {
  console.error('Derlenmiş HTML bulunamadı. Önce vite build çalıştırın.');
  process.exit(1);
}

const standardDistHtml = fs.readFileSync(sourceHtmlPath, 'utf8');

// Ensure dist/index.html exists for GitHub Actions dist deployment & Express production
fs.writeFileSync(distIndexHtmlPath, standardDistHtml, 'utf8');
fs.writeFileSync(path.join(distDir, '.nojekyll'), '', 'utf8');

// Build self-contained single-file HTML for GitHub Pages root (/index.html) & /docs/index.html
let standaloneHtml = standardDistHtml;
const collectedModuleScripts = [];

standaloneHtml = standaloneHtml.replace(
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

standaloneHtml = standaloneHtml.replace(
  /<script\s+[^>]*type=["']module["'][^>]*src=["']([^"']+)["'][^>]*><\/script>/gi,
  (match, src) => {
    const cleanSrc = src.replace(/^\.\//, '').replace(/^\//, '');
    const jsPath = path.join(distDir, cleanSrc);
    if (fs.existsSync(jsPath)) {
      const js = fs.readFileSync(jsPath, 'utf8').replace(/<\/script/gi, '<\\/script');
      collectedModuleScripts.push(`<script type="module">${js}</script>`);
      return '';
    }
    return match;
  }
);

if (collectedModuleScripts.length > 0) {
  standaloneHtml = standaloneHtml.replace(
    /<\/body>/i,
    () => `${collectedModuleScripts.join('\n')}\n  </body>`
  );
}

fs.writeFileSync(path.join(rootDir, 'index.html'), standaloneHtml, 'utf8');
fs.writeFileSync(path.join(rootDir, '.nojekyll'), '', 'utf8');

fs.mkdirSync(docsDir, { recursive: true });
fs.writeFileSync(path.join(docsDir, 'index.html'), standaloneHtml, 'utf8');
fs.writeFileSync(path.join(docsDir, '.nojekyll'), '', 'utf8');

console.log('[GitHub Pages] Kök dizinde /index.html ve /docs/index.html başarıyla oluşturuldu.');
