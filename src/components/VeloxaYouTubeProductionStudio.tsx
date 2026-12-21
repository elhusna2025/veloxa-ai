'use client';
import { dawnwrittenChannelId, filmStyles, type FilmStyle } from '@/lib/dawnwritten-story';
import { DawnwrittenEditor } from './DawnwrittenEditor';
import { planDocumentary, reviewedPlan, shotLabel, type DirectedShot } from '@/lib/documentary-direction';
import { documentaryShots, lenses, motifs } from '@/lib/documentary-shots';
import { scriptSections } from '../lib/youtube-script-sections';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { VeloxaSelect } from './VeloxaSelect';
import { DawnwrittenReview } from './DawnwrittenReview';
import { DawnwrittenShort, shortStatus } from './DawnwrittenShort';
import { VeloxaYouTubeThumbnails, type ThumbnailAction } from './VeloxaYouTubeThumbnails';
import { VeloxaYouTubePublish } from './VeloxaYouTubePublish';
import { ShortSeriesPlayer, VeloxaYouTubeChapterShorts } from './VeloxaYouTubeChapterShorts';
import { VeloxaYouTubeChapters } from './VeloxaYouTubeChapters';
import { VeloxaYouTubeUsage } from './VeloxaYouTubeUsage';
import { VeloxaYouTubeProgress } from './VeloxaYouTubeProgress';
import { VeloxaYouTubeSceneGallery } from './VeloxaYouTubeSceneGallery';
import { MAX_YOUTUBE_VIDEO_MINUTES } from '@/lib/admin-settings';
import { veloxaApi } from '@/lib/veloxa-api-client';
import { importExample, importPacingIssue, parseYouTubeScript } from '@/lib/youtube-script-import';
import { supportsDawnwrittenClips, visualMode, productionSummary, type ProductionSummary, youtubeLanguages, youtubeLanguageLabels, youtubeDeliveryDefaults, type YouTubeLanguage, productionResources, productionStageLabel, segmentYouTubeNarration, youtubeProductionSettings, youtubeVoices, youtubeStoryGenres, youtubeGenreLabels, type YouTubeStoryGenre, type YouTubeProduction, type YouTubeProductionSettings, type YouTubeScriptBlock } from '@/lib/youtube-production';

type Props = { workspaceId: string; businessId: string; businessName: string; ready: boolean; onBusyChange: (value: boolean) => void; onDirtyChange: (value: boolean) => void; onManageConnection: () => void; reviewStatus?: 'authorized' | 'failed' | null };
const panel = 'veloxa-panel min-w-0 space-y-5 p-4 sm:p-6';
const field = 'min-h-11 w-full min-w-0 rounded-lg border border-neutral-200 bg-white p-3 text-base focus-visible:outline-2 focus-visible:outline-[#a92e5d]';
const primary = 'veloxa-button-primary min-h-11 text-base disabled:opacity-50';
const secondary = 'veloxa-button-secondary min-h-11 text-base disabled:opacity-50';
const defaults: YouTubeProductionSettings = { kind: 'short', minutes: 1, topic: '', direction: '', voice: 'marin', language: 'id-ID', delivery: youtubeDeliveryDefaults['id-ID'], characters: [] };
const active = (item: YouTubeProduction) => ['planning', 'scripting', 'characters', 'producing'].includes(item.state);
const Label = ({ title, children }: { title: string; children: React.ReactNode }) => <label className="block space-y-2"><span className="text-sm font-medium">{title}</span>{children}</label>;

const historyStep = 12;
const createdDate = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' });

function DocumentaryPlan({ block, frames, directed, firstShot }: { firstShot: number; block: YouTubeScriptBlock; frames?: number[]; directed?: DirectedShot[] }) {
  const recorded = frames?.length === block.scenes.length;
  const shots = directed ?? documentaryShots(block, frames);
  const clock = (frame: number) => (frame / 25).toLocaleString('id-ID', { maximumFractionDigits: 1 });
  return <div className="mt-3 space-y-2">
    <h5 className="font-semibold">Rencana visual · {shots.length} bidikan 3D</h5>
    <p className="text-sm text-neutral-600">{recorded ? 'Waktu mengikuti narasi tersimpan.' : 'Perkiraan waktu dari awal bagian. Batas bidikan mengikuti durasi suara saat produksi.'}</p>
    <ol className="divide-y rounded-lg border px-3">{shots.map((shot, i) => <li key={shot.start} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3 text-sm">
      <span className="w-28 tabular-nums text-[#a92e5d]">{directed && <span className="block font-medium">Bidikan {firstShot + i}</span>}{clock(shot.start)}–{clock(shot.end)} dtk</span>
      <span className="font-medium">{directed ? shotLabel(directed[i]) : motifs[shot.motif][0]}</span>
      <span className="text-neutral-600">{directed?.[i]?.portrait ? 'Potret dekat' : directed?.[i]?.insert ? 'Detail objek' : lenses[shot.lens]}</span>
      {shot.emphasis && <span className="break-words font-medium text-[#682943]">“{shot.emphasis}”</span>}
    </li>)}</ol>
  </div>;
}

function ProductionHistory({ history, loaded, selected, locked, opening, failure, onOpen }: {
  history: ProductionSummary[]; loaded: YouTubeProduction[]; selected: string | null; locked: boolean;
  opening: string; failure: string; onOpen: (id: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(historyStep);
  const list = useRef<HTMLUListElement>(null);
  const firstAdded = useRef<number | null>(null);
  const records = useMemo(() => {
    const byId = new Map(history.map(item => [item.id, item]));
    for (const job of loaded) byId.set(job.id, productionSummary(job));
    return [...byId.values()].sort((a, b) => b.createdAt - a.createdAt);
  }, [history, loaded]);
  const term = search.trim().toLowerCase();
  const matches = term ? records.filter(item => item.title.toLowerCase().includes(term)) : records;
  const shown = matches.slice(0, limit);
  useEffect(() => {
    if (firstAdded.current === null) return;
    list.current?.children[firstAdded.current]?.querySelector('button')?.focus();
    firstAdded.current = null;
  }, [limit]);
  if (!records.length) return null;
  return <section aria-labelledby="youtube-history-title" className={panel}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 id="youtube-history-title" className="text-lg font-semibold">Produksi tersimpan</h3>
      <span className="text-sm text-neutral-600" role="status">{opening ? 'Membuka produksi…' :
        term ? matches.length + ' hasil dari ' + records.length + ' produksi' : shown.length + ' dari ' + records.length + ' produksi'}</span>
    </div>
    <Label title="Cari judul produksi">
      <input type="search" value={search} placeholder="Cari di seluruh riwayat" className={field}
        onChange={event => { setSearch(event.target.value); setLimit(historyStep); }} />
    </Label>
    {failure && <p role="alert" className="text-red-800">{failure}</p>}
    {!matches.length && <p className="text-neutral-600">Judul tidak ditemukan. Coba kata lain atau hapus pencarian.</p>}
    <ul ref={list} className="space-y-2">
      {shown.map(item => {
        const job = loaded.find(entry => entry.id === item.id);
        const status = job ? shortStatus(job) : item.seconds && item.state === 'script_review' ? 'Siap ditinjau' : productionStageLabel[item.state];
        return <li key={item.id}>
          <button type="button" disabled={locked} aria-pressed={selected === item.id}
            className="w-full min-w-0 rounded-lg border border-neutral-200 p-3 text-start hover:border-[#bd416e] focus-visible:outline-2 focus-visible:outline-[#a92e5d] disabled:opacity-60 aria-pressed:border-[#bd416e] aria-pressed:bg-[#faf2f5]"
            onClick={() => onOpen(item.id)}>
            <span className="block break-words font-semibold text-[#682943]">{item.title}</span>
            <span className="mt-1 block text-sm text-neutral-600">{opening === item.id ? 'Membuka…' : status} · {item.parts ? item.parts + ' Part' : item.seconds ? item.seconds + ' detik' : item.minutes + ' menit'} · {createdDate.format(item.createdAt)}</span>
          </button>
        </li>;
      })}
    </ul>
    {shown.length < matches.length && <button type="button" className={secondary + ' w-full'} disabled={locked}
      onClick={() => { firstAdded.current = limit; setLimit(limit + historyStep); }}>Tampilkan lebih banyak</button>}
  </section>;
}

export function VeloxaYouTubeProductionStudio(props: Props) {
  const query = useMemo(() => new URLSearchParams({ workspaceId: props.workspaceId, businessId: props.businessId }).toString(), [props.workspaceId, props.businessId]);
  const endpoint = useCallback((id = '', media = false) => `/api/veloxa/youtube/productions/${id ? id + '/' : ''}${media ? 'media/' : ''}?${query}`, [query]);
  const [settings, setSettings] = useState<YouTubeProductionSettings>(defaults);
  const [formDefaults, setFormDefaults] = useState(defaults);
  const [channelId, setChannelId] = useState<string | null>(null);
  const [maxMinutes, setMaxMinutes] = useState<number>(MAX_YOUTUBE_VIDEO_MINUTES);
  const [sample, setSample] = useState('');
  const [translations, setTranslations] = useState<Record<number, string[]>>({});
  const [filmStyle, setFilmStyle] = useState<FilmStyle | null>(null);
  const [ownScript, setOwnScript] = useState(false);
  const [scriptText, setScriptText] = useState('');
  const preview = useMemo(() => {
    if (!ownScript || !scriptText.trim()) return { minutes: 0, error: '' };
    try {
      const blocks = parseYouTubeScript(scriptText, settings.characters, settings.kind);
      return { minutes: blocks.length, error: settings.kind === 'short' && blocks.length > 1 ? 'Pilih Video YouTube untuk naskah lebih dari satu menit.' : '' };
    } catch (failure) { return { minutes: 0, error: (failure as Error).message }; }
  }, [ownScript, scriptText, settings.kind, settings.characters]);
  const formSettings = filmStyle ? { ...defaults, kind: 'short' as const, genre: 'fiction' as const, language: settings.language,
    topic: settings.topic, voice: settings.voice, delivery: '' } : ownScript ? { ...settings, topic: settings.topic.trim() || 'Naskah pribadi', minutes: preview.minutes }
    : settings.kind === 'short' && maxMinutes >= 2 ? { ...settings, story: true as const } : settings;
  const [productions, setProductions] = useState<YouTubeProduction[]>([]), [selected, setSelected] = useState<string | null>(null);
  const [history, setHistory] = useState<ProductionSummary[]>([]);
  const [opening, setOpening] = useState(''), [historyError, setHistoryError] = useState('');
  const studioHeading = useRef<HTMLHeadingElement>(null);
  const [editing, setEditing] = useState<YouTubeScriptBlock | null>(null);
  const [revisionNote, setRevisionNote] = useState('');
  const [proposal, setProposal] = useState<YouTubeScriptBlock | null>(null);
  const [revisionError, setRevisionError] = useState('');
  const [actorEdit, setActorEdit] = useState<YouTubeProductionSettings['characters'][number] | null>(null);
  const [busy, setBusy] = useState(''), [error, setError] = useState(''), [loading, setLoading] = useState(true), [viewer, setViewer] = useState('');
  const [shortsBusy, setShortsBusy] = useState(false);
  const [thumbnailDirty, setThumbnailDirty] = useState(false);
  const [shotDirty, setShotDirty] = useState(false);
  const [publishDirty, setPublishDirty] = useState(false);
  const current = productions.find(item => item.id === selected);
  const currentId = current?.id, currentState = current?.state;
  useEffect(() => { setSample(''); setTranslations({}); }, [currentId, current?.revision]);
  const pending = useRef<{ id: string; body: string } | null>(null);
  const newVideoHeading = useRef<HTMLHeadingElement>(null), focusNewVideo = useRef(false);
  const navigationLocked = shortsBusy || Boolean(editing) || Boolean(actorEdit) || Boolean(busy) || thumbnailDirty || publishDirty || shotDirty;
  const { onBusyChange, onDirtyChange } = props;
  const apply = useCallback((item: YouTubeProduction) => setProductions(items => {
    if ((items.find(saved => saved.id === item.id)?.revision ?? 0) > item.revision) return items;
    return [item, ...items.filter(saved => saved.id !== item.id)].sort((a, b) => b.createdAt - a.createdAt);
  }), []);
  useEffect(() => { onBusyChange(shortsBusy || Boolean(busy)); return () => onBusyChange(false); }, [busy, shortsBusy, onBusyChange]);
  const dirty = Boolean(editing) || Boolean(actorEdit) || thumbnailDirty || publishDirty || shotDirty || !selected && Boolean(scriptText || filmStyle) || !selected && JSON.stringify(settings) !== JSON.stringify(formDefaults);
  useEffect(() => { onDirtyChange(dirty); return () => onDirtyChange(false); }, [dirty, onDirtyChange]);
  useEffect(() => {
    if (loading || selected || !focusNewVideo.current) return;
    focusNewVideo.current = false;
    newVideoHeading.current?.focus({ preventScroll: true });
    newVideoHeading.current?.scrollIntoView({ block: 'start' });
  }, [loading, selected]);
  useEffect(() => {
    const controller = new AbortController(); if (!props.ready) return;
    setLoading(true);
    void veloxaApi<{ productions: YouTubeProduction[]; history?: ProductionSummary[]; maxMinutes?: number; defaults?: { channelId: string | null; language: YouTubeLanguage; voice: YouTubeProductionSettings['voice'] | null } }>(endpoint() + '&history=1', { signal: controller.signal, redirect: 'error' })
      .then(result => { if (!controller.signal.aborted) { setFilmStyle(null); setShotDirty(false); setScriptText(''); setOwnScript(false); setHistory(result.history ?? []); setProductions(result.productions); setSelected(result.productions[0]?.id ?? null); const language = result.defaults?.language ?? 'id-ID';
        const initial = { ...defaults, language, delivery: youtubeDeliveryDefaults[language], voice: result.defaults?.voice ?? (language === 'en-US' ? 'achird' : result.productions[0]?.settings.voice ?? defaults.voice) };
        setChannelId(result.defaults?.channelId ?? null); setMaxMinutes(typeof result.maxMinutes === 'number' && result.maxMinutes >= 1 ? result.maxMinutes : MAX_YOUTUBE_VIDEO_MINUTES); setFormDefaults(initial); setSettings(initial); } })
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [endpoint, props.ready]);
  useEffect(() => {
    if (!currentId || !currentState || !['planning', 'scripting', 'characters', 'producing'].includes(currentState)) return;
    const controller = new AbortController(); let reading = false, processing = false;
    const poll = async () => {
      if (reading || controller.signal.aborted) return; reading = true;
      try {
        const latest = await veloxaApi<{ production: YouTubeProduction }>(endpoint(currentId), { signal: controller.signal, redirect: 'error' });
        if (!controller.signal.aborted) apply(latest.production);
        if (!processing && !latest.production.progress?.working && active(latest.production) && (!latest.production.retryAt || latest.production.retryAt <= Date.now())) {
          processing = true;
          void veloxaApi<{ production: YouTubeProduction }>(endpoint(currentId), { method: 'POST', body: JSON.stringify({ action: 'process' }), signal: AbortSignal.any([controller.signal, AbortSignal.timeout(250_000)]), redirect: 'error' })
            .then(result => { if (!controller.signal.aborted) { apply(result.production); setError(''); } })
            .catch(() => { /* The independent status poll reconciles this same saved operation. */ })
            .finally(() => { processing = false; });
        }
      } catch { if (!controller.signal.aborted) setError('Pemeriksaan koneksi terputus. Produksi yang sama tetap tersimpan dan akan diperiksa kembali.'); }
      finally { reading = false; }
    };
    void poll(); const timer = setInterval(() => { void poll(); }, 4000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [currentId, currentState, endpoint, apply]);
  useEffect(() => {
    setViewer(''); if (!currentId || !currentState || !['script_review', 'characters', 'character_review', 'producing', 'ready', 'attention', 'cancelled'].includes(currentState)) return;
    const controller = new AbortController();
    const refresh = () => veloxaApi(endpoint(currentId, true), { method: 'POST', signal: controller.signal, redirect: 'error' }).then(() => { if (!controller.signal.aborted) setViewer(endpoint(currentId, true)); }).catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    void refresh(); const timer = setInterval(() => { void refresh(); }, 20 * 60_000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [currentId, currentState, endpoint]);
  async function run(label: string, fn: () => Promise<void>) { if (busy) return; setBusy(label); setError(''); try { await fn(); } catch (failure) { setError(failure instanceof Error ? failure.message : 'Permintaan belum selesai.'); } finally { setBusy(''); } }
  async function submitThumbnails(actions: ThumbnailAction[]) {
    if (!current || busy) return false;
    let saved = false;
    await run(actions[0].action === 'thumbnail' ? 'Menyiapkan thumbnail…' : 'Menyimpan thumbnail…', async () => {
      for (const action of actions) {
        const result = await veloxaApi<{ production: YouTubeProduction }>(endpoint(current.id), { method: 'POST', body: JSON.stringify(action), redirect: 'error' });
        apply(result.production);
      }
      saved = true;
    });
    return saved;
  }
  async function openProduction(id: string) {
    if (navigationLocked) return;
    setHistoryError('');
    if (id !== selected) {
      setOpening(id); setBusy('Membuka produksi…');
      try {
        const { production } = await veloxaApi<{ production: YouTubeProduction }>(endpoint(id), { redirect: 'error' });
        apply(production); setSelected(id); setError('');
      } catch {
        setHistoryError('Produksi belum bisa dibuka. Pilih kembali judulnya untuk mencoba lagi.');
        return;
      } finally {
        setOpening(''); setBusy('');
      }
    }
    requestAnimationFrame(() => {
      const heading = studioHeading.current;
      if (!heading) return;
      const target = heading.closest('[data-testid="youtube-production-studio"]')?.querySelector<HTMLElement>('#youtube-final-preview') ?? heading;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'start' });
    });
  }
  function startNewVideo() {
    if (navigationLocked) return;
    focusNewVideo.current = true;
    setSelected(null); setError('');
  }
  function create(parts?: number) { void run(ownScript ? 'Menyimpan naskah…' : 'Menyimpan rencana…', async () => {
    const source = parts && current ? current : undefined;
    const parsed = youtubeProductionSettings.parse(source ? { ...source.settings, kind: 'short', story: true, minutes: parts } : formSettings);
    const payload = { channelId, settings: parsed, ...(source ? { sourceId: source.id } : filmStyle ? { filmStyle } : ownScript ? { scriptText } : {}) };
    const body = JSON.stringify(payload);
    if (!pending.current || pending.current.body !== body) pending.current = { id: crypto.randomUUID(), body };
    const result = await veloxaApi<{ production: YouTubeProduction }>(endpoint(), { method: 'POST', body: JSON.stringify({ id: pending.current.id, ...payload }), redirect: 'error' });
    apply(result.production); setSelected(result.production.id); const next = { ...defaults, language: parsed.language, delivery: youtubeDeliveryDefaults[parsed.language ?? 'id-ID'], voice: parsed.voice };
    setFormDefaults(next); setSettings(next); pending.current = null; setFilmStyle(null); setScriptText(''); setOwnScript(false);
  }); }
  function action(value: 'approve_film' | 'approve_documentary' | 'approve_3d' | 'approve_script' | 'approve_characters' | 'stop' | 'resume' | 'retry_now') { if (!current) return; void run('Menyimpan pilihan…', async () => {
    const result = await veloxaApi<{ production: YouTubeProduction }>(endpoint(current.id), { method: 'POST', body: JSON.stringify({ action: value, revision: current.revision, confirmed: true }), redirect: 'error' }); apply(result.production);
  }); }
  function requestSample() {
    if (!current) return;
    void run('Membuat cuplikan suara…', async () => {
      const result = await veloxaApi<{ name: string }>(endpoint(current.id), { method: 'POST', body: JSON.stringify({ action: 'opening_sample', revision: current.revision }), redirect: 'error' });
      setSample(result.name);
    });
  }
  function translate(index: number) {
    if (!current) return;
    void run('Menerjemahkan narasi…', async () => {
      const result = await veloxaApi<{ scenes: string[] }>(endpoint(current.id), { method: 'POST', body: JSON.stringify({ action: 'review_translation', revision: current.revision, index }), redirect: 'error' });
      setTranslations(previous => ({ ...previous, [index]: result.scenes }));
    });
  }
  function character(id: string, patch: Partial<YouTubeProductionSettings['characters'][number]>) { setSettings(value => ({ ...value, characters: value.characters.map(actor => actor.id === id ? { ...actor, ...patch } : actor) })); }
  function openScriptEditor(block: YouTubeScriptBlock) {
    setRevisionNote(''); setProposal(null); setRevisionError('');
    setEditing(structuredClone(block));
  }
  function requestProposal() {
    if (!current || !editing || !revisionNote.trim()) return;
    void run('Menyusun usulan revisi…', async () => {
      setRevisionError('');
      try {
        const result = await veloxaApi<{ proposal: YouTubeScriptBlock }>(endpoint(current.id), {
          method: 'POST', redirect: 'error', body: JSON.stringify({ action: 'suggest_edit', revision: current.revision,
            index: editing.index, note: revisionNote.trim(), block: { scenes: editing.scenes } }),
        });
        setProposal(result.proposal);
      } catch (failure) {
        setRevisionError(failure instanceof Error ? failure.message : 'Usulan belum dapat dibuat. Coba kembali.');
      }
    });
  }
  function saveScript() { if (!current || !editing) return; void run('Menyimpan naskah…', async () => {
    const result = await veloxaApi<{ production: YouTubeProduction }>(endpoint(current.id), { method: 'POST', body: JSON.stringify({ action: 'edit', revision: current.revision, index: editing.index, block: { scenes: editing.scenes } }), redirect: 'error' }); apply(result.production); setEditing(null);
  }); }
  function reviseCharacter() { if (!current || !actorEdit) return; void run('Memperbarui acuan pemeran…', async () => {
    const result = await veloxaApi<{ production: YouTubeProduction }>(endpoint(current.id), { method: 'POST', redirect: 'error', body: JSON.stringify({ action: 'revise_character', revision: current.revision, characterId: actorEdit.id, appearance: actorEdit.appearance, voice: actorEdit.voice, delivery: actorEdit.delivery, confirmed: true }) });
    apply(result.production); setActorEdit(null);
  }); }
  const mode = current && visualMode(current, channelId);
  const plannedShots = mode === 'planned' || mode === 'documentary';
  const direction = useMemo(() => {
    if (!current || !(mode === 'planned' || (mode === 'documentary' && current.documentaryVersion === 2))) return;
    return reviewedPlan(planDocumentary(current.blocks, current.sceneFrames, mode === 'planned' || current.cinematicDetails), current.shotReview);
  }, [mode, current]);
  const resources = productionResources(current?.settings ?? formSettings);
  const pacingIssue = current?.scriptSource === 'imported' && current.state === 'script_review' ? importPacingIssue(current.blocks) : '';
  const sceneCount = current?.blocks.reduce((sum, block) => sum + block.scenes.length, 0) ?? 0;
  let elapsedFrames = current?.openingFrames ?? 0;
  const times = current?.settings.story ? undefined : current?.sceneFrames?.map(frames => { const start = elapsedFrames; elapsedFrames += frames; return `${Math.floor(start / 1500)}:${(start / 25 % 60).toFixed(1).padStart(4, '0')}–${Math.floor(elapsedFrames / 1500)}:${(elapsedFrames / 25 % 60).toFixed(1).padStart(4, '0')}`; });
  const media = (name: string) => viewer + '&name=' + encodeURIComponent(name);
  const film = current?.shortFilm;
  const canPreview = currentId && viewer === endpoint(currentId, true);
  const reviewFilm = current && film && canPreview && (current.state === 'ready' || current.state === 'script_review' && film.review)
    ? <DawnwrittenReview key={current.id} film={film} title={current.outline?.title ?? current.settings.topic}
        src={media(current.state === 'ready' ? 'final.mp4' : 'review-small.mp4')} sheet={media('shots.jpg')}
        busy={Boolean(busy)} onDirty={setShotDirty} onSave={notes => { void run('Menyimpan catatan…', async () => {
          const response = await veloxaApi<{ production: YouTubeProduction }>(endpoint(current.id), {
            method: 'POST', redirect: 'error', body: JSON.stringify({ action: 'save_shot_notes', revision: current.revision, notes }),
          });
          apply(response.production);
        }); }} /> : null;
  const voiceSelect = (value: string, change: (voice: YouTubeProductionSettings['voice']) => void, label: string) => <VeloxaSelect aria-label={label} value={value} onValueChange={voice => change(voice as YouTubeProductionSettings['voice'])}>{youtubeVoices.map(voice => <option key={voice} value={voice}>{voice === 'achird' ? `Achird · ${youtubeLanguageLabels[(current?.settings.language ?? settings.language) ?? 'id-ID']}` : voice}</option>)}</VeloxaSelect>;
  return <div className="min-w-0 space-y-6" data-testid="youtube-production-studio">
    <section className={panel}><div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0 space-y-2"><p className="text-sm font-medium text-[#a92e5d]">{props.businessName}</p><h2 tabIndex={-1} ref={studioHeading} className="scroll-mt-24 text-xl font-semibold">Studio video AI</h2><p className="text-base text-neutral-600">Susun naskah, tinjau visual dan suara, lalu periksa video sebelum terbit.</p></div>{!loading && current && <div className="space-y-2 sm:max-w-64 sm:shrink-0"><button type="button" data-testid="youtube-new-video-top" disabled={navigationLocked} className={primary + ' w-full'} onClick={startNewVideo}>Buat video baru</button><p className="text-sm text-neutral-600">{navigationLocked ? 'Selesaikan proses atau simpan/batalkan perubahan terlebih dahulu.' : 'Video sebelumnya tetap ada di Produksi tersimpan.'}</p></div>}</div><ol className="grid gap-2 text-sm text-neutral-600 sm:grid-cols-4">{['Topik & durasi', 'Naskah & pemeran', 'Visual & suara', 'Tinjau & terbitkan'].map((label, i) => <li key={label}>{i + 1}. {label}</li>)}</ol></section>
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-base text-red-800">{error}</p>}
    {loading ? <p role="status" className={panel}>Memuat produksi tersimpan…</p> : !current ? <section className={panel}>
      <div className="space-y-2"><h3 ref={newVideoHeading} tabIndex={-1} className="scroll-mt-24 text-lg font-semibold focus-visible:outline-2 focus-visible:outline-[#a92e5d]">Buat video baru</h3><p className="text-base text-neutral-600">Pilih format video dan sumber naskah Anda.</p></div>
      <div role="group" aria-label="Jenis video" className={channelId === dawnwrittenChannelId ? 'grid gap-3 md:grid-cols-3' : 'grid gap-3 sm:grid-cols-2'}>{(['short', 'video'] as const).map(kind => <button type="button" key={kind} aria-pressed={!filmStyle && settings.kind === kind} onClick={() => { setFilmStyle(null); setSettings(value => ({ ...value, kind, minutes: kind === 'short' ? 1 : Math.min(15, maxMinutes) })); }} className={`${secondary} text-start ${!filmStyle && settings.kind === kind ? 'border-[#bd416e] bg-[#faf2f5] text-[#682943]' : ''}`}>{kind === 'short' ? 'YouTube Shorts · 9:16' : 'Video YouTube · 16:9'}</button>)}
        {channelId === dawnwrittenChannelId && <button type="button" aria-pressed={Boolean(filmStyle)} className={secondary + (filmStyle ? ' border-[#bd416e] bg-[#faf2f5] text-[#682943]' : '')}
          onClick={() => setFilmStyle(filmStyle ?? 'rain')}>Film pendek 3D · 9:16</button>}
      </div>
      {filmStyle ? <>
        <p className="text-base text-neutral-600">Fiksi orisinal · 60 detik · 10 adegan · Musik dan efek suara tanpa narator</p>
        <Label title="Ide cerita"><textarea className={field} rows={4} maxLength={4000} value={settings.topic}
          placeholder="Contoh: Seorang penjual bunga menemukan surat ibunya di antara halaman buku lama."
          onChange={e => setSettings({ ...settings, topic: e.target.value })} /></Label>
        <div className="grid gap-4 sm:grid-cols-2">
          <Label title="Suasana visual"><VeloxaSelect aria-label="Suasana visual" value={filmStyle} onValueChange={v => setFilmStyle(v as FilmStyle)}>
            {Object.entries(filmStyles).map(([id,label]) => <option key={id} value={id}>{label}</option>)}
          </VeloxaSelect></Label>
          <Label title="Bahasa teks film"><VeloxaSelect aria-label="Bahasa teks film" value={settings.language ?? 'en-US'} onValueChange={v => setSettings({ ...settings, language: v as YouTubeLanguage })}>
            {youtubeLanguages.map(v => <option key={v} value={v}>{youtubeLanguageLabels[v]}</option>)}
          </VeloxaSelect></Label>
        </div>
        <p className="rounded-lg bg-[#faf2f5] p-4 text-[#682943]">AI menyusun cerita untuk dua tokoh dengan pilihan latar dapur, toko, jendela kota, dan taman. Anda bisa mengedit setiap adegan sebelum animasi dibuat.</p>
        <button type="button" className={primary} disabled={Boolean(busy) || !props.ready || !youtubeProductionSettings.safeParse(formSettings).success} onClick={() => create()}>{busy || 'Susun adegan dengan AI'}</button>
      </> : <>
      <fieldset className="space-y-2"><legend className="text-sm font-medium">Sumber naskah</legend>
        <div className="grid gap-3 sm:grid-cols-2">{['Susun dari topik', 'Tempel naskah sendiri'].map((label, index) =>
          <button key={label} type="button" aria-pressed={ownScript === Boolean(index)} onClick={() => setOwnScript(Boolean(index))}
            className={secondary + (ownScript === Boolean(index) ? ' border-[#bd416e] bg-[#faf2f5]' : '')}>{label}</button>)}</div>
      </fieldset>
      <div className="grid gap-5 sm:grid-cols-2"><Label title={formSettings.story ? 'Jumlah Part' : 'Target durasi'}>{ownScript ? <p className={field}>{preview.minutes ? preview.minutes + ' menit dari naskah' : 'Mengikuti penanda menit'}</p> : formSettings.story ? <><input aria-label="Jumlah Part" type="number" min={1} max={Math.floor(maxMinutes / 1.5)}
        value={settings.minutes || ''} onChange={event => setSettings({ ...settings, minutes: Number(event.target.value) })} className={field} />
        <span className="block text-sm">75–90 detik per Part · maksimal {Math.floor(maxMinutes / 1.5)} Part</span></> : settings.kind === 'short' ? <p className={field}>1 menit</p> : <><VeloxaSelect aria-label="Target durasi" value={[15, 30, 60].includes(settings.minutes) ? settings.minutes : 'custom'} onValueChange={value => setSettings(item => ({ ...item, minutes: value === 'custom' ? Math.min(90, maxMinutes) : Number(value) }))}><option value="15">15 menit</option><option value="30">30 menit</option><option value="60">60 menit</option><option value="custom">Durasi lain</option></VeloxaSelect>{![15, 30, 60].includes(settings.minutes) && <input aria-label={`Durasi dalam menit (1–${maxMinutes})`} type="number" min={1} max={maxMinutes} value={settings.minutes} onChange={event => setSettings(value => ({ ...value, minutes: Number(event.target.value) }))} className={field} />}</>}<span className={`block text-xs ${resources.minutes > maxMinutes ? 'font-medium text-red-700' : 'text-neutral-500'}`}>{resources.minutes > maxMinutes ? `Durasi ${resources.minutes} menit melebihi batas saat ini (${maxMinutes} menit).` : `Batas durasi saat ini: maksimal ${maxMinutes} menit.`}</span></Label><Label title="Suara narator">{voiceSelect(settings.voice, voice => setSettings(value => ({ ...value, voice })), 'Suara narator')}</Label></div>
      <Label title="Bahasa naskah dan audio"><VeloxaSelect aria-label="Bahasa naskah dan audio" value={settings.language ?? 'id-ID'} onValueChange={value => {
        const language = value as YouTubeLanguage;
        setSettings(item => ({ ...item, language, delivery: item.delivery === youtubeDeliveryDefaults[item.language ?? 'id-ID'] ? youtubeDeliveryDefaults[language] : item.delivery }));
      }}>{youtubeLanguages.map(language => <option key={language} value={language}>{youtubeLanguageLabels[language]}</option>)}</VeloxaSelect></Label>
      <p className="text-sm text-neutral-600">{ownScript ? 'Tempel narasi dalam bahasa audio yang dipilih. Kata-kata Anda dipakai untuk rekaman.' : 'Topik dan catatan revisi boleh ditulis dalam bahasa Indonesia.'} Pilihan bahasa disimpan untuk produksi berikutnya saat naskah disimpan.</p>
      <Label title="Kategori cerita">
        <VeloxaSelect aria-label="Kategori cerita" value={settings.genre ?? 'auto'}
          onValueChange={value => setSettings(item => ({ ...item, genre: value as YouTubeStoryGenre }))}>
          {youtubeStoryGenres.map(genre => <option key={genre} value={genre}>{youtubeGenreLabels[genre]}</option>)}
        </VeloxaSelect>
      </Label>
      {ownScript ? <>
        <Label title="Judul video (opsional, minimal 8 karakter)"><input className={field} value={settings.topic} maxLength={4000}
          onChange={event => setSettings(value => ({ ...value, topic: event.target.value }))} /></Label>
        <Label title="Naskah lengkap"><textarea rows={10} className={field} value={scriptText} placeholder={importExample}
          disabled={Boolean(busy)} onChange={event => setScriptText(event.target.value)} aria-describedby="youtube-import-help" /></Label>
        <p id="youtube-import-help" className="text-sm text-neutral-600">Untuk beberapa menit, awali tiap bagian dengan “Menit 1”, “Menit 2”, atau rentang seperti “00:00–01:00” di baris sendiri. Untuk dialog, awali dengan nama pemeran dan titik dua. Taruh arahan gambar di baris “Visual:” setelah narasi.</p>
        <p role="status" className="text-sm">{preview.error || (preview.minutes ? `${preview.minutes} bagian terbaca · belum disimpan` : '')}</p>
      </> : <Label title="Video ini membahas apa?"><textarea rows={4} maxLength={4000} value={settings.topic} onChange={event => setSettings(value => ({ ...value, topic: event.target.value }))} placeholder="Topik, tujuan, siapa penontonnya, dan hal penting yang perlu dibahas." className={field} /></Label>}
      <Label title="Arahan visual (opsional)"><textarea rows={2} maxLength={2000} value={settings.direction} onChange={event => setSettings(value => ({ ...value, direction: event.target.value }))} placeholder="Suasana dan gaya adegan. Palet mengikuti DNA bisnis tersimpan." className={field} /></Label>
      <Label title="Pembawaan narator"><textarea rows={2} maxLength={800} value={settings.delivery} onChange={event => setSettings(value => ({ ...value, delivery: event.target.value }))} className={field} /></Label>
      <div className="space-y-4 border-t pt-5"><h3 className="text-lg font-semibold">Pemeran (opsional)</h3><p className="text-sm text-neutral-600">Satu gambar acuan dan suara tetap untuk setiap karakter. Maksimal lima pemeran.</p>{settings.characters.map((actor, index) => <fieldset key={actor.id} className="min-w-0 space-y-3 rounded-lg border p-4"><legend className="px-1 text-sm font-semibold">Karakter {index + 1}</legend><Label title="Nama"><input className={field} maxLength={60} value={actor.name} onChange={event => character(actor.id, { name: event.target.value })} /></Label><Label title="Ciri wajah, rambut, usia dan pakaian"><textarea rows={3} className={field} value={actor.appearance} maxLength={1000} onChange={event => character(actor.id, { appearance: event.target.value })} /></Label><Label title="Suara tetap">{voiceSelect(actor.voice, voice => character(actor.id, { voice }), `Suara karakter ${index + 1}`)}</Label><Label title="Gaya bicara"><textarea rows={2} className={field} value={actor.delivery} maxLength={500} onChange={event => character(actor.id, { delivery: event.target.value })} /></Label><button type="button" className={secondary} onClick={() => setSettings(value => ({ ...value, characters: value.characters.filter(item => item.id !== actor.id) }))}>Hapus karakter {index + 1}</button></fieldset>)}<button type="button" disabled={settings.characters.length >= 5} className={secondary} onClick={() => { const id = [1, 2, 3, 4, 5].find(i => !settings.characters.some(actor => actor.id === `actor_${i}`))!; setSettings(value => ({ ...value, characters: [...value.characters, { id: `actor_${id}`, name: '', appearance: '', voice: youtubeVoices[id], delivery: '' }] })); }}>Tambah karakter</button></div>
      <p className="rounded-lg bg-[#faf2f5] p-4 text-base text-[#682943]">{ownScript ? 'Tinjau dan edit naskah setelah disimpan. Untuk produksi, siapkan 105–125 kata per menit.' : formSettings.story ? (settings.minutes > 1
        ? 'Narator memandu alur. Pertanyaan di akhir setiap Part dijawab di awal Part berikutnya. Part terakhir menuntaskan cerita.'
        : 'Satu cerita lengkap dengan narator dan tempo alami. Pilih dua Part atau lebih untuk membuat seri.') : `Target ${resources.minutes} menit · jumlah adegan mengikuti isi naskah · sekitar ${resources.minWords.toLocaleString('id-ID')}–${resources.maxWords.toLocaleString('id-ID')} kata.`} {supportsDawnwrittenClips(formSettings, channelId) ? 'Setelah naskah selesai, tinjau rencana visual 3D dengan pergantian bidikan sekitar 8 detik.' : 'Gambar dan suara dibuat setelah naskah ditinjau.'}</p><p className="text-sm text-neutral-600">Suara menggunakan AI. Pilihan suara dan pembawaan belum meniru rekaman suara pribadi.</p><button type="button" className={primary} disabled={Boolean(busy) || !props.ready || Boolean(preview.error) || Boolean(formSettings.story && resources.minutes > maxMinutes) || !youtubeProductionSettings.safeParse(formSettings).success} onClick={() => create()}>{busy || (ownScript ? 'Simpan untuk ditinjau' : 'Susun naskah dengan AI')}</button>
      </>}
    </section> : <>
      {current.filmStyle && current.shortFilm && <VeloxaYouTubeUsage usage={current.aiUsage} sceneCount={0} />}
      {current.shortFilm ? <DawnwrittenShort key={current.id} production={current} media={canPreview ? media : undefined} busy={Boolean(busy) || shotDirty} action={action}>
        {current.state === 'script_review' && current.filmStyle && current.filmPlan ?
          <DawnwrittenEditor key={current.revision} plan={current.filmPlan} style={current.filmStyle} busy={Boolean(busy)} onDirty={setShotDirty}
            save={plan => void run('Menyimpan adegan…', async () => {
              const result = await veloxaApi<{ production: YouTubeProduction }>(endpoint(current.id), { method: 'POST',
                body: JSON.stringify({ action: 'edit_film', revision: current.revision, plan }), redirect: 'error' });
              apply(result.production); setShotDirty(false);
            })} /> :
          current.state === 'script_review' && film?.review ? reviewFilm ?? <p role="status">Menyiapkan pratinjau privat…</p> : null}
      </DawnwrittenShort> :
      <section className={panel}><p className="text-sm font-medium text-[#a92e5d]">{productionStageLabel[current.state]}</p><h3 className="text-xl font-semibold">{current.outline?.title || current.settings.topic}</h3><p>{youtubeLanguageLabels[current.settings.language ?? 'id-ID']} · {current.settings.minutes} {current.settings.story ? 'Part · 75–90 detik per Part' : 'menit'} · {current.settings.kind === 'short' ? '9:16' : '16:9'}{current.settings.genre && current.settings.genre !== 'auto' && ` · ${youtubeGenreLabels[current.settings.genre]}`}</p>
        {current.filmStyle ? <p role="status">{current.message || (current.state === 'planning' ? 'Menyusun cerita dan 10 adegan film pendek 3D…' : productionStageLabel[current.state])}</p> :
          <VeloxaYouTubeProgress production={current} channelId={channelId} />}
        {current.shotReview && current.shotReview.total > 0 && current.shotReview.checked === current.shotReview.total && <div className="space-y-1 text-sm text-neutral-600">
          <p>Veloxa memeriksa {current.shotReview.checked} bidikan dan menyesuaikan {current.shotReview.changes.length} komposisi kamera.</p>
          {current.shotReview.similar.length > 0 && <p className="text-amber-900">Tinjau kembali bidikan {current.shotReview.similar.map(i => i + 1).join(', ')}. Komposisinya masih mirip dengan bidikan sebelumnya.</p>}
        </div>}
        <VeloxaYouTubeUsage usage={current.aiUsage} sceneCount={mode !== 'images' || current.settings.characters.length ? 0 : sceneCount} />
        {(current.state === 'attention' || current.state === 'cancelled') && <button disabled={Boolean(busy)} className={primary} onClick={() => action('resume')}>Lanjutkan produksi yang sama</button>}
        {viewer && !current.reusedMotion && <VeloxaYouTubeSceneGallery key={current.id} production={current} media={media} />}
        {current.state === 'producing' && Boolean(current.progress?.attempts) && !current.progress?.working && <button type="button" disabled={Boolean(busy)} className={secondary} onClick={() => action('retry_now')}>Coba perbaikan sekarang</button>}
        {current.settings.characters.length > 0 && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{current.settings.characters.map(actor => <article key={actor.id} className="min-w-0 rounded-lg border p-3">{viewer && current.portraits?.includes(actor.id) && <img src={media(actor.id + '.jpg')} alt={`Acuan tetap ${actor.name}`} className="mb-3 aspect-square w-full rounded-lg object-cover" />}<p className="font-semibold">{actor.name}</p><p className="mt-1 text-sm text-neutral-600">Suara: {actor.voice}</p>{viewer && current.portraits?.includes(actor.id) && <audio controls preload="none" aria-label={`Contoh suara ${actor.name}`} src={media(actor.id + '.wav')} className="mt-3 w-full min-w-0" />}<p className="mt-1 break-words text-sm text-neutral-600">{actor.appearance}</p>{current.state === 'character_review' && <button type="button" className={secondary + ' mt-3'} disabled={Boolean(busy) || Boolean(actorEdit)} onClick={() => setActorEdit({ ...actor })}>Perbaiki {actor.name}</button>}</article>)}</div>}
        {actorEdit && <fieldset className="min-w-0 space-y-3 rounded-lg border p-4"><legend>Perubahan belum disimpan · {actorEdit.name}</legend><Label title="Penampilan tetap"><textarea className={field} rows={3} value={actorEdit.appearance} onChange={event => setActorEdit(value => value ? { ...value, appearance: event.target.value } : value)} /></Label><Label title="Suara tetap">{voiceSelect(actorEdit.voice, voice => setActorEdit(value => value ? { ...value, voice } : value), 'Suara karakter yang diperbaiki')}</Label><Label title="Pembawaan suara"><textarea className={field} rows={2} value={actorEdit.delivery} onChange={event => setActorEdit(value => value ? { ...value, delivery: event.target.value } : value)} /></Label><div className="flex flex-wrap gap-3"><button className={primary} disabled={Boolean(busy)} onClick={reviseCharacter}>Buat ulang acuan karakter ini</button><button className={secondary} disabled={Boolean(busy)} onClick={() => setActorEdit(null)}>Batalkan perubahan</button></div></fieldset>}{current.state === 'character_review' && <><p>Tinjau wajah dan identitas semua pemeran. Acuan yang sama dipakai di setiap adegan terkait.</p><button disabled={Boolean(busy) || Boolean(actorEdit)} className={primary} onClick={() => action('approve_characters')}>Gunakan pemeran ini & produksi video</button></>}
        {current.state === 'script_review' && <><div className="space-y-2">{sample && viewer ? <audio controls aria-label="Cuplikan pembuka" className="w-full" src={media(sample)} /> : <button type="button" disabled={Boolean(busy) || Boolean(editing)} className={secondary} onClick={requestSample}>{busy === 'Membuat cuplikan suara…' ? busy : 'Dengarkan cuplikan pembuka'}</button>}</div>{pacingIssue && <p role="status" className="text-amber-900">{pacingIssue}</p>}
          {mode === 'planned' && <section className="space-y-3 rounded-lg border p-4" aria-label="Dokumenter 3D">
            <h4 className="font-semibold">Dokumenter 3D · sekitar 8 detik per bidikan</h4>
            <p>Veloxa menyusun bidikan dari seluruh naskah. Setelah suara siap, Veloxa membandingkan contoh gambar dan mencoba komposisi lain untuk bidikan yang mirip. Buka tiap bagian untuk meninjau lokasi, aktivitas dan sudut kamera.</p>
            <p className="text-sm text-neutral-600">Pemeran 3D fiktif memperagakan aktivitas pendukung dalam sekitar {direction?.flat().filter(shot => shot.cast).length} dari {direction?.flat().length} bidikan. Kuota produksi, suara AI dan pemrosesan server tetap berlaku.</p>
            <button type="button" disabled={navigationLocked || Boolean(pacingIssue)} className={primary} onClick={() => action('approve_documentary')}>Produksi dokumenter 3D</button>
          </section>}
          {mode === 'attached' && <section className="space-y-3 rounded-lg border p-4" aria-label="Produksi animasi 3D">
            <h4 className="font-semibold">Animasi 3D siap digunakan</h4>
            <p>Semua {sceneCount} adegan sudah memiliki klip 3D. Produksi akan menambahkan narasi dan menyelaraskan durasi tanpa membuat gambar AI.</p>
            <p className="text-sm text-neutral-600">Jika Anda menyimpan perubahan naskah, pilihan ini akan hilang sampai klip disesuaikan kembali.</p>
            <button type="button" disabled={Boolean(busy) || Boolean(editing) || Boolean(pacingIssue)} className={primary} onClick={() => action('approve_3d')}>Produksi animasi 3D</button>
          </section>}
          {current.reusedMotion ? <>
            <p>{sceneCount} klip 3D dari film akan diselaraskan dengan narasi baru.</p>
            <button type="button" disabled={navigationLocked} className={primary} onClick={() => action('approve_script')}>Produksi Shorts dengan klip 3D</button>
          </> : mode === 'images' ? <>
            <p>Produksi akan membuat {sceneCount} gambar sesuai bagian narasi, {current.settings.story ? 'narasi baru untuk ' + current.settings.minutes + ' Part' : resources.minutes + ' menit dialog'}, serta animasi kamera.</p>
            <button type="button" disabled={Boolean(busy) || Boolean(editing) || Boolean(pacingIssue)} className={primary} onClick={() => action('approve_script')}>
              {current.settings.characters.length ? 'Naskah sesuai · buat acuan pemeran' : 'Naskah sesuai · produksi video'}
            </button>
          </> : <details key={current.id} className="border-t pt-3">
            <summary className="min-h-11 cursor-pointer py-2 font-medium focus-visible:outline-2 focus-visible:outline-[#a92e5d]">Alternatif dengan gambar AI</summary>
            <p className="mb-3">Pilihan ini akan membuat {sceneCount} gambar AI dengan gerakan kamera dan narasi. Klip 3D tidak digunakan.</p>
            <button type="button" disabled={navigationLocked || Boolean(pacingIssue)} className={secondary} onClick={() => action('approve_script')}>Produksi standar dengan gambar</button>
          </details>}
        </>}
        {!['ready', 'cancelled'].includes(current.state) && <button disabled={Boolean(busy) || Boolean(editing)} className={secondary} onClick={() => action('stop')}>Hentikan produksi</button>}
      </section>}
      {current.blocks.length > 0 && <section className={panel}><h3 className="text-lg font-semibold">Naskah & urutan adegan</h3>
        {scriptSections(current).map(({ block, heading, firstScene, preview, time }) => (
          <div key={block.index} className="min-w-0 border-t pt-4 [overflow-wrap:anywhere]">
            {heading && <h4 className="mb-2 text-base font-semibold">{heading}</h4>}
            <details>
              <summary className="min-h-11 cursor-pointer py-2 font-medium focus-visible:outline-2 focus-visible:outline-[#a92e5d]">
                {current.settings.story ? 'Part' : 'Bagian'} {block.index + 1}
                {time && !current.settings.story && <span className="ml-2 text-sm tabular-nums text-[#a92e5d]"> · {time}</span>}
                <span className="mt-1 block font-normal text-neutral-600">{preview}</span>
              </summary>
              {current.settings.story && current.blocks[block.index + 1] && <div className="space-y-2 rounded-lg bg-[#faf2f5] p-3 text-sm">
                <p><strong>Penutup Part {block.index + 1}</strong> · {block.scenes.at(-1)?.narration}</p>
                <p><strong>Pembuka Part {block.index + 2}</strong> · {current.blocks[block.index + 1].scenes[0].narration}</p>
              </div>}
              {plannedShots && <DocumentaryPlan block={block} firstShot={1 + (direction?.slice(0, block.index).reduce((sum, shots) => sum + shots.length, 0) ?? 0)} directed={direction?.[block.index]} frames={current.sceneFrames?.slice(firstScene, firstScene + block.scenes.length)} />}
              <div className="space-y-4 py-3">{current.state === 'script_review' && current.settings.language === 'en-US' && !translations[block.index] && <button type="button" disabled={Boolean(busy) || Boolean(editing)} className={secondary} onClick={() => translate(block.index)}>Terjemahkan bagian {block.index + 1} untuk ditinjau</button>}{block.scenes.map((scene, index) => <div key={index} className="space-y-2">{!plannedShots && <h4 className="font-semibold">{index + 1}. {scene.title}</h4>}{times?.[firstScene + index] && <p className="text-sm tabular-nums text-[#a92e5d]">{times[firstScene + index]} · mengikuti audio adegan</p>}{!plannedShots && <p className="text-sm text-neutral-600">{scene.supporting}</p>}{scene.lines.map((line, i) => <p key={i}><span className="font-medium">{line.speakerId === 'narrator' ? 'Narator' : current.settings.characters.find(actor => actor.id === line.speakerId)?.name}: </span>{line.text}</p>)} {translations[block.index]?.[index] && <p lang="id" className="border-l-2 pl-3 text-sm">Terjemahan untuk tinjauan · {translations[block.index][index]}</p>}{!plannedShots && <p className="text-sm text-neutral-500">Visual: {scene.visual}</p>}</div>)}{current.state === 'script_review' && <button disabled={Boolean(editing) || Boolean(busy)} className={secondary} onClick={() => openScriptEditor(block)}>Edit bagian {block.index + 1}</button>}</div>
            </details>
          </div>
        ))}
      </section>}
      {editing && <section className={panel}><h3 className="text-lg font-semibold">Perubahan belum disimpan · bagian {editing.index + 1}</h3>
        <Label title="Catatan revisi untuk AI"><textarea autoFocus className={field} rows={3} maxLength={2000}
          disabled={Boolean(busy)} value={revisionNote} placeholder="Misalnya, buka langsung dengan peristiwa utama dan pendekkan kalimat pertama."
          onChange={event => { setRevisionNote(event.target.value); setProposal(null); setRevisionError(''); }} /></Label>
        <button type="button" className={secondary} disabled={Boolean(busy) || Boolean(proposal) || !revisionNote.trim()} onClick={requestProposal}>
          {busy === 'Menyusun usulan revisi…' ? busy : 'Usulkan revisi dengan AI'}
        </button>
        {revisionError && <p role="alert" className="text-red-800">{revisionError}</p>}
        {proposal && <div className="space-y-4 rounded-lg border border-[#dab6c5] bg-[#faf2f5] p-4">
          <h4 className="font-semibold" role="status">Usulan AI · belum disimpan</h4>
          {proposal.scenes.map((scene, i) => <div key={i} className="space-y-1">
            <p className="font-medium">{scene.title}</p>
            {!plannedShots && <p className="text-sm text-neutral-600">{scene.supporting}</p>}
            {scene.lines.map((line, j) => <p key={j}>{current.settings.characters.find(actor => actor.id === line.speakerId)?.name ?? 'Narator'}: {line.text}</p>)}
            <p className="text-sm text-neutral-600">{plannedShots ? 'Arahan foto untuk mode gambar AI' : 'Visual'} · {scene.visual}</p>
          </div>)}
          <div className="flex flex-wrap gap-3">
            <button className={primary} type="button" onClick={() => { setEditing(proposal); setProposal(null); }}>Gunakan usulan</button>
            <button className={secondary} type="button" onClick={() => setProposal(null)}>Abaikan usulan</button>
          </div>
        </div>}
        {editing.scenes.map((scene, index) => <fieldset key={index} disabled={Boolean(busy) || Boolean(proposal)} className="min-w-0 space-y-3 border-t pt-4"><legend>Adegan {index + 1}</legend>{(['title', 'supporting', 'visual'] as const).map(key => <Label key={key} title={{ title: 'Judul', supporting: 'Teks pendukung', visual: plannedShots ? 'Arahan foto (alternatif gambar AI)' : 'Arahan foto' }[key]}><textarea className={field} rows={2} value={scene[key]} onChange={event => setEditing(value => value ? { ...value, scenes: value.scenes.map((s, i) => i === index ? { ...s, [key]: event.target.value } : s) } : null)} /></Label>)}{scene.lines.map((line, lineIndex) => <Label key={lineIndex} title={`Dialog ${lineIndex + 1} · ${line.speakerId === 'narrator' ? 'Narator' : current.settings.characters.find(actor => actor.id === line.speakerId)?.name}`}><textarea className={field} rows={3} value={line.text} onChange={event => setEditing(value => value ? { ...value, scenes: value.scenes.map((s, i) => { if (i !== index) return s; const lines = s.lines.map((l, j) => j === lineIndex ? { ...l, text: event.target.value } : l); return { ...s, lines, narration: lines.map(l => l.text).join(' ') }; }) } : null)} /></Label>)}</fieldset>)}<button type="button" className={secondary} disabled={Boolean(busy) || Boolean(proposal)} onClick={() => setEditing(value => value ? segmentYouTubeNarration(value) : value)}>Pisahkan gambar mengikuti kalimat narasi</button><p className="text-sm text-neutral-600">Setiap kalimat utuh mendapat gambar yang sesuai. Kata-kata dan suara pemeran tetap mengikuti naskah. Pertahankan 105–125 kata narasi per menit untuk pembawaan alami.</p><div className="flex flex-wrap gap-3"><button disabled={Boolean(busy) || Boolean(proposal)} className={primary} onClick={saveScript}>Simpan naskah</button><button disabled={Boolean(busy)} className={secondary} onClick={() => setEditing(null)}>Batalkan perubahan</button></div></section>}
      {current.settings.kind === 'video' && viewer && ['characters', 'character_review', 'producing', 'ready'].includes(current.state) && <VeloxaYouTubeThumbnails key={current.id} production={current} media={media} submit={submitThumbnails} status={busy} busy={Boolean(busy)} onDirty={setThumbnailDirty} />}
      {current.state === 'ready' && <><section id="youtube-final-preview" tabIndex={-1} aria-label="Tinjau video akhir" className={panel + ' scroll-mt-24'}><h3 className="text-lg font-semibold">Tinjau video akhir</h3>{canPreview ? current.episodeSeconds ? <ShortSeriesPlayer key={current.id} production={current} media={media} /> : <>{reviewFilm ?? <video src={media('final.mp4')} controls playsInline preload="metadata" className={`mx-auto w-full rounded-lg bg-neutral-950 ${current.settings.kind === 'short' ? 'max-w-sm' : ''}`}>{!current.shortFilm && current.settings.language === 'en-US' && <track kind="captions" srcLang="en-US" label="English" src={media('captions.vtt')} />}</video>}<p className="text-sm text-neutral-600">Durasi render: {current.durationSeconds?.toLocaleString('id-ID')} detik · {current.shortFilm ? 'musik dan efek suara' : 'suara AI'}</p><a className={secondary} href={media('final.mp4') + '&download=1'}>Unduh MP4</a>{!current.shortFilm && current.settings.language === 'en-US' && <a className={secondary} href={media('captions.vtt') + '&download=1'}>Unduh subtitle Inggris (.vtt)</a>}</> : <p role="status">Menyiapkan pratinjau privat…</p>}{!current.episodeSeconds && <VeloxaYouTubeChapters key={current.id} production={current} />}
        {canPreview && current.settings.kind === 'video' && <VeloxaYouTubeChapterShorts key={viewer}
          maxMinutes={maxMinutes} locked={navigationLocked || !props.ready} onSeries={create}
          production={current} src={media('final.mp4')} onBusy={setShortsBusy} />}
        <div className="space-y-2 border-t pt-4"><button type="button" data-testid="youtube-new-video-preview" disabled={navigationLocked} className={secondary} onClick={startNewVideo}>Buat video baru</button><p className="text-sm text-neutral-600">Pilih Shorts atau video panjang berikutnya. Hasil ini tetap tersimpan.</p></div></section>{!current.episodeSeconds && <VeloxaYouTubePublish key={current.id} {...props} thumbnailPreview={viewer && current.thumbnails?.selected ? media('thumb-' + current.thumbnails.selected + '.jpg') : undefined} production={current} onDirtyChange={setPublishDirty} />}</>}
    </>}
    {!loading && <ProductionHistory history={history} loaded={productions} selected={selected} locked={navigationLocked}
      opening={opening} failure={historyError} onOpen={openProduction} />}
  </div>;
}
