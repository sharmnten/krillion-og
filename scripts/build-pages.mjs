import { cp, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SITE } from '../src/config.mjs';
import { documents } from '../src/docs.mjs';
import { homePage, infoPage } from '../src/html.mjs';

const [out, pageUrl, repository = SITE.repository] = process.argv.slice(2);
if (!out || !pageUrl) throw new Error('Usage: npm run build:pages -- <output directory> <site URL> [repository URL]');
const url = new URL(pageUrl);
const site = { ...SITE, origin: url.href.replace(/\/$/, ''), repository, browserOnly: true };
const prefix = url.pathname.replace(/\/$/, '');

async function html(path, body) {
  await mkdir(join(out, path), { recursive: true });
  // Render the shared templates under the Pages project's URL prefix.
  const rebased = body
    .replace(/href="\/(about|privacy)"/g, 'href="/$1/"')
    .replace(/\b(href|src)="\/(?!\/)/g, `$1="${prefix}/`);
  await writeFile(join(out, path, 'index.html'), rebased);
}

await mkdir(out, { recursive: true });
await cp('public/assets', join(out, 'assets'), { recursive: true });
for (const file of ['app.mjs', 'ocean.mjs', 'pages-game.mjs', 'presentation.mjs', 'rules.mjs', 'seascape.mjs', 'sound.mjs', 'style.css']) {
  await cp(join('public', file), join(out, file));
}
await cp('src/demo.mjs', join(out, 'demo.mjs'));
await cp('LICENSE', join(out, 'LICENSE'));
await cp('THIRD_PARTY_NOTICES.md', join(out, 'THIRD_PARTY_NOTICES.md'));
await html('', homePage('en', {}, site));
await html('zh', homePage('zh', {}, site));
for (const path of ['/about', '/privacy']) await html(path.slice(1), infoPage(path, site));
for (const [path, body] of Object.entries(documents(site))) await writeFile(join(out, path.slice(1)), body);
console.log(`Built GitHub Pages site for ${site.origin}/`);
