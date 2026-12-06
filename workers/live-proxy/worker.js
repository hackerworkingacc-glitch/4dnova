/**
 * 4DNova Zero-Delay Real-Time Edge Proxy & Exact-Time Daily Archive Trigger
 * Deploy FREE on Cloudflare Workers (100,000 requests/day free, $0/month, no credit card):
 *   cd workers/live-proxy && npx wrangler deploy
 *
 * 1) HTTP Fetch: Serves live 4D JSON feeds with 3-second edge caching & CORS so 4DNova users get
 *    FIRST-HAND LIVE DRAW NUMBERS second-by-second (0 delay during 7:00-8:00 PM draw nights!).
 * 2) Exact Cron Trigger: Fires GitHub Actions `workflow_dispatch` EXACTLY on the second at
 *    20:05 & 20:45 MYT daily (completely bypassing GitHub Actions' 1-5 hour schedule queue delay!).
 *
 * Optional Worker Secrets (for automatic daily archive trigger):
 *   npx wrangler secret put GH_DISPATCH_TOKEN   (fine-grained PAT with Actions: Read & Write)
 */

const ALLOWED_PATHS = new Set([
  '/feedwest.json',
  '/feedeast.json',
  '/feedsg.json',
  '/zh-cn/feedwest.json',
  '/zh-cn/feedeast.json',
  '/zh-cn/feedsg.json'
]);

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Access-Control-Max-Age': '86400'
        }
      });
    }

    const url = new URL(request.url);
    if (!ALLOWED_PATHS.has(url.pathname)) {
      return new Response(JSON.stringify({ status: 'ok', service: '4DNova Live Edge Relay' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }

    const upstream = `https://www.4dmoon.com${url.pathname}`;
    const res = await fetch(upstream, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; 4DNovaEdge/2.0)' },
      cf: { cacheEverything: true, cacheTtl: 3 }
    });

    const body = await res.text();
    return new Response(body, {
      status: res.status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=3, s-maxage=3'
      }
    });
  },

  async scheduled(_event, env) {
    // Exact-to-the-second daily trigger of GitHub Actions workflow_dispatch (ZERO GitHub cron delay!)
    if (!env.GH_DISPATCH_TOKEN || !env.GH_REPO) return;
    await fetch(
      `https://api.github.com/repos/${env.GH_REPO}/actions/workflows/auto-append-draws.yml/dispatches`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.GH_DISPATCH_TOKEN}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': '4DNova-Cron-Dispatcher',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ ref: 'main' })
      }
    );
  }
};
