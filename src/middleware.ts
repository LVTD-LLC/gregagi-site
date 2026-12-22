import { defineMiddleware } from 'astro:middleware';
import { normalizeCanonicalPath } from './utils/seo';
import { reportError } from './utils/sentry';

const CANONICAL_HOST = 'gregagi.com';
const WWW_HOST = `www.${CANONICAL_HOST}`;

const splitHeaderValue = (value: string | null) => value?.split(',')[0]?.trim() ?? '';

const handle = async (path: string, next: () => Promise<Response>) => {
  try {
    return await next();
  } catch (error) {
    reportError(error, path);
    throw error;
  }
};

export const onRequest = defineMiddleware((context, next) => {
  const { url } = context;
  const isFileLikeRoute = url.pathname.startsWith('/api/') || /\.[^/]+$/.test(url.pathname);
  if (isFileLikeRoute) {
    return handle(url.pathname, next);
  }

  const { request } = context;
  const host = splitHeaderValue(request.headers.get('x-forwarded-host')) || request.headers.get('host') || url.host;
  const hostWithoutPort = host.replace(/:\d+$/, '');
  const forwardedProto = splitHeaderValue(request.headers.get('x-forwarded-proto'));
  const target = new URL(url);

  let shouldRedirect = false;

  if (hostWithoutPort === WWW_HOST) {
    target.hostname = CANONICAL_HOST;
    target.protocol = 'https:';
    target.port = '';
    shouldRedirect = true;
  }

  // TLS ends at the proxy, so the app sees http. Redirects must still point at https.
  if (hostWithoutPort === CANONICAL_HOST) {
    target.hostname = CANONICAL_HOST;
    target.protocol = 'https:';
    target.port = '';
    if (forwardedProto === 'http') shouldRedirect = true;
  }

  const normalizedPathname = normalizeCanonicalPath(url.pathname);
  if (normalizedPathname !== url.pathname) {
    target.pathname = normalizedPathname;
    shouldRedirect = true;
  }

  if (shouldRedirect) {
    return Response.redirect(target.toString(), 301);
  }

  return handle(url.pathname, next);
});
