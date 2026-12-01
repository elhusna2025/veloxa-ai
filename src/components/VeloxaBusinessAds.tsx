'use client';
import { useWorkspaceCopy } from '@/lib/veloxa-workspace-copy';
import { workspaceCatalog } from '@/lib/workspace-catalog';
import styles from './VeloxaWorkspace.module.css';
import { VeloxaSelect } from '@/components/VeloxaSelect';
import { useEffect, useState } from 'react';
import { AdPlanAssistant } from './AdPlanAssistant';
import { profileFingerprint } from '@/lib/profile-fingerprint';
import { validateAdStrategy, type AdPlanningSuggestion } from '@/lib/ad-planning';
import type { BusinessContext } from '@/lib/business-context';
import { makeBusinessAdPlan } from '@/lib/business-planning';
import { veloxaApi } from '@/lib/veloxa-api-client';
import type { ChannelConnectionState, ContentDraft, MetaAdCampaignPlan, MetaAdObjective, MetaInterestTarget } from '@/lib/veloxa-types';
import { SocialAccountPicker } from './SocialAccountPicker';
import { VeloxaMetaCampaigns } from './VeloxaMetaCampaigns';

interface CityOption {
  key: string;
  name: string;
  region: string;
}

export function VeloxaBusinessAds({
  business,
  accounts,
  source,
  plans,
  onSave,
  ready,
  drafts,
  onBusyChange,
  onDirtyChange,
}: {
  business: BusinessContext;
  accounts: ChannelConnectionState[];
  source?: ContentDraft;
  plans: MetaAdCampaignPlan[];
  onSave: (plan: MetaAdCampaignPlan) => Promise<void>;
  ready: boolean;
  drafts: ContentDraft[];
  onBusyChange?: (busy: boolean) => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const { t } = useWorkspaceCopy(workspaceCatalog);
  const [launchBusy, setLaunchBusy] = useState(false);

  const initialSelected = source?.publishTargets?.map(item => item.connectionId || '').filter(id => business.connectionIds.includes(id)) || [];
  const initialTitle = source?.title || `Perkenalkan ${business.brand.businessName}`;

  const [sourceId, setSourceId] = useState(source?.id || '');
  const [aiPlan, setAiPlan] = useState<AdPlanningSuggestion | undefined>();
  const chosenSource = drafts.find(item => item.id === sourceId) || (source?.id === sourceId ? source : undefined);
  const [selected, setSelected] = useState<string[]>(initialSelected);
  const [title, setTitle] = useState(initialTitle);
  const [objective, setObjective] = useState<MetaAdObjective>('WEBSITE_CONVERSIONS');
  const [daily, setDaily] = useState(50000);
  const [duration, setDuration] = useState(7);
  const [dailyCap, setDailyCap] = useState(100000);
  const [monthlyCap, setMonthlyCap] = useState(3000000);
  const [city, setCity] = useState(business.brand.city);
  const [metaCityKey, setMetaCityKey] = useState<string | undefined>(undefined);
  const [cityOptions, setCityOptions] = useState<CityOption[]>([]);
  const [citySearching, setCitySearching] = useState(false);
  const [radius, setRadius] = useState(30);
  const [ageMin, setAgeMin] = useState(18);
  const [ageMax, setAgeMax] = useState(55);
  const [interest, setInterest] = useState('');
  const [validatedInterests, setValidatedInterests] = useState<MetaInterestTarget[]>([]);
  const [interestOptions, setInterestOptions] = useState<MetaInterestTarget[]>([]);
  const [interestSearching, setInterestSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const isDirty = Boolean(
    aiPlan ||
    selected.join('|') !== initialSelected.join('|') ||
    title !== initialTitle ||
    city !== business.brand.city ||
    metaCityKey ||
    interest.trim() ||
    validatedInterests.length > 0 ||
    daily !== 50000 ||
    duration !== 7 ||
    radius !== 30 ||
    ageMin !== 18 ||
    ageMax !== 55,
  );

  function resetForm() {
    setSourceId(source?.id || '');
    setAiPlan(undefined);
    setSelected(initialSelected);
    setTitle(initialTitle);
    setObjective('WEBSITE_CONVERSIONS');
    setDaily(50000);
    setDuration(7);
    setDailyCap(100000);
    setMonthlyCap(3000000);
    setCity(business.brand.city);
    setMetaCityKey(undefined);
    setCityOptions([]);
    setRadius(30);
    setAgeMin(18);
    setAgeMax(55);
    setInterest('');
    setValidatedInterests([]);
    setInterestOptions([]);
    setMessage('');
  }

  async function save() {
    setBusy(true);
    setMessage('');
    try {
      const plan = makeBusinessAdPlan(business, accounts, {
        connectionIds: selected,
        title,
        daily,
        duration,
        dailyCap,
        monthlyCap,
        objective,
        source: chosenSource,
        targetCity: city,
        metaCityKey,
        radiusKm: radius,
        ageMin,
        ageMax,
        customInterestKeyword: interest,
        validatedInterests,
      });
      await onSave(aiPlan ? { ...plan, aiPlanning: aiPlan } : plan);
      setMessage('Rancangan tersimpan dalam bisnis ini. Belum ada iklan dikirim atau biaya iklan dibelanjakan.');
      onDirtyChange?.(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Rancangan belum tersimpan.');
    } finally {
      setBusy(false);
    }
  }

  async function searchCities() {
    if (city.trim().length < 2) {
      setMessage('Ketik minimal 2 huruf nama kota untuk mencari lokasi resmi Meta.');
      return;
    }
    setCitySearching(true);
    setMessage('');
    try {
      const res = await veloxaApi<{ connected: boolean; items: CityOption[] }>(
        `/api/veloxa/meta-ads/targeting?workspaceId=${encodeURIComponent(business.brand.workspaceId)}&businessId=${encodeURIComponent(business.id)}&type=city&q=${encodeURIComponent(city.trim())}`,
      );
      if (!res.connected) {
        setMessage('Hubungkan akun Meta Ads di atas untuk memverifikasi daftar kota resmi Meta.');
        setCityOptions([]);
      } else {
        setCityOptions(res.items);
        if (!res.items.length) setMessage('Tidak ada kota Indonesia yang cocok di Meta. Coba ejaan resmi atau ketik Indonesia.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Pencarian kota Meta belum tersedia.');
    } finally {
      setCitySearching(false);
    }
  }

  async function searchInterests() {
    if (interest.trim().length < 2) {
      setMessage('Ketik minimal 2 huruf kata kunci minat untuk memvalidasi minat di Meta.');
      return;
    }
    setInterestSearching(true);
    setMessage('');
    try {
      const res = await veloxaApi<{ connected: boolean; items: MetaInterestTarget[] }>(
        `/api/veloxa/meta-ads/targeting?workspaceId=${encodeURIComponent(business.brand.workspaceId)}&businessId=${encodeURIComponent(business.id)}&type=interest&q=${encodeURIComponent(interest.trim())}`,
      );
      if (!res.connected) {
        setMessage('Hubungkan akun Meta Ads di atas untuk memvalidasi minat resmi Meta.');
        setInterestOptions([]);
      } else {
        setInterestOptions(res.items);
        if (!res.items.length) setMessage('Tidak ada minat Meta yang cocok dengan kata kunci tersebut.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Pencarian minat Meta belum tersedia.');
    } finally {
      setInterestSearching(false);
    }
  }

  useEffect(() => {
    onBusyChange?.(busy || launchBusy || citySearching || interestSearching);
    return () => onBusyChange?.(false);
  }, [busy, launchBusy, citySearching, interestSearching, onBusyChange]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
    return () => onDirtyChange?.(false);
  }, [isDirty, onDirtyChange]);

  async function applySuggestion(value: AdPlanningSuggestion) {
    if (value.businessId !== business.id || value.baseFingerprint !== await profileFingerprint(business.brand) || value.connectionIds.join('|') !== selected.join('|')) {
      throw new Error('Profil atau akun berubah. Minta usulan kembali.');
    }
    if (!drafts.some(item => item.id === value.sourceDraftId)) {
      throw new Error('Konten usulan tidak tersedia. Muat ulang Studio.');
    }
    const checked = validateAdStrategy(value.strategy, { daily: dailyCap, total: monthlyCap, days: duration });
    const supportedObjective: MetaAdObjective = checked.strategy.objective === 'WEBSITE_CONVERSIONS' ? checked.strategy.objective : 'WEBSITE_CONVERSIONS';
    setSourceId(value.sourceDraftId);
    setTitle(value.sourceTitle);
    setObjective(supportedObjective);
    setDaily(checked.strategy.dailyBudgetIdr);
    setDuration(checked.strategy.durationDays);
    setCity(checked.strategy.location);
    setMetaCityKey(undefined);
    setAgeMin(checked.strategy.ageMin);
    setAgeMax(checked.strategy.ageMax);
    setInterest(checked.strategy.interests[0] || '');
    setValidatedInterests([]);
    setAiPlan({ ...value, ...checked });
    setMessage(
      checked.strategy.objective !== 'WEBSITE_CONVERSIONS'
        ? 'Usulan disalin dengan tujuan Kunjungan website (tujuan yang saat ini aktif untuk Meta Ads). Tinjau formulir sebelum menyimpan.'
        : 'Usulan disalin. Tinjau formulir sebelum menyimpan rancangan.',
    );
  }

  const input = 'mt-2 block w-full rounded-lg border border-neutral-200 bg-white px-3 py-3 text-base';
  return (
    <div className="space-y-6">
      <VeloxaMetaCampaigns business={business} plans={plans} drafts={drafts} ready={ready} disabled={busy} onBusyChange={setLaunchBusy} />
      <section className="veloxa-panel p-4 sm:p-6">
        <div className={`${styles.sectionIntro} rounded-lg border border-[var(--ws-border)] p-4 sm:p-5`}>
          <h2 className="text-xl font-semibold">{t('Rancang iklan')}</h2>
          <p className="mt-2 text-base text-neutral-500">{t('Siapkan materi, audiens, dan anggaran untuk rancangan iklan.')}</p>
        </div>
        {chosenSource && <p className="mt-3 rounded-lg bg-neutral-50 p-3 text-sm">{t('Konten sumber:')} {chosenSource.title}</p>}
        <fieldset disabled={busy || launchBusy || !ready}>
          <SocialAccountPicker
            description={t('Pilih identitas bisnis untuk materi iklan. Akun iklan dan sumber pembayaran ditentukan sebelum kampanye dijalankan.')}
            accounts={accounts}
            selected={selected}
            onChange={ids => { setSelected(ids); setAiPlan(undefined); }}
            verified={ready}
            disabled={busy}
          />
          <AdPlanAssistant
            business={business}
            drafts={drafts}
            selectedIds={selected}
            sourceId={sourceId}
            onSource={id => {
              setSourceId(id);
              const item = drafts.find(draft => draft.id === id);
              if (item) setTitle(item.title);
              setAiPlan(undefined);
            }}
            dailyCap={dailyCap}
            totalCap={monthlyCap}
            duration={duration}
            disabled={busy || launchBusy || !ready}
            onBusy={setBusy}
            onApply={applySuggestion}
          />
          <h3 className="mt-6 text-lg font-semibold">{t('Tinjau dan sesuaikan rancangan')}</h3>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">
              {t('Nama materi / penawaran')}
              <input value={title} onChange={event => setTitle(event.target.value)} maxLength={200} className={input} />
            </label>
            <div>
              <label htmlFor="ads-objective-select" className="text-sm font-medium">
                {t('Tujuan iklan')}
                <VeloxaSelect id="ads-objective-select" value={objective} onValueChange={event => setObjective(event as MetaAdObjective)} className={input}>
                  <option value="WEBSITE_CONVERSIONS">{t('Kunjungan website')}</option>
                  <option value="INSTAGRAM_PROFILE_VISITS" disabled>{t('Kunjungan profil Instagram — Segera hadir')}</option>
                  <option value="WHATSAPP_MESSAGES" disabled>{t('Pesan WhatsApp — Segera hadir')}</option>
                  <option value="LEAD_GENERATION" disabled>{t('Pengumpulan prospek — Segera hadir')}</option>
                </VeloxaSelect>
              </label>
              <p className="mt-1.5 text-xs text-neutral-500">{t('Saat ini baru Kunjungan website yang aktif dikirim ke Meta Ads.')}</p>
            </div>
            <div>
              <label className="text-sm font-medium">
                {t('Area target')}
                <div className="mt-2 flex gap-2">
                  <input
                    value={city}
                    maxLength={250}
                    onChange={event => { setCity(event.target.value); setMetaCityKey(undefined); }}
                    className="block w-full rounded-lg border border-neutral-200 bg-white px-3 py-3 text-base"
                  />
                  <button
                    type="button"
                    onClick={() => void searchCities()}
                    disabled={citySearching}
                    className="veloxa-button-secondary shrink-0 px-3 text-sm"
                  >
                    {citySearching ? t('Mencari…') : t('Cari kota resmi')}
                  </button>
                </div>
              </label>
              {metaCityKey && <p className="mt-1 text-xs font-medium text-emerald-700">{t('Kode lokasi Meta terverifikasi:')} {metaCityKey}</p>}
              {cityOptions.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={t('Pilih kota Meta')}>
                  {cityOptions.map(option => (
                    <button
                      key={option.key}
                      type="button"
                      onClick={() => {
                        const label = option.region ? `${option.name}, ${option.region}` : option.name;
                        setCity(label);
                        setMetaCityKey(option.key);
                        setCityOptions([]);
                      }}
                      className="rounded-md border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 text-xs font-medium text-neutral-800 hover:border-[#bd416e] hover:bg-[#faf2f5]"
                    >
                      {option.name}{option.region ? `, ${option.region}` : ''}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div>
              <label className="text-sm font-medium">
                {t('Minat tambahan')}
                <div className="mt-2 flex gap-2">
                  <input
                    value={interest}
                    maxLength={100}
                    onChange={event => setInterest(event.target.value)}
                    className="block w-full rounded-lg border border-neutral-200 bg-white px-3 py-3 text-base"
                  />
                  <button
                    type="button"
                    onClick={() => void searchInterests()}
                    disabled={interestSearching}
                    className="veloxa-button-secondary shrink-0 px-3 text-sm"
                  >
                    {interestSearching ? t('Mencari…') : t('Validasi minat')}
                  </button>
                </div>
              </label>
              {interestOptions.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={t('Pilih minat Meta')}>
                  {interestOptions.map(option => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => {
                        setValidatedInterests(previous => (previous.some(item => item.id === option.id) || previous.length >= 10 ? previous : [...previous, option]));
                        setInterestOptions([]);
                      }}
                      className="rounded-md border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 text-xs font-medium text-neutral-800 hover:border-[#bd416e] hover:bg-[#faf2f5]"
                    >
                      + {option.name}
                    </button>
                  ))}
                </div>
              )}
              {validatedInterests.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {validatedInterests.map(item => (
                    <span key={item.id} className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-900">
                      {item.name}
                      <button type="button" aria-label={`Hapus ${item.name}`} onClick={() => setValidatedInterests(previous => previous.filter(x => x.id !== item.id))} className="ml-1 text-emerald-700 hover:text-emerald-950">×</button>
                    </span>
                  ))}
                </div>
              )}
            </div>
            {[
              { label: 'Usia minimum', value: ageMin, set: setAgeMin },
              { label: 'Usia maksimum', value: ageMax, set: setAgeMax },
              { label: 'Radius rencana (km)', value: radius, set: setRadius },
            ].map(field => (
              <label key={field.label} className="text-sm font-medium">
                {t(field.label)}
                <input type="number" value={field.value} onChange={event => field.set(Number(event.target.value))} className={input} />
              </label>
            ))}
            {[
              { label: 'Rencana budget harian (Rp)', value: daily, set: setDaily },
              { label: 'Durasi rencana (hari)', value: duration, set: setDuration },
              { label: 'Batas budget harian (Rp)', value: dailyCap, set: setDailyCap },
              { label: 'Batas total budget (Rp)', value: monthlyCap, set: setMonthlyCap },
            ].map(field => (
              <label key={field.label} className="text-sm font-medium">
                {t(field.label)}
                <input type="number" min={1} value={field.value} onChange={event => field.set(Number(event.target.value))} className={input} />
              </label>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" disabled={!selected.length || !title.trim() || !chosenSource} onClick={() => void save()} className="veloxa-button-primary">
              {busy ? t('Tunggu proses…') : t('Buat & simpan rancangan')}
            </button>
            {isDirty && (
              <button type="button" onClick={resetForm} className="veloxa-button-secondary">
                {t('Reset isian')}
              </button>
            )}
          </div>
        </fieldset>
        {message && <p role="status" className="mt-3 text-sm">{t(message)}</p>}
      </section>
      <section className="veloxa-panel p-4 sm:p-6">
        <h2 className="text-xl font-semibold">{t('Rancangan bisnis ini')}</h2>
        <div className="mt-4 space-y-3">
          {!plans.length && <p className="text-neutral-500">{t('Belum ada rancangan iklan untuk bisnis ini.')}</p>}
          {plans.map(plan => (
            <article key={plan.id} className="rounded-lg border p-4">
              <h3 className="font-medium">{plan.campaignName}</h3>
              <p className="mt-1 text-sm text-neutral-500">{t('Draf ·')} {plan.destinationAccounts?.map(item => item.handle || item.accountName).join(', ') || t('Akun tujuan belum dipilih pada rancangan lama')}</p>
              <p className="mt-2 text-sm">{t('Rencana')} {plan.budget.appliedDailyBudgetIdr.toLocaleString('id-ID')} / hari · {plan.budget.durationDays} {t('hari · Total Rp')}{plan.budget.totalBudgetIdr.toLocaleString('id-ID')}</p>
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer font-medium">{t('Lihat target & materi')}</summary>
                <p className="mt-2 text-neutral-500">{t('Usia')} {plan.demographics.ageMin}–{plan.demographics.ageMax} · {plan.demographics.locations.map(item => item.cityOrPinName).join(', ')} · {plan.validatedInterests.map(item => item.name).join(', ')}</p>
                {plan.aiPlanning && (
                  <div className="mt-3 rounded-lg border bg-white p-3">
                    <p className="font-medium">{t('Strategi AI yang ditinjau')}</p>
                    <p className="mt-2 text-neutral-600">{plan.aiPlanning.strategy.summary}</p>
                    <p className="mt-2 text-neutral-500">
                      {t('Minat usulan:')} {plan.aiPlanning.strategy.interests.join(', ') || t('Audiens luas')}{' '}
                      {plan.validatedInterests.some(item => /^\d{1,32}$/.test(item.id)) ? t('· minat Meta terverifikasi') : t('· belum divalidasi Meta')}
                    </p>
                  </div>
                )}
                {plan.creatives.map(creative => (
                  <div key={creative.id} className="mt-3 rounded-lg bg-neutral-50 p-3">
                    <h4 className="font-medium">{creative.variantLabel} · {creative.headline}</h4>
                    <p className="mt-1 whitespace-pre-line text-neutral-600">{creative.primaryText}</p>
                  </div>
                ))}
              </details>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
