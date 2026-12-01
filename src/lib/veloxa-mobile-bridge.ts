import type { RuntimePlatform, SocialChannelId } from './veloxa-types';

const ALLOWED_DEEP_LINK_PARAMS = ['meta', 'metaAds', 'instagram', 'youtube', 'youtube_upload', 'billing'] as const;

/**
 * Cross-platform runtime bridge for Veloxa AI (Web Browser, Android Capacitor, iOS Capacitor).
 */
export function detectVeloxaRuntimePlatform(): RuntimePlatform {
  if (typeof window === 'undefined') return 'web';
  const cap = (window as unknown as { Capacitor?: { getPlatform?: () => string; isNativePlatform?: () => boolean } }).Capacitor;
  if (cap && typeof cap.getPlatform === 'function') {
    const p = cap.getPlatform();
    if (p === 'android') return 'android';
    if (p === 'ios') return 'ios';
  }
  const ua = window.navigator.userAgent.toLowerCase();
  if (ua.includes('wv') && ua.includes('android')) return 'android';
  return 'web';
}

export function resolveVeloxaApiUrl(
  path: string,
  platform: RuntimePlatform = detectVeloxaRuntimePlatform(),
  configuredOrigin: string = process.env.NEXT_PUBLIC_VELOXA_API_ORIGIN || process.env.NEXT_PUBLIC_APP_ORIGIN || 'https://veloxa.dafinicode.com',
): string {
  if (!path.startsWith('/api/veloxa/')) {
    throw new Error('Alamat layanan Veloxa tidak valid.');
  }
  if (platform === 'web') return path;
  let originUrl: URL;
  try {
    originUrl = new URL(configuredOrigin);
  } catch {
    throw new Error('Origin API Veloxa belum dikonfigurasi.');
  }
  if (originUrl.protocol !== 'https:' || originUrl.search || originUrl.hash || originUrl.username || originUrl.password) {
    throw new Error('Origin API Veloxa harus berupa URL HTTPS resmi.');
  }
  return `${originUrl.origin}${path}`;
}

export async function openExternalVeloxaUrl(
  url: string,
  platform: RuntimePlatform = detectVeloxaRuntimePlatform(),
): Promise<void> {
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    throw new Error('Tautan tujuan tidak valid.');
  }
  if (target.protocol !== 'https:' || target.username || target.password) {
    throw new Error('Tautan tujuan harus menggunakan HTTPS resmi.');
  }
  if (platform === 'web') {
    window.location.assign(target.href);
    return;
  }
  const { Browser } = await import('@capacitor/browser');
  await Browser.open({ url: target.href });
}

export function parseMobileOAuthDeepLink(rawUrl: string): URLSearchParams | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'veloxa:' || parsed.hostname !== 'oauth-callback') {
    return null;
  }
  const safe = new URLSearchParams();
  for (const key of ALLOWED_DEEP_LINK_PARAMS) {
    const val = parsed.searchParams.get(key);
    if (val) safe.set(key, val.slice(0, 64));
  }
  return [...safe.keys()].length > 0 ? safe : null;
}

export function subscribeToMobileOAuthDeepLinks(
  onParams: (params: URLSearchParams) => void,
  platform: RuntimePlatform = detectVeloxaRuntimePlatform(),
): () => void {
  if (platform === 'web' || typeof window === 'undefined') return () => {};
  let disposed = false;
  let handle: { remove: () => Promise<void> } | null = null;
  void import('@capacitor/app')
    .then(async ({ App }) => {
      if (disposed) return;
      handle = await App.addListener('appUrlOpen', ({ url }) => {
        const params = parseMobileOAuthDeepLink(url);
        if (!params) return;
        void import('@capacitor/browser')
          .then(({ Browser }) => Browser.close().catch(() => undefined))
          .catch(() => undefined);
        onParams(params);
      });
    })
    .catch(() => undefined);
  return () => {
    disposed = true;
    void handle?.remove().catch(() => undefined);
  };
}

export async function pickBrandAssetFromDevice(options: {
  mediaType: 'photo' | 'video_reel';
}): Promise<{
  title: string;
  previewUrl: string;
  uploadedFrom: RuntimePlatform;
} | null> {
  const platform = detectVeloxaRuntimePlatform();

  // If running inside Android or iOS Capacitor shell with Camera plugin available
  if (platform !== 'web' && typeof window !== 'undefined') {
    try {
      const { Camera, CameraResultType, CameraSource } = await import('@capacitor/camera');
      const photo = await Camera.getPhoto({
        quality: 90,
        allowEditing: false,
        resultType: CameraResultType.Uri,
        source: CameraSource.Prompt,
      });
      if (photo.webPath) {
        return {
          title: `Aset Kamera/Galeri ${platform.toUpperCase()} · ${new Date().toLocaleTimeString('id-ID')}`,
          previewUrl: photo.webPath,
          uploadedFrom: platform,
        };
      }
    } catch {
      // Fallback to standard file input below if user cancels native sheet
    }
  }

  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(null);
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = options.mediaType === 'video_reel' ? 'video/*,image/*' : 'image/*';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      const objectUrl = URL.createObjectURL(file);
      resolve({
        title: file.name.replace(/\.[^.]+$/, ''),
        previewUrl: objectUrl,
        uploadedFrom: platform,
      });
    };
    input.click();
  });
}

export function getCentralOAuthCallbackUri(channel: SocialChannelId | 'meta_ads'): {
  webCallbackUri: string;
  mobileDeepLinkUri: string;
  oauthProviderLabel: string;
} {
  const providerMap: Record<SocialChannelId | 'meta_ads', string> = {
    instagram: 'Meta Graph API (Instagram Business / Direct Login)',
    facebook: 'Meta Graph API (Facebook Page Publishing)',
    tiktok: 'TikTok Login Kit & Content Posting API (Direct Post)',
    youtube_shorts: 'Google OAuth 2.0 (YouTube Data API v3 Shorts)',
    meta_ads: 'Meta Marketing API (ads_management & ads_read)',
  };

  return {
    webCallbackUri: `https://veloxa.dafinicode.com/api/veloxa/${channel === 'youtube_shorts' ? 'youtube' : channel === 'instagram' ? 'instagram' : 'meta'}/callback`,
    mobileDeepLinkUri: `veloxa://oauth-callback?${channel === 'meta_ads' ? 'metaAds' : channel === 'youtube_shorts' ? 'youtube' : channel}=authorized`,
    oauthProviderLabel: providerMap[channel],
  };
}
