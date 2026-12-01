/**
 * Cloudflare Worker opsional sebagai pengaman lapisan luar (Edge Fallback) untuk veloxa.dafinicode.com.
 *
 * Cara kerja:
 * - Meneruskan seluruh permintaan secara normal ke origin (Firebase App Hosting).
 * - Jika infrastruktur upstream (mis. Google Front End / Cloud Run) mengembalikan 502, 503, atau 504
 *   berupa HTML mentah tanpa penanda aplikasi Veloxa (`x-veloxa-maintenance: 1`), Worker menyajikan
 *   halaman pemeliharaan bergaya Veloxa agar pengunjung tidak melihat layar error polos.
 * - Respons JSON API atau halaman `/maintenance/` resmi dari Veloxa tetap diteruskan apa adanya.
 */

const MAINTENANCE_HTML = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>Veloxa AI — Pemeliharaan Layanan</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100dvh;
      display: grid;
      place-items: center;
      padding: max(20px, env(safe-area-inset-top)) max(20px, env(safe-area-inset-right)) max(20px, env(safe-area-inset-bottom)) max(20px, env(safe-area-inset-left));
      background: #F6F7F9;
      color: #171717;
      font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      line-height: 1.6;
    }
    .card {
      width: 100%;
      max-width: 560px;
      background: #FFFFFF;
      border: 1px solid #E5E5E5;
      border-radius: 12px;
      padding: 28px;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.025);
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      font-weight: 600;
      font-size: 18px;
      margin-bottom: 18px;
    }
    .mark {
      width: 32px;
      height: 32px;
      display: grid;
      place-items: center;
      border-radius: 8px;
      background: #682943;
      color: #FFFFFF;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 4px 12px;
      border-radius: 6px;
      border: 1px solid #F2D6E0;
      background: #FAF2F5;
      color: #A92E5D;
      font-size: 13px;
      font-weight: 500;
    }
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      background: #A92E5D;
    }
    h1 {
      margin: 16px 0 10px;
      font-size: clamp(1.5rem, 4vw, 1.875rem);
      line-height: 1.25;
      letter-spacing: -0.02em;
    }
    p {
      margin: 0;
      color: #525252;
      font-size: 16px;
    }
    .actions {
      margin-top: 24px;
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }
    button {
      min-height: 44px;
      padding: 10px 20px;
      border-radius: 8px;
      border: 1px solid #171717;
      background: #171717;
      color: #FFFFFF;
      font: inherit;
      font-size: 15px;
      font-weight: 500;
      cursor: pointer;
    }
    button:hover { background: #333333; }
    button:focus-visible { outline: 2px solid #A92E5D; outline-offset: 3px; }
  </style>
</head>
<body>
  <main class="card" role="main">
    <div class="brand">
      <span class="mark" aria-hidden="true">v</span>
      <span>veloxa<span style="color:#A92E5D">.</span></span>
    </div>
    <div class="badge">
      <span class="dot" aria-hidden="true"></span>
      <span>Pembaruan layanan</span>
    </div>
    <h1>Veloxa AI sedang bersiap kembali</h1>
    <p>
      Server sedang memuat pembaruan atau memulai ulang layanan. Profil bisnis, aset Brand Vault,
      dan jadwal konten Anda tetap tersimpan dengan aman.
    </p>
    <div class="actions">
      <button type="button" onclick="window.location.reload()">Muat ulang halaman</button>
    </div>
  </main>
</body>
</html>`;

export default {
  async fetch(request) {
    try {
      const response = await fetch(request);
      const isProxyOutage = response.status === 502 || response.status === 503 || response.status === 504;
      const contentType = response.headers.get('content-type') || '';
      const hasVeloxaScreen = response.headers.get('x-veloxa-maintenance') === '1';

      if (isProxyOutage && !hasVeloxaScreen && contentType.includes('text/html') && !request.url.includes('/api/veloxa/')) {
        return new Response(MAINTENANCE_HTML, {
          status: 503,
          headers: {
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-store',
            'retry-after': '30',
          },
        });
      }

      return response;
    } catch {
      return new Response(MAINTENANCE_HTML, {
        status: 503,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store',
          'retry-after': '30',
        },
      });
    }
  },
};
