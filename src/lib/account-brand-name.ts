import type { BrandProfile } from './veloxa-types';

export interface AccountIdentityLike {
  channel?: string;
  accountName?: string;
  handle?: string;
  pageId?: string;
  accountId?: string;
}

const SYNTHETIC_NAME = /^(test account|belum terhubung|instagram business|facebook page|akun uji|brand(\s*\d+)?)$/i;
const SYNTHETIC_HANDLE = /^(@test|@\d+|@brand\d*)$/i;

function identitySlug(value: string | undefined): string {
  return (value || '').trim().toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9]+/g, '');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasRichCasingOrSpaces(value: string): boolean {
  return /\s/.test(value) || (/[A-Z]/.test(value) && /[a-z]/.test(value)) || /[A-Z]{2,}/.test(value);
}

function formatBrandDisplay(raw: string): string {
  const cleaned = raw.trim().replace(/^@+/, '');
  if (!cleaned) return '';
  if (hasRichCasingOrSpaces(cleaned)) return cleaned;
  const parts = cleaned.split(/[._-]+/).filter(Boolean);
  if (parts.length > 1) {
    return parts.map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function isSyntheticPlaceholderAccount(account: AccountIdentityLike): boolean {
  const name = (account.accountName || '').trim();
  const handle = (account.handle || '').trim();
  if (!name && !handle) return true;
  if (SYNTHETIC_NAME.test(name) && (!handle || SYNTHETIC_HANDLE.test(handle))) return true;
  return false;
}

function slugsOverlap(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  return a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a));
}

export function resolveSelectedAccountBrandName(
  savedBusinessName: string,
  selectedAccounts: AccountIdentityLike[],
  allAccounts: AccountIdentityLike[] = [],
): string {
  const trimmedSaved = savedBusinessName.trim();
  const realSelected = selectedAccounts.filter(account => !isSyntheticPlaceholderAccount(account));
  if (!realSelected.length) return trimmedSaved;

  const savedSlug = identitySlug(trimmedSaved);
  if (savedSlug && realSelected.some(account =>
    slugsOverlap(savedSlug, identitySlug(account.accountName)) ||
    slugsOverlap(savedSlug, identitySlug(account.handle)),
  )) {
    return trimmedSaved;
  }

  const primary = realSelected[0];
  const primarySlug = identitySlug(primary.accountName) || identitySlug(primary.handle);
  const pool = [...realSelected, ...allAccounts.filter(account => !isSyntheticPlaceholderAccount(account))];

  const exactRichMatch = pool.find(account => {
    const candidateName = (account.accountName || '').trim();
    if (!candidateName || !hasRichCasingOrSpaces(candidateName)) return false;
    const candidateSlug = identitySlug(candidateName);
    const sameSlug = Boolean(primarySlug && candidateSlug && slugsOverlap(primarySlug, candidateSlug));
    const samePage = Boolean(primary.pageId && account.pageId && primary.pageId === account.pageId && account.channel === 'facebook');
    return sameSlug || samePage;
  });
  if (exactRichMatch?.accountName) {
    return exactRichMatch.accountName.trim();
  }

  const primaryName = (primary.accountName || '').trim();
  if (primaryName && hasRichCasingOrSpaces(primaryName)) {
    return primaryName;
  }
  const formatted = formatBrandDisplay(primaryName || primary.handle || '');
  return formatted || trimmedSaved;
}

export function applySelectedAccountBrand(
  savedBrand: BrandProfile,
  selectedAccounts: AccountIdentityLike[],
  allAccounts: AccountIdentityLike[] = [],
): BrandProfile {
  const resolvedName = resolveSelectedAccountBrandName(savedBrand.businessName, selectedAccounts, allAccounts);
  if (!resolvedName || resolvedName === savedBrand.businessName) return savedBrand;

  const pattern = savedBrand.businessName.trim()
    ? new RegExp(escapeRegExp(savedBrand.businessName.trim()), 'gi')
    : null;
  const swapOwnerName = (value: string | undefined) =>
    pattern && value ? value.replace(pattern, resolvedName) : value;

  return {
    ...savedBrand,
    businessName: resolvedName,
    ...(savedBrand.businessDescription ? { businessDescription: swapOwnerName(savedBrand.businessDescription) } : {}),
    ...(savedBrand.defaultCta ? { defaultCta: swapOwnerName(savedBrand.defaultCta) || savedBrand.defaultCta } : {}),
  };
}
