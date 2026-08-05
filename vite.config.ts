import { readFile, readdir, writeFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv } from 'vite';

const pages = [
  'index.html',
  'generator/index.html',
  'guides/index.html',
  'privacy/index.html',
  'terms/index.html',
  'about/index.html',
  '404.html',
];

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'STICKER_');
  const base = env.STICKER_BASE || '/';
  const siteOrigin = (env.STICKER_SITE_ORIGIN || 'https://example.com').replace(/\/$/, '');

  return {
    base,
    plugins: [
      tailwindcss(),
      {
        name: 'serve-ffmpeg-core-as-raw-assets',
        apply: 'serve',
        configureServer(server) {
          server.middlewares.use(async (request, response, next) => {
            const pathname = new URL(request.url ?? '/', 'http://vite.local').pathname;
            const configuredPrefix = `${base.replace(/\/?$/, '/')}ffmpeg/`;
            const prefix = pathname.startsWith(configuredPrefix)
              ? configuredPrefix
              : pathname.startsWith('/ffmpeg/')
                ? '/ffmpeg/'
                : undefined;
            if (!prefix) return next();
            const filename = pathname.slice(prefix.length);
            if (!['ffmpeg-core.js', 'ffmpeg-core.wasm'].includes(filename)) return next();
            try {
              const asset = await readFile(resolve(process.cwd(), 'public', 'ffmpeg', filename));
              response.statusCode = 200;
              response.setHeader(
                'Content-Type',
                filename.endsWith('.wasm') ? 'application/wasm' : 'text/javascript; charset=utf-8',
              );
              response.setHeader('Cache-Control', 'no-store');
              response.end(asset);
            } catch (error) {
              next(error as Error);
            }
          });
        },
      },
      {
        name: 'rewrite-public-origin',
        async closeBundle() {
          const output = resolve(process.cwd(), 'dist');
          const entries = await readdir(output, { recursive: true, withFileTypes: true });
          await Promise.all(
            entries
              .filter(
                (entry) =>
                  entry.isFile() &&
                  ['.html', '.xml', '.txt', '.webmanifest'].includes(extname(entry.name)),
              )
              .map(async (entry) => {
                const path = resolve(entry.parentPath, entry.name);
                const source = await readFile(path, 'utf8');
                const rewritten = source.replaceAll('https://example.com', siteOrigin);
                if (rewritten !== source) await writeFile(path, rewritten, 'utf8');
              }),
          );
        },
      },
    ],
    build: {
      rollupOptions: {
        input: Object.fromEntries(
          pages.map((page) => [page.replace(/[/.]/g, '_'), resolve(process.cwd(), page)]),
        ),
      },
      sourcemap: true,
    },
  };
});
