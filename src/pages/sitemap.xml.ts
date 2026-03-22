import { getCollection } from 'astro:content';

export const prerender = true;

const STATIC_PATHS = [
  '/',
  '/projects',
  '/blog',
  '/services/openclaw-done-for-you',
  '/services/mvp-done-for-you',
  '/newsletter',
  '/rss.xml',
] as const;

const toAbsoluteUrl = (path: string, site: URL) => new URL(path, site).toString();

export async function GET({ site }: { site: URL }) {
  const posts = await getCollection('blog', ({ data }) => !data.draft);

  const staticUrls = STATIC_PATHS.map((path) => {
    return `<url><loc>${toAbsoluteUrl(path, site)}</loc></url>`;
  });

  const postUrls = posts.map((post) => {
    const postUrl = toAbsoluteUrl(`/blog/${post.slug}/`, site);
    const lastMod = post.data.updatedDate ?? post.data.pubDate;

    return `<url><loc>${postUrl}</loc><lastmod>${lastMod.toISOString()}</lastmod></url>`;
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...staticUrls, ...postUrls].join('\n')}\n</urlset>`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
}
