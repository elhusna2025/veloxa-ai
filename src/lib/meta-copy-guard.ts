function collapseSpaces(value: string): string {
  return value
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function capitalizeSentenceStarts(value: string): string {
  return value.replace(/(^|[.!?]\s+)([a-z])/g, (_, prefix: string, letter: string) => `${prefix}${letter.toUpperCase()}`);
}

/** Remove third-person meta-research phrasing stored by AI profile enrichment. */
export function stripProfileAuditMetaNotes(text: string | undefined): string | undefined {
  if (!text) return text;
  if (!/(?:materi\s+(?:akun|edisi|acara)|unggahan\s+(?:juga\s+)?menyebut|sumber\s+yang\s+tersedia|tidak\s+dijelaskan\s+dalam\s+sumber|bukan\s+penawaran\s+yang\s+berdiri\s+sendiri)/i.test(text)) {
    return text;
  }

  let cleaned = text
    .replace(
      /[^.!?\n]*\b(?:sumber yang tersedia tidak menjelaskan|pengambil keputusan pendaftaran tidak dijelaskan|tidak dijelaskan dalam sumber|bukan penawaran yang berdiri sendiri tanpa kaitan)\b[^.!?\n]*[.!?]?/gi,
      '',
    )
    .replace(/;\s*edisi\s+(\d{4})\s+menyebut\s+/gi, '. Edisi $1 menghadirkan ')
    .replace(/\bmateri\s+akun\s+menggambarkan\s+/gi, '')
    .replace(/\bdisebut\s+dalam\s+materi\s+acara\b/gi, 'hadir dalam rangkaian acara')
    .replace(/\bunggahan\s+(?:juga\s+)?menyebut\s+/gi, 'Tersedia ');

  cleaned = capitalizeSentenceStarts(collapseSpaces(cleaned));
  return cleaned || text;
}

/** Rewrite leaked third-person source-reporting phrases into direct audience copy. */
export function cleanGeneratedSocialCopy(text: string): string {
  if (!text) return text;
  if (!/(?:dalam\s+materi|materi\s+(?:edisi|acara|akun)|unggahan\s+(?:juga\s+)?menyebut|disebut\s+sebagai\s+bagian)/i.test(text)) {
    return text;
  }

  const rewritten = text
    .replace(/\bdalam\s+materi\s+edisi\s+(\d{4}),?\s*/gi, 'Di edisi $1, ')
    .replace(/\bdalam\s+materi\s+(?:acara|akun|promosi),?\s*/gi, '')
    .replace(/\bmateri\s+edisi\s+(\d{4})\s+(?:juga\s+)?menyebut\s+/gi, 'Edisi $1 menghadirkan ')
    .replace(/\bmateri\s+(?:acara|akun)\s+(?:juga\s+)?menyebut\s+/gi, 'Rangkaian acara juga menghadirkan ')
    .replace(/\bunggahan\s+(?:juga\s+)?menyebut\s+/gi, 'Acara ini juga menghadirkan ')
    .replace(/\bjuga\s+disebut\s+sebagai\s+bagian\s+dari\b/gi, 'juga hadir meramaikan')
    .replace(/\bdisebut\s+sebagai\s+bagian\s+dari\b/gi, 'hadir sebagai bagian dari');

  return capitalizeSentenceStarts(collapseSpaces(rewritten));
}

/** Ensure Reels visual direction describes one unified camera frame instead of a collage or wide pan. */
export function cleanReelsSceneVisualDirection(visual: string): string {
  if (!visual) return visual;
  if (!/(?:\b(?:empat|tiga|dua|beberapa)\s+potongan\b|\b(?:kolase|split[- ]?screen|montase\s+beberapa\s+kotak)\b|;\s*kamera\s+bergeser\s+)/i.test(visual)) {
    return visual;
  }

  const rewritten = visual
    .replace(/\b(?:empat|tiga|dua|beberapa)\s+potongan\s*:\s*/gi, 'Satu adegan utuh di area acara: ')
    .replace(/\b(?:kolase|split[- ]?screen|montase\s+beberapa\s+kotak)\s*:?\s*/gi, 'Satu adegan utuh di area acara: ')
    .replace(/;\s*kamera\s+bergeser\s+(?:pelan\s+|jauh\s+)?(?:ke|menuju)\s+/gi, ' dengan latar belakang ')
    .replace(/,\s*kamera\s+bergeser\s+(?:pelan\s+|jauh\s+)?(?:ke|menuju)\s+/gi, ' dengan latar belakang ');

  return capitalizeSentenceStarts(collapseSpaces(rewritten));
}
