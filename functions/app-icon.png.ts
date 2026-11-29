interface CloudflarePagesEnv {
  API_BASE_URL?: string;
  VITE_API_BASE_URL?: string;
  ASSETS?: {
    fetch: (input: Request | URL | string) => Promise<Response>;
  };
}

interface CloudflarePagesContext {
  request: Request;
  env: CloudflarePagesEnv;
}

const DEFAULT_API_BASE = 'https://sb-gents-salon.onrender.com';
const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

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

export const onRequestGet = async (context: CloudflarePagesContext): Promise<Response> => {
  const apiBase = resolveSafeApiBase(context.env);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4500);

  try {
    const res = await fetch(`${apiBase}/api/branding/icon.png`, {
      signal: controller.signal,
    });
    const contentType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (res.ok && ALLOWED_IMAGE_TYPES.has(contentType)) {
      const body = await res.arrayBuffer();
      if (body.byteLength > 0 && body.byteLength <= 512 * 1024) {
        return new Response(body, {
          status: 200,
          headers: {
            'Content-Type': contentType,
            'Cache-Control': 'public, max-age=300',
            'X-Content-Type-Options': 'nosniff',
          },
        });
      }
    }
  } catch {
    // Fall back to bundled static PNG asset
  } finally {
    clearTimeout(timeoutId);
  }

  if (context.env.ASSETS) {
    const fallbackUrl = new URL('/pwa-512x512.png', context.request.url);
    return context.env.ASSETS.fetch(fallbackUrl);
  }
  return new Response('Icon not found', { status: 404 });
};
