import { getCollection } from 'astro:content';

export const prerender = true;

const STATIC_ROUTES = [
  '/',
  '/projects',
  '/blog',
  '/topics',
  '/services/openclaw-done-for-you',
  '/services/mvp-done-for-you',
  '/newsletter',
] as const;

const toAbsoluteUrl = (path: string, site: URL) => new URL(path, site).toString();
const getPostLastMod = (post: Awaited<ReturnType<typeof getCollection<'blog'>>>[number]) => post.data.updatedDate ?? post.data.pubDate;

const latestDate = (dates: Date[]) =>
  dates.reduce<Date | undefined>((latest, date) => {
    if (!latest || date.getTime() > latest.getTime()) return date;

    return latest;
  }, undefined);

const sitemapEntry = (path: string, site: URL, lastMod?: Date) => {
  const lastModTag = lastMod ? `<lastmod>${lastMod.toISOString()}</lastmod>` : '';

  return `<url><loc>${toAbsoluteUrl(path, site)}</loc>${lastModTag}</url>`;
};

export async function GET({ site }: { site: URL }) {
  const posts = await getCollection('blog', ({ data }) => !data.draft);
  const postsWithLastMod = posts.map((post) => ({
    post,
    lastMod: getPostLastMod(post),
  }));
  const latestPostLastMod = latestDate(postsWithLastMod.map(({ lastMod }) => lastMod));
  const topics = [...new Set(posts.flatMap((post) => post.data.tags))]
    .map((topic) => {
      const topicPosts = postsWithLastMod.filter(({ post }) => post.data.tags.includes(topic));

      return {
        topic,
        count: topicPosts.length,
        lastMod: latestDate(topicPosts.map(({ lastMod }) => lastMod)),
      };
    })
    .filter(({ count }) => count >= 2)
    .sort((a, b) => a.topic.localeCompare(b.topic));

  const staticUrls = STATIC_ROUTES.map((path) => {
    const lastMod = path === '/blog' || path === '/topics' ? latestPostLastMod : undefined;

    return sitemapEntry(path, site, lastMod);
  });

  const topicUrls = topics.map(({ topic, lastMod }) => {
    return sitemapEntry(`/topics/${topic}`, site, lastMod);
  });

  const postUrls = postsWithLastMod.map(({ post, lastMod }) => {
    const postUrl = toAbsoluteUrl(`/blog/${post.slug}/`, site);

    return `<url><loc>${postUrl}</loc><lastmod>${lastMod.toISOString()}</lastmod></url>`;
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...staticUrls, ...topicUrls, ...postUrls].join('\n')}\n</urlset>`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
}
