// ══════════════════════════════════════════════════════════════════════
//  DocMind CORS Proxy — Cloudflare Worker (Optional / Standalone)
//  Free tier: 100,000 requests/day — no credit card needed
//
//  NOTE: DocMind v1.0.5 Serverless currently supports file uploads only
//  (no URL loader in index.html). Deploy this worker only if you add
//  URL fetching back into index.html and point it to your worker URL
//  (e.g. https://docmind-proxy.YOUR-NAME.workers.dev/?url=https://...).
//
//  DEPLOY STEPS:
//  1. Go to https://workers.cloudflare.com  →  Sign up free
//  2. Click "Create Worker"
//  3. Delete the default code, paste this entire file
//  4. Click "Deploy"
// ══════════════════════════════════════════════════════════════════════

export default {
  async fetch(request) {

    // ── CORS preflight ──────────────────────────────────────────────
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'Access-Control-Allow-Origin':  '*',
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        }
      });
    }

    // ── Get target URL from  ?url=https://...  ──────────────────────
    const { searchParams } = new URL(request.url);
    const targetUrl = searchParams.get('url');

    if (!targetUrl) {
      return json({ error: 'Missing ?url= parameter' }, 400);
    }
    if (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://')) {
      return json({ error: 'Only http/https URLs are allowed' }, 400);
    }

    // ── Fetch the target URL server-side (no CORS restrictions) ─────
    try {
      const res = await fetch(targetUrl, {
        headers: {
          // Real browser User-Agent — avoids most bot-detection blocks
          'User-Agent':      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
          'Accept':          'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          'Accept-Encoding': 'identity',
          'Cache-Control':   'no-cache',
        },
        redirect: 'follow',
      });

      const body        = await res.text();
      const contentType = res.headers.get('content-type') || 'text/html; charset=utf-8';

      return new Response(body, {
        status: res.status,
        headers: {
          'Content-Type':                contentType,
          'Access-Control-Allow-Origin': '*',   // ← allows DocMind to read the response
          'X-Proxied-By':                'docmind-worker',
        },
      });

    } catch (err) {
      return json({ error: `Fetch failed: ${err.message}` }, 500);
    }
  }
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      'Content-Type':                'application/json',
      'Access-Control-Allow-Origin': '*',
    },
  });
}
