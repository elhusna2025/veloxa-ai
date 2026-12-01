'use client';

import Link from 'next/link';
import { useEffect, useId, useState } from 'react';
import { VeloxaSelect } from '@/components/VeloxaSelect';
import {
  loadSavedVeloxaLocale,
  saveVeloxaLocale,
  type VeloxaLocale,
} from '@/lib/veloxa-i18n';

export type VeloxaServiceStatusKind =
  | 'maintenance'
  | 'not-found'
  | 'route-error'
  | 'global-error';

type StatusLocale = 'id' | 'en' | 'ar';

const LANGUAGE_OPTIONS: { code: StatusLocale; label: string }[] = [
  { code: 'id', label: 'ID · Indonesia' },
  { code: 'en', label: 'EN · English' },
  { code: 'ar', label: 'AR · العربية' },
];

const COPY: Record<
  StatusLocale,
  {
    languageLabel: string;
    homeAriaLabel: string;
    footerNavLabel: string;
    homeLink: string;
    termsLink: string;
    privacyLink: string;
    reloadAction: string;
    checkingAction: string;
    checkStatusAction: string;
    stillMaintenance: (wibTime: string) => string;
    checkFailed: (wibTime: string) => string;
    readyRedirect: string;
    kinds: Record<
      VeloxaServiceStatusKind,
      {
        badge: string;
        title: string;
        description: string;
        safetyHeading?: string;
        safetyPoints?: string[];
      }
    >;
  }
> = {
  id: {
    languageLabel: 'Pilih bahasa',
    homeAriaLabel: 'Veloxa AI — kembali ke beranda',
    footerNavLabel: 'Tautan Veloxa',
    homeLink: 'Kembali ke Beranda',
    termsLink: 'Ketentuan',
    privacyLink: 'Privasi',
    reloadAction: 'Muat ulang layar',
    checkingAction: 'Memeriksa layanan...',
    checkStatusAction: 'Periksa status layanan',
    stillMaintenance: wibTime =>
      `Pemeliharaan masih berlangsung (diperiksa ${wibTime} WIB). Silakan coba lagi sebentar lagi.`,
    checkFailed: wibTime =>
      `Layanan belum merespons saat diperiksa ${wibTime} WIB. Coba periksa kembali dalam beberapa saat.`,
    readyRedirect: 'Layanan sudah kembali normal. Mengarahkan ke Beranda...',
    kinds: {
      maintenance: {
        badge: 'Pemeliharaan terjadwal',
        title: 'Veloxa AI sedang dalam pembaruan layanan',
        description:
          'Kami sedang menyelesaikan pembaruan sistem agar studio konten, penjadwalan, dan koneksi kanal berjalan lebih andal.',
        safetyHeading: 'Yang tetap aman selama pemeliharaan:',
        safetyPoints: [
          'Profil bisnis, identitas visual, dan aset Brand Vault Anda tetap tersimpan.',
          'Seluruh draf konten dan jadwal terencana tidak hilang atau terhapus.',
          'Halaman Ketentuan dan Kebijakan Privasi tetap dapat diakses kapan saja.',
        ],
      },
      'not-found': {
        badge: 'Halaman tidak ditemukan',
        title: 'Tautan ini belum atau tidak lagi tersedia',
        description:
          'Alamat halaman mungkin berubah atau salah ketik. Kembali ke Beranda untuk melanjutkan pekerjaan Anda di Veloxa AI.',
      },
      'route-error': {
        badge: 'Gangguan sementara',
        title: 'Tampilan sedang mengalami kendala',
        description:
          'Data bisnis dan draf tersimpan Anda tetap aman. Muat ulang layar ini untuk mencoba lagi.',
      },
      'global-error': {
        badge: 'Gangguan aplikasi',
        title: 'Aplikasi perlu dimuat ulang',
        description:
          'Terjadi kendala saat menyiapkan halaman ini. Muat ulang aplikasi atau kembali ke Beranda.',
      },
    },
  },
  en: {
    languageLabel: 'Select language',
    homeAriaLabel: 'Veloxa AI — back to home',
    footerNavLabel: 'Veloxa links',
    homeLink: 'Back to Home',
    termsLink: 'Terms',
    privacyLink: 'Privacy',
    reloadAction: 'Reload screen',
    checkingAction: 'Checking service...',
    checkStatusAction: 'Check service status',
    stillMaintenance: wibTime =>
      `Maintenance is still in progress (checked ${wibTime} WIB). Please try again shortly.`,
    checkFailed: wibTime =>
      `The service did not respond at ${wibTime} WIB. Please check again in a moment.`,
    readyRedirect: 'Service is back online. Redirecting to Home...',
    kinds: {
      maintenance: {
        badge: 'Scheduled maintenance',
        title: 'Veloxa AI is currently updating',
        description:
          'We are completing a service update so your content studio, scheduling, and channel connections stay reliable.',
        safetyHeading: 'What remains safe during maintenance:',
        safetyPoints: [
          'Your saved business profiles, visual identity, and Brand Vault assets remain intact.',
          'All saved drafts and planned schedules are preserved.',
          'Our Terms of Service and Privacy Policy remain accessible.',
        ],
      },
      'not-found': {
        badge: 'Page not found',
        title: 'This page is not available',
        description:
          'The link may have moved or been mistyped. Return to Home to continue working in Veloxa AI.',
      },
      'route-error': {
        badge: 'Temporary issue',
        title: 'This screen ran into an issue',
        description:
          'Your saved workspace data remains safe. Reload this screen or return to Home to continue.',
      },
      'global-error': {
        badge: 'Application issue',
        title: 'The application needs a reload',
        description:
          'An unexpected issue prevented this page from rendering. Reload the app or return to Home.',
      },
    },
  },
  ar: {
    languageLabel: 'اختر اللغة',
    homeAriaLabel: 'Veloxa AI — العودة إلى الرئيسية',
    footerNavLabel: 'روابط Veloxa',
    homeLink: 'العودة إلى الرئيسية',
    termsLink: 'الشروط',
    privacyLink: 'الخصوصية',
    reloadAction: 'إعادة تحميل الشاشة',
    checkingAction: 'جارٍ فحص الخدمة...',
    checkStatusAction: 'التحقق من حالة الخدمة',
    stillMaintenance: wibTime =>
      `لا تزال الصيانة جارية (تم الفحص الساعة ${wibTime} WIB). يرجى المحاولة مرة أخرى بعد قليل.`,
    checkFailed: wibTime =>
      `لم تستجب الخدمة عند الفحص الساعة ${wibTime} WIB. حاول مرة أخرى بعد لحظات.`,
    readyRedirect: 'عادت الخدمة للعمل بشكل طبيعي. جارٍ التوجيه إلى الرئيسية...',
    kinds: {
      maintenance: {
        badge: 'صيانة مجدولة',
        title: 'يتم الآن تحديث خدمة Veloxa AI',
        description:
          'نعمل على استكمال تحديث النظام لضمان استقرار استوديو المحتوى والجدولة وربط القنوات.',
        safetyHeading: 'ما يبقى آمناً أثناء الصيانة:',
        safetyPoints: [
          'تبقى ملفات الأنشطة التجارية والهوية البصرية ومكتبة Brand Vault محفوظة.',
          'جميع المسودات والمنشورات المجدولة محفوظة دون تغيير.',
          'تظل صفحات الشروط وسياسة الخصوصية متاحة للوصول في أي وقت.',
        ],
      },
      'not-found': {
        badge: 'الصفحة غير موجودة',
        title: 'هذا الرابط غير متاح حالياً',
        description:
          'ربما تغيّر عنوان الصفحة أو تم إدخاله بشكل غير صحيح. عد إلى الرئيسية للمتابعة في Veloxa AI.',
      },
      'route-error': {
        badge: 'عطل مؤقت',
        title: 'حدث خلل أثناء عرض هذه الشاشة',
        description:
          'بياناتك المحفوظة لا تزال آمنة. أعد تحميل الشاشة أو عد إلى الرئيسية للمتابعة.',
      },
      'global-error': {
        badge: 'عطل في التطبيق',
        title: 'يلزم إعادة تحميل التطبيق',
        description:
          'حدث خطأ غير متوقع أثناء تحميل الصفحة. أعد المحاولة أو عد إلى الرئيسية.',
      },
    },
  },
};

function normalizeStatusLocale(value: VeloxaLocale): StatusLocale {
  return value === 'id' || value === 'ar' ? value : 'en';
}

function formatWibTime(date: Date): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta',
    }).format(date);
  } catch {
    return 'WIB';
  }
}

export function VeloxaServiceStatusScreen({
  kind,
  onReset,
}: {
  kind: VeloxaServiceStatusKind;
  onReset?: () => void;
}) {
  const [locale, setLocale] = useState<StatusLocale>('id');
  const [checking, setChecking] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const languageSelectId = useId();

  useEffect(() => {
    try {
      setLocale(normalizeStatusLocale(loadSavedVeloxaLocale()));
    } catch {
      // Abaikan gangguan storage pada browser terbatas.
    }
  }, []);

  const handleLocaleChange = (value: string) => {
    const next = normalizeStatusLocale(value as VeloxaLocale);
    setLocale(next);
    setStatusMessage('');
    try {
      saveVeloxaLocale(next);
    } catch {
      // Abaikan gangguan storage pada browser terbatas.
    }
  };

  const handleCheckService = async () => {
    if (checking) return;
    setChecking(true);
    setStatusMessage('');
    const checkedLabel = formatWibTime(new Date());
    try {
      const response = await fetch('/api/veloxa/health/', { cache: 'no-store' });
      if (response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          maintenance?: boolean;
        } | null;
        if (payload && payload.maintenance === false) {
          setStatusMessage(COPY[locale].readyRedirect);
          window.location.assign('/');
          return;
        }
      }
      setStatusMessage(COPY[locale].stillMaintenance(checkedLabel));
    } catch {
      setStatusMessage(COPY[locale].checkFailed(checkedLabel));
    } finally {
      setChecking(false);
    }
  };

  const t = COPY[locale];
  const content = t.kinds[kind];
  const dir = locale === 'ar' ? 'rtl' : 'ltr';
  const focusRing =
    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[#A92E5D]';

  return (
    <div
      lang={locale}
      dir={dir}
      className="veloxa-app-ui flex min-h-dvh flex-col bg-[#F6F7F9] text-[#171717]"
    >
      <header className="w-full border-b border-[#E5E5E5] bg-white">
        <div className="mx-auto flex w-full max-w-[920px] items-center justify-between gap-3 px-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
          <a
            href="/"
            dir="ltr"
            aria-label={t.homeAriaLabel}
            className={`inline-flex min-h-[44px] items-center gap-2.5 rounded-[8px] px-1 text-[1.125rem] font-semibold tracking-tight text-[#171717] ${focusRing}`}
          >
            <span
              aria-hidden="true"
              className="grid h-8 w-8 place-items-center rounded-[8px] bg-[#682943] text-base font-semibold text-white"
            >
              v
            </span>
            <span>
              veloxa
              <span aria-hidden="true" className="text-[#A92E5D]">
                .
              </span>
            </span>
          </a>

          <div className="flex items-center gap-2">
            <label htmlFor={languageSelectId} className="sr-only">
              {t.languageLabel}
            </label>
            <VeloxaSelect
              id={languageSelectId}
              fullWidth={false}
              data-testid="status-screen-lang-select"
              value={locale}
              onValueChange={handleLocaleChange}
              className="!min-h-[44px] w-[140px] !border-[#E5E5E5] !bg-white !text-sm !text-[#171717]"
            >
              {LANGUAGE_OPTIONS.map(option => (
                <option key={option.code} value={option.code}>
                  {option.label}
                </option>
              ))}
            </VeloxaSelect>
          </div>
        </div>
      </header>

      <main
        data-testid={
          kind === 'maintenance' ? 'veloxa-maintenance-screen' : `veloxa-${kind}-screen`
        }
        className="mx-auto flex w-full max-w-[680px] flex-1 items-center px-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] py-8 sm:py-12"
      >
        <section className="w-full rounded-[12px] border border-[#E5E5E5] bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.025)] sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-[6px] border border-[#F2D6E0] bg-[#FAF2F5] px-3 py-1 text-[13px] font-medium text-[#A92E5D]">
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full bg-[#A92E5D]"
            />
            <span>{content.badge}</span>
          </div>

          <h1 className="mt-4 text-[1.625rem] font-semibold leading-[1.25] tracking-[-0.02em] text-[#171717] [text-wrap:balance] sm:text-[1.875rem]">
            {content.title}
          </h1>

          <p className="mt-3 text-[16px] leading-[1.6] text-[#525252] [text-wrap:pretty]">
            {content.description}
          </p>

          {content.safetyPoints && content.safetyPoints.length > 0 && (
            <div className="mt-6 rounded-[8px] border border-[#E5E5E5] bg-[#FAFAFB] p-4 sm:p-5">
              {content.safetyHeading && (
                <h2 className="text-[15px] font-semibold text-[#171717]">
                  {content.safetyHeading}
                </h2>
              )}
              <ul className="mt-2.5 grid gap-2 text-[15px] leading-[1.55] text-[#525252] [text-wrap:pretty] list-disc ps-5 marker:text-[#A92E5D]">
                {content.safetyPoints.map(point => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            {kind === 'maintenance' && (
              <button
                type="button"
                data-testid="maintenance-check-btn"
                disabled={checking}
                onClick={handleCheckService}
                className={`inline-flex min-h-[44px] items-center justify-center rounded-[8px] border border-[#171717] bg-[#171717] px-5 py-2.5 text-[15px] font-medium text-white transition-colors hover:bg-[#333333] disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`}
              >
                {checking ? t.checkingAction : t.checkStatusAction}
              </button>
            )}

            {(kind === 'route-error' || kind === 'global-error') && onReset && (
              <button
                type="button"
                data-testid="status-screen-reset-btn"
                onClick={() => onReset()}
                className={`inline-flex min-h-[44px] items-center justify-center rounded-[8px] border border-[#171717] bg-[#171717] px-5 py-2.5 text-[15px] font-medium text-white transition-colors hover:bg-[#333333] ${focusRing}`}
              >
                {t.reloadAction}
              </button>
            )}

            {kind === 'not-found' ? (
              <Link
                href="/"
                className={`inline-flex min-h-[44px] items-center justify-center rounded-[8px] border border-[#171717] bg-[#171717] px-5 py-2.5 text-[15px] font-medium text-white transition-colors hover:bg-[#333333] ${focusRing}`}
              >
                {t.homeLink}
              </Link>
            ) : (
              kind !== 'maintenance' && (
                <a
                  href="/"
                  className={`inline-flex min-h-[44px] items-center justify-center rounded-[8px] border border-[#E5E5E5] bg-white px-5 py-2.5 text-[15px] font-medium text-[#404040] transition-colors hover:border-[#A3A3A3] hover:bg-[#FAFAFA] ${focusRing}`}
                >
                  {t.homeLink}
                </a>
              )
            )}

            <Link
              href="/privacy/"
              className={`inline-flex min-h-[44px] items-center justify-center rounded-[8px] border border-[#E5E5E5] bg-white px-4 py-2.5 text-[15px] font-medium text-[#404040] transition-colors hover:border-[#A3A3A3] hover:bg-[#FAFAFA] ${focusRing}`}
            >
              {t.privacyLink}
            </Link>
          </div>

          {kind === 'maintenance' && statusMessage && (
            <p
              role="status"
              aria-live="polite"
              data-testid="maintenance-status-message"
              className="mt-4 rounded-[8px] border border-[#F2D6E0] bg-[#FAF2F5] px-4 py-3 text-[14px] leading-relaxed text-[#682943]"
            >
              {statusMessage}
            </p>
          )}
        </section>
      </main>

      <footer className="w-full border-t border-[#E5E5E5] bg-white">
        <nav
          aria-label={t.footerNavLabel}
          className="mx-auto flex w-full max-w-[920px] flex-wrap items-center gap-x-6 gap-y-2 px-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 text-sm font-medium text-[#682943]"
        >
          <a
            href="/"
            className={`inline-flex min-h-[44px] items-center hover:underline hover:underline-offset-4 ${focusRing}`}
          >
            Veloxa AI
          </a>
          <Link
            href="/terms/"
            className={`inline-flex min-h-[44px] items-center hover:underline hover:underline-offset-4 ${focusRing}`}
          >
            {t.termsLink}
          </Link>
          <Link
            href="/privacy/"
            className={`inline-flex min-h-[44px] items-center hover:underline hover:underline-offset-4 ${focusRing}`}
          >
            {t.privacyLink}
          </Link>
        </nav>
      </footer>
    </div>
  );
}
export default VeloxaServiceStatusScreen;
