import { z } from 'zod';
import { ApiError } from './http';
import { graphRequest, MetaRequestError } from './meta-graph';

export const metaNumericId = z.string().regex(/^\d{1,32}$/);
type Row = Record<string, unknown>;
type Edge = { data?: Row[]; paging?: { next?: string; cursors?: { after?: string } } };

export function marketingGraph(
  token: string,
  fetcher?: typeof fetch,
  appSecret: string = process.env.META_ADS_APP_SECRET || process.env.META_APP_SECRET || process.env.META_INSTAGRAM_APP_SECRET || '',
) {
  const get = <T>(path: string, params: Record<string, string> = {}) => graphRequest<T>(path, token, 'GET', params, fetcher, 'facebook', appSecret);
  const post = <T>(path: string, params: Record<string, string> | FormData) => graphRequest<T>(path, token, 'POST', params, fetcher, 'facebook', appSecret);

  async function list(path: string, params: Record<string, string>, maxPages = 4) {
    const rows: Row[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < maxPages; page++) {
      const result: Edge = await get(path, { limit: '100', ...params, ...(cursor && { after: cursor }) });
      if (!Array.isArray(result.data)) throw new ApiError(502, 'Daftar Meta Ads belum dapat diverifikasi.', 'meta_ads_unverified');
      rows.push(...result.data);
      if (!result.paging?.next) return rows;
      const next: string | undefined = result.paging.cursors?.after;
      if (!next || next === cursor || next.length > 2000) break;
      cursor = next;
    }
    throw new ApiError(502, 'Daftar Meta Ads belum lengkap. Periksa kembali akses akun di Meta.', 'meta_ads_unverified');
  }

  async function create(path: string, params: Record<string, string>) {
    const result = await post<{ id?: string }>(path, params);
    const id = metaNumericId.safeParse(result.id);
    if (!id.success) throw new MetaRequestError('ID dari Meta belum dapat dikonfirmasi.', true);
    return id.data;
  }

  async function validateCreative(adAccountId: string, params: Record<string, string>) {
    const result = await post<{ success?: boolean; id?: unknown }>(`act_${metaNumericId.parse(adAccountId)}/adcreatives`, {
      ...params, execution_options: '["validate_only"]',
    });
    if (result.id !== undefined) throw new ApiError(502, 'Meta mengembalikan ID saat validasi. Periksa Ads Manager sebelum mencoba lagi.', 'meta_ads_validation_unexpected_id');
    if (result.success !== true) throw new MetaRequestError('Validasi materi iklan belum dikonfirmasi oleh Meta.', true);
  }

  async function status(id: string, value: 'ACTIVE' | 'PAUSED') {
    const result = await post<{ success?: boolean }>(metaNumericId.parse(id), { status: value });
    if (result.success !== true) throw new MetaRequestError('Status kampanye dari Meta belum dapat dikonfirmasi.', true);
  }

  async function uploadImage(adAccountId: string, bytes: Buffer) {
    const form = new FormData();
    form.set('filename', new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' }), 'veloxa.jpg');
    const result = await post<{ images?: Record<string, { hash?: string }> }>(`act_${adAccountId}/adimages`, form);
    const hash = Object.values(result.images || {})[0]?.hash;
    if (typeof hash !== 'string' || !/^[a-f0-9]{32}$/i.test(hash)) throw new MetaRequestError('Gambar iklan belum dapat dikonfirmasi oleh Meta.', true);
    return hash;
  }

  return { get, list, create, validateCreative, status, uploadImage };
}

export type MarketingGraph = ReturnType<typeof marketingGraph>;
export const adAccountFields = 'account_id,name,currency,account_status,user_tasks';

export function metaAdsAccount(row: Row) {
  const id = metaNumericId.safeParse(row.account_id);
  if (!id.success) return null;
  const currency = typeof row.currency === 'string' && /^[A-Z]{3}$/.test(row.currency) ? row.currency : '';
  const tasks = Array.isArray(row.user_tasks) ? row.user_tasks : [];
  return {
    id: id.data,
    name: typeof row.name === 'string' && row.name.trim() ? row.name.slice(0, 160) : `Akun ${id.data}`,
    currency,
    eligible: row.account_status === 1 && currency === 'IDR' && (tasks.includes('ADVERTISE') || tasks.includes('MANAGE')),
  };
}

const normalizedPlace = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('id-ID');

export async function searchMetaAdsCities(graph: MarketingGraph, query: string) {
  const clean = query.trim();
  if (!clean) return [];
  const rows = await graph.list('search', { type: 'adgeolocation', location_types: '["city"]', country_code: 'ID', q: clean }, 1);
  return rows
    .filter(row => row.country_code === 'ID' && row.type === 'city' && metaNumericId.safeParse(row.key).success && typeof row.name === 'string')
    .slice(0, 15)
    .map(row => ({
      key: String(row.key),
      name: String(row.name).slice(0, 120),
      region: typeof row.region === 'string' ? row.region.slice(0, 120) : '',
    }));
}

export async function searchMetaAdsInterests(graph: MarketingGraph, query: string) {
  const clean = query.trim();
  if (!clean) return [];
  const rows = await graph.list('search', { type: 'adinterest', q: clean }, 1);
  return rows
    .filter(row => metaNumericId.safeParse(row.id).success && typeof row.name === 'string')
    .slice(0, 15)
    .map(row => ({
      id: String(row.id),
      name: String(row.name).slice(0, 120),
      category: typeof row.topic === 'string' ? row.topic.slice(0, 80) : 'Interest Meta',
      audienceSizeLower: Number.isSafeInteger(row.audience_size_lower_bound) ? Number(row.audience_size_lower_bound) : 0,
      audienceSizeUpper: Number.isSafeInteger(row.audience_size_upper_bound) ? Number(row.audience_size_upper_bound) : 0,
      relevanceReason: typeof row.path === 'string' ? row.path.slice(0, 160) : 'Terverifikasi dari Meta Marketing API',
    }));
}

export async function metaAdsGeo(graph: MarketingGraph, city: string, radius: number, cityKey?: string) {
  if (normalizedPlace(city) === 'indonesia' && !cityKey) return { countries: ['ID'] };
  const queryCity = city.includes(',') ? city.split(',')[0].trim() : city;
  const rows = await graph.list('search', { type: 'adgeolocation', location_types: '["city"]', country_code: 'ID', q: queryCity || city });
  if (cityKey && metaNumericId.safeParse(cityKey).success) {
    const matched = rows.find(row => row.country_code === 'ID' && row.type === 'city' && String(row.key) === cityKey);
    if (!matched) {
      throw new ApiError(409, 'Kode lokasi kota Meta tidak cocok lagi. Pilih ulang kota target dari daftar Meta.', 'meta_ads_location_unverified');
    }
    return { cities: [{ key: cityKey, radius, distance_unit: 'kilometer' }] };
  }
  const hasRegion = city.includes(',');
  const cities = rows.filter(row => {
    if (row.country_code !== 'ID' || row.type !== 'city' || typeof row.name !== 'string') return false;
    if (hasRegion) {
      const region = typeof row.region === 'string' ? row.region : '';
      return normalizedPlace(`${row.name}, ${region}`) === normalizedPlace(city);
    }
    return normalizedPlace(row.name) === normalizedPlace(city);
  });
  const key = cities.length === 1 ? metaNumericId.safeParse(cities[0].key) : null;
  if (!key?.success) throw new ApiError(409, 'Kota target tidak cocok dengan satu lokasi di Meta. Pilih dari daftar kota Meta, tulis "Kota, Provinsi", atau gunakan Indonesia pada rancangan baru.', 'meta_ads_location_unverified');
  return { cities: [{ key: key.data, radius, distance_unit: 'kilometer' }] };
}
