import { getCollection } from 'astro:content';

export const prerender = true;

const STATIC_ROUTES = [
  { path: '/', lastMod: '2026-06-12' },
  { path: '/projects', lastMod: '2026-06-12' },
  { path: '/blog', lastMod: '2026-06-12' },
  { path: '/topics', lastMod: '2026-06-12' },
  { path: '/services/openclaw-done-for-you', lastMod: '2026-06-12' },
  { path: '/services/mvp-done-for-you', lastMod: '2026-06-12' },
  { path: '/newsletter', lastMod: '2026-06-12' },
] as const;

const toAbsoluteUrl = (path: string, site: URL) => new URL(path, site).toString();

export async function GET({ site }: { site: URL }) {
  const posts = await getCollection('blog', ({ data }) => !data.draft);
  const topics = [...new Set(posts.flatMap((post) => post.data.tags))]
    .filter((topic) => posts.filter((post) => post.data.tags.includes(topic)).length >= 2)
    .sort();

  const staticUrls = STATIC_ROUTES.map(({ path, lastMod }) => {
    return `<url><loc>${toAbsoluteUrl(path, site)}</loc><lastmod>${lastMod}</lastmod></url>`;
  });

  const topicUrls = topics.map((topic) => {
    return `<url><loc>${toAbsoluteUrl(`/topics/${topic}`, site)}</loc><lastmod>2026-06-12</lastmod></url>`;
  });

  const postUrls = posts.map((post) => {
    const postUrl = toAbsoluteUrl(`/blog/${post.slug}/`, site);
    const lastMod = post.data.updatedDate ?? post.data.pubDate;

    return `<url><loc>${postUrl}</loc><lastmod>${lastMod.toISOString()}</lastmod></url>`;
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...staticUrls, ...topicUrls, ...postUrls].join('\n')}\n</urlset>`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
}
