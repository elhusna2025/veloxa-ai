'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { History, Save, X } from 'lucide-react';
import {
  MAX_YOUTUBE_VIDEO_MINUTES, type AdminModelOverrides, type AdminPlanSettings,
  type AdminQuotaOverrides, type AdminSettingsUpdate, type AdminSettingsView,
} from '@/lib/admin-settings';
import { formatBillingIdr } from '@/lib/billing';
import { SUBSCRIPTION_PLANS } from '@/lib/veloxa-engine';
import { VeloxaSelect } from './VeloxaSelect';
import styles from './VeloxaSuperAdmin.module.css';
import settings from './VeloxaAdminSettings.module.css';

type RequestSettings = <T>(url: string, init?: RequestInit) => Promise<T>;
type Change = Omit<AdminSettingsUpdate, 'workspaceId' | 'expectedRevision' | 'reason'>;
type LimitKey =
  | 'dailyDraftLimit'
  | 'dailyPublicationLimit'
  | 'monthlyPublicationLimit'
  | 'monthlyVideoMotionLimit'
  | 'maxYoutubeMinutes';
type LimitFields = Record<LimitKey, string>;
type PlanFormFields = LimitFields & { priceMonthlyIdr: string };
type UnlimitedFields = Record<LimitKey, boolean>;
const MIN_PAID_PRICE_IDR = 10_000;
const MAX_PAID_PRICE_IDR = 100_000_000;
const modelFields = [
  { key: 'scriptModel', label: 'Model naskah & caption' },
  { key: 'imageModel', label: 'Model gambar' },
  { key: 'voiceModel', label: 'Model narasi suara' },
  { key: 'videoModel', label: 'Model gerak video AI' },
] as const;
const limitFields: ReadonlyArray<{ key: LimitKey; label: string; hint?: string }> = [
  { key: 'dailyDraftLimit', label: 'Pembuatan draf per hari' },
  { key: 'dailyPublicationLimit', label: 'Publikasi per hari' },
  { key: 'monthlyPublicationLimit', label: 'Publikasi per bulan' },
  { key: 'monthlyVideoMotionLimit', label: 'Hero Motion AI per bulan' },
  { key: 'maxYoutubeMinutes', label: 'Durasi maks. video YouTube (menit)', hint: `1–${MAX_YOUTUBE_VIDEO_MINUTES} menit` },
];
const dateTime = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' });
const number = new Intl.NumberFormat('id-ID');
const savedLimits = (limits: Partial<Record<LimitKey, number | null>>): LimitFields => ({
  dailyDraftLimit: String(limits.dailyDraftLimit ?? ''),
  dailyPublicationLimit: String(limits.dailyPublicationLimit ?? ''),
  monthlyPublicationLimit: String(limits.monthlyPublicationLimit ?? ''),
  monthlyVideoMotionLimit: String(limits.monthlyVideoMotionLimit ?? ''),
  maxYoutubeMinutes: String(limits.maxYoutubeMinutes ?? ''),
});
const defaultPlanPrice = (plan: AdminPlanSettings) =>
  plan.id === 'free_trial' ? 0 : (plan.priceMonthlyIdr ?? SUBSCRIPTION_PLANS[plan.id].priceMonthlyIdr);
const savedPlanFields = (plan: AdminPlanSettings): PlanFormFields => ({
  ...savedLimits(plan),
  priceMonthlyIdr: String(defaultPlanPrice(plan)),
});
const sameLimits = (a: LimitFields, b: LimitFields) => limitFields.every(({ key }) => a[key] === b[key]);
const validPaidPrice = (value: string) =>
  /^\d+$/.test(value) && Number(value) >= MIN_PAID_PRICE_IDR && Number(value) <= MAX_PAID_PRICE_IDR;
const savedUnlimited = (limits: AdminQuotaOverrides): UnlimitedFields => ({
  dailyDraftLimit: limits.dailyDraftLimit === null,
  dailyPublicationLimit: limits.dailyPublicationLimit === null,
  monthlyPublicationLimit: limits.monthlyPublicationLimit === null,
  monthlyVideoMotionLimit: limits.monthlyVideoMotionLimit === null,
  maxYoutubeMinutes: limits.maxYoutubeMinutes === null,
});
const unlimitedLabels: Record<LimitKey, string> = {
  dailyDraftLimit: 'Tanpa batas pembuatan draf',
  dailyPublicationLimit: 'Tanpa batas publikasi harian',
  monthlyPublicationLimit: 'Tanpa batas publikasi bulanan',
  monthlyVideoMotionLimit: 'Tanpa batas Hero Motion bulanan',
  maxYoutubeMinutes: `Tanpa batas paket (maks. ${MAX_YOUTUBE_VIDEO_MINUTES} menit)`,
};
const validLimit = (key: LimitKey, value: string) => {
  if (!/^\d+$/.test(value)) return false;
  const parsed = Number(value);
  if (key === 'maxYoutubeMinutes') return parsed >= 1 && parsed <= MAX_YOUTUBE_VIDEO_MINUTES;
  return parsed <= (key === 'monthlyPublicationLimit' ? 1_000_000 : key === 'monthlyVideoMotionLimit' ? 100_000 : 10_000);
};
const displayLimit = (value: number | null, key?: LimitKey) => {
  if (value === null) {
    return key === 'maxYoutubeMinutes' ? `Tanpa batas paket (maks. ${MAX_YOUTUBE_VIDEO_MINUTES} menit)` : 'Tanpa batas';
  }
  return key === 'maxYoutubeMinutes' ? `${number.format(value)} menit` : number.format(value);
};

function LimitInputs({ values, workspace, unlimitedLimits, onUnlimited, onChange }: {
  values: LimitFields;
  workspace?: boolean;
  unlimitedLimits?: UnlimitedFields;
  onUnlimited?: (key: LimitKey, value: boolean) => void;
  onChange: (key: LimitKey, value: string) => void;
}) {
  const id = useId();
  const [touched, setTouched] = useState<Partial<Record<LimitKey, boolean>>>({});
  return <div className={settings.limitFields}>
    {limitFields.map(({ key, label, hint }) => {
      const unlimited = workspace && unlimitedLimits?.[key];
      const placeholder = workspace ? 'Ikuti paket' : key === 'dailyPublicationLimit' ? 'Tanpa batas' : 'Isi batas paket';
      const optionalEmpty = workspace || key === 'dailyPublicationLimit';
      const fieldInvalid = !unlimited && (values[key] ? !validLimit(key, values[key]) : !optionalEmpty);
      const hintId = hint ? `${id}${key}-hint` : undefined;
      return <div key={key} className={settings.field}>
        <label htmlFor={id + key}>{label}</label>
        {hint && <p id={hintId} className={styles.meta}>{hint}</p>}
        <input id={id + key} name={key} type="text" inputMode="numeric" pattern="[0-9]*" maxLength={key === 'maxYoutubeMinutes' ? 3 : 12}
          enterKeyHint="done" aria-describedby={hintId} aria-invalid={touched[key] && fieldInvalid ? 'true' : 'false'}
          value={unlimited ? '' : values[key]} disabled={unlimited} placeholder={unlimited ? (key === 'maxYoutubeMinutes' ? `Maks. ${MAX_YOUTUBE_VIDEO_MINUTES} menit` : 'Tanpa batas') : placeholder}
          required={!optionalEmpty}
          onBlur={() => setTouched(current => ({ ...current, [key]: true }))}
          onChange={event => onChange(key, event.target.value)} />
        {workspace && <label className={settings.checkbox}>
          <input type="checkbox" checked={!!unlimitedLimits?.[key]} onChange={event => onUnlimited?.(key, event.target.checked)} /> {unlimitedLabels[key]}
        </label>}
      </div>;
    })}
  </div>;
}

function SettingsConfirmation({ scope, revision, change, summary, close, save }: {
  scope: string;
  revision: number;
  change: Change;
  summary: string[];
  close: () => void;
  save: (reason: string) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);
  const restoring = change.restoreRevision !== undefined;
  useEffect(() => {
    const element = dialog.current!;
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    element.showModal();
    return () => { element.close(); if (returnFocus?.isConnected) returnFocus.focus(); };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reason.trim().length < 5 || submitting.current) return;
    submitting.current = true;
    setPending(true);
    setError('');
    try {
      await save(reason.trim());
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Pengaturan belum disimpan. Coba lagi.');
      setPending(false);
    } finally {
      submitting.current = false;
    }
  }

  return <dialog className={styles.dialog} ref={dialog} aria-labelledby="admin-settings-confirm-title"
    onCancel={event => { event.preventDefault(); if (!pending) close(); }}>
    <form onSubmit={submit}>
      <div className={styles.dialogHead}>
        <h2 id="admin-settings-confirm-title">{restoring ? 'Pulihkan pengaturan?' : 'Simpan pengaturan?'}</h2>
        <button type="button" className={styles.iconButton} disabled={pending} onClick={close} aria-label="Tutup dialog"><X size={20} /></button>
      </div>
      <p><strong>{scope}</strong> <span className={styles.meta}>Revisi saat ini {revision}</span></p>
      {restoring ? <p className={styles.description}>Pengaturan pada revisi {change.restoreRevision} akan dipakai sebagai revisi baru.</p>
        : <ul className={settings.summary}>{summary.map(item => <li key={item}>{item}</li>)}</ul>}
      <label htmlFor="admin-settings-reason">Alasan perubahan</label>
      <textarea id="admin-settings-reason" rows={3} maxLength={240} value={reason} disabled={pending}
        onChange={event => setReason(event.target.value)} required minLength={5} placeholder="Contoh: Uji model gambar untuk workspace ini." />
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.dialogActions}>
        <button type="button" className={styles.button} disabled={pending} onClick={close}>Batal</button>
        <button type="submit" className={styles.primary} disabled={pending || reason.trim().length < 5}>
          {pending ? (restoring ? 'Memulihkan…' : 'Menyimpan…') : (restoring ? 'Pulihkan pengaturan' : 'Simpan pengaturan')}
        </button>
      </div>
    </form>
  </dialog>;
}

export function VeloxaAdminSettings({ data, request, endpoint, onDirty, onSaved, onReset }: {
  data: AdminSettingsView;
  request: RequestSettings;
  endpoint: string;
  onDirty: (dirty: boolean) => void;
  onSaved: (restored: boolean) => void;
  onReset: () => void;
}) {
  const [models, setModels] = useState<AdminModelOverrides>(data.models);
  const [workspaceLimits, setWorkspaceLimits] = useState<LimitFields>(() => savedLimits(data.scope === 'workspace' ? data.quota : {}));
  const [unlimitedLimits, setUnlimitedLimits] = useState(() => savedUnlimited(data.scope === 'workspace' ? data.quota : {}));
  const [editedPlans, setEditedPlans] = useState<Record<string, PlanFormFields>>({});
  const [priceTouched, setPriceTouched] = useState<Record<string, boolean>>({});
  const [selectedPlanId, setSelectedPlanId] = useState(data.scope === 'global' ? data.plans[0]?.id ?? '' : '');
  const [confirmation, setConfirmation] = useState<Change | null>(null);
  const global = data.scope === 'global';
  const plans = global ? data.plans : [];
  const selectedPlan = plans.find(plan => plan.id === selectedPlanId);
  const scope = global ? 'Seluruh platform' : data.workspaceName;
  const workspace = global ? undefined : data.workspaceId;
  const changedModelFields = modelFields.filter(({ key }) => models[key] !== data.models[key]);
  const modelChanged = changedModelFields.length > 0;
  const unavailableSelection = modelChanged && modelFields.some(({ key }) => models[key] && !data.availableModels[key].includes(models[key]!));
  const originalWorkspaceLimits = savedLimits(global ? {} : data.quota);
  const originalUnlimited = savedUnlimited(global ? {} : data.quota);
  const workspaceChanged = !global && (!sameLimits(originalWorkspaceLimits, workspaceLimits) || limitFields.some(({key}) => unlimitedLimits[key] !== originalUnlimited[key]));
  const changedPlans = plans.filter(plan => {
    const edited = editedPlans[plan.id];
    if (!edited) return false;
    const saved = savedPlanFields(plan);
    return !sameLimits(saved, edited) || (plan.id !== 'free_trial' && edited.priceMonthlyIdr !== saved.priceMonthlyIdr);
  });
  const dirty = modelChanged || workspaceChanged || changedPlans.length > 0;
  const invalidWorkspace = !global && limitFields.some(({ key }) => !unlimitedLimits[key] && !!workspaceLimits[key] && !validLimit(key, workspaceLimits[key]));
  const invalidPlanPrice = changedPlans.find(plan => plan.id !== 'free_trial' && !validPaidPrice(editedPlans[plan.id].priceMonthlyIdr));
  const invalidPlan = changedPlans.find(plan => limitFields.some(({ key }) => {
    const value = editedPlans[plan.id][key];
    return key === 'dailyPublicationLimit' ? !!value && !validLimit(key, value) : !validLimit(key, value);
  }));
  const invalid = unavailableSelection || invalidWorkspace || !!invalidPlanPrice || !!invalidPlan;
  useEffect(() => { onDirty(dirty); }, [dirty, onDirty]);
  useEffect(() => () => onDirty(false), [onDirty]);

  const selectModel = (key: keyof AdminModelOverrides, value: string) => {
    setModels(current => {
      const next = { ...current };
      if (value) next[key] = value;
      else delete next[key];
      return next;
    });
  };
  const quotaUpdate = () => {
    const quota: AdminQuotaOverrides = {};
    for (const { key } of limitFields) {
      if (unlimitedLimits[key]) quota[key] = null;
      else if (workspaceLimits[key]) quota[key] = Number(workspaceLimits[key]);
    }
    return quota;
  };
  const planUpdate = (plan: AdminPlanSettings) => {
    const values = editedPlans[plan.id];
    const saved = savedPlanFields(plan);
    return {
      id: plan.id,
      ...(plan.id !== 'free_trial' && values.priceMonthlyIdr !== saved.priceMonthlyIdr
        ? { priceMonthlyIdr: Number(values.priceMonthlyIdr) }
        : {}),
      dailyDraftLimit: Number(values.dailyDraftLimit),
      dailyPublicationLimit: values.dailyPublicationLimit ? Number(values.dailyPublicationLimit) : null,
      monthlyPublicationLimit: Number(values.monthlyPublicationLimit),
      ...(values.monthlyVideoMotionLimit !== saved.monthlyVideoMotionLimit
        ? { monthlyVideoMotionLimit: Number(values.monthlyVideoMotionLimit) }
        : {}),
      ...(values.maxYoutubeMinutes !== saved.maxYoutubeMinutes
        ? { maxYoutubeMinutes: Number(values.maxYoutubeMinutes) }
        : {}),
    };
  };
  const formatLimitSummary = (key: LimitKey, value: string, forWorkspace: boolean, unlimited = false) => {
    if (unlimited) return key === 'maxYoutubeMinutes' ? `Tanpa batas paket (maks. ${MAX_YOUTUBE_VIDEO_MINUTES} menit)` : 'Tanpa batas';
    if (!value) return forWorkspace ? 'Ikuti paket' : 'Tanpa batas';
    return key === 'maxYoutubeMinutes' ? `${value} menit` : value;
  };
  const summary = [
    ...changedModelFields.map(({ key, label }) => `${label} · ${models[key] ?? data.defaultModels[key]}`),
    ...(workspaceChanged ? limitFields.filter(({ key }) => workspaceLimits[key] !== originalWorkspaceLimits[key] || unlimitedLimits[key] !== originalUnlimited[key]).map(({ key, label }) =>
      `${label} · ${formatLimitSummary(key, workspaceLimits[key], true, unlimitedLimits[key])}`) : []),
    ...changedPlans.flatMap(plan => {
      const edited = editedPlans[plan.id];
      const saved = savedPlanFields(plan);
      const items: string[] = [];
      if (plan.id !== 'free_trial' && edited.priceMonthlyIdr !== saved.priceMonthlyIdr && validPaidPrice(edited.priceMonthlyIdr)) {
        items.push(`${plan.label} · Harga per 30 hari · ${formatBillingIdr(Number(edited.priceMonthlyIdr))}`);
      }
      for (const { key, label } of limitFields) {
        if (edited[key] !== saved[key]) {
          items.push(`${plan.label} · ${label} · ${formatLimitSummary(key, edited[key], false)}`);
        }
      }
      return items;
    }),
  ];

  return <>
    <div className={settings.context}>
      <strong>{scope}</strong>
      <span className={styles.badge} data-tone={dirty ? 'warn' : 'muted'} role="status">{dirty ? 'Perubahan belum disimpan' : `Revisi ${data.revision} tersimpan`}</span>
    </div>
    <form className={settings.form} onSubmit={event => {
      event.preventDefault();
      if (!dirty || invalid) return;
      setConfirmation({
        ...(modelChanged ? { models } : {}),
        ...(workspaceChanged ? { quota: quotaUpdate() } : {}),
        ...(changedPlans.length ? { plans: changedPlans.map(planUpdate) } : {}),
      });
    }}>
      <section className={styles.panel} aria-labelledby="admin-model-settings-title">
        <h2 id="admin-model-settings-title">Model AI</h2>
        <p className={styles.description}>{global ? 'Model ini berlaku untuk workspace tanpa pilihan khusus.' : 'Pilih model khusus atau ikuti pengaturan platform.'}</p>
        <div className={settings.modelFields}>
          {modelFields.map(({ key, label }) => {
            const choices = data.availableModels[key];
            const chosen = models[key];
            const unavailable = !!chosen && !choices.includes(chosen);
            const stored = data.models[key];
            const storedUnavailable = !!stored && !choices.includes(stored);
            const id = 'admin-model-' + key;
            return <div key={key} className={settings.field}>
              <label htmlFor={id}>{label}</label>
              <VeloxaSelect id={id} value={chosen ?? ''} onValueChange={value => selectModel(key, value)}>
                <option value="">{global ? 'Bawaan' : 'Ikuti platform'} · {data.defaultModels[key]}</option>
                {unavailable && <option value={chosen} disabled>{chosen} (tidak tersedia)</option>}
                {choices.map(model => <option key={model} value={model}>{model}</option>)}
              </VeloxaSelect>
              {storedUnavailable && <p className={styles.meta}>Model tersimpan sudah tidak tersedia. Model yang sedang digunakan: {data.effectiveModels[key]}.</p>}
            </div>;
          })}
        </div>
        {unavailableSelection && <p role="status" className={styles.note}>Ganti model yang sudah tidak tersedia atau pilih model bawaan sebelum menyimpan pengaturan model.</p>}
      </section>
      <section className={styles.panel} aria-labelledby="admin-limit-settings-title">
        <h2 id="admin-limit-settings-title">{global ? 'Harga dan kuota per paket' : 'Kuota khusus workspace'}</h2>
        <p className={styles.meta}>Batas 0 menahan pembuatan draf atau publikasi baru sesuai jenis kuota.</p>
        {global ? <>
          <p className={styles.description}>Atur harga langganan per 30 hari, batas draf harian, publikasi, Hero Motion AI, dan durasi maksimal video YouTube (1–{MAX_YOUTUBE_VIDEO_MINUTES} menit). Batas publikasi harian boleh dikosongkan.</p>
          <div className={settings.planPicker}>
            <label htmlFor="admin-settings-plan">Pilih paket</label>
            <VeloxaSelect id="admin-settings-plan" value={selectedPlanId} onValueChange={id => {
              const plan = plans.find(item => item.id === id);
              if (plan) setSelectedPlanId(plan.id);
            }}>
              {plans.map(plan => {
                const price = defaultPlanPrice(plan);
                return <option key={plan.id} value={plan.id}>{`${plan.label} · ${price === 0 ? 'Gratis' : formatBillingIdr(price)}`}</option>;
              })}
            </VeloxaSelect>
          </div>
          {selectedPlan && <>
            <div className={`${settings.field} mt-4 max-w-[24rem]`}>
              <label htmlFor="admin-plan-price">Harga per 30 hari (IDR)</label>
              <p id="admin-plan-price-hint" className={styles.meta}>
                {selectedPlan.id === 'free_trial'
                  ? 'Paket uji coba selalu gratis (Rp 0).'
                  : 'Angka bulat Rupiah tanpa titik (Rp 10.000 – Rp 100.000.000).'}
              </p>
              <input
                id="admin-plan-price"
                aria-describedby="admin-plan-price-hint"
                aria-invalid={selectedPlan.id !== 'free_trial' && !!priceTouched[selectedPlan.id] && !validPaidPrice((editedPlans[selectedPlan.id] ?? savedPlanFields(selectedPlan)).priceMonthlyIdr) || undefined}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={9}
                disabled={selectedPlan.id === 'free_trial'}
                value={selectedPlan.id === 'free_trial' ? '0' : (editedPlans[selectedPlan.id] ?? savedPlanFields(selectedPlan)).priceMonthlyIdr}
                onBlur={() => setPriceTouched(current => ({ ...current, [selectedPlan.id]: true }))}
                onChange={event => setEditedPlans(current => ({
                  ...current,
                  [selectedPlan.id]: {
                    ...(current[selectedPlan.id] ?? savedPlanFields(selectedPlan)),
                    priceMonthlyIdr: event.target.value,
                  },
                }))}
              />
            </div>
            <LimitInputs values={editedPlans[selectedPlan.id] ?? savedPlanFields(selectedPlan)}
              onChange={(key, value) => setEditedPlans(current => ({
                ...current,
                [selectedPlan.id]: { ...(current[selectedPlan.id] ?? savedPlanFields(selectedPlan)), [key]: value },
              }))} />
          </>}
          {invalidPlanPrice && <p role="status" className={styles.error}>Periksa harga untuk {invalidPlanPrice.label}. Gunakan angka bulat Rp 10.000 hingga Rp 100.000.000.</p>}
          {invalidPlan && <p role="status" className={styles.error}>Periksa angka kuota untuk {invalidPlan.label}. Durasi YouTube 1–{MAX_YOUTUBE_VIDEO_MINUTES} menit; kuota lain maksimal 10.000 per hari dan 1.000.000 per bulan.</p>}
        </> : <>
          <p className={styles.description}>Batas ini berlaku untuk seluruh bisnis di workspace. Kosongkan kolom untuk mengikuti paket.</p>
          <dl className={settings.effective}>{limitFields.map(({ key, label }) => <div key={key}>
            <dt>{label} saat ini</dt><dd>{displayLimit(data.effectiveQuota[key], key)}</dd>
          </div>)}</dl>
          <LimitInputs values={workspaceLimits} workspace unlimitedLimits={unlimitedLimits} onUnlimited={(key,value) => setUnlimitedLimits(current=>({...current,[key]:value}))} onChange={(key, value) => setWorkspaceLimits(current => ({ ...current, [key]: value }))} />
          {invalidWorkspace && <p role="status" className={styles.error}>Durasi YouTube harus 1–{MAX_YOUTUBE_VIDEO_MINUTES} menit; kuota lain maksimal 10.000 per hari dan 1.000.000 per bulan.</p>}
        </>}
      </section>
      <div className={settings.actions}>
        {dirty && <button type="button" className={styles.button} onClick={onReset}>Batalkan perubahan</button>}
        <button type="submit" className={styles.primary} disabled={!dirty || invalid}><Save size={16} aria-hidden /> Tinjau perubahan</button>
      </div>
    </form>
    <section className={styles.panel} aria-labelledby="admin-settings-history-title">
      <h2 id="admin-settings-history-title">Riwayat perubahan</h2>
      {data.audit.length ? <ol className={settings.audit}>
        {data.audit.map(entry => <li key={entry.id}>
          <div>
            <strong>Revisi {entry.revision}{entry.action === 'restore' && ` · Pemulihan dari revisi ${entry.restoredFrom}`}</strong>
            <span className={styles.meta}>{entry.actor} · {dateTime.format(entry.at)} WIB</span>
            <p>{entry.reason}</p>
            {!!entry.changes?.length && <ul className={settings.summary}>{entry.changes.map((change, index) => <li key={index}>{change}</li>)}</ul>}
          </div>
          {entry.revision < data.revision && <button type="button" className={styles.button} disabled={dirty}
            onClick={() => setConfirmation({ restoreRevision: entry.revision })}><History size={16} aria-hidden /> Pulihkan revisi {entry.revision}</button>}
        </li>)}
      </ol> : <p className={styles.empty}>Belum ada perubahan tersimpan.</p>}
      {data.revision > 0 && <button type="button" className={styles.link} disabled={dirty}
        onClick={() => setConfirmation({ restoreRevision: 0 })}><History size={16} aria-hidden /> Pulihkan pengaturan awal</button>}
      {dirty && data.revision > 0 && <p className={styles.meta}>Simpan atau batalkan perubahan sebelum memulihkan revisi.</p>}
    </section>
    {confirmation && <SettingsConfirmation scope={scope} revision={data.revision} change={confirmation} summary={summary}
      close={() => setConfirmation(null)} save={async reason => {
        const body: AdminSettingsUpdate = {
          ...(workspace ? { workspaceId: workspace } : {}),
          expectedRevision: data.revision, reason, ...confirmation,
        };
        await request(endpoint, { method: 'PATCH', body: JSON.stringify(body) });
        onDirty(false);
        setConfirmation(null);
        onSaved(confirmation.restoreRevision !== undefined);
      }} />}
  </>;
}
