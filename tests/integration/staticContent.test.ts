import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../..');
const pages = [
  'index.html',
  'generator/index.html',
  'guides/index.html',
  'privacy/index.html',
  'terms/index.html',
  'about/index.html',
];

describe('static content and SEO', () => {
  it('gives every indexable page one H1 and unique metadata', async () => {
    const documents = await Promise.all(pages.map((page) => readFile(resolve(root, page), 'utf8')));
    const titles = documents.map((html) => html.match(/<title>(.*?)<\/title>/s)?.[1]);
    const descriptions = documents.map(
      (html) => html.match(/<meta\s+name="description"\s+content="([^"]+)"/s)?.[1],
    );
    documents.forEach((html) => {
      expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
      expect(html).toMatch(/rel="canonical" href="https:\/\/example\.com\//);
      expect(html).toContain('property="og:title"');
      expect(html).toContain('name="twitter:card"');
    });
    expect(new Set(titles).size).toBe(pages.length);
    expect(new Set(descriptions).size).toBe(pages.length);
  });

  it('keeps FAQ JSON-LD aligned with visible questions and parses all structured data', async () => {
    const home = await readFile(resolve(root, 'index.html'), 'utf8');
    const guides = await readFile(resolve(root, 'guides/index.html'), 'utf8');
    for (const html of [home, guides]) {
      for (const match of html.matchAll(
        /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
      ))
        expect(() => JSON.parse(match[1])).not.toThrow();
    }
    for (const question of [
      'Are my images or videos uploaded?',
      'Can this tool install a sticker in a messaging app?',
      'Why can animated exports take longer?',
      'Will every exported file be accepted?',
    ])
      expect(home.split(question)).toHaveLength(3);
  });

  it('keeps sitemap and robots internally consistent', async () => {
    const sitemap = await readFile(resolve(root, 'public/sitemap.xml'), 'utf8');
    const robots = await readFile(resolve(root, 'public/robots.txt'), 'utf8');
    pages.forEach((page) => {
      const route = page === 'index.html' ? '/' : `/${page.replace('index.html', '')}`;
      expect(sitemap).toContain(`<loc>https://example.com${route}</loc>`);
    });
    expect(robots).toContain('Allow: /');
    expect(robots).toContain('Sitemap: https://example.com/sitemap.xml');
  });
});
