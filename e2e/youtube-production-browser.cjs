const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const { build } = require('esbuild');
const { chromium } = require('playwright');
const artifacts = '/private/tmp/veloxa-youtube-studio-20261122/production-ui';
fs.mkdirSync(artifacts, { recursive: true });
let server, browser;
const watchdog = setTimeout(() => process.exit(124), 180_000);
(async () => {
  const output = path.join(artifacts, 'fixture.js');
  await build({ entryPoints: ['e2e/fixtures/YouTubeProductionPage.tsx'], bundle: true, outfile: output, jsx: 'automatic', platform: 'browser', alias: {
    '@/lib/veloxa-api-client': path.resolve('e2e/fixtures/youtube-production-api.ts'), '@/lib/youtube-upload-client': path.resolve('e2e/fixtures/youtube-production-api.ts'),
  } });
  const css = (await require('postcss')([require('tailwindcss')]).process(
    fs.readFileSync('src/app/globals.css', 'utf8'), { from: 'src/app/globals.css' },
  )).css;
  const clip = require('node:child_process').execFileSync(require('@ffmpeg-installer/ffmpeg').path, [
    '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=320x180:r=25:d=5', '-f', 'lavfi', '-i', 'sine=duration=5',
    '-c:v', 'libx264', '-c:a', 'aac', '-movflags', 'frag_keyframe+empty_moov', '-f', 'mp4', 'pipe:1',
  ]);
  server = http.createServer((req, res) => {
    if (req.url.startsWith('/fixture.js')) { res.setHeader('Content-Type', 'text/javascript; charset=utf-8'); return res.end(fs.readFileSync(output)); }
    if (req.url.includes('name=final.mp4') || req.url.includes('name=part-')) {
      res.setHeader('Content-Type', 'video/mp4');
      return res.end(clip);
    }
    if (req.url.startsWith('/api/')) { res.setHeader('Content-Type', 'image/svg+xml'); return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#eae4ef"/><circle cx="200" cy="160" r="70" fill="#ad87a2"/><text x="100" y="310" font-size="28">Acuan simulasi</text></svg>'); }
    res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>`);
  });
  await new Promise(resolve => server.listen(8793, '127.0.0.1', resolve));
  browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, timeout: 10_000 });
  let page;
  const errors = [];
  for (const width of [1440, 390]) {
    page = await browser.newPage({ viewport: { width, height: 1000 } });
    page.setDefaultTimeout(10000);
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://127.0.0.1:8793/?state=clips');
    const shorts = page.getByRole('region', { name: 'Shorts per bab' });
    await page.locator('summary').filter({ hasText: 'Shorts per bab' }).press('Enter');
    await shorts.getByText('0 dari 2 siap').waitFor();
    await shorts.getByRole('button', { name: 'Susun seri Shorts dengan AI' }).press('Enter');
    const series = page.getByRole('region', { name: 'Seri Shorts' });
    await series.getByRole('button', { name: /Part 2 · Panen pertama/ }).press('Enter');
    assert.match(await series.locator('video').getAttribute('src'), /part-2\.mp4/);
    assert.match(await series.getByText('Unduh Part 1').getAttribute('href'), /part-1\.mp4&download=1/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await page.getByTestId('youtube-new-video-preview').press('Enter');
    await page.getByRole('spinbutton', { name: 'Jumlah Part' }).fill('3');
    await page.getByText(/Pertanyaan di akhir setiap Part/).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await page.goto('http://127.0.0.1:8793/?state=clips');
    await page.locator('summary').filter({ hasText: 'Shorts per bab' }).press('Enter');
    const start = shorts.getByRole('button', { name: 'Potong semua bab' });
    await start.press('Enter');
    await shorts.getByRole('button', { name: 'Hentikan' }).press('Enter');
    await shorts.getByText(/Proses dihentikan/).waitFor();
    await shorts.getByRole('button', { name: 'Buat klip 1' }).press('Enter');
    await shorts.getByText('1 dari 2 siap').waitFor({ timeout: 30000 });
    await shorts.getByRole('button', { name: 'Lanjutkan sisa klip' }).click();
    await shorts.getByText('2 dari 2 siap').waitFor({ timeout: 30000 });
    await shorts.getByRole('button', { name: 'Tinjau 2' }).press('Enter');
    await page.waitForFunction(() => document.querySelector('video[aria-label="Pratinjau klip 2"]')?.readyState >= 1);
    const info = await shorts.locator('video').evaluate(v => [v.videoWidth, v.videoHeight, v.duration]);
    assert.deepEqual(info.slice(0, 2), [720, 1280]);
    assert.ok(Math.abs(info[2] - 2) < 0.15);
    assert.equal(await shorts.locator('a[download]').count(), 2);
    const [download] = await Promise.all([page.waitForEvent('download'), shorts.getByText('Unduh 2').click()]);
    assert.equal(download.suggestedFilename(), '02 - Panen pertama.mp4');
    const tracks = require('node:child_process').execFileSync(require('@ffmpeg-installer/ffmpeg').path, [
      '-v', 'error', '-i', await download.path(), '-map', '0:a:0', '-map', '0:v:0', '-f', 'null', '-',
    ]);
    assert.equal(tracks.length, 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await shorts.screenshot({ path: `${artifacts}/shorts-${width}.png` });

    await page.goto('http://127.0.0.1:8793/?state=documentary');
    const progress3d = page.getByRole('region', { name: 'Progres produksi video' });
    await progress3d.getByText('0 / 8 bidikan').waitFor();
    assert.equal(await progress3d.getByText('Gambar adegan').count(), 0);
    await page.locator('summary').filter({ hasText: /Bagian 1(?![0-9])/ }).first().press('Enter');
    await page.getByText('Rencana visual · 8 bidikan 3D').waitFor();
    await page.getByText(/Pemeran 3D fiktif.*dari 8 bidikan/).waitFor();
    assert.equal(await page.getByText(/Ilustrasikan isi narasi berikut/).count(), 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await progress3d.screenshot({ path: `${artifacts}/3d-${width}.png` });
    await page.getByRole('button', { name: 'Produksi dokumenter 3D' }).press('Enter');
    await progress3d.getByText('4 / 8 bidikan').waitFor();
    await page.getByText(/memeriksa 8 bidikan dan menyesuaikan 1 komposisi/).waitFor();
    await page.getByText(/Tinjau kembali bidikan 5/).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await page.goto('http://127.0.0.1:8793/?state=history');
    const history = page.getByRole('region', { name: 'Produksi tersimpan' });
    const search = history.getByRole('searchbox', { name: 'Cari judul produksi' });
    await history.getByText('12 dari 17 produksi').waitFor({ timeout: 12000 });
    const more = history.getByRole('button', { name: 'Tampilkan lebih banyak' });
    await more.press('Enter');
    await history.getByText('17 dari 17 produksi').waitFor();
    assert.ok(await history.getByRole('button', { name: /^Kisah usaha 13 / }).evaluate(el => el === document.activeElement));
    await search.fill('kosong');
    await history.getByText(/Judul tidak ditemukan/).waitFor();
    await search.fill('VIRGINIA');
    await history.getByText('1 hasil dari 17 produksi').waitFor();
    const old = history.getByRole('button', { name: /A Quiet Winter/ });
    await old.press('Enter');
    await history.getByText('Membuka produksi…').waitFor();
    await history.getByRole('alert').waitFor();
    await old.press('Enter');
    await page.getByRole('heading', { name: 'A Quiet Winter in Virginia' }).waitFor();
    await page.waitForFunction(() => document.activeElement.id === 'youtube-final-preview');
    assert.equal(await old.getAttribute('aria-pressed'), 'true');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await history.screenshot({ path: `${artifacts}/history-search-${width}.png` });
    await search.fill('');
    await history.getByText('12 dari 17 produksi').waitFor({ timeout: 12000 });
    await history.screenshot({ path: `${artifacts}/history-${width}.png` });
    for (const state of ['empty', 'script_review', 'character_review', 'producing', 'retry', 'audio', 'merge', 'attention', 'cancelled', 'ready']) {
      await page.goto(`http://127.0.0.1:8793/?state=${state}`, { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: 'Studio video AI', exact: true }).waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, `${state}:${width} overflow`);
      if (state === 'empty') {
        const source = page.getByRole('button', { name: 'Tempel naskah sendiri' });
        await source.focus(); await source.press('Enter');
        const text = page.getByRole('textbox', { name: 'Naskah lengkap' });
        await text.fill('Menit 1 — Awal\nNisa kembali.\nMenit 2 — Akhir\nTokonya sudah buka.');
        assert.equal(await page.getByRole('status').last().innerText(), 'Pilih Video YouTube untuk naskah lebih dari satu menit.');
        const save = page.getByRole('button', { name: 'Simpan untuk ditinjau' });
        assert.ok(await save.isDisabled());
        await page.getByRole('button', { name: 'Video YouTube · 16:9' }).click();
        await page.getByText('2 bagian terbaca · belum disimpan').waitFor();
        assert.ok(await save.isEnabled());
        await page.getByRole('button', { name: 'Susun dari topik' }).click();
        const genre = page.getByRole('combobox', {name: 'Kategori cerita'});
        await genre.focus(); await genre.press('h'); await genre.press('Enter');
        assert.equal(await genre.innerText(), 'Horor');
        await page.getByRole('combobox', { name: 'Suara narator' }).focus(); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
        assert.equal(await page.getByRole('combobox', { name: 'Suara narator' }).innerText(), 'cedar');
        for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Tambah karakter', exact: true }).click();
        assert.equal(await page.getByRole('button', { name: 'Tambah karakter', exact: true }).isDisabled(), true);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
      }
      if (state === 'empty') {
        await page.reload({ waitUntil: 'networkidle' });
        await page.getByRole('button', { name: 'Tempel naskah sendiri' }).click();
        await page.getByRole('textbox', { name: 'Naskah lengkap' }).fill('Menit 1 — Pagi di toko\nNarator: Nisa membuka pintu.\nVisual: Sebuah toko kecil.');
        await page.getByRole('button', { name: 'Simpan untuk ditinjau' }).click();
        await page.getByText('Naskah siap ditinjau', { exact: true }).waitFor();
        await page.locator('summary').filter({ hasText: /Bagian 1(?![0-9])/ }).first().click();
        await page.getByText('Narator: Nisa membuka pintu.').waitFor();
        await page.getByRole('button', { name: 'Edit bagian 1' }).click();
        await page.getByRole('textbox', { name: 'Dialog 1 · Narator' }).fill('Pintu toko itu terbuka.');
        await page.getByRole('button', { name: 'Simpan naskah' }).click();
        await page.getByText('Narator: Pintu toko itu terbuka.').waitFor();
        await page.screenshot({ path: `${artifacts}/import-review-${width}.png`, fullPage: true });
      }
      if (state === 'empty') {
        await page.reload({ waitUntil: 'networkidle' });
        const language = page.getByRole('combobox', { name: 'Bahasa naskah dan audio' });
        await language.focus(); await language.press('ArrowDown'); await language.press('End'); await language.press('Enter');
        assert.equal(await language.innerText(), 'Inggris (Amerika Serikat)');
        await page.getByRole('button', { name: 'Tempel naskah sendiri' }).click();
        await page.getByRole('textbox', { name: 'Naskah lengkap' }).fill('Minute 1 — At dawn\nNarrator: At dawn the decision had been made.');
        await page.getByRole('button', { name: 'Simpan untuk ditinjau' }).click();
        await page.getByRole('button', { name: 'Dengarkan cuplikan pembuka' }).click();
        await page.getByLabel('Cuplikan pembuka').waitFor();
        await page.locator('summary').filter({ hasText: /Bagian 1(?![0-9])/ }).first().click();
        await page.getByRole('button', { name: 'Terjemahkan bagian 1 untuk ditinjau' }).click();
        await page.getByText(/Terjemahan untuk tinjauan · Saat fajar/).waitFor();
        await page.getByText('Narator: At dawn the decision had been made.').waitFor();
      }
      if (state === 'script_review') {
        await page.locator('summary').filter({ hasText: /Bagian 1(?![0-9])/ }).first().click();
        await page.getByRole('button', { name: 'Edit bagian 1', exact: true }).click();
        const note = page.getByRole('textbox', { name: 'Catatan revisi untuk AI' });
        assert.ok(await note.evaluate(el => el === document.activeElement));
        await note.fill('Perjelas pembukaan.');
        await note.press('Tab'); await page.keyboard.press('Enter');
        await page.getByText('Usulan AI · belum disimpan').waitFor();
        assert.ok(await page.getByRole('button', { name: 'Simpan naskah' }).isDisabled());
        await page.getByRole('button', { name: 'Abaikan usulan' }).click();
        await page.getByRole('button', { name: 'Usulkan revisi dengan AI' }).click();
        await page.getByRole('button', { name: 'Gunakan usulan' }).click();
        await page.getByRole('button', { name: 'Simpan naskah' }).click();
        await page.getByRole('heading', {name: '1. Pembukaan baru dari AI'}).waitFor();
      }
      if (state === 'ready') {
        const field = page.getByRole('textbox', { name: 'Bab video YouTube' });
        const expected = 'Bab video\n00:00 Bengkel keluarga\n00:45 Kebakaran di pabrik\n01:35 Membangun kembali';
        await page.locator('summary').filter({ hasText: /Bagian 1(?![0-9])/ }).first().press('Enter');
        await page.getByText('0:06.0–0:45.6 · mengikuti audio adegan', { exact: true }).waitFor();
        assert.equal(await field.inputValue(), expected);
        await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
        await field.focus();
        await page.keyboard.press('Tab');
        const copy = page.getByRole('button', { name: 'Salin bab video' });
        assert.equal(await copy.evaluate(button => button === document.activeElement), true);
        await copy.press('Enter');
        await page.getByText('Daftar bab disalin.').waitFor();
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), expected);
      }
      if (state === 'cancelled') {
        const resume = page.getByRole('button', { name: 'Lanjutkan produksi yang sama', exact: true });
        await resume.focus(); await resume.press('Enter');
        await page.getByText('Membuat gambar adegan 11 dari 60', { exact: true }).waitFor();
      }
      if (state === 'character_review') {
        const create = page.getByRole('button', { name: 'Buat dua usulan thumbnail' });
        await create.focus(); await create.press('Enter');
        await page.getByRole('button', { name: 'Pilih A', exact: true }).click();
        await page.getByRole('heading', { name: 'Usulan A · Terpilih' }).waitFor();
        await page.getByRole('button', { name: 'Revisi A' }).click();
        await page.getByRole('textbox', { name: 'Catatan revisi A' }).fill('Perbesar judul.');
        await page.getByRole('button', { name: 'Buat revisi dengan AI' }).click();
        await page.getByRole('img', { name: 'Pilihan tersimpan sebelum revisi' }).waitFor();
        await page.getByRole('button', { name: 'Pratinjau ukuran ponsel' }).click();
        assert.equal(await page.getByRole('img', { name: 'Thumbnail usulan A' }).evaluate(el => el.clientWidth), 160);
        assert.ok(await page.getByRole('link', { name: 'Unduh B' }).getAttribute('href'));
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      }
      if (state === 'producing') {
        const cost = page.getByText(/^Biaya AI video ini/);
        await cost.focus(); await cost.press('Enter');
        await page.getByText(/Pencatatan dimulai di tengah produksi/).waitFor();
        await page.getByText(/100 token masuk · 1.100 token keluar/).waitFor();
      }
      if (state === 'retry') { await page.getByText('Menunggu percobaan ulang otomatis', { exact: true }).waitFor(); assert.equal(await page.getByRole('progressbar', { name: 'Bagian produksi yang selesai', exact: true }).getAttribute('max'), '157'); }
      if (state === 'audio') await page.getByText('Membuat suara untuk menit 1 dari 15', { exact: true }).waitFor();
      if (state === 'merge') await page.getByText('Menggabungkan adegan menjadi video akhir', { exact: true }).waitFor();
      await page.screenshot({ path: `${artifacts}/${state}-${width}.png`, fullPage: true });
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
  fs.writeFileSync(`${artifacts}/results.json`, JSON.stringify({ passed: true, widths: [1440, 390], states: ['documentary', 'history', 'empty-five-characters', 'script_review', 'character_review', 'producing', 'retry', 'audio', 'merge', 'attention', 'cancelled', 'ready'], keyboard: 'Voice dropdown Down/Enter; five character maximum', externalWrites: false }, null, 2));
  console.log('Production Studio: desktop, 390px, keyboard, vertical MP4 exports and final chapter copy passed.');
})().catch(error => { console.error(error.stack); process.exitCode = 1; }).finally(async () => { await browser?.close(); server?.close(); clearTimeout(watchdog); });
