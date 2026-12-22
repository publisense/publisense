import { createHash } from 'node:crypto';
import { copyFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function originOf(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed).origin;
  } catch {
    return null;
  }
}

// App client. Contract in docs/foundation.md.
// 1. Vercel serves dist/404.html, with a real 404 status, for any URL that no
//    file or rewrite in vercel.json matches. It is the app itself, which then
//    renders its NotFound page.
// 2. Stamp dist/sw.js and dist/index.html with a content-only build hash so
//    only real frontend changes produce a byte-different worker, and fresh
//    network-first page loads can tell they already match a waiting worker.
// 3. Preload the Latin Inter variable font and preconnect to Supabase so the
//    browser starts DNS/TLS and primary font download during initial HTML parse.
const postBuildAssets = (supabaseOrigin: string | null): Plugin => {
  let outDir = fileURLToPath(new URL('./dist/', import.meta.url));
  return {
    name: 'publisense-post-build',
    apply: 'build',
    configResolved(config) {
      const resolved = config.build.outDir.endsWith('/') ? config.build.outDir : `${config.build.outDir}/`;
      outDir = resolved.startsWith('/') ? resolved : fileURLToPath(new URL(`./${resolved}`, import.meta.url));
    },
    transformIndexHtml(html) {
      if (!supabaseOrigin) return html;
      const hints = [
        `    <link rel="preconnect" href="${supabaseOrigin}" crossorigin />`,
        `    <link rel="dns-prefetch" href="${supabaseOrigin}" />`,
      ].join('\n');
      return html.replace('</head>', `${hints}\n  </head>`);
    },
    closeBundle() {
      const out = outDir;
      const htmlPath = `${out}index.html`;
      const swPath = `${out}sw.js`;
    let html = readFileSync(htmlPath, 'utf8');
    const swSrc = readFileSync(swPath, 'utf8');

    const interLatin = readdirSync(`${out}assets`).find((f) => /^inter-latin-wght-normal-[\w-]+\.woff2$/.test(f));
    if (interLatin) {
      html = html.replace(
        '</head>',
        `    <link rel="preload" as="font" type="font/woff2" href="/assets/${interLatin}" crossorigin />\n  </head>`,
      );
    }

    const stamp = createHash('sha256').update(html).update(swSrc).digest('hex').slice(0, 8);
    const version = `v1-${stamp}`;
    const stampedHtml = html.replace('</head>', `    <meta name="app-version" content="${version}" />\n  </head>`);
    writeFileSync(htmlPath, stampedHtml);
    copyFileSync(htmlPath, `${out}app.html`);
    copyFileSync(htmlPath, `${out}404.html`);
      writeFileSync(swPath, swSrc.replace("const VERSION = 'v1';", `const VERSION = '${version}';`));
    },
  };
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const supabaseOrigin = originOf(env.VITE_SUPABASE_URL ?? process.env.VITE_SUPABASE_URL);

  return {
    plugins: [react(), tailwindcss(), postBuildAssets(supabaseOrigin)],
    build: {
      outDir: 'dist',
      sourcemap: true,
      // Never base64-inline font files into CSS: CSP `font-src 'self'` rejects
      // `data:font/woff2` URIs and inlining unused unicode subsets bloats index.css.
      assetsInlineLimit: (filePath) => (filePath.endsWith('.woff2') ? false : undefined),
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (
              id.includes('node_modules/react/') ||
              id.includes('node_modules/react-dom/') ||
              id.includes('node_modules/react-router/') ||
              id.includes('node_modules/scheduler/') ||
              id.includes('node_modules/@tanstack/')
            ) {
              return 'react-vendor';
            }
            if (
              id.includes('node_modules/@supabase/') ||
              id.includes('node_modules/iceberg-js/') ||
              id.includes('node_modules/tslib/')
            ) {
              return 'supabase';
            }
            if (id.includes('node_modules/@sentry/')) {
              return 'sentry';
            }
          },
        },
      },
    },
  };
});
