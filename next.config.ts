// Node.js v25+ introduces an incomplete global localStorage when --localstorage-file is missing.
// This safely deletes it so Server Components and SSR evaluate gracefully.
if (typeof globalThis.localStorage !== 'undefined' && typeof globalThis.localStorage.getItem !== 'function') {
  try {
    delete (globalThis as Record<string, unknown>).localStorage;
  } catch {
    // ignore
  }
}

import type { NextConfig } from 'next';

const isMobileExport = process.env.NEXT_OUTPUT_EXPORT === 'true';
const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
  { key: 'Permissions-Policy', value: 'camera=(), geolocation=(), microphone=()' },
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV !== 'production' ? " 'unsafe-eval'" : ''} https://apis.google.com`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "media-src 'self' blob: https:",
      "font-src 'self' data:",
      "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com https://*.firebasestorage.app https://veloxa.dafinicode.com",
      "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com",
    ].join('; '),
  },
];
const reelsFonts = './src/lib/server/fonts/inter/*';
const youtubeProbeFiles = [
  `./node_modules/.veloxa-youtube-ffprobe/${process.platform}-${process.arch}/ffprobe`,
  `./node_modules/.veloxa-youtube-ffprobe/${process.platform}-${process.arch}/LICENSE.txt`,
];
const blenderScripts = './scripts/dawnwritten-3d/blender/*.py';
const youtubeProductionFiles = [blenderScripts, ...youtubeProbeFiles, reelsFonts, './src/lib/server/dawnwritten/*',
  './node_modules/next/dist/compiled/@vercel/og/noto-sans-v27-latin-regular.ttf',
  './node_modules/@ffmpeg-installer/ffmpeg/index.js', './node_modules/@ffmpeg-installer/ffmpeg/package.json',
  './node_modules/@ffmpeg-installer/ffmpeg/lib/verify-file.js',
  `./node_modules/@ffmpeg-installer/${process.platform}-${process.arch}/ffmpeg`,
  `./node_modules/@ffmpeg-installer/${process.platform}-${process.arch}/package.json`,
];

const nextConfig: NextConfig = {
  ...(isMobileExport ? { output: 'export' } : {}),
  devIndicators: false,
  outputFileTracingRoot: process.cwd(),
  serverExternalPackages: ['@ffmpeg-installer/ffmpeg', 'ffprobe-static', 'openai', 'ws'],
  outputFileTracingIncludes: {
    '/api/veloxa/youtube/productions': youtubeProductionFiles,
    '/api/veloxa/youtube/productions/*': youtubeProductionFiles,
    '/api/veloxa/youtube/uploads/*/action': youtubeProbeFiles,
    '/api/veloxa/content': ['./public/reels/*.mp4', './public/reels/motion/*.mp4', reelsFonts, './node_modules/next/dist/compiled/@vercel/og/noto-sans-v27-latin-regular.ttf', './node_modules/@ffmpeg-installer/ffmpeg/index.js', './node_modules/@ffmpeg-installer/ffmpeg/package.json', './node_modules/@ffmpeg-installer/ffmpeg/lib/verify-file.js', `./node_modules/@ffmpeg-installer/${process.platform}-${process.arch}/ffmpeg`, `./node_modules/@ffmpeg-installer/${process.platform}-${process.arch}/package.json`, './node_modules/ffprobe-static/index.js', './node_modules/ffprobe-static/package.json', `./node_modules/ffprobe-static/bin/${process.platform}/${process.arch}/ffprobe`],
    '/api/veloxa/autonomy/tick': [blenderScripts, './src/lib/server/dawnwritten/*', ...youtubeProbeFiles, reelsFonts, './node_modules/next/dist/compiled/@vercel/og/noto-sans-v27-latin-regular.ttf', './node_modules/@ffmpeg-installer/ffmpeg/index.js', './node_modules/@ffmpeg-installer/ffmpeg/package.json', './node_modules/@ffmpeg-installer/ffmpeg/lib/verify-file.js', `./node_modules/@ffmpeg-installer/${process.platform}-${process.arch}/ffmpeg`, `./node_modules/@ffmpeg-installer/${process.platform}-${process.arch}/package.json`, './node_modules/ffprobe-static/index.js', './node_modules/ffprobe-static/package.json', `./node_modules/ffprobe-static/bin/${process.platform}/${process.arch}/ffprobe`],
  },
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
  reactStrictMode: true,
  ...(!isMobileExport
    ? {
        async headers() {
          return [{ source: '/:path*', headers: securityHeaders }];
        },
      }
    : {}),
};

export default nextConfig;
