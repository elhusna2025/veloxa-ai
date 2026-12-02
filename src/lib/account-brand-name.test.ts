import assert from 'node:assert/strict';
import test from 'node:test';
import { applySelectedAccountBrand, resolveSelectedAccountBrandName } from './account-brand-name';
import { blankBusinessProfile } from './business-context';

test('resolveSelectedAccountBrandName prefers checked social brand identity over owner personal name', () => {
  const allAccounts = [
    { channel: 'facebook', accountId: '101', pageId: '101', accountName: 'Students FEST', handle: 'Students FEST' },
    { channel: 'instagram', accountId: '201', pageId: '101', accountName: 'students_fest', handle: '@students_fest' },
    { channel: 'facebook', accountId: '102', pageId: '102', accountName: 'SINDO IP', handle: 'SINDO IP' },
  ];

  // Checking IG @students_fest resolves to canonical mixed-case FB Page name "Students FEST".
  assert.equal(
    resolveSelectedAccountBrandName('Danu Saputra', [allAccounts[1]], allAccounts),
    'Students FEST',
  );

  // IG-only handle without matching FB Page still formats cleanly instead of personal name.
  assert.equal(
    resolveSelectedAccountBrandName('Danu Saputra', [{ channel: 'instagram', accountName: 'kopi_senja', handle: '@kopi_senja' }]),
    'Kopi Senja',
  );

  // Saved official brand casing is kept when account identity matches it.
  assert.equal(
    resolveSelectedAccountBrandName('Cendekia AI', [{ channel: 'instagram', accountName: 'cendekiaai', handle: '@cendekia.ai' }]),
    'Cendekia AI',
  );

  // Synthetic test placeholders never overwrite saved brand identity.
  assert.equal(
    resolveSelectedAccountBrandName('Cendekia AI', [{ channel: 'instagram', accountName: 'Test account', handle: '@test' }]),
    'Cendekia AI',
  );
  assert.equal(
    resolveSelectedAccountBrandName('Berez Coffee', [{ channel: 'instagram', accountName: 'Brand 0', handle: '@brand0' }]),
    'Berez Coffee',
  );
});

test('applySelectedAccountBrand updates businessName and owner-name boilerplate without mutating source profile', () => {
  const saved = {
    ...blankBusinessProfile('ws_1', 'primary', 'Danu Saputra'),
    businessDescription: 'Danu Saputra menyelenggarakan acara belajar dan kompetisi.',
    defaultCta: 'Daftar bersama Danu Saputra.',
  };

  const resolved = applySelectedAccountBrand(
    saved,
    [{ channel: 'instagram', accountName: 'students_fest', handle: '@students_fest' }],
    [{ channel: 'facebook', accountName: 'Students FEST', handle: 'Students FEST' }],
  );

  assert.equal(resolved.businessName, 'Students FEST');
  assert.equal(resolved.businessDescription, 'Students FEST menyelenggarakan acara belajar dan kompetisi.');
  assert.equal(resolved.defaultCta, 'Daftar bersama Students FEST.');
  assert.equal(saved.businessName, 'Danu Saputra');
});
