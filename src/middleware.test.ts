import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { middleware } from './middleware';

test('normal mode passes pages through and answers Capacitor CORS preflight', async () => {
  const prev = process.env.VELOXA_MAINTENANCE_MODE;
  delete process.env.VELOXA_MAINTENANCE_MODE;
  try {
    const pageResponse = middleware(new NextRequest('https://veloxa.dafinicode.com/'));
    assert.equal(pageResponse.status, 200);
    assert.equal(pageResponse.headers.get('x-middleware-rewrite'), null);

    const preflightResponse = middleware(
      new NextRequest('https://veloxa.dafinicode.com/api/veloxa/content/', {
        method: 'OPTIONS',
        headers: { origin: 'capacitor://localhost' },
      }),
    );
    assert.equal(preflightResponse.status, 204);
    assert.equal(preflightResponse.headers.get('access-control-allow-origin'), 'capacitor://localhost');
  } finally {
    if (prev === undefined) delete process.env.VELOXA_MAINTENANCE_MODE;
    else process.env.VELOXA_MAINTENANCE_MODE = prev;
  }
});

test('maintenance mode rewrites pages and blocks APIs while allowing health, legal pages, and Duitku webhook', async () => {
  const prev = process.env.VELOXA_MAINTENANCE_MODE;
  process.env.VELOXA_MAINTENANCE_MODE = 'true';
  try {
    const homeResponse = middleware(new NextRequest('https://veloxa.dafinicode.com/'));
    assert.equal(homeResponse.status, 503);
    assert.equal(homeResponse.headers.get('retry-after'), '60');
    assert.equal(homeResponse.headers.get('x-middleware-rewrite'), 'https://veloxa.dafinicode.com/maintenance/');

    const apiResponse = middleware(
      new NextRequest('https://veloxa.dafinicode.com/api/veloxa/content/', {
        headers: { origin: 'capacitor://localhost' },
      }),
    );
    assert.equal(apiResponse.status, 503);
    assert.equal(apiResponse.headers.get('access-control-allow-origin'), 'capacitor://localhost');
    const body = (await apiResponse.json()) as { ok: boolean; code: string };
    assert.equal(body.ok, false);
    assert.equal(body.code, 'service_maintenance');

    for (const allowedPath of [
      '/privacy/',
      '/terms/',
      '/maintenance/',
      '/api/veloxa/health/',
      '/api/veloxa/billing-webhook/',
    ]) {
      const allowed = middleware(new NextRequest(`https://veloxa.dafinicode.com${allowedPath}`));
      assert.equal(allowed.status, 200, `${allowedPath} should bypass maintenance rewrite`);
    }
  } finally {
    if (prev === undefined) delete process.env.VELOXA_MAINTENANCE_MODE;
    else process.env.VELOXA_MAINTENANCE_MODE = prev;
  }
});
