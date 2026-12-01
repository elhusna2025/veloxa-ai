import assert from 'node:assert/strict';
import test from 'node:test';
import { parseMobileOAuthDeepLink, resolveVeloxaApiUrl } from './veloxa-mobile-bridge';

test('resolveVeloxaApiUrl keeps relative path on web and prefixes validated HTTPS origin on mobile', () => {
  assert.equal(resolveVeloxaApiUrl('/api/veloxa/content', 'web', 'https://veloxa.dafinicode.com'), '/api/veloxa/content');
  assert.equal(
    resolveVeloxaApiUrl('/api/veloxa/content?workspaceId=ws_1', 'android', 'https://veloxa.dafinicode.com/'),
    'https://veloxa.dafinicode.com/api/veloxa/content?workspaceId=ws_1',
  );
  assert.equal(
    resolveVeloxaApiUrl('/api/veloxa/meta/accounts', 'ios', 'https://veloxa.dafinicode.com'),
    'https://veloxa.dafinicode.com/api/veloxa/meta/accounts',
  );
  assert.throws(() => resolveVeloxaApiUrl('https://evil.example/api', 'android', 'https://veloxa.dafinicode.com'));
  assert.throws(() => resolveVeloxaApiUrl('/api/veloxa/content', 'android', 'http://veloxa.dafinicode.com'));
});

test('parseMobileOAuthDeepLink accepts veloxa://oauth-callback with allowlisted params and rejects untrusted links', () => {
  const valid = parseMobileOAuthDeepLink('veloxa://oauth-callback?meta=connected&token=leaked&billing=return');
  assert.ok(valid);
  assert.equal(valid.get('meta'), 'connected');
  assert.equal(valid.get('billing'), 'return');
  assert.equal(valid.has('token'), false);

  assert.equal(parseMobileOAuthDeepLink('https://veloxa.dafinicode.com/?meta=connected'), null);
  assert.equal(parseMobileOAuthDeepLink('veloxa://other-host?meta=connected'), null);
  assert.equal(parseMobileOAuthDeepLink('veloxa://oauth-callback?unknown=1'), null);
});
