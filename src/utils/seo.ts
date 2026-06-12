export type SchemaNode = Record<string, unknown>;

export const SITE_URL = 'https://gregagi.com';
export const SITE_NAME = 'GregAGI';
export const DEFAULT_OG_IMAGE_PATH = '/og/gregagi.png';

export const absoluteUrl = (path: string) => new URL(path, SITE_URL).toString();

export const normalizeCanonicalPath = (pathname: string) => {
  if (!pathname || pathname === '/') return '/';
  if (pathname.startsWith('/api/') || /\.[^/]+$/.test(pathname)) return pathname;

  if (pathname.startsWith('/blog/') && pathname !== '/blog/') {
    return pathname.endsWith('/') ? pathname : `${pathname}/`;
  }

  return pathname.replace(/\/+$/, '') || '/';
};

export const serializeJsonLd = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

export const formatTopicName = (tag: string) =>
  tag
    .split('-')
    .map((part) => {
      const preferred: Record<string, string> = {
        ai: 'AI',
        api: 'API',
        astro: 'Astro',
        browserless: 'Browserless',
        caprover: 'CapRover',
        cli: 'CLI',
        codex: 'Codex',
        docker: 'Docker',
        hermes: 'Hermes',
        llm: 'LLM',
        mvp: 'MVP',
        nginx: 'nginx',
        openclaw: 'OpenClaw',
        paperclip: 'Paperclip',
        postiz: 'Postiz',
        seo: 'SEO',
        slack: 'Slack',
        spa: 'SPA',
        ssr: 'SSR',
        ui: 'UI',
        vite: 'Vite',
        vps: 'VPS',
        vue: 'Vue',
      };

      if (preferred[part]) return preferred[part];

      return `${part.charAt(0).toUpperCase()}${part.slice(1)}`;
    })
    .join(' ');

export const breadcrumbSchema = (items: Array<{ name: string; path: string }>): SchemaNode => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map((item, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name: item.name,
    item: absoluteUrl(normalizeCanonicalPath(item.path)),
  })),
});

export const faqSchema = (items: Array<{ question: string; answer: string }>): SchemaNode => ({
  '@type': 'FAQPage',
  mainEntity: items.map((item) => ({
    '@type': 'Question',
    name: item.question,
    acceptedAnswer: {
      '@type': 'Answer',
      text: item.answer,
    },
  })),
});
