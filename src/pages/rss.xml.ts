import { getCollection } from 'astro:content';

export const prerender = true;

const FEED_TITLE = 'GregAGI Blog';
const FEED_DESCRIPTION = 'Practical notes on shipping products, automation, and applied AI systems.';

const escapeXml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');

export async function GET({ site }: { site: URL }) {
  const posts = (await getCollection('blog', ({ data }) => !data.draft)).sort(
    (a, b) => b.data.pubDate.getTime() - a.data.pubDate.getTime(),
  );

  const feedUrl = new URL('/rss.xml', site).toString();
  const siteUrl = site.toString();
  const latestPubDate = posts[0]?.data.pubDate ?? new Date();

  const itemsXml = posts
    .map((post) => {
      const link = new URL(`/blog/${post.slug}/`, site).toString();
      const description = post.data.description;

      return [
        '<item>',
        `<title>${escapeXml(post.data.title)}</title>`,
        `<link>${escapeXml(link)}</link>`,
        `<guid>${escapeXml(link)}</guid>`,
        `<pubDate>${post.data.pubDate.toUTCString()}</pubDate>`,
        `<description>${escapeXml(description)}</description>`,
        '</item>',
      ].join('');
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0">\n  <channel>\n    <title>${escapeXml(FEED_TITLE)}</title>\n    <link>${escapeXml(siteUrl)}</link>\n    <description>${escapeXml(FEED_DESCRIPTION)}</description>\n    <lastBuildDate>${latestPubDate.toUTCString()}</lastBuildDate>\n    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml" xmlns:atom="http://www.w3.org/2005/Atom" />\n    ${itemsXml}\n  </channel>\n</rss>`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
    },
  });
}
