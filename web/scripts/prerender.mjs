#!/usr/bin/env node
/**
 * Build-time prerendering for crawlable public pages (`/` and `/about`).
 *
 * Runs right after `vite build`:
 * 1. Bundles `src/prerender.tsx` for Node SSR into a temporary `dist-ssr/` dir.
 * 2. Renders `/` into `dist/index.html` and `/about` into `dist/about.html`,
 *    starting from the clean stamped SPA shell `dist/app.html`.
 * 3. Cleans up `dist-ssr/`.
 *
 * Inner SPA routes rewrite to `dist/app.html` in `vercel.json` (and unknown
 * routes serve `dist/404.html`), so they never flash homepage markup before JS
 * boots. Crawler requests to `/b/:key`, `/h/:key`, `/post/:key`, and `/u/:key`
 * go through `api/share.ts`, which swaps the `<!--prerender-start-->…<!--prerender-end-->`
 * block for entity-specific semantic HTML.
 */
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(WEB, 'dist');
const SSR_DIR = join(WEB, 'dist-ssr');
const ROOT_PLACEHOLDER = '<div id="root"></div>';
const PRERENDER_START = '<!--prerender-start-->';
const PRERENDER_END = '<!--prerender-end-->';

const ABOUT_META = {
  title: 'About · Publisense',
  description:
    'How Publisense works: public product feedback ranked by the people who use the software and answered directly by domain-verified teams.',
  url: 'https://publisense.app/about',
};

const TEAMS_META = {
  title: 'Publisense for teams · Public feedback boards your users already use',
  description:
    'Claim your product’s public feedback board free. Triage bugs and feature requests ranked by votes, reply as your verified team, and tell every upvoter when it ships.',
  url: 'https://publisense.app/teams',
};

const CONTACT_META = {
  title: 'Contact sales · Publisense',
  description: 'Talk to the Publisense team about Hub and Enterprise plans, migrations, security review and early access.',
  url: 'https://publisense.app/contact',
};

function escapeAttr(s) {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function applyPageMeta(html, meta) {
  const title = escapeAttr(meta.title);
  const desc = escapeAttr(meta.description);
  const url = escapeAttr(meta.url);
  return html
    .replace(/<title>[^<]*<\/title>/, () => `<title>${title}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, (_, a, b) => `${a}${desc}${b}`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, (_, a, b) => `${a}${title}${b}`)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, (_, a, b) => `${a}${desc}${b}`)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, (_, a, b) => `${a}${url}${b}`)
    .replace(/(<meta name="twitter:title" content=")[^"]*(")/, (_, a, b) => `${a}${title}${b}`)
    .replace(/(<meta name="twitter:description" content=")[^"]*(")/, (_, a, b) => `${a}${desc}${b}`)
    .replace(/(<link rel="canonical" href=")[^"]*(")/, (_, a, b) => `${a}${url}${b}`);
}

function injectRoot(shellHtml, markup) {
  if (!shellHtml.includes(ROOT_PLACEHOLDER)) {
    throw new Error(`Expected ${ROOT_PLACEHOLDER} in dist/app.html`);
  }
  return shellHtml.replace(ROOT_PLACEHOLDER, () => `<div id="root">${PRERENDER_START}${markup}${PRERENDER_END}</div>`);
}

async function main() {
  const shellHtml = readFileSync(join(DIST, 'app.html'), 'utf8');

  try {
    await build({
      root: WEB,
      configFile: false,
      logLevel: 'silent',
      build: {
        ssr: join(WEB, 'src/prerender.tsx'),
        outDir: SSR_DIR,
        emptyOutDir: true,
        rollupOptions: {
          output: {
            format: 'es',
            entryFileNames: 'prerender.mjs',
          },
        },
      },
    });

    const mod = await import(`${pathToFileURL(join(SSR_DIR, 'prerender.mjs')).href}?t=${Date.now()}`);
    if (typeof mod.renderRoute !== 'function' || typeof mod.renderHome !== 'function') {
      throw new Error('prerender entry did not export renderRoute/renderHome');
    }

    const home = await mod.renderHome();
    const aboutMarkup = await mod.renderRoute('/about');
    const teamsMarkup = await mod.renderRoute('/teams');
    const contactMarkup = await mod.renderRoute('/contact');

    writeFileSync(join(DIST, 'index.html'), injectRoot(shellHtml, `${home.markup}${home.bootstrapScript}`));
    writeFileSync(join(DIST, 'about.html'), injectRoot(applyPageMeta(shellHtml, ABOUT_META), aboutMarkup));
    // /teams and /contact style themselves from a code-split stylesheet; link it in
    // the prerendered file so the markup isn't unstyled before the JS chunk loads.
    const teamsCss = readdirSync(join(DIST, 'assets')).find((f) => /^teams-[\w-]+\.css$/.test(f));
    const marketingShell = teamsCss
      ? shellHtml.replace('</head>', () => `  <link rel="stylesheet" href="/assets/${teamsCss}" />\n  </head>`)
      : shellHtml;
    writeFileSync(join(DIST, 'teams.html'), injectRoot(applyPageMeta(marketingShell, TEAMS_META), teamsMarkup));
    writeFileSync(join(DIST, 'contact.html'), injectRoot(applyPageMeta(marketingShell, CONTACT_META), contactMarkup));
    console.log(
      `prerender: wrote dist/index.html (/ ${home.live ? 'with live data' : 'shell only'}), about.html, teams.html and contact.html`,
    );
  } finally {
    rmSync(SSR_DIR, { recursive: true, force: true });
  }
}

await main();
