import { NextResponse, type NextRequest } from 'next/server';

const DEFAULT_MOBILE_ORIGINS = ['capacitor://localhost', 'https://localhost'];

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

export function middleware(request: NextRequest) {
  const origin = request.headers.get('origin');
  const isAllowedMobileOrigin = Boolean(origin && allowedOrigins().has(origin));

  if (request.method === 'OPTIONS' && isAllowedMobileOrigin && origin) {
    return new NextResponse(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, Range',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin',
      },
    });
  }

  const response = NextResponse.next();
  if (isAllowedMobileOrigin && origin) {
    response.headers.set('Access-Control-Allow-Origin', origin);
    response.headers.set('Access-Control-Expose-Headers', 'Content-Type, Content-Length, Accept-Ranges, Content-Range');
    response.headers.set('Vary', 'Origin');
  }
  return response;
}

export const config = {
  matcher: ['/api/veloxa/:path*'],
};
