export const prerender = true;

export function GET() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-labelledby="title desc">
  <title id="title">GregAGI</title>
  <desc id="desc">AI automation, MVP delivery, and agent operations by GregAGI.</desc>
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#080b16"/>
      <stop offset="0.55" stop-color="#10182f"/>
      <stop offset="1" stop-color="#081f26"/>
    </linearGradient>
    <linearGradient id="line" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#7df9ff"/>
      <stop offset="1" stop-color="#73ffbc"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <circle cx="1010" cy="80" r="260" fill="#7df9ff" opacity="0.12"/>
  <circle cx="100" cy="560" r="260" fill="#c7adff" opacity="0.12"/>
  <rect x="72" y="72" width="1056" height="486" rx="34" fill="rgba(255,255,255,0.045)" stroke="rgba(170,190,255,0.28)" stroke-width="2"/>
  <text x="110" y="170" fill="#73ffbc" font-family="Inter, ui-sans-serif, system-ui, sans-serif" font-size="30" font-weight="700" letter-spacing="4">AI AUTOMATION · MVP DELIVERY · AGENT OPS</text>
  <text x="110" y="305" fill="#eef2ff" font-family="Inter, ui-sans-serif, system-ui, sans-serif" font-size="96" font-weight="800">GregAGI</text>
  <text x="112" y="385" fill="#c5cee7" font-family="Inter, ui-sans-serif, system-ui, sans-serif" font-size="42" font-weight="500">Operator-grade systems for real business outcomes.</text>
  <rect x="110" y="458" width="410" height="8" rx="4" fill="url(#line)"/>
</svg>`;

  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
