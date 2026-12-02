import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cleanGeneratedSocialCopy,
  cleanReelsSceneVisualDirection,
  stripProfileAuditMetaNotes,
} from './meta-copy-guard';

test('stripProfileAuditMetaNotes cleans third-person meta notes while leaving clean profiles intact', () => {
  const clean = 'Aplikasi untuk mengelola stok dan transaksi usaha.';
  assert.equal(stripProfileAuditMetaNotes(clean), clean);

  const audited =
    'Students Fest adalah festival dan kompetisi untuk pelajar. Materi akun menggambarkan acara yang memadukan lomba, penampilan, dan bazar; edisi 2025 menyebut kompetisi online, menyanyi, Mobile Legends, dan mewarnai. Sumber yang tersedia tidak menjelaskan siapa pengambil keputusan pendaftaran.';
  const cleaned = stripProfileAuditMetaNotes(audited)!;
  assert.doesNotMatch(cleaned, /materi akun menggambarkan/i);
  assert.doesNotMatch(cleaned, /edisi 2025 menyebut/i);
  assert.doesNotMatch(cleaned, /sumber yang tersedia/i);
  assert.match(cleaned, /Edisi 2025 menghadirkan kompetisi online, menyanyi, Mobile Legends, dan mewarnai/i);
});

test('cleanGeneratedSocialCopy turns source-reporting phrases into direct audience copy', () => {
  assert.equal(
    cleanGeneratedSocialCopy('Dalam materi edisi 2025, ada empat jenis lomba: kompetisi online, menyanyi, Mobile Legends, dan mewarnai.'),
    'Di edisi 2025, ada empat jenis lomba: kompetisi online, menyanyi, Mobile Legends, dan mewarnai.',
  );
  assert.equal(
    cleanGeneratedSocialCopy('Materi acara juga menyebut penampilan dan bazar, jadi rangkaian Students FEST mencakup kegiatan selain lomba.'),
    'Rangkaian acara juga menghadirkan penampilan dan bazar, jadi rangkaian Students FEST mencakup kegiatan selain lomba.',
  );
});

test('cleanReelsSceneVisualDirection enforces one coherent camera view', () => {
  const collage = cleanReelsSceneVisualDirection(
    'Empat potongan: siswa menggunakan laptop, peserta menyanyi, dan siswa mewarnai; kamera bergeser ke pengunjung yang melihat bazar.',
  );
  assert.doesNotMatch(collage, /empat potongan/i);
  assert.doesNotMatch(collage, /kamera bergeser/i);
  assert.match(collage, /Satu adegan utuh/i);
  assert.match(collage, /dengan latar belakang/i);
});
