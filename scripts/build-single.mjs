// Inline the Vite build into one self-contained HTML file (dist-single/packing-list.html),
// handy for sharing or opening the app somewhere that can't host a folder of files.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const dist = 'dist';
let html = readFileSync(join(dist, 'index.html'), 'utf8');

const jsFile = /src="\.\/(assets\/[^"]+\.js)"/.exec(html)[1];
html = html.replace(/\s*<script type="module" crossorigin src="[^"]+"><\/script>/, '');
const js = readFileSync(join(dist, jsFile), 'utf8').replace(/<\/script/gi, '<\\/script');
html = html.replace(/<link rel="stylesheet" crossorigin href="\.\/([^"]+)">/, (_, href) => `<style>${readFileSync(join(dist, href), 'utf8')}</style>`);
html = html.replace(/\s*<link rel="(manifest|icon)"[^>]*>/g, '');
html = html.replace('</body>', () => `<script type="module">${js}</script>\n</body>`);

mkdirSync('dist-single', { recursive: true });
writeFileSync('dist-single/packing-list.html', html);
console.log(`dist-single/packing-list.html ${(html.length / 1024).toFixed(0)} KB`);
