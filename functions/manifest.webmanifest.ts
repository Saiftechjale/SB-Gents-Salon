interface CloudflarePagesEnv {
  API_BASE_URL?: string;
  VITE_API_BASE_URL?: string;
}

interface CloudflarePagesContext {
  request: Request;
  env: CloudflarePagesEnv;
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

export const onRequestGet = async (context: CloudflarePagesContext): Promise<Response> => {
  const apiBase = resolveSafeApiBase(context.env);
  let name = 'SB Gents Salon';
  let shortName = 'SB Salon';
  let description = 'Complete Gents Salon Management System with Live Queue and Booking.';
  let themeColor = '#6C3BF5';
  let backgroundColor = '#0F172A';
  let hasLogo = false;
  let logoVersion = 'default';

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(`${apiBase}/api/branding`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const data = (await res.json()) as {
        name?: string;
        short_name?: string;
        description?: string;
        theme_color?: string;
        background_color?: string;
        has_logo?: boolean;
        logo_version?: string;
      };
      if (typeof data.name === 'string' && data.name.trim()) {
        name = data.name.trim().slice(0, 48);
      }
      if (typeof data.short_name === 'string' && data.short_name.trim()) {
        shortName = data.short_name.trim().slice(0, 12);
      } else {
        shortName = name.slice(0, 12).trim() || 'SB Salon';
      }
      if (typeof data.description === 'string' && data.description.trim()) {
        description = data.description.trim().slice(0, 160);
      }
      if (typeof data.theme_color === 'string' && /^#[0-9a-fA-F]{6}$/.test(data.theme_color)) {
        themeColor = data.theme_color;
      }
      if (typeof data.background_color === 'string' && /^#[0-9a-fA-F]{6}$/.test(data.background_color)) {
        backgroundColor = data.background_color;
      }
      hasLogo = Boolean(data.has_logo);
      if (typeof data.logo_version === 'string' && /^[a-z0-9_-]{1,20}$/i.test(data.logo_version)) {
        logoVersion = data.logo_version;
      }
    }
  } catch {
    // Fallback gracefully to default manifest if backend is waking up
  } finally {
    clearTimeout(timeoutId);
  }

  const iconHref = `/app-icon.png?v=${logoVersion}`;
  const icons = hasLogo
    ? [
        { src: iconHref, sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: iconHref, sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: iconHref, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ]
    : [
        { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ];

  const manifest = {
    id: '/',
    name,
    short_name: shortName,
    description,
    theme_color: themeColor,
    background_color: backgroundColor,
    display: 'standalone',
    start_url: '/',
    scope: '/',
    icons,
  };

  return new Response(JSON.stringify(manifest), {
    status: 200,
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'no-cache, max-age=0, must-revalidate',
    },
  });
};
