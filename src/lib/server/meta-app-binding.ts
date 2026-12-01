export function currentOrganicMetaAppId() {
  return process.env.META_APP_ID || process.env.META_INSTAGRAM_APP_ID || '';
}

export function matchesConfiguredMetaApp(storedAppId: unknown) {
  const expected = currentOrganicMetaAppId();
  if (process.env.META_REQUIRE_EXACT_APP_ID !== 'true') {
    return storedAppId === undefined || storedAppId === expected;
  }
  return Boolean(expected) && storedAppId === expected;
}
