interface CloudflarePagesEnv {
  API_BASE_URL?: string;
  VITE_API_BASE_URL?: string;
}

interface CloudflarePagesContext {
  request: Request;
  env: CloudflarePagesEnv;
  waitUntil?: (promise: Promise<unknown>) => void;
}

const DEFAULT_API_BASE = 'https://sb-gents-salon.onrender.com';

function resolveSafeApiBase(env: CloudflarePagesEnv): string {
  const candidate = (env.API_BASE_URL || env.VITE_API_BASE_URL || DEFAULT_API_BASE)
    .trim()
    .replace(/\/+$/, '');
  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    const isPrivate =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host === '169.254.169.254';
    if (parsed.protocol === 'https:' && !isPrivate) {
      return `${parsed.protocol}//${parsed.host}`;
    }
  } catch {
    // Fallback to default backend
  }
  return DEFAULT_API_BASE;
}

async function fetchPublicBootstrapWithTimeout(apiBase: string, timeoutMs: number): Promise<Response | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${apiBase}/api/bootstrap?public=1`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return null;
    return res;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export const onRequestGet = async (context: CloudflarePagesContext): Promise<Response> => {
  const apiBase = resolveSafeApiBase(context.env);
  const edgeCache = (caches as unknown as { default?: Cache }).default;
  const cacheKey = new Request(`${new URL(context.request.url).origin}/__edge_public_bootstrap_v1`);

  if (edgeCache) {
    const cached = await edgeCache.match(cacheKey);
    if (cached) {
      // Background wake & refresh Render while returning instant edge snapshot (~40ms)
      const refreshTask = (async () => {
        const fresh = await fetchPublicBootstrapWithTimeout(apiBase, 45000);
        if (fresh) {
          const text = await fresh.text();
          await edgeCache.put(
            cacheKey,
            new Response(text, {
              status: 200,
              headers: {
                'Content-Type': 'application/json; charset=utf-8',
                'Cache-Control': 'public, max-age=86400',
              },
            })
          );
        }
      })();
      if (typeof context.waitUntil === 'function') {
        context.waitUntil(refreshTask);
      }
      return new Response(cached.body, {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      });
    }
  }

  // First-ever edge miss: try up to 2.8s; if Render is still cold-starting, wake it in background
  const live = await fetchPublicBootstrapWithTimeout(apiBase, 2800);
  if (live) {
    const text = await live.text();
    if (edgeCache) {
      const putPromise = edgeCache.put(
        cacheKey,
        new Response(text, {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'public, max-age=86400',
          },
        })
      );
      if (typeof context.waitUntil === 'function') {
        context.waitUntil(putPromise);
      } else {
        await putPromise;
      }
    }
    return new Response(text, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }

  // Render still waking — keep warming edge cache in background and return 504 immediately so UI never blocks
  if (edgeCache && typeof context.waitUntil === 'function') {
    context.waitUntil(
      (async () => {
        const warmed = await fetchPublicBootstrapWithTimeout(apiBase, 50000);
        if (warmed) {
          const text = await warmed.text();
          await edgeCache.put(
            cacheKey,
            new Response(text, {
              status: 200,
              headers: {
                'Content-Type': 'application/json; charset=utf-8',
                'Cache-Control': 'public, max-age=86400',
              },
            })
          );
        }
      })()
    );
  }

  return new Response(JSON.stringify({ warming: true }), {
    status: 504,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
};
