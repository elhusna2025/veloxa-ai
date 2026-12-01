import { NextResponse, type NextRequest } from 'next/server';

const DEFAULT_MOBILE_ORIGINS = ['capacitor://localhost', 'https://localhost'];
const STATIC_ASSET_EXT = /\.(?:svg|png|jpe?g|webp|ico|css|js|woff2?|txt|xml|webmanifest)$/i;
const MAINTENANCE_PASSTHROUGH_PATHS = new Set([
  '/maintenance',
  '/maintenance/',
  '/privacy',
  '/privacy/',
  '/terms',
  '/terms/',
  '/api/veloxa/health',
  '/api/veloxa/health/',
  '/api/veloxa/billing-webhook',
  '/api/veloxa/billing-webhook/',
]);

function allowedOrigins(): Set<string> {
  const result = new Set(DEFAULT_MOBILE_ORIGINS);
  const extra = (process.env.VELOXA_ALLOWED_MOBILE_ORIGINS || '')
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);
  for (const candidate of extra) {
    try {
      const parsed = new URL(candidate);
      if (parsed.origin === candidate && (parsed.protocol === 'https:' || parsed.protocol === 'capacitor:')) {
        result.add(candidate);
      }
    } catch {
      // Ignore malformed origin entries.
    }
  }
  return result;
}

function resolveAllowedMobileOrigin(request: NextRequest, isApiRoute: boolean): string | null {
  if (!isApiRoute) return null;
  const origin = request.headers.get('origin');
  return origin && allowedOrigins().has(origin) ? origin : null;
}

function attachMobileCors(response: NextResponse, allowedOrigin: string | null): NextResponse {
  if (!allowedOrigin) return response;
  response.headers.set('Access-Control-Allow-Origin', allowedOrigin);
  response.headers.set('Access-Control-Expose-Headers', 'Content-Type, Content-Length, Accept-Ranges, Content-Range');
  response.headers.set('Vary', 'Origin');
  return response;
}

function isMaintenanceBypass(pathname: string): boolean {
  return (
    pathname.startsWith('/_next/') ||
    STATIC_ASSET_EXT.test(pathname) ||
    MAINTENANCE_PASSTHROUGH_PATHS.has(pathname)
  );
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isApiRoute = pathname.startsWith('/api/veloxa/');
  const allowedOrigin = resolveAllowedMobileOrigin(request, isApiRoute);

  if (request.method === 'OPTIONS' && allowedOrigin) {
    return new NextResponse(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, Range',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin',
      },
    });
  }

  if (process.env.VELOXA_MAINTENANCE_MODE === 'true' && !isMaintenanceBypass(pathname)) {
    if (isApiRoute) {
      const apiResponse = NextResponse.json(
        {
          ok: false,
          code: 'service_maintenance',
          error: 'Veloxa AI sedang dalam pemeliharaan terjadwal. Silakan coba lagi beberapa saat lagi.',
        },
        {
          status: 503,
          headers: {
            'Retry-After': '60',
            'Cache-Control': 'no-store',
          },
        },
      );
      return attachMobileCors(apiResponse, allowedOrigin);
    }

    return NextResponse.rewrite(new URL('/maintenance/', request.url), {
      status: 503,
      headers: {
        'Retry-After': '60',
        'Cache-Control': 'no-store',
        'x-veloxa-maintenance': '1',
      },
    });
  }

  return attachMobileCors(NextResponse.next(), allowedOrigin);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
